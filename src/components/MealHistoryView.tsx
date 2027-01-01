import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import { motion, AnimatePresence } from "motion/react";
import { LogEntry } from "../types";
import { Utensils, Syringe, Trash2, Plus, Download, X, Clock, CheckCircle2 } from "lucide-react";
import MealEditModal from "./MealEditModal";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/utils";
import { cureStaggerDelay } from "../lib/cureMotion";
import SwipeableItem from "./SwipeableItem";
import { db } from "../lib/firebase";
import { deleteLocalLog } from "../lib/localLogs";
import { doc, deleteDoc, updateDoc } from "firebase/firestore";
import { Haptics } from "../lib/haptics";
import { getEffectiveUid } from "../lib/utils";
import toast from "react-hot-toast";
import { useNightscoutSettings } from "../hooks/queries/useProfileData";
import { nightscoutService } from "../services/nightscout";
import { cancelPreBolusTimer } from "../services/preBolusService";
import { dbService } from "../services/databaseService";
import { useAppStore } from "../stores/useAppStore";
import ExpressiveFab from "./common/ExpressiveFab";
import PixelAlertDialog from "./common/PixelAlertDialog";
import FilterChips, { FilterChipOption } from "./common/FilterChips";

interface MealHistoryProps {
  user?: any;
  logs?: any;
  settings?: any;
  onMergeToLog?: (log: LogEntry) => void;
  hasItems?: boolean;
}

