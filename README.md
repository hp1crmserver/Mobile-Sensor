# Mobile Sensor Versión Beta

Aplicación web full-stack para el monitoreo de movimientos sísmicos en tiempo real utilizando la API del acelerógrafo del dispositivo móvil (`DeviceMotionEvent`), alertas emergentes animadas con **6 perfiles sonoros**, tema **Claro / Oscuro / Sistema**, integración con **Amazon Alexa**, gráficos interactivos y exportación de reportes en **PDF**.

## Requisitos

- **Node.js** `>= 22.14.0` (soporte nativo para TypeScript en `node server.ts` y ESM)
- **npm** `>= 10`

## Instalación y ejecución desde GitHub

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

Abre `http://localhost:3000`. En teléfonos móviles conectados por HTTPS o `localhost`, podrás activar el acelerógrafo físico (`Sensor Móvil`). En escritorio puedes usar el **Simulador** y los **Pulsos de Prueba Sísmica**.

### Modo producción

```bash
npm run build
npm start
```

Esto compila el frontend en `dist/` y levanta `node server.ts` sirviendo tanto la aplicación estática como la ruta de integración `/api/alexa/trigger`.

## Integración con Amazon Alexa

El módulo **Conexión con Dispositivos Amazon Alexa** permite conectar eventos sísmicos con tus dispositivos Echo mediante tres arquitecturas:

1. **Voice Monkey (Rutinas Alexa)**: Dispara rutinas y anuncios de voz hablados directamente en tu Echo usando la URL webhook de Voice Monkey v2.
2. **Notify Me (Skill de Alexa)**: Envía notificaciones a la bandeja de Alexa con aviso luminoso y sonoro mediante tu `Access Code`.
3. **Webhook HTTPS / Skill Personalizada**: Envía un payload JSON estructurado (`pgaG`, `mercalli`, `severity`, `stationName`, `announcement`) a tu propia Skill en AWS Lambda o endpoint HTTPS.

## Scripts disponibles

- `npm run dev` — Inicia Express + Vite en modo desarrollo (`tsx server.ts`).
- `npm run build` — Compila el bundle de producción en `dist/`.
- `npm start` — Ejecuta el servidor en producción (`node server.ts`).
- `npm run lint` — Verifica tipos TypeScript (`tsc --noEmit`).
