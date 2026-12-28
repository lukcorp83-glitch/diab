import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  ChevronDown,
  ChevronUp,
  Clock,
  X,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import {
  useMealPlateStore,
  SavedAiMealScan,
  AiScanSource,
} from '../../stores/useMealPlateStore';
import {
  AI_SCAN_SOURCE_META,
  getAiScanSummary,
  getAiScanTitle,
  mergeRecentScans,
} from './aiScanHelpers';

interface RecentAiScansBannerProps {
  onResumeScan: (scan: SavedAiMealScan) => void;
  forceExpanded?: boolean;
  hideHeader?: boolean;
}

export default function RecentAiScansBanner({
  onResumeScan,
  forceExpanded = false,
  hideHeader = false,
}: RecentAiScansBannerProps) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en') ?? false;

  const lastAiMealScan = useMealPlateStore((state) => state.lastAiMealScan);
  const recentAiScans = useMealPlateStore((state) => state.recentAiScans);
  const removeRecentAiScan = useMealPlateStore(
    (state) => state.removeRecentAiScan,
  );
  const clearRecentAiScans = useMealPlateStore(
    (state) => state.clearRecentAiScans,
  );

  const [isExpanded, setIsExpanded] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | AiScanSource>('all');
  const touchStartYRef = React.useRef<number | null>(null);

  const allScans = useMemo(
    () => mergeRecentScans(recentAiScans, lastAiMealScan),
    [recentAiScans, lastAiMealScan],
  );

  const availableSources = useMemo(() => {
    const set = new Set<AiScanSource>();
    allScans.forEach((s) => set.add(s.source || 'plate'));
    return set;
  }, [allScans]);

  const filteredScans = useMemo(() => {
    if (activeFilter === 'all') return allScans;
    return allScans.filter((s) => (s.source || 'plate') === activeFilter);
  }, [allScans, activeFilter]);

  if (allScans.length === 0) return null;

  const latestScan = allScans[0];
  const latestSrc = latestScan.source || 'plate';
  const latestMeta = AI_SCAN_SOURCE_META[latestSrc];
  const latestTime = latestScan.timestamp
    ? new Date(latestScan.timestamp).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const handleDismissScan = (scan: SavedAiMealScan) => {
    Haptics.warning();
    const key = scan.id || scan.timestamp;
    if (key !== undefined) {
      removeRecentAiScan(key);
    } else {
      clearRecentAiScans();
    }
  };

  const renderThumbnail = (scan: SavedAiMealScan, sizeClass = 'w-12 h-12 rounded-2xl') => {
    const src = scan.source || 'plate';
    const meta = AI_SCAN_SOURCE_META[src];
    if (scan.photo) {
      return (
        <div
          className={cn(
            'relative overflow-hidden shrink-0 shadow-xs bg-slate-900',
            sizeClass,
          )}
        >
          <img
            src={scan.photo}
            alt={getAiScanTitle(scan, t, isEn)}
            className="w-full h-full object-cover"
          />
        </div>
      );
    }
    return (
      <div
        className={cn(
          'flex items-center justify-center shrink-0',
          sizeClass,
          meta.iconBgClass,
        )}
      >
        {meta.icon}
      </div>
    );
  };

  const expanded = forceExpanded || isExpanded;

  return (
    <div className={cn(
      hideHeader ? "rounded-[2rem]" : "mx-2 mb-3 rounded-3xl",
      "bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/5 shadow-xs overflow-hidden"
    )}>
      {/* Główny wiersz: najnowszy skan (obsługuje gest przesunięcia w dół/w górę) */}
      {!hideHeader && (
      <>
      <div
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (allScans.length <= 1 || touchStartYRef.current === null) return;
          const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
          const deltaY = endY - touchStartYRef.current;
          touchStartYRef.current = null;
          if (deltaY > 36 && !isExpanded) {
            Haptics.tick();
            setIsExpanded(true);
          } else if (deltaY < -36 && isExpanded) {
            Haptics.tick();
            setIsExpanded(false);
          }
        }}
        className="p-3.5 sm:p-4 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          {renderThumbnail(latestScan)}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                {t('camera.last_scan_badge', {
                  defaultValue: 'Ostatni skan z aparatu',
                })}
              </span>
              {latestSrc !== 'plate' && (
                <span
                  className={cn(
                    'text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md border',
                    latestMeta.pillClass,
                  )}
                >
                  {isEn ? latestMeta.labelEn : latestMeta.labelPl}
                </span>
              )}
              {latestTime && (
                <span className="text-[10px] text-slate-400 font-bold inline-flex items-center gap-0.5">
                  <Clock size={10} />
                  {latestTime}
                </span>
              )}
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold hidden sm:inline">
                •{' '}
                {t('camera.approximate_badge', {
                  defaultValue: 'Wartość poglądowa',
                })}
              </span>
            </div>
            <h4 className="text-sm font-black text-slate-900 dark:text-white truncate mt-0.5">
              {getAiScanTitle(latestScan, t, isEn)}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {getAiScanSummary(latestScan, t, isEn, true)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              onResumeScan(latestScan);
            }}
            className="px-3.5 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[11px] uppercase tracking-wider flex items-center gap-1 shadow-sm active:scale-95 transition-all cursor-pointer font-display"
            title={t('camera.view_edit_tooltip', {
              defaultValue: 'Otwórz i edytuj ten posiłek',
            })}
          >
            <Sparkles size={13} />
            <span>
              {t('camera.view_edit_btn', { defaultValue: 'Otwórz' })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleDismissScan(latestScan)}
            className="p-2 rounded-2xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
            title={t('camera.dismiss_scan_tooltip', {
              defaultValue: 'Odrzuć ten skan',
            })}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Dedykowany dolny uchwyt rozsuwania w dół (zamiast przycisku wciśniętego między akcje) */}
      {allScans.length > 1 && (
        <button
          type="button"
          onClick={() => {
            Haptics.tick();
            setIsExpanded((v) => !v);
          }}
          aria-expanded={isExpanded}
          className="w-full py-1.5 px-3 border-t border-indigo-500/10 bg-white/40 dark:bg-slate-900/35 hover:bg-white/70 dark:hover:bg-slate-900/60 flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-300 transition-colors cursor-pointer"
        >
          <span>
            {isExpanded
              ? t('camera.hide_more_scans', { defaultValue: 'Zwiń listę zdjęć' })
              : t('camera.show_more_scans_bottom', {
                  count: allScans.length - 1,
                  defaultValue: `Przesuń w dół lub kliknij (${allScans.length - 1} więcej)`,
                })}
          </span>
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      )}
      </>
      )}

      {/* Rozwijana lista pozostałych skanów */}
      <AnimatePresence initial={false}>
        {expanded && (allScans.length > 1 || forceExpanded) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-indigo-500/10"
          >
            <div className="px-3.5 sm:px-4 pt-2.5 pb-3.5 space-y-2.5">
              {/* Pasek filtrów + Wyczyść wszystkie */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                {availableSources.size > 1 ? (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        Haptics.tick();
                        setActiveFilter('all');
                      }}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[10px] font-black border shrink-0 transition-all cursor-pointer',
                        activeFilter === 'all'
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                          : 'bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70',
                      )}
                    >
                      {isEn
                        ? `All (${allScans.length})`
                        : `Wszystkie (${allScans.length})`}
                    </button>
                    {(['plate', 'menu', 'label', 'barcode'] as AiScanSource[])
                      .filter((src) => availableSources.has(src))
                      .map((src) => {
                        const meta = AI_SCAN_SOURCE_META[src];
                        const isActive = activeFilter === src;
                        return (
                          <button
                            key={src}
                            type="button"
                            onClick={() => {
                              Haptics.tick();
                              setActiveFilter(src);
                            }}
                            className={cn(
                              'px-2.5 py-1 rounded-full text-[10px] font-black border flex items-center gap-1 shrink-0 transition-all cursor-pointer',
                              isActive
                                ? 'bg-indigo-600 text-white border-indigo-600'
                                : 'bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70',
                            )}
                          >
                            {meta.icon}
                            <span>{isEn ? meta.labelEn : meta.labelPl}</span>
                          </button>
                        );
                      })}
                  </div>
                ) : (
                  <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700/80 dark:text-indigo-300/80">
                    {t('camera.recent_scans_title', {
                      defaultValue: 'Ostatnie skany',
                    })}{' '}
                    ({allScans.length}/10)
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => {
                    Haptics.warning();
                    clearRecentAiScans();
                    setIsExpanded(false);
                  }}
                  className="text-[10px] font-bold text-slate-500 hover:text-rose-500 dark:text-slate-400 inline-flex items-center gap-1 transition-colors cursor-pointer ml-auto"
                >
                  <Trash2 size={11} />
                  <span>
                    {t('camera.clear_all_scans', {
                      defaultValue: 'Wyczyść wszystkie',
                    })}
                  </span>
                </button>
              </div>

              {/* Lista pozycji */}
              <div className="space-y-1.5 max-h-[260px] overflow-y-auto pr-0.5">
                {filteredScans.map((scan, idx) => {
                  const src = scan.source || 'plate';
                  const meta = AI_SCAN_SOURCE_META[src];
                  const timeStr = scan.timestamp
                    ? new Date(scan.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <div
                      key={scan.id || `${scan.timestamp}_${idx}`}
                      className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-white/80 dark:bg-slate-900/70"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderThumbnail(scan, 'w-10 h-10 rounded-xl')}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                'text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md border',
                                meta.pillClass,
                              )}
                            >
                              {isEn ? meta.labelEn : meta.labelPl}
                            </span>
                            {timeStr && (
                              <span className="text-[9px] text-slate-400 font-bold inline-flex items-center gap-0.5">
                                <Clock size={9} />
                                {timeStr}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate mt-0.5">
                            {getAiScanTitle(scan, t, isEn)}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {getAiScanSummary(scan, t, isEn, true)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            Haptics.light();
                            onResumeScan(scan);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-[10px] uppercase tracking-wider shadow-xs active:scale-95 transition-all cursor-pointer font-display"
                        >
                          {t('camera.view_edit_btn', { defaultValue: 'Otwórz' })}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDismissScan(scan)}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all cursor-pointer"
                          title={t('camera.dismiss_scan_tooltip', {
                            defaultValue: 'Odrzuć ten skan',
                          })}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
