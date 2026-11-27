import { AlexaConfig, SeismicSeverity } from '../types/seismic';

export interface VoiceMonkeyDeviceItem {
  id: string;
  name: string;
  type: string;
}

export interface AlexaTriggerParams {
  alexa: AlexaConfig;
  announcement: string;
  pgaG: number;
  mercalli: string;
  severity: SeismicSeverity;
  stationName: string;
}

export interface AlexaTriggerResult {
  ok: boolean;
  detail?: string;
  error?: string;
  mode?: 'backend' | 'direct';
}

export interface AlexaDeviceLookupResult {
  ok: boolean;
  devices?: VoiceMonkeyDeviceItem[];
  error?: string;
}

function normalizeBackendBaseUrl(raw?: string): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return parsed.origin + parsed.pathname.replace(/\/+$/, '');
    }
  } catch {
    return '';
  }
  return '';
}

function buildDirectGetUrl(alexa: AlexaConfig, announcement: string): { url: string; label: string } {
  const msg = announcement.trim().slice(0, 260);

  if (alexa.provider === 'notifyme') {
    const code = alexa.notifyMeAccessCode.trim();
    if (!code || code.length < 12) {
      throw new Error('Código de acceso Notify Me inválido.');
    }
    const url = new URL('https://api.notifymyecho.com/v1/NotifyMe');
    url.searchParams.set('accessCode', code);
    url.searchParams.set('notification', msg);
    url.searchParams.set('title', 'Mobile Sensor Beta');
    return { url: url.toString(), label: 'Notify Me (directo)' };
  }

  if (alexa.provider === 'voicemonkey') {
    if (alexa.voiceMonkeyInputMode === 'fields') {
      const token = alexa.voiceMonkeyToken.trim();
      const device = alexa.voiceMonkeyDevice.trim();
      if (!token || !device) {
        throw new Error('Debes indicar el Token y el Device ID de Voice Monkey.');
      }
      if (/^https?:\/\//i.test(token) || /^https?:\/\//i.test(device)) {
        throw new Error(
          'Pegaste una URL dentro del campo Token o Device ID. Copia únicamente el API Token y el Device ID.'
        );
      }

      if (alexa.voiceMonkeyVersion === 'v2') {
        const url = new URL('https://api-v2.voicemonkey.io/announcement');
        url.searchParams.set('token', token);
        url.searchParams.set('device', device);
        url.searchParams.set('text', msg);
        return { url: url.toString(), label: 'Voice Monkey v2 (directo)' };
      }

      const url = new URL('https://api-v3.voicemonkey.io/announce');
      url.searchParams.set('token', token);
      url.searchParams.set('device', device);
      url.searchParams.set('speech', msg);
      return { url: url.toString(), label: 'Voice Monkey v3 (directo)' };
    }

    const rawUrl = alexa.webhookUrl.trim();
    if (!rawUrl) {
      throw new Error('Debes indicar la URL HTTPS de Voice Monkey o usar Token + Device ID.');
    }
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      throw new Error('Solo se permiten URLs HTTPS seguras.');
    }
    const lowerHost = parsed.hostname.toLowerCase();
    const lowerPath = parsed.pathname.toLowerCase();
    if (
      lowerHost === 'app.voicemonkey.io' ||
      lowerHost === 'console.voicemonkey.io' ||
      lowerHost === 'voicemonkey.io' ||
      lowerHost === 'www.voicemonkey.io'
    ) {
      throw new Error(
        `Pegaste la dirección del panel web (${lowerHost}). Cambia a "Token + Device ID" o usa https://api-v3.voicemonkey.io/announce?token=...&device=...`
      );
    }

    if (lowerHost.includes('api-v3.voicemonkey.io') || lowerPath.includes('/announce')) {
      parsed.searchParams.set('speech', msg);
    } else if (lowerPath.includes('/announcement')) {
      parsed.searchParams.set('text', msg);
    } else {
      if (!parsed.searchParams.has('text')) parsed.searchParams.set('text', msg);
      if (!parsed.searchParams.has('announcement')) parsed.searchParams.set('announcement', msg);
      if (!parsed.searchParams.has('speech')) parsed.searchParams.set('speech', msg);
    }

    return { url: parsed.toString(), label: 'Voice Monkey URL (directo)' };
  }

  throw new Error('CUSTOM_WEBHOOK_REQUIRES_POST');
}

