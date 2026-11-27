import { AccelSample, AlertSoundId, SeismicEvent, SeismicSeverity } from '../types/seismic';

export const GRAVITY_MS2 = 9.80665;

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

export const ALERT_SOUND_OPTIONS: Array<{
  id: AlertSoundId;
  label: string;
  description: string;
}> = [
  {
    id: 'sirena_sismica',
    label: 'Sirena Sísmica (Pulsos)',
    description: 'Barrido ascendente y descendente en pulsos de alta prioridad.',
  },
  {
    id: 'alarma_eas',
    label: 'Alerta Temprana (EAS)',
    description: 'Doble frecuencia simultánea (853 Hz + 960 Hz) estilo emergencia civil.',
  },
  {
    id: 'sonar_pulso',
    label: 'Pulso Sonar Profundo',
    description: 'Eco resonante descendente de telemetría geofísica.',
  },
  {
    id: 'campana_alerta',
    label: 'Campana de Laboratorio',
    description: 'Tríada armónica metálica de alta claridad.',
  },
  {
    id: 'beep_digital',
    label: 'Bip Digital Rápido',
    description: 'Secuencia rápida de tonos agudos tipo osciloscopio.',
  },
  {
    id: 'gravedad_baja',
    label: 'Tono Subgrave Sísmico',
    description: 'Modulación grave intensa diferenciada de tonos telefónicos.',
  },
];

export function estimateMercalli(pgaG: number): {
  mercalli: string;
  mercalliNum: number;
  severity: SeismicSeverity;
  description: string;
} {
  let num = 1;
  if (pgaG < 0.0017) num = 1;
  else if (pgaG < 0.014) num = 2;
  else if (pgaG < 0.039) num = 3;
  else if (pgaG < 0.092) num = 4;
  else if (pgaG < 0.18) num = 5;
  else if (pgaG < 0.34) num = 6;
  else if (pgaG < 0.65) num = 7;
  else if (pgaG < 1.24) num = 8;
  else num = 9;

  let severity: SeismicSeverity = 'Leve';
  let description = 'Vibración apenas perceptible por instrumentos sensibles.';

  if (num >= 7) {
    severity = 'Severo';
    description = 'Sacudida muy fuerte con potencial de daño estructural moderado a grave.';
  } else if (num >= 5) {
    severity = 'Significativo';
    description = 'Movimiento claramente perceptible; oscilación de objetos y ventanas.';
  } else if (num >= 4) {
    severity = 'Moderado';
    description = 'Vibración moderada en interiores similar al paso de un vehículo pesado.';
  } else {
    severity = 'Leve';
    description = 'Microsismo o vibración leve de baja energía.';
  }

  return {
    mercalli: ROMAN_NUMERALS[num - 1] ?? 'I',
    mercalliNum: num,
    severity,
    description,
  };
}

export function computeStaLta(samples: AccelSample[]): number {
  if (samples.length < 15) return 1.0;

  const latestT = samples[samples.length - 1].t;
  const staWindowMs = 350;
  const ltaWindowMs = 6000;

  let staSum = 0;
  let staCount = 0;
  let ltaSum = 0;
  let ltaCount = 0;

  for (let i = samples.length - 1; i >= 0; i--) {
    const dt = latestT - samples[i].t;
    if (dt > ltaWindowMs) break;
    const val = samples[i].magG;
    ltaSum += val;
    ltaCount++;
    if (dt <= staWindowMs) {
      staSum += val;
      staCount++;
    }
  }

  if (staCount === 0 || ltaCount === 0) return 1.0;
  const sta = staSum / staCount;
  const lta = Math.max(ltaSum / ltaCount, 0.0025);
  return Number((sta / lta).toFixed(2));
}

export function estimateDominantFrequency(samples: AccelSample[], axis: 'X' | 'Y' | 'Z'): number {
  if (samples.length < 6) return 0;
  const durationSec = Math.max((samples[samples.length - 1].t - samples[0].t) / 1000, 0.2);

  const values = samples.map((s) => (axis === 'X' ? s.x : axis === 'Y' ? s.y : s.z));
  const mean = values.reduce((acc, v) => acc + v, 0) / values.length;

  let crossings = 0;
  let prev = values[0] - mean;
  for (let i = 1; i < values.length; i++) {
    const curr = values[i] - mean;
    if ((prev < 0 && curr >= 0) || (prev > 0 && curr <= 0)) {
      crossings++;
    }
    prev = curr;
  }

  const freq = crossings / (2 * durationSec);
  return Number(Math.min(Math.max(freq, 0.5), 35).toFixed(1));
}

