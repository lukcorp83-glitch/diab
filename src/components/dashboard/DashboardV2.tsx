import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Droplet,
  Utensils,
  Syringe,
  Radio,
  Clock,
  Edit3,
  Activity,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from 'lucide-react';
import { LogEntry, UserSettings } from '../../types';
import { cn, getTs } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import AnimatedNumber from '../common/AnimatedNumber';
import BottomSheet from '../common/BottomSheet';
import GlucoseChart from '../GlucoseChart';
import { FloatingTrendArrow } from '../GlikoWidget';
import ShortcutsWidget from './widgets/ShortcutsWidget';
import { useAppStore } from '../../stores/useAppStore';

interface DashboardV2Props {
  logs: LogEntry[];
  settings: UserSettings;
  lastG: LogEntry | null;
  iob: number;
  todayStats: { carbs?: number; insulin?: number; bolus?: number; basal?: number };
  tir: { low: number; inRange: number; high: number };
  trend: {
    icon?: React.ReactNode;
    text?: string;
    label?: string;
    direction?: string;
    deltaText?: string;
    color?: string;
  };
  isInsulinMode: boolean;
  pumpStatus?: any;
  shortcuts?: any[];
  user?: any;
  setTab: (t: string) => void;
  onOpenGlucoseModal: () => void;
  onEditLog: (log: LogEntry) => void;
}

type TimelineRangeHours = 3 | 6 | 12 | 24;

function formatRemainingTime(remainingMs: number): { label: string; expired: boolean } {
  if (remainingMs <= 0) {
    const overdueH = Math.max(1, Math.floor(Math.abs(remainingMs) / 3600000));
    const days = Math.floor(overdueH / 24);
    const hours = overdueH % 24;
    return {
      label: days > 0 ? `Po terminie +${days}d ${hours}h` : `Po terminie +${hours}h`,
      expired: true,
    };
  }
  const totalHours = Math.floor(remainingMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return { label: `Za ${days}d ${hours}h`, expired: false };
  }
  if (totalHours > 0) {
    return { label: `Za ${totalHours}h`, expired: false };
  }
  const mins = Math.max(1, Math.floor(remainingMs / 60000));
  return { label: `Za ${mins} min`, expired: false };
}

