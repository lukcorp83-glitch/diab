import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Pill, CheckCircle2, Check, Clock, Package, Syringe, Droplets, Wind, X, ChevronDown, ChevronUp } from 'lucide-react';
import BottomSheet from './common/BottomSheet';
import { Medication } from '../types';
import { cn, getEffectiveUid } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { useTranslation } from "react-i18next";
import { useAuthStore } from '../stores/useAuthStore';
import { useQueryClient } from '@tanstack/react-query';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { toast } from 'react-hot-toast';
import { useBackButton } from '../hooks/useBackButton';
import { recordMedicationTaken } from '../lib/medicationManager';

interface MedicationsWidgetProps {
  medications: Medication[];
  size: string;
  borderless?: boolean;
}

const PILL_THEMES = [
  {
    iconBg: "bg-teal-500/15 text-teal-600 dark:text-teal-400 dark:bg-teal-500/20",
    doseBg: "bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-500/20",
    timeBg: "bg-teal-500/5 text-teal-600 dark:text-teal-400",
    borderActive: "border-teal-400 dark:border-teal-600 bg-teal-50/70 dark:bg-teal-950/30",
  },
  {
    iconBg: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 dark:bg-indigo-500/20",
    doseBg: "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/20",
    timeBg: "bg-indigo-500/5 text-indigo-600 dark:text-indigo-400",
    borderActive: "border-indigo-400 dark:border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/30",
  },
  {
    iconBg: "bg-purple-500/15 text-purple-600 dark:text-purple-400 dark:bg-purple-500/20",
    doseBg: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
    timeBg: "bg-purple-500/5 text-purple-600 dark:text-purple-400",
    borderActive: "border-purple-400 dark:border-purple-600 bg-purple-50/70 dark:bg-purple-950/30",
  },
  {
    iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400 dark:bg-amber-500/20",
    doseBg: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
    timeBg: "bg-amber-500/5 text-amber-600 dark:text-amber-400",
    borderActive: "border-amber-400 dark:border-amber-600 bg-amber-50/70 dark:bg-amber-950/30",
  },
  {
    iconBg: "bg-sky-500/15 text-sky-600 dark:text-sky-400 dark:bg-sky-500/20",
    doseBg: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
    timeBg: "bg-sky-500/5 text-sky-600 dark:text-sky-400",
    borderActive: "border-sky-400 dark:border-sky-600 bg-sky-50/70 dark:bg-sky-950/30",
  },
  {
    iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400 dark:bg-rose-500/20",
    doseBg: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
    timeBg: "bg-rose-500/5 text-rose-600 dark:text-rose-400",
    borderActive: "border-rose-400 dark:border-rose-600 bg-rose-50/70 dark:bg-rose-950/30",
  },
];

const getMedicationIcon = (name: string = '', dosage: string = '') => {
  const text = `${name} ${dosage}`.toLowerCase();
  if (text.includes('inj') || text.includes('zastrzyk') || text.includes('ozempic') || text.includes('trulicity') || text.includes('saxenda') || text.includes('mounjaro') || text.includes('victoza') || text.includes('pen') || text.includes('ampułk')) {
    return Syringe;
  }
  if (text.includes('kropl') || text.includes('drop') || text.includes('syrop') || text.includes('płyn') || text.includes('liquid') || text.includes('zawiesin')) {
    return Droplets;
  }
  if (text.includes('spray') || text.includes('aerozol') || text.includes('inhal') || text.includes('wziew')) {
    return Wind;
  }
  if (text.includes('saszetk') || text.includes('proszek') || text.includes('sachet')) {
    return Package;
  }
  return Pill;
};

