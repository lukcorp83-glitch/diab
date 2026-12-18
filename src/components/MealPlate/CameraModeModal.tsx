import React, { useMemo, useState } from 'react';
import BottomSheet from '../common/BottomSheet';
import {
  X,
  Utensils,
  BookOpen,
  Tag,
  Sparkles,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Camera,
  ScanBarcode,
  Clock,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { useMealPlateStore, SavedAiMealScan, AiScanSource } from '../../stores/useMealPlateStore';

interface CameraModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectMode: (mode: 'plate' | 'menu' | 'label' | 'barcode') => void;
  onResumeLastScan?: () => void;
  onResumeScan?: (scan: SavedAiMealScan) => void;
  activeDiet?: string | null;
}

const SOURCE_META: Record<
  AiScanSource,
  {
    labelPl: string;
    labelEn: string;
    pillClass: string;
    iconBgClass: string;
    icon: React.ReactNode;
  }
> = {
  plate: {
    labelPl: 'Posiłek',
    labelEn: 'Meal',
    pillClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    iconBgClass: 'bg-emerald-500/15 text-emerald-500',
    icon: <Utensils size={15} />,
  },
  menu: {
    labelPl: 'Menu',
    labelEn: 'Menu',
    pillClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/25',
    iconBgClass: 'bg-indigo-500/15 text-indigo-500',
    icon: <BookOpen size={15} />,
  },
  label: {
    labelPl: 'Etykieta',
    labelEn: 'Label',
    pillClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25',
    iconBgClass: 'bg-amber-500/15 text-amber-500',
    icon: <Tag size={15} />,
  },
  barcode: {
    labelPl: 'Kod EAN',
    labelEn: 'Barcode',
    pillClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/25',
    iconBgClass: 'bg-sky-500/15 text-sky-500',
    icon: <ScanBarcode size={15} />,
  },
};

