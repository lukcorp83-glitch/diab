import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Sparkles,
  Wrench,
  Activity,
  Moon,
  Utensils,
  Sun,
  TrendingUp,
  BarChart2,
  Clock,
  Calendar,
  Link2Off,
  Lightbulb,
  Compass,
  Award,
  Syringe,
  Dumbbell,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LogEntry, UserSettings } from '../../types';
import {
  computeCureFocusList,
  CureFocusMode,
  CureForecastInput,
  CureNutriProfileInput,
  loadCachedGlikoSenseForecast,
  loadCachedNutriProfile,
  loadCureWeights,
  loadSnoozedCureModes,
  snoozeCureModeToday,
  recordCureFeedback,
  getLastStatsVisitMs,
  markStatsVisited,
} from '../../services/cureContextEngine';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import CureIcon from '../CureIcon';

interface CureNowCardProps {
  logs: LogEntry[];
  settings: UserSettings;
  currentGlucose: number | null;
  trendText: string;
  iob: number;
  cob: number;
  sensorRemainingMs: number | null;
  infusionRemainingMs: number | null;
  onAction: (actionTab: string) => void;
}

const MODE_ICON_MAP: Record<CureFocusMode, React.ReactNode> = {
  equipment: <Wrench size={15} className="text-amber-500" />,
  post_training: <Activity size={15} className="text-emerald-500" />,
  bedtime: <Moon size={15} className="text-indigo-400" />,
  morning_night: <Sun size={15} className="text-amber-400" />,
  meal_habit: <Utensils size={15} className="text-sky-500" />,
  meal_history_effect: <Clock size={15} className="text-sky-500" />,
  missing_meal_window: <Utensils size={15} className="text-amber-500" />,
  weekend_rhythm: <Calendar size={15} className="text-indigo-500" />,
  unlinked_entry: <Link2Off size={15} className="text-amber-500" />,
  contextual_tip: <Lightbulb size={15} className="text-emerald-500" />,
  pattern_7d: <Compass size={15} className="text-sky-500" />,
  diet_alignment: <Award size={15} className="text-emerald-500" />,
  pen_needle_reminder: <Syringe size={15} className="text-amber-500" />,
  time_of_day_stability: <Clock size={15} className="text-emerald-500" />,
  upcoming_training_habit: <Dumbbell size={15} className="text-violet-500" />,
  stability_streak: <Sparkles size={15} className="text-emerald-500" />,
  schedule_drift: <Clock size={15} className="text-sky-500" />,
  weekly_trend: <TrendingUp size={15} className="text-emerald-500" />,
  weekly_summary: <Calendar size={15} className="text-indigo-500" />,
  review_14d: <BarChart2 size={15} className="text-indigo-500" />,
  forecast_watch: <TrendingUp size={15} className="text-sky-500" />,
  site_wear_comparison: <Wrench size={15} className="text-teal-500" />,
  today_vs_baseline: <TrendingUp size={15} className="text-emerald-500" />,
  meal_time_comparison: <Utensils size={15} className="text-amber-500" />,
  glikosense_pattern: <Sparkles size={15} className="text-amber-500" />,
  calm: <Sparkles size={14} className="text-emerald-500" />,
};

