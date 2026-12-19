import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Footprints,
  Dumbbell,
  MapPin,
  Plus,
  Minus,
  BarChart2,
  Maximize2,
} from 'lucide-react';
import { LogEntry, UserSettings } from '../../types';
import { cn, getTs, extractInfusionSite, safeJsonParse } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { healthService } from '../../services/healthService';
import AnimatedNumber from '../common/AnimatedNumber';
import BottomSheet from '../common/BottomSheet';
import SegmentedButton from '../common/SegmentedButton';
import GlucoseChart from '../GlucoseChart';
import GlikoSenseIcon from '../GlikoSenseIcon';
import { FloatingTrendArrow } from '../GlikoWidget';
import ShortcutsWidget from './widgets/ShortcutsWidget';
import MedicationsWidget from '../MedicationsWidget';
import QuickActionsDock from './QuickActionsDock';
import CureNowCard from './CureNowCard';
import { APP_VERSION, IS_BETA_CHANNEL } from '../../constants';
import VirtualPet from '../VirtualPet';
import i18n from '../../i18n';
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
  const [showMLPrediction, setShowMLPrediction] = useState<boolean>(() => {
    try {
      return safeJsonParse<boolean>(localStorage.getItem('glikosfera_ml_prediction'), true);
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('glikosfera_ml_prediction', JSON.stringify(showMLPrediction));
    } catch (_) {}
  }, [showMLPrediction]);
  const [scrubPct, setScrubPct] = useState<number>(100);
  const [selectedEvent, setSelectedEvent] = useState<LogEntry | null>(null);
  const eventsScrollRef = useRef<HTMLDivElement>(null);
  const isDraggingEventsRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragScrollLeftRef = useRef(0);
  const hasDraggedEventsRef = useRef(false);

  const widgetsCarouselRef = useRef<HTMLDivElement>(null);
  const isDraggingWidgetsRef = useRef(false);
  const hasDraggedWidgetsRef = useRef(false);
  const widgetsDragStartXRef = useRef(0);
  const widgetsDragScrollLeftRef = useRef(0);

  const todayKey = useMemo(() => new Date().toISOString().split('T')[0], []);
  const parseHydrationGlasses = (raw: string | null): number => {
    if (!raw) return 0;
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return parsed >= 50 ? Math.round(parsed / 250) : parsed;
  };
  const [waterGlasses, setWaterGlasses] = useState<number>(() => {
    try {
      return parseHydrationGlasses(
        localStorage.getItem(`glikosense_hydration_${new Date().toISOString().split('T')[0]}`)
      );
    } catch {
      return 0;
    }
  });
  const waterMl = waterGlasses * 250;
  const [stepsCount, setStepsCount] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(`glikocontrol_steps_${new Date().toISOString().split('T')[0]}`);
      return saved !== null ? parseInt(saved, 10) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const syncWater = () => {
      try {
        const saved = localStorage.getItem(`glikosense_hydration_${todayKey}`);
        setWaterGlasses(parseHydrationGlasses(saved));
      } catch {}
    };
    window.addEventListener('storage', syncWater);
    window.addEventListener('hydration_updated', syncWater);
    return () => {
      window.removeEventListener('storage', syncWater);
      window.removeEventListener('hydration_updated', syncWater);
    };
  }, [todayKey]);

  useEffect(() => {
    let mounted = true;
    const unsubscribeCloud = healthService.listenToCloudSteps(user, todayKey, (cloudSteps) => {
      if (mounted && typeof cloudSteps === 'number') {
        setStepsCount(cloudSteps);
      }
    });
    const fetchSteps = async () => {
      try {
        if (healthService.isAvailable()) {
          const hasAccess = await healthService.requestAuthorization();
          if (hasAccess) {
            const count = await healthService.getStepsLast24h();
            if (mounted && count !== null && count >= 0) {
              setStepsCount(count);
              healthService.syncStepsToCloud(user, count, false, todayKey);
            }
          }
        }
      } catch {}
    };
    fetchSteps();
    return () => {
      mounted = false;
      if (typeof unsubscribeCloud === 'function') unsubscribeCloud();
    };
  }, [user, todayKey]);

  const handleChangeWaterGlass = (delta: number) => {
    const nextGlasses = Math.max(0, waterGlasses + delta);
    if (nextGlasses === waterGlasses) return;
    Haptics.light();
    setWaterGlasses(nextGlasses);
    try {
      localStorage.setItem(`glikosense_hydration_${todayKey}`, String(nextGlasses));
      window.dispatchEvent(new Event('hydration_updated'));
    } catch {}
  };

  const todaySummary = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();
    let carbs = Number(_todayStats?.carbs || 0);
    let insulin = Number(_todayStats?.insulin || 0);
    let activityMins = 0;
    let lastSiteName = '';

    const sortedSiteLogs = logs
      .filter((l) => l.type === 'site_change' && !(l.notes || '').toLowerCase().includes('zbiorniczk'))
      .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp));
    if (sortedSiteLogs.length > 0) {
      lastSiteName = extractInfusionSite(sortedSiteLogs[0]);
    } else {
      lastSiteName =
        (settings as any)?.lastInfusionSite ||
        (typeof window !== 'undefined' ? localStorage.getItem('lastInfusionSite') : '') ||
        '';
    }

    for (const l of logs) {
      const ts = getTs(l.timestamp);
      if (ts < startMs) continue;
      if (l.type === 'activity') {
        activityMins += Number(l.value || 0);
      }
      if (!_todayStats?.carbs && l.type === 'meal') {
        carbs += Number(l.value || 0);
      }
      if (!_todayStats?.insulin && (l.type === 'bolus' || (l.type as string) === 'insulin')) {
        insulin += Number(l.value || 0);
      }
    }

    return {
      carbs: Math.round(carbs),
      insulin: Number(insulin.toFixed(1)),
      activityMins: Math.round(activityMins),
      lastSiteName,
    };
  }, [logs, _todayStats, (settings as any)?.lastInfusionSite]);

  const isGlass = Boolean(settings.glassmorphismEnabled) && !settings.ecoMode;
  const isMaterial =
    Boolean(settings.material3Enabled) ||
    (typeof window !== 'undefined' && localStorage.getItem('material3Enabled') === 'true');

  const cardSurface = cn(
    'transition-[transform,background-color,box-shadow] duration-200 border-0',
    isGlass
      ? 'backdrop-blur-xl bg-white/75 dark:bg-slate-900/55 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.16),0_3px_8px_-3px_rgba(15,23,42,0.06)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.09)]'
      : isMaterial
        ? 'bg-[color-mix(in_srgb,var(--app-accent-100)_42%,white)] dark:bg-[color-mix(in_srgb,var(--app-accent-950)_36%,#16181f)] shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_24px_-10px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.06)]'
        : 'bg-white/95 dark:bg-slate-900/75 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.15),0_3px_8px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)]'
  );
  const interactiveCardSurface = cn(
    cardSurface,
    'hover:-translate-y-0.5 active:shadow-[0_5px_12px_-5px_rgba(15,23,42,0.16)] dark:active:shadow-[0_6px_14px_-6px_rgba(0,0,0,0.65)]'
  );

  const targetMin = settings.targetMin || 70;
  const targetMax = settings.targetMax || 180;
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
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

  const statusDot =
    currentGlucose === null
      ? 'bg-slate-400'
      : currentGlucose < targetMin
        ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]'
        : currentGlucose > targetMax
          ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)]'
          : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]';

  // Czas do końca Sensora i Wkłucia (z uwzględnieniem najnowszych logów wymiany)
  const latestSensorLogTs = useMemo(() => {
    const match = (logs || [])
      .filter((l) => l.type === 'sensor_change')
      .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp))[0];
    return match ? getTs(match.timestamp) : 0;
  }, [logs]);

  const latestSiteLogTs = useMemo(() => {
    const match = (logs || [])
      .filter((l) => l.type === 'site_change' && !(l.notes || '').toLowerCase().includes('zbiorniczk'))
      .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp))[0];
    return match ? getTs(match.timestamp) : 0;
  }, [logs]);

  const sensorStartRaw =
    Math.max(
      Number((settings as any).sensorChangeDate || 0),
      Number(typeof window !== 'undefined' ? localStorage.getItem('sensorChangeDate') || 0 : 0),
      latestSensorLogTs
    ) || null;
  const sensorTotalMs = (settings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
  const sensorRemainingMs = sensorStartRaw ? sensorStartRaw + sensorTotalMs - now : null;
  const sensorInfo = sensorRemainingMs !== null ? formatRemainingTime(sensorRemainingMs) : null;
  const sensorProgress =
    sensorRemainingMs !== null
      ? Math.max(0, Math.min(100, (sensorRemainingMs / sensorTotalMs) * 100))
      : 0;

  const siteStartRaw =
    Math.max(
      Number(settings.infusionSetChangeDate || 0),
      Number(typeof window !== 'undefined' ? localStorage.getItem('infusionSetChangeDate') || 0 : 0),
      latestSiteLogTs
    ) || null;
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
      {/* 1. OTWARTA SCENA STANU (BEZ RAMKI) ze Smart Strzałką i obsługą motywów */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        whileTap={{ scale: 0.99 }}
        onClick={() => {
          Haptics.light();
          setTab('chart');
        }}
        className="px-1.5 pt-1 pb-2 space-y-4 relative overflow-visible cursor-pointer"
      >
        {/* Subtelna poświata tła (wyłączana w trybie Eco) */}
        {!settings.ecoMode && (
          <motion.div
            animate={{ scale: [1, 1.15, 1], opacity: [0.12, 0.22, 0.12] }}
            transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
            className={cn(
              'pointer-events-none absolute -top-10 left-4 w-56 h-36 rounded-full blur-3xl',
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
              <span className={cn('text-[10px] font-black uppercase tracking-[0.22em]', statusTone)}>
                Stan odczytów
              </span>
            </div>

            <div className="flex items-center gap-3.5 mt-2">
              <span className="text-6xl font-black tracking-tighter dark:text-white tabular-nums font-display leading-none">
                {currentGlucose !== null ? <AnimatedNumber value={currentGlucose} /> : '--'}
              </span>

              {/* Nasza Smart Strzałka */}
              {trend?.icon && (
                <div className="flex items-center justify-center p-2.5 rounded-2xl bg-slate-200/60 dark:bg-white/10">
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
              <p className="text-[10px] font-bold text-slate-400 mt-2 flex items-center gap-1">
                <Clock size={11} />
                {lastAgeMin === 0 ? 'Przed chwilą' : `${lastAgeMin} min temu`} • zakres {targetMin}–{targetMax}
              </p>
            )}
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0 pt-1">
            {isInsulinMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  Haptics.light();
                  setTab('bolus');
                }}
                className="px-3 py-1 rounded-full text-[11px] font-black bg-accent-500/15 text-accent-600 dark:text-accent-400 tabular-nums cursor-pointer hover:brightness-95 active:scale-95 transition-transform"
              >
                IOB <AnimatedNumber value={iob} decimals={1} suffix="j" />
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                Haptics.light();
                setTab('meal');
              }}
              className="px-3 py-1 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 tabular-nums cursor-pointer hover:brightness-95 active:scale-95 transition-transform"
            >
              COB <AnimatedNumber value={cob} suffix="g" />
            </button>
          </div>
        </div>

        {/* Pasek dzisiejszego zakresu (bezramkowy) */}
        <div className="space-y-1.5 pt-1 relative z-10">
          <div className="flex justify-between items-center text-[11px]">
            <span className="font-bold uppercase tracking-wider text-slate-400">Dzisiaj w zakresie</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {todayTir.hasData ? <AnimatedNumber value={todayTir.inRange} suffix="%" /> : '—'}{' '}
              <span className="text-slate-400 font-semibold">
                {todayAvgGlucose > 0 ? `• śr. ${todayAvgGlucose}` : ''}
              </span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200/70 dark:bg-white/[0.07] overflow-hidden flex gap-0.5">
            {todayTir.low > 0 && <div className="h-full rounded-full bg-rose-500 transition-all duration-500" style={{ width: `${todayTir.low}%` }} />}
            {todayTir.hasData && <div className="h-full rounded-full bg-emerald-500 transition-all duration-500" style={{ width: `${Math.max(2, todayTir.inRange)}%` }} />}
            {todayTir.high > 0 && <div className="h-full rounded-full bg-amber-500 transition-all duration-500" style={{ width: `${todayTir.high}%` }} />}
          </div>
        </div>
      </motion.div>

      {/* 2. PASEK 4 SZYBKICH AKCJI + ROZSUWANE MENU Z EDYCJĄ I SLOTAMI (+) */}
      {!settings.followerMode && (
        <QuickActionsDock
          isInsulinMode={isInsulinMode}
          setTab={setTab}
          onOpenGlucoseModal={onOpenGlucoseModal}
        />
      )}

      {/* 3. PEŁNY WYKRES + PRZESUWANA OŚ CZASU DNIA (WTUPIONY BEZ RAMKI) */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.08 }}
        className="px-1 py-1 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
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

          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                Haptics.selection();
                setShowMLPrediction((prev) => !prev);
              }}
              aria-pressed={showMLPrediction}
              className={cn(
                'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-tight transition-all cursor-pointer',
                showMLPrediction
                  ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400 shadow-sm'
                  : 'bg-slate-200/60 dark:bg-white/[0.06] text-slate-400 dark:text-slate-500'
              )}
              title={showMLPrediction ? 'Wyłącz prognozę GlikoSense na wykresie' : 'Włącz prognozę GlikoSense na wykresie'}
            >
              <GlikoSenseIcon size={13} isAnalyzing={showMLPrediction} />
              <span>GlikoSense</span>
              <span className="opacity-80">{showMLPrediction ? 'ON' : 'OFF'}</span>
            </motion.button>

            <SegmentedButton
              size="sm"
              value={rangeHours}
              onChange={(val) => {
                Haptics.light();
                setRangeHours(val as TimelineRangeHours);
                setScrubPct(100);
              }}
              options={([3, 6, 12, 24] as TimelineRangeHours[]).map((h) => ({
                value: h,
                label: `${h}h`,
              }))}
              className="shrink-0"
            />

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                Haptics.light();
                setTab('chart');
              }}
              aria-label="Otwórz pełny wykres"
              title="Pełny wykres"
              className="w-8 h-8 rounded-xl bg-slate-200/60 dark:bg-white/[0.06] hover:bg-slate-300/60 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Maximize2 size={14} />
            </motion.button>
          </div>
        </div>

        {/* Pełny, czytelny GlucoseChart z aplikacji lub pusty stan dla nowych użytkowników */}
        <div className="w-full">
          {glucosePoints.length > 0 ? (
            <GlucoseChart
              hours={rangeHours}
              targetMin={targetMin}
              targetMax={targetMax}
              theme={settings.theme || 'system'}
              settings={settings}
              showMLPrediction={showMLPrediction}
              pumpStatus={pumpStatus}
            />
          ) : (
            <div className="py-10 px-4 rounded-2xl border border-dashed border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.02] flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-accent-500/15 text-accent-500 flex items-center justify-center">
                <Activity size={20} />
              </div>
              <div className="max-w-xs space-y-1">
                <p className="text-sm font-black text-slate-800 dark:text-white">
                  {i18n.t('dashboard_v2.no_glucose_title', { defaultValue: 'Brak odczytów w tym oknie' })}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {i18n.t('dashboard_v2.no_glucose_desc', { defaultValue: 'Połącz Nightscout, xDrip+ lub nasłuch powiadomień, aby zobaczyć wykres glikemii na żywo.' })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setTab('profile');
                }}
                className="px-4 py-2 rounded-full bg-accent-500 hover:bg-accent-600 text-white text-[11px] font-black uppercase tracking-wider shadow-sm active:scale-95 transition-all cursor-pointer"
              >
                {i18n.t('dashboard_v2.connect_btn', { defaultValue: 'Połącz Nightscout / xDrip+' })}
              </button>
            </div>
          )}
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

      {/* 4. STAN OSPRZĘTU — IDENTYCZNY UKŁAD I WYRÓWNANIE NA KAŻDYM EKRANIE */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.12 }}
        className={cn('grid gap-2.5 items-stretch', isInsulinMode ? 'grid-cols-2' : 'grid-cols-1')}
      >
        {[
          {
            id: 'sensor',
            title: 'Sensor',
            info: sensorInfo,
            progress: sensorProgress,
            icon: <Radio size={17} />,
            iconTone: 'bg-accent-500/15 text-accent-500',
            barTone: 'bg-accent-500',
          },
          ...(isInsulinMode
            ? [
                {
                  id: 'site',
                  title: 'Wkłucie',
                  info: siteInfo,
                  progress: siteProgress,
                  icon: <Droplet size={17} />,
                  iconTone: 'bg-teal-500/15 text-teal-500',
                  barTone: 'bg-teal-500',
                },
              ]
            : []),
        ].map((item) => (
          <motion.div
            key={item.id}
            whileTap={{ scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 26 }}
            onClick={() => {
              Haptics.light();
              try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
              useAppStore.getState().setInitialAction('devices');
              setTab('profile');
            }}
            className={cn(interactiveCardSurface, '!p-3.5 h-full flex flex-col justify-between gap-2.5 rounded-[1.75rem] cursor-pointer')}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={cn(
                  'w-9 h-9 rounded-2xl flex items-center justify-center shrink-0',
                  item.info?.expired ? 'bg-rose-500/15 text-rose-500' : item.iconTone
                )}
              >
                {item.icon}
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block whitespace-nowrap truncate leading-tight">
                  {item.title} • do końca
                </span>
                <span
                  className={cn(
                    'text-xs font-black block whitespace-nowrap truncate tabular-nums leading-tight mt-0.5',
                    item.info?.expired ? 'text-rose-500' : 'dark:text-white'
                  )}
                >
                  {item.info ? item.info.label : 'Brak daty'}
                </span>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden mt-auto">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  item.info?.expired ? 'bg-rose-500' : item.barTone
                )}
                style={{ width: `${item.info ? item.progress : 0}%` }}
              />
            </div>
          </motion.div>
        ))}
      </motion.div>

      {/* Karta kontekstowa CURE: najważniejsze dane na ten moment */}
      {(settings.cureEnabled ?? (localStorage.getItem('cureEnabled') !== 'false')) && (
        <CureNowCard
          logs={logs}
          settings={settings}
          currentGlucose={lastG?.value ?? null}
          trendText={trend?.text || '→'}
          iob={iob}
          cob={cob}
          sensorRemainingMs={sensorRemainingMs}
          infusionRemainingMs={siteRemainingMs}
          onAction={(actionTab) => {
            if (actionTab === 'bedside-clock') {
              useAppStore.getState().setShowBedsideClock(true);
              return;
            }
            if (actionTab === 'training') {
              useAppStore.getState().setInitialAction('training');
              setTab('profile');
              return;
            }
            if (actionTab === 'statistics') {
              useAppStore.getState().setInitialAction('stats');
              setTab('profile');
              return;
            }
            if (actionTab === 'meal-plate') {
              setTab('meal');
              return;
            }
            if (actionTab === 'detective') {
              setTab('insulin_detective');
              return;
            }
            if (actionTab === 'profile:devices') {
              try {
                sessionStorage.setItem('gliko_devices_subtab', 'changes');
                localStorage.setItem('gliko_profile_active_tab', 'devices');
              } catch {}
              useAppStore.getState().setInitialAction('devices');
              setTab('profile');
              return;
            }
            setTab(actionTab);
          }}
        />
      )}

      {/* 5. POZIOMA KARUZELA DODATKOWYCH WIDŻETÓW 2.0 */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.14 }}
        className="space-y-2"
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
            Podsumowanie i nawyki
          </span>
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                Haptics.tick();
                widgetsCarouselRef.current?.scrollBy({ left: -240, behavior: 'smooth' });
              }}
              aria-label="Przewiń karty w lewo"
              className="w-7 h-7 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer active:scale-90 transition-transform"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                Haptics.tick();
                widgetsCarouselRef.current?.scrollBy({ left: 240, behavior: 'smooth' });
              }}
              aria-label="Przewiń karty w prawo"
              className="w-7 h-7 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/70 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer active:scale-90 transition-transform"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div
          ref={widgetsCarouselRef}
          onWheel={(e) => {
            if (widgetsCarouselRef.current && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
              widgetsCarouselRef.current.scrollLeft += e.deltaY;
            }
          }}
          onMouseDown={(e) => {
            if (!widgetsCarouselRef.current) return;
            isDraggingWidgetsRef.current = true;
            hasDraggedWidgetsRef.current = false;
            widgetsDragStartXRef.current = e.pageX - widgetsCarouselRef.current.offsetLeft;
            widgetsDragScrollLeftRef.current = widgetsCarouselRef.current.scrollLeft;
          }}
          onMouseMove={(e) => {
            if (!isDraggingWidgetsRef.current || !widgetsCarouselRef.current) return;
            const x = e.pageX - widgetsCarouselRef.current.offsetLeft;
            const walk = (x - widgetsDragStartXRef.current) * 1.4;
            if (Math.abs(walk) > 5) hasDraggedWidgetsRef.current = true;
            widgetsCarouselRef.current.scrollLeft = widgetsDragScrollLeftRef.current - walk;
          }}
          onMouseUp={() => {
            isDraggingWidgetsRef.current = false;
            setTimeout(() => { hasDraggedWidgetsRef.current = false; }, 40);
          }}
          onMouseLeave={() => { isDraggingWidgetsRef.current = false; }}
          className="flex gap-2.5 overflow-x-auto scrollbar-none snap-x snap-mandatory pt-3 pb-6 px-3 -mt-2 -mb-5 -mx-3 cursor-grab active:cursor-grabbing select-none"
        >
          {/* Karta 1: Kroki */}
          <motion.div
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              if (hasDraggedWidgetsRef.current) return;
              Haptics.light();
              useAppStore.getState().setInitialAction('training');
              setTab('profile');
            }}
            className={cn(interactiveCardSurface, 'w-[215px] sm:w-[235px] shrink-0 snap-start !p-3.5 rounded-[1.75rem] flex flex-col justify-between gap-2.5 cursor-pointer')}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                <Footprints size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">
                  Kroki dzisiaj
                </span>
                <span className="text-sm font-black dark:text-white tabular-nums block truncate mt-0.5">
                  {stepsCount !== null ? stepsCount.toLocaleString() : '—'}
                  <span className="text-[10px] font-bold text-slate-400 ml-1">/ 8 000</span>
                </span>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.round(((stepsCount || 0) / 8000) * 100))}%` }}
              />
            </div>
          </motion.div>

          {/* Karta 2: Bilans Dnia */}
          <motion.div
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              if (hasDraggedWidgetsRef.current) return;
              Haptics.light();
              useAppStore.getState().setInitialAction('stats');
              setTab('profile');
            }}
            className={cn(interactiveCardSurface, 'w-[225px] sm:w-[245px] shrink-0 snap-start !p-3.5 rounded-[1.75rem] flex flex-col justify-between gap-2 cursor-pointer')}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                <BarChart2 size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">
                  Bilans dnia
                </span>
                <div className="flex items-center gap-2.5 mt-0.5">
                  <span className="text-xs font-black dark:text-white tabular-nums">
                    {todaySummary.carbs}g W
                  </span>
                  {isInsulinMode && (
                    <span className="text-xs font-black text-accent-600 dark:text-accent-400 tabular-nums">
                      • {todaySummary.insulin}j
                    </span>
                  )}
                </div>
              </div>
            </div>
            <span className="text-[10px] font-bold text-slate-400 truncate">
              Stuknij, aby otworzyć statystyki →
            </span>
          </motion.div>

          {/* Karta 3: Nawodnienie */}
          <div
            className={cn(cardSurface, 'w-[245px] sm:w-[260px] shrink-0 snap-start !p-3.5 rounded-[1.75rem] flex flex-col justify-between gap-2.5')}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                  <Droplet size={17} />
                </div>
                <div className="min-w-0">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">
                    Nawodnienie
                  </span>
                  <span className="text-sm font-black dark:text-white tabular-nums block truncate mt-0.5">
                    {waterMl} <span className="text-[10px] font-bold text-slate-400">/ 2000 ml</span>
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={waterGlasses <= 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleChangeWaterGlass(-1);
                  }}
                  aria-label="Odejmij szklankę wody"
                  className={cn(
                    'w-7 h-7 rounded-xl flex items-center justify-center transition-transform',
                    waterGlasses > 0
                      ? 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-300/80 dark:hover:bg-white/15 cursor-pointer active:scale-90'
                      : 'bg-slate-100/60 dark:bg-white/[0.04] text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  )}
                >
                  <Minus size={12} />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleChangeWaterGlass(1);
                  }}
                  aria-label="Dodaj szklankę wody (250 ml)"
                  className="px-2.5 h-7 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-[10px] font-black flex items-center gap-1 cursor-pointer active:scale-90 transition-transform"
                >
                  <Plus size={12} />
                  250
                </button>
              </div>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-500 transition-all duration-500"
                style={{ width: `${Math.min(100, Math.round((waterMl / 2000) * 100))}%` }}
              />
            </div>
          </div>

          {/* Karta 4: Rotacja miejsc wkłucia */}
          {isInsulinMode && (
            <motion.div
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                if (hasDraggedWidgetsRef.current) return;
                Haptics.light();
                try { sessionStorage.setItem('gliko_devices_subtab', 'changes'); } catch {}
                useAppStore.getState().setInitialAction('devices');
                setTab('profile');
              }}
              className={cn(interactiveCardSurface, 'w-[215px] sm:w-[235px] shrink-0 snap-start !p-3.5 rounded-[1.75rem] flex flex-col justify-between gap-2 cursor-pointer')}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-500 flex items-center justify-center shrink-0">
                  <MapPin size={17} />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">
                    Miejsce wkłucia
                  </span>
                  <span className="text-xs font-black dark:text-white block truncate mt-0.5">
                    {todaySummary.lastSiteName || 'Brak zapisu'}
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-bold text-slate-400 truncate">
                Zmień w Osprzęcie →
              </span>
            </motion.div>
          )}

          {/* Karta 5: Trening / Aktywność */}
          <motion.div
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              if (hasDraggedWidgetsRef.current) return;
              Haptics.light();
              useAppStore.getState().setInitialAction('training');
              setTab('profile');
            }}
            className={cn(interactiveCardSurface, 'w-[215px] sm:w-[235px] shrink-0 snap-start !p-3.5 rounded-[1.75rem] flex flex-col justify-between gap-2 cursor-pointer')}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                <Dumbbell size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 block truncate">
                  Aktywność dzisiaj
                </span>
                <span className="text-sm font-black dark:text-white tabular-nums block truncate mt-0.5">
                  {todaySummary.activityMins > 0 ? `${todaySummary.activityMins} min` : 'Brak wpisów'}
                </span>
              </div>
            </div>
            <span className="text-[10px] font-bold text-slate-400 truncate">
              Otwórz moduł treningu →
            </span>
          </motion.div>
        </div>
      </motion.div>

      {/* 6. WARUNKOWA KARTA LEKÓW (tylko gdy użytkownik ma dodane leki) */}
      {!settings.followerMode && Array.isArray(settings.medications) && settings.medications.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.14 }}
        >
          <MedicationsWidget
            medications={settings.medications}
            size="2x1"
            borderless
          />
        </motion.div>
      )}

      {/* 6. SZYBKIE SKRÓTY POSIŁKÓW JEDNYM KLIKNIĘCIEM */}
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
            borderless
          />
        </motion.div>
      )}

      {/* 7. ZWIERZAK (tylko w Trybie Dziecka) */}
      {settings.childMode && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.18 }}
        >
          <VirtualPet
            user={user}
            glucose={lastG ? Math.round(lastG.value) : null}
            setTab={setTab}
            embedded={true}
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

      <div className="pt-2 pb-2 text-center">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-200/75 dark:bg-slate-800/80 text-[11px] font-black uppercase tracking-[0.18em] text-slate-600 dark:text-slate-300">
          GlikoControl v{APP_VERSION}
          {IS_BETA_CHANNEL && (
            <span className="text-[9px] font-black text-amber-600 dark:text-amber-400">BETA</span>
          )}
        </span>
      </div>
    </div>
  );
}
