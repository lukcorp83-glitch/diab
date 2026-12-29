import React, { useMemo, useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Utensils, AlertTriangle, Plus, X, Signal, Droplet, Merge, Sparkles, Clock, Check, CheckCircle2, TrendingDown } from 'lucide-react';
import { cn, getEffectiveUid } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING_SOFT } from '../../lib/cureMotion';
import { useTranslation } from 'react-i18next';
import { useLogsStore } from '../../stores/useLogsStore';
import UnlinkedCarbsWidget from '../UnlinkedCarbsWidget';
import { getPreBolusTimerState, cancelPreBolusTimer, PreBolusTimerState, normalizeTrendToArrow } from '../../services/preBolusService';
import { dbService } from '../../services/databaseService';
import { db } from '../../lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { toast } from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';

interface DynamicActionCapsuleProps {
  lastGlucose: number | null;
  mealProgress: number | null;
  shortcuts?: any[];
  onClickMain: () => void;
  onQuickAdd: (shortcut: any) => void;
  plateCount?: number;
  userSettings?: any;
  getEffectiveIOB?: () => number;
  changeTab?: (tab: string) => void;
  user?: any;
  v2Mode?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

export function DynamicActionCapsule({ 
  lastGlucose, 
  mealProgress, 
  shortcuts, 
  onClickMain, 
  onQuickAdd,
  plateCount = 0,
  userSettings,
  getEffectiveIOB,
  changeTab,
  user,
  v2Mode = false,
  onExpandedChange,
}: DynamicActionCapsuleProps) {
  const { t } = useTranslation();
  const logs = useLogsStore((state) => state.logs);
  
  const [dismissed, setDismissed] = useState(() => {
    const val = sessionStorage.getItem('capsule_hypo_dismissed');
    if (val && Date.now() - Number(val) < 15 * 60 * 1000) return true;
    return false;
  });

  const [dismissedUnlinkedTime, setDismissedUnlinkedTime] = useState<number>(() => Number(sessionStorage.getItem('capsule_unlinked_dismissed_time') || 0));
  const [dismissedPreBolusTime, setDismissedPreBolusTime] = useState<number>(() => Number(sessionStorage.getItem('capsule_prebolus_dismissed_time') || 0));
  const [showUnlinkedModal, setShowUnlinkedModal] = useState(false);

  // Stan aktywnego stopera przedposiłkowego
  const [preBolusState, setPreBolusState] = useState<PreBolusTimerState>(() => getPreBolusTimerState());

  useEffect(() => {
    const syncState = () => {
      const next = getPreBolusTimerState();
      setPreBolusState(prev => {
        if (prev.remainingSeconds === next.remainingSeconds && prev.active === next.active && prev.isReady === next.isReady) {
          return prev;
        }
        return next;
      });
    };

    window.addEventListener('prebolus_timer_update', syncState);
    
    // Ticker odświeżania sekund uruchamiany wyłącznie gdy stoper jest fizycznie aktywny (oszczędność CPU/GPU)
    let timer: any = null;
    if (preBolusState.active) {
      timer = setInterval(syncState, 1000);
    }

    return () => {
      window.removeEventListener('prebolus_timer_update', syncState);
      if (timer) clearInterval(timer);
    };
  }, [preBolusState.active]);

  // Wykrywanie bolusa/posiłku bez składników (z ostatnich 3h, nowszych niż czas wyciszenia)
  const latestUnlinked = useMemo(() => {
    const timeLimit = 3 * 60 * 60 * 1000;
    const now = Date.now();

    const unlinkedLogs = (logs || []).filter(l => 
      (l.type === 'bolus' || l.type === 'meal') &&
      now - Number(l.timestamp) < timeLimit &&
      now - Number(l.timestamp) >= 0 &&
      Number(l.timestamp) > dismissedUnlinkedTime &&
      (!l.items || l.items.length === 0) &&
      (((l as any).carbs || 0) > 0 || ((l.linkedMeal?.carbs) || 0) > 0 || (l.type === 'meal' && (l.value || 0) > 0))
    ).sort((a,b) => b.timestamp - a.timestamp);

    return unlinkedLogs.length > 0 ? unlinkedLogs[0] : null;
  }, [logs, dismissedUnlinkedTime]);

  const unlinkedCarbs = latestUnlinked 
    ? Math.round((((latestUnlinked as any).carbs || latestUnlinked.linkedMeal?.carbs || (latestUnlinked.type === 'meal' ? latestUnlinked.value : 0))) * 10) / 10 
    : 0;

  const isLow = useMemo(() => {
    if (dismissed) return false;
    // Cukier poniżej lub równy 70 mg/dL to bezwzględna hipoglikemia o najwyższym priorytecie
    if (!lastGlucose || lastGlucose > 70) return false;
    return true;
  }, [lastGlucose, dismissed]);

  // Calculate hardware warnings
  const hardwareWarning = useMemo(() => {
    if (!userSettings) return null;

    const effSensorDate = Math.max(
      userSettings.sensorChangeDate || 0,
      Number(localStorage.getItem('sensorChangeDate') || 0),
      (logs || []).filter((l: any) => l.type === 'sensor_change' || l.type === 'sensor').reduce((max: number, l: any) => Math.max(max, l.timestamp || 0), 0)
    ) || 0;

    const effInfusionDate = Math.max(
      userSettings.infusionSetChangeDate || 0,
      Number(localStorage.getItem('infusionSetChangeDate') || 0),
      (logs || []).filter((l: any) => l.type === 'site_change' || l.type === 'site').reduce((max: number, l: any) => Math.max(max, l.timestamp || 0), 0)
    ) || 0;

    const now = Date.now();
    const sensorDurationMs = (userSettings.sensorDurationDays || 10) * 24 * 60 * 60 * 1000;
    const infusionDurationMs = (userSettings.infusionSetDurationDays || 3) * 24 * 60 * 60 * 1000;

    const sensorExpiresIn = effSensorDate ? (effSensorDate + sensorDurationMs) - now : null;
    const infusionExpiresIn = effInfusionDate ? (effInfusionDate + infusionDurationMs) - now : null;

    const TWO_HOURS = 2 * 60 * 60 * 1000;

    if (sensorExpiresIn !== null && sensorExpiresIn <= TWO_HOURS) {
      const isExpired = sensorExpiresIn <= 0;
      return {
        type: 'sensor',
        icon: <Signal className={cn('text-white relative z-10', isExpired ? 'animate-pulse' : '')} size={24} />,
        text: isExpired ? '!' : Math.ceil(sensorExpiresIn / (60 * 1000)) + 'm',
        action: () => changeTab ? changeTab('profile') : onClickMain(),
        isExpired
      };
    }

    if (infusionExpiresIn !== null && infusionExpiresIn <= TWO_HOURS) {
      const isExpired = infusionExpiresIn <= 0;
      return {
        type: 'infusion',
        icon: <Droplet className={cn('text-white relative z-10', isExpired ? 'animate-pulse' : '')} size={24} />,
        text: isExpired ? '!' : Math.ceil(infusionExpiresIn / (60 * 1000)) + 'm',
        action: () => changeTab ? changeTab('profile') : onClickMain(),
        isExpired
      };
    }

    return null;
  }, [userSettings, logs, changeTab, onClickMain]);

  const handleDismiss = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.light();
    setDismissed(true);
    sessionStorage.setItem('capsule_hypo_dismissed', Date.now().toString());
  };

