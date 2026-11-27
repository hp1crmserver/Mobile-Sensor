import 'dotenv/config';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isDev =
  process.env.NODE_ENV !== 'production' &&
  (process.env.NODE_ENV === 'development' ||
    process.argv.some((arg) => arg.toLowerCase().includes('tsx')));

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }

  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80')) return true;
    if (lower.startsWith('::ffff:')) {
      const mappedV4 = lower.slice(7);
      if (net.isIPv4(mappedV4)) return isPrivateOrBlockedIp(mappedV4);
    }
    return false;
  }

  return true;
}

async function validateExternalHttpsUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten URLs seguras con protocolo HTTPS.');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Host no permitido para solicitudes externas.');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new Error('Dirección IP privada o reservada no permitida.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('No se pudo resolver el dominio del webhook.');
  }
  for (const rec of records) {
    if (isPrivateOrBlockedIp(rec.address)) {
      throw new Error('El destino resuelve a una red privada no permitida.');
    }
  }

  return parsed;
}

/**
 * Fetches an external validated HTTPS URL while safely validating up to 3 redirects
 * so legitimate CDNs/APIs do not fail without exposing SSRF risks.
 */
async function safeExternalFetch(
  initialUrl: string,
  init: RequestInit,
  maxRedirects = 3
): Promise<globalThis.Response> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await validateExternalHttpsUrl(currentUrl);
    const res = await fetch(currentUrl, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(6500),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) return res;
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = nextUrl;
      continue;
    }

    return res;
  }
  throw new Error('Demasiadas redirecciones en el destino.');
}

