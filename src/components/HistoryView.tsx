import i18n from '../i18n';
import { useLogsStore } from "../stores/useLogsStore";
import { getEffectiveUid, extractInfusionSite, scrollMainToTop } from "../lib/utils";
import { cureBentoDirectional } from "../lib/cureMotion";
import { requireParentalAuth } from "../lib/childPermissions";
import React, { useState, useEffect, useMemo, useRef, useDeferredValue } from "react";
import { motion, AnimatePresence } from "motion/react";
import BottomSheet from "./common/BottomSheet";
import SegmentedButton from "./common/SegmentedButton";
import EmptyStateIllustration from "./common/EmptyStateIllustration";

const PAGE_SIZE = 25;
import { LogEntry } from "../types";
import {
 Activity,
 Utensils,
 Droplets,
 Syringe,
 ArrowLeft,
 Edit2,
 CloudRain,
 RefreshCw,
 Trash2,
 Loader2,
 AlertTriangle,
 Search,
 X,
 StickyNote,
} from "lucide-react";
import { cn } from "../lib/utils";
import SwipeableItem from "./SwipeableItem";
import { db } from "../lib/firebase";
import { deleteLocalLog } from "../lib/localLogs";
import { dbService } from "../services/databaseService";
import { doc, deleteDoc, updateDoc } from "firebase/firestore";
import { toast } from "react-hot-toast";
import { Haptics } from "../lib/haptics";
import { useAuthStore } from "../stores/useAuthStore";
import DoseEditModal from "./DoseEditModal";
import { nightscoutService } from "../services/nightscout";
import { useTranslation } from "react-i18next";
import { useNightscoutSettings } from "../hooks/queries/useProfileData";

interface HistoryProps {
 user?: any;
 onBack: () => void;
 settings?: any;
 hideHeader?: boolean;
 selectedDay?: string | null;
 onClearSelectedDay?: () => void;
}

