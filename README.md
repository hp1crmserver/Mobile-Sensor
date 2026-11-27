# Mobile Sensor Versión Beta

Aplicación web full-stack para el monitoreo de movimientos sísmicos en tiempo real utilizando la API del acelerógrafo del dispositivo móvil (`DeviceMotionEvent`), alertas emergentes animadas con **6 perfiles sonoros**, tema **Claro / Oscuro / Sistema**, integración con **Amazon Alexa**, gráficos interactivos y exportación de reportes en **PDF**.

---

## Requisitos

- **Node.js** `>= 22.18.0` (soporte nativo para ejecutar `node server.ts` sin pasos de compilación extra; incluye `.nvmrc` y `.node-version`)
- **npm** `>= 10`
- O bien **Docker** (no requiere instalar Node localmente)

> **Nota sobre Node < 22.18:** Si ejecutas la app localmente con Node 20 o 22.14, puedes iniciar el servidor en producción con `npm run start:tsx` después de compilar (`npm run build`).

---

## Instalación y ejecución local desde GitHub

```bash
# 1. Clonar el repositorio
git clone <URL_DEL_REPOSITORIO>
cd mobile-sensor-beta

# 2. Instalar dependencias
npm install

# 3. Configurar variables de entorno
cp .env.example .env
```

### Modo desarrollo

```bash
npm run dev
```

Abre `http://localhost:3000`. En teléfonos móviles conectados por **HTTPS** o `localhost`, podrás activar el acelerógrafo físico (`Sensor Móvil`). En escritorio puedes usar el **Simulador** y los **Pulsos de Prueba Sísmica**.

### Modo producción

```bash
npm run build
npm start
```

Esto compila el frontend en `dist/` y levanta `node server.ts` sirviendo tanto la aplicación estática como las rutas `/api/health`, `/api/alexa/trigger` y `/api/alexa/voicemonkey-devices`.

---

## Despliegue sencillo desde GitHub

El repositorio ya incluye todo lo necesario para desplegar en la nube sin configuración manual:

### Opción 1: GitHub Pages (automático con `.github/workflows/pages.yml`)

> **Importante para evitar página en blanco:** Si activas GitHub Pages desde la rama `main / (root)`, el navegador intentará cargar `/src/main.tsx` sin compilar y verás una página en blanco. Usa **GitHub Actions** como origen:

1. En tu repositorio de GitHub ve a **Settings → Pages**.
2. En **Build and deployment → Source**, elige **GitHub Actions**.
3. Haz `push` a `main` (o ejecuta el workflow **Deploy to GitHub Pages** en la pestaña **Actions**).
4. GitHub compilará `dist/` automáticamente con rutas relativas (`./`) y publicará la web app lista para usar con HTTPS (ideal para el acelerógrafo móvil).

*(Nota: En GitHub Pages, **Voice Monkey** y **Notify Me** funcionan automáticamente en **modo directo HTTPS desde el navegador**. Si también quieres autodetección de dispositivos Echo o webhooks personalizados con validación completa, despliega el backend en Render/Railway usando `render.yaml` y pega su URL en **Servidor Backend Alexa**).*

### Opción 2: Render (recomendado para full-stack con Alexa, 1 clic con `render.yaml`)

1. Sube este proyecto a tu repositorio de GitHub.
2. En [Render](https://render.com), selecciona **New + → Blueprint** y conecta tu repositorio.
3. Render detectará automáticamente `render.yaml`, instalará dependencias, compilará (`npm run build`), ejecutará `npm start` y habilitará HTTPS automático (necesario para el acelerógrafo en móviles).

### Opción 3: Railway / Heroku / PaaS

1. Conecta el repositorio de GitHub en [Railway](https://railway.app) o Heroku.
2. `.node-version` (`22`), `package.json` (`engines` + `build` + `start`) y `Procfile` configuran automáticamente:
   - Build: `npm install && npm run build`
   - Start: `npm start`
   - Healthcheck: `/api/health`

### Opción 4: Docker / Docker Compose (VPS, Cloud Run, Fly.io, Coolify)

```bash
docker compose up -d --build
```

O directamente con Docker:

```bash
docker build -t mobile-sensor-beta .
docker run -d -p 3000:3000 --name mobile-sensor-beta mobile-sensor-beta
```

---

## Integración con Amazon Alexa

El módulo **Conexión con Dispositivos Amazon Alexa** permite conectar eventos sísmicos con tus dispositivos Echo mediante tres arquitecturas:

1. **Voice Monkey (Rutinas Alexa)**: Dispara rutinas y anuncios de voz hablados directamente en tu Echo usando Voice Monkey v2 o v3 (`Token + Device ID` o URL).
2. **Notify Me (Skill de Alexa)**: Envía notificaciones a la bandeja de Alexa con aviso luminoso y sonoro mediante tu `Access Code`.
3. **Webhook HTTPS / Skill Personalizada**: Envía un payload JSON estructurado (`pgaG`, `mercalli`, `severity`, `stationName`, `announcement`) a tu propia Skill en AWS Lambda o endpoint HTTPS.

---

## Scripts disponibles

- `npm run dev` — Inicia Express + Vite en modo desarrollo (`tsx server.ts`).
- `npm run build` — Compila el bundle de producción en `dist/`.
- `npm start` — Ejecuta el servidor en producción (`node server.ts`).
- `npm run start:tsx` — Ejecuta producción vía `tsx` (útil si usas Node 20).
- `npm run lint` — Verifica tipos TypeScript (`tsc --noEmit`).
- `npm run check` — Ejecuta `lint` y `build` juntos.