export default function MedicationsWidget({ medications, size, borderless = false }: MedicationsWidgetProps) {
  const { t } = useTranslation();
  const user = useAuthStore(state => state.user);
  const queryClient = useQueryClient();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [takenMeds, setTakenMeds] = useState<Record<string, string>>({}); // id -> iso date
  const [confirmingMed, setConfirmingMed] = useState<Medication | null>(null);
  const [confirmingGroup, setConfirmingGroup] = useState<{ time: string; meds: Medication[] } | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const touchStartYRef = useRef<number | null>(null);

  // Obsługa systemowego przycisku Wstecz
  useBackButton(!!confirmingMed || !!confirmingGroup, () => {
    setConfirmingMed(null);
    setConfirmingGroup(null);
  });

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('glikosense_taken_meds');
    if (saved) {
      try {
        setTakenMeds(JSON.parse(saved));
      } catch(e) {}
    }

    const handleMedTakenEvent = (e: any) => {
      const detail = e.detail;
      if (detail?.medicationId) {
        setTakenMeds(prev => ({
          ...prev,
          [detail.medicationId]: detail.date || new Date().toISOString().split('T')[0]
        }));
        queryClient.invalidateQueries({ queryKey: ['userSettings'] });
      }
    };

    window.addEventListener('medication-taken', handleMedTakenEvent);
    return () => window.removeEventListener('medication-taken', handleMedTakenEvent);
  }, [queryClient]);

  const markTaken = async (med: Medication) => {
    await recordMedicationTaken(med.id, med.pillsPerDose || 1);
    queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
  };

  const markGroupTaken = async (meds: Medication[]) => {
    for (const med of meds) {
      await recordMedicationTaken(med.id, med.pillsPerDose || 1);
    }
    queryClient.invalidateQueries({ queryKey: ['userSettings', getEffectiveUid(user)] });
  };

  const activeMeds = useMemo(() => medications.filter(m => m.active), [medications]);
  const isCompact = size === '1x1';
  const todayStr = new Date().toISOString().split('T')[0];

  const { pendingEntries, takenEntries, hourCounts } = useMemo(() => {
    const nowMins = currentTime.getHours() * 60 + currentTime.getMinutes();

    const toMins = (timeStr?: string) => {
      if (!timeStr || !timeStr.includes(':')) return 9999;
      const [h, m] = timeStr.split(':').map(Number);
      return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 9999;
    };

    const enriched = activeMeds.map((med, origIndex) => {
      const isTakenToday = takenMeds[med.id] === todayStr || med.lastTakenDate === todayStr;
      let isTimeNow = false;
      let primaryTime = '';
      let primaryMins = 9999;

      if (Array.isArray(med.reminders) && med.reminders.length > 0) {
        const sortedReminders = [...med.reminders].sort((a, b) => toMins(a) - toMins(b));
        primaryTime = sortedReminders[0] || '';
        primaryMins = toMins(primaryTime);
        isTimeNow = sortedReminders.some((r) => {
          const diff = nowMins - toMins(r);
          return diff >= -30 && diff <= 60;
        });
      }

      return { med, origIndex, isTakenToday, isTimeNow, primaryTime, primaryMins };
    });

    const pending = enriched
      .filter((e) => !e.isTakenToday)
      .sort((a, b) => {
        if (a.isTimeNow !== b.isTimeNow) return a.isTimeNow ? -1 : 1;
        if (a.primaryMins !== b.primaryMins) return a.primaryMins - b.primaryMins;
        return a.origIndex - b.origIndex;
      });

    const taken = enriched
      .filter((e) => e.isTakenToday)
      .sort((a, b) => a.primaryMins - b.primaryMins || a.origIndex - b.origIndex);

    const counts: Record<string, number> = {};
    pending.forEach((e) => {
      if (e.primaryTime) {
        counts[e.primaryTime] = (counts[e.primaryTime] || 0) + 1;
      }
    });

    return { pendingEntries: pending, takenEntries: taken, hourCounts: counts };
  }, [activeMeds, takenMeds, todayStr, currentTime]);

  const orderedEntries = useMemo(() => [...pendingEntries, ...takenEntries], [pendingEntries, takenEntries]);

  if (activeMeds.length === 0) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center">
        <div className="w-10 h-10 rounded-full bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-2">
          <Pill size={20} />
        </div>
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
          {t('auto.brak_aktywnych_leków', { defaultValue: "Brak aktywnych leków" })}
        </p>
      </div>
    );
  }

  const COLLAPSE_LIMIT = 2;
  const canCollapse = orderedEntries.length > COLLAPSE_LIMIT;
  const visibleEntries = canCollapse && !isExpanded ? orderedEntries.slice(0, COLLAPSE_LIMIT) : orderedEntries;

  return (
    <div className={cn(
      "w-full h-full flex flex-col overflow-hidden relative",
      borderless
        ? "rounded-[2rem] bg-white/95 dark:bg-slate-900/75 backdrop-blur-md shadow-[0_10px_24px_-10px_rgba(15,23,42,0.15),0_3px_8px_-3px_rgba(15,23,42,0.05)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.08)] p-4"
        : "p-4"
    )}>
      {/* Nagłówek widżetu */}
      <div className="flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-teal-500/10 dark:bg-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <Pill size={14} />
          </div>
          <div>
            <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 leading-none">
              {t('auto.twoje_leki', { defaultValue: 'Leki & Apteczka' })}
            </h4>
            {!isCompact && (
              <span className="text-[8.5px] text-slate-400 font-bold tracking-tight">
                {activeMeds.length} {t('auto.aktywnych_lekow', { defaultValue: 'aktywne' })}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Lista leków (posortowana: niezażyte i aktywne na górze, zażyte na końcu, z grupowaniem po godzinie) */}
      <div
        onTouchStart={(e) => {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (!canCollapse || touchStartYRef.current === null) return;
          const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
          const deltaY = endY - touchStartYRef.current;
          touchStartYRef.current = null;
          if (deltaY > 36 && !isExpanded) {
            e.stopPropagation();
            Haptics.tick();
            setIsExpanded(true);
          } else if (deltaY < -36 && isExpanded) {
            e.stopPropagation();
            Haptics.tick();
            setIsExpanded(false);
          }
        }}
        className="flex-1 overflow-y-auto scrollbar-none space-y-2 pr-0.5"
      >
        {visibleEntries.map((entry, idx) => {
          const { med, origIndex, isTakenToday, isTimeNow, primaryTime } = entry;
          const prevEntry = idx > 0 ? visibleEntries[idx - 1] : null;
          const showGroupHeader =
            !isTakenToday &&
            Boolean(primaryTime) &&
            (hourCounts[primaryTime] || 0) > 1 &&
            (!prevEntry || prevEntry.isTakenToday || prevEntry.primaryTime !== primaryTime);

          const showTakenDivider = isTakenToday && (!prevEntry || !prevEntry.isTakenToday) && pendingEntries.length > 0;

          const theme = PILL_THEMES[origIndex % PILL_THEMES.length];
          const IconComponent = getMedicationIcon(med.name, med.dosage);

          // Kalkulacja zapasu
          let runoutText = "";
          let isLow = false;
          if (typeof med.stockQuantity === 'number' && med.stockQuantity > 0) {
            const remindersCount = Array.isArray(med.reminders) && med.reminders.length > 0 ? med.reminders.length : 1;
            const pillsPerDose = med.pillsPerDose && med.pillsPerDose > 0 ? med.pillsPerDose : 1;
            const dailyDose = remindersCount * pillsPerDose;
            const daysRemaining = Math.floor(med.stockQuantity / dailyDose);
            isLow = med.stockQuantity <= (med.stockThreshold || 7) || daysRemaining <= 5;
            runoutText = `${med.stockQuantity} szt. (~${daysRemaining} dni)`;
          }

          return (
            <React.Fragment key={med.id}>
              {showGroupHeader && (
                <div className="flex items-center justify-between gap-2 pt-1 px-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Clock size={11} className="text-teal-500 shrink-0" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 tabular-nums truncate">
                      {primaryTime} • {hourCounts[primaryTime]} {t('auto.leki_w_grupie', { defaultValue: 'leki na tę godzinę' })}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      Haptics.light();
                      const groupMeds = pendingEntries
                        .filter((pe) => pe.primaryTime === primaryTime)
                        .map((pe) => pe.med);
                      if (groupMeds.length > 0) {
                        setConfirmingGroup({ time: primaryTime, meds: groupMeds });
                      }
                    }}
                    className="px-2 py-0.5 rounded-lg bg-teal-500/12 hover:bg-teal-600 text-teal-700 dark:text-teal-300 hover:text-white text-[9px] font-black uppercase tracking-wider transition-colors shrink-0 cursor-pointer"
                  >
                    {t('auto.zazyj_grupe', { defaultValue: 'Zażyj grupę' })}
                  </button>
                </div>
              )}

              {showTakenDivider && (
                <div className="flex items-center gap-2 pt-1.5 px-1">
                  <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                  <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    {t('auto.zazyte_dzisiaj', { defaultValue: 'Zażyte dzisiaj' })}
                  </span>
                  <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800" />
                </div>
              )}

              <div
                className={cn(
                  "p-3 rounded-2xl transition-colors flex items-center justify-between gap-2.5",
                  borderless ? "" : "border",
                  isTimeNow && !isTakenToday
                    ? cn(theme.borderActive, !borderless && "shadow-sm")
                    : isTakenToday
                    ? "bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/50 dark:border-slate-800/40 opacity-70"
                    : borderless
                    ? "bg-white/70 dark:bg-white/[0.05]"
                    : "bg-slate-50 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/60"
                )}
              >
                {/* Kolorowa pigułka / ikona leku */}
                <div className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-inner", theme.iconBg)}>
                  <IconComponent size={16} />
                </div>

                <div className="flex flex-col min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className={cn(
                      "font-black truncate text-xs text-slate-800 dark:text-slate-100",
                      isTakenToday && "line-through opacity-60 text-slate-500"
                    )}>
                      {med.name}
                    </span>
                    {med.dosage && (
                      <span className={cn("text-[9px] font-black px-1.5 py-0.5 rounded-md border", theme.doseBg)}>
                        {med.dosage}
                      </span>
                    )}
                  </div>

                  {/* Harmonogram & Zapas */}
                  {!isCompact && (
                    <div className="flex items-center gap-2 mt-1 text-[9px] font-bold text-slate-400 dark:text-slate-400">
                      {med.reminders && med.reminders.length > 0 && (
                        <span className={cn("flex items-center gap-1 px-1.5 py-0.5 rounded-md", theme.timeBg)}>
                          <Clock size={10} />
                          <span className="tabular-nums font-bold">{med.reminders.join(', ')}</span>
                        </span>
                      )}
                      {runoutText && (
                        <span className={cn(
                          "flex items-center gap-1",
                          isLow ? "text-rose-500 font-black" : "text-slate-500 dark:text-slate-400"
                        )}>
                          <Package size={10} className={isLow ? "text-rose-500" : "text-slate-400"} />
                          <span className="tabular-nums">{runoutText}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Akcja Zażycia / Status */}
                <div className="shrink-0 flex items-center">
                  {isTakenToday ? (
                    <div className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-black uppercase tracking-wider">
                      <CheckCircle2 size={13} />
                      {!isCompact && <span>{t('auto.zazyto_dzisiaj', { defaultValue: 'Zażyto' })}</span>}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        Haptics.light();
                        setConfirmingMed(med);
                      }}
                      className={cn(
                        "flex items-center gap-1 text-[9px] font-black uppercase tracking-wider px-2.5 py-1.5 rounded-xl transition-all active:scale-95 shadow-sm",
                        isTimeNow
                          ? "bg-teal-600 hover:bg-teal-700 text-white animate-pulse"
                          : "bg-slate-200/80 dark:bg-slate-700 hover:bg-teal-600 hover:text-white text-slate-700 dark:text-slate-200"
                      )}
                    >
                      <Check size={12} />
                      <span>{t('auto.zazyj_dawke', { defaultValue: 'Zażyj' })}</span>
                    </button>
                  )}
                </div>
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Dolny pasek zwijania/rozwijania dla większej liczby leków */}
      {canCollapse && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            Haptics.tick();
            setIsExpanded((v) => !v);
          }}
          className="mt-2.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] w-full flex items-center justify-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 hover:opacity-80 transition-opacity cursor-pointer shrink-0"
        >
          <span>
            {isExpanded
              ? t('common.collapse', { defaultValue: 'Zwiń' })
              : t('auto.pokaz_wszystkie_leki', {
                  count: orderedEntries.length - COLLAPSE_LIMIT,
                  defaultValue: `Rozwiń wszystkie (+${orderedEntries.length - COLLAPSE_LIMIT})`,
                })}
          </span>
          {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      )}

      {/* Okno Potwierdzenia Zażycia Leku montowane bezpośrednio do document.body */}
      <BottomSheet
        isOpen={!!confirmingMed}
        onClose={() => setConfirmingMed(null)}
        zIndexClass="z-[99999]"
        maxWidthClass="max-w-sm"
        variant="solid"
        noPadding
        className="p-5 space-y-4"
      >
        {confirmingMed && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shadow-inner shrink-0">
                {React.createElement(getMedicationIcon(confirmingMed.name, confirmingMed.dosage), { size: 22 })}
              </div>
              <div className="text-left">
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  {t('auto.potwierdz_zazycie_leku', { defaultValue: 'Potwierdź zażycie leku' })}
                </h3>
                <p className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                  {confirmingMed.name} {confirmingMed.dosage ? `(${confirmingMed.dosage})` : ''}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-700/50 space-y-1.5 text-[11px] text-left">
              <p className="text-slate-700 dark:text-slate-200 font-bold leading-relaxed">
                {t('auto.czy_na_pewno_zazyles', { name: confirmingMed.name, defaultValue: `Czy potwierdzasz przyjęcie leku ${confirmingMed.name}?` })}
              </p>
              {typeof confirmingMed.stockQuantity === 'number' && (
                <p className="text-slate-400 font-bold text-[10px]">
                  {t('auto.zapas_po_zazyciu', { 
                    count: Math.max(0, confirmingMed.stockQuantity - (confirmingMed.pillsPerDose || 1)), 
                    defaultValue: `Zapas po zażyciu: ${Math.max(0, confirmingMed.stockQuantity - (confirmingMed.pillsPerDose || 1))} szt.` 
                  })}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setConfirmingMed(null);
                }}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <X size={14} />
                {t('auto.anuluj', { defaultValue: 'Anuluj' })}
              </button>
              <button
                type="button"
                onClick={() => {
                  markTaken(confirmingMed);
                  setConfirmingMed(null);
                }}
                className="flex-1 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-teal-600/30 transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <Check size={14} />
                {t('auto.potwierdz', { defaultValue: 'Potwierdź' })}
              </button>
            </div>
          </>
        )}
      </BottomSheet>
      {/* Okno Potwierdzenia Zażycia Grupy Leków */}
      <BottomSheet
        isOpen={!!confirmingGroup}
        onClose={() => setConfirmingGroup(null)}
        zIndexClass="z-[99999]"
        maxWidthClass="max-w-sm"
        variant="solid"
        noPadding
        className="p-5 space-y-4"
      >
        {confirmingGroup && (
          <>
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-500/15 text-teal-600 dark:text-teal-400 flex items-center justify-center shadow-inner shrink-0">
                <Clock size={22} />
              </div>
              <div className="text-left">
                <h3 className="text-sm font-black text-slate-800 dark:text-slate-100">
                  {t('auto.potwierdz_grupe_lekow', { defaultValue: 'Potwierdź grupę leków' })}
                </h3>
                <p className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                  {confirmingGroup.time} • {confirmingGroup.meds.length} {t('auto.leki_w_grupie', { defaultValue: 'leki na tę godzinę' })}
                </p>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-700/50 space-y-1.5 text-[11px] text-left">
              {confirmingGroup.meds.map((gm) => (
                <div key={gm.id} className="flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200 font-bold">
                  <span className="truncate">• {gm.name}</span>
                  {gm.dosage && <span className="text-[10px] text-teal-600 dark:text-teal-400 shrink-0">{gm.dosage}</span>}
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  Haptics.light();
                  setConfirmingGroup(null);
                }}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-black text-xs uppercase tracking-wider hover:bg-slate-200 transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <X size={14} />
                {t('auto.anuluj', { defaultValue: 'Anuluj' })}
              </button>
              <button
                type="button"
                onClick={() => {
                  Haptics.success();
                  markGroupTaken(confirmingGroup.meds);
                  setConfirmingGroup(null);
                }}
                className="flex-1 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-teal-600/30 transition-all active:scale-95 flex items-center justify-center gap-1.5"
              >
                <Check size={14} />
                {t('auto.potwierdz_wszystkie', { defaultValue: 'Potwierdź wszystkie' })}
              </button>
            </div>
          </>
        )}
      </BottomSheet>
    </div>
  );
}