export default function DashboardV2({
  logs,
  settings,
  lastG,
  iob,
  todayStats: _todayStats,
  tir: _tir,
  trend,
  isInsulinMode,
  pumpStatus,
  shortcuts = [],
  user,
  setTab,
  onOpenGlucoseModal,
  onEditLog,
}: DashboardV2Props) {
  const [rangeHours, setRangeHours] = useState<TimelineRangeHours>(6);
  const [scrubPct, setScrubPct] = useState<number>(100);
  const [selectedEvent, setSelectedEvent] = useState<LogEntry | null>(null);
  const eventsScrollRef = useRef<HTMLDivElement>(null);
  const isDraggingEventsRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);
  const hasDraggedEventsRef = useRef(false);

  const isGlass = Boolean(settings.glassmorphismEnabled) && !settings.ecoMode;
  const isMaterial =
    Boolean(settings.material3Enabled) ||
    (typeof window !== 'undefined' && localStorage.getItem('material3Enabled') === 'true');

  const cardSurface = cn(
    'glass-card transition-all',
    isGlass
      ? 'backdrop-blur-xl bg-white/25 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset'
      : isMaterial
        ? 'border border-slate-200/70 dark:border-white/10 shadow-md'
        : 'bg-white/90 dark:bg-slate-900/90 border border-slate-200/70 dark:border-slate-800 shadow-lg'
  );

  const targetMin = settings.targetMin || 70;
  const targetMax = settings.targetMax || 180;
  const now = Date.now();
  const windowMs = rangeHours * 60 * 60 * 1000;
  const windowStart = now - windowMs;

  // Szacowanie aktywnych węglowodanów (COB) z posiłków z ostatnich 3.5h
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

  // Zdarzenia na osi czasu (posiłki, dawki, wymiany osprzętu)
  const timelineEvents = useMemo(() => {
    return (logs || [])
      .filter((l) => {
        const ts = getTs(l.timestamp);
        if (ts < windowStart || ts > now) return false;
        return l.type === 'meal' || l.type === 'bolus' || l.type === 'site_change' || l.type === 'sensor_change';
      })
      .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp))
      .slice(0, 24);
  }, [logs, windowStart, now]);

  const glucosePoints = useMemo(() => {
    return (logs || [])
      .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && getTs(l.timestamp) >= windowStart && getTs(l.timestamp) <= now)
      .map((l) => ({ ts: getTs(l.timestamp), val: Number(l.value || 0) }))
      .filter((p) => Number.isFinite(p.val) && p.val > 0)
      .sort((a, b) => a.ts - b.ts);
  }, [logs, windowStart, now]);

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

  const nearestScrubEvent = useMemo(() => {
    if (!scrubPoint || timelineEvents.length === 0) return null;
    let best: LogEntry | null = null;
    let bestDiff = 25 * 60 * 1000;
    for (const ev of timelineEvents) {
      const diff = Math.abs(getTs(ev.timestamp) - scrubPoint.ts);
      if (diff < bestDiff) {
        best = ev;
        bestDiff = diff;
      }
    }
    return best;
  }, [scrubPoint, timelineEvents]);

  const { todayAvgGlucose, todayTir } = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const todayStart = startOfDay.getTime();
    const todayVals = (logs || [])
      .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && getTs(l.timestamp) >= todayStart)
      .map((l) => Number(l.value || 0))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (todayVals.length === 0) {
      return {
        todayAvgGlucose: 0,
        todayTir: { hasData: false, low: 0, inRange: 0, high: 0 },
      };
    }
    let lowCount = 0;
    let highCount = 0;
    let inRangeCount = 0;
    let sum = 0;
    for (const v of todayVals) {
      sum += v;
      if (v < targetMin) lowCount++;
      else if (v > targetMax) highCount++;
      else inRangeCount++;
    }
    const total = todayVals.length;
    return {
      todayAvgGlucose: Math.round(sum / total),
      todayTir: {
        hasData: true,
        low: Math.round((lowCount / total) * 100),
        inRange: Math.round((inRangeCount / total) * 100),
        high: Math.round((highCount / total) * 100),
      },
    };
  }, [logs, targetMin, targetMax]);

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

  const statusBorderLeft =
    currentGlucose === null
      ? 'border-l-slate-400'
      : currentGlucose < targetMin
        ? 'border-l-rose-500'
        : currentGlucose > targetMax
          ? 'border-l-amber-500'
          : 'border-l-emerald-500';

  const statusDot =
    currentGlucose === null
      ? 'bg-slate-400'
      : currentGlucose < targetMin
        ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]'
        : currentGlucose > targetMax
          ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]'
          : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]';

  // Czas do końca Sensora i Wkłucia
  const sensorStartRaw =
    Number((settings as any).sensorChangeDate || localStorage.getItem('sensorChangeDate') || 0) || null;
  const sensorTotalMs = (settings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
  const sensorRemainingMs = sensorStartRaw ? sensorStartRaw + sensorTotalMs - now : null;
  const sensorInfo = sensorRemainingMs !== null ? formatRemainingTime(sensorRemainingMs) : null;
  const sensorProgress =
    sensorRemainingMs !== null
      ? Math.max(0, Math.min(100, (sensorRemainingMs / sensorTotalMs) * 100))
      : 0;

  const siteStartRaw =
    Number(settings.infusionSetChangeDate || localStorage.getItem('infusionSetChangeDate') || 0) || null;
  const siteTotalMs = (settings.infusionSetDurationDays || 3) * 24 * 60 * 60 * 1000;
  const siteRemainingMs = siteStartRaw ? siteStartRaw + siteTotalMs - now : null;
  const siteInfo = siteRemainingMs !== null ? formatRemainingTime(siteRemainingMs) : null;
  const siteProgress =
    siteRemainingMs !== null
      ? Math.max(0, Math.min(100, (siteRemainingMs / siteTotalMs) * 100))
      : 0;

  const formatEventLabel = (ev: LogEntry) => {
    if (ev.type === 'meal') return `🍽️ ${Math.round(Number(ev.value || 0))}g`;
    if (ev.type === 'bolus') return `💉 ${Number(ev.value || 0).toFixed(1)}j`;
    if (ev.type === 'sensor_change') return '📡 Sensor';
    return '💧 Wkłucie';
  };

  return (
    <div className="space-y-4">
      {/* 1. GÓRNA KARTA STANU (HERO CARD) ze Smart Strzałką i obsługą motywów */}
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        whileTap={{ scale: 0.985 }}
        onClick={() => {
          Haptics.light();
          setTab('chart');
        }}
        className={cn(
          cardSurface,
          '!p-5 space-y-4 rounded-[2.25rem] border-l-[6px] relative overflow-hidden cursor-pointer breath',
          statusBorderLeft
        )}
      >
        {/* Subtelna poświata tła (wyłączana w trybie Eco) */}
        {!settings.ecoMode && (
          <motion.div
            animate={{ scale: [1, 1.18, 1], opacity: [0.08, 0.16, 0.08] }}
            transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
            className={cn(
              'pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full blur-3xl',
              currentGlucose !== null && currentGlucose > targetMax
                ? 'bg-amber-500'
                : currentGlucose !== null && currentGlucose < targetMin
                  ? 'bg-rose-500'
                  : 'bg-emerald-500'
            )}
          />
        )}

        <div className="flex items-start justify-between gap-3 relative z-10">
          <div>
            <div className="flex items-center gap-2">
              <span className={cn('w-2 h-2 rounded-full', statusDot)} />
              <span className={cn('text-[10px] font-black uppercase tracking-[0.2em]', statusTone)}>
                Stan odczytów
              </span>
            </div>

            <div className="flex items-center gap-3 mt-1.5">
              <span className="text-5xl font-black tracking-tight dark:text-white tabular-nums font-display leading-none">
                {currentGlucose !== null ? <AnimatedNumber value={currentGlucose} /> : '--'}
              </span>

              {/* Nasza Smart Strzałka ze starego ekranu */}
              {trend?.icon && (
                <div className="flex items-center justify-center p-2 rounded-2xl bg-slate-100/70 dark:bg-white/10 shadow-inner">
                  <FloatingTrendArrow trend={trend} />
                </div>
              )}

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
              <p className="text-[10px] font-bold text-slate-400 mt-1.5 flex items-center gap-1">
                <Clock size={11} />
                {lastAgeMin === 0 ? 'Przed chwilą' : `${lastAgeMin} min temu`} • zakres {targetMin}–{targetMax}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {isInsulinMode && (
              <span className="px-3 py-1 rounded-2xl text-[11px] font-black bg-accent-500/15 text-accent-600 dark:text-accent-400 border border-accent-500/20 tabular-nums">
                IOB <AnimatedNumber value={iob} decimals={1} suffix="j" />
              </span>
            )}
            <span className="px-3 py-1 rounded-2xl text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 tabular-nums">
              COB <AnimatedNumber value={cob} suffix="g" />
            </span>
          </div>
        </div>

        {/* Pasek dzisiejszego zakresu */}
        <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/10 relative z-10">
          <div className="flex justify-between items-center text-[11px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Dzisiaj w zakresie</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {todayTir.hasData ? <AnimatedNumber value={todayTir.inRange} suffix="%" /> : '—'}{' '}
              <span className="text-slate-400 font-semibold">
                {todayAvgGlucose > 0 ? `• śr. ${todayAvgGlucose}` : ''}
              </span>
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-slate-800/80 overflow-hidden flex p-0.5 gap-0.5">
            {todayTir.low > 0 && <div className="h-full rounded-full bg-rose-500 transition-all duration-500" style={{ width: `${todayTir.low}%` }} />}
            {todayTir.hasData && <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(2, todayTir.inRange)}%` }} />}
            {todayTir.high > 0 && <div className="h-full rounded-full bg-amber-500 transition-all duration-500" style={{ width: `${todayTir.high}%` }} />}
          </div>
        </div>
      </motion.div>

      {/* 2. PASEK 4 SZYBKICH AKCJI POD KCIUKIEM (pixelowa sprężyna) */}
      {!settings.followerMode && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.04 }}
          className="grid grid-cols-4 gap-2"
        >
          {[
            {
              label: 'Pomiar',
              icon: <Activity size={16} />,
              badgeClass: 'bg-rose-500/15 text-rose-500',
              onClick: onOpenGlucoseModal,
            },
            {
              label: 'Posiłek',
              icon: <Utensils size={16} />,
              badgeClass: 'bg-amber-500/15 text-amber-500',
              onClick: () => setTab('meal'),
            },
            {
              label: isInsulinMode ? 'Dawka' : 'Dziennik',
              icon: <Syringe size={16} />,
              badgeClass: 'bg-accent-500/15 text-accent-500',
              onClick: () => setTab(isInsulinMode ? 'bolus' : 'history'),
            },
            {
              label: 'Osprzęt',
              icon: <Radio size={16} />,
              badgeClass: 'bg-teal-500/15 text-teal-500',
              onClick: () => {
                useAppStore.getState().setInitialAction('devices');
                setTab('profile');
              },
            },
          ].map((btn) => (
            <motion.button
              key={btn.label}
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 460, damping: 25 }}
              onClick={() => {
                Haptics.light();
                btn.onClick();
              }}
              className={cn(
                cardSurface,
                '!p-3 rounded-[1.5rem] flex flex-col items-center gap-1.5 cursor-pointer select-none'
              )}
            >
              <span className={cn('w-8 h-8 rounded-xl flex items-center justify-center', btn.badgeClass)}>
                {btn.icon}
              </span>
              <span className="text-[11px] font-black dark:text-white tracking-tight">{btn.label}</span>
            </motion.button>
          ))}
        </motion.div>
      )}

      {/* 3. PEŁNY WYKRES + PRZESUWANA OŚ CZASU DNIA */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.08 }}
        className={cn(cardSurface, '!p-4 space-y-3 rounded-[2.25rem]')}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-accent-500 block">
              Oś czasu dnia
            </span>
            <p className="text-[11px] font-bold dark:text-white truncate">
              {scrubPct < 98 && scrubPoint
                ? `${new Date(scrubPoint.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${Math.round(scrubPoint.val)} mg/dL${nearestScrubEvent ? ` • ${formatEventLabel(nearestScrubEvent)}` : ''}`
                : `Pełny wykres i zdarzenia z ostatnich ${rangeHours}h`}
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
                    'relative px-2.5 py-1 rounded-lg text-[10px] font-black transition-colors cursor-pointer',
                    active ? 'text-white' : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="timeline-range-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-accent-500 shadow-sm"
                    />
                  )}
                  <span className="relative z-10">{h}h</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pełny, czytelny GlucoseChart z aplikacji */}
        <div className="w-full">
          <GlucoseChart
            hours={rangeHours}
            targetMin={targetMin}
            targetMax={targetMax}
            theme={settings.theme || 'system'}
            settings={settings}
            pumpStatus={pumpStatus}
          />
        </div>

        {/* Przesuwany suwak osi czasu */}
        <div className="pt-1 space-y-1">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              value={scrubPct}
              onChange={(e) => setScrubPct(Number(e.target.value))}
              aria-label="Przesuń po osi czasu"
              className="flex-1 accent-accent-500 cursor-pointer"
            />
            {scrubPct < 98 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  Haptics.light();
                  setScrubPct(100);
                }}
                className="px-2.5 py-1 rounded-xl text-[10px] font-black bg-accent-500 text-white flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCcw size={11} />
                Teraz
              </motion.button>
            )}
          </div>
          <div className="flex justify-between text-[10px] font-bold text-slate-400">
            <span>{new Date(windowStart).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>{new Date(windowStart + windowMs / 2).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span>Teraz</span>
          </div>
        </div>

        {/* Interaktywny pasek zdarzeń w tym oknie czasu */}
        {timelineEvents.length > 0 && (
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                Zdarzenia na osi ({timelineEvents.length})
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    eventsScrollRef.current?.scrollBy({ left: -180, behavior: 'smooth' });
                  }}
                  className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer active:scale-90 transition-transform"
                  aria-label="Przewiń zdarzenia w lewo"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    eventsScrollRef.current?.scrollBy({ left: 180, behavior: 'smooth' });
                  }}
                  className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer active:scale-90 transition-transform"
                  aria-label="Przewiń zdarzenia w prawo"
                >
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
            <div
              ref={eventsScrollRef}
              onMouseDown={(e) => {
                if (!eventsScrollRef.current) return;
                isDraggingEventsRef.current = true;
                hasDraggedEventsRef.current = false;
                dragStartXRef.current = e.pageX - eventsScrollRef.current.offsetLeft;
                dragScrollLeftRef.current = eventsScrollRef.current.scrollLeft;
              }}
              onMouseMove={(e) => {
                if (!isDraggingEventsRef.current || !eventsScrollRef.current) return;
                const x = e.pageX - eventsScrollRef.current.offsetLeft;
                const walk = (x - dragStartXRef.current) * 1.4;
                if (Math.abs(walk) > 4) hasDraggedEventsRef.current = true;
                eventsScrollRef.current.scrollLeft = dragScrollLeftRef.current - walk;
              }}
              onMouseUp={() => { isDraggingEventsRef.current = false; }}
              onMouseLeave={() => { isDraggingEventsRef.current = false; }}
              className="flex gap-2 overflow-x-auto scrollbar-none pb-1 cursor-grab active:cursor-grabbing select-none"
            >
              {timelineEvents.map((ev) => {
                const badgeStyle =
                  ev.type === 'meal'
                    ? 'bg-amber-500/10 border-amber-500/25 text-amber-600 dark:text-amber-400'
                    : ev.type === 'bolus'
                      ? 'bg-accent-500/10 border-accent-500/25 text-accent-600 dark:text-accent-400'
                      : 'bg-teal-500/10 border-teal-500/25 text-teal-600 dark:text-teal-400';

                return (
                  <motion.button
                    key={ev.id}
                    type="button"
                    whileTap={{ scale: 0.93 }}
                    onClick={() => {
                      if (hasDraggedEventsRef.current) return;
                      Haptics.light();
                      setSelectedEvent(ev);
                    }}
                    className={cn(
                      'shrink-0 px-3 py-1.5 rounded-2xl border text-[10px] font-black flex items-center gap-1.5 cursor-pointer',
                      badgeStyle
                    )}
                  >
                    <span className="opacity-70 tabular-nums">
                      {new Date(getTs(ev.timestamp)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                    <span>{formatEventLabel(ev)}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>

      {/* 4. STAN OSPRZĘTU — ODLICZANIE CZASU DO KOŃCA */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.12 }}
        className="grid grid-cols-2 gap-2.5"
      >
        <motion.div
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 26 }}
          onClick={() => {
            Haptics.light();
            useAppStore.getState().setInitialAction('devices');
            setTab('profile');
          }}
          className={cn(cardSurface, '!p-3.5 space-y-2 rounded-[1.75rem] cursor-pointer')}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'w-9 h-9 rounded-2xl flex items-center justify-center shrink-0',
                sensorInfo?.expired ? 'bg-rose-500/15 text-rose-500' : 'bg-accent-500/15 text-accent-500'
              )}
            >
              <Radio size={17} />
            </div>
            <div className="min-w-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                Sensor (do końca)
              </span>
              <span
                className={cn(
                  'text-xs font-black truncate block',
                  sensorInfo?.expired ? 'text-rose-500' : 'dark:text-white'
                )}
              >
                {sensorInfo ? sensorInfo.label : 'Brak daty'}
              </span>
            </div>
          </div>
          {sensorInfo && (
            <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-500', sensorInfo.expired ? 'bg-rose-500' : 'bg-accent-500')}
                style={{ width: `${sensorProgress}%` }}
              />
            </div>
          )}
        </motion.div>

        <motion.div
          whileTap={{ scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 460, damping: 26 }}
          onClick={() => {
            Haptics.light();
            useAppStore.getState().setInitialAction('devices');
            setTab('profile');
          }}
          className={cn(cardSurface, '!p-3.5 space-y-2 rounded-[1.75rem] cursor-pointer')}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={cn(
                'w-9 h-9 rounded-2xl flex items-center justify-center shrink-0',
                siteInfo?.expired ? 'bg-rose-500/15 text-rose-500' : 'bg-teal-500/15 text-teal-500'
              )}
            >
              <Droplet size={17} />
            </div>
            <div className="min-w-0">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block">
                Wkłucie (do końca)
              </span>
              <span
                className={cn(
                  'text-xs font-black truncate block',
                  siteInfo?.expired ? 'text-rose-500' : 'dark:text-white'
                )}
              >
                {siteInfo ? siteInfo.label : 'Brak daty'}
              </span>
            </div>
          </div>
          {siteInfo && (
            <div className="h-1.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
              <div
                className={cn('h-full rounded-full transition-all duration-500', siteInfo.expired ? 'bg-rose-500' : 'bg-teal-500')}
                style={{ width: `${siteProgress}%` }}
              />
            </div>
          )}
        </motion.div>
      </motion.div>

      {/* 5. SZYBKIE SKRÓTY POSIŁKÓW JEDNYM KLIKNIĘCIEM */}
      {!settings.followerMode && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.16 }}
        >
          <ShortcutsWidget
            shortcuts={shortcuts}
            user={user}
            setTab={setTab}
            isEditingLayout={false}
            size="2x1"
          />
        </motion.div>
      )}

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
                <span className="text-[10px] font-black uppercase tracking-widest text-accent-500">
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
                  className="flex-1 py-3 rounded-2xl bg-accent-500 hover:bg-accent-600 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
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