async function dispatchDirectFromBrowser(params: AlexaTriggerParams): Promise<AlexaTriggerResult> {
  const { alexa, announcement, pgaG, mercalli, severity, stationName } = params;

  if (alexa.provider === 'custom') {
    const rawUrl = alexa.webhookUrl.trim();
    if (!rawUrl) {
      return { ok: false, error: 'Debes indicar una URL HTTPS válida para el webhook.' };
    }
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') {
        return { ok: false, error: 'Solo se permiten URLs HTTPS seguras.' };
      }
    } catch {
      return { ok: false, error: 'La URL del webhook no es válida.' };
    }

    try {
      const res = await fetch(parsed.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app: 'Mobile Sensor Versión Beta',
          event: 'seismic_alert',
          announcement,
          pgaG,
          mercalli,
          severity,
          stationName,
          timestamp: Date.now(),
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `Webhook respondió HTTP ${res.status}` };
      }
      return { ok: true, detail: 'Webhook ejecutado directamente', mode: 'direct' };
    } catch {
      return {
        ok: false,
        error:
          'El webhook bloqueó CORS desde GitHub Pages. Habilita CORS en tu webhook o configura un "Servidor Backend Alexa".',
      };
    }
  }

  let built: { url: string; label: string };
  try {
    built = buildDirectGetUrl(alexa, announcement);
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Configuración de Alexa inválida.',
    };
  }

  // Try standard CORS fetch first so we can verify real JSON status if the API allows CORS
  try {
    const res = await fetch(built.url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const text = await res.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = null;
    }

    if (!res.ok || parsed?.status === 'error' || parsed?.success === false || typeof parsed?.error === 'string') {
      const errMsg =
        (typeof parsed?.message === 'string' && parsed.message) ||
        (typeof parsed?.error === 'string' && parsed.error) ||
        `HTTP ${res.status}`;
      return { ok: false, error: `${built.label}: ${errMsg}` };
    }

    return {
      ok: true,
      detail: `${built.label} confirmado`,
      mode: 'direct',
    };
  } catch {
    // Fallback to no-cors GET dispatch (works from GitHub Pages even when upstream lacks CORS headers)
    try {
      await fetch(built.url, {
        method: 'GET',
        mode: 'no-cors',
        cache: 'no-store',
      });
      return {
        ok: true,
        detail: `${built.label} · señal HTTPS enviada desde navegador`,
        mode: 'direct',
      };
    } catch {
      return {
        ok: false,
        error: 'No se pudo contactar el servicio de Alexa desde el navegador.',
      };
    }
  }
}

export async function triggerAlexaAlert(params: AlexaTriggerParams): Promise<AlexaTriggerResult> {
  const { alexa, announcement, pgaG, mercalli, severity, stationName } = params;
  const customBackend = normalizeBackendBaseUrl(alexa.backendUrl);
  const endpoint = customBackend ? `${customBackend}/api/alexa/trigger` : '/api/alexa/trigger';

  try {
    const res = await fetch(endpoint, {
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
        announcement,
        pgaG,
        mercalli,
        severity,
        stationName,
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        detail?: string;
      };
      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error || 'No se pudo completar el envío hacia Alexa.',
        };
      }
      return {
        ok: true,
        detail: data.detail ?? 'OK',
        mode: 'backend',
      };
    }

    // If a custom backend was explicitly set and returned HTML/404, report that clearly
    if (customBackend) {
      return {
        ok: false,
        error: `El servidor backend (${customBackend}) respondió HTTP ${res.status} en lugar de JSON.`,
      };
    }
  } catch (err: unknown) {
    if (customBackend) {
      return {
        ok: false,
        error: `No se pudo conectar al servidor backend (${customBackend}): ${
          err instanceof Error ? err.message : 'error de red'
        }`,
      };
    }
  }

  // Static hosting (GitHub Pages): /api/alexa/trigger doesn't exist, fall back to direct HTTPS dispatch
  return dispatchDirectFromBrowser(params);
}

export async function detectVoiceMonkeyDevices(
  tokenRaw: string,
  backendUrlRaw?: string
): Promise<AlexaDeviceLookupResult> {
  const token = tokenRaw.trim();
  if (!token || /^https?:\/\//i.test(token)) {
    return {
      ok: false,
      error: 'Ingresa un Token válido de Voice Monkey (no una URL) para detectar dispositivos.',
    };
  }

  const customBackend = normalizeBackendBaseUrl(backendUrlRaw);
  const endpoint = customBackend
    ? `${customBackend}/api/alexa/voicemonkey-devices`
    : '/api/alexa/voicemonkey-devices';

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        devices?: VoiceMonkeyDeviceItem[];
      };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'No se pudieron obtener los dispositivos.' };
      }
      return { ok: true, devices: data.devices ?? [] };
    }
  } catch {
    if (customBackend) {
      return {
        ok: false,
        error: `No se pudo conectar al servidor backend (${customBackend}) para detectar dispositivos.`,
      };
    }
  }

  // Static fallback: attempt direct CORS call to Voice Monkey v3 /devices
  try {
    const directRes = await fetch('https://api-v3.voicemonkey.io/devices', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
    });
    const parsed = (await directRes.json()) as unknown;
    if (!directRes.ok || !parsed) {
      return {
        ok: false,
        error: 'Voice Monkey rechazó la consulta. Verifica tu Token o ingresa el Device ID manualmente.',
      };
    }
    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as { devices?: unknown[] }).devices)
        ? (parsed as { devices: unknown[] }).devices
        : [];
    const devices = rawList
      .map((item) => {
        const rec = item as Record<string, unknown>;
        const id =
          (typeof rec.id === 'string' && rec.id) ||
          (typeof rec.device_id === 'string' && rec.device_id) ||
          (typeof rec.device === 'string' && rec.device) ||
          '';
        const name =
          (typeof rec.name === 'string' && rec.name) ||
          (typeof rec.device_name === 'string' && rec.device_name) ||
          id;
        const type = typeof rec.type === 'string' ? rec.type : '';
        return id ? { id, name, type } : null;
      })
      .filter((d): d is VoiceMonkeyDeviceItem => d !== null);

    return { ok: true, devices };
  } catch {
    return {
      ok: false,
      error:
        'En GitHub Pages la autodetección de dispositivos está bloqueada por CORS; escribe tu Device ID manualmente (los anuncios de voz sí se envían directo) o conecta tu Servidor Backend.',
    };
  }
}