async function parseUpstreamFeedback(upstream: globalThis.Response): Promise<{
  ok: boolean;
  detail: string;
}> {
  const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
  const rawText = await upstream.text();
  const trimmed = rawText.trimStart();

  const looksLikeHtml =
    contentType.includes('text/html') ||
    /^<!doctype\s+html/i.test(trimmed) ||
    /^<html[\s>]/i.test(trimmed) ||
    /^<head[\s>]/i.test(trimmed);

  if (looksLikeHtml) {
    return {
      ok: false,
      detail:
        'El destino devolvió una página web HTML en lugar de la API JSON de Alexa. No uses la URL del panel web (app.voicemonkey.io); usa el modo "Token + Device ID" o la URL de API (api-v3.voicemonkey.io/announce).',
    };
  }

  let parsed: Record<string, unknown> | null = null;
  try {
    parsed = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    parsed = null;
  }

  if (!upstream.ok) {
    const errMsg =
      (typeof parsed?.message === 'string' && parsed.message) ||
      (typeof parsed?.error === 'string' && parsed.error) ||
      rawText.slice(0, 180) ||
      `HTTP ${upstream.status}`;
    return { ok: false, detail: `HTTP ${upstream.status}: ${errMsg}` };
  }

  if (parsed) {
    if (parsed.status === 'error' || parsed.success === false || typeof parsed.error === 'string') {
      const errMsg =
        (typeof parsed.message === 'string' && parsed.message) ||
        (typeof parsed.error === 'string' && parsed.error) ||
        JSON.stringify(parsed).slice(0, 180);
      return { ok: false, detail: errMsg };
    }
    const okMsg =
      (typeof parsed.message === 'string' && parsed.message) ||
      (typeof parsed.status === 'string' && parsed.status) ||
      'Aceptado por el servicio';
    return { ok: true, detail: okMsg };
  }

  return { ok: true, detail: rawText.slice(0, 140) || 'OK' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Allow cross-origin requests on /api/* (e.g. GitHub Pages frontend -> Render/Railway backend)
  app.use('/api', (req: Request, res: Response, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      app: 'Mobile Sensor Versión Beta',
    });
  });

  // Alexa Integration Proxy Route (Voice Monkey v2/v3 / Notify Me / Custom HTTPS Skill Webhook)
  app.post('/api/alexa/trigger', async (req: Request, res: Response) => {
    const body = req.body as {
      provider?: 'voicemonkey' | 'notifyme' | 'custom';
      webhookUrl?: unknown;
      notifyMeAccessCode?: unknown;
      voiceMonkeyInputMode?: 'fields' | 'url';
      voiceMonkeyVersion?: 'v2' | 'v3';
      voiceMonkeyToken?: unknown;
      voiceMonkeyDevice?: unknown;
      announcement?: unknown;
      pgaG?: unknown;
      mercalli?: unknown;
      severity?: unknown;
      stationName?: unknown;
    };

    const provider = body.provider ?? 'voicemonkey';
    const announcement =
      typeof body.announcement === 'string' && body.announcement.trim()
        ? body.announcement.trim().slice(0, 260)
        : 'Alerta de movimiento detectado desde Mobile Sensor Versión Beta.';

    try {
      if (provider === 'notifyme') {
        const accessCode =
          typeof body.notifyMeAccessCode === 'string' ? body.notifyMeAccessCode.trim() : '';
        if (!accessCode || accessCode.length < 12 || accessCode.length > 256) {
          res.status(400).json({ ok: false, error: 'Código de acceso Notify Me inválido.' });
          return;
        }

        const upstream = await safeExternalFetch('https://api.notifymyecho.com/v1/NotifyMe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            notification: announcement,
            accessCode,
          }),
        });

        const feedback = await parseUpstreamFeedback(upstream);
        if (!feedback.ok) {
          res.status(502).json({
            ok: false,
            error: `Notify Me rechazó la solicitud (${feedback.detail})`,
          });
          return;
        }

        res.json({ ok: true, provider: 'notifyme', detail: feedback.detail });
        return;
      }

      if (provider === 'voicemonkey') {
        const inputMode = body.voiceMonkeyInputMode ?? 'url';

        if (inputMode === 'fields') {
          const token =
            typeof body.voiceMonkeyToken === 'string' ? body.voiceMonkeyToken.trim() : '';
          const device =
            typeof body.voiceMonkeyDevice === 'string' ? body.voiceMonkeyDevice.trim() : '';
          const version = body.voiceMonkeyVersion === 'v2' ? 'v2' : 'v3';

          if (!token || !device) {
            res.status(400).json({
              ok: false,
              error: 'Debes indicar el Token y el Device ID de Voice Monkey.',
            });
            return;
          }

          if (/^https?:\/\//i.test(token) || /^https?:\/\//i.test(device)) {
            res.status(400).json({
              ok: false,
              error:
                'Pegaste una URL dentro del campo Token o Device ID. Copia únicamente el API Token y el Device ID desde Settings/Devices en Voice Monkey.',
            });
            return;
          }

          if (version === 'v3') {
            const upstream = await safeExternalFetch('https://api-v3.voicemonkey.io/announce', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
              },
              body: JSON.stringify({
                token,
                device,
                speech: announcement,
              }),
            });
            const feedback = await parseUpstreamFeedback(upstream);
            if (!feedback.ok) {
              res.status(502).json({
                ok: false,
                error: `Voice Monkey v3 error: ${feedback.detail}`,
              });
              return;
            }
            res.json({ ok: true, provider: 'voicemonkey-v3', detail: feedback.detail });
            return;
          }

          // Voice Monkey v2 /announcement
          const url = new URL('https://api-v2.voicemonkey.io/announcement');
          url.searchParams.set('token', token);
          url.searchParams.set('device', device);
          url.searchParams.set('text', announcement);

          const upstream = await safeExternalFetch(url.toString(), {
            method: 'GET',
            headers: { Accept: 'application/json' },
          });
          const feedback = await parseUpstreamFeedback(upstream);
          if (!feedback.ok) {
            res.status(502).json({
              ok: false,
              error: `Voice Monkey v2 error: ${feedback.detail}`,
            });
            return;
          }
          res.json({ ok: true, provider: 'voicemonkey-v2', detail: feedback.detail });
          return;
        }

        // URL mode: reject web console URLs and adapt v2 (/announcement, /trigger) and v3 (/announce) parameters
        const rawUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
        if (!rawUrl) {
          res.status(400).json({
            ok: false,
            error: 'Debes indicar la URL HTTPS de Voice Monkey o cambiar al modo Token + Device ID.',
          });
          return;
        }

        const targetUrl = await validateExternalHttpsUrl(rawUrl);
        const lowerHost = targetUrl.hostname.toLowerCase();
        const lowerPath = targetUrl.pathname.toLowerCase();

        if (
          lowerHost === 'app.voicemonkey.io' ||
          lowerHost === 'console.voicemonkey.io' ||
          lowerHost === 'voicemonkey.io' ||
          lowerHost === 'www.voicemonkey.io'
        ) {
          res.status(400).json({
            ok: false,
            error: `Pegaste la dirección web del panel (${lowerHost}), no la URL de API. Cambia al modo "Token + Device ID" o usa https://api-v3.voicemonkey.io/announce?token=...&device=...`,
          });
          return;
        }

        if (lowerHost.includes('api-v3.voicemonkey.io') || lowerPath.includes('/announce')) {
          targetUrl.searchParams.set('speech', announcement);
        } else if (lowerPath.includes('/announcement')) {
          targetUrl.searchParams.set('text', announcement);
        } else {
          // Legacy /trigger or unknown endpoint: attach text, announcement, and speech
          if (!targetUrl.searchParams.has('text')) targetUrl.searchParams.set('text', announcement);
          if (!targetUrl.searchParams.has('announcement')) {
            targetUrl.searchParams.set('announcement', announcement);
          }
          if (!targetUrl.searchParams.has('speech')) targetUrl.searchParams.set('speech', announcement);
        }

        const upstream = await safeExternalFetch(targetUrl.toString(), {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        const feedback = await parseUpstreamFeedback(upstream);
        if (!feedback.ok) {
          res.status(502).json({
            ok: false,
            error: `Voice Monkey error: ${feedback.detail}`,
          });
          return;
        }
        if (lowerPath.includes('/trigger')) {
          res.json({
            ok: true,
            provider: 'voicemonkey',
            detail: `${feedback.detail} (Nota: /trigger activa una rutina; para voz directa usa /announce o el modo Token + Device ID)`,
          });
          return;
        }
        res.json({ ok: true, provider: 'voicemonkey', detail: feedback.detail });
        return;
      }

      // Custom HTTPS webhook
      const rawUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
      if (!rawUrl) {
        res.status(400).json({ ok: false, error: 'Debes indicar una URL HTTPS válida para el webhook.' });
        return;
      }

      const validatedUrl = await validateExternalHttpsUrl(rawUrl);
      const upstream = await safeExternalFetch(validatedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app: 'Mobile Sensor Versión Beta',
          event: 'seismic_alert',
          announcement,
          pgaG: typeof body.pgaG === 'number' ? body.pgaG : 0,
          mercalli: typeof body.mercalli === 'string' ? body.mercalli : 'IV',
          severity: typeof body.severity === 'string' ? body.severity : 'Moderado',
          stationName: typeof body.stationName === 'string' ? body.stationName : 'Estación Móvil',
          timestamp: Date.now(),
        }),
      });

      const feedback = await parseUpstreamFeedback(upstream);
      if (!feedback.ok) {
        res.status(502).json({
          ok: false,
          error: `Webhook rechazó la solicitud: ${feedback.detail}`,
        });
        return;
      }

      res.json({ ok: true, provider: 'custom', detail: feedback.detail });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error conectando con Alexa.';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  // Voice Monkey v3 Speaker Device Discovery
  app.post('/api/alexa/voicemonkey-devices', async (req: Request, res: Response) => {
    const body = req.body as { token?: unknown };
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token || token.length > 256 || /^https?:\/\//i.test(token)) {
      res.status(400).json({
        ok: false,
        error: 'Ingresa un Token válido de Voice Monkey (no una URL) para detectar dispositivos.',
      });
      return;
    }

    try {
      const upstream = await safeExternalFetch('https://api-v3.voicemonkey.io/devices', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
      });

      const rawText = await upstream.text();
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!upstream.ok || !parsed) {
        const errObj = parsed as Record<string, unknown> | null;
        const msg =
          (typeof errObj?.error === 'string' && errObj.error) ||
          (typeof errObj?.message === 'string' && errObj.message) ||
          `HTTP ${upstream.status}`;
        res.status(502).json({ ok: false, error: `Voice Monkey rechazó la consulta: ${msg}` });
        return;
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
        .filter((d): d is { id: string; name: string; type: string } => d !== null);

      res.json({ ok: true, devices });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error consultando dispositivos.';
      res.status(400).json({ ok: false, error: msg });
    }
  });

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build no encontrado. Ejecuta "npm run build" primero.');
      }
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Mobile Sensor Versión Beta escuchando en http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Recibida señal ${signal}, cerrando servidor...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Error iniciando el servidor:', err);
  process.exit(1);
});
