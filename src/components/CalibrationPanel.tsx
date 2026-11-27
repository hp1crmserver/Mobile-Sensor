import React from 'react';
import {
  Activity,
  Bell,
  Monitor,
  Moon,
  Smartphone,
  Sun,
  Vibrate,
  Volume2,
} from 'lucide-react';
import {
  AlertSoundId,
  SensorConfig,
  SensorMode,
  SensorStatus,
  ThemeMode,
} from '../types/seismic';
import { ALERT_SOUND_OPTIONS } from '../utils/seismicEngine';

interface CalibrationPanelProps {
  config: SensorConfig;
  status: SensorStatus;
  onChangeConfig: (next: Partial<SensorConfig>) => void;
  onSwitchMode: (mode: SensorMode) => void;
  onTestAlert: () => void;
  onPreviewSound: () => void;
  onTriggerPulse: (intensity: 'micro' | 'moderate' | 'strong') => void;
}

export const CalibrationPanel: React.FC<CalibrationPanelProps> = ({
  config,
  status,
  onChangeConfig,
  onSwitchMode,
  onTestAlert,
  onPreviewSound,
  onTriggerPulse,
}) => {
  return (
    <aside className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 transition-colors">
      {/* Theme Mode Selector (Claro / Oscuro / Sistema) */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Apariencia
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {config.themeMode === 'light'
              ? 'Claro'
              : config.themeMode === 'dark'
                ? 'Oscuro'
                : 'Sistema'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              { id: 'light', label: 'Claro', Icon: Sun },
              { id: 'dark', label: 'Oscuro', Icon: Moon },
              { id: 'system', label: 'Sistema', Icon: Monitor },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeConfig({ themeMode: id as ThemeMode })}
              className={`flex items-center justify-center gap-1.5 px-2 py-2 text-xs font-medium rounded-md transition-colors min-h-[38px] whitespace-nowrap ${
                config.themeMode === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Sensor Source Selector */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Fuente del Acelerógrafo
          </h3>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {status === 'monitoring' ? 'Activo' : 'Detenido'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => onSwitchMode('device')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors min-h-[40px] whitespace-nowrap ${
              config.mode === 'device'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            Sensor Móvil
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('simulator')}
            className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors min-h-[40px] whitespace-nowrap ${
              config.mode === 'simulator'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            Simulador
          </button>
        </div>
      </div>

      {/* Station Name */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
        <label
          htmlFor="station-name-input"
          className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
        >
          Nombre de Estación (para reportes PDF)
        </label>
        <input
          id="station-name-input"
          type="text"
          value={config.stationName}
          onChange={(e) => onChangeConfig({ stationName: e.target.value })}
          maxLength={48}
          className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:bg-white dark:focus:bg-slate-800"
          placeholder="Ej. Estación Móvil Beta"
        />
      </div>

      {/* Threshold Calibration */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Calibración de Umbrales
        </h3>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-600 dark:text-slate-400 font-medium">Umbral de Captura</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {config.thresholdG.toFixed(3)} g
            </span>
          </div>
          <input
            type="range"
            aria-label="Umbral de captura en g"
            min={0.01}
            max={0.25}
            step={0.005}
            value={config.thresholdG}
            onChange={(e) => {
              const nextTh = parseFloat(e.target.value);
              onChangeConfig({
                thresholdG: nextTh,
                alertThresholdG: Math.max(config.alertThresholdG, nextTh),
              });
            }}
            className="w-full accent-cyan-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
            <span>0.010 g (Alta sens.)</span>
            <span>0.250 g</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="text-slate-600 dark:text-slate-400 font-medium">
              Umbral de Alerta
            </span>
            <span className="font-mono font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
              {config.alertThresholdG.toFixed(3)} g
            </span>
          </div>
          <input
            type="range"
            aria-label="Umbral de alerta en g"
            min={0.02}
            max={0.5}
            step={0.01}
            value={config.alertThresholdG}
            onChange={(e) => {
              const nextAlert = parseFloat(e.target.value);
              onChangeConfig({
                alertThresholdG: nextAlert,
                thresholdG: Math.min(config.thresholdG, nextAlert),
              });
            }}
            className="w-full accent-rose-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
            <span>0.020 g (Leve+)</span>
            <span>0.500 g (Fuerte)</span>
          </div>
        </div>
      </div>

      {/* Sound Alert Options (6 profiles) & Vibration */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Alerta Sonora (6 perfiles)
          </h3>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={config.soundEnabled}
              onChange={(e) => onChangeConfig({ soundEnabled: e.target.checked })}
              className="w-4 h-4 accent-cyan-600 rounded cursor-pointer"
            />
            Activa
          </label>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Seleccionar tono de alerta sonora"
            value={config.soundId}
            onChange={(e) => onChangeConfig({ soundId: e.target.value as AlertSoundId })}
            className="flex-1 min-w-0 h-10 px-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            {ALERT_SOUND_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onPreviewSound}
            title="Escuchar tono seleccionado"
            className="inline-flex items-center gap-1.5 px-3 h-10 text-xs font-medium text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-800 rounded-lg hover:bg-cyan-100 dark:hover:bg-cyan-900/70 transition-colors shrink-0"
          >
            <Volume2 className="w-3.5 h-3.5" />
            Probar
          </button>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {ALERT_SOUND_OPTIONS.find((o) => o.id === config.soundId)?.description}
        </p>

        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer min-h-[36px]">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <Vibrate className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            Vibración del teléfono
          </span>
          <input
            type="checkbox"
            checked={config.vibrateEnabled}
            onChange={(e) => onChangeConfig({ vibrateEnabled: e.target.checked })}
            className="w-4 h-4 accent-cyan-600 rounded cursor-pointer"
          />
        </label>

        <button
          type="button"
          onClick={onTestAlert}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 rounded-lg transition-colors min-h-[44px]"
        >
          <Bell className="w-3.5 h-3.5" />
          Probar Alerta Emergente y Sonido
        </button>
      </div>

      {/* Wave Simulator Test Pulses */}
      <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Pulsos de Prueba Sísmica
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Inyecta una onda P+S sintética para validar alertas, Alexa y reportes PDF.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => onTriggerPulse('micro')}
            className="px-2 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors min-h-[44px]"
          >
            Leve
            <span className="block text-[10px] font-mono text-slate-500 dark:text-slate-400">
              0.05 g
            </span>
          </button>
          <button
            type="button"
            onClick={() => onTriggerPulse('moderate')}
            className="px-2 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60 rounded-lg transition-colors min-h-[44px]"
          >
            Moderado
            <span className="block text-[10px] font-mono text-amber-700 dark:text-amber-400">
              0.14 g
            </span>
          </button>
          <button
            type="button"
            onClick={() => onTriggerPulse('strong')}
            className="px-2 py-2.5 text-xs font-medium text-rose-900 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60 rounded-lg transition-colors min-h-[44px]"
          >
            Fuerte
            <span className="block text-[10px] font-mono text-rose-700 dark:text-rose-400">
              0.34 g
            </span>
          </button>
        </div>
      </div>
    </aside>
  );
};