  const handleDismissUnlinked = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.light();
    const now = Date.now();
    setDismissedUnlinkedTime(now);
    sessionStorage.setItem('capsule_unlinked_dismissed_time', now.toString());
  };

  const handleMinimizePreBolus = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.light();
    setDismissedPreBolusTime(Date.now());
    sessionStorage.setItem('capsule_prebolus_dismissed_time', Date.now().toString());
    toast(t('bolus.timer_minimized', { defaultValue: 'Pigułka zwinięta. Powiadomienie zadzwoni o czasie.' }), { icon: '⏱️', duration: 2500 });
  };

  const handleCancelPreBolus = (e: React.MouseEvent) => {
    e.stopPropagation();
    Haptics.warning();
    cancelPreBolusTimer();
    toast(t('bolus.timer_cancelled', { defaultValue: 'Stoper przedposiłkowy został anulowany' }), { icon: '⏹️' });
  };

  const handleMarkEatenFromCapsule = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    Haptics.success();

    const now = Date.now();
    const recentMeal = (logs || []).find((l: any) => 
      (l.type === 'meal' || l.type === 'carbs' || (l.type === 'bolus' && l.linkedMeal)) && 
      (now - (l.timestamp || l.createdAt || 0)) < 60 * 60 * 1000
    );

    if (recentMeal) {
      const eid = recentMeal.id || recentMeal.nsId || (recentMeal as any)._id;
      if (eid) {
        useLogsStore.getState().updateLog(eid, { eatenAt: now });
        dbService.saveLog({ ...recentMeal, eatenAt: now }).catch(() => {});
        window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: eid, updates: { eatenAt: now } } }));
        if (user && recentMeal.id) {
          updateDoc(doc(db, "users", getEffectiveUid(user), "logs", recentMeal.id), { eatenAt: now }).catch(() => {});
        }
      }
    }

    cancelPreBolusTimer();
    toast.success(t('history.marked_as_eaten_short', { defaultValue: '🍽️ Smacznego! Zapisano moment posiłku.' }), { icon: '🍽️', duration: 4000 });
  };

  const isAbsorbing = mealProgress !== null && mealProgress !== undefined && mealProgress > 0;
  
  const quickCarbs = useMemo(() => {
    if (!shortcuts) return [];
    return shortcuts.slice(0, 4);
  }, [shortcuts]);

  const isAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const ecoMode = Boolean(userSettings?.ecoMode);

  // Spójna, płynna sprężyna bez szarpnięć (tryb Eko wyłącza sprężynę dla natychmiastowej reakcji)
  const springTransition = useMemo(() => {
    if (ecoMode) {
      return { duration: 0.14, ease: [0.22, 1, 0.36, 1] as const };
    }
    return isAndroid
      ? { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.78 }
      : { ...CURE_SPRING_SOFT, stiffness: 330, damping: 30, mass: 0.78 };
  }, [isAndroid, ecoMode]);

  const hasUnlinked = latestUnlinked !== null && unlinkedCarbs > 0 && !isLow;
  
  const hasActivePreBolus = preBolusState.active && (preBolusState.startTime > dismissedPreBolusTime) && !isLow;

  const capsuleState = isLow 
    ? 'hypo' 
    : hasActivePreBolus 
    ? 'prebolus' 
    : hasUnlinked 
    ? 'unlinked' 
    : isAbsorbing 
    ? 'absorbing' 
    : 'default';

  // Formatowanie sekund stopera do mm:ss
  const formattedTimer = useMemo(() => {
    if (!preBolusState.active) return '00:00';
    const totalSec = Math.max(0, preBolusState.remainingSeconds);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, [preBolusState.active, preBolusState.remainingSeconds]);

  // Zaokrąglone i czyste jednostki insuliny (np. "4.5j" lub "4j")
  const formattedUnits = useMemo(() => {
    if (!preBolusState.bolusUnits) return '';
    const num = Number(preBolusState.bolusUnits);
    if (isNaN(num) || num <= 0) return '';
    const rounded = Math.round(num * 10) / 10;
    return ` • ${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(1)}j`;
  }, [preBolusState.bolusUnits]);

  // Współrzędne docelowe zintegrowane w GPU (czyste wartości liczbowe = zero zacięć przy rozsuwaniu)
  const isExpanded = capsuleState === 'hypo' || capsuleState === 'prebolus' || capsuleState === 'unlinked';
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth - 32, 448) : 360
  );

  useEffect(() => {
    if (!v2Mode) return;
    const parent = wrapperRef.current?.parentElement;
    if (!parent) return;

    const updateWidth = () => {
      if (parent.clientWidth > 0) {
        setBarWidth(parent.clientWidth);
      }
    };
    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(parent);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [v2Mode]);

  useEffect(() => {
    onExpandedChange?.(isExpanded);
  }, [isExpanded, onExpandedChange]);

  const v2ExpandedWidth = Math.max(240, Math.min(barWidth - 16, 420));
  const v2ExpandedOffset = Math.max(0, (barWidth - v2ExpandedWidth) / 2 - 8);
  const v2CenterOffset = Math.max(0, (barWidth - 56) / 2 - 8);

  const targetY = v2Mode ? 0 : isExpanded ? -64 : -20;
  const targetWidth = v2Mode
    ? isExpanded
      ? v2ExpandedWidth
      : 56
    : capsuleState === 'hypo'
      ? 320
      : capsuleState === 'prebolus'
        ? 340
        : capsuleState === 'unlinked'
          ? 285
          : 56;
  // Stałe wartości liczbowe wysokości eliminują przeliczanie układu (`height: 'auto'` reflow) powodujące zacięcia
  const targetHeight =
    capsuleState === 'hypo'
      ? quickCarbs.length > 0
        ? 124
        : 64
      : isExpanded
        ? v2Mode
          ? 56
          : 50
        : 56;
  const targetRadius = capsuleState === 'hypo' ? 24 : v2Mode ? 28 : 9999;
  const ringProgress = Math.max(0, Math.min(1, mealProgress || 0));
  const ringRadius = 25;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - ringProgress);

  return (
    <div ref={wrapperRef} className={cn("w-14 h-14 flex items-center justify-center pointer-events-auto", !v2Mode && "relative")}>
      {/* Główny, zunifikowany kontener morfujący – animowany sprzętowo na GPU z fizyką Pixel Spring */}
      <motion.div
        initial={false}
        animate={
          v2Mode
            ? {
                x: isExpanded ? v2ExpandedOffset : v2CenterOffset,
                width: targetWidth,
                height: targetHeight,
                borderRadius: targetRadius,
              }
            : {
                x: 0,
                y: targetY,
                width: targetWidth,
                height: targetHeight,
                borderRadius: targetRadius,
              }
        }
        whileTap={capsuleState === 'default' || capsuleState === 'absorbing' ? { scale: 0.91 } : undefined}
        transition={springTransition}
        className={cn(
          "pixel-spring-pill gpu-layer absolute flex items-center justify-center z-50 pointer-events-auto select-none touch-manipulation",
          v2Mode ? "bottom-3 left-2" : "bottom-0 left-1/2 -translate-x-1/2",
          capsuleState === 'default' || capsuleState === 'absorbing' ? 'overflow-visible' : 'overflow-hidden',
          capsuleState === 'hypo' 
            ? "bg-gradient-to-r from-red-500 to-rose-600 shadow-xl shadow-red-500/30" 
            : capsuleState === 'prebolus'
            ? (preBolusState.remainingSeconds > 0 && !preBolusState.isReady)
              ? preBolusState.trendDropDetected
                ? "bg-gradient-to-r from-sky-600 via-teal-600 to-emerald-600 shadow-2xl shadow-sky-500/40 border-0"
                : "bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 shadow-2xl shadow-orange-500/40 border-0"
              : "bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 shadow-2xl shadow-emerald-500/40 border-0"
            : capsuleState === 'unlinked'
            ? "shadow-xl border-0"
            : capsuleState === 'absorbing'
            ? "bg-amber-600 shadow-lg shadow-amber-500/30 cursor-pointer"
            : cn(
                "shadow-lg cursor-pointer",
                hardwareWarning ? "bg-slate-800 shadow-slate-900/30" : "shadow-accent-600/25"
              )
        )}
        style={{
          maxWidth: v2Mode ? '100%' : '90vw',
          transformOrigin: v2Mode ? 'left center' : 'bottom center',
          willChange: 'transform, width, height',
          ...(capsuleState === 'default' && !hardwareWarning
            ? {
                backgroundColor: 'color-mix(in srgb, var(--app-accent-600, #4f46e5) 84%, #0f172a)',
              }
            : capsuleState === 'unlinked'
              ? {
                  backgroundColor: 'color-mix(in srgb, var(--app-accent-700, #4338ca) 86%, #0f172a)',
                }
              : {}),
        }}
        onClick={() => {
          if (capsuleState === 'default' || capsuleState === 'absorbing') {
            Haptics.light();
            onClickMain();
          }
        }}
      >
        {/* Odznaka z liczbą składników na talerzu ze sprężystym podskokiem */}
        {plateCount > 0 && (capsuleState === 'default' || capsuleState === 'absorbing') && (
          <motion.span 
            key={`plate-badge-${plateCount}`}
            initial={{ scale: 0.3, y: -6 }}
            animate={{ scale: [1.35, 0.9, 1.06, 1], y: 0 }}
            transition={{ type: "spring", stiffness: 550, damping: 14 }}
            className="absolute -top-1.5 -right-1.5 bg-rose-500 text-white font-black text-[10px] min-w-[20px] h-5 px-1 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-md shadow-rose-500/40 z-30 pointer-events-none"
          >
            {plateCount}
          </motion.span>
        )}

        {/* Spokojna aura świetlna Gliko UI (czysty CSS na GPU, wyłączana w trybie Eko) */}
        {!ecoMode && (capsuleState === 'hypo' || (capsuleState === 'prebolus' && preBolusState.isReady) || capsuleState === 'absorbing') && (
          <div
            aria-hidden="true"
            className={cn(
              "cure-capsule-aura absolute inset-0 rounded-[inherit] -z-10",
              capsuleState === 'hypo'
                ? "bg-red-500/45"
                : capsuleState === 'prebolus'
                  ? "bg-emerald-400/45"
                  : "bg-amber-400/35"
            )}
          />
        )}

        {/* Pierścień postępu wchłaniania (SVG) zamiast płaskiej ciemnej kurtyny */}
        {capsuleState === 'absorbing' && (
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full -rotate-90 z-20 pointer-events-none"
            viewBox="0 0 56 56"
          >
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="3.2"
            />
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke="rgba(254,243,199,0.95)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringDashOffset}
              style={{
                transition: ecoMode ? 'none' : 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </svg>
        )}

        {/* Zawartość wewnętrzna: mode="wait" eliminuje nakładanie się wychodzącego i wchodzącego widoku (zero zacięć) */}
        <AnimatePresence mode="wait" initial={false}>
          {capsuleState === 'hypo' ? (
            <motion.div
              key="hypo-content"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: ecoMode ? 0.08 : 0.16, delay: ecoMode ? 0 : 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col w-full p-2.5 space-y-2 z-10"
            >
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <div className="bg-white/20 p-1.5 rounded-full">
                    <AlertTriangle size={16} className="text-white" />
                  </div>
                  <div>
                    <span className="text-[11px] font-black text-white uppercase tracking-wider block leading-none">
                      {t('auto.niski_cukier', { defaultValue: 'Niski cukier' })} ({lastGlucose} mg/dL)
                    </span>
                    <span className="text-[9px] font-bold text-white/80 leading-tight">
                      {t('auto.zjedz_węglowodany_proste', { defaultValue: 'Zjedz węglowodany proste!' })}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={handleDismiss}
                    className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 active:scale-95 transition-all"
                  >
                    <X size={14} strokeWidth={3} />
                  </button>
                </div>
              </div>

              {quickCarbs.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto w-full px-1 pb-1 pt-1 scrollbar-hide">
                  {quickCarbs.map(s => (
                    <button
                      key={s.id}
                      onClick={() => { Haptics.selection(); onQuickAdd(s); setDismissed(true); }}
                      className="shrink-0 flex items-center gap-2 bg-black/20 hover:bg-black/30 active:scale-95 transition-all rounded-2xl px-3 py-2 border-0"
                    >
                      <span className="text-xl leading-none">{s.icon || '🥤'}</span>
                      <div className="flex flex-col items-start justify-center">
                        <span className="text-[10px] font-bold text-white line-clamp-1 max-w-[70px] text-left leading-tight">{s.name}</span>
                        <span className="text-[9px] font-black text-emerald-300 leading-none mt-0.5">{Number(s.carbs).toFixed(0)}g W</span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          ) : capsuleState === 'prebolus' ? (
            /* Kompaktowy widok aktywnego stopera przedposiłkowego unoszący się nad paskiem */
            <motion.div
              key="prebolus-content"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: ecoMode ? 0.08 : 0.16, delay: ecoMode ? 0 : 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-between w-full h-full px-2.5 z-10 select-none overflow-hidden"
            >
              <div 
                className="flex items-center gap-2 cursor-pointer overflow-hidden min-w-0"
                onClick={() => { Haptics.medium(); onClickMain(); }}
              >
                <div className={cn(
                  "p-1.5 rounded-full shrink-0 flex items-center justify-center shadow-inner",
                  preBolusState.remainingSeconds > 0 && !preBolusState.isReady ? "bg-white/20" : "bg-white/30"
                )}>
                  {preBolusState.remainingSeconds > 0 && !preBolusState.isReady ? (
                    preBolusState.trendDropDetected ? (
                      <TrendingDown size={14} className="text-sky-200" />
                    ) : (
                      <Clock size={14} className="text-amber-200" />
                    )
                  ) : (
                    <CheckCircle2 size={14} className="text-emerald-200" />
                  )}
                </div>
                <div className="flex flex-col justify-center min-w-0">
                  <span className="text-[8px] font-black text-white/90 uppercase tracking-widest leading-none mb-0.5 truncate">
                    {preBolusState.remainingSeconds > 0 && !preBolusState.isReady
                      ? (preBolusState.trendDropDetected ? t('at_a_glance.timer_trend_drop_short', { defaultValue: 'Spadek odczytów' }) : t('at_a_glance.timer_countdown_label', { defaultValue: 'Zaplanowany czas' }))
                      : t('at_a_glance.timer_ready_label', { defaultValue: 'Odliczanie zakończone' })}
                  </span>
                  <span className="text-[11px] text-white uppercase font-black tracking-tight leading-none truncate font-mono flex items-center gap-1">
                    {preBolusState.remainingSeconds > 0 && !preBolusState.isReady ? (
                      <span className={preBolusState.trendDropDetected ? "text-sky-200" : "text-amber-200"}>{formattedTimer}</span>
                    ) : (
                      <span className="text-emerald-100">{t('at_a_glance.timer_done', { defaultValue: 'Koniec' })}</span>
                    )}
                    {preBolusState.currentGlucose && (
                      <span className="text-white/90 text-[9.5px] font-sans font-bold">
                        • {Math.round(preBolusState.currentGlucose)}{preBolusState.currentTrend ? ` ${normalizeTrendToArrow(preBolusState.currentTrend)}` : ''}
                      </span>
                    )}
                    <span className="text-white/80 text-[10px]">{formattedUnits}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-1">
                <button
                  onClick={handleMarkEatenFromCapsule}
                  className="bg-white text-emerald-700 hover:bg-emerald-50 active:scale-95 font-black text-[9px] uppercase tracking-wider py-1 px-2 rounded-full shadow-md transition-all flex items-center gap-0.5 cursor-pointer"
                  title={t('at_a_glance.mark_eaten_title', { defaultValue: 'Oznacz zakończenie odliczania' })}
                >
                  <CheckCircle2 size={10} className="text-emerald-600" />
                  <span>{t('at_a_glance.mark_eaten_btn', { defaultValue: 'Zrobione' })}</span>
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    Haptics.medium();
                    onClickMain();
                  }}
                  className="bg-white/20 hover:bg-white/30 text-white active:scale-95 font-black text-[9px] uppercase tracking-wider py-1 px-1.5 rounded-full transition-all flex items-center gap-0.5 cursor-pointer relative"
                  title={t('nav.plate', { defaultValue: 'Przejdź do Talerza' })}
                >
                  <Utensils size={10} />
                  <span className="hidden sm:inline">{t('at_a_glance.plate_btn', { defaultValue: 'Talerz' })}</span>
                  {plateCount > 0 && (
                    <span className="ml-0.5 bg-rose-500 text-white text-[8px] font-black px-1 rounded-full leading-tight">
                      {plateCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={handleCancelPreBolus}
                  className="bg-rose-500/20 hover:bg-rose-500/40 text-rose-100 active:scale-95 font-black text-[8.5px] uppercase tracking-wider py-1 px-1.5 rounded-full border border-rose-400/30 transition-all flex items-center gap-0.5 cursor-pointer"
                  title={t('common.cancel', { defaultValue: 'Całkowicie anuluj stoper' })}
                >
                  <span>{t('common.cancel', { defaultValue: 'Anuluj' })}</span>
                </button>
                <button
                  onClick={handleMinimizePreBolus}
                  className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
                  title={t('auto.dac_min_pill', { defaultValue: "Zwiń pigułkę (stoper działa w tle)" })}
                >
                  <X size={11} strokeWidth={3} />
                </button>
              </div>
            </motion.div>
          ) : capsuleState === 'unlinked' ? (
            <motion.div
              key="unlinked-content"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: ecoMode ? 0.08 : 0.16, delay: ecoMode ? 0 : 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-between w-full h-full px-2.5 z-10 select-none overflow-hidden"
            >
              <div 
                className="flex items-center gap-2 cursor-pointer overflow-hidden min-w-0" 
                onClick={() => { Haptics.medium(); onClickMain(); }}
                title={t('auto.dac_go_plate', { defaultValue: "Przejdź do talerza" })}
              >
                <div className="bg-white/20 p-1.5 rounded-full shrink-0 flex items-center justify-center shadow-inner">
                  <Merge size={14} className="text-amber-300" />
                </div>
                <div className="flex flex-col justify-center min-w-0">
                  <span className="text-[8px] font-black text-indigo-200 uppercase tracking-widest leading-none mb-0.5 truncate">
                    {t('auto.oczekujący_posiłek', { defaultValue: 'Oczekujący Posiłek' })}
                  </span>
                  <span className="text-[11px] text-white uppercase font-black tracking-tight leading-none truncate">
                    +{unlinkedCarbs}g W
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0 ml-1">
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    Haptics.medium();
                    onClickMain();
                  }}
                  className="bg-white text-indigo-600 hover:bg-indigo-50 active:scale-95 font-black text-[9px] uppercase tracking-wider py-1 px-2.5 rounded-full shadow-md transition-all flex items-center gap-1 cursor-pointer relative"
                >
                  <Utensils size={10} className="text-indigo-500" />
                  <span>{t('auto.dac_plate_btn', { defaultValue: 'Talerz' })}</span>
                  {plateCount > 0 && (
                    <span className="bg-rose-500 text-white text-[8px] font-black px-1 rounded-full leading-tight">
                      {plateCount}
                    </span>
                  )}
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    Haptics.medium();
                    setShowUnlinkedModal(true);
                  }}
                  className="bg-indigo-500/30 hover:bg-indigo-500/50 text-white active:scale-95 font-black text-[9px] uppercase tracking-wider py-1 px-2 rounded-full border border-white/20 transition-all flex items-center gap-1 cursor-pointer"
                  title={t('auto.dac_ai_ing', { defaultValue: "Rozpoznaj składniki AI" })}
                >
                  <Sparkles size={10} className="text-amber-300" />
                  <span>AI</span>
                </button>
                <button
                  onClick={handleDismissUnlinked}
                  className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-white/70 hover:text-white hover:bg-white/20 active:scale-90 transition-all cursor-pointer"
                  title={t('auto.dac_skip', { defaultValue: "Pomiń" })}
                >
                  <X size={12} strokeWidth={3} />
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="default-content"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: ecoMode ? 0.08 : 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-center w-full h-full relative"
            >
              {isAbsorbing ? (
                <div className="flex flex-col items-center justify-center leading-none">
                  <Utensils className="text-white relative z-10" size={18} />
                  <span className="text-[8px] font-black text-amber-50 tabular-nums mt-0.5 z-10">
                    {Math.round(ringProgress * 100)}%
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-center relative">
                  <motion.div
                    key={`utensils-pop-${plateCount}`}
                    initial={plateCount > 0 && !ecoMode ? { scale: 0.85, rotate: -10 } : false}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={ecoMode ? { duration: 0.08 } : { type: 'spring', stiffness: 460, damping: 18 }}
                    className="flex items-center justify-center"
                  >
                    <Utensils className="text-white relative z-10" size={24} />
                  </motion.div>
                  {hardwareWarning && (
                    <div className="absolute -top-2 -right-2.5 bg-amber-500 text-white rounded-full px-1 py-0.5 border border-white dark:border-slate-900 shadow-md flex items-center gap-0.5 text-[8px] font-black z-20">
                      {hardwareWarning.type === 'sensor' ? <Signal size={8} /> : <Droplet size={8} />}
                      <span>{hardwareWarning.text}</span>
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Modal uzupełniania posiłku bez składników */}
      {showUnlinkedModal && (
        <UnlinkedCarbsWidget
          user={user}
          isModal={true}
          onClose={() => setShowUnlinkedModal(false)}
          onAddCarbs={() => {
            setShowUnlinkedModal(false);
            if (changeTab) changeTab('meal');
          }}
        />
      )}
    </div>
  );
}
