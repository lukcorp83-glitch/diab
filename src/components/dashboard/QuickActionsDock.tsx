import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity,
  Database,
  Syringe,
  Radio,
  LayoutGrid,
  Utensils,
  History,
  BarChart2,
  Dumbbell,
  Pill,
  Camera,
  Cloud,
  Maximize2,
  Plus,
  ChevronDown,
  X,
  Check,
  GripHorizontal,
  Edit3,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { useAppStore } from '../../stores/useAppStore';
import GlikoSenseIcon from '../GlikoSenseIcon';
import BottomSheet from '../common/BottomSheet';

export type QuickActionId =
  | 'glucose'
  | 'database'
  | 'bolus'
  | 'ai'
  | 'devices'
  | 'more'
  | 'meal'
  | 'history'
  | 'chart'
  | 'stats'
  | 'training'
  | 'meds'
  | 'camera'
  | 'integrations';

interface QuickActionDef {
  id: QuickActionId;
  label: string;
  description: string;
  badgeClass: string;
  insulinOnly?: boolean;
  renderIcon: () => React.ReactNode;
}

const STORAGE_KEY = 'gliko_v2_quick_slots_v1';
const TOTAL_SLOTS = 8;

const ACTION_CATALOG: QuickActionDef[] = [
  {
    id: 'glucose',
    label: 'Pomiar',
    description: 'Dodaj ręczny odczyt glukozy',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Activity size={18} />,
  },
  {
    id: 'database',
    label: 'Baza',
    description: 'Przeglądaj produkty i skanuj kody',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Database size={18} />,
  },
  {
    id: 'ai',
    label: 'GlikoSense',
    description: 'Asystent AI i analiza wzorców',
    badgeClass: 'bg-accent-500/15 text-accent-600 dark:text-accent-400',
    renderIcon: () => <GlikoSenseIcon size={18} isAnalyzing={false} />,
  },
  {
    id: 'more',
    label: 'Więcej',
    description: 'Pełne menu i ustawienia aplikacji',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <LayoutGrid size={18} />,
  },
  {
    id: 'devices',
    label: 'Osprzęt',
    description: 'Wymiany sensora, wkłucia i zapasy',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Radio size={18} />,
  },
  {
    id: 'bolus',
    label: 'Bolus',
    description: 'Kalkulator dawek i posiłków',
    badgeClass: 'bg-accent-500/15 text-accent-600 dark:text-accent-400',
    insulinOnly: true,
    renderIcon: () => <Syringe size={18} />,
  },
  {
    id: 'history',
    label: 'Dziennik',
    description: 'Pełna historia wpisów i pomiarów',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <History size={18} />,
  },
  {
    id: 'meal',
    label: 'Talerz',
    description: 'Komponowanie posiłku i makro',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Utensils size={18} />,
  },
  {
    id: 'chart',
    label: 'Wykres',
    description: 'Pełnoekranowy wykres z pętlą i bazą',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Maximize2 size={18} />,
  },
  {
    id: 'stats',
    label: 'Statystyki',
    description: 'Czas w zakresie (TIR) i raporty',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <BarChart2 size={18} />,
  },
  {
    id: 'training',
    label: 'Trening',
    description: 'Kroki i zapis aktywności fizycznej',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Dumbbell size={18} />,
  },
  {
    id: 'meds',
    label: 'Leki',
    description: 'Lista leków i przypomnienia',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Pill size={18} />,
  },
  {
    id: 'camera',
    label: 'Aparat AI',
    description: 'Zdjęcie talerza, menu lub etykiety',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Camera size={18} />,
  },
  {
    id: 'integrations',
    label: 'Połączenia',
    description: 'Nightscout, chmura i klucz AI',
    badgeClass: 'bg-slate-200/75 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200',
    renderIcon: () => <Cloud size={18} />,
  },
];

function getDefaultSlots(isInsulinMode: boolean): (QuickActionId | null)[] {
  return [
    'glucose',
    'database',
    'ai',
    'more',
    'devices',
    isInsulinMode ? 'bolus' : 'history',
    null,
    null,
  ];
}

