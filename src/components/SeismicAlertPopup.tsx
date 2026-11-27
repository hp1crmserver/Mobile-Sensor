import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Bell, Volume2, X } from 'lucide-react';
import { SeismicSeverity } from '../types/seismic';

export interface AlertPopupData {
  id: string;
  kind: 'seismic' | 'test';
  title: string;
  detail: string;
  pgaG: number;
  mercalli: string;
  severity: SeismicSeverity;
  stationName: string;
  timestamp: number;
  alexaNote?: string;
}

interface SeismicAlertPopupProps {
  alert: AlertPopupData | null;
  onDismiss: () => void;
  onReplaySound: (severity: SeismicSeverity) => void;
}

export const SeismicAlertPopup: React.FC<SeismicAlertPopupProps> = ({
  alert,
  onDismiss,
  onReplaySound,
}) => {
  const getAccentTheme = (popup: AlertPopupData) => {
    if (popup.kind === 'test') {
      return {
        ring: 'border-cyan-500/40',
        pulseBg: 'bg-cyan-500/15',
        iconBg: 'bg-cyan-600 text-white',
        kicker: 'text-cyan-700 dark:text-cyan-400',
        kickerLabel: 'ALERTA DE PRUEBA',
        buttonBg: 'bg-slate-900 dark:bg-cyan-700 hover:bg-slate-800 dark:hover:bg-cyan-600 text-white',
      };
    }
    if (popup.severity === 'Severo' || popup.severity === 'Significativo') {
      return {
        ring: 'border-rose-500/50',
        pulseBg: 'bg-rose-500/20',
        iconBg: 'bg-rose-600 text-white',
        kicker: 'text-rose-700 dark:text-rose-400',
        kickerLabel: 'ALERTA DE MOVIMIENTO DETECTADO',
        buttonBg: 'bg-rose-600 hover:bg-rose-700 text-white',
      };
    }
    return {
      ring: 'border-amber-500/50',
      pulseBg: 'bg-amber-500/20',
      iconBg: 'bg-amber-600 text-white',
      kicker: 'text-amber-700 dark:text-amber-400',
      kickerLabel: 'ALERTA DE MOVIMIENTO DETECTADO',
      buttonBg: 'bg-amber-600 hover:bg-amber-700 text-white',
    };
  };

  return (
    <AnimatePresence>
      {alert && (
        <motion.div
          key={alert.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="seismic-popup-title"
          onClick={onDismiss}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.92, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border-2 ${getAccentTheme(alert).ring} shadow-2xl overflow-hidden`}
          >
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar alerta"
              className="absolute top-3 right-3 z-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6 text-center space-y-5">
              <div className="relative mx-auto w-20 h-20 flex items-center justify-center">
                <motion.div
                  animate={{ scale: [1, 1.55, 1.85], opacity: [0.65, 0.25, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut' }}
                  className={`absolute inset-2 rounded-full ${getAccentTheme(alert).pulseBg}`}
                />
                <motion.div
                  animate={{ scale: [1, 1.32, 1.55], opacity: [0.7, 0.3, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut', delay: 0.45 }}
                  className={`absolute inset-2 rounded-full ${getAccentTheme(alert).pulseBg}`}
                />
                <motion.div
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ duration: 0.7, repeat: Infinity, ease: 'easeInOut' }}
                  className={`relative w-14 h-14 rounded-full flex items-center justify-center shadow-md ${getAccentTheme(alert).iconBg}`}
                >
                  {alert.kind === 'test' ? (
                    <Bell className="w-7 h-7" />
                  ) : (
                    <AlertTriangle className="w-7 h-7" />
                  )}
                </motion.div>
              </div>

              <div className="space-y-1.5">
                <p className={`text-xs font-mono font-semibold tracking-wider ${getAccentTheme(alert).kicker}`}>
                  {getAccentTheme(alert).kickerLabel}
                </p>
                <h2
                  id="seismic-popup-title"
                  className="text-xl font-bold text-slate-900 dark:text-slate-100 text-balance"
                >
                  {alert.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">{alert.detail}</p>
              </div>

              <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-center">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Aceleración g</div>
                  <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                    {alert.pgaG.toFixed(3)} g
                  </div>
                </div>
                <div className="border-x border-slate-200 dark:border-slate-700">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Mercalli</div>
                  <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                    MMI {alert.mercalli}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hora</div>
                  <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                    {new Date(alert.timestamp).toLocaleTimeString('es-ES', {
                      hour12: false,
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </div>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">{alert.stationName}</p>

              {alert.alexaNote && (
                <div
                  className={`px-3 py-2 rounded-xl text-xs font-medium border ${
                    alert.alexaNote.toLowerCase().includes('error') ||
                    alert.alexaNote.toLowerCase().includes('apagado')
                      ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                      : alert.alexaNote.toLowerCase().includes('notificada')
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {alert.alexaNote}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onReplaySound(alert.severity)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors min-h-[44px] sm:flex-1"
                >
                  <Volume2 className="w-4 h-4" />
                  Repetir Sonido
                </button>
                <button
                  type="button"
                  onClick={onDismiss}
                  className={`inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold rounded-xl transition-colors min-h-[44px] sm:flex-[1.5] ${getAccentTheme(alert).buttonBg}`}
                >
                  Entendido
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
