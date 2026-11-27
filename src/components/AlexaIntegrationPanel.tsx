import React, { useState } from 'react';
import { Radio, Send, ChevronDown, ChevronUp, Eye, EyeOff, AlertTriangle, Search } from 'lucide-react';
import { AlexaConfig, AlexaProvider } from '../types/seismic';

interface AlexaIntegrationPanelProps {
  alexa: AlexaConfig;
  stationName: string;
  lastAlexaStatus?: string | null;
  onChangeAlexa: (next: Partial<AlexaConfig>) => void;
}

interface VoiceMonkeyDeviceItem {
  id: string;
  name: string;
  type: string;
}

export const AlexaIntegrationPanel: React.FC<AlexaIntegrationPanelProps> = ({
  alexa,
  stationName,
  lastAlexaStatus,
  onChangeAlexa,
}) => {
  const [testing, setTesting] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const [detectingDevices, setDetectingDevices] = useState(false);
  const [detectedDevices, setDetectedDevices] = useState<VoiceMonkeyDeviceItem[]>([]);
  const [deviceLookupError, setDeviceLookupError] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const isConsoleWebUrl =
    alexa.provider === 'voicemonkey' &&
    alexa.voiceMonkeyInputMode === 'url' &&
    /\/\/(app|console|www)?\.?voicemonkey\.io(\/|$)/i.test(alexa.webhookUrl.trim());

  const handleDetectDevices = async () => {
    setDetectingDevices(true);
    setDeviceLookupError(null);
    setDetectedDevices([]);
    try {
      const res = await fetch('/api/alexa/voicemonkey-devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: alexa.voiceMonkeyToken }),
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        setDeviceLookupError(
          'Esta vista está en modo estático (ej. GitHub Pages) sin servidor Node/Express activo para /api/alexa.'
        );
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        devices?: VoiceMonkeyDeviceItem[];
      };
      if (!res.ok || !data.ok) {
        setDeviceLookupError(data.error || 'No se pudieron obtener los dispositivos.');
      } else if (!data.devices || data.devices.length === 0) {
        setDeviceLookupError('No se encontraron dispositivos Echo vinculados en tu cuenta Voice Monkey.');
      } else {
        setDetectedDevices(data.devices);
        if (!alexa.voiceMonkeyDevice.trim() && data.devices[0]?.id) {
          onChangeAlexa({ voiceMonkeyDevice: data.devices[0].id });
        }
      }
    } catch {
      setDeviceLookupError('Error de red al consultar dispositivos Voice Monkey.');
    } finally {
      setDetectingDevices(false);
    }
  };

  const handleTestAlexa = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/alexa/trigger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: alexa.provider,
          webhookUrl: alexa.webhookUrl,
          notifyMeAccessCode: alexa.notifyMeAccessCode,
          voiceMonkeyInputMode: alexa.voiceMonkeyInputMode,
          voiceMonkeyVersion: alexa.voiceMonkeyVersion,
          voiceMonkeyToken: alexa.voiceMonkeyToken,
          voiceMonkeyDevice: alexa.voiceMonkeyDevice,
          announcement: `Alerta de movimiento detectado. Prueba desde ${stationName}. Aceleración g máxima de 0.120, equivalente a 1.18 metros por segundo al cuadrado, nivel Significativo, escala Mercalli V.`,
          pgaG: 0.12,
          mercalli: 'V',
          severity: 'Significativo',
          stationName,
        }),
      });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) {
        setTestResult({
          ok: false,
          message:
            'El proxy /api/alexa no está disponible en hosting estático (GitHub Pages). Para Alexa usa Render, Railway, Docker o npm start.',
        });
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
        provider?: string;
      };
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.error || 'No se pudo completar el envío hacia Alexa.',
        });
      } else {
        const autoEnabledNow = !alexa.enabled;
        if (autoEnabledNow) {
          onChangeAlexa({ enabled: true });
        }
        setTestResult({
          ok: true,
          message: autoEnabledNow
            ? `Señal enviada a Alexa (${data.detail ?? 'OK'}). Envío automático activado.`
            : `Señal enviada a Alexa (${data.detail ?? 'OK'}).`,
        });
      }
    } catch {
      setTestResult({
        ok: false,
        message: 'Error de red al contactar el servidor de integración.',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <section
      id="alexa"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5 transition-colors scroll-mt-20"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Radio className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            Conexión con Dispositivos Amazon Alexa
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
            Envía anuncios de voz automáticos a tus altavoces Echo cuando el acelerógrafo detecte un sismo o al disparar una alerta de prueba.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer min-h-[40px]">
          <input
            type="checkbox"
            checked={alexa.enabled}
            onChange={(e) => onChangeAlexa({ enabled: e.target.checked })}
            className="w-4 h-4 accent-cyan-600 rounded cursor-pointer"
          />
          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
            {alexa.enabled ? 'Envío automático activo' : 'Envío automático apagado'}
          </span>
        </label>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="space-y-4">
          {/* Provider Segmented Tabs */}
          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Método de enlace con Alexa
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  { id: 'voicemonkey', label: 'Voice Monkey (Voz)' },
                  { id: 'notifyme', label: 'Notify Me (Skill)' },
                  { id: 'custom', label: 'Webhook / Skill Propia' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeAlexa({ provider: opt.id as AlexaProvider });
                    setTestResult(null);
                  }}
                  className={`px-3 py-2 text-xs font-medium rounded-md transition-colors min-h-[38px] whitespace-nowrap ${
                    alexa.provider === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {alexa.provider === 'voicemonkey' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
                  <button
                    type="button"
                    onClick={() => onChangeAlexa({ voiceMonkeyInputMode: 'fields' })}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      alexa.voiceMonkeyInputMode === 'fields'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Token + Device ID
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAlexa({ voiceMonkeyInputMode: 'url' })}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      alexa.voiceMonkeyInputMode === 'url'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    URL Completa
                  </button>
                </div>

                {alexa.voiceMonkeyInputMode === 'fields' && (
                  <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg gap-1">
                    {(['v3', 'v2'] as const).map((ver) => (
                      <button
                        key={ver}
                        type="button"
                        onClick={() => onChangeAlexa({ voiceMonkeyVersion: ver })}
                        className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                          alexa.voiceMonkeyVersion === ver
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        API {ver.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {alexa.voiceMonkeyInputMode === 'fields' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="vm-token"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                      >
                        Token de Voice Monkey
                      </label>
                      <div className="relative">
                        <input
                          id="vm-token"
                          type={showToken ? 'text' : 'password'}
                          value={alexa.voiceMonkeyToken}
                          onChange={(e) => onChangeAlexa({ voiceMonkeyToken: e.target.value })}
                          placeholder="Ej. a1b2c3d4e5..."
                          className="w-full h-10 pl-3 pr-10 text-sm font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowToken((v) => !v)}
                          aria-label={showToken ? 'Ocultar token' : 'Mostrar token'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label
                          htmlFor="vm-device"
                          className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                        >
                          Device ID (altavoz Echo)
                        </label>
                        {alexa.voiceMonkeyVersion === 'v3' && (
                          <button
                            type="button"
                            disabled={detectingDevices || !alexa.voiceMonkeyToken.trim()}
                            onClick={handleDetectDevices}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-700 dark:text-cyan-400 hover:underline disabled:opacity-45"
                          >
                            <Search className="w-3 h-3" />
                            {detectingDevices ? 'Buscando...' : 'Detectar Echo'}
                          </button>
                        )}
                      </div>
                      <input
                        id="vm-device"
                        type="text"
                        value={alexa.voiceMonkeyDevice}
                        onChange={(e) => onChangeAlexa({ voiceMonkeyDevice: e.target.value })}
                        placeholder="Ej. sala-echo-1"
                        className="w-full h-10 px-3 text-sm font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                  </div>

                  {deviceLookupError && (
                    <p className="text-xs text-rose-700 dark:text-rose-400">{deviceLookupError}</p>
                  )}

                  {detectedDevices.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                        Dispositivos detectados en Voice Monkey (toca uno para seleccionarlo):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {detectedDevices.map((dev) => (
                          <button
                            key={dev.id}
                            type="button"
                            onClick={() => onChangeAlexa({ voiceMonkeyDevice: dev.id })}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                              alexa.voiceMonkeyDevice === dev.id
                                ? 'bg-cyan-600 text-white border-cyan-600'
                                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-cyan-500'
                            }`}
                          >
                            {dev.name}
                            <span className="ml-1.5 font-mono opacity-75 text-[11px]">({dev.id})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <label
                    htmlFor="alexa-webhook-url"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    URL HTTPS de API Voice Monkey (debe iniciar con api-v3.voicemonkey.io o api-v2.voicemonkey.io)
                  </label>
                  <input
                    id="alexa-webhook-url"
                    type="url"
                    value={alexa.webhookUrl}
                    onChange={(e) => onChangeAlexa({ webhookUrl: e.target.value })}
                    placeholder="https://api-v3.voicemonkey.io/announce?token=...&device=..."
                    className="w-full h-10 px-3 text-sm font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                  {isConsoleWebUrl && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        Esa URL corresponde al panel web (HTML), no a la API de voz.
                      </span>
                      <button
                        type="button"
                        onClick={() => onChangeAlexa({ voiceMonkeyInputMode: 'fields' })}
                        className="font-semibold underline hover:no-underline"
                      >
                        Cambiar a Token + Device ID
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {alexa.provider === 'notifyme' && (
            <div>
              <label
                htmlFor="alexa-notifyme-code"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Access Code de la Skill Notify Me
              </label>
              <input
                id="alexa-notifyme-code"
                type="password"
                value={alexa.notifyMeAccessCode}
                onChange={(e) => onChangeAlexa({ notifyMeAccessCode: e.target.value })}
                placeholder="amzn1.ask.account.XXXX..."
                className="w-full h-10 px-3 text-sm font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          )}

          {alexa.provider === 'custom' && (
            <div>
              <label
                htmlFor="alexa-custom-url"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
              >
                URL HTTPS de tu Webhook / AWS Lambda Alexa Skill
              </label>
              <input
                id="alexa-custom-url"
                type="url"
                value={alexa.webhookUrl}
                onChange={(e) => onChangeAlexa({ webhookUrl: e.target.value })}
                placeholder="https://tu-endpoint.execute-api.us-east-1.amazonaws.com/prod/alerta"
                className="w-full h-10 px-3 text-sm font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={testing}
              onClick={handleTestAlexa}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 dark:bg-cyan-700 hover:bg-slate-800 dark:hover:bg-cyan-600 disabled:opacity-50 rounded-lg transition-colors min-h-[42px]"
            >
              <Send className="w-3.5 h-3.5" />
              {testing ? 'Enviando señal a Alexa...' : 'Probar Conexión con Alexa'}
            </button>

            {testResult && (
              <span
                className={`text-xs font-medium ${
                  testResult.ok
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {testResult.ok ? '● ' : '✖ '}
                {testResult.message}
              </span>
            )}
          </div>

          {lastAlexaStatus && (
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Último envío automático: {lastAlexaStatus}
            </p>
          )}
        </div>

        {/* Architectural Viability & Setup Guide */}
        <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Configuración Voice Monkey
            </span>
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 dark:text-cyan-400 hover:underline"
            >
              {showGuide ? 'Ocultar pasos' : 'Ver guía rápida'}
              {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Usa el endpoint <strong>Announcement (v2)</strong> o <strong>Announce (v3)</strong> (parámetro <code className="font-mono">speech</code>) con tu Token y Device ID para que Alexa hable el reporte sísmico en voz alta. Activa también <strong>Envío automático activo</strong> arriba.
          </p>

          {showGuide && (
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-1 border-t border-slate-200 dark:border-slate-700">
              <li>
                <strong className="text-slate-800 dark:text-slate-100">1. Voice Monkey v3 / v2:</strong>{' '}
                Entra a <em>app.voicemonkey.io</em>, abre <em>Settings → API</em> para copiar tu <em>Token</em> y abre <em>Devices</em> para copiar el <em>Device ID</em> (no pegues la URL de la barra del navegador).
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-100">2. Notify Me:</strong>{' '}
                Di <em>&quot;Alexa, abre Notify Me&quot;</em> para recibir tu Access Code por correo y encender el aviso luminoso/sonoro en tu Echo.
              </li>
              <li>
                <strong className="text-slate-800 dark:text-slate-100">3. Envío automático:</strong>{' '}
                Marca la casilla superior <em>Envío automático activo</em> para que cada sismo o prueba de alerta dispare el anuncio a Alexa.
              </li>
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};