function loadSavedSlots(isInsulinMode: boolean): (QuickActionId | null)[] {
  const fallback = getDefaultSlots(isInsulinMode);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;
    const validIds = new Set(ACTION_CATALOG.map((a) => a.id));
    const normalized: (QuickActionId | null)[] = Array.from({ length: TOTAL_SLOTS }, (_, i) => {
      const val = parsed[i];
      if (val === null) return null;
      if (typeof val === 'string' && validIds.has(val as QuickActionId)) {
        return val as QuickActionId;
      }
      return fallback[i] ?? null;
    });
    return normalized;
  } catch {
    return fallback;
  }
}

interface QuickActionsDockProps {
  isInsulinMode: boolean;
  setTab: (tab: string) => void;
  onOpenGlucoseModal: () => void;
}

export default function QuickActionsDock({
  isInsulinMode,
  setTab,
  onOpenGlucoseModal,
}: QuickActionsDockProps) {
  const { t } = useTranslation();
  const [slots, setSlots] = useState<(QuickActionId | null)[]>(() => loadSavedSlots(isInsulinMode));
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedSwapIdx, setSelectedSwapIdx] = useState<number | null>(null);
  const [pickerSlotIdx, setPickerSlotIdx] = useState<number | null>(null);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
    } catch {}
  }, [slots]);

  const fixedIds = useMemo(
    () =>
      new Set<QuickActionId>([
        'glucose',
        'database',
        'ai',
        'more',
        'devices',
        isInsulinMode ? 'bolus' : 'history',
      ]),
    [isInsulinMode]
  );

  // Upewnij się, że 6 stałych ikon zawsze pozostaje na swoich miejscach (tylko 2 dodatkowe sloty są zmienne)
  useEffect(() => {
    setSlots((prev) => {
      const missingFixed = Array.from(fixedIds).filter((id) => !prev.includes(id));
      if (missingFixed.length === 0) return prev;
      const next = [...prev];
      for (const fixedId of missingFixed) {
        const emptyIdx = next.findIndex((s) => s === null);
        if (emptyIdx !== -1) {
          next[emptyIdx] = fixedId;
        }
      }
      return next;
    });
  }, [fixedIds]);

  const availableCatalog = useMemo(
    () => ACTION_CATALOG.filter((item) => (isInsulinMode || !item.insulinOnly) && !fixedIds.has(item.id)),
    [isInsulinMode, fixedIds]
  );

  const usedIds = useMemo(
    () => new Set(slots.filter((s): s is QuickActionId => s !== null)),
    [slots]
  );

  const unpinnedCatalog = useMemo(
    () => availableCatalog.filter((item) => !usedIds.has(item.id)),
    [availableCatalog, usedIds]
  );

  const executeAction = (id: QuickActionId) => {
    const store = useAppStore.getState();
    switch (id) {
      case 'glucose':
        onOpenGlucoseModal();
        break;
      case 'database':
        setTab('database');
        break;
      case 'bolus':
        setTab('bolus');
        break;
      case 'ai':
        setTab('ai');
        break;
      case 'devices':
        store.setInitialAction('devices');
        setTab('profile');
        break;
      case 'more':
        store.setProfileCategory(null);
        setTab('profile');
        break;
      case 'meal':
        setTab('meal');
        break;
      case 'history':
        setTab('history');
        break;
      case 'chart':
        setTab('chart');
        break;
      case 'stats':
        store.setInitialAction('stats');
        setTab('profile');
        break;
      case 'training':
        store.setInitialAction('training');
        setTab('profile');
        break;
      case 'meds':
        store.setInitialAction('meds');
        setTab('profile');
        break;
      case 'camera':
        store.setInitialAction('open_camera_vision');
        setTab('meal');
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('open_meal_camera'));
        }, 120);
        break;
      case 'integrations':
        store.setProfileCategory('integrations');
        setTab('profile');
        break;
    }
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = () => {
    longPressTriggeredRef.current = false;
    clearLongPress();
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      Haptics.medium();
      setIsEditing(true);
      setIsExpanded(true);
      setSelectedSwapIdx(null);
    }, 450);
  };

  const handleSlotTap = (idx: number) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }

    const actionId = slots[idx];

    if (isEditing) {
      Haptics.light();
      if (selectedSwapIdx === null) {
        if (actionId === null) {
          setPickerSlotIdx(idx);
        } else {
          setSelectedSwapIdx(idx);
        }
        return;
      }
      if (selectedSwapIdx === idx) {
        setSelectedSwapIdx(null);
        return;
      }
      setSlots((prev) => {
        const next = [...prev];
        const tmp = next[selectedSwapIdx];
        next[selectedSwapIdx] = next[idx];
        next[idx] = tmp;
        return next;
      });
      setSelectedSwapIdx(null);
      return;
    }

    if (actionId === null) {
      Haptics.light();
      setPickerSlotIdx(idx);
      return;
    }

    Haptics.light();
    executeAction(actionId);
  };

  const handleAssignSlot = (actionId: QuickActionId) => {
    if (pickerSlotIdx === null) return;
    Haptics.success();
    setSlots((prev) => {
      const next = [...prev];
      const existingIdx = next.findIndex((id) => id === actionId);
      if (existingIdx !== -1 && existingIdx !== pickerSlotIdx) {
        next[existingIdx] = next[pickerSlotIdx];
      }
      next[pickerSlotIdx] = actionId;
      return next;
    });
    setPickerSlotIdx(null);
  };

  const handleClearSlot = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const currentId = slots[idx];
    if (!currentId || fixedIds.has(currentId)) return;
    Haptics.light();
    setSlots((prev) => {
      const next = [...prev];
      next[idx] = null;
      return next;
    });
    if (selectedSwapIdx === idx) setSelectedSwapIdx(null);
  };

  const renderSlot = (idx: number) => {
    const actionId = slots[idx];
    const def = actionId ? ACTION_CATALOG.find((a) => a.id === actionId) : null;
    const isSwapSelected = isEditing && selectedSwapIdx === idx;

    return (
      <motion.div
        key={`quick-slot-${idx}`}
        layout
        transition={{ type: 'spring', stiffness: 460, damping: 30 }}
        className="relative"
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.91 }}
          onPointerDown={handlePointerDown}
          onPointerUp={clearLongPress}
          onPointerLeave={clearLongPress}
          onPointerCancel={clearLongPress}
          onClick={() => handleSlotTap(idx)}
          className={cn(
            'w-full py-2 px-1 rounded-2xl flex flex-col items-center gap-1.5 cursor-pointer select-none transition-colors min-w-0',
            isSwapSelected
              ? 'bg-accent-500/15 ring-2 ring-accent-500'
              : isEditing
                ? 'bg-slate-200/50 dark:bg-white/[0.06] ring-1 ring-slate-300/60 dark:ring-white/10'
                : 'hover:bg-slate-200/40 dark:hover:bg-white/[0.04]'
          )}
        >
          {def ? (
            <>
              <span className={cn('w-12 h-12 rounded-2xl flex items-center justify-center', def.badgeClass)}>
                {def.renderIcon()}
              </span>
              <span className="text-[11px] font-black dark:text-slate-200 tracking-tight truncate max-w-full">
                {t(`auto.qa_${def.id}_label`, { defaultValue: def.label })}
              </span>
            </>
          ) : (
            <>
              <span className="w-12 h-12 rounded-2xl flex items-center justify-center border-2 border-dashed border-slate-300 dark:border-white/20 text-slate-400 dark:text-slate-500 bg-slate-100/50 dark:bg-white/[0.02]">
                <Plus size={18} />
              </span>
              <span className="text-[10.5px] font-bold text-slate-400 dark:text-slate-500 tracking-tight truncate max-w-full">
                {t('auto.qa_add', { defaultValue: 'Dodaj' })}
              </span>
            </>
          )}
        </motion.button>

        {isEditing && def && !fixedIds.has(def.id) && (
          <button
            type="button"
            onClick={(e) => handleClearSlot(idx, e)}
            aria-label={t('auto.qa_remove_aria', { label: t(`auto.qa_${def.id}_label`, { defaultValue: def.label }), defaultValue: `Usuń ${def.label}` })}
            className="absolute -top-1 -right-0.5 w-5 h-5 rounded-full bg-rose-500 text-white flex items-center justify-center shadow-sm cursor-pointer active:scale-90 transition-transform z-10"
          >
            <X size={11} strokeWidth={3} />
          </button>
        )}
      </motion.div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, delay: 0.04 }}
      className="space-y-1.5 px-1"
    >
      {/* Baner trybu edycji po przytrzymaniu ikony */}
      <AnimatePresence>
        {isEditing && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3 py-2 mb-1 rounded-2xl bg-accent-500/10 border border-accent-500/25">
              <div className="flex items-center gap-2 min-w-0">
                <GripHorizontal size={14} className="text-accent-500 shrink-0" />
                <span className="text-[10.5px] font-bold text-accent-700 dark:text-accent-300 truncate">
                  {selectedSwapIdx !== null
                    ? t('auto.qa_swap_pick_second', { defaultValue: 'Dotknij drugie miejsce, aby zamienić' })
                    : t('auto.qa_swap_pick_two', { defaultValue: 'Dotknij dwie ikony, aby zmienić kolejność' })}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setIsEditing(false);
                  setSelectedSwapIdx(null);
                }}
                className="px-2.5 py-1 rounded-xl bg-accent-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
              >
                <Check size={12} />
                {t('auto.qa_done', { defaultValue: 'Gotowe' })}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Główny rząd 4 ikon */}
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((idx) => renderSlot(idx))}
      </div>

      {/* Rozsuwane w dół menu z kolejnymi 4 miejscami (w tym 2 puste z plusem) */}
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="overflow-hidden"
          >
            <div className="grid grid-cols-4 gap-2 pt-1.5">
              {[4, 5, 6, 7].map((idx) => renderSlot(idx))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dyskretny przycisk rozsuwania / zwijania + Edytuj */}
      <div className="flex items-center justify-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => {
            Haptics.light();
            setIsExpanded((prev) => !prev);
          }}
          className="px-3 py-1 rounded-full bg-slate-200/60 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/10 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
        >
          <span>{isExpanded ? t('auto.qa_collapse', { defaultValue: 'Zwiń' }) : t('auto.qa_more_shortcuts', { defaultValue: 'Więcej skrótów' })}</span>
          <ChevronDown
            size={12}
            className={cn('transition-transform duration-200', isExpanded && 'rotate-180')}
          />
        </button>

        {isExpanded && !isEditing && (
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setIsEditing(true);
              setSelectedSwapIdx(null);
            }}
            className="px-3 py-1 rounded-full bg-accent-500/12 hover:bg-accent-500/20 text-[10px] font-black uppercase tracking-wider text-accent-600 dark:text-accent-400 flex items-center gap-1 cursor-pointer active:scale-95 transition-all"
          >
            <Edit3 size={11} />
            <span>{t('auto.qa_edit', { defaultValue: 'Edytuj' })}</span>
          </button>
        )}
      </div>

      {/* Ładna lista wyboru skrótu dla pustego slotu (+) */}
      <BottomSheet
        isOpen={pickerSlotIdx !== null}
        onClose={() => setPickerSlotIdx(null)}
        zIndexClass="z-[130]"
        maxWidthClass="max-w-md"
        variant="solid"
        noPadding
        className="p-5 space-y-4 max-h-[82vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-accent-500 block">
              {t('auto.qa_personalize', { defaultValue: 'Personalizacja pulpitu' })}
            </span>
            <h4 className="text-lg font-black dark:text-white leading-tight mt-0.5">
              {t('auto.qa_pick_shortcut', { defaultValue: 'Wybierz skrót do dodania' })}
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setPickerSlotIdx(null)}
            className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {unpinnedCatalog.length === 0 ? (
            <div className="p-5 text-center rounded-2xl bg-slate-100/70 dark:bg-white/[0.04] text-xs font-bold text-slate-500 dark:text-slate-400">
              {t('auto.qa_all_pinned', { defaultValue: 'Wszystkie dostępne skróty są już przypięte na pulpicie.' })}
            </div>
          ) : (
            unpinnedCatalog.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleAssignSlot(item.id)}
                className="w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition-all cursor-pointer active:scale-[0.98] bg-white dark:bg-slate-900/80 border-slate-200/80 dark:border-white/10 hover:border-accent-500/50 shadow-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={cn('w-10 h-10 rounded-2xl flex items-center justify-center shrink-0', item.badgeClass)}>
                    {item.renderIcon()}
                  </span>
                  <div className="min-w-0">
                    <span className="text-xs font-black dark:text-white block truncate">
                      {t(`auto.qa_${item.id}_label`, { defaultValue: item.label })}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block truncate">
                      {t(`auto.qa_${item.id}_desc`, { defaultValue: item.description })}
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-xl shrink-0 bg-accent-500/15 text-accent-600 dark:text-accent-400">
                  {t('auto.qa_add', { defaultValue: 'Dodaj' })}
                </span>
              </button>
            ))
          )}
        </div>
      </BottomSheet>
    </motion.div>
  );
}
