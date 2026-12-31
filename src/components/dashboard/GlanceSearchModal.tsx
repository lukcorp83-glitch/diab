import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  X,
  Home,
  Utensils,
  History,
  Salad,
  Activity,
  Brain,
  BookOpen,
  Bell,
  Signal,
  Box,
  BarChart2,
  Pill,
  Globe,
  Smartphone,
  Palette,
  Shield,
  Plane,
  User,
  Droplets,
  Sparkles,
  ChevronRight,
  SearchX,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { CURE_SPRING_SOFT, CURE_EASE } from '../../lib/cureMotion';
import { AppSearchItem, searchAppIndex } from '../../lib/appSearchIndex';
import { useAppStore } from '../../stores/useAppStore';

interface GlanceSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  setTab: (tab: string) => void;
}

const ITEM_ICON_MAP: Record<AppSearchItem['icon'], React.ReactNode> = {
  home: <Home size={16} />,
  utensils: <Utensils size={16} />,
  search: <Search size={16} />,
  history: <History size={16} />,
  diet: <Salad size={16} />,
  chart: <Activity size={16} />,
  brain: <Brain size={16} />,
  book: <BookOpen size={16} />,
  bell: <Bell size={16} />,
  signal: <Signal size={16} />,
  box: <Box size={16} />,
  bar: <BarChart2 size={16} />,
  pill: <Pill size={16} />,
  globe: <Globe size={16} />,
  smartphone: <Smartphone size={16} />,
  palette: <Palette size={16} />,
  shield: <Shield size={16} />,
  plane: <Plane size={16} />,
  activity: <Activity size={16} />,
  user: <User size={16} />,
  droplets: <Droplets size={16} />,
  sparkles: <Sparkles size={16} />,
};

export default function GlanceSearchModal({ isOpen, onClose, setTab }: GlanceSearchModalProps) {
  const { t, i18n } = useTranslation();
  const isPl = (i18n.language || 'pl').startsWith('pl');
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      const timer = setTimeout(() => inputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [isOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const results = useMemo(() => searchAppIndex(query, isPl), [query, isPl]);

  const handleSelect = (item: AppSearchItem) => {
    Haptics.light();
    if (item.devicesSubTab) {
      try {
        sessionStorage.setItem('gliko_devices_subtab', item.devicesSubTab);
      } catch {}
    }
    if (item.profileCategory) {
      useAppStore.getState().setProfileCategory(item.profileCategory);
      useAppStore.getState().setInitialAction(item.profileCategory);
      window.dispatchEvent(new CustomEvent('openProfileCategory', { detail: item.profileCategory }));
    }
    setTab(item.tab);
    onClose();
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="glance-search-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.2, ease: CURE_EASE } }}
          exit={{ opacity: 0, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
          onClick={onClose}
          className="fixed inset-0 pt-safe pb-safe z-[10050] flex items-start justify-center p-3 sm:p-6 pt-14 sm:pt-20 bg-slate-950/55 backdrop-blur-md"
        >
          <motion.div
            key="glance-search-panel"
            initial={{ opacity: 0, y: -18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: CURE_SPRING_SOFT }}
            exit={{ opacity: 0, y: -14, scale: 0.96, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white/95 dark:bg-slate-900/95 rounded-[2rem] shadow-2xl border-0 overflow-hidden flex flex-col max-h-[75vh]"
          >
            {/* Pasek wyszukiwania */}
            <div className="p-3.5 sm:p-4 flex items-center gap-2.5 bg-slate-100/80 dark:bg-slate-800/60 shrink-0">
              <div className="w-9 h-9 rounded-full bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Search size={17} />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('glance_search.placeholder', { defaultValue: 'Szukaj funkcji lub ustawień...' })}
                className="flex-1 min-w-0 bg-transparent outline-none text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('glance_search.clear', { defaultValue: 'Wyczyść' })}
                  className="w-8 h-8 rounded-full bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all active:scale-90 cursor-pointer shrink-0"
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label={t('auto.zamknij', { defaultValue: 'Zamknij' })}
                className="px-3 h-8 rounded-full bg-slate-200/80 dark:bg-slate-700/80 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
              >
                {t('auto.zamknij', { defaultValue: 'Zamknij' })}
              </button>
            </div>

            {/* Nagłówek listy */}
            <div className="px-5 pt-3 pb-1 flex items-center justify-between shrink-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-500">
                {query.trim()
                  ? t('glance_search.results_count', { count: results.length, defaultValue: `Wyniki (${results.length})` })
                  : t('glance_search.popular_title', { defaultValue: 'Popularne miejsca' })}
              </span>
            </div>

            {/* Lista wyników z animacją Gliko UI 2.1 */}
            <div className="flex-1 overflow-y-auto custom-scrollbar px-3.5 pb-4 pt-1.5 space-y-1.5">
              {results.length === 0 ? (
                <motion.div
                  key="no-results"
                  initial={{ opacity: 0, scale: 0.96, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ duration: 0.28, ease: CURE_EASE }}
                  className="flex flex-col items-center justify-center py-10 px-6 text-center rounded-[1.5rem] bg-slate-100/70 dark:bg-slate-800/40"
                >
                  <div className="w-12 h-12 rounded-2xl bg-slate-200/80 dark:bg-slate-700/70 text-slate-400 flex items-center justify-center mb-2.5">
                    <SearchX size={22} />
                  </div>
                  <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    {t('glance_search.no_results', { defaultValue: 'Brak wyników' })}
                  </p>
                  <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 mt-1">
                    {t('glance_search.no_results_hint', { defaultValue: 'Spróbuj innego słowa, np. motyw, wykres, wkłucie lub Nightscout.' })}
                  </p>
                </motion.div>
              ) : (
                results.map((item, idx) => (
                  <motion.div
                    key={`${query.trim()}-${item.id}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleSelect(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelect(item);
                      }
                    }}
                    initial={{ opacity: 0, x: idx % 2 === 0 ? -10 : 10, y: 6 }}
                    animate={{ opacity: 1, x: 0, y: 0 }}
                    transition={{
                      delay: Math.min(idx, 8) * 0.04,
                      duration: 0.34,
                      ease: CURE_EASE,
                    }}
                    className="w-full p-3 rounded-[1.4rem] bg-slate-100/75 dark:bg-slate-800/50 hover:bg-slate-200/75 dark:hover:bg-slate-800 transition-colors flex items-center gap-3 cursor-pointer active:scale-[0.985] group"
                  >
                    <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', item.accentClass)}>
                      {ITEM_ICON_MAP[item.icon]}
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-xs font-black text-slate-900 dark:text-white leading-tight truncate">
                        {isPl ? item.titlePl : item.titleEn}
                      </p>
                      <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 leading-snug truncate mt-0.5">
                        {isPl ? item.subPl : item.subEn}
                      </p>
                    </div>
                    <ChevronRight size={15} className="text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </motion.div>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