export default function CameraModeModal({
  isOpen,
  onClose,
  onSelectMode,
  onResumeLastScan,
  onResumeScan,
  activeDiet,
}: CameraModeModalProps) {
  const { t, i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const lastAiMealScan = useMealPlateStore((state) => state.lastAiMealScan);
  const recentAiScans = useMealPlateStore((state) => state.recentAiScans);

  const [isHistoryExpanded, setIsHistoryExpanded] = useState(false);
  const [activeHistoryTab, setActiveHistoryTab] = useState<'all' | AiScanSource>('all');

  const allScans = useMemo<SavedAiMealScan[]>(() => {
    if (Array.isArray(recentAiScans) && recentAiScans.length > 0) {
      return recentAiScans.slice(0, 10);
    }
    return lastAiMealScan ? [{ ...lastAiMealScan, source: lastAiMealScan.source || 'plate' }] : [];
  }, [recentAiScans, lastAiMealScan]);

  const filteredScans = useMemo(() => {
    if (activeHistoryTab === 'all') return allScans;
    return allScans.filter((s) => (s.source || 'plate') === activeHistoryTab);
  }, [allScans, activeHistoryTab]);

  const visibleScans = isHistoryExpanded ? filteredScans : allScans.slice(0, 1);

  const getScanTitle = (scan: SavedAiMealScan): string => {
    const src = scan.source || 'plate';
    if (src === 'menu') {
      return (
        scan.result?.restaurantType ||
        t('camera.mode_menu_title', { defaultValue: 'Menu restauracji' })
      );
    }
    if (src === 'label' || src === 'barcode') {
      return (
        (isEn ? scan.result?.nameEn : scan.result?.namePl) ||
        scan.result?.name ||
        t('auto.produkt', { defaultValue: 'Produkt' })
      );
    }
    return (
      scan.result?.mealName ||
      t('auto.posilek_ai', { defaultValue: 'Danie z aparatu' })
    );
  };

  const getScanSummary = (scan: SavedAiMealScan): string => {
    const src = scan.source || 'plate';
    if (src === 'menu') {
      const count = scan.result?.menuItems?.length || 0;
      return isEn ? `${count} dishes detected` : `${count} rozpoznanych dań`;
    }
    if (src === 'label' || src === 'barcode') {
      const carbs = Number(scan.result?.carbs || 0);
      return `${carbs}g W / 100g`;
    }
    return scan.result?.ingredients?.length
      ? `${scan.result.ingredients.length} ${t('camera.ingredients_count', { defaultValue: 'składników' })}`
      : `${scan.result?.carbs || 0}g W`;
  };

  const handleResume = (scan: SavedAiMealScan) => {
    Haptics.success();
    onClose();
    if (onResumeScan) {
      onResumeScan(scan);
    } else if ((scan.source || 'plate') === 'plate') {
      onResumeLastScan?.();
    }
  };

  const modes = [
    {
      id: 'plate' as const,
      title: t('camera.mode_plate_title', { defaultValue: 'Danie na talerzu' }),
      subtitle: t('camera.mode_plate_desc', {
        defaultValue: 'Zrób zdjęcie gotowej potrawy – AI rozpozna składniki, oszacuje wagę i wyliczy makroskładniki.',
      }),
      icon: <Utensils size={24} className="text-emerald-500" />,
      badge: t('camera.mode_plate_badge', { defaultValue: 'Gotowy posiłek' }),
      color: 'border-emerald-500/30 hover:border-emerald-500 bg-emerald-500/5 dark:bg-emerald-500/10',
    },
    {
      id: 'menu' as const,
      title: t('camera.mode_menu_title', { defaultValue: 'Karta dań i Menu restauracji' }),
      subtitle: t('camera.mode_menu_desc', {
        defaultValue: activeDiet
          ? `Zrób zdjęcie menu w restauracji – AI przeanalizuje pozycje, profil wchłaniania, zgodność z Twoją dietą (${activeDiet}) i szacowane węglowodany.`
          : 'Zrób zdjęcie menu w restauracji – AI przeanalizuje pozycje, profil wchłaniania i szacowane węglowodany.',
      }),
      icon: <BookOpen size={24} className="text-indigo-500" />,
      badge: t('camera.mode_menu_badge', { defaultValue: 'Restauracja i Dieta' }),
      color: 'border-indigo-500/30 hover:border-indigo-500 bg-indigo-500/5 dark:bg-indigo-500/10',
      highlight: true,
    },
    {
      id: 'label' as const,
      title: t('camera.mode_label_title', { defaultValue: 'Etykieta wartości odżywczych' }),
      subtitle: t('camera.mode_label_desc', {
        defaultValue: 'Zrób zdjęcie tabeli makroskładników z opakowania produktu, aby odczytać dane na 100g.',
      }),
      icon: <Tag size={24} className="text-amber-500" />,
      badge: t('camera.mode_label_badge', { defaultValue: 'Tabela z opakowania' }),
      color: 'border-amber-500/30 hover:border-amber-500 bg-amber-500/5 dark:bg-amber-500/10',
    },
    {
      id: 'barcode' as const,
      title: t('camera.mode_barcode_title', { defaultValue: 'Kod kreskowy produktu' }),
      subtitle: t('camera.mode_barcode_desc', {
        defaultValue: 'Zeskanuj kod kreskowy z opakowania, aby pobrać dane z bazy offline lub OpenFoodFacts.',
      }),
      icon: <ScanBarcode size={24} className="text-sky-500" />,
      badge: t('camera.mode_barcode_badge', { defaultValue: 'Skaner EAN' }),
      color: 'border-sky-500/30 hover:border-sky-500 bg-sky-500/5 dark:bg-sky-500/10',
    },
  ];

  const tabs: Array<{ id: 'all' | AiScanSource; label: string; icon?: React.ReactNode; activeClass: string }> = [
    {
      id: 'all',
      label: isEn ? `All (${allScans.length})` : `Wszystkie (${allScans.length})`,
      activeClass: 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent',
    },
    {
      id: 'plate',
      label: isEn ? 'Meals' : 'Posiłki',
      icon: <Utensils size={11} />,
      activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    {
      id: 'menu',
      label: 'Menu',
      icon: <BookOpen size={11} />,
      activeClass: 'bg-indigo-600 text-white border-indigo-600',
    },
    {
      id: 'label',
      label: isEn ? 'Labels' : 'Etykiety',
      icon: <Tag size={11} />,
      activeClass: 'bg-amber-500 text-white border-amber-500',
    },
    {
      id: 'barcode',
      label: isEn ? 'Codes' : 'Kody',
      icon: <ScanBarcode size={11} />,
      activeClass: 'bg-sky-600 text-white border-sky-600',
    },
  ];

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      zIndexClass="z-50"
      maxWidthClass="max-w-lg"
      variant="solid"
      noPadding
      className="p-6 space-y-4 max-h-[90vh] overflow-y-auto"
    >
      {/* Nagłówek */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-500">
            <Camera size={22} />
          </div>
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight">
              {t('camera.modal_title', { defaultValue: 'Wybierz tryb aparatu AI' })}
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('camera.modal_subtitle', { defaultValue: 'Wybierz co chcesz zeskanować' })}
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            Haptics.light();
            onClose();
          }}
          className="p-2 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 bg-slate-100 dark:bg-slate-800 transition-all active:scale-95 cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      {/* Rozwijana pamięć ostatnich 10 skanów z ozdobnymi zakładkami */}
      {allScans.length > 0 && (
        <div className="p-3.5 rounded-3xl bg-indigo-500/8 dark:bg-indigo-500/12 border-2 border-indigo-500/25 space-y-2.5">
          <button
            type="button"
            onClick={() => {
              Haptics.tick();
              setIsHistoryExpanded((v) => !v);
            }}
            className="w-full flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-indigo-500 animate-pulse" />
              <span className="text-xs font-black text-indigo-950 dark:text-indigo-200 uppercase tracking-wide">
                {t('camera.recent_scans_title', { defaultValue: 'Ostatnie skany' })} ({allScans.length}/10)
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-[10px] font-black text-indigo-600 dark:text-indigo-300 bg-indigo-500/15 px-2.5 py-1 rounded-full">
              <span>
                {isHistoryExpanded
                  ? t('common.collapse', { defaultValue: 'Zwiń' })
                  : t('common.expand', { defaultValue: 'Rozwiń' })}
              </span>
              {isHistoryExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </span>
          </button>

          {/* Ozdobne zakładki filtrów po rozwinięciu */}
          {isHistoryExpanded && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {tabs.map((tab) => {
                const isActive = activeHistoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      Haptics.tick();
                      setActiveHistoryTab(tab.id);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[10px] font-black border flex items-center gap-1 shrink-0 transition-all cursor-pointer',
                      isActive
                        ? tab.activeClass
                        : 'bg-white/80 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/70 hover:bg-white'
                    )}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Lista skanów (1 przy zwinięciu, do 10 przy rozwinięciu) */}
          <div className={cn('space-y-2', isHistoryExpanded && 'max-h-[240px] overflow-y-auto pr-0.5')}>
            {visibleScans.length === 0 ? (
              <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 py-3 font-medium">
                {isEn ? 'No saved scans in this category yet.' : 'Brak zapisanych skanów w tej zakładce.'}
              </p>
            ) : (
              visibleScans.map((scan, idx) => {
                const src = scan.source || 'plate';
                const meta = SOURCE_META[src];
                const timeStr = scan.timestamp
                  ? new Date(scan.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                  : '';
                return (
                  <div
                    key={scan.id || `${scan.timestamp}_${idx}`}
                    className="flex items-center justify-between gap-2.5 p-2 rounded-2xl bg-white/75 dark:bg-slate-900/70 border border-slate-200/60 dark:border-white/5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {scan.photo ? (
                        <img
                          src={scan.photo}
                          alt="Skan"
                          className="w-10 h-10 rounded-xl object-cover shrink-0 border border-indigo-500/20 shadow-sm"
                        />
                      ) : (
                        <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center shrink-0', meta.iconBgClass)}>
                          {meta.icon}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={cn('text-[9px] font-black uppercase px-1.5 py-0.5 rounded-md border', meta.pillClass)}>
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
                          {getScanTitle(scan)}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {getScanSummary(scan)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleResume(scan)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-[10px] uppercase tracking-wider shadow-sm active:scale-95 transition-all shrink-0 cursor-pointer flex items-center gap-1 font-display"
                    >
                      <span>{t('camera.resume_btn', { defaultValue: 'Wznów' })}</span>
                      <ChevronRight size={12} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Lista 4 trybów skanera */}
      <div className="space-y-3">
        {modes.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => {
              Haptics.selection();
              onSelectMode(mode.id);
            }}
            className={cn(
              'w-full text-left p-4 rounded-3xl border-2 transition-all flex items-center justify-between group active:scale-[0.98] cursor-pointer',
              mode.color,
              mode.highlight && 'ring-2 ring-indigo-500/20'
            )}
          >
            <div className="flex items-start gap-3.5 pr-2">
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-800 shadow-sm shrink-0 mt-0.5">
                {mode.icon}
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-black text-slate-900 dark:text-white leading-tight">
                    {mode.title}
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    {mode.badge}
                  </span>
                </div>
                <p className="text-xs font-normal text-slate-600 dark:text-slate-400 leading-relaxed">
                  {mode.subtitle}
                </p>
              </div>
            </div>
            <div className="shrink-0 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-1 transition-all">
              <ChevronRight size={20} />
            </div>
          </button>
        ))}
      </div>

      {/* Stopka z poradą oraz informacją o wartościach poglądowych */}
      <div className="text-center pt-1 space-y-1">
        <span className="text-[11px] font-medium text-slate-400 block">
          💡 {t('camera.hint_footer', { defaultValue: 'AI dopasuje szacunki do Twoich indywidualnych ustawień i aktywnej diety.' })}
        </span>
        <span className="text-[10px] text-slate-400/80 block">
          ⚠️ {t('camera.approximate_note', { defaultValue: 'Wszystkie dane generowane ze zdjęć mają charakter wyłącznie poglądowy.' })}
        </span>
      </div>
    </BottomSheet>
  );
}
