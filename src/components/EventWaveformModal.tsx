import React, { useState } from 'react';
import { FileDown, X } from 'lucide-react';
import { AccelSample, ChannelVisibility, SeismicEvent, SensorConfig } from '../types/seismic';
import { GRAVITY_MS2 } from '../utils/seismicEngine';

interface EventWaveformModalProps {
  event: SeismicEvent;
  config: SensorConfig;
  onClose: () => void;
  onExportPdf: (event: SeismicEvent) => void;
}

export const EventWaveformModal: React.FC<EventWaveformModalProps> = ({
  event,
  onClose,
  onExportPdf,
}) => {
  const [channels, setChannels] = useState<ChannelVisibility>({
    x: true,
    y: true,
    z: true,
    mag: true,
  });
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const samples = event.samples;
  const startT = samples[0]?.t ?? event.startedAt;

  let maxAbsMs2 = 0.5;
  for (const s of samples) {
    maxAbsMs2 = Math.max(maxAbsMs2, Math.abs(s.x), Math.abs(s.y), Math.abs(s.z), s.mag);
  }

  const width = 760;
  const height = 240;
  const padL = 48;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const midY = padT + plotH / 2;

  const valToY = (valMs2: number) => midY - (valMs2 / (maxAbsMs2 * 1.15)) * (plotH * 0.46);

  const buildPolyline = (getter: (s: AccelSample) => number) => {
    if (samples.length < 2) return '';
    return samples
      .map((s, i) => {
        const x = padL + (i / (samples.length - 1)) * plotW;
        const y = valToY(getter(s));
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (samples.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    const clamped = Math.min(Math.max(relX - padL, 0), plotW);
    const idx = Math.round((clamped / plotW) * (samples.length - 1));
    setHoverIdx(Math.min(Math.max(idx, 0), samples.length - 1));
  };

  const hoveredSample = hoverIdx !== null ? samples[hoverIdx] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-modal-title"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="event-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Inspección de Traza Sísmica · MMI {event.mercalli} ({event.severity})
            </h2>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
              {new Date(event.startedAt).toLocaleString('es-ES')} · {event.source} · ID {event.id}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar inspector"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Aceleración Pico (PGA)
              </div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {event.pgaG.toFixed(4)} <span className="text-xs text-slate-500 dark:text-slate-400">g</span>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {event.pgaMs2.toFixed(3)} m/s²
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Duración y RMS
              </div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {event.durationSec.toFixed(2)}{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">s</span>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                RMS: {event.rmsMs2.toFixed(3)} m/s²
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Frecuencia Dominante
              </div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {event.dominantFreqHz.toFixed(1)}{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">Hz</span>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Eje principal: {event.dominantAxis}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Trigger STA/LTA
              </div>
              <div className="text-xl font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {event.peakStaLta.toFixed(2)}{' '}
                <span className="text-xs text-slate-500 dark:text-slate-400">x</span>
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {event.alertSent ? 'Alerta emergente emitida' : 'Registro sin alerta'}
              </div>
            </div>
          </div>

          {/* Interactive Waveform Inspector */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Forma de Onda Capturada ({samples.length} muestras)
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { key: 'x', label: 'X', color: 'bg-cyan-500' },
                    { key: 'y', label: 'Y', color: 'bg-emerald-500' },
                    { key: 'z', label: 'Z', color: 'bg-amber-500' },
                    { key: 'mag', label: '|a|', color: 'bg-slate-900 dark:bg-white' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setChannels((c) => ({ ...c, [item.key]: !c[item.key] }))}
                    className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono rounded-md transition-colors ${
                      channels[item.key]
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                        : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${item.color}`} />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[#090E1A] p-2 relative">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-56 sm:h-64 cursor-crosshair select-none touch-none"
                onPointerMove={handleSvgPointerMove}
                onPointerLeave={() => setHoverIdx(null)}
              >
                {[-1, -0.5, 0, 0.5, 1].map((frac) => {
                  const y = valToY(frac * maxAbsMs2);
                  return (
                    <g key={frac}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={padL + plotW}
                        y2={y}
                        stroke={frac === 0 ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.12)'}
                      />
                      <text
                        x={padL - 6}
                        y={y + 3}
                        textAnchor="end"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {(frac * maxAbsMs2).toFixed(1)}
                      </text>
                    </g>
                  );
                })}

                {channels.x && (
                  <polyline
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="1.5"
                    points={buildPolyline((s) => s.x)}
                  />
                )}
                {channels.y && (
                  <polyline
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="1.5"
                    points={buildPolyline((s) => s.y)}
                  />
                )}
                {channels.z && (
                  <polyline
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.5"
                    points={buildPolyline((s) => s.z)}
                  />
                )}
                {channels.mag && (
                  <polyline
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth="1.8"
                    points={buildPolyline((s) => s.mag)}
                  />
                )}

                {hoveredSample && hoverIdx !== null && (
                  <g>
                    <line
                      x1={padL + (hoverIdx / Math.max(samples.length - 1, 1)) * plotW}
                      y1={padT}
                      x2={padL + (hoverIdx / Math.max(samples.length - 1, 1)) * plotW}
                      y2={padT + plotH}
                      stroke="rgba(226,232,240,0.5)"
                    />
                    <circle
                      cx={padL + (hoverIdx / Math.max(samples.length - 1, 1)) * plotW}
                      cy={valToY(hoveredSample.mag)}
                      r={4}
                      fill="#FFFFFF"
                    />
                  </g>
                )}

                <text x={padL} y={height - 6} className="fill-slate-400 text-[10px] font-mono">
                  +0.00 s
                </text>
                <text
                  x={padL + plotW}
                  y={height - 6}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  +{event.durationSec.toFixed(2)} s (m/s²)
                </text>
              </svg>

              {hoveredSample && (
                <div className="mt-1 px-3 py-1.5 bg-slate-900/90 border border-slate-800 rounded-lg text-[11px] font-mono text-slate-200 flex flex-wrap items-center gap-4 tabular-nums">
                  <span className="text-slate-400">
                    t = +{((hoveredSample.t - startT) / 1000).toFixed(2)} s
                  </span>
                  <span className="text-cyan-400">X: {hoveredSample.x.toFixed(2)} m/s²</span>
                  <span className="text-emerald-400">Y: {hoveredSample.y.toFixed(2)} m/s²</span>
                  <span className="text-amber-400">Z: {hoveredSample.z.toFixed(2)} m/s²</span>
                  <span className="text-white font-semibold">
                    |a|: {hoveredSample.mag.toFixed(2)} m/s² ({(hoveredSample.mag / GRAVITY_MS2).toFixed(3)} g)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors min-h-[44px]"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={() => onExportPdf(event)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 dark:bg-cyan-700 rounded-lg hover:bg-slate-800 dark:hover:bg-cyan-600 transition-colors min-h-[44px]"
          >
            <FileDown className="w-4 h-4" />
            Exportar Reporte PDF
          </button>
        </div>
      </div>
    </div>
  );
};
