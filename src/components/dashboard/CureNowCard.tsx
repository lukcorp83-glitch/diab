import React, { useMemo, useState } from 'react';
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
  ChevronRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LogEntry, UserSettings } from '../../types';
import {
  computeCureFocus,
  CureFocusMode,
  loadCureWeights,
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
  weekly_trend: <TrendingUp size={15} className="text-emerald-500" />,
  review_14d: <BarChart2 size={15} className="text-indigo-500" />,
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
  const [collapsed, setCollapsed] = useState(false);
  const [weights, setWeights] = useState(() => loadCureWeights());

  const focus = useMemo(
    () =>
      computeCureFocus({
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
        lastStatsVisitMs: getLastStatsVisitMs(),
      }),
    [logs, settings, currentGlucose, trendText, iob, cob, lang, sensorRemainingMs, infusionRemainingMs, weights]
  );

  const isCalm = focus.mode === 'calm';
  const isAttention = focus.priority === 'attention';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.12 }}
      className={cn(
        'rounded-3xl border transition-all',
        isAttention
          ? 'bg-amber-500/8 dark:bg-amber-500/10 border-amber-500/25'
          : isCalm
            ? 'bg-white/75 dark:bg-slate-900/55 border-slate-200/70 dark:border-white/[0.06]'
            : 'bg-white/90 dark:bg-slate-900/75 border-slate-200/80 dark:border-white/[0.08]',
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
              <h4 className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate">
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
          </div>
        )}
      </div>
    </motion.div>
  );
}