export default function MealHistoryView({ user, settings, onMergeToLog, hasItems }: MealHistoryProps) {
  const logs = useLogsStore((state) => state.logs);
  const { t } = useTranslation();
  const [editingLog, setEditingLog] = useState<LogEntry | null>(null);
  const [confirmEatenLog, setConfirmEatenLog] = useState<LogEntry | null>(null);
  const [confirmBolusOnlyLog, setConfirmBolusOnlyLog] = useState<LogEntry | null>(null);
  const [fabExpanded, setFabExpanded] = useState(true);
  const { data: nsSettings } = useNightscoutSettings(user);

  // Dynamiczne zwijanie FAB przy scrollowaniu w dół
  useEffect(() => {
    let lastScrollY = window.scrollY;
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (currentScrollY > lastScrollY + 20) {
        setFabExpanded(false); // Zwijamy przy scrollowaniu w dół
      } else if (currentScrollY < lastScrollY - 20 || currentScrollY <= 20) {
        setFabExpanded(true); // Rozwijamy przy powrocie w górę
      }
      lastScrollY = currentScrollY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const MEAL_PAGE_SIZE = 25;
  const [activeFilter, setActiveFilter] = useState<'all' | 'eaten' | 'pending' | 'bolus'>('all');
  const [visibleCount, setVisibleCount] = useState(MEAL_PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisibleCount(MEAL_PAGE_SIZE);
  }, [activeFilter]);

  const hasMealContent = useCallback((log: LogEntry) => {
    if (log.type === "bolus" && log.linkedMeal) {
      const c = Number(log.linkedMeal.carbs || 0);
      const p = Number(log.linkedMeal.protein || 0);
      const f = Number(log.linkedMeal.fat || 0);
      return c > 0 || p > 0 || f > 0;
    }
    if (log.type === "meal" || log.type === "carbs") {
      const c = Number((log as any).carbs ?? log.value ?? 0);
      const p = Number((log as any).protein || 0);
      const f = Number((log as any).fat || 0);
      return c > 0 || p > 0 || f > 0;
    }
    return false;
  }, []);

  const allMealLogs = useMemo(() => {
    return logs.filter(hasMealContent).sort((a, b) => {
      const timeA = a.timestamp || a.createdAt || 0;
      const timeB = b.timestamp || b.createdAt || 0;
      return timeB - timeA;
    });
  }, [logs, hasMealContent]);

  const PENDING_WINDOW_MS = 6 * 60 * 60 * 1000;
  const isPendingMeal = useCallback((log: LogEntry) => {
    if (log.eatenAt) return false;
    const rawTs = log.timestamp || log.createdAt;
    const ts = typeof rawTs === 'number' ? rawTs : Date.parse(String(rawTs || ''));
    if (!Number.isFinite(ts) || ts <= 0) return false;
    return (Date.now() - ts) < PENDING_WINDOW_MS;
  }, []);

  const mealLogs = useMemo(() => {
    return allMealLogs.filter(log => {
      if (activeFilter === 'eaten') return !isPendingMeal(log);
      if (activeFilter === 'pending') return isPendingMeal(log);
      if (activeFilter === 'bolus') return Boolean((log as any).bolus || (log as any).units || (log.type === 'bolus'));
      return true;
    });
  }, [allMealLogs, activeFilter, isPendingMeal]);

  const displayedMealLogs = useMemo(() => {
    return mealLogs.slice(0, visibleCount);
  }, [mealLogs, visibleCount]);

  useEffect(() => {
    if (!loadMoreRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) =>
            prev < mealLogs.length ? Math.min(prev + MEAL_PAGE_SIZE, mealLogs.length) : prev
          );
        }
      },
      { rootMargin: '300px' }
    );
    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [mealLogs.length]);

  const filterOptions: FilterChipOption[] = useMemo(() => {
    let eaten = 0;
    let pending = 0;
    let withBolus = 0;
    for (const l of allMealLogs) {
      if (isPendingMeal(l)) pending++;
      else eaten++;
      if ((l as any).bolus || (l as any).units || l.type === 'bolus') withBolus++;
    }
    return [
      { id: 'all', label: t('auto.wszystkie', { defaultValue: 'Wszystkie' }), count: allMealLogs.length },
      { id: 'eaten', label: t('auto.zjedzone', { defaultValue: 'Zjedzone' }), count: eaten },
      { id: 'pending', label: t('auto.oczekujace', { defaultValue: 'Oczekujące' }), count: pending },
      { id: 'bolus', label: t('auto.z_bolusem', { defaultValue: 'Z bolusem' }), count: withBolus },
    ];
  }, [allMealLogs, t, isPendingMeal]);

  const confirmMarkAsEaten = async (logItem: LogEntry) => {
    Haptics.success();
    const eatenTime = Date.now();
    const eatenTimeStr = new Date(eatenTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const eid = logItem.id || logItem.nsId || (logItem as any)._id;

    // 1. Zatrzymujemy stoper przedposiłkowy natychmiast
    cancelPreBolusTimer();

    // 2. Natychmiastowa aktualizacja lokalnego stanu Zustand
    if (eid) {
      useLogsStore.getState().updateLog(eid, { eatenAt: eatenTime });
    }

    // 3. Zapis do lokalnej bazy SQLite
    try {
      await dbService.saveLog({ ...logItem, eatenAt: eatenTime });
    } catch (e) {}

    // 4. Rozgłoszenie zdarzenia dla reszty aplikacji
    window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: eid, updates: { eatenAt: eatenTime } } }));

    // 5. Opcjonalna synchronizacja z Firestore
    try {
      if (user && logItem.id) {
        await updateDoc(doc(db, "users", getEffectiveUid(user), "logs", logItem.id), {
          eatenAt: eatenTime
        });
      }
    } catch (err) {
      console.warn("Firestore update skipped/offline for eatenAt:", err);
    }

    toast.success(t('history.marked_as_eaten', { 
      time: eatenTimeStr,
      defaultValue: `🍽️ Zapisano czas posiłku: ${eatenTimeStr} (trawienie ruszyło od teraz)`
    }));
  };

  const confirmBolusOnly = async (logItem: LogEntry) => {
    Haptics.medium();
    const eid = logItem.id || logItem.nsId || (logItem as any)._id;
    const updates: any = {
      linkedMeal: null,
      carbs: 0,
      polyols: null,
      protein: null,
      fat: null,
      items: [],
      userModified: true,
    };

    if (eid) {
      useLogsStore.getState().updateLog(eid, updates);
    }
    try {
      await dbService.saveLog({ ...logItem, ...updates });
    } catch {}
    window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: eid, updates } }));
    try {
      if (user && logItem.id) {
        await updateDoc(doc(db, "users", getEffectiveUid(user), "logs", logItem.id), updates);
      }
    } catch (err) {
      console.warn("Firestore update skipped/offline for bolus-only:", err);
    }
    toast.success(t('meal_history.bolus_only_done', { defaultValue: 'Usunięto posiłek — pozostawiono sam bolus' }));
  };

  const handleDelete = async (log: LogEntry) => {
    if (!user) return;
    try {
      const eid = log.id || log.nsId || (log as any)._id;
      if (!eid) return;
      const nsId = log.nsId || (log as any)._id;

      Haptics.medium();

      // 1. Natychmiastowe usunięcie ze stanu UI aplikacji
      window.dispatchEvent(new CustomEvent('localLogDelete', { detail: { id: eid, nsId } }));

      // 2. Trwałe usunięcie z lokalnej bazy SQLite
      await dbService.deleteLog(eid).catch(() => {});
      if (nsId && nsId !== eid) {
        await dbService.deleteLog(nsId).catch(() => {});
      }

      // 3. Trwałe usunięcie z IndexedDB
      await deleteLocalLog(eid).catch(() => {});
      if (nsId && nsId !== eid) {
        await deleteLocalLog(nsId).catch(() => {});
      }

      // 4. Usunięcie z serwera Nightscout (jeśli wpis pochodzi z pompy/NS)
      const targetNsId = nsId || (eid.startsWith('ns-') ? eid : null);
      if (targetNsId) {
        nightscoutService.deleteTreatment(targetNsId, nsSettings?.url, nsSettings?.secret).catch(err => console.warn("Failed NS delete", err));
      }

      // 5. Asynchroniczne usunięcie z Firestore (nie blokuje UI)
      const uid = getEffectiveUid(user);
      if (uid && log.id) {
        deleteDoc(doc(db, "users", uid, "logs", log.id)).catch(err => console.warn("Failed Firestore delete", err));
      }

      toast.success(t('auto.usunieto', { defaultValue: "Usunięto!" }), { id: "meal-delete" });
    } catch (e) {
      console.error("Meal delete error:", e);
      toast.error(t('auto.hist_del_err', { defaultValue: "Błąd usuwania" }), { id: "meal-delete" });
    }
  };

  if (mealLogs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-10 text-center opacity-50 mt-10">
        <Utensils size={48} className="text-slate-300 dark:text-slate-600 mb-4" />
        <h3 className="font-black text-lg text-slate-800 dark:text-white">{t('meal_history.no_meals_title', { defaultValue: 'Brak zapisanych posiłków' })}</h3>
        <p className="text-xs text-slate-500 mt-2">{t('meal_history.no_meals_desc', { defaultValue: 'Skomponuj posiłek na talerzu i dodaj go do historii.' })}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20 mt-4">
      {/* Modal edycji posiłku */}
      <AnimatePresence>
        {editingLog && (
          <MealEditModal
            log={editingLog}
            user={user}
            onClose={() => setEditingLog(null)}
          />
        )}
      </AnimatePresence>

      {/* Modal potwierdzenia zjedzenia posiłku w stylu Pixel */}
      <PixelAlertDialog
        isOpen={!!confirmEatenLog}
        onClose={() => setConfirmEatenLog(null)}
        onConfirm={async () => {
          const l = confirmEatenLog;
          setConfirmEatenLog(null);
          if (l) await confirmMarkAsEaten(l);
        }}
        title={t('meal_history.confirm_eaten_title', { defaultValue: 'Potwierdź zjedzenie posiłku' })}
        description={t('meal_history.confirm_eaten_desc', { 
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 
          defaultValue: `Czy chcesz oznaczyć, że ten posiłek został zjedzony teraz (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})?` 
        })}
        icon={Utensils}
        variant="amber"
        confirmLabel={t('meal_history.btn_confirm', { defaultValue: 'Tak, zjadłem' })}
        cancelLabel={t('meal_history.btn_cancel', { defaultValue: 'Anuluj' })}
      >
        {confirmEatenLog && (
          <div className="space-y-2 mt-2">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-800 text-left space-y-1">
              <p className="text-xs font-black dark:text-white truncate">
                {confirmEatenLog.name || confirmEatenLog.description || confirmEatenLog.linkedMeal?.name || (confirmEatenLog.items && confirmEatenLog.items.length > 0 ? confirmEatenLog.items.map((i: any) => i.name).filter(Boolean).join(', ') : 'Posiłek')}
              </p>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                <span>Wpis: {new Date(confirmEatenLog.timestamp || confirmEatenLog.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                <span>•</span>
                <span className="text-amber-500 font-black">
                  {Math.round((confirmEatenLog.linkedMeal?.carbs || (confirmEatenLog as any).carbs || (confirmEatenLog.type === 'meal' ? confirmEatenLog.value : 0) || 0) * 10) / 10}g W
                </span>
              </div>
            </div>

            <p className="text-[10px] text-slate-400 dark:text-slate-500 italic text-center">
              {t('meal_history.confirm_eaten_hint', { defaultValue: '💡 Od tego momentu aplikacja rozpocznie odliczanie czasu wchłaniania węglowodanów i wskaźnik trawienia (%) na Talerzu.' })}
            </p>
          </div>
        )}
      </PixelAlertDialog>

      {/* Modal szybkiego przełączenia na „Sam bolus” */}
      <PixelAlertDialog
        isOpen={!!confirmBolusOnlyLog}
        onClose={() => setConfirmBolusOnlyLog(null)}
        onConfirm={async () => {
          const l = confirmBolusOnlyLog;
          setConfirmBolusOnlyLog(null);
          if (l) await confirmBolusOnly(l);
        }}
        title={t('meal_history.bolus_only_title', { defaultValue: 'Pozostawić sam bolus?' })}
        description={t('meal_history.bolus_only_desc', { defaultValue: 'Usunie węglowodany i makroskładniki z tego wpisu, ale zostawi zarejestrowaną dawkę insuliny.' })}
        icon={Syringe}
        variant="primary"
        confirmLabel={t('meal_history.bolus_only_confirm', { defaultValue: 'Sam bolus' })}
        cancelLabel={t('meal_history.btn_cancel', { defaultValue: 'Anuluj' })}
      />

      <div
        style={cureStaggerDelay(220, !settings?.ecoMode).style}
        className={cn("flex flex-col gap-2 mb-4 px-2", cureStaggerDelay(220, !settings?.ecoMode).className)}
      >
        <h3 className="text-[11px] font-black uppercase tracking-widest text-slate-400">{t('meal_history.section_title', { defaultValue: 'Historia Twoich posiłków' })}</h3>
        <FilterChips
          options={filterOptions}
          selectedId={activeFilter}
          onSelect={(id) => setActiveFilter(id as any)}
        />
      </div>

      <div
        style={cureStaggerDelay(320, !settings?.ecoMode).style}
        className={cn("grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pixel-stretch-scroll", cureStaggerDelay(320, !settings?.ecoMode).className)}
      >
        <AnimatePresence initial={false}>
          {displayedMealLogs.map((log, idx) => (
            <motion.div
              key={log.id || log.nsId || `meal-${log.timestamp || log.createdAt}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94 }}
              transition={{ duration: 0.2 }}
            >
              <SwipeableItem id={log.id || log.nsId || `unknown-${log.timestamp}`} onDelete={() => handleDelete(log)}>
                <div
                  onClick={() => {
                    if (hasItems && onMergeToLog) {
                      onMergeToLog(log);
                    } else {
                      setEditingLog(log);
                    }
                  }}
                  className="bg-white/95 dark:bg-slate-900/75 border border-slate-200/60 dark:border-white/[0.07] p-4 sm:p-5 rounded-[2rem] flex items-center gap-4 group hover:border-amber-200 dark:hover:border-amber-500/30 transition-colors cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-inner shadow-slate-200 dark:shadow-slate-950 bg-amber-500/10 text-amber-500 shrink-0">
                    <Utensils size={20} strokeWidth={2.5} />
                  </div>
                  
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start mb-1">
                      <p className="text-sm font-black text-slate-800 dark:text-white truncate">
                        {log.name || log.description || (log.notes !== '<none>' ? log.notes : '') || log.linkedMeal?.name || (log.items && log.items.length > 0 ? log.items.map((i: any) => i.name).filter(Boolean).join(', ') : '') || t('auto.posilek', { defaultValue: "Posiłek" })}
                      </p>
                      <span className="text-[10px] font-bold text-slate-400 shrink-0 ml-2 mt-0.5">
                        {new Date(log.timestamp || log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    
                    {(() => {
                      const src = (log.type === 'bolus' && log.linkedMeal) ? log.linkedMeal : log;
                      const carbs = Math.round((src.carbs || (log.type === 'meal' ? log.value : 0) || 0) * 10) / 10;
                      const protein = Math.round((src.protein || 0) * 10) / 10;
                      const fat = Math.round((src.fat || 0) * 10) / 10;
                      const calories = Math.round(src.calories || (carbs > 0 || protein > 0 || fat > 0
                        ? carbs * 4 + protein * 4 + fat * 9
                        : 0));
                      return (
                        <div className="flex flex-wrap gap-2 mt-2">
                          {calories > 0 && (
                            <span className="text-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 px-2 py-0.5 rounded-md font-bold">
                              {calories} kcal
                            </span>
                          )}
                          {carbs > 0 && (
                            <span className="text-[10px] bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-md font-bold">
                              {carbs}g W
                            </span>
                          )}
                          {protein > 0 && (
                            <span className="text-[10px] bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2 py-0.5 rounded-md font-bold">
                              {protein}g B
                            </span>
                          )}
                          {fat > 0 && (
                            <span className="text-[10px] bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-md font-bold">
                              {fat}g T
                            </span>
                          )}
                          {log.value > 0 && log.type === 'bolus' && (
                            <span className="text-[10px] bg-accent-50 dark:bg-accent-500/10 text-accent-600 dark:text-accent-400 px-2 py-0.5 rounded-md font-bold flex items-center gap-1">
                              <Syringe size={10} /> {Number(log.value).toFixed(1).replace(/\.0$/, '')}j.
                            </span>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Przycisk Zjadłem teraz TYLKO na najnowszym posiłku (idx === 0) */}
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    {idx === 0 ? (
                      log.eatenAt ? (
                        <span className="text-[9.5px] font-black px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1 shadow-sm whitespace-nowrap">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          ✓ Zjedzono {new Date(log.eatenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            Haptics.light();
                            setConfirmEatenLog(log);
                          }}
                          className="text-[10px] font-black px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 active:scale-95 text-white shadow-md shadow-orange-500/20 border border-orange-400/40 transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap z-10"
                          title={t('auto.mh_eaten_title', { defaultValue: "Kliknij, aby oznaczyć moment rozpoczęcia jedzenia" })}
                        >
                          <Utensils size={12} strokeWidth={2.5} />
                          <span>{t('meal_history.btn_eaten_now', { defaultValue: 'Zjadłem teraz' })}</span>
                        </button>
                      )
                    ) : log.eatenAt ? (
                      <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 whitespace-nowrap">
                        ✓ {new Date(log.eatenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    ) : null}

                    {log.type === 'bolus' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          Haptics.light();
                          setConfirmBolusOnlyLog(log);
                        }}
                        className="w-9 h-9 rounded-full bg-sky-500/12 hover:bg-sky-500/22 text-sky-600 dark:text-sky-400 flex items-center justify-center transition-all active:scale-90 shrink-0 cursor-pointer"
                        title={t('meal_history.bolus_only_btn', { defaultValue: 'Usuń posiłek i zostaw sam bolus' })}
                        aria-label={t('meal_history.bolus_only_btn', { defaultValue: 'Usuń posiłek i zostaw sam bolus' })}
                      >
                        <Syringe size={15} />
                      </button>
                    )}

                    {hasItems && onMergeToLog && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onMergeToLog(log);
                        }}
                        className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-500/20 flex items-center justify-center transition-colors shrink-0 shadow-sm border border-slate-200 dark:border-slate-700"
                      >
                        <Plus size={20} />
                      </button>
                    )}
                  </div>
                </div>
              </SwipeableItem>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {visibleCount < mealLogs.length && (
        <div ref={loadMoreRef} className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setVisibleCount((prev) => Math.min(prev + MEAL_PAGE_SIZE, mealLogs.length));
            }}
            className="px-5 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-black text-slate-700 dark:text-slate-200 transition-all active:scale-95 cursor-pointer"
          >
            {t('auto.pokaz_wiecej', { defaultValue: 'Pokaż więcej' })} ({mealLogs.length - visibleCount})
          </button>
        </div>
      )}

      {/* Material 3 Expressive FAB */}
      <div className="fixed bottom-24 right-5 z-40">
        <ExpressiveFab
          label={t('meal_history.new_meal_btn', { defaultValue: 'Nowy Posiłek' })}
          icon={<Plus size={20} strokeWidth={2.5} />}
          expanded={fabExpanded}
          onClick={() => {
            useAppStore.getState().setActiveTab('plate');
          }}
          color="bg-amber-500 hover:bg-amber-600 text-white shadow-xl shadow-amber-500/30"
        />
      </div>
    </div>
  );
}