export function buildSeismicEvent(
  samples: AccelSample[],
  peakStaLta: number,
  source: 'Acelerógrafo Móvil' | 'Simulador de Onda',
  alertSent: boolean
): SeismicEvent {
  const safeSamples =
    samples.length > 0 ? samples : [{ t: Date.now(), x: 0, y: 0, z: 0, mag: 0, magG: 0 }];
  const startedAt = safeSamples[0].t;
  const endedAt = safeSamples[safeSamples.length - 1].t;
  const durationSec = Number(Math.max((endedAt - startedAt) / 1000, 0.3).toFixed(2));

  let maxMag = 0;
  let maxX = 0;
  let maxY = 0;
  let maxZ = 0;
  let sqSum = 0;

  for (const s of safeSamples) {
    if (s.mag > maxMag) maxMag = s.mag;
    const ax = Math.abs(s.x);
    const ay = Math.abs(s.y);
    const az = Math.abs(s.z);
    if (ax > maxX) maxX = ax;
    if (ay > maxY) maxY = ay;
    if (az > maxZ) maxZ = az;
    sqSum += s.mag * s.mag;
  }

  const pgaMs2 = Number(maxMag.toFixed(3));
  const pgaG = Number((maxMag / GRAVITY_MS2).toFixed(4));
  const rmsMs2 = Number(Math.sqrt(sqSum / safeSamples.length).toFixed(3));

  let dominantAxis: 'X' | 'Y' | 'Z' = 'X';
  if (maxY >= maxX && maxY >= maxZ) dominantAxis = 'Y';
  else if (maxZ >= maxX && maxZ >= maxY) dominantAxis = 'Z';

  const dominantFreqHz = estimateDominantFrequency(safeSamples, dominantAxis);
  const { mercalli, mercalliNum, severity } = estimateMercalli(pgaG);

  const maxPoints = 360;
  let storedSamples = safeSamples;
  if (safeSamples.length > maxPoints) {
    const step = safeSamples.length / maxPoints;
    storedSamples = [];
    for (let i = 0; i < maxPoints; i++) {
      storedSamples.push(safeSamples[Math.floor(i * step)]);
    }
  }

  return {
    id: `ev-${startedAt}-${Math.random().toString(36).slice(2, 6)}`,
    startedAt,
    endedAt,
    durationSec,
    pgaG,
    pgaMs2,
    rmsMs2,
    peakStaLta: Number(Math.max(peakStaLta, 1.0).toFixed(2)),
    dominantFreqHz,
    dominantAxis,
    mercalli,
    mercalliNum,
    severity,
    source,
    alertSent,
    samples: storedSamples,
  };
}

export function generateSyntheticSeismicPulse(
  intensity: 'micro' | 'moderate' | 'strong',
  sampleRateHz = 50
): Array<{ x: number; y: number; z: number }> {
  const configs = {
    micro: { durationSec: 3.6, peakG: 0.048, freqBase: 6.2 },
    moderate: { durationSec: 5.0, peakG: 0.145, freqBase: 4.1 },
    strong: { durationSec: 6.5, peakG: 0.34, freqBase: 2.8 },
  };
  const cfg = configs[intensity];
  const totalSteps = Math.floor(cfg.durationSec * sampleRateHz);
  const peakMs2 = cfg.peakG * GRAVITY_MS2;
  const out: Array<{ x: number; y: number; z: number }> = [];

  for (let i = 0; i < totalSteps; i++) {
    const u = i / totalSteps;
    const tSec = i / sampleRateHz;

    let envelope = 0;
    if (u < 0.08) {
      envelope = 0.02;
    } else if (u < 0.25) {
      envelope = 0.24 * Math.sin(((u - 0.08) / 0.17) * Math.PI);
    } else {
      const sProgress = (u - 0.25) / 0.75;
      const attack = Math.min(sProgress / 0.12, 1);
      const decay = Math.exp(-3.6 * Math.max(sProgress - 0.1, 0));
      envelope = attack * decay;
    }

    const noise = () => (Math.random() - 0.5) * 0.06;
    const x =
      peakMs2 *
      envelope *
      (0.82 * Math.sin(2 * Math.PI * cfg.freqBase * tSec) +
        0.25 * Math.sin(2 * Math.PI * (cfg.freqBase * 2.1) * tSec) +
        noise());
    const y =
      peakMs2 *
      envelope *
      (0.68 * Math.cos(2 * Math.PI * (cfg.freqBase * 0.92) * tSec + 0.7) +
        0.22 * Math.sin(2 * Math.PI * (cfg.freqBase * 1.8) * tSec) +
        noise());
    const z =
      peakMs2 *
      envelope *
      (0.45 * Math.sin(2 * Math.PI * (cfg.freqBase * 1.35) * tSec + 1.4) +
        0.18 * Math.cos(2 * Math.PI * (cfg.freqBase * 2.7) * tSec) +
        noise());

    out.push({ x, y, z });
  }

  return out;
}

