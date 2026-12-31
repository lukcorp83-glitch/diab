import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { 
  Heart, Utensils, Clock, AlertTriangle, ShieldCheck, Flame, 
  TrendingUp, Droplet, Activity, Sparkles, Plus, Check, Info 
} from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, auth } from '../../lib/firebase';
import { getEffectiveUid } from '../../lib/utils';
import { Haptics } from '../../lib/haptics';
import { UserSettings } from '../../types';
import { toast } from 'react-hot-toast';
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";

interface DietSpecificWidgetsProps {
  activeDietId: string;
  settings?: UserSettings;
  logs?: any[];
}

export function DietSpecificWidgets({ activeDietId, settings, logs = [] }: DietSpecificWidgetsProps) {
  const { t } = useTranslation();

  // Stan dla pomiaru ketonów (Keto)
  const [ketoneVal, setKetoneVal] = useState<string>('');
  const [ketoneLog, setKetoneLog] = useState<{ val: number; date: string }[]>(() => {
    try {
      const saved = localStorage.getItem('diacontrol_ketone_logs');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Stan dla kalkulatora WBT (Keto/Low-Carb)
  const [wbtFat, setWbtFat] = useState<number>(30);
  const [wbtProtein, setWbtProtein] = useState<number>(35);

  // Stan dla timera IF (Post Przerywany) - zapisywany w localStorage
  const [ifState, setIfState] = useState<{ isFasting: boolean; startHour: number }>(() => {
    try {
      const saved = localStorage.getItem('glikocontrol_if_state');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          isFasting: typeof parsed.isFasting === 'boolean' ? parsed.isFasting : true,
          startHour: typeof parsed.startHour === 'number' ? parsed.startHour : 10,
        };
      }
    } catch {}
    return { isFasting: true, startHour: 10 };
  });

  const updateIfState = (next: { isFasting: boolean; startHour: number }) => {
    setIfState(next);
    try {
      localStorage.setItem('glikocontrol_if_state', JSON.stringify(next));
    } catch {}
    const uid = getEffectiveUid(auth.currentUser);
    if (uid) {
      setDoc(doc(db, 'users', uid, 'settings', 'profile'), { ifState: next }, { merge: true }).catch(() => {});
    }
  };

  // Synchronizuj ketony oraz okno IF z profilu w chmurze (jeśli zapisane na innym urządzeniu)
  useEffect(() => {
    const cloudKetones = (settings as any)?.ketoneLogs;
    if (Array.isArray(cloudKetones) && cloudKetones.length > 0 && ketoneLog.length === 0) {
      setKetoneLog(cloudKetones.slice(0, 5));
      try { localStorage.setItem('diacontrol_ketone_logs', JSON.stringify(cloudKetones.slice(0, 5))); } catch {}
    }
    const cloudIf = (settings as any)?.ifState;
    if (cloudIf && typeof cloudIf.startHour === 'number') {
      const nextIf = {
        isFasting: typeof cloudIf.isFasting === 'boolean' ? cloudIf.isFasting : true,
        startHour: cloudIf.startHour,
      };
      setIfState(nextIf);
      try { localStorage.setItem('glikocontrol_if_state', JSON.stringify(nextIf)); } catch {}
    }
  }, [(settings as any)?.ketoneLogs, (settings as any)?.ifState]);

  // Obliczenia Kcal i Makro z dzisiejszych logów
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  let todayCarbs = 0;
  let todayProtein = 0;
  let todayFat = 0;
  let todayFiber = 0;
  let hasFiberData = false;

  (logs || []).forEach(l => {
    const ts = l.timestamp || l.createdAt || 0;
    if (ts >= todayMs) {
      const src = (l.type === 'bolus' && l.linkedMeal) ? l.linkedMeal : l;
      if (l.type === 'meal' || (l.type === 'bolus' && l.linkedMeal)) {
        todayCarbs += src.carbs || (l.type === 'meal' ? (l.value || 0) : 0);
        todayProtein += src.protein || 0;
        todayFat += src.fat || 0;
        if (typeof src.fiber === 'number' && src.fiber > 0) {
          todayFiber += src.fiber;
          hasFiberData = true;
        }
      }
    }
  });

  todayCarbs = Math.round(todayCarbs);
  todayProtein = Math.round(todayProtein);
  todayFat = Math.round(todayFat);
  todayFiber = Math.round(todayFiber);

  // Zapis ketonów
  const handleAddKetone = () => {
    const num = parseFloat(ketoneVal.replace(',', '.'));
    if (isNaN(num) || num <= 0 || num > 10) {
      toast.error(t('auto.wprowadź_poprawny_poziom_ket', { defaultValue: 'Wprowadź poprawny poziom ciał ketonowych (0.1 - 10.0 mmol/L)' }));
      return;
    }
    Haptics.success();
    const newLog = { val: num, date: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) };
    const updated = [newLog, ...ketoneLog.slice(0, 4)];
    setKetoneLog(updated);
    try {
      localStorage.setItem('diacontrol_ketone_logs', JSON.stringify(updated));
    } catch {}
    const uid = getEffectiveUid(auth.currentUser);
    if (uid) {
      setDoc(doc(db, 'users', uid, 'settings', 'profile'), { ketoneLogs: updated }, { merge: true }).catch(() => {});
    }
    setKetoneVal('');
    toast.success(t('auto.diet_ketone_saved', { val: num, defaultValue: `Zapisano pomiar ketonów: ${num} mmol/L` }));
  };

  // Obliczanie WBT (1 WBT = 100 kcal z białka i tłuszczu: 1g tłuszczu = 9 kcal, 1g białka = 4 kcal)
  const calculatedWBT = Math.round(((wbtFat * 9 + wbtProtein * 4) / 100) * 10) / 10;
  const suggestedSquareHours = Math.min(5, Math.max(2, Math.round(calculatedWBT * 0.8 + 1.5)));

  // --- WIDŻET 1: KETO / LOW-CARB ---
  if (activeDietId === 'keto') {
    const latestKetone = ketoneLog.length > 0 ? ketoneLog[0].val : null;
    const isOptimalKeto = latestKetone !== null && latestKetone >= 0.5 && latestKetone <= 3.0;
    const isWarningHigh = latestKetone !== null && latestKetone > 3.0;

    return (
      <div className="space-y-4">
        {/* Karta Ketonów */}
        <div className="bg-gradient-to-br from-red-50 to-orange-50 dark:from-red-950/30 dark:to-orange-950/20 rounded-2xl p-4 border-0 shadow-sm glass-target">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-rose-500 text-white rounded-xl shadow-sm">
                <Flame size={18} />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_ketone_title', { defaultValue: 'Dziennik Ketonów (Beta-Hydroxybutyrate)' })}</h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{t('auto.diet_ketone_sub', { defaultValue: 'Wskaźnik Ketozy Odżywczej (mmol/L)' })}</p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
              latestKetone === null
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                : isOptimalKeto
                  ? 'bg-emerald-500 text-white'
                  : isWarningHigh
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}>
              {latestKetone === null
                ? t('auto.diet_keto_no_data', { defaultValue: 'Brak pomiaru' })
                : isOptimalKeto
                  ? t('auto.diet_keto_optimal', { defaultValue: '🟢 Ketoza Odżywcza' })
                  : isWarningHigh
                    ? t('auto.diet_keto_high', { defaultValue: '⚠️ Wysokie Ketony' })
                    : t('auto.diet_keto_adapt', { defaultValue: 'Adaptacja' })}
            </span>
          </div>

          <div className="flex items-center gap-2 mb-3">
            <input 
              type="number"
              step="0.1"
              value={ketoneVal}
              onChange={(e) => setKetoneVal(e.target.value)}
              placeholder={t('auto.diet_keto_placeholder', { defaultValue: 'np. 1.5 mmol/L' })}
              className="flex-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-500"
            />
            <button 
              onClick={handleAddKetone}
              className="bg-rose-500 hover:bg-rose-600 active:scale-95 text-white font-black text-xs px-4 py-2 rounded-xl shadow-sm transition-all flex items-center gap-1"
            >
              <Plus size={14} /> {t('auto.qa_add', { defaultValue: 'Dodaj' })}
            </button>
          </div>

          {/* Ostatni pomiar i norma */}
          <div className="bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm rounded-xl p-3 border-0 shadow-xs flex items-center justify-between text-xs">
            <span className="font-bold text-slate-600 dark:text-slate-400">{t('auto.diet_last_reading', { defaultValue: 'Ostatni Pomiar:' })}</span>
            {latestKetone !== null ? (
              <span className="font-black text-red-600 dark:text-red-400 text-sm">{latestKetone} mmol/L</span>
            ) : (
              <span className="font-bold text-slate-400 text-xs">{t('auto.diet_keto_empty', { defaultValue: 'Brak zapisanych pomiarów' })}</span>
            )}
            <span className="text-[10px] font-bold text-slate-400">{t('auto.diet_keto_target', { defaultValue: 'Cel: 0.5 – 3.0 mmol/L' })}</span>
          </div>
        </div>

        {/* Kalkulator WBT (Wymienniki Białkowo-Tłuszczowe) */}
        <div className="bg-slate-100/85 dark:bg-slate-800/60 rounded-2xl p-4 border-0 shadow-xs glass-target space-y-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} className="text-red-500" />
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_wbt_title', { defaultValue: 'Kalkulator WBT i Okno Wchłaniania' })}</h4>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">{t('auto.diet_fat_g', { defaultValue: 'Tłuszcz w posiłku (g):' })}</label>
              <input 
                type="number"
                value={wbtFat}
                onChange={(e) => setWbtFat(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1">{t('auto.diet_protein_g', { defaultValue: 'Białko w posiłku (g):' })}</label>
              <input 
                type="number"
                value={wbtProtein}
                onChange={(e) => setWbtProtein(Math.max(0, parseFloat(e.target.value) || 0))}
                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 font-bold"
              />
            </div>
          </div>

          <div className="bg-red-50/90 dark:bg-red-950/40 rounded-xl p-3 border-0 shadow-xs flex items-center justify-between text-xs">
            <div>
              <span className="text-[10px] font-bold text-slate-500 block">{t('auto.diet_wbt_calc', { defaultValue: 'Wyliczone WBT:' })}</span>
              <span className="font-black text-red-600 dark:text-red-400 text-base">{calculatedWBT} WBT</span>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-slate-500 block">{t('auto.diet_wbt_window', { defaultValue: 'Orientacyjne okno (Dual-Wave):' })}</span>
              <span className="font-black text-slate-900 dark:text-white text-xs">{t('auto.diet_wbt_hours', { hours: suggestedSquareHours, defaultValue: `Czas: ${suggestedSquareHours}h (Dual-Wave)` })}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- WIDŻET 2: TALERZ DIABETOLOGICZNY ---
  if (activeDietId === 'plate') {
    const totalMacros = (todayCarbs * 4 + todayProtein * 4 + todayFat * 9) || 1;
    const carbPct = Math.round(((todayCarbs * 4) / totalMacros) * 100);
    const proteinPct = Math.round(((todayProtein * 4) / totalMacros) * 100);
    const fatPct = Math.round(((todayFat * 9) / totalMacros) * 100);

    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/20 rounded-2xl p-4 border-0 shadow-sm glass-target">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 bg-sky-500/12 text-sky-600 dark:text-sky-400 rounded-xl">
              <Utensils size={18} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_plate_title', { defaultValue: 'Rozkład makroskładników dzisiaj' })}</h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{t('auto.diet_plate_goal', { defaultValue: 'Udział energii z W / B / T (zasada talerza: ½ warzyw, ¼ białka, ¼ węgli złożonych)' })}</p>
            </div>
          </div>

          {/* Pasek postępu proporcji makro */}
          <div className="h-4 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden flex mb-3 shadow-inner">
            <div style={{ width: `${Math.min(100, carbPct)}%` }} className="bg-amber-500 transition-all duration-500" title={t('auto.diet_carbs_full', { defaultValue: 'Węglowodany' })} />
            <div style={{ width: `${Math.min(100, proteinPct)}%` }} className="bg-sky-500 transition-all duration-500" title={t('auto.diet_protein_full', { defaultValue: 'Białko' })} />
            <div style={{ width: `${Math.min(100, fatPct)}%` }} className="bg-rose-500 transition-all duration-500" title={t('auto.diet_fat_full', { defaultValue: 'Tłuszcze' })} />
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs font-bold">
            <div className="bg-white/90 dark:bg-slate-900/85 p-2 rounded-xl border-0 shadow-xs">
              <span className="text-amber-600 dark:text-amber-400 font-black block">{todayCarbs}g ({carbPct}%)</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-widest">{t('auto.diet_carbs_short', { defaultValue: 'Węgle' })}</span>
            </div>
            <div className="bg-white/90 dark:bg-slate-900/85 p-2 rounded-xl border-0 shadow-xs">
              <span className="text-sky-600 dark:text-sky-400 font-black block">{todayProtein}g ({proteinPct}%)</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-widest">{t('auto.diet_protein_full', { defaultValue: 'Białko' })}</span>
            </div>
            <div className="bg-white/90 dark:bg-slate-900/85 p-2 rounded-xl border-0 shadow-xs">
              <span className="text-rose-600 dark:text-rose-400 font-black block">{todayFat}g ({fatPct}%)</span>
              <span className="text-[9px] text-slate-400 uppercase tracking-widest">{t('auto.diet_fat_short', { defaultValue: 'Tłuszcz' })}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- WIDŻET 3: INTERMITTENT FASTING (POST PRZERYWANY) ---
  if (activeDietId === 'if') {
    const endHour = (ifState.startHour + 8) % 24;
    const pad = (h: number) => String(h).padStart(2, '0');
    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/20 rounded-2xl p-4 border-0 shadow-sm glass-target">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 rounded-xl">
                <Clock size={18} />
              </div>
              <div>
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_if_title', { defaultValue: 'Licznik Postu Przerywanego (16/8)' })}</h4>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{t('auto.diet_if_sub', { defaultValue: 'Status Okna Żywieniowego' })}</p>
              </div>
            </div>
            <button 
              onClick={() => {
                Haptics.medium();
                const nextFast = !ifState.isFasting;
                updateIfState({ ...ifState, isFasting: nextFast });
                toast.success(nextFast ? t('auto.diet_if_toast_fast', { defaultValue: 'Rozpoczęto post (16h)' }) : t('auto.diet_if_toast_eat', { defaultValue: 'Rozpoczęto okno jedzenia (8h)' }));
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider transition-all active:scale-95 shrink-0 whitespace-nowrap ${
                ifState.isFasting
                  ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                  : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
              }`}
            >
              {ifState.isFasting ? t('auto.diet_if_fast_btn', { defaultValue: '🌙 Post (16h)' }) : t('auto.diet_if_eat_btn', { defaultValue: '🍽️ Okno Jedzenia (8h)' })}
            </button>
          </div>

          <div className="bg-white/90 dark:bg-slate-900/85 rounded-xl p-3 border-0 shadow-xs text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div>
                <span className="text-[10px] font-bold text-slate-500 block">{t('auto.diet_if_window_label', { defaultValue: 'Twoje okno jedzenia (8h):' })}</span>
                <span className="font-black text-purple-600 dark:text-purple-400 tabular-nums">{pad(ifState.startHour)}:00 – {pad(endHour)}:00</span>
              </div>
              <select
                aria-label={t('auto.diet_if_start_hour', { defaultValue: 'Godzina startu okna jedzenia' })}
                value={ifState.startHour}
                onChange={(e) => updateIfState({ ...ifState, startHour: Number(e.target.value) })}
                className="bg-slate-100 dark:bg-slate-800 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-200 border-0 outline-none"
              >
                {[6, 7, 8, 9, 10, 11, 12, 13, 14].map((h) => (
                  <option key={h} value={h}>{pad(h)}:00</option>
                ))}
              </select>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-slate-500 block">{t('auto.diet_if_safety_label', { defaultValue: 'Uwaga na niskie odczyty:' })}</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <Check size={12} /> {t('auto.diet_if_safety_note', { defaultValue: 'Przerwij post przy <70 mg/dL' })}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // --- WIDŻET 4: DASH / ŚRÓDZIEMNOMORSKA ---
  if (activeDietId === 'dash') {
    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/20 rounded-2xl p-4 border-0 shadow-sm glass-target">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 bg-emerald-500 text-white rounded-xl shadow-sm">
              <Heart size={18} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_dash_title', { defaultValue: 'Licznik Błonnika (DASH)' })}</h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{t('auto.diet_dash_sub', { defaultValue: 'Zapisany błonnik w dzisiejszym dzienniku' })}</p>
            </div>
          </div>

          <div className="bg-white/90 dark:bg-slate-900/85 rounded-xl p-3 border-0 shadow-xs flex items-center justify-between gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold text-slate-500 block">{t('auto.diet_dash_today', { defaultValue: 'Dzisiejszy błonnik:' })}</span>
              {hasFiberData ? (
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm">{t('auto.diet_dash_goal', { val: todayFiber, defaultValue: `${todayFiber}g / 30g celu` })}</span>
              ) : (
                <span className="font-bold text-slate-400 text-[11px]">{t('auto.diet_dash_no_fiber', { defaultValue: 'Brak danych o błonniku w dzisiejszych wpisach' })}</span>
              )}
            </div>
            {hasFiberData && (
              <div className="w-1/2">
                <div className="h-2.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div style={{ width: `${Math.min(100, (todayFiber / 30) * 100)}%` }} className="h-full bg-emerald-500 transition-all" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- WIDŻET 5: BEZGLUTENOWA / CELIAKIA ---
  if (activeDietId === 'gluten') {
    return (
      <div className="space-y-4">
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/20 rounded-2xl p-4 border-0 shadow-sm glass-target">
          <div className="flex items-center gap-2 mb-3">
            <div className="p-2 bg-amber-500 text-white rounded-xl shadow-sm">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">{t('auto.diet_gf_title', { defaultValue: 'Wskaźnik Indeksu Zamienników Gluten-Free' })}</h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold">{t('auto.diet_gf_sub', { defaultValue: 'Porównanie Mąk o Wysokim i Niskim GI' })}</p>
            </div>
          </div>

          <div className="bg-white/90 dark:bg-slate-900/85 rounded-xl p-3 border-0 shadow-xs text-xs space-y-1.5">
            <div className="flex justify-between items-center text-amber-900 dark:text-amber-200 font-bold">
              <span>{t('auto.diet_gf_rice', { defaultValue: '⚠️ Mąka Ryżowa / Kukurydziana:' })}</span>
              <span className="text-rose-500 font-black">{t('auto.diet_gf_rice_gi', { defaultValue: 'GI 85 – 95 (Wysoki skok)' })}</span>
            </div>
            <div className="flex justify-between items-center text-emerald-800 dark:text-emerald-300 font-bold">
              <span>{t('auto.diet_gf_buckwheat', { defaultValue: '🟢 Mąka Gryczana / Migdałowa:' })}</span>
              <span className="text-emerald-600 font-black">{t('auto.diet_gf_buckwheat_gi', { defaultValue: 'GI 35 – 50 (Płaski wykres)' })}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
}

export default DietSpecificWidgets;
