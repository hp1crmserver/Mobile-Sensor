import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  History,
  Play,
  Radio,
  RotateCcw,
  Sliders,
  Square,
} from 'lucide-react';
import { AlexaIntegrationPanel } from './components/AlexaIntegrationPanel';
import { CalibrationPanel } from './components/CalibrationPanel';
import { EventHistoryList } from './components/EventHistoryList';
import { EventWaveformModal } from './components/EventWaveformModal';
import { HistoryTimelineChart } from './components/HistoryTimelineChart';
import { SeismicAlertPopup } from './components/SeismicAlertPopup';
import { SeismographCanvas } from './components/SeismographCanvas';
import { useSeismicMonitor } from './hooks/useSeismicMonitor';
import { AlexaConfig, SeismicEvent, SensorConfig, SensorMode } from './types/seismic';
import { exportEventPdf, exportHistoryPdf } from './utils/pdfExport';
import { unlockSeismicAudio } from './utils/seismicEngine';
import { loadConfig, loadEvents, saveConfig, saveEvents } from './utils/storage';

type MobileTab = 'monitor' | 'historial' | 'calibracion' | 'alexa';

export default function App() {
  const [config, setConfig] = useState<SensorConfig>(() => loadConfig());
  const [events, setEvents] = useState<SeismicEvent[]>(() => loadEvents());
  const [selectedEvent, setSelectedEvent] = useState<SeismicEvent | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>('monitor');

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    saveEvents(events);
  }, [events]);

  // Apply Light / Dark / System theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark =
        config.themeMode === 'dark' || (config.themeMode === 'system' && media.matches);
      root.classList.toggle('dark', isDark);
    };

    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [config.themeMode]);

  const handleEventRecorded = useCallback((event: SeismicEvent) => {
    setEvents((prev) => [event, ...prev]);
  }, []);

  // Unlock mobile audio hardware on the very first touch/tap anywhere in the app
  useEffect(() => {
    const handleFirstGesture = () => {
      unlockSeismicAudio();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true, once: true });
    window.addEventListener('touchstart', handleFirstGesture, { passive: true, once: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('touchstart', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, []);

  const {
    status,
    statusMessage,
    telemetry,
    samplesRef,
    activeAlertPopup,
    lastAlexaStatus,
    dismissAlertPopup,
    replayAlertSound,
    previewSound,
    startMonitoring,
    stopMonitoring,
    triggerSimulatedPulse,
    resetSessionPeak,
    triggerTestAlert,
  } = useSeismicMonitor(config, handleEventRecorded);

  const isRunning =
    status === 'monitoring' || status === 'calibrating' || status === 'requesting';

  const handleToggleSensor = () => {
    if (isRunning) {
      stopMonitoring();
    } else {
      startMonitoring();
    }
  };

  const handleChangeConfig = (next: Partial<SensorConfig>) => {
    setConfig((prev) => ({ ...prev, ...next }));
  };

  const handleChangeAlexa = (next: Partial<AlexaConfig>) => {
    setConfig((prev) => ({
      ...prev,
      alexa: { ...prev.alexa, ...next },
    }));
  };

  const handleSwitchMode = (mode: SensorMode) => {
    setConfig((prev) => ({ ...prev, mode }));
    if (isRunning) {
      startMonitoring(mode);
    }
  };

  const handleDeleteEvent = (id: string) => {
    setEvents((prev) => prev.filter((e) => e.id !== id));
    if (selectedEvent?.id === id) {
      setSelectedEvent(null);
    }
  };

  const handleClearAll = () => {
    setEvents([]);
    setSelectedEvent(null);
  };

  const scrollToSection = (sectionId: string, tab?: MobileTab) => {
    if (tab) setMobileTab(tab);
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 40);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 transition-colors">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <a
            href="#monitor"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('monitor', 'monitor');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Mobile Sensor Versión Beta
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#monitor"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Monitor
            </a>
            <a
              href="#graficos"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Gráficos
            </a>
            <a
              href="#historial"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Historial
            </a>
            <a
              href="#alexa"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Alexa
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleToggleSensor}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                isRunning
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'bg-slate-900 dark:bg-cyan-700 text-white hover:bg-slate-800 dark:hover:bg-cyan-600'
              }`}
            >
              {isRunning ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Detener Sensor
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Activar Sensor
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-12 space-y-6">
        {/* Asymmetric Split Console: Calibration Column + Seismograph Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
          {/* Left Calibration Column */}
          <div
            id="calibracion"
            className={`${mobileTab === 'calibracion' ? 'block' : 'hidden'} lg:block scroll-mt-20`}
          >
            <CalibrationPanel
              config={config}
              status={status}
              onChangeConfig={handleChangeConfig}
              onSwitchMode={handleSwitchMode}
              onTestAlert={triggerTestAlert}
              onPreviewSound={previewSound}
              onTriggerPulse={(intensity) => {
                setMobileTab('monitor');
                triggerSimulatedPulse(intensity);
              }}
            />
          </div>

          {/* Right Main Seismograph & Telemetry Stage */}
          <section
            id="monitor"
            className={`${mobileTab === 'monitor' ? 'block' : 'hidden'} lg:block space-y-4 min-w-0 scroll-mt-20`}
          >
            {/* Status Telemetry Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl transition-colors">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`text-xs font-mono font-medium shrink-0 ${
                    status === 'monitoring'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : status === 'denied' || status === 'unsupported'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {status === 'monitoring'
                    ? '● Operativo'
                    : status === 'calibrating'
                      ? '▲ Calibrando'
                      : status === 'denied'
                        ? '✖ Sin permiso'
                        : status === 'unsupported'
                          ? '✖ Sin sensor HW'
                          : '○ Inactivo'}
                </span>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate">{statusMessage}</p>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                <span className="hidden sm:inline">{config.stationName}</span>
                <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                  ·
                </span>
                <span>{telemetry.sampleRateHz} Hz</span>
                <button
                  type="button"
                  onClick={triggerTestAlert}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 font-sans text-xs font-medium text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 dark:hover:bg-cyan-900/70 border border-cyan-200 dark:border-cyan-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Bell className="w-3.5 h-3.5" />
                  Probar alerta
                </button>
              </div>
            </div>

            {/* Live 3-Axis Seismograph Canvas */}
            <SeismographCanvas
              samplesRef={samplesRef}
              thresholdG={config.thresholdG}
              alertThresholdG={config.alertThresholdG}
              status={status}
              isEventActive={telemetry.isEventActive}
            />

            {/* 4-Column Tabular KPI Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Aceleración Actual
                </div>
                <div className="mt-1.5 flex items-baseline">
                  <span className="text-2xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {telemetry.magG.toFixed(4)}
                  </span>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 ml-1.5">g</span>
                </div>
                <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {telemetry.magMs2.toFixed(3)} m/s²
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Pico de Sesión
                  </span>
                  <button
                    type="button"
                    onClick={resetSessionPeak}
                    aria-label="Reiniciar pico de sesión"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors p-0.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="mt-1.5 flex items-baseline">
                  <span className="text-2xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {telemetry.peakSessionG.toFixed(4)}
                  </span>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 ml-1.5">g</span>
                </div>
                <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  Umbral alerta: {config.alertThresholdG.toFixed(2)} g
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Ratio STA / LTA
                </div>
                <div className="mt-1.5 flex items-baseline">
                  <span className="text-2xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {telemetry.staLta.toFixed(2)}
                  </span>
                  <span className="text-xs font-mono text-slate-400 dark:text-slate-500 ml-1.5">x</span>
                </div>
                <div className="mt-1 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  X {telemetry.x.toFixed(2)} · Y {telemetry.y.toFixed(2)} · Z {telemetry.z.toFixed(2)}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 transition-colors">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Intensidad Mercalli
                </div>
                <div className="mt-1.5 flex items-baseline">
                  <span className="text-2xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    MMI {telemetry.mercalli}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  Nivel: <span className="font-medium text-slate-800 dark:text-slate-200">{telemetry.severity}</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Interactive Historical Charts & Detailed Event Log */}
        <section
          id="graficos"
          className={`${mobileTab === 'historial' || mobileTab === 'monitor' ? 'block' : 'hidden'} lg:block scroll-mt-20`}
        >
          <HistoryTimelineChart
            events={events}
            alertThresholdG={config.alertThresholdG}
            onSelectEvent={(ev) => setSelectedEvent(ev)}
          />
        </section>

        <section
          id="historial"
          className={`${mobileTab === 'historial' ? 'block' : 'hidden'} lg:block scroll-mt-20`}
        >
          <EventHistoryList
            events={events}
            onInspect={(ev) => setSelectedEvent(ev)}
            onExportSinglePdf={(ev) => exportEventPdf(ev, config)}
            onExportAllPdf={(filtered) => exportHistoryPdf(filtered, config)}
            onDeleteEvent={handleDeleteEvent}
            onClearAll={handleClearAll}
          />
        </section>

        {/* Alexa Integration & Viability Panel */}
        <div className={`${mobileTab === 'alexa' || mobileTab === 'calibracion' ? 'block' : 'hidden'} lg:block`}>
          <AlexaIntegrationPanel
            alexa={config.alexa}
            stationName={config.stationName}
            lastAlexaStatus={lastAlexaStatus}
            onChangeAlexa={handleChangeAlexa}
          />
        </div>
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation (< 15% mobile viewport height) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4 transition-colors"
      >
        <button
          type="button"
          onClick={() => scrollToSection('monitor', 'monitor')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            mobileTab === 'monitor'
              ? 'text-cyan-700 dark:text-cyan-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Activity className="w-5 h-5" />
          <span className="text-[11px] mt-0.5">Monitor</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('historial', 'historial')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            mobileTab === 'historial'
              ? 'text-cyan-700 dark:text-cyan-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <History className="w-5 h-5" />
          <span className="text-[11px] mt-0.5">Historial ({events.length})</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('calibracion', 'calibracion')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            mobileTab === 'calibracion'
              ? 'text-cyan-700 dark:text-cyan-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Sliders className="w-5 h-5" />
          <span className="text-[11px] mt-0.5">Ajustes</span>
        </button>

        <button
          type="button"
          onClick={() => scrollToSection('alexa', 'alexa')}
          className={`flex flex-col items-center justify-center min-h-[44px] ${
            mobileTab === 'alexa'
              ? 'text-cyan-700 dark:text-cyan-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Radio className="w-5 h-5" />
          <span className="text-[11px] mt-0.5">Alexa</span>
        </button>
      </nav>

      {/* Event Waveform Detail Modal */}
      {selectedEvent && (
        <EventWaveformModal
          event={selectedEvent}
          config={config}
          onClose={() => setSelectedEvent(null)}
          onExportPdf={(ev) => exportEventPdf(ev, config)}
        />
      )}

      {/* Centered Animated Alert & Test Notification Popup */}
      <SeismicAlertPopup
        alert={activeAlertPopup}
        onDismiss={dismissAlertPopup}
        onReplaySound={replayAlertSound}
      />
    </div>
  );
}