// ---------------------------------------------------------------------------
// Dual Mobile-Resilient Audio Engine:
// 1. PCM WAV Data-URI played via unlocked HTMLAudioElement (works reliably on iOS/Android speakers)
// 2. Awaited Web Audio API AudioContext fallback
// ---------------------------------------------------------------------------

let sharedAudioCtx: AudioContext | null = null;
let sharedAudioElement: HTMLAudioElement | null = null;
const wavCache = new Map<string, string>();
let audioUnlocked = false;

// 100ms silent PCM WAV for reliable mobile HTMLAudioElement unlocking
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function getOrCreateAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudioElement) {
    sharedAudioElement = new Audio();
    sharedAudioElement.preload = 'auto';
    sharedAudioElement.setAttribute('playsinline', 'true');
  }
  return sharedAudioElement;
}

function encodePcmWavDataUri(samples: Float32Array, sampleRate = 22050): string {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // linear PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function buildAlertWavDataUri(severity: SeismicSeverity, soundId: AlertSoundId): string {
  const key = `${soundId}:${severity}`;
  const cached = wavCache.get(key);
  if (cached) return cached;

  const sampleRate = 22050;
  const isUrgent = severity === 'Severo' || severity === 'Significativo';
  const durationSec = soundId === 'campana_alerta' ? 1.1 : 1.25;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(totalSamples);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let val = 0;

    switch (soundId) {
      case 'alarma_eas': {
        const cycle = t % 0.34;
        const active = cycle < 0.25;
        if (active) {
          const env = Math.min(cycle / 0.015, 1) * Math.min((0.25 - cycle) / 0.015, 1);
          const s1 = Math.sin(2 * Math.PI * 853 * t);
          const s2 = Math.sin(2 * Math.PI * 960 * t);
          val = 0.42 * env * (s1 + s2);
        }
        break;
      }

      case 'sonar_pulso': {
        const period = 0.42;
        const localT = t % period;
        if (localT < 0.38) {
          const freq = 680 * Math.pow(0.35, localT / 0.38);
          const env = Math.min(localT / 0.015, 1) * Math.exp(-6.5 * localT);
          val = 0.85 * env * Math.sin(2 * Math.PI * freq * localT);
        }
        break;
      }

      case 'campana_alerta': {
        const notes = [880, 1108.73, 1318.51];
        notes.forEach((f, idx) => {
          const start = idx * 0.14;
          if (t >= start) {
            const dt = t - start;
            const env = Math.min(dt / 0.01, 1) * Math.exp(-5.0 * dt);
            val += 0.38 * env * (Math.sin(2 * Math.PI * f * dt) + 0.35 * Math.sin(4 * Math.PI * f * dt));
          }
        });
        break;
      }

      case 'beep_digital': {
        const step = Math.floor(t / 0.15);
        const localT = t % 0.15;
        const maxSteps = isUrgent ? 7 : 5;
        if (step < maxSteps && localT < 0.095) {
          const freq = step % 2 === 0 ? 1280 : 1040;
          const env = Math.min(localT / 0.008, 1) * Math.min((0.095 - localT) / 0.008, 1);
          val = 0.82 * env * Math.sin(2 * Math.PI * freq * localT);
        }
        break;
      }

      case 'gravedad_baja': {
        const period = 0.38;
        const localT = t % period;
        if (localT < 0.32) {
          const u = localT / 0.32;
          const freq = 190 + 180 * Math.sin(Math.PI * u);
          const env = Math.min(localT / 0.02, 1) * Math.min((0.32 - localT) / 0.03, 1);
          // Rich harmonic content so small phone speakers project low tones clearly
          val =
            0.55 *
            env *
            (Math.sin(2 * Math.PI * freq * localT) +
              0.55 * Math.sin(2 * Math.PI * freq * 2 * localT) +
              0.3 * Math.sin(2 * Math.PI * freq * 3 * localT));
        }
        break;
      }

      case 'sirena_sismica':
      default: {
        const period = 0.3;
        const localT = t % period;
        if (localT < 0.23) {
          const u = localT / 0.23;
          const base = severity === 'Severo' ? 920 : severity === 'Significativo' ? 820 : 680;
          const freq = base + 220 * Math.sin(Math.PI * u);
          const env = Math.min(localT / 0.015, 1) * Math.min((0.23 - localT) / 0.02, 1);
          val =
            0.65 *
            env *
            (Math.sin(2 * Math.PI * freq * localT) +
              0.35 * Math.sin(2 * Math.PI * freq * 2 * localT));
        }
        break;
      }
    }

    out[i] = val;
  }

  const uri = encodePcmWavDataUri(out, sampleRate);
  wavCache.set(key, uri);
  return uri;
}

