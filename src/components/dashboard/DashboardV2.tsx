import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Droplet,
  Utensils,
  Syringe,
  Radio,
  Clock,
  RotateCcw,
  Edit3,
  Activity,
} from 'lucide-react';
import { LogEntry, UserSettings } from '../../types';
import { cn, getTs } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import AnimatedNumber from '../common/AnimatedNumber';
import BottomSheet from '../common/BottomSheet';
import { useAppStore } from '../../stores/useAppStore';

interface DashboardV2Props {
  logs: LogEntry[];
  settings: UserSettings;
  lastG: LogEntry | null;
  iob: number;
  todayStats: { carbs?: number; insulin?: number; bolus?: number; basal?: number };
  tir: { low: number; inRange: number; high: number };
  trend: { text?: string; label?: string; deltaText?: string; color?: string };
  isInsulinMode: boolean;
  setTab: (t: string) => void;
  onOpenGlucoseModal: () => void;
  onEditLog: (log: LogEntry) => void;
}

type TimelineRangeHours = 3 | 6 | 12 | 24;

export default function DashboardV2({
  logs,
  settings,
  lastG,
  iob,
  todayStats: _todayStats,
  tir,
  trend,
  isInsulinMode,
  setTab,
  onOpenGlucoseModal,
  onEditLog,
}: DashboardV2Props) {
  const [rangeHours, setRangeHours] = useState<TimelineRangeHours>(12);
  const [scrubPct, setScrubPct] = useState<number>(100);
  const [selectedEvent, setSelectedEvent] = useState<LogEntry | null>(null);

  const targetMin = settings.targetMin || 70;
  const targetMax = settings.targetMax || 180;
  const now = Date.now();
  const windowMs = rangeHours * 60 * 60 * 1000;
  const windowStart = now - windowMs;

  // Szacowanie aktywnych węglowodanów (COB) z posiłków z ostatnich 3.5h (liniowe wchłanianie)
  const cob = useMemo(() => {
    const cobWindowMs = 3.5 * 60 * 60 * 1000;
    let total = 0;
    (logs || []).forEach((l) => {
      if (l.type === 'meal' || (l.type === 'bolus' && l.linkedMeal?.carbs)) {
        const ts = getTs(l.timestamp);
        const age = now - ts;
        if (age >= 0 && age < cobWindowMs) {
          const grams = l.type === 'meal' ? Number(l.value || 0) : Number(l.linkedMeal?.carbs || 0);
          if (grams > 0) {
            total += grams * (1 - age / cobWindowMs);
          }
        }
      }
    });
    return Math.round(total);
  }, [logs, now]);

  // Punkty glukozy w wybranym oknie czasu (posortowane rosnąco)
  const glucosePoints = useMemo(() => {
    return (logs || [])
      .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && getTs(l.timestamp) >= windowStart && getTs(l.timestamp) <= now)
      .map((l) => ({ ts: getTs(l.timestamp), val: Number(l.value || 0) }))
      .filter((p) => Number.isFinite(p.val) && p.val > 0)
      .sort((a, b) => a.ts - b.ts);
  }, [logs, windowStart, now]);

  // Zdarzenia na osi czasu (posiłki, dawki, wymiany osprzętu)
  const timelineEvents = useMemo(() => {
    return (logs || [])
      .filter((l) => {
        const ts = getTs(l.timestamp);
        if (ts < windowStart || ts > now) return false;
        return l.type === 'meal' || l.type === 'bolus' || l.type === 'site_change' || l.type === 'sensor_change';
      })
      .sort((a, b) => getTs(a.timestamp) - getTs(b.timestamp))
      .slice(-12);
  }, [logs, windowStart, now]);

  // Obliczanie ścieżki SVG dla wykresu z osią Y i marginesami
  const svgW = 360;
  const svgH = 168;
  const padLeft = 32;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 10;

  const minVal = useMemo(() => {
    const vals = glucosePoints.map((p) => p.val);
    const rawMin = Math.min(targetMin - 10, ...(vals.length ? vals : [70]));
    return Math.max(35, Math.floor(rawMin / 10) * 10);
  }, [glucosePoints, targetMin]);

  const maxVal = useMemo(() => {
    const vals = glucosePoints.map((p) => p.val);
    const rawMax = Math.max(targetMax + 20, ...(vals.length ? vals : [180]));
    return Math.ceil(rawMax / 10) * 10;
  }, [glucosePoints, targetMax]);

  const toX = (ts: number) => {
    const ratio = (ts - windowStart) / Math.max(1, windowMs);
    return padLeft + Math.max(0, Math.min(1, ratio)) * (svgW - padLeft - padRight);
  };

  const toY = (val: number) => {
    const ratio = (val - minVal) / Math.max(1, maxVal - minVal);
    const usableH = svgH - padTop - padBottom;
    return Math.max(padTop, Math.min(svgH - padBottom, svgH - padBottom - ratio * usableH));
  };

  const linePath = useMemo(() => {
    if (glucosePoints.length === 0) return '';
    if (glucosePoints.length === 1) {
      const x = toX(glucosePoints[0].ts);
      const y = toY(glucosePoints[0].val);
      return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    // Płynne łączenie punktów wygładzoną krzywą (midpoint quadratic)
    const pts = glucosePoints.map((p) => ({ x: toX(p.ts), y: toY(p.val) }));
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) / 2;
      const midY = (pts[i].y + pts[i + 1].y) / 2;
      d += ` Q ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
    }
    const last = pts[pts.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    return d;
  }, [glucosePoints, windowStart, windowMs, minVal, maxVal]);

  const areaPath = useMemo(() => {
    if (glucosePoints.length < 2) return '';
    const firstX = toX(glucosePoints[0].ts).toFixed(1);
    const lastX = toX(glucosePoints[glucosePoints.length - 1].ts).toFixed(1);
    const base = svgH - padBottom;
    return `${linePath} L ${lastX} ${base} L ${firstX} ${base} Z`;
  }, [linePath, glucosePoints]);

  // Punkt pod kursorem suwaka
  const scrubTargetTs = windowStart + (scrubPct / 100) * windowMs;
  const scrubPoint = useMemo(() => {
    if (glucosePoints.length === 0) return null;
    let best = glucosePoints[0];
    let bestDiff = Math.abs(best.ts - scrubTargetTs);
    for (const p of glucosePoints) {
      const diff = Math.abs(p.ts - scrubTargetTs);
      if (diff < bestDiff) {
        best = p;
        bestDiff = diff;
      }
    }
    return best;
  }, [glucosePoints, scrubTargetTs]);

  const nearestEvent = useMemo(() => {
    if (!scrubPoint || timelineEvents.length === 0) return null;
    let best: LogEntry | null = null;
    let bestDiff = 25 * 60 * 1000; // max 25 min od punktu
    for (const ev of timelineEvents) {
      const diff = Math.abs(getTs(ev.timestamp) - scrubPoint.ts);
      if (diff < bestDiff) {
        best = ev;
        bestDiff = diff;
      }
    }
    return best;
  }, [scrubPoint, timelineEvents]);

  const currentGlucose = lastG ? Math.round(Number(lastG.value || 0)) : null;
  const lastAgeMin = lastG ? Math.max(0, Math.round((now - getTs(lastG.timestamp)) / 60000)) : null;

  const statusTone =
    currentGlucose === null
      ? 'text-slate-400'
      : currentGlucose < targetMin
        ? 'text-rose-500'
        : currentGlucose > targetMax
          ? 'text-amber-500'
          : 'text-emerald-500';

  const statusDot =
    currentGlucose === null
      ? 'bg-slate-400'
      : currentGlucose < targetMin
        ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]'
        : currentGlucose > targetMax
          ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]'
          : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]';

  // Czas osprzętu
  const sensorStartRaw = (settings as any).sensorChangeDate || (settings as any).sensorStartDate;
  const sensorHours = sensorStartRaw
    ? Math.max(0, Math.floor((now - Number(sensorStartRaw)) / 3600000))
    : null;
  const siteHours = settings.infusionSetChangeDate
    ? Math.max(0, Math.floor((now - Number(settings.infusionSetChangeDate)) / 3600000))
    : null;

  const todayAvgGlucose = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayStart = startOfDay.getTime();
    const todayVals = (logs || [])
      .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && getTs(l.timestamp) >= todayStart)
      .map((l) => Number(l.value || 0))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (todayVals.length === 0) return 0;
    return Math.round(todayVals.reduce((s, v) => s + v, 0) / todayVals.length);
  }, [logs]);

  const formatEventLabel = (ev: LogEntry) => {
    if (ev.type === 'meal') return `🍽️ ${Math.round(Number(ev.value || 0))}g`;
    if (ev.type === 'bolus') return `💉 ${Number(ev.value || 0).toFixed(1)}j`;
    if (ev.type === 'sensor_change') return '📡';
    return '💧';
  };

  return (
    <div className="space-y-4">
      {/* 1. GÓRNA KARTA STANU (HERO CARD) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="glass-card !p-5 space-y-4 border border-white/50 dark:border-white/10 shadow-xl relative overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className={cn('w-2 h-2 rounded-full', statusDot)} />
              <span className={cn('text-[10px] font-black uppercase tracking-[0.2em]', statusTone)}>
                Stan odczytów
              </span>
            </div>

            <div className="flex items-baseline gap-2.5 mt-1.5">
              <span className="text-5xl font-black tracking-tight dark:text-white tabular-nums font-display">
                {currentGlucose !== null ? <AnimatedNumber value={currentGlucose} /> : '--'}
              </span>
              <div className="flex flex-col">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  mg/dL
                </span>
                <span className={cn('text-xs font-bold', statusTone)}>
                  {trend?.deltaText ? `${trend.deltaText} • ` : ''}
                  {trend?.text || trend?.label || 'stabilnie'}
                </span>
              </div>
            </div>

            {lastAgeMin !== null && (
              <p className="text-[10px] font-bold text-slate-400 mt-1 flex items-center gap-1">
                <Clock size={11} />
                {lastAgeMin === 0 ? 'Przed chwilą' : `${lastAgeMin} min temu`} • zakres {targetMin}–{targetMax}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {isInsulinMode && (
              <span className="px-3 py-1 rounded-2xl text-[11px] font-black bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 tabular-nums">
                IOB <AnimatedNumber value={iob} decimals={1} suffix="j" />
              </span>
            )}
            <span className="px-3 py-1 rounded-2xl text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 tabular-nums">
              COB <AnimatedNumber value={cob} suffix="g" />
            </span>
          </div>
        </div>

        {/* Pasek dzisiejszego zakresu */}
        <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/10">
          <div className="flex justify-between items-center text-[11px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Dzisiaj w zakresie</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              <AnimatedNumber value={tir.inRange} suffix="%" />{' '}
              <span className="text-slate-400 font-semibold">
                {todayAvgGlucose > 0 ? `• śr. ${todayAvgGlucose}` : ''}
              </span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 overflow-hidden flex p-0.5 gap-0.5">
            {tir.low > 0 && <div className="h-full rounded-full bg-rose-500" style={{ width: `${tir.low}%` }} />}
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(2, tir.inRange)}%` }} />
            {tir.high > 0 && <div className="h-full rounded-full bg-amber-500" style={{ width: `${tir.high}%` }} />}
          </div>
        </div>
      </motion.div>

      {/* 2. PASEK 4 SZYBKICH AKCJI POD KCIUKIEM */}
      {!settings.followerMode && (
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              onOpenGlucoseModal();
            }}
            className="glass-card !p-3 flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer border border-white/50 dark:border-white/5"
          >
            <span className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
              <Activity size={16} />
            </span>
            <span className="text-[11px] font-black dark:text-white tracking-tight">Pomiar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setTab('meal');
            }}
            className="glass-card !p-3 flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer border border-white/50 dark:border-white/5"
          >
            <span className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Utensils size={16} />
            </span>
            <span className="text-[11px] font-black dark:text-white tracking-tight">Posiłek</span>
          </button>

          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setTab(isInsulinMode ? 'bolus' : 'history');
            }}
            className="glass-card !p-3 flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer border border-white/50 dark:border-white/5"
          >
            <span className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center">
              <Syringe size={16} />
            </span>
            <span className="text-[11px] font-black dark:text-white tracking-tight">
              {isInsulinMode ? 'Dawka' : 'Dziennik'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              Haptics.light();
              useAppStore.getState().setInitialAction('devices');
              setTab('profile');
            }}
            className="glass-card !p-3 flex flex-col items-center gap-1.5 active:scale-95 transition-transform cursor-pointer border border-white/50 dark:border-white/5"
          >
            <span className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-500 flex items-center justify-center">
              <Radio size={16} />
            </span>
            <span className="text-[11px] font-black dark:text-white tracking-tight">Osprzęt</span>
          </button>
        </div>
      )}

      {/* 3. INTERAKTYWNA OŚ CZASU DNIA */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, delay: 0.04 }}
        className="glass-card !p-4 space-y-3 border border-white/50 dark:border-white/10 shadow-lg"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-indigo-500 block">
              Oś czasu dnia
            </span>
            <p className="text-xs font-bold dark:text-white truncate mt-0.5">
              {scrubPoint
                ? `${new Date(scrubPoint.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${Math.round(scrubPoint.val)} mg/dL${nearestEvent ? ` • ${formatEventLabel(nearestEvent)}` : ''}`
                : 'Brak odczytów w wybranym oknie czasu'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/60 dark:border-white/10 shrink-0">
            {([3, 6, 12, 24] as TimelineRangeHours[]).map((h) => {
              const active = rangeHours === h;
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    setRangeHours(h);
                    setScrubPct(100);
                  }}
                  className={cn(
                    'relative px-2 py-1 rounded-lg text-[10px] font-black transition-colors cursor-pointer',
                    active ? 'text-white' : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="timeline-range-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-indigo-500 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{h}h</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wykres SVG z osią Y, strefami kolorów i punktami zdarzeń */}
        <div className="relative w-full pt-1">
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-44 overflow-visible">
            <defs>
              <linearGradient id="v2TimelineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="v2StrokeGrad" gradientUnits="userSpaceOnUse" x1="0" y1={0} x2="0" y2={svgH}>
                <stop offset={`${Math.max(0, Math.min(1, toY(targetMax) / svgH)) * 100}%`} stopColor="#f59e0b" />
                <stop offset={`${Math.max(0, Math.min(1, toY(targetMax) / svgH)) * 100}%`} stopColor="#10b981" />
                <stop offset={`${Math.max(0, Math.min(1, toY(targetMin) / svgH)) * 100}%`} stopColor="#10b981" />
                <stop offset={`${Math.max(0, Math.min(1, toY(targetMin) / svgH)) * 100}%`} stopColor="#f43f5e" />
              </linearGradient>
            </defs>

            {/* Siatka i etykiety osi Y */}
            {[maxVal, targetMax, Math.round((targetMax + targetMin) / 2), targetMin].map((tick) => {
              const y = toY(tick);
              const isThreshold = tick === targetMax || tick === targetMin;
              return (
                <g key={tick}>
                  <line
                    x1={padLeft}
                    y1={y}
                    x2={svgW - padRight}
                    y2={y}
                    stroke="currentColor"
                    className={
                      tick === targetMax
                        ? 'text-amber-500/45'
                        : tick === targetMin
                          ? 'text-rose-500/45'
                          : 'text-slate-300/40 dark:text-white/10'
                    }
                    strokeWidth={isThreshold ? 1.2 : 0.8}
                    strokeDasharray={isThreshold ? '4 4' : '2 4'}
                  />
                  <text
                    x={padLeft - 5}
                    y={y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-500 text-[9px] font-bold tabular-nums"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Strefa docelowa */}
            <rect
              x={padLeft}
              y={toY(targetMax)}
              width={svgW - padLeft - padRight}
              height={Math.max(8, toY(targetMin) - toY(targetMax))}
              rx={6}
              fill="#10b981"
              opacity={0.08}
            />

            {areaPath && <path d={areaPath} fill="url(#v2TimelineGrad)" />}
            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="url(#v2StrokeGrad)"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {/* Kropki pojedynczych pomiarów, jeśli jest ich <= 45 */}
            {glucosePoints.length <= 45 &&
              glucosePoints.map((p, idx) => {
                const dotColor =
                  p.val < targetMin ? '#f43f5e' : p.val > targetMax ? '#f59e0b' : '#10b981';
                return (
                  <circle
                    key={`${p.ts}-${idx}`}
                    cx={toX(p.ts)}
                    cy={toY(p.val)}
                    r={2.5}
                    fill={dotColor}
                    opacity={0.85}
                  />
                );
              })}

            {/* Pionowe linie łączące zdarzenia z krzywą */}
            {timelineEvents.map((ev) => {
              const x = toX(getTs(ev.timestamp));
              const lineColor =
                ev.type === 'meal' ? '#f59e0b' : ev.type === 'bolus' ? '#6366f1' : '#14b8a6';
              return (
                <line
                  key={`guide-${ev.id}`}
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={svgH - padBottom}
                  stroke={lineColor}
                  strokeWidth={1}
                  strokeDasharray="2 3"
                  opacity={0.35}
                />
              );
            })}

            {scrubPoint && (() => {
              const cx = toX(scrubPoint.ts);
              const cy = toY(scrubPoint.val);
              const dotColor =
                scrubPoint.val < targetMin ? '#f43f5e' : scrubPoint.val > targetMax ? '#f59e0b' : '#10b981';
              const pillX = Math.max(padLeft + 22, Math.min(svgW - padRight - 22, cx));
              const pillY = cy < 32 ? cy + 20 : cy - 16;
              return (
                <>
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={svgH - padBottom}
                    stroke="currentColor"
                    className="text-slate-500 dark:text-slate-300"
                    strokeWidth={1.5}
                    strokeDasharray="3 3"
                    opacity={0.7}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={6}
                    fill={dotColor}
                    stroke="white"
                    strokeWidth={2.5}
                  />
                  <rect
                    x={pillX - 20}
                    y={pillY - 10}
                    width={40}
                    height={17}
                    rx={8.5}
                    fill={dotColor}
                  />
                  <text
                    x={pillX}
                    y={pillY + 2}
                    textAnchor="middle"
                    className="fill-white text-[10px] font-black tabular-nums"
                  >
                    {Math.round(scrubPoint.val)}
                  </text>
                </>
              );
            })()}
          </svg>

          {/* Znaczniki wpisów bezpośrednio na osi czasu (z przesunięciem warstw przy zagęszczeniu) */}
          <div
            className="relative h-10 border-t border-slate-200/70 dark:border-white/10 mt-1"
            style={{ marginLeft: `${(padLeft / svgW) * 100}%`, marginRight: `${(padRight / svgW) * 100}%` }}
          >
            {timelineEvents.map((ev, idx) => {
              const leftPct = Math.max(5, Math.min(95, ((getTs(ev.timestamp) - windowStart) / Math.max(1, windowMs)) * 100));
              const badgeStyle =
                ev.type === 'meal'
                  ? 'border-amber-500/35 text-amber-600 dark:text-amber-400'
                  : ev.type === 'bolus'
                    ? 'border-indigo-500/35 text-indigo-600 dark:text-indigo-400'
                    : 'border-teal-500/35 text-teal-600 dark:text-teal-400';

              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    setSelectedEvent(ev);
                  }}
                  style={{ left: `${leftPct}%`, top: idx % 2 === 0 ? '-11px' : '11px' }}
                  className={cn(
                    'absolute -translate-x-1/2 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border text-[10px] font-black shadow-sm cursor-pointer active:scale-95 transition-transform whitespace-nowrap',
                    badgeStyle
                  )}
                >
                  {formatEventLabel(ev)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Suwak przeszukiwania osi czasu */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              value={scrubPct}
              onChange={(e) => setScrubPct(Number(e.target.value))}
              aria-label="Przesuń po osi czasu"
              className="flex-1 accent-indigo-500 cursor-pointer"
            />
            {scrubPct < 98 && (
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setScrubPct(100);
                }}
                className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-indigo-500 text-white flex items-center gap-1 shrink-0 active:scale-95 transition-transform cursor-pointer"
              >
                <RotateCcw size={11} />
                Teraz
              </button>
            )}
          </div>
          <div className="flex justify-between text-[10px] font-bold text-slate-400">
            <span>{new Date(windowStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>{new Date(windowStart + windowMs / 2).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>Teraz</span>
          </div>
        </div>
      </motion.div>

      {/* 4. STAN OSPRZĘTU */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="glass-card !p-3.5 flex items-center gap-3 border border-white/50 dark:border-white/5">
          <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
            <Radio size={17} />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Sensor</span>
            <span className="text-xs font-black dark:text-white truncate block">
              {sensorHours !== null ? `${Math.floor(sensorHours / 24) + 1} dzień (${sensorHours}h)` : 'Brak daty'}
            </span>
          </div>
        </div>

        <div className="glass-card !p-3.5 flex items-center gap-3 border border-white/50 dark:border-white/5">
          <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center shrink-0">
            <Droplet size={17} />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">Wkłucie</span>
            <span className="text-xs font-black dark:text-white truncate block">
              {siteHours !== null ? `${siteHours}h temu` : 'Brak daty'}
            </span>
          </div>
        </div>
      </div>

      {/* Podgląd zdarzenia z osi czasu w BottomSheet */}
      <BottomSheet
        isOpen={!!selectedEvent}
        onClose={() => setSelectedEvent(null)}
        zIndexClass="z-[120]"
        maxWidthClass="max-w-md"
        variant="solid"
        noPadding
        className="p-5 space-y-4"
      >
        {selectedEvent && (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-500">
                  {new Date(getTs(selectedEvent.timestamp)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <h4 className="text-lg font-black dark:text-white mt-0.5">
                  {selectedEvent.type === 'meal'
                    ? `Posiłek • ${Math.round(Number(selectedEvent.value || 0))}g W`
                    : selectedEvent.type === 'bolus'
                      ? `Zarejestrowana dawka • ${Number(selectedEvent.value || 0).toFixed(1)}j`
                      : selectedEvent.type === 'sensor_change'
                        ? 'Wymiana sensora'
                        : 'Wymiana wkłucia'}
                </h4>
              </div>
            </div>

            {selectedEvent.notes && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800/70 p-3.5 rounded-2xl">
                {selectedEvent.notes}
              </p>
            )}

            <div className="flex gap-2.5">
              {(selectedEvent.type === 'meal' || selectedEvent.type === 'bolus') && !settings.followerMode && (
                <button
                  type="button"
                  onClick={() => {
                    const ev = selectedEvent;
                    setSelectedEvent(null);
                    onEditLog(ev);
                  }}
                  className="flex-1 py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 size={14} />
                  Edytuj wpis
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="flex-1 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-xs uppercase tracking-wider cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