export default function HistoryView({ user: propUser, onBack, settings, hideHeader = false, selectedDay = null, onClearSelectedDay }: HistoryProps) {
 const authUser = useAuthStore((state) => state.user);
 const user = propUser || authUser;
 const uid = getEffectiveUid(user);
 const logs = useLogsStore((state) => state.logs);
 const { t, i18n: i18nHook } = useTranslation();
 const locale = i18nHook.language?.startsWith("en") ? "en-US" : "pl-PL";
 const { data: nsSettings } = useNightscoutSettings(user);
 const [editingLog, setEditingLog] = useState<LogEntry | null>(null);
 const [deletingLog, setDeletingLog] = useState<LogEntry | null>(null);
 const [isDeleting, setIsDeleting] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | "glucose" | "treatment" | "equipment">(
    "treatment",
  );
  const [dateRange, setDateRange] = useState<"today" | "7d" | "30d" | "all">("7d");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery.trim().toLowerCase());
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollMainToTop("auto");
  }, []);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [listFilter, dateRange, deferredSearch, selectedDay]);

  const filteredLogs = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const minTs = selectedDay
      ? 0
      : dateRange === "today"
        ? startOfToday.getTime()
        : dateRange === "7d"
          ? now - 7 * 24 * 60 * 60 * 1000
          : dateRange === "30d"
            ? now - 30 * 24 * 60 * 60 * 1000
            : 0;

    const baseFiltered = (logs || []).filter((log) => {
      if (selectedDay) {
        const d = new Date(log.timestamp || log.createdAt || 0);
        if (isNaN(d.getTime())) return false;
        const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (dayKey !== selectedDay) return false;
      }
      if (listFilter === "glucose" && log.type !== "glucose") return false;
      if (listFilter === "equipment" && log.type !== "site_change" && log.type !== "insulin_change" && log.type !== "sensor_change") return false;
      if (listFilter === "treatment") {
        const isTreatment =
          log.type === "bolus" ||
          (log.type as any) === "insulin" ||
          log.type === "meal" ||
          log.type === "site_change" ||
          log.type === "insulin_change" ||
          log.type === "sensor_change";
        if (!isTreatment) return false;
      }

      if (log.type === "meal" || (log.type as any) === "carbs") {
        const c = Number((log as any).carbs ?? log.value ?? 0);
        const p = Number((log as any).protein || 0);
        const f = Number((log as any).fat || 0);
        if (c <= 0 && p <= 0 && f <= 0) return false;
      }
      if (minTs > 0) {
        const ts = new Date(log.timestamp).getTime();
        if (Number.isFinite(ts) && ts < minTs) return false;
      }

      if (deferredSearch) {
        const itemsText = Array.isArray((log as any).items)
          ? (log as any).items.map((i: any) => i?.name || "").join(" ")
          : "";
        const haystack = [
          log.linkedMeal?.name,
          (log as any).name,
          (log as any).description,
          log.notes,
          itemsText,
          log.value !== undefined ? String(log.value) : "",
          log.type,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(deferredSearch)) return false;
      }

      return true;
    });

    // Grupowanie osobnego bolusa i posiłku z tej samej minuty (< 60s) w jeden czytelny wiersz
    const normalizeMealName = (entry: any): string =>
      String(entry?.linkedMeal?.name || entry?.name || entry?.description || entry?.notes || "")
        .trim()
        .toLowerCase();

    const consumedMealIds = new Set<string>();
    const mealCandidates = baseFiltered.filter(
      (l) => (l.type === "meal" || (l.type as any) === "carbs") && Number(l.value || (l as any).carbs || 0) > 0
    );

    // Najpierw oznaczamy posiłki już scalone z bolusem (również historyczne duplikaty z tą samą nazwą w tej samej minucie)
    const bolusEntries = baseFiltered.filter(
      (l) => l.type === "bolus" || (l.type as any) === "insulin"
    );
    for (const m of mealCandidates) {
      const mKey = String(m.id || m.timestamp);
      const mergedTargetId = (m as any).mergedIntoBolusId;
      if (mergedTargetId && bolusEntries.some((b) => String(b.id || b.nsId || (b as any)._id) === String(mergedTargetId))) {
        consumedMealIds.add(mKey);
        continue;
      }
      const mTs = new Date(m.timestamp).getTime();
      const mName = normalizeMealName(m);
      if (mName) {
        const duplicateBolus = bolusEntries.find((b) => {
          if (!b.linkedMeal) return false;
          const bTs = new Date(b.timestamp).getTime();
          const bName = normalizeMealName(b);
          return Number.isFinite(bTs) && Number.isFinite(mTs) && Math.abs(bTs - mTs) < 60_000 && bName && bName === mName;
        });
        if (duplicateBolus) {
          consumedMealIds.add(mKey);
        }
      }
    }

    const pairedResult: LogEntry[] = [];
    for (const item of baseFiltered) {
      const isBolus = item.type === "bolus" || (item.type as any) === "insulin";
      if (isBolus && !item.linkedMeal) {
        const bTs = new Date(item.timestamp).getTime();
        const matchingMeal = mealCandidates.find((m) => {
          const mKey = String(m.id || m.timestamp);
          if (consumedMealIds.has(mKey)) return false;
          const mTs = new Date(m.timestamp).getTime();
          return Number.isFinite(bTs) && Number.isFinite(mTs) && Math.abs(bTs - mTs) < 60_000;
        });
        if (matchingMeal) {
          consumedMealIds.add(String(matchingMeal.id || matchingMeal.timestamp));
          const mealName =
            (matchingMeal as any).name ||
            (matchingMeal as any).description ||
            matchingMeal.notes ||
            (Array.isArray((matchingMeal as any).items)
              ? (matchingMeal as any).items.map((i: any) => i?.name).filter(Boolean).join(", ")
              : "");
          pairedResult.push({
            ...item,
            linkedMeal: {
              name: mealName || "Posiłek",
              carbs: Number(matchingMeal.value || (matchingMeal as any).carbs || 0),
              protein: Number((matchingMeal as any).protein || 0),
              fat: Number((matchingMeal as any).fat || 0),
              items: (matchingMeal as any).items,
            },
          });
          continue;
        }
      }
      if ((item.type === "meal" || (item.type as any) === "carbs") && consumedMealIds.has(String(item.id || item.timestamp))) {
        continue;
      }
      pairedResult.push(item);
    }

    return pairedResult;
  }, [logs, listFilter, dateRange, deferredSearch, selectedDay]);

  const displayedLogs = useMemo(() => {
    return filteredLogs.slice(0, visibleCount);
  }, [filteredLogs, visibleCount]);

  const formatDayHeader = (ts: number | string) => {
    const d = new Date(ts);
    if (isNaN(d.getTime())) return t('auto.hist_no_date', { defaultValue: "Brak daty" });
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const target = new Date(d);
    target.setHours(0, 0, 0, 0);
    if (target.getTime() === today.getTime()) return t('auto.hist_today', { defaultValue: "Dzisiaj" });
    if (target.getTime() === yesterday.getTime()) return t('auto.hist_yesterday', { defaultValue: "Wczoraj" });
    return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
  };

  useEffect(() => {
    if (!loadMoreRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => {
            if (prev < filteredLogs.length) {
              return Math.min(prev + PAGE_SIZE, filteredLogs.length);
            }
            return prev;
          });
        }
      },
      { rootMargin: "350px" }
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [filteredLogs.length]);

 const executeDelete = async (logToDelete: LogEntry) => {
   if (settings?.followerMode) return;
   setIsDeleting(true);
   try {
     const logId = logToDelete.id;
     const logNsId = logToDelete.nsId || (logToDelete as any)._id;
     const targetId = logId || logNsId;
     if (!targetId) return;

     // 1. Zdarzenie dla aplikacji (App.tsx, store, etc.)
     window.dispatchEvent(new CustomEvent('localLogDelete', { detail: { id: targetId, nsId: logNsId } }));

     // 2. Usuń z SQLite
     if (logId) await dbService.deleteLog(logId).catch(() => {});
     if (logNsId && logNsId !== logId) await dbService.deleteLog(logNsId).catch(() => {});

     // 3. Usuń z IndexedDB
     if (logId) await deleteLocalLog(logId).catch(() => {});
     if (logNsId && logNsId !== logId) await deleteLocalLog(logNsId).catch(() => {});

     // 4. Usuń z Nightscout (jeśli wpis pochodzi z Nightscout)
     const nsTargetId = logNsId || (logId && logId.startsWith('ns-') ? logId : null);
     if (nsTargetId) {
       if (logToDelete.type === 'glucose') {
         nightscoutService.deleteEntry(
           nsTargetId,
           nsSettings?.url,
           nsSettings?.secret
         ).catch(err => console.warn("Failed to delete entry from NS", err));
       } else {
         nightscoutService.deleteTreatment(
           nsTargetId,
           nsSettings?.url,
           nsSettings?.secret
         ).catch(err => console.warn("Failed to delete treatment from NS", err));
       }
     }

     // 5. Usuń z Firestore
     if (uid && logId) {
       await deleteDoc(doc(db, "users", uid, "logs", logId)).catch(err => console.warn("Failed to delete remotely", err));
     }

      if (logToDelete.type === "site_change") {
        const remaining = (logs || [])
          .filter(l => l.id !== logToDelete.id && l.type === "site_change" && !l.notes?.toLowerCase().includes("zbiorniczk"))
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        const prev = remaining[0];
        const newSite = prev ? extractInfusionSite(prev) : "Lewy brzuch";
        if (uid) {
          const updates = {
            infusionSetChangeDate: prev ? prev.timestamp : null,
            infusionSetSite: newSite,
            infusionSite: newSite
          };
          await updateDoc(doc(db, "users", uid, "settings", "profile"), updates).catch(() => {});
          localStorage.setItem('infusionSetSite', newSite);
          localStorage.setItem('infusionSite', newSite);
          window.dispatchEvent(new CustomEvent('siteChangeRecorded', { detail: { infusionSetSite: newSite } }));
          window.dispatchEvent(new CustomEvent('userSettingsUpdate', { detail: updates }));
        }
      } else if (logToDelete.type === "sensor_change") {
        const remaining = (logs || [])
          .filter(l => l.id !== logToDelete.id && l.type === "sensor_change")
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        const prev = remaining[0];
        if (uid) {
          const updates = {
            sensorChangeDate: prev ? prev.timestamp : null
          };
          await updateDoc(doc(db, "users", uid, "settings", "profile"), updates).catch(() => {});
          window.dispatchEvent(new CustomEvent('userSettingsUpdate', { detail: updates }));
        }
      }

     toast.success(t('auto.usunieto', { defaultValue: "Usunięto!" }));
     setDeletingLog(null);
   } catch (err) {
     console.error("Delete failed:", err);
     toast.error(t('auto.hist_del_err', { defaultValue: "Błąd usuwania" }));
   } finally {
     setIsDeleting(false);
   }
 };

 const motionEnabled = !settings?.ecoMode;

 return (
 <div className="space-y-6">
 <AnimatePresence>
 {editingLog && (
 <DoseEditModal
 log={editingLog}
 
 onClose={() => setEditingLog(null)}
 />
 )}

 <BottomSheet
   isOpen={!!deletingLog}
   onClose={() => !isDeleting && setDeletingLog(null)}
   zIndexClass="z-[250]"
   maxWidthClass="max-w-sm"
   variant="solid"
   noPadding
   className="p-6 text-center"
 >
 {deletingLog && (
   <>
        <div className="w-16 h-16 bg-rose-500/10 text-rose-500 rounded-3xl flex items-center justify-center mx-auto mb-4 shadow-inner">
          <Trash2 size={28} />
        </div>
        <h3 className="text-lg font-black text-slate-800 dark:text-white leading-tight mb-2">
          {t('auto.hist_del_title', { defaultValue: "Usunąć ten wpis?" })}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mb-6">
          {deletingLog.notes || deletingLog.name || (deletingLog.type === "glucose" ? t('auto.hist_del_glucose', { val: deletingLog.value, defaultValue: `Glukoza ${deletingLog.value} mg/dL` }) : t('auto.hist_del_irreversible', { defaultValue: "Tej operacji nie można cofnąć." }))}
        </p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setDeletingLog(null)}
            disabled={isDeleting}
            className="flex-1 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs uppercase tracking-wider hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            {t('auto.hist_cancel', { defaultValue: "Anuluj" })}
          </button>
          <button
            onClick={() => executeDelete(deletingLog)}
            disabled={isDeleting}
            className="flex-1 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-rose-600/30 transition-colors flex items-center justify-center gap-1.5"
          >
            {isDeleting ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            {t('auto.hist_delete', { defaultValue: "Usuń" })}
          </button>
        </div>
   </>
 )}
 </BottomSheet>
 </AnimatePresence>

 {!hideHeader && (
 <div className="flex items-center gap-4 mb-4">
 <button
 onClick={onBack}
 className="p-3 bg-slate-100 dark:bg-slate-900 rounded-2xl active:scale-95 transition-all text-slate-500 glass-target"
 >
 <ArrowLeft size={20} />
 </button>
 <div>
 <h2 className="text-xl font-black dark:text-white leading-none">
 
 {t('auto.historia', { defaultValue: 'Historia' })}
 </h2>
 <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mt-1">
 
 {t('auto.wszystkie_wpisy', { defaultValue: 'Wszystkie wpisy' })}
 </p>
 </div>
 </div>
 )}

  {/* Wyszukiwarka + szybki filtr zakresu dat */}
  <div className="space-y-2.5 mb-3">
    <div
      style={cureBentoDirectional('left', 40, motionEnabled).style}
      className={cn("relative flex items-center", cureBentoDirectional('left', 40, motionEnabled).className)}
    >
      <Search size={16} className="absolute left-3.5 text-slate-400 pointer-events-none" />
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder={t('history.search_placeholder', { defaultValue: 'Szukaj po posiłku, notatce, wkłuciu...' })}
        className="w-full pl-10 pr-9 py-2.5 rounded-2xl bg-slate-100/90 dark:bg-slate-900/75 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-accent-500/35 transition-all"
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => setSearchQuery("")}
          aria-label={t('auto.hist_clear_search', { defaultValue: "Wyczyść wyszukiwanie" })}
          className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
        >
          <X size={14} />
        </button>
      )}
    </div>

    {selectedDay && (
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
        <span>
          {t('auto.hist_day_filter', {
            date: new Date(`${selectedDay}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }),
            defaultValue: `Wpisy z dnia: ${selectedDay}`,
          })}
        </span>
        {onClearSelectedDay && (
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              onClearSelectedDay();
            }}
            aria-label={t('auto.hist_clear_day_filter', { defaultValue: "Usuń filtr dnia" })}
            className="p-1 rounded-full hover:bg-indigo-500/20 active:scale-90 transition-all cursor-pointer"
          >
            <X size={14} />
          </button>
        )}
      </div>
    )}

    <div
      style={cureBentoDirectional('right', 120, motionEnabled).style}
      className={cureBentoDirectional('right', 120, motionEnabled).className}
    >
    <SegmentedButton
      size="sm"
      value={dateRange}
      onChange={(val) => {
        Haptics.light();
        if (selectedDay && onClearSelectedDay) onClearSelectedDay();
        setDateRange(val as "today" | "7d" | "30d" | "all");
      }}
      options={[
        { value: "today", label: t('auto.hist_today', { defaultValue: "Dziś" }) },
        { value: "7d", label: t('auto.hist_7d', { defaultValue: "7 dni" }) },
        { value: "30d", label: t('auto.hist_30d', { defaultValue: "30 dni" }) },
        { value: "all", label: t('auto.hist_all', { defaultValue: "Wszystkie" }) },
      ]}
      className="w-full"
    />
    </div>
  </div>

  <div className="flex items-center gap-2 overflow-x-auto pb-1 mb-4 no-scrollbar">
  {[
    { id: "all", label: t('auto.wszystkie', { defaultValue: 'Wszystkie' }), activeBg: "bg-slate-800 dark:bg-white", activeText: "text-white dark:text-slate-900" },
    { id: "glucose", label: t('auto.tylko_glukoza', { defaultValue: 'Tylko Glukoza' }), activeBg: "bg-indigo-500", activeText: "text-white" },
    { id: "treatment", label: t('auto.posiłki_i_leki', { defaultValue: i18n.t('auto.posilki_i_leki', { defaultValue: "Posiłki i Leki" }) }), activeBg: "bg-amber-500", activeText: "text-white" },
    { id: "equipment", label: t('auto.osprzet', { defaultValue: 'Wymiany Osprzętu' }), icon: <Droplets size={12} />, activeBg: "bg-teal-600", activeText: "text-white" },
  ].map((tab) => {
    const isActive = (listFilter as any) === tab.id;
    return (
      <button
        key={tab.id}
        onClick={() => {
          Haptics.light();
          React.startTransition(() => setListFilter(tab.id as any));
        }}
        className={cn(
          "relative text-[10px] font-black uppercase tracking-widest px-4 py-2 rounded-full transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95",
          isActive
            ? tab.activeText
            : "bg-slate-200/60 dark:bg-white/[0.06] text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10"
        )}
      >
        {isActive && (
          <motion.span
            layoutId="history-filter-pill"
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={cn("absolute inset-0 rounded-full", tab.activeBg)}
          />
        )}
        <span className="relative z-10 flex items-center gap-1.5">
          {tab.icon}
          {tab.label}
        </span>
      </button>
    );
  })}
  </div>

  <div
    style={cureBentoDirectional('scale', 200, motionEnabled).style}
    className={cn("space-y-1 will-change-transform md:grid md:grid-cols-2 md:gap-2.5 md:space-y-0", cureBentoDirectional('scale', 200, motionEnabled).className)}
  >
  <AnimatePresence initial={false}>
  {displayedLogs.map((log, idx) => {
  const currentDayLabel = formatDayHeader(log.timestamp);
  const prevDayLabel = idx > 0 ? formatDayHeader(displayedLogs[idx - 1].timestamp) : null;
  const showDayHeader = idx === 0 || currentDayLabel !== prevDayLabel;

  const handleDeleteItem = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (settings?.followerMode) return;
    requireParentalAuth(settings, 'canDeleteLogs', {
      title: t('auto.hist_auth_title', { defaultValue: 'Usuwanie Wpisu 🗑️' }),
      description: t('auto.hist_auth_desc', { defaultValue: 'Usuwanie danych z historii zostało zablokowane przez Opiekuna. Podaj PIN rodzica, aby zatwierdzić.' }),
      onSuccess: () => {
        setDeletingLog(log);
      }
    });
  };

  return (
  <React.Fragment key={`${log.id}-${idx}`}>
  {showDayHeader && (
    <div className="flex items-center gap-2 px-2 pt-2.5 pb-1.5 md:col-span-2">
      <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
        {currentDayLabel}
      </span>
      <div className="h-px flex-1 bg-slate-200/70 dark:bg-white/[0.06]" />
    </div>
  )}
  <motion.div
  className="cv-auto"
  initial={{ opacity: 0, y: 10 }}
  animate={{ opacity: 1, y: 0 }}
  transition={{ delay: Math.min((idx % PAGE_SIZE) * 0.02, 0.2), duration: 0.15 }}
  >
  <SwipeableItem
  id={log.id}
  onDelete={handleDeleteItem}
  >
  <div
  onClick={() => {
    if (settings?.followerMode) return;
    setEditingLog(log);
  }}
  className={cn(
  "bg-white/95 dark:bg-slate-900/75 p-3.5 sm:p-4 rounded-[2rem] flex items-center gap-3.5 group active:scale-[0.99] transition-[transform,background-color] cursor-pointer relative overflow-hidden",
  (log.type === "meal" ||
  log.type === "bolus" ||
  (log.type as any) === "insulin") &&
  "hover:bg-amber-50/10",
  (log.type === "site_change" || log.type === "sensor_change") && "hover:bg-teal-50/10"
  )}
  >
  <div
  className={cn(
  "w-11 h-11 rounded-2xl flex items-center justify-center transition-colors shrink-0",
  log.type === "glucose"
  ? "bg-indigo-500/12 text-indigo-500"
  : log.type === "meal"
  ? "bg-amber-500/12 text-amber-500"
  : log.type === "note"
  ? "bg-violet-500/12 text-violet-500"
  : log.type === "site_change" ||
  log.type === "insulin_change" ||
  log.type === "sensor_change"
  ? "bg-teal-500/12 text-teal-500"
  : "bg-accent-500/12 text-accent-500",
  )}
  >
  {log.type === "glucose" && (
  <Activity size={18} strokeWidth={2.5} />
  )}
  {log.type === "meal" && (
  <Utensils size={18} strokeWidth={2.5} />
  )}
  {log.type === "note" && (
  <StickyNote size={18} strokeWidth={2.5} />
  )}
  {(log.type === "site_change" || log.type === "insulin_change") && (
  <Droplets size={18} strokeWidth={2.5} />
  )}
  {log.type === "sensor_change" && (
  <RefreshCw size={18} strokeWidth={2.5} />
  )}
  {log.type === "activity" && (
  <Activity
  size={18}
  className="text-emerald-500"
  strokeWidth={2.5}
  />
  )}
  {(log.type === "bolus" ||
  (log.type as any) === "insulin") && (
  <div className="flex items-center gap-0.5">
  <Syringe
  size={log.linkedMeal ? 14 : 18}
  strokeWidth={2.5}
  />
  {log.linkedMeal && (
  <Utensils size={12} className="text-amber-500" />
  )}
  </div>
  )}
  </div>
  <div className="flex-1 min-w-0">
   <div className="flex items-center gap-2 justify-between">
    <div className="flex items-center gap-1.5 min-w-0 truncate">
      <p className="font-black text-sm dark:text-white truncate">
      {typeof log.value === "number"
      ? log.type === "glucose"
      ? Math.round(log.value)
      : log.type === "activity"
      ? log.value
      : log.type === "site_change" ||
      log.type === "insulin_change" ||
      log.type === "note" ||
      log.type === "sensor_change"
      ? ""
      : Number(log.value.toFixed(2))
      : log.type === "bolus" ||
      (log.type as any) === "insulin"
      ? Number(Number(log.value).toFixed(2))
      : log.value}
      {log.type === "sensor_change"
      ? "Wymiana sensora"
      : log.type === "insulin_change"
      ? log.notes || "Wymiana zbiorniczka"
      : log.type === "site_change"
      ? log.notes || "Wymiana wkłucia"
      : log.type === "note"
      ? log.notes || "Notatka"
      : log.type === "glucose"
      ? " mg/dL"
      : log.type === "meal"
      ? "g W"
      : log.type === "activity"
      ? " min"
      : " j."}
      {log.type === "meal" &&
      (log.polyols || log.protein || log.fat) && (
      <span className="text-[10px] font-bold text-slate-400 ml-2">
      {log.polyols
      ? `${log.polyols.toFixed(0)}P / `
      : ""}
      {log.protein?.toFixed(0)}{t('auto.b', { defaultValue: 'B /' })} {log.fat?.toFixed(0)}
      T
      </span>
      )}
      {(log.type === "bolus" ||
      (log.type as any) === "insulin") &&
      log.linkedMeal && (
      <span className="text-[10px] font-bold text-amber-500 ml-2">
      (+{(log.linkedMeal.carbs || 0).toFixed(1)}{t('auto.g_w', { defaultValue: 'g W' })}
      {log.linkedMeal.protein || log.linkedMeal.fat ? (
      <span className="text-slate-400 ml-1">
      {log.linkedMeal.protein ? `${log.linkedMeal.protein.toFixed(0)}B ` : ""}
      {log.linkedMeal.fat ? `${log.linkedMeal.fat.toFixed(0)}T` : ""}
      </span>
      ) : null}
      )
      </span>
      )}
      </p>
    </div>

    <div className="flex items-center gap-2 shrink-0">
      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-[10px] font-black text-slate-600 dark:text-slate-300 tabular-nums">
        {!isNaN(new Date(log.timestamp).getTime())
          ? new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
          : "—"}
      </span>
    </div>
  </div>
 <div className="flex items-center gap-2 mt-1">
 <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 truncate">
 {(() => {
 if (log.type === "sensor_change") return "Wymiana sensora";
 let n = log.linkedMeal?.name || log.name || log.description || log.notes || "";
 if (n === "<none>") n = "";
 if (log.items && Array.isArray(log.items) && log.items.length > 0 && (!n || n === "Kalkulator bolusa" || n === "Pobrano z kalkulatora")) {
 n = log.items.map((i: any) => i.name).filter(Boolean).join(", ");
 }
 if (
 n === "Kalkulator bolusa" ||
 n === "Pobrano z kalkulatora" ||
 n === i18n.t('auto.pobrano_z_kalkulatora', { defaultValue: 'Pobrano z kalkulatora' }) ||
 n === i18n.t('auto.kalkulator_bolusa', { defaultValue: 'Kalkulator bolusa' })
 ) {
 if (
 (log.type === "bolus" ||
 (log.type as any) === "insulin") &&
 log.linkedMeal?.name
 ) {
 n = log.linkedMeal.name;
 } else if (
 log.type === "meal" &&
 log.linkedMeal?.name
 ) {
 n = log.linkedMeal.name;
 } else {
 if (n === "Kalkulator bolusa") n = i18n.t('auto.kalkulator_bolusa', { defaultValue: 'Kalkulator bolusa' });
 if (n === "Pobrano z kalkulatora") n = i18n.t('auto.pobrano_z_kalkulatora', { defaultValue: 'Pobrano z kalkulatora' });
 }
 }
 if (n.toLowerCase() === "glucose") return "Glukoza";
 if (
 n.toLowerCase() === "meal" ||
 n.toLowerCase() === "carbs"
 )
 return i18n.t('auto.posilek', { defaultValue: i18n.t('auto.posilek', { defaultValue: "Posiłek" }) });
 if (
 n.toLowerCase() === "bolus" ||
 n.toLowerCase() === "insulin"
 )
 return "Insulina";
 let baseLabel =
 n ||
 (log.type === "glucose"
 ? "Glukoza"
 : log.type === "meal"
 ? i18n.t('auto.posilek', { defaultValue: i18n.t('auto.posilek', { defaultValue: "Posiłek" }) })
 : log.type === "site_change"
 ? i18n.t('auto.wymiana_wklucia', { defaultValue: i18n.t('auto.wymiana_wklucia', { defaultValue: "Wymiana Wkłucia" }) })
 : (log.type as string) === "sensor_change"
 ? "Wymiana Sensora"
 : "Bolus");
 if (log.isExtended) {
 baseLabel = i18n.t('auto.laczony_var0_h', { defaultValue: "Łączony ({{var0}}h)", var0: log.extendedTime });
 }
 return baseLabel;
 })()}
 </span>
  <div className="flex items-center gap-1.5 ml-auto flex-wrap justify-end">
  {log.source?.startsWith("nightscout") ? (
  <span className="text-[8px] bg-emerald-500/10 text-emerald-500 px-2 py-0.5 rounded-full font-black uppercase tracking-tighter">
  {t('auto.ns', { defaultValue: 'NS' })}
  </span>
  ) : log.source === "csv" ||
  (log.notes && log.notes.includes("Import")) ? (
  <span className="text-[8px] bg-accent-500/10 text-accent-500 px-2 py-0.5 rounded-full font-black uppercase tracking-tighter">
  {t('auto.csv', { defaultValue: 'CSV' })}
  </span>
  ) : (
  <span className="text-[8px] bg-slate-500/10 text-slate-500 px-2 py-0.5 rounded-full font-black uppercase tracking-tighter">
  {t('auto.ręcz', { defaultValue: i18n.t('auto.recz', { defaultValue: "Ręcz." }) })}
  </span>
  )}

  {log.weather && (
  <div className="flex items-center gap-1 bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 rounded-full">
  <CloudRain size={10} strokeWidth={3} />
  <span className="text-[8px] font-black uppercase tracking-tighter">
  {log.weather.temp}{t('auto.c', { defaultValue: '°C' })}
  </span>
  </div>
  )}

  <button
  onClick={(e) => {
    e.stopPropagation();
    if (settings?.followerMode) return;
    setEditingLog(log);
  }}
  className="p-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-full transition-colors"
  title="Edytuj"
  >
  <Edit2 size={12} />
  </button>

  <button
  onClick={(e) => {
    e.stopPropagation();
    handleDeleteItem();
  }}
  className="p-2 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 text-rose-500 rounded-full transition-colors"
  title="Usuń"
  >
  <Trash2 size={12} />
  </button>
  </div>
  </div>
  </div>
  </div>
  </SwipeableItem>
  </motion.div>
  </React.Fragment>
  );
  })}
  </AnimatePresence>

  {visibleCount < filteredLogs.length && (
    <div ref={loadMoreRef} className="py-6 flex flex-col items-center justify-center gap-2">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
        <span>{t('common.loadingMore', { defaultValue: 'Wczytywanie kolejnych wpisów...' })}</span>
      </div>
      <button
        type="button"
        onClick={() => setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredLogs.length))}
        className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline mt-1 cursor-pointer"
      >
        {t('common.loadMore', { defaultValue: 'Pokaż więcej' })} ({filteredLogs.length - visibleCount})
      </button>
    </div>
  )}

  {filteredLogs.length === 0 && (
 <div className="flex flex-col items-center justify-center py-16 bg-slate-100/70 dark:bg-slate-900/40 rounded-[2rem]">
 <EmptyStateIllustration variant="history" className="mb-4" />
 <p className="text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest text-center">
 
 {t('auto.dziennik_jest_pusty', { defaultValue: 'Dziennik jest pusty' })}
 </p>
 <p className="text-[9px] font-bold text-slate-400/70 dark:text-slate-500/70 mt-2 text-center max-w-[200px]">
 
 {t('auto.dodaj_swój_pierwszy_wpis_aby_rozpoc', { defaultValue: i18n.t('auto.dodaj_swoj_pierwszy_wpis', { defaultValue: "Dodaj swój pierwszy wpis, aby rozpocząć prowadzenie dziennika." }) })}
 </p>
 </div>
 )}
 </div>
 </div>
 );
}

