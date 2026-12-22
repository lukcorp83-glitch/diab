import { useEffect } from 'react';
import React, { useState, useMemo } from 'react';
import BottomSheet from './common/BottomSheet';
import { LIB_BASE } from '../data/foodDatabase';
import { useLogsStore } from "../stores/useLogsStore";
import { useAuthStore } from '../stores/useAuthStore';
import { LogEntry, Product } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { Merge, AlertCircle, Plus, X, Search, CheckCircle2, Sparkles, Loader2 } from 'lucide-react';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

import { dbService } from "../services/databaseService";
import { geminiService } from "../services/gemini";
import { toast } from "react-hot-toast";
import { getEffectiveUid, cn } from "../lib/utils";
import { getRecentProducts } from "../lib/foodFavorites";
import { db } from "../lib/firebase";
import { doc, setDoc } from "firebase/firestore";
import { useBackButton } from "../hooks/useBackButton";

interface Props {
 user?: any;
 onAddCarbs?: () => void;
 onClose?: () => void;
 isModal?: boolean;
}

export default function UnlinkedCarbsWidget({ user: propUser, onAddCarbs, onClose, isModal }: Props) {
 useBackButton(!!isModal && !!onClose, onClose || (() => {}));
 const authUser = useAuthStore((state) => state.user);
 const user = propUser || authUser;
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const [dismissedId, setDismissedId] = useState<string | null>(() => {
 return sessionStorage.getItem('dismissed_unlinked_id');
 });
 
 const [searchQuery, setSearchQuery] = useState("");
 const [isSaving, setIsSaving] = useState(false);
 const [isAiEstimating, setIsAiEstimating] = useState(false);

  const handleDismiss = (id: string) => {
    setDismissedId(id);
    const now = Date.now();
    sessionStorage.setItem('capsule_unlinked_dismissed_time', now.toString());
    sessionStorage.setItem('dismissed_unlinked_id', id);
    onClose?.();
  };

 const latestUnlinked = useMemo(() => {
 const timeLimit = 3 * 60 * 60 * 1000; // 3 hours
 const now = Date.now();
 
 const unlinkedLogs = logs.filter(l => 
 (l.type === "bolus" || l.type === "meal") &&
 now - Number(l.timestamp) < timeLimit &&
 now - Number(l.timestamp) >= 0 &&
 (!l.items || l.items.length === 0) &&
 ((l as any).carbs > 0 || l.linkedMeal?.carbs > 0 || (l.type === "meal" && l.value > 0))
 ).sort((a,b) => b.timestamp - a.timestamp);

 return unlinkedLogs.length > 0 ? unlinkedLogs[0] : null;
 }, [logs]);

  const libBase = LIB_BASE;

  const recentProducts = useMemo(() => {
    const recents = getRecentProducts();
    const seen = new Set<string>();
    return recents.filter((p) => {
      const label = (p.namePl || p.name || '').trim().toLowerCase();
      if (!label || seen.has(label) || !p.carbs || p.carbs <= 0) return false;
      seen.add(label);
      return true;
    }).slice(0, 6);
  }, [latestUnlinked?.id]);

  const searchResults = useMemo(() => {
    if (!searchQuery.trim() || libBase.length === 0) return [];
    const q = searchQuery.toLowerCase();
    return libBase.filter(p => 
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.namePl && p.namePl.toLowerCase().includes(q)) ||
      (p.nameEn && p.nameEn.toLowerCase().includes(q))
    ).slice(0, 3);
  }, [searchQuery, libBase]);

 const handleQuickAdd = async (product: Product, targetCarbs: number) => {
 if (!user || !latestUnlinked) return;
 setIsSaving(true);
 
 try {
 const carbsPer100 = product.carbs || 1;
 const amount = Math.round((targetCarbs / carbsPer100) * 100) || 0;
 const computedFat = Math.round(((product.fat || 0) * amount) / 100 * 10) / 10 || 0;
 const computedProtein = Math.round(((product.protein || 0) * amount) / 100 * 10) / 10 || 0;
 const computedCalories = Math.round((targetCarbs * 4) + (computedProtein * 4) + (computedFat * 9));
 
 const newItems = JSON.parse(JSON.stringify([{
 product: product,
 amount: amount,
 unit: "g",
 manualFat: null,
 manualProtein: null
 }]));

 const mealName = product.name || product.namePl || t('auto.unlinked_custom_meal', { defaultValue: "Własny posiłek" });

 if (latestUnlinked.type === "meal") {
 const updatedLog = {
 ...latestUnlinked,
 items: newItems,
 carbs: targetCarbs,
 fat: computedFat,
 protein: computedProtein,
 calories: computedCalories,
 name: mealName,
 description: mealName,
 notes: mealName
 };
 await setDoc(doc(db, "users", getEffectiveUid(user), "logs", updatedLog.id), { ...updatedLog, userModified: true }, { merge: true });
 window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: updatedLog.id, updates: updatedLog } }));
 } else {
 const updatedBolus = {
 ...latestUnlinked,
 description: mealName,
 notes: mealName,
 linkedMeal: {
 carbs: targetCarbs,
 fat: computedFat,
 protein: computedProtein,
 calories: computedCalories,
 items: newItems,
 name: mealName
 }
 };
 await setDoc(doc(db, "users", getEffectiveUid(user), "logs", updatedBolus.id), { ...updatedBolus, userModified: true }, { merge: true });
 window.dispatchEvent(new CustomEvent('localLogUpdate', { detail: { id: updatedBolus.id, updates: updatedBolus } }));
 }
 
 toast.success(t('auto.zapisano_posilek', { defaultValue: `Obliczono i zapisano ${amount}g - ${product.name || product.namePl}` }));
 handleDismiss(latestUnlinked.id);
 } catch (e: any) {
 console.error(e);
 toast.error(t('auto.unlinked_err', { msg: e?.message || e || t('auto.unlinked_unknown_err', { defaultValue: 'Nieznany błąd zapisu' }), defaultValue: `Błąd: ${e?.message || e || 'Nieznany błąd zapisu'}` }));
 } finally {
 setIsSaving(false);
 }
 };

  const handleAiEstimate = async (nameToEstimate: string) => {
    if (!nameToEstimate.trim() || isAiEstimating || isSaving || !latestUnlinked) return;
    const carbs = Math.round(((latestUnlinked as any).carbs || latestUnlinked.linkedMeal?.carbs || (latestUnlinked.type === "meal" ? latestUnlinked.value : 0)) * 10) / 10;
    const mealName = nameToEstimate.trim();
    setIsAiEstimating(true);
    const toastId = toast.loading(t('auto.ai_szuka_informacji_o_posilku', { defaultValue: 'AI analizuje posiłek i wylicza makroskładniki...' }));

    try {
      const prompt = `Pacjent zjadł "${mealName}". Wiemy, że porcja ta zawiera DOKŁADNIE ${carbs}g węglowodanów.
Na podstawie typowych proporcji makroskładników dla "${mealName}", oszacuj ile gramów białka i tłuszczu zjadł w tej porcji, oraz podaj Indeks Glikemiczny (IG).
Odpowiedz WYŁĄCZNIE czystym formatem JSON (bez \`\`\`json):
{"protein": <liczba>, "fat": <liczba>, "ig": <liczba>}`;

      const response = await geminiService.generateContent(prompt);
      const match = response.match(/\{[\s\S]*\}/);
      let estimatedProtein = 0;
      let estimatedFat = 0;
      let estimatedIg = 50;

      if (match) {
        const json = JSON.parse(match[0]);
        estimatedProtein = Number(json.protein) || 0;
        estimatedFat = Number(json.fat) || 0;
        estimatedIg = Number(json.ig) || 50;
      }

      const customProduct = {
        id: "custom_" + Date.now(),
        namePl: mealName + " (AI)",
        name: mealName + " (AI)",
        carbs: carbs,
        fat: estimatedFat,
        protein: estimatedProtein,
        gi: estimatedIg
      };

      toast.dismiss(toastId);
      toast.success(t('auto.unlinked_ai_saved', { p: estimatedProtein, f: estimatedFat, ig: estimatedIg, defaultValue: `✨ Zapisano z AI! Białko: ${estimatedProtein}g, Tłuszcz: ${estimatedFat}g, IG: ${estimatedIg}` }));
      await handleQuickAdd(customProduct, carbs);
    } catch(err) {
      console.error(err);
      toast.dismiss(toastId);
      toast.error(t('auto.unlinked_ai_err', { defaultValue: "Błąd AI. Zapisano tylko węglowodany." }));
      const fallbackProduct = {
        id: "custom_" + Date.now(),
        namePl: mealName,
        name: mealName,
        carbs: carbs,
        fat: 0,
        protein: 0,
        gi: 50
      };
      await handleQuickAdd(fallbackProduct, carbs);
    } finally {
      setIsAiEstimating(false);
    }
  };

  if (!latestUnlinked || latestUnlinked.id === dismissedId) return null;

  const rawCarbs = (latestUnlinked as any).carbs || latestUnlinked.linkedMeal?.carbs || (latestUnlinked.type === "meal" ? latestUnlinked.value : 0);
  const carbs = Math.round(rawCarbs * 10) / 10;
  if (carbs <= 0) return null;
  const timeStr = new Date(latestUnlinked.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  const cardContent = (
    <motion.div
      initial={isModal ? { opacity: 0, y: 24, scale: 0.98 } : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={isModal ? { opacity: 0, y: 24, scale: 0.98 } : { opacity: 0, y: -10, scale: 0.98 }}
      className={cn(
        "bg-white/95 dark:bg-slate-900/95 rounded-[2rem] p-5 sm:p-6 relative overflow-hidden text-slate-900 dark:text-white",
        isModal
          ? "w-full max-w-md mx-auto border-0"
          : "mx-4 mt-2 border border-slate-200/70 dark:border-white/[0.08] shadow-[0_10px_28px_-10px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.6)]"
      )}
    >
      <button
        onClick={() => handleDismiss(latestUnlinked.id)}
        className="absolute top-4 right-4 z-20 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full cursor-pointer"
        title={t('auto.unlinked_skip_title', { defaultValue: "Pomiń ten posiłek" })}
      >
        <X size={16} strokeWidth={2.5} />
      </button>

      <div className="relative z-10 flex flex-col items-start gap-3.5">
        <div className="flex flex-col gap-1 w-full">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-xl bg-accent-500/12 text-accent-600 dark:text-accent-400 shrink-0">
              <Merge size={13} />
            </span>
            <span className="text-[10px] font-black uppercase tracking-widest text-accent-600 dark:text-accent-400">
              {t('auto.oczekujący_posiłek', { defaultValue: i18n.t('auto.oczekujacy_posilek', { defaultValue: "Oczekujący Posiłek" }) })}
            </span>
          </div>

          <h3 className="text-lg font-black text-slate-900 dark:text-white leading-tight mt-1 pr-8">
            {t('auto.podano', { defaultValue: 'Podano' })} {carbs} {t('auto.g_węglowodanów_o', { defaultValue: i18n.t('auto.g_weglowodanow_o', { defaultValue: "g węglowodanów o" }) })} {timeStr}
          </h3>

          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 pr-4 leading-relaxed mt-0.5 mb-2">
            {t('auto.ten_wpis_z_pompy_nie_zawiera_inform', { defaultValue: i18n.t('auto.ten_wpis_z_pompy_nie_zawi', { defaultValue: "Wpis z pompy nie zawiera składników. Wpisz nazwę posiłku lub wybierz ostatni produkt:" }) })}
          </p>

          {/* Search / AI Input */}
          <div className="relative w-full mb-2">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && searchQuery.trim().length > 0) {
                  handleAiEstimate(searchQuery.trim());
                }
              }}
              placeholder={t('auto.co_zjadles', { defaultValue: "Wpisz co zjadłeś (np. pizza, jabłko)..." })}
              className="w-full bg-slate-100 dark:bg-slate-800/80 text-slate-900 dark:text-white placeholder-slate-400 rounded-2xl py-3 pl-10 pr-12 text-[12px] font-bold outline-none focus:ring-2 focus:ring-accent-500/40 transition-all border border-slate-200/80 dark:border-slate-700/70"
            />
            {searchQuery.trim().length > 0 && (
              <button
                onClick={() => handleAiEstimate(searchQuery.trim())}
                disabled={isAiEstimating || isSaving}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 bg-accent-500 hover:bg-accent-600 text-white p-1.5 rounded-xl shadow-sm transition-transform active:scale-90 flex items-center justify-center cursor-pointer"
                title={t('auto.unlinked_est_ai', { defaultValue: "Oszacuj z AI" })}
              >
                {isAiEstimating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              </button>
            )}
          </div>

          {/* Real Recent Products (fallback to starter AI chips when empty) */}
          {searchQuery.trim().length === 0 && (
            <div className="flex flex-col gap-1.5 w-full mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 flex items-center gap-1">
                <Sparkles size={11} className="text-accent-500" />
                {recentProducts.length > 0
                  ? t('auto.unlinked_recent_label', { defaultValue: "Ostatnie produkty:" })
                  : t('auto.unlinked_quick_ai', { defaultValue: "Szybkie propozycje AI:" })}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {recentProducts.length > 0 ? (
                  recentProducts.map((p) => {
                    const label = i18n.language?.startsWith('en') ? (p.nameEn || p.name || p.namePl) : (p.namePl || p.name);
                    return (
                      <button
                        key={p.id || label}
                        disabled={isSaving || isAiEstimating}
                        onClick={() => handleQuickAdd(p, carbs)}
                        className="text-[10.5px] font-bold bg-slate-100 hover:bg-accent-500/12 dark:bg-slate-800 dark:hover:bg-accent-500/20 text-slate-700 dark:text-slate-200 hover:text-accent-700 dark:hover:text-accent-300 active:scale-95 px-2.5 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 transition-all cursor-pointer truncate max-w-[160px]"
                      >
                        {label}
                      </button>
                    );
                  })
                ) : (
                  ['Kanapka', 'Banan', 'Pizza', 'Jabłko', 'Makaron', 'Owsianka'].map((item) => (
                    <button
                      key={item}
                      disabled={isSaving || isAiEstimating}
                      onClick={() => {
                        setSearchQuery(item);
                        handleAiEstimate(item);
                      }}
                      className="text-[10.5px] font-bold bg-slate-100 hover:bg-accent-500/12 dark:bg-slate-800 dark:hover:bg-accent-500/20 text-slate-700 dark:text-slate-200 hover:text-accent-700 dark:hover:text-accent-300 active:scale-95 px-2.5 py-1.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 transition-all cursor-pointer"
                    >
                      {item}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Search Results from Local Food Database */}
          {searchResults.length > 0 && (
            <div className="flex flex-col gap-1.5 w-full mb-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {t('auto.unlinked_from_db', { defaultValue: "Z bazy produktów:" })}
              </span>
              {searchResults.map(p => {
                const amount = Math.round((carbs / (p.carbs || 1)) * 100);
                return (
                  <button
                    key={p.id}
                    disabled={isSaving || isAiEstimating}
                    onClick={() => handleQuickAdd(p, carbs)}
                    className="flex items-center justify-between bg-slate-100/90 hover:bg-slate-200/80 dark:bg-slate-800/80 dark:hover:bg-slate-700/80 px-3 py-2.5 rounded-xl transition-colors text-left cursor-pointer border border-slate-200/60 dark:border-slate-700/50"
                  >
                    <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-[180px]">{p.name || p.namePl}</span>
                    <span className="text-[10px] font-black text-accent-600 dark:text-accent-400 bg-accent-500/10 px-2 py-0.5 rounded-lg shrink-0 flex items-center gap-1 tabular-nums">
                      {amount}g <CheckCircle2 size={10} />
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* AI Loader */}
          {(isAiEstimating || isSaving) && (
            <div className="flex items-center gap-3 bg-accent-500/10 border border-accent-500/20 p-3 rounded-2xl w-full mt-1">
              <Loader2 size={18} className="animate-spin text-accent-500 shrink-0" />
              <div className="flex flex-col">
                <span className="text-[12px] font-black text-slate-900 dark:text-white">{t('auto.unlinked_ai_loading', { defaultValue: "AI szuka i wylicza makroskładniki..." })}</span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">{t('auto.unlinked_ai_loading_sub', { defaultValue: "GlikoSense dopasowuje wartości odżywcze" })}</span>
              </div>
            </div>
          )}

          {/* Prominent AI Generator Button when query is present */}
          {searchQuery.trim().length > 0 && !isAiEstimating && (
            <button
              disabled={isSaving || isAiEstimating}
              onClick={() => handleAiEstimate(searchQuery.trim())}
              className="flex items-center justify-between bg-accent-500/10 hover:bg-accent-500/18 active:scale-95 px-3.5 py-2.5 rounded-2xl transition-all text-left mt-1 border border-accent-500/25 w-full cursor-pointer"
            >
              <span className="text-[11px] font-black text-accent-700 dark:text-accent-300 truncate flex items-center gap-2">
                <Sparkles size={14} className="text-accent-500 shrink-0" />
                {t('auto.wygeneruj_z_ai', { defaultValue: 'Wygeneruj makro (AI):' })} "{searchQuery.trim()}"
              </span>
              <span className="text-[10px] font-black text-accent-700 dark:text-accent-300 bg-white/80 dark:bg-slate-900/70 px-2 py-0.5 rounded-lg shrink-0 tabular-nums">
                {carbs}g W
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full pt-1">
          <button
            onClick={onAddCarbs}
            className="flex-1 bg-accent-500 hover:bg-accent-600 text-white font-black text-[11px] uppercase tracking-widest py-3 px-4 rounded-2xl flex justify-center items-center gap-2 transition-all active:scale-95 shadow-sm cursor-pointer"
          >
            <Plus size={16} />
            {t('auto.ułóż_posiłek_na_talerzu', { defaultValue: i18n.t('auto.uloz_posilek_na_talerzu', { defaultValue: "Talerz (Ręcznie)" }) })}
          </button>
          <button
            onClick={() => handleDismiss(latestUnlinked.id)}
            className="px-4 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-[11px] uppercase tracking-wider rounded-2xl transition-all active:scale-95 cursor-pointer"
          >
            {t('auto.unlinked_skip', { defaultValue: "Pomiń" })}
          </button>
        </div>
      </div>
    </motion.div>
  );

  if (isModal) {
    return (
      <BottomSheet
        isOpen={true}
        onClose={() => onClose?.()}
        zIndexClass="z-[99999]"
        maxWidthClass="max-w-md"
        variant="solid"
        noPadding
        className="overflow-hidden"
      >
        {cardContent}
      </BottomSheet>
    );
  }

  return (
    <AnimatePresence>
      {cardContent}
    </AnimatePresence>
  );
}