export default function CureNowCard({
  logs,
  settings,
  currentGlucose,
  trendText,
  iob,
  cob,
  sensorRemainingMs,
  infusionRemainingMs,
  onAction,
}: CureNowCardProps) {
  const { i18n } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'pl';
  const isEn = lang === 'en';
  const [collapsed, setCollapsed] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [weights, setWeights] = useState(() => loadCureWeights());
  const [snoozedModes, setSnoozedModes] = useState<CureFocusMode[]>(() => loadSnoozedCureModes());
  const [nutriProfile, setNutriProfile] = useState<CureNutriProfileInput | null>(() => loadCachedNutriProfile());
  const [forecast, setForecast] = useState<CureForecastInput | null>(() => loadCachedGlikoSenseForecast());

  useEffect(() => {
    const handleNutriUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CureNutriProfileInput>).detail;
      if (detail) setNutriProfile(detail);
    };
    const handleForecastUpdate = (e: Event) => {
      const detail = (e as CustomEvent<CureForecastInput>).detail;
      if (detail) setForecast(detail);
    };
    window.addEventListener('glikosense_nutri_update', handleNutriUpdate);
    window.addEventListener('glikosense_forecast_update', handleForecastUpdate);
    return () => {
      window.removeEventListener('glikosense_nutri_update', handleNutriUpdate);
      window.removeEventListener('glikosense_forecast_update', handleForecastUpdate);
    };
  }, []);

  const focusList = useMemo(
    () =>
      computeCureFocusList(
        {
          logs,
          settings,
          currentGlucose,
          trendText,
          iob,
          cob,
          lang,
          sensorRemainingMs,
          infusionRemainingMs,
          skipEquipmentAlert: settings.atAGlanceEnabled ?? true,
          weights,
          snoozedModes,
          lastStatsVisitMs: getLastStatsVisitMs(),
          nutriProfile,
          forecast,
        },
        3
      ),
    [logs, settings, currentGlucose, trendText, iob, cob, lang, sensorRemainingMs, infusionRemainingMs, weights, snoozedModes, nutriProfile, forecast]
  );

  const focus = focusList[0];
  const extraInsights = focusList.slice(1).filter((item) => item.mode !== 'calm');

  const isCalm = focus.mode === 'calm';
  const isAttention = focus.priority === 'attention';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.12 }}
      className={cn(
        'rounded-3xl border-0 transition-all shadow-[0_10px_24px_-10px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.58)]',
        isAttention
          ? 'bg-amber-500/10 dark:bg-amber-500/15'
          : isCalm
            ? 'bg-white/85 dark:bg-slate-900/65'
            : 'bg-white/95 dark:bg-slate-900/80',
        settings.glassmorphismEnabled && 'backdrop-blur-md'
      )}
    >
      <div className={cn('px-4', isCalm ? 'py-3' : 'py-3.5')}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={cn(
                'w-7 h-7 rounded-xl flex items-center justify-center shrink-0',
                isAttention
                  ? 'bg-amber-500/15'
                  : 'bg-slate-100 dark:bg-slate-800/80'
              )}
            >
              {isCalm ? <CureIcon size={18} /> : MODE_ICON_MAP[focus.mode]}
            </div>
            <div className="min-w-0">
              <span className="text-[9px] font-black uppercase tracking-[0.16em] text-slate-400 block leading-none mb-0.5">
                {focus.badge}
              </span>
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 leading-snug break-words">
                {focus.title}
              </h4>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isCalm &&
              focus.chips.map((c) => (
                <span
                  key={c.label}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-300"
                >
                  {c.label}: {c.value}
                </span>
              ))}
            {!isCalm && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.tick();
                    setWeights(recordCureFeedback(focus.mode, 'dismissed'));
                    setSnoozedModes(snoozeCureModeToday(focus.mode));
                  }}
                  title={isEn ? 'Mute for today' : 'Wycisz na dziś'}
                  aria-label={isEn ? 'Mute for today' : 'Wycisz na dziś'}
                  className="p-1.5 rounded-full text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                >
                  <X size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    Haptics.tick();
                    if (!collapsed) {
                      setWeights(recordCureFeedback(focus.mode, 'dismissed'));
                    }
                    setCollapsed((v) => !v);
                  }}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  aria-label="Toggle Cure details"
                >
                  {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
                </button>
              </>
            )}
          </div>
        </div>

        {!isCalm && !collapsed && (
          <div className="mt-2.5 space-y-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {focus.subtitle}
            </p>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {focus.chips.map((chip) => (
                  <span
                    key={chip.label}
                    className={cn(
                      'text-[10px] font-bold px-2.5 py-1 rounded-xl border',
                      chip.tone === 'emerald'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                        : chip.tone === 'sky'
                          ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20'
                          : chip.tone === 'amber'
                            ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                            : 'bg-slate-100/90 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-200/70 dark:border-white/5'
                    )}
                  >
                    {chip.label}: <span className="font-black">{chip.value}</span>
                  </span>
                ))}
              </div>

              {focus.actionLabel && focus.actionTab && (
                <button
                  type="button"
                  onClick={() => {
                    Haptics.light();
                    setWeights(recordCureFeedback(focus.mode, 'engaged'));
                    if (focus.actionTab === 'statistics') {
                      markStatsVisited();
                    }
                    onAction(focus.actionTab!);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 active:scale-95 transition-all cursor-pointer"
                >
                  <span>{focus.actionLabel}</span>
                  <ChevronRight size={12} />
                </button>
              )}
            </div>

            {extraInsights.length > 0 && (
              <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => {
                    Haptics.tick();
                    setShowMore((v) => !v);
                  }}
                  className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <span>
                    {showMore
                      ? (isEn ? 'Hide extra insights' : 'Ukryj pozostałe')
                      : (isEn ? `+${extraInsights.length} more insights` : `+${extraInsights.length} inne obserwacje`)}
                  </span>
                  {showMore ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                </button>

                {showMore && (
                  <div className="mt-2 space-y-2">
                    {extraInsights.map((item) => (
                      <div
                        key={item.mode}
                        className="p-3 rounded-2xl bg-slate-100/85 dark:bg-slate-800/65 border-0 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <div className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900/80 flex items-center justify-center shrink-0 mt-0.5">
                            {MODE_ICON_MAP[item.mode]}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 leading-snug break-words">
                              {item.title}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug break-words">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        {item.actionLabel && item.actionTab && (
                          <button
                            type="button"
                            onClick={() => {
                              Haptics.light();
                              setWeights(recordCureFeedback(item.mode, 'engaged'));
                              if (item.actionTab === 'statistics') {
                                markStatsVisited();
                              }
                              onAction(item.actionTab!);
                            }}
                            className="shrink-0 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 border border-slate-200/70 dark:border-white/10 text-[9px] font-black uppercase tracking-wider cursor-pointer"
                          >
                            {item.actionLabel}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}
