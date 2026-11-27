import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccelSample,
  SeismicEvent,
  SeismicSeverity,
  SensorConfig,
  SensorStatus,
} from '../types/seismic';
import {
  buildSeismicEvent,
  computeStaLta,
  estimateMercalli,
  generateSyntheticSeismicPulse,
  GRAVITY_MS2,
  playSeismicAlertTone,
  unlockSeismicAudio,
} from '../utils/seismicEngine';
import { AlertPopupData } from '../components/SeismicAlertPopup';

interface TelemetrySnapshot {
  x: number;
  y: number;
  z: number;
  magMs2: number;
  magG: number;
  peakSessionG: number;
  staLta: number;
  sampleRateHz: number;
  mercalli: string;
  severity: string;
  isEventActive: boolean;
}

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  x: 0,
  y: 0,
  z: 0,
  magMs2: 0,
  magG: 0,
  peakSessionG: 0,
  staLta: 1.0,
  sampleRateHz: 0,
  mercalli: 'I',
  severity: 'Leve',
  isEventActive: false,
};

interface DeviceMotionEventConstructorWithPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

export function useSeismicMonitor(
  config: SensorConfig,
  onEventRecorded: (event: SeismicEvent) => void
) {
  const [status, setStatus] = useState<SensorStatus>('inactive');
  const [statusMessage, setStatusMessage] = useState<string>(
    'Sensor en espera. Inicia el monitoreo para leer el acelerógrafo.'
  );
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [activeAlertPopup, setActiveAlertPopup] = useState<AlertPopupData | null>(null);
  const [lastAlexaStatus, setLastAlexaStatus] = useState<string | null>(null);

  const samplesRef = useRef<AccelSample[]>([]);
  const configRef = useRef<SensorConfig>(config);
  const onEventRecordedRef = useRef(onEventRecorded);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    onEventRecordedRef.current = onEventRecorded;
  }, [onEventRecorded]);

  const gravityRef = useRef({ x: 0, y: 0, z: 0, initialized: false });
  const warmUpUntilRef = useRef<number>(0);
  const peakSessionGRef = useRef<number>(0);
  const lastAlertSentAtRef = useRef<number>(0);

  const recordingRef = useRef<{
    active: boolean;
    samples: AccelSample[];
    lastTriggerAt: number;
    peakStaLta: number;
    peakG: number;
    alertDispatched: boolean;
    source: 'Acelerógrafo Móvil' | 'Simulador de Onda';
  }>({
    active: false,
    samples: [],
    lastTriggerAt: 0,
    peakStaLta: 1.0,
    peakG: 0,
    alertDispatched: false,
    source: 'Acelerógrafo Móvil',
  });

  const simQueueRef = useRef<Array<{ x: number; y: number; z: number }>>([]);
  const simTimerRef = useRef<number | null>(null);
  const cleanupSensorRef = useRef<(() => void) | null>(null);

  const finalizeActiveEvent = useCallback(() => {
    const rec = recordingRef.current;
    if (!rec.active) return;

    const captured = [...rec.samples];
    const peakStaLta = rec.peakStaLta;
    const source = rec.source;
    const alertDispatched = rec.alertDispatched;

    rec.active = false;
    rec.samples = [];
    rec.peakStaLta = 1.0;
    rec.peakG = 0;
    rec.alertDispatched = false;

    if (captured.length >= 6) {
      const event = buildSeismicEvent(captured, peakStaLta, source, alertDispatched);
      onEventRecordedRef.current(event);
    }
  }, []);

  const triggerAlexaIfEnabled = useCallback(
    async (
      popupId: string,
      peakG: number,
      mercalli: string,
      severity: SeismicSeverity,
      customAnnouncement?: string
    ) => {
      const cfg = configRef.current;
      if (!cfg.alexa.enabled) return;

      const hasCreds =
        cfg.alexa.provider === 'notifyme'
          ? Boolean(cfg.alexa.notifyMeAccessCode.trim())
          : cfg.alexa.provider === 'voicemonkey' && cfg.alexa.voiceMonkeyInputMode === 'fields'
            ? Boolean(cfg.alexa.voiceMonkeyToken.trim() && cfg.alexa.voiceMonkeyDevice.trim())
            : Boolean(cfg.alexa.webhookUrl.trim());

      if (!hasCreds) {
        const msg = 'Alexa activada sin credenciales configuradas';
        setLastAlexaStatus(msg);
        setActiveAlertPopup((prev) =>
          prev && prev.id === popupId ? { ...prev, alexaNote: msg } : prev
        );
        return;
      }

      const peakMs2 = peakG * GRAVITY_MS2;
      const announcement =
        customAnnouncement ??
        `Alerta de movimiento detectado en ${cfg.stationName}. Aceleración g máxima de ${peakG.toFixed(3)}, equivalente a ${peakMs2.toFixed(2)} metros por segundo al cuadrado, nivel ${severity}, escala Mercalli ${mercalli}.`;

      try {
        const res = await fetch('/api/alexa/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: cfg.alexa.provider,
            webhookUrl: cfg.alexa.webhookUrl,
            notifyMeAccessCode: cfg.alexa.notifyMeAccessCode,
            voiceMonkeyInputMode: cfg.alexa.voiceMonkeyInputMode,
            voiceMonkeyVersion: cfg.alexa.voiceMonkeyVersion,
            voiceMonkeyToken: cfg.alexa.voiceMonkeyToken,
            voiceMonkeyDevice: cfg.alexa.voiceMonkeyDevice,
            announcement,
            pgaG: peakG,
            mercalli,
            severity,
            stationName: cfg.stationName,
          }),
        });
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (!contentType.includes('application/json')) {
          const note = 'Alexa requiere servidor Node activo (no disponible en hosting estático)';
          setLastAlexaStatus(note);
          setActiveAlertPopup((prev) =>
            prev && prev.id === popupId ? { ...prev, alexaNote: note } : prev
          );
          return;
        }
        const data = (await res.json()) as { ok?: boolean; error?: string; detail?: string };
        const note =
          res.ok && data.ok
            ? `Alexa notificada (${data.detail ?? 'OK'})`
            : `Alexa error: ${data.error ?? 'fallo en el envío'}`;
        setLastAlexaStatus(`${new Date().toLocaleTimeString('es-ES')} · ${note}`);
        setActiveAlertPopup((prev) =>
          prev && prev.id === popupId ? { ...prev, alexaNote: note } : prev
        );
      } catch {
        const note = 'Alexa: error de conexión con el servidor';
        setLastAlexaStatus(note);
        setActiveAlertPopup((prev) =>
          prev && prev.id === popupId ? { ...prev, alexaNote: note } : prev
        );
      }
    },
    []
  );

  const ingestSample = useCallback(
    (x: number, y: number, z: number, source: 'Acelerógrafo Móvil' | 'Simulador de Onda') => {
      const now = performance.timeOrigin + performance.now();
      const mag = Math.sqrt(x * x + y * y + z * z);
      const magG = mag / GRAVITY_MS2;

      const sample: AccelSample = { t: now, x, y, z, mag, magG };
      const buf = samplesRef.current;
      buf.push(sample);

      const cutoff = now - 12000;
      while (buf.length > 0 && buf[0].t < cutoff) {
        buf.shift();
      }

      if (now < warmUpUntilRef.current) {
        return;
      }

      if (magG > peakSessionGRef.current) {
        peakSessionGRef.current = magG;
      }

      const cfg = configRef.current;
      const staLta = computeStaLta(buf);
      const rec = recordingRef.current;

      if (!rec.active && magG >= cfg.thresholdG) {
        const preTriggerStart = now - 1200;
        const preSamples = buf.filter((s) => s.t >= preTriggerStart);

        rec.active = true;
        rec.samples = [...preSamples];
        rec.lastTriggerAt = now;
        rec.peakStaLta = staLta;
        rec.peakG = magG;
        rec.alertDispatched = false;
        rec.source = source;
      } else if (rec.active) {
        rec.samples.push(sample);
        if (staLta > rec.peakStaLta) rec.peakStaLta = staLta;
        if (magG > rec.peakG) rec.peakG = magG;
        if (source === 'Simulador de Onda') rec.source = 'Simulador de Onda';

        if (magG >= cfg.thresholdG * 0.42) {
          rec.lastTriggerAt = now;
        }

        if (
          !rec.alertDispatched &&
          rec.peakG >= cfg.alertThresholdG &&
          now - lastAlertSentAtRef.current > 5000
        ) {
          rec.alertDispatched = true;
          lastAlertSentAtRef.current = now;
          const mercalliInfo = estimateMercalli(rec.peakG);
          const popupId = `alert-${Math.round(now)}`;

          if (cfg.soundEnabled) {
            playSeismicAlertTone(mercalliInfo.severity, cfg.soundId);
          }

          if (cfg.vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate([260, 90, 260, 90, 400]);
            } catch {
              // ignore
            }
          }

          setActiveAlertPopup({
            id: popupId,
            kind: 'seismic',
            title: 'Alerta de movimiento detectado',
            detail: `Nivel ${mercalliInfo.severity}: ${mercalliInfo.description}`,
            pgaG: rec.peakG,
            mercalli: mercalliInfo.mercalli,
            severity: mercalliInfo.severity,
            stationName: cfg.stationName,
            timestamp: Date.now(),
            alexaNote: cfg.alexa.enabled ? 'Enviando aviso a Alexa...' : undefined,
          });

          triggerAlexaIfEnabled(popupId, rec.peakG, mercalliInfo.mercalli, mercalliInfo.severity);
        }

        const quietMs = now - rec.lastTriggerAt;
        const totalMs = now - rec.samples[0].t;
        if (quietMs >= 1500 || totalMs >= 18000) {
          finalizeActiveEvent();
        }
      }
    },
    [finalizeActiveEvent, triggerAlexaIfEnabled]
  );

  useEffect(() => {
    const interval = window.setInterval(() => {
      const buf = samplesRef.current;
      if (buf.length === 0) {
        setTelemetry((prev) => ({
          ...prev,
          isEventActive: recordingRef.current.active,
        }));
        return;
      }

      const latest = buf[buf.length - 1];
      const oneSecAgo = latest.t - 1000;
      let count1s = 0;
      for (let i = buf.length - 1; i >= 0; i--) {
        if (buf[i].t < oneSecAgo) break;
        count1s++;
      }

      const staLta = computeStaLta(buf);
      const { mercalli, severity } = estimateMercalli(latest.magG);

      setTelemetry({
        x: latest.x,
        y: latest.y,
        z: latest.z,
        magMs2: latest.mag,
        magG: latest.magG,
        peakSessionG: peakSessionGRef.current,
        staLta,
        sampleRateHz: count1s,
        mercalli,
        severity,
        isEventActive: recordingRef.current.active,
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, []);

  const stopMonitoring = useCallback(() => {
    if (cleanupSensorRef.current) {
      cleanupSensorRef.current();
      cleanupSensorRef.current = null;
    }
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
    simQueueRef.current = [];
    finalizeActiveEvent();
    setStatus('inactive');
    setStatusMessage('Monitoreo detenido.');
  }, [finalizeActiveEvent]);

  const startSimulatorLoop = useCallback(() => {
    if (simTimerRef.current !== null) {
      window.clearInterval(simTimerRef.current);
    }
    warmUpUntilRef.current = Date.now() + 400;
    setStatus('monitoring');
    setStatusMessage(
      'Modo Simulador activo (50 Hz). Dispara un pulso sísmico o cambia a Sensor Móvil en un teléfono.'
    );

    simTimerRef.current = window.setInterval(() => {
      const queued = simQueueRef.current.shift();
      if (queued) {
        ingestSample(queued.x, queued.y, queued.z, 'Simulador de Onda');
      } else {
        const noise = () => (Math.random() - 0.5) * 0.022;
        ingestSample(noise(), noise(), noise(), 'Simulador de Onda');
      }
    }, 20);
  }, [ingestSample]);

  const startDeviceSensor = useCallback(async () => {
    stopMonitoring();
    setStatus('requesting');
    setStatusMessage('Solicitando acceso al acelerógrafo del dispositivo...');

    const DME = window.DeviceMotionEvent as unknown as
      | DeviceMotionEventConstructorWithPermission
      | undefined;
    if (DME && typeof DME.requestPermission === 'function') {
      try {
        const perm = await DME.requestPermission();
        if (perm !== 'granted') {
          setStatus('denied');
          setStatusMessage(
            'Permiso de sensores de movimiento denegado en iOS. Actívalo en Ajustes de Safari o usa el Simulador.'
          );
          return;
        }
      } catch {
        setStatus('denied');
        setStatusMessage(
          'No se pudo obtener permiso del acelerógrafo. Usa el Simulador de Onda para probar la estación.'
        );
        return;
      }
    }

    if (!('DeviceMotionEvent' in window) && !('LinearAccelerationSensor' in window)) {
      setStatus('unsupported');
      setStatusMessage(
        'Este navegador no expone la API de acelerómetro. Cambia al modo Simulador para pruebas en escritorio.'
      );
      return;
    }

    gravityRef.current = { x: 0, y: 0, z: 0, initialized: false };
    warmUpUntilRef.current = Date.now() + 800;
    setStatus('calibrating');
    setStatusMessage('Calibrando línea base gravitacional (0.8 s)...');

    window.setTimeout(() => {
      setStatus((curr) => (curr === 'calibrating' ? 'monitoring' : curr));
      setStatusMessage('Acelerógrafo del dispositivo en vivo · Detección automática activa.');
    }, 850);

    let gotRealReading = false;
    const handleMotion = (ev: DeviceMotionEvent) => {
      const lin = ev.acceleration;
      const withG = ev.accelerationIncludingGravity;

      if (lin && lin.x !== null && lin.y !== null && lin.z !== null) {
        gotRealReading = true;
        ingestSample(lin.x, lin.y, lin.z, 'Acelerógrafo Móvil');
        return;
      }

      if (withG && withG.x !== null && withG.y !== null && withG.z !== null) {
        gotRealReading = true;
        const g = gravityRef.current;
        const alpha = 0.85;
        if (!g.initialized) {
          g.x = withG.x;
          g.y = withG.y;
          g.z = withG.z;
          g.initialized = true;
        } else {
          g.x = alpha * g.x + (1 - alpha) * withG.x;
          g.y = alpha * g.y + (1 - alpha) * withG.y;
          g.z = alpha * g.z + (1 - alpha) * withG.z;
        }
        ingestSample(withG.x - g.x, withG.y - g.y, withG.z - g.z, 'Acelerógrafo Móvil');
      }
    };

    window.addEventListener('devicemotion', handleMotion);

    const checkTimer = window.setTimeout(() => {
      if (!gotRealReading) {
        setStatusMessage(
          'Sensor escuchando sin lecturas de hardware (común en PC). Puedes activar el Simulador de Onda.'
        );
      }
    }, 1600);

    cleanupSensorRef.current = () => {
      window.removeEventListener('devicemotion', handleMotion);
      window.clearTimeout(checkTimer);
    };
  }, [ingestSample, stopMonitoring]);

  const startMonitoring = useCallback(
    async (overrideMode?: 'device' | 'simulator') => {
      unlockSeismicAudio();
      const targetMode = overrideMode ?? configRef.current.mode;
      if (targetMode === 'simulator') {
        stopMonitoring();
        startSimulatorLoop();
      } else {
        await startDeviceSensor();
      }
    },
    [startDeviceSensor, startSimulatorLoop, stopMonitoring]
  );

  const triggerSimulatedPulse = useCallback(
    (intensity: 'micro' | 'moderate' | 'strong') => {
      unlockSeismicAudio();
      if (status !== 'monitoring') {
        stopMonitoring();
        startSimulatorLoop();
      }
      const pulse = generateSyntheticSeismicPulse(intensity, 50);
      simQueueRef.current.push(...pulse);
    },
    [startSimulatorLoop, status, stopMonitoring]
  );

  const resetSessionPeak = useCallback(() => {
    peakSessionGRef.current = 0;
    setTelemetry((prev) => ({ ...prev, peakSessionG: 0 }));
  }, []);

  const triggerTestAlert = useCallback(() => {
    unlockSeismicAudio();
    const cfg = configRef.current;
    const popupId = `test-${Date.now()}`;
    const testPga = Math.max(cfg.alertThresholdG, 0.12);

    if (cfg.soundEnabled) {
      playSeismicAlertTone('Significativo', cfg.soundId);
    }

    if (cfg.vibrateEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([260, 90, 260, 90, 400]);
      } catch {
        // ignore
      }
    }

    const hasAlexaCreds =
      cfg.alexa.provider === 'notifyme'
        ? Boolean(cfg.alexa.notifyMeAccessCode.trim())
        : cfg.alexa.provider === 'voicemonkey' && cfg.alexa.voiceMonkeyInputMode === 'fields'
          ? Boolean(cfg.alexa.voiceMonkeyToken.trim() && cfg.alexa.voiceMonkeyDevice.trim())
          : Boolean(cfg.alexa.webhookUrl.trim());

    setActiveAlertPopup({
      id: popupId,
      kind: 'test',
      title: 'Alerta de prueba emitida',
      detail: 'Verificación completada: popup central animado, perfil sonoro y vibración.',
      pgaG: testPga,
      mercalli: 'V',
      severity: 'Significativo',
      stationName: cfg.stationName,
      timestamp: Date.now(),
      alexaNote: cfg.alexa.enabled
        ? 'Enviando prueba a Alexa...'
        : hasAlexaCreds
          ? 'Envío automático a Alexa apagado (actívalo en la pestaña Alexa)'
          : undefined,
    });

    if (cfg.alexa.enabled) {
      const testMs2 = testPga * GRAVITY_MS2;
      triggerAlexaIfEnabled(
        popupId,
        testPga,
        'V',
        'Significativo',
        `Alerta de movimiento detectado. Prueba desde ${cfg.stationName}. Aceleración g máxima de ${testPga.toFixed(3)}, equivalente a ${testMs2.toFixed(2)} metros por segundo al cuadrado, nivel Significativo, escala Mercalli V.`
      );
    }
  }, [triggerAlexaIfEnabled]);

  const replayAlertSound = useCallback((severity: SeismicSeverity) => {
    unlockSeismicAudio();
    playSeismicAlertTone(severity, configRef.current.soundId);
  }, []);

  const previewSound = useCallback(() => {
    unlockSeismicAudio();
    playSeismicAlertTone('Significativo', configRef.current.soundId);
  }, []);

  useEffect(() => {
    return () => {
      stopMonitoring();
    };
  }, [stopMonitoring]);

  return {
    status,
    statusMessage,
    telemetry,
    samplesRef,
    activeAlertPopup,
    lastAlexaStatus,
    dismissAlertPopup: () => setActiveAlertPopup(null),
    replayAlertSound,
    previewSound,
    startMonitoring,
    stopMonitoring,
    triggerSimulatedPulse,
    resetSessionPeak,
    triggerTestAlert,
  };
}
