import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import { cureBentoEnter, cureStaggerDelay } from '../../lib/cureMotion';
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
  Camera,
  Database,
  ChevronDown,
  ChevronUp,
  Zap,
  Moon,
  StickyNote,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { LogEntry, UserSettings } from '../../types';
import { cn, getTs, extractInfusionSite, safeJsonParse, getCumulativeAbsorption, getLocalDateKey } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { healthService } from '../../services/healthService';
import AnimatedNumber from '../common/AnimatedNumber';
import BottomSheet from '../common/BottomSheet';
import SegmentedButton from '../common/SegmentedButton';
import GlucoseChart from '../GlucoseChart';
import GlikoSenseIcon from '../GlikoSenseIcon';
import PumpIcon from '../PumpIcon';
import { FloatingTrendArrow } from '../GlikoWidget';
import MedicationsWidget from '../MedicationsWidget';
import WeatherWidget from '../WeatherWidget';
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
  const totalH = Math.floor(remainingMs / 3600000);
  const days = Math.floor(totalH / 24);
  const hours = totalH % 24;
  return {
    label: days > 0 ? `za ${days}d ${hours}h` : `za ${hours}h`,
    expired: false,
  };
}

function StreamSparkline({
  points,
  tone = 'sky',
  highlightPeak = false,
}: {
  points: { ts: number; val: number }[];
  tone?: 'emerald' | 'sky';
  highlightPeak?: boolean;
}) {
  if (!points || points.length < 2) return null;
  const w = 136;
  const h = 26;
  const pad = 3;
  const vals = points.map((p) => p.val);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = Math.max(12, maxV - minV);

  const coords = points.map((p, idx) => {
    const x = pad + (idx / Math.max(1, points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p.val - minV) / span) * (h - pad * 2);
    return { x, y, val: p.val };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${h} L${coords[0].x.toFixed(1)},${h} Z`;

  let marker = coords[coords.length - 1];
  if (highlightPeak) {
    marker = coords.reduce((best, cur) => (cur.val > best.val ? cur : best), coords[0]);
  }

  const stroke = tone === 'emerald' ? '#10b981' : '#38bdf8';
  const fill = tone === 'emerald' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(56, 189, 248, 0.16)';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      <path d={areaPath} fill={fill} />
      <path d={linePath} fill="none" stroke={stroke} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={marker.x} cy={marker.y} r={2.6} fill={stroke} />
    </svg>
  );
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
  shortcuts: _shortcuts = [],
  user,
  setTab,
  onOpenGlucoseModal,
  onEditLog,
}: DashboardV2Props) {
  const { t } = useTranslation();
  const [rangeHours, setRangeHours] = useState<TimelineRangeHours>(() => {
    try {
      const saved = Number(localStorage.getItem('gliko_v2_chart_range_hours'));
      return saved === 3 || saved === 6 || saved === 12 || saved === 24 ? saved : 6;
    } catch {
      return 6;
    }
  });
  useEffect(() => {
    try { localStorage.setItem('gliko_v2_chart_range_hours', String(rangeHours)); } catch {}
  }, [rangeHours]);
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
  const lastScrubHapticRef = useRef<number>(100);
  const [selectedEvent, setSelectedEvent] = useState<LogEntry | null>(null);
  const [showTirSheet, setShowTirSheet] = useState<boolean>(false);
  const [showQuickStreamModal, setShowQuickStreamModal] = useState<boolean>(false);
  const [quickStreamMode, setQuickStreamMode] = useState<'note' | 'exercise'>('note');
  const [quickNoteText, setQuickNoteText] = useState<string>('');
  const [quickExerciseName, setQuickExerciseName] = useState<string>('Spacer');
  const [quickExerciseMin, setQuickExerciseMin] = useState<number>(30);
  const [isDrawerExpanded, setIsDrawerExpanded] = useState<boolean>(() => {
    try { return localStorage.getItem('gliko_v2_drawer_expanded') === 'true'; } catch { return false; }
  });
  const activeTab = useAppStore((s) => s.activeTab);
  const [bentoCycle, setBentoCycle] = useState<number>(0);
  const bentoEnabled = !settings.ecoMode;
  const didMountBentoRef = useRef(false);
  useLayoutEffect(() => {
    if (activeTab !== 'dashboard' || settings.ecoMode) return;
    if (!didMountBentoRef.current) {
      didMountBentoRef.current = true;
      return;
    }
    setBentoCycle((c) => c + 1);
  }, [activeTab, settings.ecoMode]);

  const [isStreamExpanded, setIsStreamExpanded] = useState<boolean>(() => {
    try { return localStorage.getItem('gliko_v2_stream_expanded') === 'true'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('gliko_v2_drawer_expanded', String(isDrawerExpanded)); } catch {}
  }, [isDrawerExpanded]);
  useEffect(() => {
    try { localStorage.setItem('gliko_v2_stream_expanded', String(isStreamExpanded)); } catch {}
  }, [isStreamExpanded]);
  const dataDrawerRef = useRef<HTMLDivElement>(null);

  const widgetsCarouselRef = useRef<HTMLDivElement>(null);
  const isDraggingWidgetsRef = useRef(false);
  const hasDraggedWidgetsRef = useRef(false);
  const widgetsDragStartXRef = useRef(0);
  const widgetsDragScrollLeftRef = useRef(0);

  const navigateToProfileSection = (category: string, devicesSubtab?: 'changes' | 'inventory') => {
    if (hasDraggedWidgetsRef.current) return;
    Haptics.light();
    if (devicesSubtab) {
      try { sessionStorage.setItem('gliko_devices_subtab', devicesSubtab); } catch {}
    }
    useAppStore.getState().setProfileCategory(category);
    useAppStore.getState().setInitialAction(category);
    window.dispatchEvent(new CustomEvent('openProfileCategory', { detail: category }));
    setTab('profile');
  };

  const todayKey = useMemo(() => getLocalDateKey(), []);
  const parseHydrationGlasses = (raw: string | null): number => {
    if (!raw) return 0;
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return parsed >= 50 ? Math.round(parsed / 250) : parsed;
  };
  const [waterGlasses, setWaterGlasses] = useState<number>(() => {
    try {
      return parseHydrationGlasses(
        localStorage.getItem(`glikosense_hydration_${getLocalDateKey()}`)
      );
    } catch {
      return 0;
    }
  });
  const waterMl = waterGlasses * 250;
  const [stepsCount, setStepsCount] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(`glikocontrol_steps_${getLocalDateKey()}`);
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
        ? 'bg-[color-mix(in_srgb,var(--app-accent-100)_42%,white)] dark:bg-slate-900 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.12),0_2px_6px_-2px_rgba(15,23,42,0.05)] dark:shadow-[0_10px_24px_-10px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.06)]'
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

  const activeAbsorptionEnd = useMemo(() => {
    const abs = getCumulativeAbsorption(logs || [], now);
    if (abs.isAbsorbing && abs.latestEndTime > now) {
      return new Date(abs.latestEndTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return null;
  }, [logs, now]);

  const glikoNextHour = useMemo(() => {
    try {
      const cached = safeJsonParse<any>(localStorage.getItem('glikosense_last_result_v5_lstm'), null);
      const val = Number(cached?.predictedNextHour || 0);
      return Number.isFinite(val) && val > 20 ? Math.round(val) : null;
    } catch {
      return null;
    }
  }, [logs?.length, now]);

  // Szacowanie aktywnych węglowodanów (COB) z posiłków z ostatnich 3.5h (z deduplikacją pary bolus+posiłek w tej samej minucie)
  const cob = useMemo(() => {
    const cobWindowMs = 3.5 * 60 * 60 * 1000;
    const seenMinutes = new Set<number>();
    let total = 0;
    const sorted = (logs || [])
      .filter((l) => {
        if ((l as any).mergedIntoBolusId) return false;
        if (l.type !== 'meal' && !(l.type === 'bolus' && l.linkedMeal?.carbs)) return false;
        const ts = getTs(l.timestamp);
        const age = now - ts;
        return age >= 0 && age < cobWindowMs;
      })
      .sort((a, b) => {
        // Preferujemy bolus z linkedMeal nad osobnym wpisem meal z tej samej minuty
        const aPri = a.type === 'bolus' ? 0 : 1;
        const bPri = b.type === 'bolus' ? 0 : 1;
        if (aPri !== bPri) return aPri - bPri;
        return getTs(b.timestamp) - getTs(a.timestamp);
      });

    for (const l of sorted) {
      const ts = getTs(l.timestamp);
      const minKey = Math.floor(ts / 60_000);
      if (seenMinutes.has(minKey)) continue;
      const grams = l.type === 'meal' ? Number(l.value || 0) : Number(l.linkedMeal?.carbs || 0);
      if (grams > 0) {
        seenMinutes.add(minKey);
        const age = now - ts;
        total += grams * (1 - age / cobWindowMs);
      }
    }
    return Math.round(total);
  }, [logs, now]);

  const getSiteChangeKind = (ev: LogEntry): 'site_and_reservoir' | 'reservoir' | 'battery' | 'site' => {
    if (ev?.type === 'insulin_change') return 'reservoir';
    const n = String(ev?.notes || '').toLowerCase();
    if (n.includes('wkłuci') && n.includes('zbiorniczk')) return 'site_and_reservoir';
    if (n.includes('zbiorniczk') || n.includes('cartridge') || n.includes('reservoir')) return 'reservoir';
    if (n.includes('bater') || n.includes('battery')) return 'battery';
    return 'site';
  };

  // Zdarzenia na osi czasu (posiłki, dawki, treningi, notatki, wymiany osprzętu) — zawsze cały dzień od 00:00 (lub szersze okno wykresu)
  const timelineEvents = useMemo(() => {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const streamStart = Math.min(windowStart, startOfToday.getTime());
    const raw = (logs || [])
      .filter((l) => {
        const ts = getTs(l.timestamp);
        if (ts < streamStart || ts > now) return false;
        return (
          l.type === 'meal' ||
          l.type === 'bolus' ||
          l.type === 'activity' ||
          l.type === 'note' ||
          l.type === 'site_change' ||
          l.type === 'insulin_change' ||
          l.type === 'sensor_change'
        );
      })
      .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp));

    const usedIds = new Set<string>();
    const seenDeviceKeys = new Set<string>();
    const grouped: Array<LogEntry & { pairedCarbs?: number; pairedBolus?: number; mealLabel?: string }> = [];

    for (let i = 0; i < raw.length; i++) {
      const ev = raw[i];
      if (usedIds.has(ev.id)) continue;
      const evMin = Math.floor(getTs(ev.timestamp) / 60_000);

      if (ev.type === 'site_change' || ev.type === 'insulin_change' || ev.type === 'sensor_change') {
        const devKey = `${ev.type === 'sensor_change' ? 'sensor' : getSiteChangeKind(ev)}_${evMin}`;
        if (seenDeviceKeys.has(devKey)) {
          usedIds.add(ev.id);
          continue;
        }
        seenDeviceKeys.add(devKey);
      }

      const normMealName = (entry: any): string =>
        String(entry?.linkedMeal?.name || entry?.name || entry?.description || entry?.notes || '')
          .trim()
          .toLowerCase();

      if (ev.type === 'bolus') {
        const linkedCarbs = Number(ev.linkedMeal?.carbs || 0);
        const bName = normMealName(ev);
        const matchMeal = raw.find((m, j) => {
          if (j === i || usedIds.has(m.id) || m.type !== 'meal') return false;
          if ((m as any).mergedIntoBolusId === ev.id) return true;
          const mMin = Math.floor(getTs(m.timestamp) / 60_000);
          if (linkedCarbs > 0) {
            const mCarbs = Number(m.value || 0);
            const mName = normMealName(m);
            const sameName = Boolean(bName && mName && bName === mName);
            return Math.abs(mMin - evMin) <= 1 && (sameName || Math.abs(mCarbs - linkedCarbs) <= Math.max(3, linkedCarbs * 0.15));
          }
          return mMin === evMin;
        });
        if (matchMeal) usedIds.add(matchMeal.id);
        const totalCarbs = linkedCarbs > 0 ? linkedCarbs : (matchMeal ? Number(matchMeal.value || 0) : 0);
        const mealLabel = ev.linkedMeal?.name || matchMeal?.notes || ev.notes;
        grouped.push(totalCarbs > 0 ? { ...ev, pairedCarbs: totalCarbs, pairedBolus: Number(ev.value || 0), mealLabel } : ev);
        usedIds.add(ev.id);
      } else if (ev.type === 'meal') {
        if ((ev as any).mergedIntoBolusId) {
          const parentExists = raw.some((b) => b.id === (ev as any).mergedIntoBolusId);
          if (parentExists) {
            usedIds.add(ev.id);
            continue;
          }
        }
        const evCarbs = Number(ev.value || 0);
        const mName = normMealName(ev);
        const matchBolus = raw.find((b, j) => {
          if (j === i || usedIds.has(b.id) || b.type !== 'bolus') return false;
          if ((ev as any).mergedIntoBolusId === b.id) return true;
          const bMin = Math.floor(getTs(b.timestamp) / 60_000);
          const bLinkedCarbs = Number(b.linkedMeal?.carbs || 0);
          if (bLinkedCarbs > 0) {
            const bName = normMealName(b);
            const sameName = Boolean(bName && mName && bName === mName);
            return Math.abs(bMin - evMin) <= 1 && (sameName || Math.abs(bLinkedCarbs - evCarbs) <= Math.max(3, bLinkedCarbs * 0.15));
          }
          return bMin === evMin;
        });
        if (matchBolus) {
          usedIds.add(matchBolus.id);
          const finalCarbs = Number(matchBolus.linkedMeal?.carbs || 0) > 0 ? Number(matchBolus.linkedMeal?.carbs) : evCarbs;
          grouped.push({
            ...matchBolus,
            pairedCarbs: finalCarbs,
            pairedBolus: Number(matchBolus.value || 0),
            mealLabel: matchBolus.linkedMeal?.name || ev.notes || matchBolus.notes,
          });
        } else {
          grouped.push({ ...ev, mealLabel: ev.notes });
        }
        usedIds.add(ev.id);
      } else {
        grouped.push(ev);
        usedIds.add(ev.id);
      }
    }

    return grouped.slice(0, 24);
  }, [logs, windowStart, now]);

  const nightSummary = useMemo(() => {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const nightStart = startOfDay.getTime();
    const nightEnd = nightStart + 7 * 3600_000;
    const nightVals = (logs || [])
      .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && getTs(l.timestamp) >= nightStart && getTs(l.timestamp) <= nightEnd)
      .map((l) => Number(l.value || 0))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (nightVals.length < 6) return null;
    const inRange = nightVals.filter((v) => v >= targetMin && v <= targetMax).length;
    return {
      tirPct: Math.round((inRange / nightVals.length) * 100),
      count: nightVals.length,
    };
  }, [logs, targetMin, targetMax]);

  const handleSaveQuickStreamEntry = () => {
    const ts = Date.now();
    const id = `stream_${quickStreamMode}_${ts}`;
    if (quickStreamMode === 'note') {
      const trimmed = quickNoteText.trim();
      if (!trimmed) return;
      window.dispatchEvent(new CustomEvent('localLogAdd', {
        detail: {
          id,
          type: 'note',
          value: 0,
          notes: trimmed,
          timestamp: ts,
          createdAt: new Date(ts).toISOString(),
        },
      }));
      setQuickNoteText('');
    } else {
      const dur = Math.max(5, Math.min(300, Number(quickExerciseMin) || 30));
      const label = (quickExerciseName || 'Trening').trim();
      window.dispatchEvent(new CustomEvent('localLogAdd', {
        detail: {
          id,
          type: 'activity',
          value: dur,
          notes: `${label} (${dur} min)`,
          timestamp: ts,
          createdAt: new Date(ts).toISOString(),
        },
      }));
    }
    Haptics.success();
    setShowQuickStreamModal(false);
  };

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

  const tirDayKey = getLocalDateKey(new Date(now));
  const { todayAvgGlucose, todayTir } = useMemo(() => {
    const startOfDay = new Date(now);
    startOfDay.setHours(0, 0, 0, 0);
    const todayStart = startOfDay.getTime();
    const seenMin = new Set<number>();
    const todayVals: number[] = [];
    for (const l of logs || []) {
      if (l.type !== 'glucose' && (l.type as any) !== 'sgv') continue;
      const ts = getTs(l.timestamp);
      if (ts < todayStart) continue;
      const v = Number((l as any).value ?? (l as any).bg ?? (l as any).sgv ?? 0);
      if (!Number.isFinite(v) || v <= 0) continue;
      const minBucket = Math.floor(ts / 60_000);
      if (seenMin.has(minBucket)) continue;
      seenMin.add(minBucket);
      todayVals.push(v);
    }
    if (todayVals.length === 0) {
      return {
        todayAvgGlucose: 0,
        todayTir: { hasData: false, low: 0, inRange: 0, high: 0, count: 0 },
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
        count: total,
      },
    };
  }, [logs, targetMin, targetMax, tirDayKey]);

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

  const formatEventLabel = (ev: LogEntry & { pairedCarbs?: number; pairedBolus?: number }) => {
    if (ev.pairedCarbs && ev.pairedBolus) {
      return `🍽️ ${Math.round(ev.pairedCarbs)}g + 💉 ${ev.pairedBolus.toFixed(1)}j`;
    }
    if (ev.type === 'meal') return `🍽️ ${Math.round(Number(ev.value || 0))}g`;
    if (ev.type === 'bolus') return `💉 ${Number(ev.value || 0).toFixed(1)}j`;
    if (ev.type === 'activity') return `🏃 ${ev.notes || 'Trening'}`;
    if (ev.type === 'note') return `📝 ${ev.notes || 'Notatka'}`;
    if (ev.type === 'sensor_change') return '📡 Sensor';
    const siteKind = getSiteChangeKind(ev);
    if (siteKind === 'site_and_reservoir') return t('auto.v2_site_and_res_chip', { defaultValue: '💧 Wkłucie + Zbiorniczek' });
    if (siteKind === 'reservoir') return t('auto.v2_reservoir_chip', { defaultValue: '💧 Zbiorniczek' });
    if (siteKind === 'battery') return t('auto.v2_battery_chip', { defaultValue: '🔋 Bateria pompy' });
    return t('auto.v2_site_chip', { defaultValue: '💧 Wkłucie' });
  };

  const inventoryList = Array.isArray(settings?.inventory) ? settings.inventory : [];
  const sensorStockItem = inventoryList.find((i: any) => i.category === 'sensors');
  const siteStockItem = inventoryList.find((i: any) => i.category === 'cannulas' || i.category === 'infusion_sets');
  const reservoirStockItem = inventoryList.find((i: any) => i.category === 'reservoirs');
  const insulinStockItem = inventoryList.find((i: any) => i.category === 'insulin' || i.category === 'pens');

  const isItemLowStock = (item: any) => {
    if (!item || typeof item.quantity !== 'number') return false;
    const threshold = typeof item.lowStockThreshold === 'number' ? item.lowStockThreshold : 1;
    return item.quantity <= threshold;
  };

  const hasEquipmentAlert = Boolean(
    sensorInfo?.expired ||
      siteInfo?.expired ||
      isItemLowStock(sensorStockItem) ||
      isItemLowStock(siteStockItem) ||
      isItemLowStock(reservoirStockItem) ||
      isItemLowStock(insulinStockItem) ||
      (pumpStatus?.battery !== undefined && pumpStatus.battery < 25) ||
      (pumpStatus?.reservoir !== undefined && pumpStatus.reservoir <= 20)
  );

  const quickActions = [
    {
      id: 'glucose',
      label: 'Cukier',
      icon: <Activity size={18} />,
      tone: 'bg-sky-500/12 text-sky-600 dark:text-sky-400',
      onClick: () => {
        Haptics.light();
        onOpenGlucoseModal();
      },
    },
    isInsulinMode
      ? {
          id: 'bolus',
          label: 'Bolus',
          icon: <Syringe size={18} />,
          tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
          onClick: () => {
            Haptics.light();
            setTab('bolus');
          },
        }
      : {
          id: 'database',
          label: 'Baza',
          icon: <Database size={18} />,
          tone: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
          onClick: () => {
            Haptics.light();
            setTab('database');
          },
        },
    {
      id: 'ai',
      label: 'GlikoSense',
      icon: <GlikoSenseIcon size={18} isAnalyzing={false} />,
      tone: 'bg-accent-500/12 text-accent-600 dark:text-accent-400',
      onClick: () => {
        Haptics.light();
        setTab('ai');
      },
    },
    {
      id: 'camera',
      label: 'Aparat',
      icon: <Camera size={18} />,
      tone: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400',
      onClick: () => {
        Haptics.light();
        try { sessionStorage.setItem('gliko_nutrition_subtab', 'creator'); } catch {}
        useAppStore.getState().setInitialAction('open_camera_vision');
        setTab('meal');
        window.dispatchEvent(new CustomEvent('open_meal_camera'));
      },
    },
  ];

  return (
    <div className="space-y-3">
      {/* PIERWSZY EKRAN 2.1: KOKPIT HORIZON (telefon: 1 kolumna, tablet: 2 kolumny, desktop: Bento 8/4) */}
      <div className="min-h-[calc(100dvh-145px)] flex flex-col justify-between gap-2.5 md:min-h-0 md:grid md:grid-cols-12 md:gap-x-4 md:gap-y-3 md:items-start">
        {/* Lewa kolumna na desktopie (8/12): Ambient Hero + Wykres + Strumień dnia */}
        <div className="space-y-2.5 md:col-span-12 lg:col-span-8 lg:row-span-2 min-w-0">
        {/* 1. KOMPAKTOWY AMBIENT HERO (POZIOMY) */}
        <motion.div
          style={cureBentoEnter(0, bentoEnabled, bentoCycle).style}
          className={cn("px-1 pt-0.5 relative overflow-visible", cureBentoEnter(0, bentoEnabled, bentoCycle).className)}
        >
          {!settings.ecoMode && (
            <div
              aria-hidden="true"
              className={cn(
                'cure-halo-drift pointer-events-none absolute -top-8 left-2 w-52 h-28 rounded-full blur-3xl',
                currentGlucose !== null && currentGlucose > targetMax
                  ? 'bg-amber-400/25 dark:bg-amber-500/20'
                  : currentGlucose !== null && currentGlucose < targetMin
                    ? 'bg-rose-400/25 dark:bg-rose-500/20'
                    : 'bg-emerald-400/25 dark:bg-emerald-500/20'
              )}
            />
          )}

          <div className="flex items-center justify-between md:justify-start md:gap-8 gap-3 relative z-10">
            {/* Lewa strona: Duża glikemia + nasza Smart Strzałka (klik -> wpis cukru) */}
            <button
              type="button"
              onClick={() => {
                Haptics.light();
                onOpenGlucoseModal();
              }}
              className="text-left group cursor-pointer active:scale-[0.98] transition-transform"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-5xl sm:text-6xl font-black tracking-tighter dark:text-white tabular-nums font-display leading-none">
                  {currentGlucose !== null ? <AnimatedNumber value={currentGlucose} /> : '--'}
                </span>

                {trend?.icon && (
                  <div className="flex items-center justify-center p-2 rounded-2xl bg-slate-200/60 dark:bg-white/10">
                    <FloatingTrendArrow trend={trend} />
                  </div>
                )}

                <div className="flex flex-col">
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    mg/dL
                  </span>
                  <span className={cn('text-xs font-bold leading-tight', statusTone)}>
                    {trend?.deltaText ? `${trend.deltaText} • ` : ''}
                    {trend?.text || trend?.label || 'stabilnie'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 mt-1.5 text-[10px] font-bold text-slate-400 flex-wrap">
                <span className={cn('w-1.5 h-1.5 rounded-full', statusDot)} />
                <Clock size={10} />
                <span>
                  {lastAgeMin !== null
                    ? lastAgeMin === 0
                      ? t('auto.v2_just_now', { defaultValue: 'Przed chwilą' })
                      : `${lastAgeMin} min temu`
                    : 'Brak odczytu'}{' '}
                  • {targetMin}–{targetMax}
                </span>
                <div onClick={(e) => e.stopPropagation()} className="scale-90 origin-left">
                  <WeatherWidget pill={true} />
                </div>
              </div>
            </button>

            {/* Prawa strona: 3 zwarte metryki (IOB / COB / TIR) */}
            <div className="flex flex-col items-end gap-1 md:flex-row md:items-center md:gap-2 shrink-0">
              {isInsulinMode && (
                <button
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    setTab('bolus');
                  }}
                  className="px-2.5 py-1 rounded-full text-[11px] font-black bg-accent-500/15 text-accent-600 dark:text-accent-400 tabular-nums cursor-pointer active:scale-95 transition-transform"
                >
                  IOB <AnimatedNumber value={iob} decimals={1} suffix="j" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setTab('meal');
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-600 dark:text-amber-400 tabular-nums cursor-pointer active:scale-95 transition-transform"
              >
                COB <AnimatedNumber value={cob} suffix="g" />
              </button>
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setShowTirSheet(true);
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 tabular-nums cursor-pointer active:scale-95 transition-transform"
              >
                TIR {todayTir.hasData ? <AnimatedNumber value={todayTir.inRange} suffix="%" /> : '—'}
              </button>
            </div>
          </div>
        </motion.div>

        {/* 2. WYKRES EDGE-TO-EDGE (MAKSYMALNA CZYTELNOŚĆ BEZ RAMKI) */}
        <motion.div
          style={cureBentoEnter(2, bentoEnabled, bentoCycle).style}
          className={cn("space-y-1.5 min-w-0", cureBentoEnter(2, bentoEnabled, bentoCycle).className)}
        >
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate">
                {scrubPct < 98 && scrubPoint
                  ? `${new Date(scrubPoint.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • ${Math.round(scrubPoint.val)} mg/dL${nearestScrubEvent ? ` • ${formatEventLabel(nearestScrubEvent)}` : ''}`
                  : t(showMLPrediction ? 'auto.v2_chart_range_forecast' : 'auto.v2_chart_range', {
                      hours: rangeHours,
                      defaultValue: showMLPrediction ? `${rangeHours}h + prog.` : `${rangeHours}h`,
                    })}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 max-w-full">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  Haptics.selection();
                  setShowMLPrediction((prev) => !prev);
                }}
                aria-pressed={showMLPrediction}
                className={cn(
                  'flex items-center gap-1 px-2 py-1 rounded-xl text-[10px] font-black uppercase tracking-tight transition-all cursor-pointer',
                  showMLPrediction
                    ? 'bg-accent-500/15 text-accent-600 dark:text-accent-400'
                    : 'bg-slate-200/60 dark:bg-white/[0.06] text-slate-400 dark:text-slate-500'
                )}
                title={showMLPrediction ? t('auto.v2_hide_ml', { defaultValue: 'Wyłącz prognozę GlikoSense na wykresie' }) : t('auto.v2_show_ml', { defaultValue: 'Włącz prognozę GlikoSense na wykresie' })}
              >
                <GlikoSenseIcon size={12} isAnalyzing={showMLPrediction} />
                <span>{showMLPrediction ? 'ON' : 'OFF'}</span>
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
                className="w-[188px] sm:w-[208px] shrink-0 p-1 rounded-xl"
              />

              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                onClick={() => {
                  Haptics.light();
                  setTab('chart');
                }}
                aria-label={t('auto.v2_open_full_chart', { defaultValue: 'Otwórz pełny wykres' })}
                className="w-7 h-7 rounded-xl bg-slate-200/60 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Maximize2 size={13} />
              </motion.button>
            </div>
          </div>

          <div className="w-full px-2 sm:px-3">
            {glucosePoints.length > 0 ? (
              <GlucoseChart
                hours={rangeHours}
                targetMin={targetMin}
                targetMax={targetMax}
                theme={settings.theme || 'system'}
                settings={settings}
                showMLPrediction={showMLPrediction}
                pumpStatus={pumpStatus}
                compact={true}
              />
            ) : (
              <div className="py-10 px-4 rounded-2xl bg-slate-100/70 dark:bg-white/[0.03] flex flex-col items-center justify-center text-center gap-3">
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
                  className="px-4 py-2 rounded-full bg-accent-500 hover:bg-accent-600 text-white text-[11px] font-bold active:scale-95 transition-all cursor-pointer"
                >
                  {i18n.t('dashboard_v2.connect_btn', { defaultValue: 'Połącz Nightscout / xDrip+' })}
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 px-1">
            <input
              type="range"
              min={0}
              max={100}
              value={scrubPct}
              onChange={(e) => {
                const nextVal = Number(e.target.value);
                if (Math.abs(nextVal - lastScrubHapticRef.current) >= 6) {
                  Haptics.tick();
                  lastScrubHapticRef.current = nextVal;
                }
                setScrubPct(nextVal);
              }}
              aria-label={t('auto.v2_timeline_scrub', { defaultValue: 'Przesuń po osi czasu' })}
              className="flex-1 accent-accent-500 cursor-pointer h-1.5"
            />
            {scrubPct < 98 && (
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setScrubPct(100);
                }}
                className="px-2 py-0.5 rounded-full text-[10px] font-black bg-accent-500 text-white flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RotateCcw size={10} />
                Teraz
              </button>
            )}
          </div>

          {/* ROZWIJANY STRUMIEŃ DNIA POD WYKRESEM */}
          <motion.div
            style={cureBentoEnter(3, bentoEnabled, bentoCycle).style}
            className={cn("px-1 pt-0.5 space-y-2", cureBentoEnter(3, bentoEnabled, bentoCycle).className)}
          >
            <div className="flex items-center gap-1.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={() => {
                  Haptics.light();
                  setIsStreamExpanded((prev) => !prev);
                }}
                className="flex-1 px-3 py-2 rounded-2xl bg-slate-100/85 dark:bg-white/[0.05] hover:bg-slate-200/75 dark:hover:bg-white/[0.08] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-accent-500 shrink-0" />
                  <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-600 dark:text-slate-300 shrink-0">
                    {t('auto.v2_day_stream', { defaultValue: 'Strumień dnia' })}
                  </span>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                    {timelineEvents[0]
                      ? `• ${new Date(getTs(timelineEvents[0].timestamp)).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${formatEventLabel(timelineEvents[0])} (${timelineEvents.length} w ${rangeHours}h)`
                      : `• ${currentGlucose !== null ? `${currentGlucose} mg/dL` : t('auto.v2_no_entries', { defaultValue: 'Brak wpisów' })} (${rangeHours}h)`}
                  </span>
                </div>
                <span className="text-slate-400 shrink-0">
                  {isStreamExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </span>
              </motion.button>

              {!settings.followerMode && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => {
                    Haptics.light();
                    setShowQuickStreamModal(true);
                  }}
                  aria-label="Dodaj szybki wpis do strumienia"
                  className="px-3 py-1.5 rounded-full bg-accent-500/12 hover:bg-accent-500/20 text-accent-700 dark:text-accent-300 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus size={13} />
                  <span>Wpis</span>
                </motion.button>
              )}
            </div>

            <AnimatePresence>
              {isStreamExpanded && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={settings.ecoMode ? { duration: 0.12 } : { type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                  className="overflow-hidden"
                >
                  <div className="relative pl-7 space-y-2.5 py-1.5 max-h-[380px] overflow-y-auto custom-scrollbar pr-1.5">
                    {/* Przerywana linia strefy przyszłości (Za chwilę) */}
                    <div className="pointer-events-none absolute left-[11px] top-3 h-14 w-[2px] border-l-2 border-dashed border-sky-400/60" />
                    {/* Świecąca oś pionowa od TERAZ w dół */}
                    <div className="pointer-events-none absolute left-[11px] top-16 bottom-3 w-[2px] rounded-full bg-gradient-to-b from-emerald-400/80 via-sky-500/45 to-slate-400/15" />

                    {/* Strefa: Za chwilę */}
                    {(() => {
                      const trendWord =
                        glikoNextHour && currentGlucose
                          ? glikoNextHour - currentGlucose > 15
                            ? 'wzrost'
                            : glikoNextHour - currentGlucose < -15
                              ? 'spadek'
                              : 'stabilnie'
                          : '';
                      const nextLines = [
                        glikoNextHour ? `GlikoSense: ${trendWord} ~${glikoNextHour} mg/dL (+1h)` : null,
                        activeAbsorptionEnd ? t('auto.v2_absorption_end', { time: activeAbsorptionEnd, defaultValue: `Koniec wchłaniania: ${activeAbsorptionEnd}` }) : null,
                      ].filter(Boolean) as string[];
                      if (nextLines.length === 0) return null;
                      return (
                        <div className="relative rounded-2xl bg-sky-500/10 px-3 py-2.5 space-y-0.5">
                          <span className="absolute -left-[22px] top-3 w-3 h-3 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.75)] ring-4 ring-white dark:ring-[#020617]" />
                          <div className="flex items-center gap-1.5">
                            <GlikoSenseIcon size={12} isAnalyzing={false} />
                            <span className="text-[9px] font-black uppercase tracking-[0.16em] text-sky-500">
                              {t('auto.v2_up_next', { defaultValue: 'Za chwilę' })}
                            </span>
                          </div>
                          {nextLines.map((line, idx) => (
                            <p
                              key={idx}
                              className={cn(
                                'leading-snug',
                                idx === 0
                                  ? 'text-xs font-extrabold text-slate-800 dark:text-slate-100'
                                  : 'text-[11px] font-semibold text-slate-500 dark:text-slate-400'
                              )}
                            >
                              {line}
                            </p>
                          ))}
                        </div>
                      );
                    })()}

                    {/* Węzeł: TERAZ */}
                    <div className="relative rounded-2xl bg-emerald-500/12 px-3 py-2 flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          'absolute -left-[22px] top-3 w-3 h-3 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)] ring-4 ring-white dark:ring-[#020617]',
                          !settings.ecoMode && 'animate-pulse'
                        )}
                      />
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center shrink-0">
                          <Activity size={13} />
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-[0.16em] text-emerald-600 dark:text-emerald-400">
                          Teraz
                        </span>
                      </div>
                      <span className="text-xs font-black dark:text-white tabular-nums">
                        {currentGlucose !== null ? `${currentGlucose} mg/dL` : '--'} {trend?.text || ''}
                      </span>
                    </div>

                    {/* Chronologiczne zdarzenia z mini-wykresami */}
                    {timelineEvents.length > 0 ? (
                      timelineEvents.map((ev: any, idx: number) => {
                        const evTs = getTs(ev.timestamp);
                        const evTime = new Date(evTs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        const isCombo = Boolean(ev.pairedCarbs && ev.pairedBolus);
                        const isMeal = ev.type === 'meal';
                        const isBolus = ev.type === 'bolus';
                        const isExercise = ev.type === 'activity';
                        const isNote = ev.type === 'note';
                        const isSensor = ev.type === 'sensor_change';
                        const siteKind = (ev.type === 'site_change' || ev.type === 'insulin_change') ? getSiteChangeKind(ev) : null;

                        const dotClass = isExercise
                          ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                          : isCombo
                            ? 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.7)]'
                            : isMeal
                              ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                              : isBolus
                                ? 'bg-accent-400 shadow-[0_0_8px_rgba(99,102,241,0.7)]'
                                : isNote
                                  ? 'bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.7)]'
                                  : siteKind === 'reservoir'
                                    ? 'bg-purple-400 shadow-[0_0_8px_rgba(192,132,252,0.7)]'
                                    : siteKind === 'battery'
                                      ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                                      : 'bg-teal-400 shadow-[0_0_8px_rgba(45,212,191,0.7)]';
                        const iconClass = isExercise
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : isCombo
                            ? 'bg-sky-500/15 text-sky-500'
                            : isMeal
                              ? 'bg-amber-500/15 text-amber-500'
                              : isBolus
                                ? 'bg-accent-500/15 text-accent-500'
                                : isNote
                                  ? 'bg-violet-500/15 text-violet-500'
                                  : siteKind === 'reservoir'
                                    ? 'bg-purple-500/15 text-purple-500'
                                    : siteKind === 'battery'
                                      ? 'bg-amber-500/15 text-amber-500'
                                      : 'bg-teal-500/15 text-teal-500';
                        const evIcon = isExercise ? (
                          <Dumbbell size={12} />
                        ) : isCombo || isMeal ? (
                          <Utensils size={12} />
                        ) : isBolus ? (
                          <Syringe size={12} />
                        ) : isNote ? (
                          <StickyNote size={12} />
                        ) : isSensor ? (
                          <Radio size={12} />
                        ) : siteKind === 'battery' ? (
                          <Zap size={12} />
                        ) : (
                          <Droplet size={12} />
                        );
                        const mealNamePrefix = ev.mealLabel && !String(ev.mealLabel).toLowerCase().includes('posiłek')
                          ? `${String(ev.mealLabel).slice(0, 22)} • `
                          : '';
                        const evTitle = isExercise
                          ? `${ev.notes || `Trening ${Math.round(Number(ev.value || 0))} min`}`
                          : isNote
                            ? `${ev.notes || 'Notatka'}`
                            : isCombo
                              ? `${mealNamePrefix}${Math.round(ev.pairedCarbs!)}g W • ${ev.pairedBolus!.toFixed(1)}j`
                              : isMeal
                                ? `${mealNamePrefix}${Math.round(Number(ev.value || 0))}g W`
                                : isBolus
                                  ? `Bolus • ${Number(ev.value || 0).toFixed(1)}j`
                                  : isSensor
                                    ? t('auto.v2_sensor_change', { defaultValue: 'Wymiana sensora' })
                                    : siteKind === 'site_and_reservoir'
                                      ? t('auto.v2_site_and_res_change', { defaultValue: 'Wymiana wkłucia i zbiorniczka' })
                                      : siteKind === 'reservoir'
                                        ? t('auto.v2_reservoir_change', { defaultValue: 'Wymiana zbiorniczka' })
                                        : siteKind === 'battery'
                                          ? t('auto.v2_battery_change', { defaultValue: 'Wymiana baterii pompy' })
                                          : t('auto.v2_site_change', { defaultValue: 'Wymiana wkłucia' });

                        const nearBg = glucosePoints.find((p) => Math.abs(p.ts - evTs) <= 10 * 60_000);
                        const sparkPoints = isExercise
                          ? glucosePoints.filter((p) => p.ts >= evTs - 10 * 60_000 && p.ts <= evTs + 50 * 60_000)
                          : (isMeal || isCombo)
                            ? glucosePoints.filter((p) => p.ts >= evTs && p.ts <= evTs + 120 * 60_000)
                            : [];
                        const peakPoint =
                          (isMeal || isCombo) && sparkPoints.length >= 2
                            ? sparkPoints.reduce((best, cur) => (cur.val > best.val ? cur : best), sparkPoints[0])
                            : null;
                        const exStartVal = isExercise && sparkPoints.length >= 2 ? Math.round(sparkPoints[0].val) : null;
                        const exEndVal = isExercise && sparkPoints.length >= 2 ? Math.round(sparkPoints[sparkPoints.length - 1].val) : null;

                        return (
                          <motion.div
                            key={ev.id}
                            initial={settings.ecoMode ? false : { opacity: 0, x: -6 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: Math.min(idx * 0.025, 0.18), duration: 0.18 }}
                            onClick={() => {
                              Haptics.light();
                              setSelectedEvent(ev);
                            }}
                            className="relative rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] hover:bg-slate-200/70 dark:hover:bg-white/[0.07] px-3 py-2 space-y-1.5 cursor-pointer transition-colors"
                          >
                            <span className={cn('absolute -left-[21px] top-3 w-2.5 h-2.5 rounded-full ring-4 ring-white dark:ring-[#020617]', dotClass)} />
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0', iconClass)}>
                                  {evIcon}
                                </span>
                                <div className="min-w-0">
                                  <span className="text-xs font-bold dark:text-slate-100 block truncate leading-tight">
                                    {evTitle}
                                  </span>
                                  {exStartVal !== null && exEndVal !== null ? (
                                    <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                      {exStartVal} → {exEndVal} mg/dL
                                    </span>
                                  ) : peakPoint ? (
                                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                      szczyt {Math.round(peakPoint.val)} mg/dL ({new Date(peakPoint.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                                    </span>
                                  ) : nearBg ? (
                                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                      glikemia ~{Math.round(nearBg.val)} mg/dL
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                              <span className="text-[10px] font-black text-slate-400 tabular-nums shrink-0">
                                {evTime}
                              </span>
                            </div>

                            {sparkPoints.length >= 3 && (
                              <div className="pl-8">
                                <StreamSparkline
                                  points={sparkPoints}
                                  tone={isExercise ? 'emerald' : 'sky'}
                                  highlightPeak={isMeal || isCombo}
                                />
                              </div>
                            )}
                          </motion.div>
                        );
                      })
                    ) : (
                      <div className="rounded-2xl bg-slate-100/60 dark:bg-white/[0.03] px-3 py-2 text-[11px] text-slate-400 font-medium">
                        {t('auto.v2_no_entries_window', { hours: rangeHours, defaultValue: `Brak wpisów w oknie ${rangeHours}h.` })}
                      </div>
                    )}

                    {/* Podsumowanie nocy (00:00-07:00) */}
                    {nightSummary && (
                      <div className="relative rounded-2xl bg-emerald-500/8 px-3 py-2 flex items-center justify-between gap-2">
                        <span className="absolute -left-[21px] top-3 w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)] ring-4 ring-white dark:ring-[#020617]" />
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                            <Moon size={12} />
                          </span>
                          <span className="text-xs font-bold dark:text-slate-100 truncate">
                            Noc w zakresie {nightSummary.tirPct}%
                          </span>
                        </div>
                        <span className="text-[10px] font-black text-slate-400 tabular-nums shrink-0">
                          07:00
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>

        {/* Leki i Zwierzak na PC: wewnątrz lewej kolumny, więc rozwijanie Cure nie przesuwa ich w dół */}
        {isDrawerExpanded && ((!settings.followerMode && Array.isArray(settings.medications) && settings.medications.length > 0) || settings.childMode) && (
          <div
            style={cureBentoEnter(5, bentoEnabled, bentoCycle).style}
            className={cn("hidden lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start pt-1", cureBentoEnter(5, bentoEnabled, bentoCycle).className)}
          >
            {!settings.followerMode && Array.isArray(settings.medications) && settings.medications.length > 0 && (
              <div onClick={() => navigateToProfileSection('meds')} className="cursor-pointer min-w-0">
                <MedicationsWidget
                  medications={settings.medications}
                  size="2x1"
                  borderless
                />
              </div>
            )}
            {settings.childMode && (
              <div className="min-w-0">
                <VirtualPet
                  user={user}
                  glucose={lastG ? Math.round(lastG.value) : null}
                  setTab={setTab}
                  embedded={true}
                />
              </div>
            )}
          </div>
        )}
        </div>

        {/* Prawa kolumna na desktopie (4/12) / dwa kafle obok siebie na tablecie */}
        <div className="flex flex-col gap-2.5 md:col-span-12 md:grid md:grid-cols-2 md:gap-3 lg:col-span-4 lg:flex lg:flex-col lg:gap-3 min-w-0">
        {/* 3. KONTEKSTOWA KARTA CURE */}
        {(settings.cureEnabled ?? (localStorage.getItem('cureEnabled') !== 'false')) && (
          <motion.div
            style={cureBentoEnter(1, bentoEnabled, bentoCycle).style}
            className={cn("min-w-0", cureBentoEnter(1, bentoEnabled, bentoCycle).className)}
          >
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
              if (actionTab === 'agp') {
                setTab('ai');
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
          </motion.div>
        )}

        {/* 4. STREFA KCIUKA: 4 SZYBKIE AKCJE (CUKIER, BOLUS, TALERZ, APARAT) + UCHWYT DANYCH */}
        <div className="space-y-2.5 pt-0.5">
          {!settings.followerMode && (
            <div className="grid grid-cols-4 gap-2">
              {quickActions.map((act, idx) => (
                <motion.button
                  key={act.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={act.onClick}
                  style={cureStaggerDelay(180 + idx * 90, bentoEnabled, bentoCycle).style}
                  className={cn(
                    interactiveCardSurface,
                    'py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1.5 cursor-pointer',
                    cureStaggerDelay(180 + idx * 90, bentoEnabled, bentoCycle).className
                  )}
                >
                  <span className={cn('w-8 h-8 rounded-xl flex items-center justify-center', act.tone)}>
                    {act.icon}
                  </span>
                  <span className="text-[10px] font-bold dark:text-white leading-none">
                    {act.label}
                  </span>
                </motion.button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              Haptics.light();
              const next = !isDrawerExpanded;
              setIsDrawerExpanded(next);
              if (next) {
                setTimeout(() => {
                  dataDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 120);
              }
            }}
            className="w-full py-2.5 px-4 rounded-full bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-[0.16em] cursor-pointer active:scale-[0.99] transition-all"
          >
            {hasEquipmentAlert && <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />}
            <span>{isDrawerExpanded ? t('auto.v2_hide_drawer', { defaultValue: 'Ukryj karuzelę i dane' }) : t('auto.v2_show_drawer', { defaultValue: 'Pompa · Osprzęt · Dane dnia' })}</span>
            {isDrawerExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
        </div>

      {/* ZWIJANA SZUFLADA DANYCH I KARUZELA: na PC lg:contents wpina Karuzelę prosto pod przycisk „Ukryj karuzelę” */}
      <AnimatePresence>
        {isDrawerExpanded && (
          <motion.div
            ref={dataDrawerRef}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="flex flex-col gap-2.5 pt-1 md:col-span-12 lg:contents"
          >
            {/* 1. POZIOMA KARUZELA: na telefonie pierwsza, na PC prawa kolumna (4/12) bezpośrednio pod przyciskiem */}
            <div className="space-y-1.5 order-1 lg:order-none lg:col-span-4 lg:col-start-9 min-w-0">
              <div className="hidden sm:flex lg:hidden items-center justify-end gap-1 px-1">
                <button
                  type="button"
                  onClick={() => {
                    Haptics.tick();
                    widgetsCarouselRef.current?.scrollBy({ left: -240, behavior: 'smooth' });
                  }}
                  aria-label={t('auto.v2_scroll_left', { defaultValue: 'Przewiń karty w lewo' })}
                  className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-900/80 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer active:scale-90 transition-transform"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.tick();
                    widgetsCarouselRef.current?.scrollBy({ left: 240, behavior: 'smooth' });
                  }}
                  aria-label={t('auto.v2_scroll_right', { defaultValue: 'Przewiń karty w prawo' })}
                  className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-900/80 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer active:scale-90 transition-transform"
                >
                  <ChevronRight size={14} />
                </button>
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
                className="flex items-start gap-2 overflow-x-auto scrollbar-none snap-x snap-mandatory pt-1 pb-1 px-3 -mx-3 cursor-grab active:cursor-grabbing select-none lg:flex-wrap lg:overflow-visible lg:cursor-default lg:mx-0 lg:px-0"
              >
                {/* KARTA POMPY */}
                {(pumpStatus || isInsulinMode) && (
                  <motion.div
                    whileTap={{ scale: 0.97 }}
                    onClick={() => navigateToProfileSection('devices', 'changes')}
                    style={cureStaggerDelay(300, bentoEnabled, bentoCycle).style}
                    className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(300, bentoEnabled, bentoCycle).className)}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="w-6 h-6 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                          <PumpIcon size={14} />
                        </div>
                        <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          Pompa
                        </span>
                      </div>
                      {pumpStatus?.battery !== undefined && (
                        <span
                          className={cn(
                            'text-[9px] font-black px-1.5 py-0.5 rounded-full flex items-center gap-0.5 tabular-nums',
                            pumpStatus.battery < 25
                              ? 'bg-rose-500/15 text-rose-500'
                              : pumpStatus.battery <= 50
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-emerald-500/15 text-emerald-500'
                          )}
                        >
                          <Zap size={9} />
                          {pumpStatus.battery}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-xs font-black dark:text-white tabular-nums">
                        {pumpStatus?.reservoir !== undefined ? `${pumpStatus.reservoir} U` : 'Zbiornik —'}
                      </span>
                      {typeof pumpStatus?.basal === 'number' && (
                        <span className="text-[9px] font-bold text-sky-500 tabular-nums">
                          {pumpStatus.basal.toFixed(2)} j/h
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between text-[9px] font-bold text-slate-400 gap-1 truncate">
                      <span>{reservoirStockItem ? `Zb: ${reservoirStockItem.quantity}` : 'Zb: —'}</span>
                      {insulinStockItem && <span>Ins: {insulinStockItem.quantity}</span>}
                    </div>
                  </motion.div>
                )}

                {/* KARTA SENSORA */}
                <motion.div
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigateToProfileSection('devices', 'changes')}
                  style={cureStaggerDelay(385, bentoEnabled, bentoCycle).style}
                  className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(385, bentoEnabled, bentoCycle).className)}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className={cn(
                          'w-6 h-6 rounded-full flex items-center justify-center shrink-0',
                          sensorInfo?.expired ? 'bg-rose-500/15 text-rose-500' : 'bg-accent-500/15 text-accent-500'
                        )}
                      >
                        <Radio size={13} />
                      </div>
                      <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        Sensor
                      </span>
                    </div>
                    {sensorStockItem && (
                      <span
                        className={cn(
                          'text-[9px] font-black px-1.5 py-0.5 rounded-full tabular-nums',
                          isItemLowStock(sensorStockItem)
                            ? 'bg-rose-500/15 text-rose-500'
                            : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {sensorStockItem.quantity} szt.
                      </span>
                    )}
                  </div>
                  <span className={cn('text-xs font-black tabular-nums truncate', sensorInfo?.expired ? 'text-rose-500' : 'dark:text-white')}>
                    {sensorInfo ? sensorInfo.label : 'Brak daty'}
                  </span>
                  <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all duration-500', sensorInfo?.expired ? 'bg-rose-500' : 'bg-accent-500')}
                      style={{ width: `${sensorInfo ? sensorProgress : 0}%` }}
                    />
                  </div>
                </motion.div>

                {/* KARTA WKŁUCIA */}
                {isInsulinMode && (
                  <motion.div
                    whileTap={{ scale: 0.97 }}
                    onClick={() => navigateToProfileSection('devices', 'changes')}
                    style={cureStaggerDelay(470, bentoEnabled, bentoCycle).style}
                    className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(470, bentoEnabled, bentoCycle).className)}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div
                          className={cn(
                            'w-6 h-6 rounded-full flex items-center justify-center shrink-0',
                            siteInfo?.expired ? 'bg-rose-500/15 text-rose-500' : 'bg-teal-500/15 text-teal-500'
                          )}
                        >
                          <Droplet size={13} />
                        </div>
                        <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                          Wkłucie
                        </span>
                      </div>
                      {siteStockItem && (
                        <span
                          className={cn(
                            'text-[9px] font-black px-1.5 py-0.5 rounded-full tabular-nums',
                            isItemLowStock(siteStockItem)
                              ? 'bg-rose-500/15 text-rose-500'
                              : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {siteStockItem.quantity} szt.
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className={cn('text-xs font-black tabular-nums truncate', siteInfo?.expired ? 'text-rose-500' : 'dark:text-white')}>
                        {siteInfo ? siteInfo.label : 'Brak daty'}
                      </span>
                      {todaySummary.lastSiteName && (
                        <span className="text-[9px] font-bold text-teal-500 truncate flex items-center gap-0.5">
                          <MapPin size={9} />
                          {todaySummary.lastSiteName}
                        </span>
                      )}
                    </div>
                    <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all duration-500', siteInfo?.expired ? 'bg-rose-500' : 'bg-teal-500')}
                        style={{ width: `${siteInfo ? siteProgress : 0}%` }}
                      />
                    </div>
                  </motion.div>
                )}

                {/* KARTA WSKAZÓWKI POGODOWEJ */}
                <WeatherWidget tipsOnly={true} />

                {/* KARTA WODY */}
                <div className={cn(cardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between')}>
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div className="w-6 h-6 rounded-full bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                        <Droplet size={13} />
                      </div>
                      <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        Woda
                      </span>
                    </div>
                    {!settings.followerMode && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={waterGlasses <= 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleChangeWaterGlass(-1);
                        }}
                        aria-label={t('auto.v2_water_minus', { defaultValue: 'Odejmij szklankę wody' })}
                        className={cn(
                          'w-5 h-5 rounded-full flex items-center justify-center transition-transform',
                          waterGlasses > 0
                            ? 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 cursor-pointer active:scale-90'
                            : 'bg-slate-100/60 dark:bg-white/[0.04] text-slate-300 dark:text-slate-600 cursor-not-allowed'
                        )}
                      >
                        <Minus size={10} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleChangeWaterGlass(1);
                        }}
                        aria-label={t('auto.v2_water_plus', { defaultValue: 'Dodaj szklankę wody (250 ml)' })}
                        className="px-1.5 h-5 rounded-full bg-sky-500 hover:bg-sky-600 text-white text-[9px] font-black flex items-center gap-0.5 cursor-pointer active:scale-90 transition-transform"
                      >
                        <Plus size={10} />
                        250
                      </button>
                    </div>
                    )}
                  </div>
                  <span className="text-xs font-black dark:text-white tabular-nums truncate">
                    {waterMl} <span className="text-[9px] font-bold text-slate-400">/ 2000 ml</span>
                  </span>
                  <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-sky-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.round((waterMl / 2000) * 100))}%` }}
                    />
                  </div>
                </div>

                {/* KARTA KROKÓW */}
                <motion.div
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigateToProfileSection('training')}
                  style={cureStaggerDelay(555, bentoEnabled, bentoCycle).style}
                  className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(555, bentoEnabled, bentoCycle).className)}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                      <Footprints size={13} />
                    </div>
                    <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      Kroki
                    </span>
                  </div>
                  <span className="text-xs font-black dark:text-white tabular-nums truncate">
                    {stepsCount !== null ? stepsCount.toLocaleString() : '—'}
                    <span className="text-[9px] font-bold text-slate-400 ml-1">/ 8k</span>
                  </span>
                  <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.round(((stepsCount || 0) / 8000) * 100))}%` }}
                    />
                  </div>
                </motion.div>

                {/* KARTA BILANSU DNIA */}
                <motion.div
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigateToProfileSection('stats')}
                  style={cureStaggerDelay(640, bentoEnabled, bentoCycle).style}
                  className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(640, bentoEnabled, bentoCycle).className)}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                      <BarChart2 size={13} />
                    </div>
                    <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      Bilans
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <span className="text-xs font-black dark:text-white tabular-nums">{todaySummary.carbs}g W</span>
                    {isInsulinMode && (
                      <span className="text-xs font-black text-accent-600 dark:text-accent-400 tabular-nums">
                        • {todaySummary.insulin}j
                      </span>
                    )}
                  </div>
                  <span className="text-[9px] font-bold text-slate-400 truncate">Statystyki →</span>
                </motion.div>

                {/* KARTA AKTYWNOŚCI */}
                <motion.div
                  whileTap={{ scale: 0.97 }}
                  onClick={() => navigateToProfileSection('training')}
                  style={cureStaggerDelay(725, bentoEnabled, bentoCycle).style}
                  className={cn(interactiveCardSurface, 'w-[164px] h-[84px] shrink-0 snap-start !p-2.5 rounded-2xl flex flex-col justify-between cursor-pointer', cureStaggerDelay(725, bentoEnabled, bentoCycle).className)}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-violet-500/15 text-violet-500 flex items-center justify-center shrink-0">
                      <Dumbbell size={13} />
                    </div>
                    <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 truncate">
                      Trening
                    </span>
                  </div>
                  <span className="text-xs font-black dark:text-white tabular-nums truncate">
                    {todaySummary.activityMins > 0 ? `${todaySummary.activityMins} min` : t('auto.v2_no_entries', { defaultValue: 'Brak wpisów' })}
                  </span>
                  <span className="text-[9px] font-bold text-slate-400 truncate">{t('auto.v2_training_module', { defaultValue: 'Moduł treningu →' })}</span>
                </motion.div>
              </div>
            </div>

            {/* 4. WARUNKOWA KARTA LEKÓW I ZWIERZAK: na telefonie pod karuzelą, na PC niezależnie pod „Strumieniem dnia” */}
            {((!settings.followerMode && Array.isArray(settings.medications) && settings.medications.length > 0) || settings.childMode) && (
              <div className="order-2 lg:hidden min-w-0 space-y-2.5 md:space-y-0 md:grid md:grid-cols-2 md:gap-3 md:items-start">
                {!settings.followerMode && Array.isArray(settings.medications) && settings.medications.length > 0 && (
                  <div
                    onClick={() => navigateToProfileSection('meds')}
                    style={cureBentoEnter(5, bentoEnabled, bentoCycle).style}
                    className={cn("cursor-pointer min-w-0", cureBentoEnter(5, bentoEnabled, bentoCycle).className)}
                  >
                    <MedicationsWidget
                      medications={settings.medications}
                      size="2x1"
                      borderless
                    />
                  </div>
                )}

                {settings.childMode && (
                  <div
                    style={cureBentoEnter(6, bentoEnabled, bentoCycle).style}
                    className={cn("min-w-0", cureBentoEnter(6, bentoEnabled, bentoCycle).className)}
                  >
                    <VirtualPet
                      user={user}
                      glucose={lastG ? Math.round(lastG.value) : null}
                      setTab={setTab}
                      embedded={true}
                    />
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      </div>

      {/* DRILL-DOWN TIR / BILANS DNIA W BOTTOMSHEET */}
      <BottomSheet
        isOpen={showTirSheet}
        onClose={() => setShowTirSheet(false)}
        zIndexClass="z-[120]"
        maxWidthClass="max-w-md"
        variant="solid"
        noPadding
        className="p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-500">
              Podsumowanie dzisiejsze
            </span>
            <h4 className="text-lg font-black dark:text-white mt-0.5">
              Czas w zakresie (TIR) i bilans
            </h4>
            {todayTir.hasData && (
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {t('auto.v2_tir_count', { count: todayTir.count, min: targetMin, max: targetMax, defaultValue: `Na podstawie ${todayTir.count} odczytów • zakres ${targetMin}–${targetMax}` })}
              </p>
            )}
          </div>
          <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-black tabular-nums">
            {todayTir.hasData ? `${todayTir.inRange}%` : '—'}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-white/[0.07] overflow-hidden flex gap-0.5">
            {todayTir.low > 0 && <div className="h-full rounded-full bg-rose-500" style={{ width: `${todayTir.low}%` }} />}
            {todayTir.hasData && <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.max(2, todayTir.inRange)}%` }} />}
            {todayTir.high > 0 && <div className="h-full rounded-full bg-amber-500" style={{ width: `${todayTir.high}%` }} />}
          </div>
          <div className="flex justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{t('auto.v2_below', { val: todayTir.low, defaultValue: `Poniżej: ${todayTir.low}%` })}</span>
            <span>{t('auto.v2_avg_glucose', { val: todayAvgGlucose > 0 ? `${todayAvgGlucose} mg/dL` : '—', defaultValue: `Śr. glikemia: ${todayAvgGlucose > 0 ? `${todayAvgGlucose} mg/dL` : '—'}` })}</span>
            <span>{t('auto.v2_above', { val: todayTir.high, defaultValue: `Powyżej: ${todayTir.high}%` })}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-center">
            <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 block">Węgle</span>
            <span className="text-sm font-black dark:text-white tabular-nums">{todaySummary.carbs}g</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-center">
            <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 block">Insulina</span>
            <span className="text-sm font-black text-accent-500 tabular-nums">{isInsulinMode ? `${todaySummary.insulin}j` : '—'}</span>
          </div>
          <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-center">
            <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 block">Aktywność</span>
            <span className="text-sm font-black dark:text-white tabular-nums">{todaySummary.activityMins}m</span>
          </div>
        </div>

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => {
              setShowTirSheet(false);
              useAppStore.getState().setInitialAction('stats');
              setTab('profile');
            }}
            className="flex-1 py-3 rounded-full bg-accent-500 hover:bg-accent-600 text-white font-bold text-xs cursor-pointer"
          >
            {t('auto.v2_full_stats', { defaultValue: 'Pełne statystyki' })}
          </button>
          <button
            type="button"
            onClick={() => setShowTirSheet(false)}
            className="flex-1 py-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
          >
            Zamknij
          </button>
        </div>
      </BottomSheet>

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
                <span className="text-[10px] font-bold text-accent-500">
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
                  className="flex-1 py-3 rounded-full bg-accent-500 hover:bg-accent-600 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Edit3 size={14} />
                  Edytuj wpis
                </button>
              )}
              {(selectedEvent.type === 'note' || selectedEvent.type === 'activity') && !settings.followerMode && (
                <button
                  type="button"
                  onClick={() => {
                    const ev = selectedEvent;
                    Haptics.warning();
                    window.dispatchEvent(new CustomEvent('localLogDelete', { detail: { id: ev.id, nsId: ev.nsId } }));
                    setSelectedEvent(null);
                  }}
                  className="flex-1 py-3 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-400 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 size={14} />
                  {t('auto.v2_delete_entry', { defaultValue: 'Usuń wpis' })}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="flex-1 py-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
              >
                Zamknij
              </button>
            </div>
          </>
        )}
      </BottomSheet>

      <BottomSheet
        isOpen={showQuickStreamModal}
        onClose={() => setShowQuickStreamModal(false)}
        variant="solid"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-black dark:text-white">Szybki wpis w Strumieniu</h4>
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  Haptics.selection();
                  setQuickStreamMode('note');
                }}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer',
                  quickStreamMode === 'note'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                )}
              >
                Notatka
              </button>
              <button
                type="button"
                onClick={() => {
                  Haptics.selection();
                  setQuickStreamMode('exercise');
                }}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-black transition-all cursor-pointer',
                  quickStreamMode === 'exercise'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                )}
              >
                Trening
              </button>
            </div>
          </div>

          {quickStreamMode === 'note' ? (
            <textarea
              value={quickNoteText}
              onChange={(e) => setQuickNoteText(e.target.value)}
              rows={3}
              placeholder="Np. Stres, spacer po obiedzie, zmiana pory..."
              className="w-full rounded-2xl bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm dark:text-white outline-none focus:ring-2 focus:ring-accent-500"
            />
          ) : (
            <div className="space-y-3">
              <input
                type="text"
                value={quickExerciseName}
                onChange={(e) => setQuickExerciseName(e.target.value)}
                placeholder={t('auto.v2_activity_placeholder', { defaultValue: 'Rodzaj aktywności (np. Spacer, Rower, Siłownia)' })}
                className="w-full rounded-2xl bg-slate-100 dark:bg-slate-800/80 px-3.5 py-2.5 text-sm font-bold dark:text-white outline-none focus:ring-2 focus:ring-accent-500"
              />
              <div className="flex items-center gap-2">
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      Haptics.selection();
                      setQuickExerciseMin(m);
                    }}
                    className={cn(
                      'flex-1 py-2 rounded-xl text-xs font-black transition-all cursor-pointer',
                      quickExerciseMin === m
                        ? 'bg-emerald-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {m} min
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleSaveQuickStreamEntry}
              disabled={quickStreamMode === 'note' && !quickNoteText.trim()}
              className="flex-1 py-3 rounded-full bg-accent-500 hover:bg-accent-600 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
            >
              Dodaj do strumienia
            </button>
            <button
              type="button"
              onClick={() => setShowQuickStreamModal(false)}
              className="px-5 py-3 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
            >
              Anuluj
            </button>
          </div>
        </div>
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
