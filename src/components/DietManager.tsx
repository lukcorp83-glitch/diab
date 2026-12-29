import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User } from 'firebase/auth';
import { doc, setDoc, getDoc, collection, addDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { getEffectiveUid, cn } from '../lib/utils';
import { CURE_SPRING_SOFT, cureStaggerDelay } from '../lib/cureMotion';
import { CureCardSkeleton, CureWaveLoader } from './common/CureSkeleton';
import { UserSettings } from '../types';
import { geminiService } from '../services/gemini';
import { Loader2, Zap, Target, Edit2, ChevronDown, ChevronUp, Sparkles, Heart, RefreshCw, ChefHat, Info, Bookmark, Check, Trash2, BookOpen, Utensils } from 'lucide-react';
import { Haptics } from '../lib/haptics';
import { toast } from 'react-hot-toast';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

import { useQueryClient } from '@tanstack/react-query';

interface DietManagerProps {
 user?: User | null;
 settings: UserSettings;
 activeDietData: any;
}

export default function DietManager({ user, settings, activeDietData }: DietManagerProps) {
 const { t } = useTranslation();
 const queryClient = useQueryClient();
 const [tdee, setTdee] = useState<number | ''>(settings?.tdee || '');
 const [isEditingTdee, setIsEditingTdee] = useState(!settings?.tdee);
 const [isLoadingPlan, setIsLoadingPlan] = useState(false);
 const [mealPlan, setMealPlan] = useState<any>(null);
 const [expandedDay, setExpandedDay] = useState<number | null>(1);
 const [savedMealIds, setSavedMealIds] = useState<Set<string>>(new Set());

 const [allergies, setAllergies] = useState<string>(settings?.allergies || '');
 const [replacingMeal, setReplacingMeal] = useState<{dayIdx: number, mealIdx: number} | null>(null);

 const [singleMealResult, setSingleMealResult] = useState<any>(null);
 const [singleMealType, setSingleMealType] = useState<string>('Obiad'); // Default
 const [isLoadingSingleMeal, setIsLoadingSingleMeal] = useState(false);

 useEffect(() => {
 // Najpierw lokalna pamięć, a w razie braku lub aktualizacji — chmura (sync telefon ↔ PC)
 const saved = localStorage.getItem(`glikosfera_mealplan_${activeDietData.id}`);
 if (saved) {
 try {
 setMealPlan(JSON.parse(saved));
 return;
 } catch (e) {}
 }
 const cloudPlan = (settings as any)?.dietMealPlans?.[activeDietData.id];
 if (cloudPlan && cloudPlan.days) {
 setMealPlan(cloudPlan);
 try {
 localStorage.setItem(`glikosfera_mealplan_${activeDietData.id}`, JSON.stringify(cloudPlan));
 } catch {}
 }
 }, [activeDietData.id, (settings as any)?.dietMealPlans]);

 const saveTdeeAndAllergies = async () => {
 if (!tdee || Number(tdee) < 500) {
 toast.error(i18n.t('auto.bledna_wartosc_tdee', { defaultValue: i18n.t('auto.bledna_wartosc_tdee', { defaultValue: "Błędna wartość TDEE" }) }));
 return;
 }
 
 Haptics.medium();
 
 const effectiveUser = user || auth.currentUser;
 const targetUid = getEffectiveUid(effectiveUser);

 try {
 const updated = { ...settings, tdee: Number(tdee), allergies };
 if (targetUid) {
 await setDoc(doc(db, 'users', targetUid, 'settings', 'profile'), updated, { merge: true });
 }
 setIsEditingTdee(false);
 toast.success('Zapisano ustawienia');
 } catch (e) {
 console.error("Error saving settings", e);
 toast.error(i18n.t('auto.nie_udalo_sie_zapisac_ustawien', { defaultValue: i18n.t('auto.nie_udalo_sie_zapisac_ust', { defaultValue: "Nie udało się zapisać ustawień" }) }));
 }
 };

 const generatePlan = async () => {
    const effectiveTdee = Number(tdee) || Number(settings?.tdee) || 2000;
    if (effectiveTdee < 800) {
      toast.error('Ustaw poprawne zapotrzebowanie kaloryczne (np. 2000 kcal)');
      setIsEditingTdee(true);
      return;
    }

    const effectiveUser = user || auth.currentUser;
    const targetUid = getEffectiveUid(effectiveUser);

    if (!settings.tdee || settings.tdee !== effectiveTdee) {
      try {
        const updated = { ...settings, tdee: effectiveTdee, allergies };
        if (targetUid) {
          setDoc(doc(db, 'users', targetUid, 'settings', 'profile'), updated, { merge: true }).catch(() => {});
        }
      } catch(e) {}
    }
 
    Haptics.impact();
    setIsLoadingPlan(true);
 
    const plan = await geminiService.generateMealPlan(activeDietData.name, effectiveTdee, 3, settings?.allergies || allergies);
 
 if (plan && plan.days) {
 setMealPlan(plan);
 localStorage.setItem(`glikosfera_mealplan_${activeDietData.id}`, JSON.stringify(plan));
 if (targetUid) {
 setDoc(doc(db, 'users', targetUid, 'settings', 'profile'), { dietMealPlans: { [activeDietData.id]: plan } }, { merge: true }).catch(() => {});
 }
 toast.success(i18n.t('auto.pobrano_nowy_jadlospis', { defaultValue: i18n.t('auto.pobrano_nowy_jadlospis', { defaultValue: "Pobrano nowy jadłospis!" }) }));
 setExpandedDay(1);
 } else {
 toast.error(i18n.t('auto.glikosense_nie_zdolalo_ulozyc', { defaultValue: i18n.t('auto.glikosense_nie_zdolalo_ul', { defaultValue: "GlikoSense nie zdołało ułożyć menu. Spróbuj ułożyć swoje menu lub ponów za chwilę." }) }));
 }
 
 setIsLoadingPlan(false);
 };

 const replaceSingleMeal = async (dayIdx: number, mealIdx: number, type: string, targetKcal: number) => {
 Haptics.medium();
 setReplacingMeal({ dayIdx, mealIdx });
 
 const newMeal = await geminiService.generateReplacementMeal(activeDietData.name, targetKcal, type, settings?.allergies || allergies);
 
 if (newMeal) {
 const updatedPlan = { ...mealPlan };
 const dayIndex = updatedPlan.days.findIndex((d: any) => d.dayNumber === dayIdx);
 if (dayIndex > -1) {
 updatedPlan.days[dayIndex].meals[mealIdx] = newMeal;
 setMealPlan(updatedPlan);
 localStorage.setItem(`glikosfera_mealplan_${activeDietData.id}`, JSON.stringify(updatedPlan));
 const uid = getEffectiveUid(user || auth.currentUser);
 if (uid) {
 setDoc(doc(db, 'users', uid, 'settings', 'profile'), { dietMealPlans: { [activeDietData.id]: updatedPlan } }, { merge: true }).catch(() => {});
 }
 toast.success(i18n.t('auto.wymieniono_posilek', { defaultValue: i18n.t('auto.wymieniono_posilek', { defaultValue: "Wymieniono posiłek!" }) }));
 }
 } else {
 toast.error(i18n.t('auto.nie_udalo_sie_wygenerowac_zast', { defaultValue: i18n.t('auto.nie_udalo_sie_wygenerowac', { defaultValue: "Nie udało się wygenerować zastępczego posiłku." }) }));
 }
 setReplacingMeal(null);
 };

 const generateSingleMeal = async () => {
    const effectiveTdee = Number(tdee) || Number(settings?.tdee) || 2000;

    Haptics.impact();
    setIsLoadingSingleMeal(true);
    setSingleMealResult(null);
 
    let fraction = 0.3;
    if (singleMealType === 'Śniadanie' || singleMealType === 'Kolacja') fraction = 0.25;
    if (singleMealType === 'Obiad') fraction = 0.35;
    if (singleMealType === 'Przekąska' || singleMealType === 'Deser') fraction = 0.15;

    const targetKcal = Math.round(effectiveTdee * fraction);
 
    const meal = await geminiService.generateReplacementMeal(activeDietData.name, targetKcal, singleMealType, settings?.allergies || allergies);
 
 if (meal) {
 setSingleMealResult(meal);
 toast.success('Wygenerowano przepis!');
 } else {
 toast.error(i18n.t('auto.blad_generowania_sprobuj_ponow', { defaultValue: i18n.t('auto.blad_generowania_sprobuj', { defaultValue: "Błąd generowania. Spróbuj ponownie." }) }));
 }
 
 setIsLoadingSingleMeal(false);
 };

 const saveToCookbook = async (e: React.MouseEvent | null, meal: any, key: string) => {
 if (e) e.stopPropagation();
 
 if (savedMealIds.has(key)) {
 toast(i18n.t('auto.ten_posilek_jest_juz_w_twojej', { defaultValue: "Ten posiłek jest już w Twojej bazie" }), { icon: 'ℹ️' });
 return;
 }

 const effectiveUser = user || auth.currentUser;
 const targetUid = getEffectiveUid(effectiveUser);

 if (!targetUid) {
 toast.error(t('auto.diet_login_save', { defaultValue: 'Zaloguj się, aby zapisać przepis' }));
 return;
 }

 Haptics.medium();
 
 try {
 await addDoc(collection(db, 'users', targetUid, 'savedMeals'), {
 name: meal.name,
 recipe: meal.recipe || '',
 description: meal.description || '',
 dietName: activeDietData?.name || 'Dieta',
 type: meal.type || 'Posiłek',
 totalCarbs: meal.carbs || 0,
 totalProtein: meal.protein || 0,
 totalFat: meal.fat || 0,
 totalCalories: meal.kcal || 0,
 items: [{
 id: `diet_${Date.now()}`,
 name: meal.name,
 carbs: meal.carbs || 0,
 protein: meal.protein || 0,
 fat: meal.fat || 0,
 calories: meal.kcal || 0,
 weight: 100,
 quantity: 1,
 isAI: true,
 recipe: meal.recipe || '',
 category: activeDietData?.name || 'Dieta'
 }],
 cookingMethod: 'diet_ai',
 timestamp: Date.now()
 });

 // Zapis do Własnych Produktów / Dań (widoczne w Bazie Żywności i Wyszukiwarce Talerza)
 await addDoc(collection(db, 'users', targetUid, 'customProducts'), {
 name: `${meal.name} (${activeDietData?.name || 'Dieta'})`,
 carbs: Number((meal.carbs || 0).toFixed(1)),
 protein: Number((meal.protein || 0).toFixed(1)),
 fat: Number((meal.fat || 0).toFixed(1)),
 calories: Number((meal.kcal || 0).toFixed(0)),
 ...(typeof meal.gi === 'number' ? { gi: meal.gi } : {}),
 category: activeDietData?.name || 'Diety AI',
 recipe: meal.recipe || '',
 description: meal.description || '',
 isCustom: true,
 isDietAI: true,
 timestamp: Date.now()
 });

 queryClient.invalidateQueries({ queryKey: ['customProducts'] });
 queryClient.invalidateQueries({ queryKey: ['savedMeals'] });
 
 setSavedMealIds(prev => new Set(prev).add(key));
 toast.success(t('auto.diet_saved_db', { defaultValue: 'Przepis zapisano w Mojej Bazie Dań (Talerz / Baza)!' }));
 } catch (err) {
 console.error("[DietManager] Error saving meal:", err);
 toast.error(i18n.t('auto.blad_podczas_zapisywania', { defaultValue: "Błąd podczas zapisywania" }));
 }
 };

 return (
 <div className="space-y-4">
 <div className="bg-white/95 dark:bg-slate-900/85 border-0 rounded-2xl p-4 shadow-sm glass-target">
 <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-4 flex items-center justify-between">
 <span>{t('auto.cel_kaloryczny_i_wykluczenia', { defaultValue: 'Cel Kaloryczny i Wykluczenia' })}</span>
 {!isEditingTdee && (
 <button onClick={() => setIsEditingTdee(true)} className="text-blue-500 flex items-center gap-1">
 <Edit2 size={12} /> <span className="sr-only">{t('auto.edytuj', { defaultValue: 'Edytuj' })}</span>
 </button>
 )}
 </h3>
 
 {isEditingTdee ? (
 <div className="space-y-3">
 <div className="flex bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden focus-within:ring-2 ring-blue-500/50">
 <input
 type="number"
 inputMode="numeric"
 placeholder={t('auto.np_2000', { defaultValue: 'np. 2000' })}
 value={tdee}
 onChange={(e) => setTdee(e.target.value ? Number(e.target.value) : '')}
 className="flex-1 bg-transparent px-4 py-3 outline-none text-slate-900 dark:text-white font-bold"
 />
 <span className="px-4 py-3 text-slate-400 font-medium">{t('auto.kcal', { defaultValue: 'kcal' })}</span>
 </div>

 <div className="bg-slate-50 dark:bg-slate-800 rounded-xl overflow-hidden focus-within:ring-2 ring-blue-500/50 p-1">
 <textarea
 placeholder={t('auto.alergie_i_wykluczenia_np_bez_gluten', { defaultValue: i18n.t('auto.alergie_i_wykluczenia_np', { defaultValue: "Alergie i wykluczenia (np. bez glutenu, uczulenie na orzechy, nie lubię pomidorów)" }) })}
 value={allergies}
 onChange={(e) => setAllergies(e.target.value)}
 className="w-full bg-transparent px-3 py-2 outline-none text-xs text-slate-900 dark:text-white font-medium resize-none min-h-[60px]"
 />
 </div>
 
 <button
 onClick={saveTdeeAndAllergies}
 className="w-full py-3 bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-full font-bold text-sm active:scale-95 transition-all cursor-pointer shadow-xs"
 >
 
 {t('auto.zapisz_i_kontynuuj', { defaultValue: 'Zapisz i kontynuuj' })}
 </button>
 </div>
 ) : (
 <div className="space-y-4">
 <div className="flex items-center gap-3">
 <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl text-amber-500">
 <Target size={24} />
 </div>
 <div>
 <p className="text-2xl font-black text-slate-900 dark:text-white leading-none">
 {settings.tdee}
 <span className="text-sm font-bold text-slate-400 ml-1">{t('auto.kcal', { defaultValue: 'kcal' })}</span>
 </p>
 <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-widest mt-1">
 
 {t('auto.dzienne_zapotrzebowanie', { defaultValue: 'dzienne zapotrzebowanie' })}
 </p>
 </div>
 </div>
 {settings.allergies && (
 <div className="p-3 bg-rose-50/90 dark:bg-rose-900/20 border-0 rounded-xl">
 <p className="text-[10px] font-black uppercase text-rose-500 mb-1">{t('auto.wykluczenia_z_diety', { defaultValue: 'Wykluczenia z diety' })}</p>
 <p className="text-xs text-rose-700 dark:text-rose-400 font-medium">{settings.allergies}</p>
 </div>
 )}
 </div>
 )}
 </div>

 {!isEditingTdee && (
 <div className="bg-slate-100/85 dark:bg-slate-800/60 border-0 rounded-2xl p-4 shadow-xs glass-target">
 <div className="flex justify-between items-center mb-4">
 <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-slate-100 flex items-center gap-2">
 <Sparkles size={14} className="text-indigo-500" /> 
 
 {t('auto.glikosense_menu', { defaultValue: 'GlikoSense: Menu' })}
 </h3>
 <button
 onClick={generatePlan}
 disabled={isLoadingPlan}
 className="text-[10px] px-3.5 py-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-widest rounded-full flex items-center gap-1 hover:bg-indigo-200 dark:hover:bg-indigo-900/50 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
 >
 {isLoadingPlan ? <Loader2 size={12} className="animate-spin" /> : <Zap size={12} />}
 {mealPlan ? 'Generuj nowe' : 'Wygeneruj 3 dni'}
 </button>
 </div>
 
 {isLoadingPlan ? (
 <div className="space-y-3 pt-2 w-full">
 <div className="flex justify-center py-1"><CureWaveLoader /></div>
 <CureCardSkeleton className="min-h-[88px]" />
 <CureCardSkeleton className="min-h-[88px]" />
 </div>
 ) : mealPlan ? (
 <div className="space-y-4">
 {mealPlan.summary && (
 <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-white/95 dark:bg-slate-900/85 p-3 rounded-xl border-0 shadow-xs leading-relaxed">
 {mealPlan.summary}
 </p>
 )}
 
 <div className="space-y-2">
 {mealPlan.days?.map((day: any, dIdx: number) => {
 const dayEnter = cureStaggerDelay(dIdx * 65, !settings?.ecoMode);
 return (
 <div
   key={day.dayNumber}
   style={dayEnter.style}
   className={cn("bg-white/95 dark:bg-slate-900/85 rounded-2xl overflow-hidden shadow-sm border-0", dayEnter.className)}
 >
 <div 
 className="px-4 py-3 flex items-center justify-between cursor-pointer active:scale-[0.99] transition-transform"
 onClick={() => {
 setExpandedDay(expandedDay === day.dayNumber ? null : day.dayNumber);
 Haptics.light();
 }}
 >
 <div>
 <span className="text-xs font-black uppercase tracking-widest text-slate-800 dark:text-slate-200">{t('auto.dzień', { defaultValue: i18n.t('auto.dzien', { defaultValue: "Dzień" }) })} {day.dayNumber}</span>
 <p className="text-[10px] font-bold text-slate-400">~{day.totalKcal} {t('auto.kcal', { defaultValue: 'kcal' })}</p>
 </div>
 {expandedDay === day.dayNumber ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
 </div>
 
 <AnimatePresence>
 {expandedDay === day.dayNumber && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: 'auto', opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 transition={CURE_SPRING_SOFT}
 className="bg-slate-50/80 dark:bg-slate-800/35 px-3 pb-3 pt-2 space-y-2 overflow-hidden"
 >
 {day.meals?.map((m: any, idx: number) => (
 <div key={idx} className="bg-white/95 dark:bg-slate-800/85 rounded-lg p-3 shadow-sm border-0">
 <div className="flex justify-between items-start mb-1">
 <span className="text-[9px] font-black uppercase tracking-widest text-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-full">{m.type}</span>
 <div className="flex items-center gap-2">
 <span className="text-[10px] font-black text-slate-400">{m.kcal} {t('auto.kcal', { defaultValue: 'kcal' })}</span>
 <button 
 onClick={(e) => {
 e.stopPropagation();
 replaceSingleMeal(day.dayNumber, idx, m.type, m.kcal);
 }}
 disabled={replacingMeal?.dayIdx === day.dayNumber && replacingMeal?.mealIdx === idx}
 className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-indigo-500 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
 aria-label={t('auto.wymień_ten_posiłek_na_inny', { defaultValue: i18n.t('auto.wymien_ten_posilek_na_inn', { defaultValue: "Wymień ten posiłek na inny" }) })}
 >
 {replacingMeal?.dayIdx === day.dayNumber && replacingMeal?.mealIdx === idx ? (
 <Loader2 size={14} className="animate-spin" />
 ) : (
 <RefreshCw size={14} />
 )}
 </button>
 <button 
 onClick={(e) => saveToCookbook(e, m, `${day.dayNumber}-${idx}`)}
 className={`p-1.5 rounded-full transition-colors flex items-center justify-center ${
 savedMealIds.has(`${day.dayNumber}-${idx}`) 
 ? 'bg-rose-100 dark:bg-rose-900/30 text-rose-500' 
 : 'bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-rose-500 hover:bg-slate-200 dark:hover:bg-slate-600'
 }`}
 aria-label={t('auto.zapisz_do_bazy_posiłków', { defaultValue: i18n.t('auto.zapisz_do_bazy_posilkow', { defaultValue: "Zapisz do bazy posiłków" }) })}
 >
 <Heart size={14} className={savedMealIds.has(`${day.dayNumber}-${idx}`) ? "fill-rose-500" : ""} />
 </button>
 </div>
 </div>
 <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-tight mb-1">{m.name}</h4>
 <p className="text-[10px] text-slate-500 leading-relaxed mb-2 line-clamp-2">{m.description}</p>
 
 {m.recipe && (
 <div className="mb-3 bg-slate-100/85 dark:bg-slate-900/60 p-2 rounded-lg border-0">
 <div className="flex items-center gap-1.5 mb-1.5 opacity-70">
 <ChefHat size={12} className="text-slate-500" />
 <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{t('auto.przepis_i_przygotowanie', { defaultValue: 'Przepis i przygotowanie' })}</span>
 </div>
 <p className="text-[10px] text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-wrap">{m.recipe}</p>
 </div>
 )}
 
 <div className="flex gap-2">
 <div className="flex-1 text-[9px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 px-2 py-1 rounded text-center">{t('auto.w', { defaultValue: 'W:' })} {m.carbs}g</div>
 <div className="flex-1 text-[9px] font-bold bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 px-2 py-1 rounded text-center">{t('auto.b', { defaultValue: 'B:' })} {m.protein}g</div>
 <div className="flex-1 text-[9px] font-bold bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-400 px-2 py-1 rounded text-center">{t('auto.t', { defaultValue: 'T:' })} {m.fat}g</div>
 </div>

 <button
   type="button"
   onClick={(e) => saveToCookbook(e, m, `${day.dayNumber}-${idx}`)}
   className={`w-full mt-2.5 py-2 px-3 rounded-xl font-bold text-[11px] flex items-center justify-center gap-2 transition-all active:scale-95 shadow-xs cursor-pointer ${
     savedMealIds.has(`${day.dayNumber}-${idx}`)
       ? 'bg-emerald-500 text-white shadow-emerald-500/20'
       : 'bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white shadow-rose-500/20'
   }`}
 >
   {savedMealIds.has(`${day.dayNumber}-${idx}`) ? (
     <>
       <Check size={14} />
       <span>Przepis zapisany w Mojej Bazie</span>
     </>
   ) : (
     <>
       <Bookmark size={14} />
       <span>Zapisz ten przepis do Mojej Bazy</span>
     </>
   )}
 </button>
 </div>
 ))}
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 );
 })}
 </div>
 </div>
 ) : (
 <div className="py-6 flex flex-col items-center justify-center text-center px-4">
 <Sparkles size={24} className="text-slate-300 mb-2" />
 <p className="text-xs text-slate-500 font-medium">{t('auto.wygeneruj_jadłospis_układający_się_', { defaultValue: i18n.t('auto.wygeneruj_jadlospis_uklad', { defaultValue: "Wygeneruj jadłospis układający się w" }) })} {settings.tdee} {t('auto.kcal_dopasowany_do_makroskładników_', { defaultValue: i18n.t('auto.kcal_dopasowany_do_makros', { defaultValue: "kcal, dopasowany do makroskładników Twojej diety." }) })}</p>
 </div>
 )}
 <p className="mt-3 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
 {t('diet.ai_estimate_disclaimer', { defaultValue: 'Propozycje i makroskładniki z AI mają charakter orientacyjny — zawsze weryfikuj skład i alergeny na etykietach produktów.' })}
 </p>
 </div>
 )}

 {!isEditingTdee && (
 <div className="bg-slate-100/85 dark:bg-slate-800/60 border-0 rounded-2xl p-4 shadow-xs mt-4 glass-target">
 <div className="flex justify-between items-center mb-4">
 <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-slate-100 flex items-center gap-2">
 <ChefHat size={14} className="text-indigo-500" /> 
 
 {t('auto.szybki_przepis', { defaultValue: 'Szybki Przepis' })}
 </h3>
 </div>
 
 <div className="flex flex-col gap-3 mb-4">
 <div className="flex gap-2">
 {[i18n.t('auto.sniadanie', { defaultValue: i18n.t('auto.sniadanie', { defaultValue: "Śniadanie" }) }), 'Obiad', 'Kolacja', i18n.t('auto.przekaska', { defaultValue: i18n.t('auto.przekaska', { defaultValue: "Przekąska" }) })].map(type => (
 <button
 key={type}
 onClick={() => {
 Haptics.tick();
 setSingleMealType(type);
 }}
 className={`flex-1 py-1.5 rounded-full text-[9px] font-black uppercase tracking-widest transition-all active:scale-95 cursor-pointer ${
 singleMealType === type 
 ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm' 
 : 'bg-white/90 dark:bg-slate-800/90 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700'
 }`}
 >
 {type}
 </button>
 ))}
 </div>
 
 <button
 onClick={generateSingleMeal}
 disabled={isLoadingSingleMeal}
 className="w-full py-2.5 bg-indigo-50 dark:bg-indigo-900/20 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 rounded-full font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-60"
 >
 {isLoadingSingleMeal ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
 
 {t('auto.wygeneruj_1_posiłek', { defaultValue: i18n.t('auto.wygeneruj_1_posilek', { defaultValue: "Wygeneruj 1 posiłek" }) })}
 </button>
 </div>

 {isLoadingSingleMeal && (
 <div className="w-full space-y-2.5 pt-2">
 <div className="flex justify-center py-1"><CureWaveLoader /></div>
 <CureCardSkeleton className="min-h-[84px]" />
 </div>
 )}

 {singleMealResult && !isLoadingSingleMeal && (
 <div className="bg-white/95 dark:bg-slate-900/85 rounded-xl overflow-hidden shadow-sm border-0 p-3 mt-4">
 <div className="flex justify-between items-start mb-2">
 <span className="text-[9px] font-black uppercase tracking-widest text-indigo-500 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-full">{singleMealResult.type}</span>
 <span className="text-[10px] font-black text-slate-400">{singleMealResult.kcal} {t('auto.kcal', { defaultValue: 'kcal' })}</span>
 </div>
 <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 leading-tight mb-1">{singleMealResult.name}</h4>
 <p className="text-[10px] text-slate-500 leading-relaxed mb-3">{singleMealResult.description}</p>
 
 {singleMealResult.recipe && (
 <div className="mb-3 bg-slate-100/85 dark:bg-slate-800/60 p-3 rounded-xl border-0">
 <div className="flex items-center gap-1.5 mb-2 opacity-70">
 <ChefHat size={12} className="text-slate-500" />
 <span className="text-[9px] font-black uppercase tracking-widest text-slate-500">{t('auto.przepis_i_przygotowanie', { defaultValue: 'Przepis i przygotowanie' })}</span>
 </div>
 <p className="text-[10px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{singleMealResult.recipe}</p>
 </div>
 )}
 
 <div className="flex gap-2">
 <div className="flex-1 text-[9px] font-bold bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 px-2 py-1.5 rounded-lg text-center">{t('auto.w', { defaultValue: 'W:' })} {singleMealResult.carbs}g</div>
 <div className="flex-1 text-[9px] font-bold bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 px-2 py-1.5 rounded-lg text-center">{t('auto.b', { defaultValue: 'B:' })} {singleMealResult.protein}g</div>
 <div className="flex-1 text-[9px] font-bold bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-400 px-2 py-1.5 rounded-lg text-center">{t('auto.t', { defaultValue: 'T:' })} {singleMealResult.fat}g</div>
 </div>

 <button
   type="button"
   onClick={(e) => saveToCookbook(e, singleMealResult, `single-${singleMealResult.name}`)}
   className={`w-full mt-3 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm cursor-pointer ${
     savedMealIds.has(`single-${singleMealResult.name}`)
       ? 'bg-emerald-500 text-white shadow-emerald-500/20'
       : 'bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white shadow-rose-500/20'
   }`}
 >
   {savedMealIds.has(`single-${singleMealResult.name}`) ? (
     <>
       <Check size={15} />
       <span>Przepis zapisany w Mojej Bazie</span>
     </>
   ) : (
     <>
       <Bookmark size={15} />
       <span>Zapisz ten przepis do Mojej Bazy</span>
     </>
   )}
 </button>
 </div>
 )}
 </div>
 )}
 </div>
 );
}
