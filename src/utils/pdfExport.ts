import { jsPDF } from 'jspdf';
import { SeismicEvent, SensorConfig } from '../types/seismic';
import { estimateMercalli } from './seismicEngine';

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function drawHeader(doc: jsPDF, title: string, subtitle: string) {
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Mobile Sensor Versión Beta', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text('REPORTE TÉCNICO DE MONITOREO SÍSMICO', 14, 18);
  doc.text(`Emitido: ${formatDateTime(Date.now())}`, 196, 18, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(title, 14, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, 14, 44);
}

/**
 * Generates a scientific single-event PDF report with vector-drawn 3-axis seismogram.
 */
export function exportEventPdf(event: SeismicEvent, config: SensorConfig): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const mercalliInfo = estimateMercalli(event.pgaG);

  drawHeader(
    doc,
    `Reporte de Evento Sísmico · ${event.id.toUpperCase()}`,
    `Estación: ${config.stationName} · Fuente: ${event.source}`
  );

  // Summary Metrics Grid
  const boxY = 50;
  const metrics = [
    { label: 'ACELERACIÓN PICO (PGA)', value: `${event.pgaG.toFixed(4)} g`, sub: `${event.pgaMs2.toFixed(3)} m/s²` },
    { label: 'INTENSIDAD MERCALLI', value: `MMI ${event.mercalli}`, sub: event.severity },
    { label: 'DURACIÓN REGISTRO', value: `${event.durationSec.toFixed(2)} s`, sub: `STA/LTA máx: ${event.peakStaLta}x` },
    { label: 'FRECUENCIA / EJE', value: `${event.dominantFreqHz.toFixed(1)} Hz`, sub: `Eje dominante: ${event.dominantAxis}` },
  ];

  metrics.forEach((m, idx) => {
    const x = 14 + idx * 46;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, boxY, 43, 22, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(m.label, x + 3, boxY + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(m.value, x + 3, boxY + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(71, 85, 105);
    doc.text(m.sub, x + 3, boxY + 18.5);
  });

  // Event Metadata Section
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Parámetros del Evento y Evaluación', 14, 82);

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 84, 196, 84);

  const details = [
    ['Inicio de detección:', formatDateTime(event.startedAt)],
    ['Fin de registro:', formatDateTime(event.endedAt)],
    ['Valor RMS vectorial:', `${event.rmsMs2.toFixed(3)} m/s²`],
    ['Umbral de registro / alerta:', `${config.thresholdG.toFixed(3)} g / ${config.alertThresholdG.toFixed(3)} g`],
    ['Alerta emergente y sonora:', event.alertSent ? 'Sí, alerta activada' : 'No superó umbral de alerta'],
    ['Interpretación sísmica:', mercalliInfo.description],
  ];

  let detailY = 91;
  details.forEach(([k, v]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(k, 14, detailY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(v, 68, detailY);
    detailY += 6;
  });

  // Vector Seismogram Plot
  const plotX = 14;
  const plotY = 132;
  const plotW = 182;
  const plotH = 88;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Registro Acelerográfico Triaxial (X, Y, Z y Magnitud Vectorial)', 14, 128);

  // Dark instrument canvas background
  doc.setFillColor(11, 17, 32);
  doc.rect(plotX, plotY, plotW, plotH, 'F');

  // Grid lines
  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.2);
  for (let i = 1; i < 4; i++) {
    const gy = plotY + (plotH / 4) * i;
    doc.line(plotX, gy, plotX + plotW, gy);
  }
  for (let i = 1; i < 6; i++) {
    const gx = plotX + (plotW / 6) * i;
    doc.line(gx, plotY, gx, plotY + plotH);
  }

  // Zero centerline
  const midY = plotY + plotH / 2;
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.3);
  doc.line(plotX, midY, plotX + plotW, midY);

  // Determine peak range for vertical scaling
  const samples = event.samples;
  let maxAbs = 0.5;
  for (const s of samples) {
    maxAbs = Math.max(maxAbs, Math.abs(s.x), Math.abs(s.y), Math.abs(s.z), s.mag);
  }
  const scaleY = (plotH * 0.42) / maxAbs;

  if (samples.length > 1) {
    const drawTrace = (
      getter: (s: (typeof samples)[number]) => number,
      rgb: [number, number, number],
      width: number
    ) => {
      doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
      doc.setLineWidth(width);
      for (let i = 1; i < samples.length; i++) {
        const x1 = plotX + ((i - 1) / (samples.length - 1)) * plotW;
        const x2 = plotX + (i / (samples.length - 1)) * plotW;
        const y1 = midY - getter(samples[i - 1]) * scaleY;
        const y2 = midY - getter(samples[i]) * scaleY;
        doc.line(x1, y1, x2, y2);
      }
    };

    drawTrace((s) => s.x, [6, 182, 212], 0.35); // Cyan X
    drawTrace((s) => s.y, [16, 185, 129], 0.35); // Emerald Y
    drawTrace((s) => s.z, [245, 158, 11], 0.35); // Amber Z
    drawTrace((s) => s.mag, [248, 250, 252], 0.45); // White |a|
  }

  // Plot legend
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Escala vertical: ±${maxAbs.toFixed(2)} m/s²`, plotX, plotY + plotH + 5);
  doc.text('Canales: X (Cian) · Y (Esmeralda) · Z (Ámbar) · |a| Magnitud (Blanco)', plotX + plotW, plotY + plotH + 5, {
    align: 'right',
  });

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(14, 278, 196, 278);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Mobile Sensor Versión Beta · Instrumentación Acelerográfica Móvil', 14, 284);
  doc.text('Página 1 / 1', 196, 284, { align: 'right' });

  doc.save(`MobileSensor_Evento_${event.id}.pdf`);
}

/**
 * Generates a consolidated PDF report for all filtered/recorded seismic events.
 */
export function exportHistoryPdf(events: SeismicEvent[], config: SensorConfig): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  drawHeader(
    doc,
    'Reporte Consolidado de Eventos Sísmicos',
    `Estación: ${config.stationName} · Eventos incluidos: ${events.length}`
  );

  const maxPgaG = events.reduce((m, e) => Math.max(m, e.pgaG), 0);
  const avgDuration =
    events.length > 0 ? events.reduce((sum, e) => sum + e.durationSec, 0) / events.length : 0;
  const alertsCount = events.filter((e) => e.alertSent).length;

  const summary = [
    { label: 'TOTAL EVENTOS', value: String(events.length) },
    { label: 'PGA MÁXIMO REGISTRADO', value: `${maxPgaG.toFixed(4)} g` },
    { label: 'DURACIÓN PROMEDIO', value: `${avgDuration.toFixed(2)} s` },
    { label: 'ALERTAS ACTIVADAS', value: String(alertsCount) },
  ];

  summary.forEach((s, idx) => {
    const x = 14 + idx * 46;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, 50, 43, 18, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(s.label, x + 3, 55.5);

    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(s.value, x + 3, 63.5);
  });

  // Table header
  let y = 78;
  const drawTableHeader = (currY: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(14, currY, 182, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    doc.text('FECHA / HORA', 16, currY + 4.8);
    doc.text('PGA (g)', 62, currY + 4.8);
    doc.text('MMI', 85, currY + 4.8);
    doc.text('SEVERIDAD', 100, currY + 4.8);
    doc.text('DUR.', 128, currY + 4.8);
    doc.text('FREQ.', 144, currY + 4.8);
    doc.text('ORIGEN', 162, currY + 4.8);
  };

  drawTableHeader(y);
  y += 10;

  let page = 1;
  events.forEach((ev, idx) => {
    if (y > 270) {
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(`Página ${page}`, 196, 286, { align: 'right' });
      doc.addPage();
      page++;
      y = 20;
      drawTableHeader(y);
      y += 10;
    }

    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(14, y - 4, 182, 6.5, 'F');
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(15, 23, 42);
    doc.text(formatDateTime(ev.startedAt), 16, y);
    doc.text(ev.pgaG.toFixed(4), 62, y);
    doc.text(ev.mercalli, 85, y);
    doc.text(ev.severity, 100, y);
    doc.text(`${ev.durationSec.toFixed(1)}s`, 128, y);
    doc.text(`${ev.dominantFreqHz.toFixed(1)}Hz`, 144, y);
    doc.text(ev.source === 'Acelerógrafo Móvil' ? 'Sensor Móvil' : 'Simulador', 162, y);

    y += 6.5;
  });

  if (events.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('No hay eventos sísmicos registrados para incluir en este reporte.', 14, y + 4);
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(14, 278, 196, 278);
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(`Mobile Sensor Versión Beta · Umbral: ${config.thresholdG.toFixed(3)} g`, 14, 284);
  doc.text(`Página ${page}`, 196, 284, { align: 'right' });

  doc.save(`MobileSensor_Historial_${new Date().toISOString().slice(0, 10)}.pdf`);
}
