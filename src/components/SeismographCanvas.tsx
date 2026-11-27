import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { AccelSample, ChannelVisibility, SensorStatus } from '../types/seismic';
import { GRAVITY_MS2 } from '../utils/seismicEngine';

interface SeismographCanvasProps {
  samplesRef: React.RefObject<AccelSample[]>;
  thresholdG: number;
  alertThresholdG: number;
  status: SensorStatus;
  isEventActive: boolean;
}

type ScaleMode = 'auto' | '0.1' | '0.5' | '1.5';

export const SeismographCanvas: React.FC<SeismographCanvasProps> = ({
  samplesRef,
  thresholdG,
  alertThresholdG,
  status,
  isEventActive,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [channels, setChannels] = useState<ChannelVisibility>({
    x: true,
    y: true,
    z: true,
    mag: true,
  });
  const [scaleMode, setScaleMode] = useState<ScaleMode>('auto');
  const [paused, setPaused] = useState(false);
  const frozenSnapshotRef = useRef<AccelSample[]>([]);
  const [probe, setProbe] = useState<{
    px: number;
    sample: AccelSample;
  } | null>(null);

  const channelsRef = useRef(channels);
  const scaleModeRef = useRef(scaleMode);
  const pausedRef = useRef(paused);
  const thresholdRef = useRef({ thresholdG, alertThresholdG });
  const pointerXRef = useRef<number | null>(null);

  useEffect(() => {
    channelsRef.current = channels;
  }, [channels]);

  useEffect(() => {
    scaleModeRef.current = scaleMode;
  }, [scaleMode]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      frozenSnapshotRef.current = [...(samplesRef.current ?? [])];
    }
  }, [paused, samplesRef]);

  useEffect(() => {
    thresholdRef.current = { thresholdG, alertThresholdG };
  }, [thresholdG, alertThresholdG]);

  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) {
        rafId = requestAnimationFrame(render);
        return;
      }

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(render);
        return;
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#090E1A';
      ctx.fillRect(0, 0, width, height);

      const padLeft = 52;
      const padRight = 14;
      const padTop = 18;
      const padBottom = 24;
      const plotW = Math.max(width - padLeft - padRight, 60);
      const plotH = Math.max(height - padTop - padBottom, 60);
      const midY = padTop + plotH / 2;

      const data = pausedRef.current
        ? frozenSnapshotRef.current
        : samplesRef.current ?? [];

      const windowMs = 10000;
      const latestT = data.length > 0 ? data[data.length - 1].t : performance.timeOrigin + performance.now();
      const minT = latestT - windowMs;

      // Determine Y scale in g
      let maxRangeG = 0.1;
      if (scaleModeRef.current === 'auto') {
        let observedPeakG = Math.max(thresholdRef.current.alertThresholdG * 1.4, 0.05);
        for (let i = 0; i < data.length; i++) {
          const s = data[i];
          if (s.t < minT) continue;
          const peakAxisG = Math.max(
            Math.abs(s.x) / GRAVITY_MS2,
            Math.abs(s.y) / GRAVITY_MS2,
            Math.abs(s.z) / GRAVITY_MS2,
            s.magG
          );
          if (peakAxisG > observedPeakG) observedPeakG = peakAxisG;
        }
        maxRangeG = Math.min(Math.max(observedPeakG * 1.25, 0.05), 3.0);
      } else {
        maxRangeG = parseFloat(scaleModeRef.current);
      }

      const gToY = (valG: number) => midY - (valG / maxRangeG) * (plotH * 0.45);

      // Grid lines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;

      const horizontalFractions = [-1, -0.5, 0, 0.5, 1];
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      horizontalFractions.forEach((f) => {
        const valG = f * maxRangeG;
        const y = gToY(valG);
        ctx.beginPath();
        ctx.strokeStyle = f === 0 ? 'rgba(148, 163, 184, 0.3)' : 'rgba(148, 163, 184, 0.1)';
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        const label = f === 0 ? '0.00g' : `${valG > 0 ? '+' : ''}${valG.toFixed(2)}g`;
        ctx.fillText(label, padLeft - 6, y);
      });

      // Vertical time grid (every 2 seconds)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let sec = 0; sec <= 10; sec += 2) {
        const x = padLeft + (sec / 10) * plotW;
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
        ctx.moveTo(x, padTop);
        ctx.lineTo(x, padTop + plotH);
        ctx.stroke();
        const label = sec === 10 ? 'Ahora' : `-${10 - sec}s`;
        ctx.fillText(label, x, padTop + plotH + 6);
      }

      // Threshold lines (+thresholdG & +alertThresholdG)
      const { thresholdG: thG, alertThresholdG: alG } = thresholdRef.current;
      if (thG <= maxRangeG) {
        const yTh = gToY(thG);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.beginPath();
        ctx.moveTo(padLeft, yTh);
        ctx.lineTo(padLeft + plotW, yTh);
        ctx.stroke();
        ctx.restore();
      }

      if (alG <= maxRangeG) {
        const yAl = gToY(alG);
        ctx.save();
        ctx.setLineDash([5, 3]);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
        ctx.beginPath();
        ctx.moveTo(padLeft, yAl);
        ctx.lineTo(padLeft + plotW, yAl);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#FB7185';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`Alerta ${alG.toFixed(2)}g`, padLeft + 6, yAl - 2);
      }

      // Clip plot area for traces
      ctx.save();
      ctx.beginPath();
      ctx.rect(padLeft, padTop, plotW, plotH);
      ctx.clip();

      const visible = data.filter((s) => s.t >= minT);
      const drawChannel = (
        getter: (s: AccelSample) => number,
        color: string,
        lineWidth: number
      ) => {
        if (visible.length < 2) return;
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        for (let i = 0; i < visible.length; i++) {
          const s = visible[i];
          const px = padLeft + ((s.t - minT) / windowMs) * plotW;
          const py = gToY(getter(s));
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };

      const ch = channelsRef.current;
      if (ch.x) drawChannel((s) => s.x / GRAVITY_MS2, '#06B6D4', 1.4);
      if (ch.y) drawChannel((s) => s.y / GRAVITY_MS2, '#10B981', 1.4);
      if (ch.z) drawChannel((s) => s.z / GRAVITY_MS2, '#F59E0B', 1.4);
      if (ch.mag) drawChannel((s) => s.magG, '#F8FAFC', 1.8);

      // Crosshair probe
      if (pointerXRef.current !== null && visible.length > 0) {
        const px = Math.min(Math.max(pointerXRef.current, padLeft), padLeft + plotW);
        const targetT = minT + ((px - padLeft) / plotW) * windowMs;

        let closest = visible[0];
        let minDiff = Math.abs(visible[0].t - targetT);
        for (let i = 1; i < visible.length; i++) {
          const d = Math.abs(visible[i].t - targetT);
          if (d < minDiff) {
            minDiff = d;
            closest = visible[i];
          }
        }

        const snapX = padLeft + ((closest.t - minT) / windowMs) * plotW;
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(snapX, padTop);
        ctx.lineTo(snapX, padTop + plotH);
        ctx.stroke();

        // Draw dot on magnitude
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(snapX, gToY(closest.magG), 3.5, 0, Math.PI * 2);
        ctx.fill();

        setProbe((prev) =>
          prev && prev.sample.t === closest.t && Math.abs(prev.px - snapX) < 1
            ? prev
            : { px: snapX, sample: closest }
        );
      }

      ctx.restore();
      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [samplesRef]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerXRef.current = e.clientX - rect.left;
  };

  const handlePointerLeave = () => {
    pointerXRef.current = null;
    setProbe(null);
  };

  const toggleChannel = (key: keyof ChannelVisibility) => {
    setChannels((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden transition-colors">
      {/* Seismograph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Sismógrafo Triaxial en Vivo
          </span>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {isEventActive
              ? '▲ Evento en captura'
              : status === 'monitoring'
                ? '● Flujo activo'
                : '○ En espera'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Channel toggles */}
          <div className="flex items-center gap-1 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-lg">
            {(
              [
                { key: 'x', label: 'X', dot: 'bg-cyan-500' },
                { key: 'y', label: 'Y', dot: 'bg-emerald-500' },
                { key: 'z', label: 'Z', dot: 'bg-amber-500' },
                { key: 'mag', label: '|a|', dot: 'bg-slate-900 dark:bg-white' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleChannel(item.key)}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[32px] ${
                  channels[item.key]
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${item.dot}`} />
                {item.label}
              </button>
            ))}
          </div>

          {/* Vertical scale */}
          <select
            aria-label="Escala vertical del sismógrafo"
            value={scaleMode}
            onChange={(e) => setScaleMode(e.target.value as ScaleMode)}
            className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-cyan-500"
          >
            <option value="auto">Escala: Auto</option>
            <option value="0.1">±0.10 g</option>
            <option value="0.5">±0.50 g</option>
            <option value="1.5">±1.50 g</option>
          </select>

          {/* Pause trace inspection */}
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
              paused
                ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            {paused ? 'Reanudar' : 'Pausar Traza'}
          </button>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative w-full h-[270px] sm:h-[320px] bg-[#090E1A] cursor-crosshair select-none touch-none"
      >
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Empty / Inactive prompt overlay */}
        {status !== 'monitoring' && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none px-4">
            <div className="bg-slate-950/80 border border-slate-800 rounded-lg px-4 py-2.5 text-center">
              <p className="text-xs font-mono text-slate-300">
                {status === 'calibrating'
                  ? 'Calibrando línea base del acelerógrafo...'
                  : 'Activa el monitoreo o dispara un pulso sísmico de prueba'}
              </p>
            </div>
          </div>
        )}

        {/* Crosshair HUD Probe */}
        {probe && (
          <div
            className="absolute top-3 right-3 pointer-events-none bg-slate-950/90 border border-slate-700 rounded-lg px-3 py-2 text-[11px] font-mono text-slate-200 tabular-nums space-y-0.5"
          >
            <div className="text-slate-400">
              {new Date(probe.sample.t).toLocaleTimeString('es-ES', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })}
              .{String(Math.floor(probe.sample.t % 1000)).padStart(3, '0')}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-cyan-400">X {(probe.sample.x / GRAVITY_MS2).toFixed(3)}g</span>
              <span className="text-emerald-400">Y {(probe.sample.y / GRAVITY_MS2).toFixed(3)}g</span>
              <span className="text-amber-400">Z {(probe.sample.z / GRAVITY_MS2).toFixed(3)}g</span>
              <span className="text-white font-semibold">|a| {probe.sample.magG.toFixed(3)}g</span>
            </div>
          </div>
        )}
      </div>

      {/* Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-cyan-700 dark:text-cyan-400">─ Eje X</span>
          <span className="text-emerald-700 dark:text-emerald-400">─ Eje Y</span>
          <span className="text-amber-700 dark:text-amber-400">─ Eje Z</span>
          <span className="text-slate-900 dark:text-slate-100 font-medium">─ Magnitud |a|</span>
        </div>
        <span>Ventana móvil: 10.0 s</span>
      </div>
    </div>
  );
};
