export type SeismicSeverity = 'Leve' | 'Moderado' | 'Significativo' | 'Severo';

export type SensorMode = 'device' | 'simulator';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AlertSoundId =
  | 'sirena_sismica'
  | 'alarma_eas'
  | 'sonar_pulso'
  | 'campana_alerta'
  | 'beep_digital'
  | 'gravedad_baja';

export type AlexaProvider = 'voicemonkey' | 'notifyme' | 'custom';

export interface AlexaConfig {
  enabled: boolean;
  provider: AlexaProvider;
  webhookUrl: string;
  notifyMeAccessCode: string;
  voiceMonkeyInputMode: 'fields' | 'url';
  voiceMonkeyVersion: 'v3' | 'v2';
  voiceMonkeyToken: string;
  voiceMonkeyDevice: string;
  backendUrl?: string;
}

export type SensorStatus =
  | 'inactive'
  | 'requesting'
  | 'calibrating'
  | 'monitoring'
  | 'unsupported'
  | 'denied';

export interface AccelSample {
  /** Unix timestamp in ms */
  t: number;
  /** X-axis dynamic acceleration in m/s^2 */
  x: number;
  /** Y-axis dynamic acceleration in m/s^2 */
  y: number;
  /** Z-axis dynamic acceleration in m/s^2 */
  z: number;
  /** 3D vector magnitude in m/s^2 */
  mag: number;
  /** 3D vector magnitude in g (1g = 9.80665 m/s^2) */
  magG: number;
}

export interface SeismicEvent {
  id: string;
  startedAt: number;
  endedAt: number;
  durationSec: number;
  /** Peak Ground Acceleration in g */
  pgaG: number;
  /** Peak Ground Acceleration in m/s^2 */
  pgaMs2: number;
  /** Root Mean Square acceleration in m/s^2 */
  rmsMs2: number;
  /** Peak STA/LTA ratio reached during the event */
  peakStaLta: number;
  /** Dominant frequency estimate in Hz */
  dominantFreqHz: number;
  /** Axis with highest absolute peak */
  dominantAxis: 'X' | 'Y' | 'Z';
  /** Modified Mercalli Intensity estimate (Roman numeral I-X) */
  mercalli: string;
  /** Mercalli numeric value 1-10 */
  mercalliNum: number;
  /** Classification */
  severity: SeismicSeverity;
  /** Source of detection */
  source: 'Acelerógrafo Móvil' | 'Simulador de Onda';
  /** Whether a push alert was triggered */
  alertSent: boolean;
  /** Downsampled or full waveform samples captured during the event */
  samples: AccelSample[];
}

export interface SensorConfig {
  /** Acceleration threshold in g to detect and log an event */
  thresholdG: number;
  /** Acceleration threshold in g to trigger automatic push alert */
  alertThresholdG: number;
  /** STA/LTA ratio threshold reference */
  staLtaRatio: number;
  /** Enable acoustic WebAudio alarm on significant events */
  soundEnabled: boolean;
  /** Selected sound alert profile */
  soundId: AlertSoundId;
  /** Enable device vibration on event */
  vibrateEnabled: boolean;
  /** Preferred sensor mode */
  mode: SensorMode;
  /** Station label for PDF reports */
  stationName: string;
  /** UI theme preference */
  themeMode: ThemeMode;
  /** Alexa Echo integration config */
  alexa: AlexaConfig;
}

export interface ChannelVisibility {
  x: boolean;
  y: boolean;
  z: boolean;
  mag: boolean;
}
