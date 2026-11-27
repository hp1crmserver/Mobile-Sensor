import React, { useState } from 'react';
import { SeismicEvent } from '../types/seismic';

interface HistoryTimelineChartProps {
  events: SeismicEvent[];
  alertThresholdG: number;
  onSelectEvent: (event: SeismicEvent) => void;
}

export const HistoryTimelineChart: React.FC<HistoryTimelineChartProps> = ({
  events,
  alertThresholdG,
  onSelectEvent,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  // Show chronological order (oldest -> newest) for up to 28 latest events
  const displayEvents = [...events].slice(0, 28).reverse();

  const maxPgaG = Math.max(
    alertThresholdG * 1.25,
    ...displayEvents.map((e) => e.pgaG),
    0.1
  );

  const hoveredEvent = displayEvents.find((e) => e.id === hoveredId) ?? null;

  const getBarColor = (severity: SeismicEvent['severity']) => {
    switch (severity) {
      case 'Severo':
        return '#DC2626';
      case 'Significativo':
        return '#EA580C';
      case 'Moderado':
        return '#D97706';
      default:
        return '#0284C7';
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cronología de Aceleración Pico (PGA)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Haz clic en cualquier barra para inspeccionar la forma de onda triaxial completa
          </p>
        </div>

        {hoveredEvent ? (
          <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
            {new Date(hoveredEvent.startedAt).toLocaleTimeString('es-ES')} ·{' '}
            <span className="font-semibold">{hoveredEvent.pgaG.toFixed(4)} g</span> · MMI{' '}
            {hoveredEvent.mercalli} ({hoveredEvent.severity})
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
            Umbral de alerta: {alertThresholdG.toFixed(3)} g
          </div>
        )}
      </div>

      {displayEvents.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center border border-dashed border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50/50 dark:bg-slate-800/40 text-center px-4">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            Aún no hay eventos sísmicos en el gráfico cronológico
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Los eventos detectados por el sensor móvil o el simulador aparecerán aquí ordenados cronológicamente.
          </p>
        </div>
      ) : (
        <div className="relative">
          <svg
            viewBox="0 0 800 200"
            className="w-full h-48 overflow-visible"
            role="img"
            aria-label="Gráfico interactivo de aceleración pico por evento sísmico"
          >
            {/* Horizontal grid lines */}
            {[0.25, 0.5, 0.75, 1].map((frac) => {
              const y = 170 - frac * 150;
              const val = frac * maxPgaG;
              return (
                <g key={frac}>
                  <line
                    x1={48}
                    y1={y}
                    x2={790}
                    y2={y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeDasharray="2 3"
                  />
                  <text
                    x={42}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                  >
                    {val.toFixed(2)}g
                  </text>
                </g>
              );
            })}

            {/* Baseline */}
            <line
              x1={48}
              y1={170}
              x2={790}
              y2={170}
              className="stroke-slate-300 dark:stroke-slate-700"
              strokeWidth={1}
            />

            {/* Alert Threshold Line */}
            {alertThresholdG <= maxPgaG && (
              <g>
                <line
                  x1={48}
                  y1={170 - (alertThresholdG / maxPgaG) * 150}
                  x2={790}
                  y2={170 - (alertThresholdG / maxPgaG) * 150}
                  stroke="#E11D48"
                  strokeWidth={1.2}
                  strokeDasharray="5 4"
                />
              </g>
            )}

            {/* Bars */}
            {displayEvents.map((ev, index) => {
              const chartW = 734;
              const slotW = chartW / displayEvents.length;
              const barW = Math.min(Math.max(slotW * 0.62, 10), 34);
              const x = 52 + index * slotW + (slotW - barW) / 2;
              const barH = Math.max((ev.pgaG / maxPgaG) * 150, 4);
              const y = 170 - barH;
              const isHovered = hoveredId === ev.id;

              return (
                <g
                  key={ev.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(ev.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectEvent(ev)}
                >
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={3}
                    fill={getBarColor(ev.severity)}
                    opacity={isHovered ? 1 : 0.84}
                  />
                  <text
                    x={x + barW / 2}
                    y={186}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {ev.mercalli}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};
