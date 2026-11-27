import { SeismicEvent, SensorConfig } from '../types/seismic';

const EVENTS_KEY = 'mobilesensor_events_v1';
const CONFIG_KEY = 'mobilesensor_config_v1';

export const DEFAULT_CONFIG: SensorConfig = {
  thresholdG: 0.035,
  alertThresholdG: 0.06,
  staLtaRatio: 2.5,
  soundEnabled: true,
  soundId: 'sirena_sismica',
  vibrateEnabled: true,
  mode: 'device',
  stationName: 'Estación Móvil Beta',
  themeMode: 'system',
  alexa: {
    enabled: false,
    provider: 'voicemonkey',
    webhookUrl: '',
    notifyMeAccessCode: '',
    voiceMonkeyInputMode: 'fields',
    voiceMonkeyVersion: 'v3',
    voiceMonkeyToken: '',
    voiceMonkeyDevice: '',
    backendUrl: '',
  },
};

export function loadEvents(): SeismicEvent[] {
  try {
    const raw = localStorage.getItem(EVENTS_KEY) ?? localStorage.getItem('terrapulso_events_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEvents(events: SeismicEvent[]): void {
  try {
    const trimmed = events.slice(0, 120);
    localStorage.setItem(EVENTS_KEY, JSON.stringify(trimmed));
  } catch {
    try {
      const compact = events.slice(0, 40);
      localStorage.setItem(EVENTS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore unrecoverable storage quota errors
    }
  }
}

export function loadConfig(): SensorConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY) ?? localStorage.getItem('terrapulso_config_v1');
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG,
      ...parsed,
      alexa: {
        ...DEFAULT_CONFIG.alexa,
        ...(parsed?.alexa ?? {}),
      },
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveConfig(config: SensorConfig): void {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}
