import React, { useMemo, useState } from 'react';
import { Eye, FileDown, Trash2 } from 'lucide-react';
import { SeismicEvent, SeismicSeverity } from '../types/seismic';

interface EventHistoryListProps {
  events: SeismicEvent[];
  onInspect: (event: SeismicEvent) => void;
  onExportSinglePdf: (event: SeismicEvent) => void;
  onExportAllPdf: (filteredEvents: SeismicEvent[]) => void;
  onDeleteEvent: (id: string) => void;
  onClearAll: () => void;
}

type FilterSeverity = 'Todos' | SeismicSeverity;

export const EventHistoryList: React.FC<EventHistoryListProps> = ({
  events,
  onInspect,
  onExportSinglePdf,
  onExportAllPdf,
  onDeleteEvent,
  onClearAll,
}) => {
  const [filter, setFilter] = useState<FilterSeverity>('Todos');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'Todos') return events;
    return events.filter((e) => e.severity === filter);
  }, [events, filter]);

  const getSeverityIndicator = (severity: SeismicSeverity) => {
    switch (severity) {
      case 'Severo':
        return { glyph: '✖', cls: 'text-rose-700 dark:text-rose-400 font-semibold' };
      case 'Significativo':
        return { glyph: '◆', cls: 'text-orange-700 dark:text-orange-400 font-semibold' };
      case 'Moderado':
        return { glyph: '▲', cls: 'text-amber-700 dark:text-amber-400 font-medium' };
      default:
        return { glyph: '●', cls: 'text-cyan-700 dark:text-cyan-400 font-medium' };
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Historial Detallado de Eventos
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} {filtered.length === 1 ? 'evento mostrado' : 'eventos mostrados'} ·{' '}
            {events.length} almacenados localmente
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Severity Segmented Filter */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto max-w-full">
            {(['Todos', 'Leve', 'Moderado', 'Significativo', 'Severo'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setFilter(sev)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === sev
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => onExportAllPdf(filtered)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-cyan-700 hover:bg-slate-800 dark:hover:bg-cyan-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
          >
            <FileDown className="w-3.5 h-3.5" />
            Exportar Historial PDF
          </button>

          {events.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-700 dark:hover:text-rose-400 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar
            </button>
          )}

          {confirmClear && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                }}
                className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap min-h-[36px]"
              >
                Confirmar borrado
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg whitespace-nowrap min-h-[36px]"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="py-12 px-4 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            No hay eventos sísmicos registrados bajo este filtro
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Activa el sensor móvil o utiliza los pulsos de prueba en el panel de calibración para registrar eventos con su traza completa.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Data Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-medium">Fecha y Hora</th>
                  <th className="py-3 px-4 font-medium">Severidad</th>
                  <th className="py-3 px-4 font-medium">PGA</th>
                  <th className="py-3 px-4 font-medium">Mercalli</th>
                  <th className="py-3 px-4 font-medium">Duración</th>
                  <th className="py-3 px-4 font-medium">Freq / Eje</th>
                  <th className="py-3 px-4 font-medium">Origen</th>
                  <th className="py-3 px-4 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {filtered.map((ev) => {
                  const sev = getSeverityIndicator(ev.severity);
                  return (
                    <tr
                      key={ev.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {new Date(ev.startedAt).toLocaleString('es-ES')}
                      </td>
                      <td className={`py-3 px-4 text-xs whitespace-nowrap ${sev.cls}`}>
                        <span aria-hidden="true" className="mr-1.5">
                          {sev.glyph}
                        </span>
                        {ev.severity}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums whitespace-nowrap">
                        {ev.pgaG.toFixed(4)} g
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        MMI {ev.mercalli}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {ev.durationSec.toFixed(2)} s
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums whitespace-nowrap">
                        {ev.dominantFreqHz.toFixed(1)} Hz · Eje {ev.dominantAxis}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {ev.source}
                        {ev.alertSent ? ' · Alerta' : ''}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onInspect(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-cyan-800 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/60 rounded-md transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Traza
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportSinglePdf(ev)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev.id)}
                            aria-label={`Eliminar evento ${ev.id}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Tactile List Rows */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((ev) => {
              const sev = getSeverityIndicator(ev.severity);
              return (
                <div key={ev.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className={`text-sm ${sev.cls}`}>
                        <span aria-hidden="true" className="mr-1.5">
                          {sev.glyph}
                        </span>
                        {ev.severity} · MMI {ev.mercalli}
                      </div>
                      <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {new Date(ev.startedAt).toLocaleString('es-ES')}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ev.pgaG.toFixed(4)} g
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {ev.durationSec.toFixed(1)} s · {ev.dominantFreqHz.toFixed(1)} Hz
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {ev.source}
                      {ev.alertSent ? ' · Alerta emitida' : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspect(ev)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60 rounded-lg min-h-[40px]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Traza
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportSinglePdf(ev)}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-lg min-h-[40px]"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev.id)}
                        aria-label={`Eliminar evento ${ev.id}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