/**
 * Unlocks both iOS/Android HTMLAudioElement and Web AudioContext synchronously on user tap.
 */
export function unlockSeismicAudio(): void {
  try {
    // Enable iOS Safari audioSession playback mode so alarms sound even on silent switch when supported
    const navWithAudio = navigator as unknown as {
      audioSession?: { type: string };
    };
    if (navWithAudio?.audioSession) {
      navWithAudio.audioSession.type = 'playback';
    }
  } catch {
    // ignore
  }

  try {
    const ctx = getOrCreateAudioContext();
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const buffer = ctx.createBuffer(1, 1, 22050);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    }
  } catch {
    // ignore
  }

  if (!audioUnlocked) {
    try {
      const audioEl = getOrCreateAudioElement();
      if (audioEl) {
        audioEl.src = SILENT_WAV_DATA_URI;
        audioEl.volume = 0.01;
        const p = audioEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            audioEl.pause();
            audioEl.currentTime = 0;
            audioEl.volume = 1;
            audioUnlocked = true;
          }).catch(() => {});
        }
      }
    } catch {
      // ignore
    }
  }
}

async function playViaWebAudioFallback(severity: SeismicSeverity, soundId: AlertSoundId): Promise<void> {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const now = ctx.currentTime + 0.03;
    const isUrgent = severity === 'Severo' || severity === 'Significativo';
    const pulses = isUrgent ? 4 : 3;
    const baseFreq =
      soundId === 'gravedad_baja'
        ? 260
        : soundId === 'sonar_pulso'
          ? 580
          : soundId === 'beep_digital'
            ? 1200
            : 820;

    for (let i = 0; i < pulses; i++) {
      const start = now + i * 0.26;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = soundId === 'alarma_eas' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.32, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.21);
    }
  } catch {
    // Audio playback blocked
  }
}

/**
 * Plays one of 6 distinct acoustic seismic alert profiles using an unlocked HTMLAudioElement
 * with awaited Web Audio API fallback for maximum mobile compatibility.
 */
export function playSeismicAlertTone(
  severity: SeismicSeverity,
  soundId: AlertSoundId = 'sirena_sismica'
): void {
  try {
    const wavUri = buildAlertWavDataUri(severity, soundId);
    const audioEl = getOrCreateAudioElement();
    if (audioEl) {
      audioEl.pause();
      audioEl.src = wavUri;
      audioEl.currentTime = 0;
      audioEl.volume = 1.0;
      const playPromise = audioEl.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          playViaWebAudioFallback(severity, soundId);
        });
      }
      return;
    }
  } catch {
    // Fall back to Web Audio API
  }

  playViaWebAudioFallback(severity, soundId);
}
