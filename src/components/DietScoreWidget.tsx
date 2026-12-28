import { useAuthStore } from '../stores/useAuthStore';
import i18n from '../i18n';
import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getEffectiveUid, cn } from '../lib/utils';
import { Activity, Award, TrendingUp } from 'lucide-react';
import { UserSettings } from '../types';
import { useTranslation } from "react-i18next";
import { hasLikelyGluten } from '../lib/dietHelper';
import { CureCardSkeleton } from './common/CureSkeleton';

export default function DietScoreWidget({ activeDiet, settings, user: propUser, logs }: { user?: any, activeDiet: string, settings?: UserSettings, logs?: any[] }) {
  const storeUser = useAuthStore(state => state.user);
  const user = propUser || storeUser;

 const { t } = useTranslation();
 const [score, setScore] = useState(85);
 const [loading, setLoading] = useState(true);
 const [yesterdayKcal, setYesterdayKcal] = useState(0);
 const [recommendationStr, setRecommendationStr] = useState("");

 useEffect(() => {
 const fetchYesterdayLogs = async () => {
 try {
 const startOfYesterday = new Date();
 startOfYesterday.setDate(startOfYesterday.getDate() - 1);
 startOfYesterday.setHours(0, 0, 0, 0);

 const endOfYesterday = new Date();
 endOfYesterday.setDate(endOfYesterday.getDate() - 1);
 endOfYesterday.setHours(23, 59, 59, 999);

 const startMs = startOfYesterday.getTime();
 const endMs = endOfYesterday.getTime();

 let yesterdayEntries: any[] = [];
 if (Array.isArray(logs)) {
 yesterdayEntries = logs.filter((entry) => {
 const ts = entry.eatenAt || entry.timestamp || 0;
 return ts >= startMs && ts <= endMs;
 });
 } else {
 const logsRef = collection(db, "users", getEffectiveUid(user), "logs");
 const q = query(
 logsRef,
 where("timestamp", ">=", startMs),
 where("timestamp", "<=", endMs)
 );
 const snapshot = await getDocs(q);
 snapshot.forEach(docSnap => yesterdayEntries.push(docSnap.data()));
 }

 let totalCals = 0;
 let totalCarbs = 0;
 let totalProtein = 0;
 let totalFat = 0;
 let totalFiber = 0;
 let glutenSuspectCount = 0;
 let outsideIfWindowCount = 0;

 let ifStartHour = 10;
 try {
 const saved = localStorage.getItem('glikocontrol_if_state');
 if (saved) {
 const parsed = JSON.parse(saved);
 if (typeof parsed.startHour === 'number') ifStartHour = parsed.startHour;
 }
 } catch {}
 const ifEndHour = (ifStartHour + 8) % 24;

 yesterdayEntries.forEach(data => {
 if (data.type === "meal" || data.type === "bolus") {
 const mealData = data.type === "bolus" ? data.linkedMeal : data;
 if (mealData) {
 totalCals += mealData.calories || 0;
 totalCarbs += (mealData.value || mealData.carbs) || 0;
 totalProtein += mealData.protein || 0;
 totalFat += mealData.fat || 0;
 totalFiber += mealData.fiber || 0;
 const mealName = String(mealData.name || mealData.description || data.note || '');
 if (mealName && hasLikelyGluten(mealName)) glutenSuspectCount++;
 const ts = data.eatenAt || data.timestamp || 0;
 if (ts) {
 const hour = new Date(ts).getHours();
 const inWindow = ifStartHour < ifEndHour
 ? hour >= ifStartHour && hour < ifEndHour
 : hour >= ifStartHour || hour < ifEndHour;
 if (!inWindow) outsideIfWindowCount++;
 }
 }
 }
 });

 setYesterdayKcal(totalCals);
 
 let targetScore = 85;
 if (totalCals > 0 && settings?.tdee) {
 const diff = Math.abs(totalCals - settings.tdee);
 targetScore = Math.max(10, 100 - Math.round((diff / settings.tdee) * 100));
 } else if (totalCals === 0) {
 targetScore = 0;
 }

 // Convert macros to estimated calories if totalCals is too low but macros exist
 if (totalCals < (totalCarbs * 4 + totalProtein * 4 + totalFat * 9) * 0.8) {
 totalCals = (totalCarbs * 4) + (totalProtein * 4) + (totalFat * 9);
 }

 const tdee = settings?.tdee || 2000;
 const carbPct = totalCals > 0 ? (totalCarbs * 4) / totalCals : 0;
 const proteinPct = totalCals > 0 ? (totalProtein * 4) / totalCals : 0;
 const fatPct = totalCals > 0 ? (totalFat * 9) / totalCals : 0;

 const notes: string[] = [];

 if (totalCals === 0) {
 notes.push(i18n.t('diet.no_data', { defaultValue: "Brak danych z wczoraj. Zapisuj posiłki, by uzyskać analizę!" }));
 } else {
 if (totalCals < tdee - 300) {
 notes.push(i18n.t('diet.too_few_calories', { defaultValue: "Zbyt niska podaż kalorii wczoraj. Uważaj na spadki energii." }));
 targetScore = Math.max(10, targetScore - 15);
 } else if (totalCals > tdee + 300) {
 notes.push(i18n.t('diet.too_many_calories', { defaultValue: "Wczoraj przekroczyłeś swój cel kalorii." }));
 targetScore = Math.max(10, targetScore - 15);
 }

 // Zawsze sprawdzaj zasady aktywnej diety niezależnie od bilansu kalorii
 switch (activeDiet) {
 case 'keto':
 if (totalCarbs > 40) {
 notes.push(i18n.t('auto.zbyt_duzo_wegli_w_keto', { defaultValue: "Przekroczono limit węglowodanów dla diety Keto (>40g)." }));
 targetScore = Math.max(10, targetScore - 25);
 } else {
 notes.push(i18n.t('auto.utrzymujesz_swietnie_weglowoda', { defaultValue: "Węglowodany w ryzach dla diety Keto." }));
 }
 break;
 case 'dash':
 if (fatPct > 0.35) {
 notes.push(i18n.t('diet.dash_high_fat', { defaultValue: "DASH: wczorajsze posiłki miały wyższy udział tłuszczu." }));
 targetScore = Math.max(10, targetScore - 15);
 } else if (totalFiber > 0 && totalFiber < 20) {
 notes.push(i18n.t('diet.dash_low_fiber', { defaultValue: "DASH: warto dodać więcej warzyw i produktów pełnoziarnistych (błonnik)." }));
 targetScore = Math.max(10, targetScore - 10);
 } else {
 notes.push(i18n.t('auto.uwaga_na_sod_wczorajsze_posilk', { defaultValue: "DASH: dobry balans makro. Zwracaj uwagę na ilość soli w gotowych produktach." }));
 }
 break;
 case 'plate':
 if (carbPct > 0.45) {
 notes.push(i18n.t('auto.za_duzo_wegli_plate', { defaultValue: "Zbyt duży udział węglowodanów we wczorajszych posiłkach. Pamiętaj o warzywach!" }));
 targetScore = Math.max(10, targetScore - 15);
 } else if (proteinPct < 0.15) {
 notes.push(i18n.t('auto.za_malo_bialka_plate', { defaultValue: "Wczorajsze posiłki miały za mało białka. Dodaj chude mięso lub strączkowe." }));
 targetScore = Math.max(10, targetScore - 15);
 } else if (fatPct > 0.40) {
 notes.push(i18n.t('auto.za_duzo_tluszczu_plate', { defaultValue: "Wczorajsze posiłki były zbyt tłuste względem zasad talerza." }));
 targetScore = Math.max(10, targetScore - 15);
 } else {
 notes.push(i18n.t('diet.macros_perfect', { defaultValue: "Wczorajsze proporcje makroskładników są dobrze zbilansowane!" }));
 }
 break;
 case 'if':
 if (outsideIfWindowCount > 0) {
 notes.push(i18n.t('diet.if_outside_window', { count: outsideIfWindowCount, defaultValue: `IF: ${outsideIfWindowCount} posiłek/posiłki poza ustawionym oknem żywieniowym.` }));
 targetScore = Math.max(10, targetScore - Math.min(25, outsideIfWindowCount * 10));
 } else {
 notes.push(i18n.t('diet.if_on_track', { defaultValue: "IF: wczorajsze posiłki mieściły się w Twoim oknie jedzenia." }));
 }
 break;
 case 'gluten':
 if (glutenSuspectCount > 0) {
 notes.push(i18n.t('diet.gluten_suspect', { count: glutenSuspectCount, defaultValue: `Gluten: sprawdź ${glutenSuspectCount} wpis/y — nazwa mogła sugerować składnik z glutenem.` }));
 targetScore = Math.max(10, targetScore - Math.min(30, glutenSuspectCount * 15));
 } else {
 notes.push(i18n.t('diet.gluten_ok', { defaultValue: "Gluten: brak podejrzanych nazw w wczorajszych wpisach." }));
 }
 break;
 default:
 notes.push(i18n.t('auto.trzymasz_sie_planu_tak_trzymaj', { defaultValue: "Trzymasz się planu. Tak trzymaj!" }));
 break;
 }
 }
 
 setRecommendationStr(notes.join(' '));
 setScore(Math.round(targetScore));
 setLoading(false);
 } catch (err) {
 console.error("DietScoreWidget err:", err);
 setLoading(false);
 }
 };
 fetchYesterdayLogs();
 }, [user, activeDiet, settings, logs]);

 if (loading) {
 return <CureCardSkeleton className="min-h-[128px]" />;
 }

 return (
 <div className="bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-900/20 dark:to-blue-900/20 rounded-2xl p-4 border border-indigo-100 dark:border-indigo-800/30">
 <div className="flex items-center gap-4 mb-4">
 <div className="relative">
 <svg className="w-16 h-16 transform -rotate-90">
 <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="6" fill="transparent" className="text-slate-200 dark:text-slate-700/50" />
 <circle cx="32" cy="32" r="28" stroke="currentColor" strokeWidth="6" fill="transparent" strokeDasharray="176" strokeDashoffset={176 - (176 * score) / 100} className="text-indigo-500 transition-all duration-1000 ease-out" />
 </svg>
 <div className="absolute top-0 left-0 w-full h-full flex flex-col items-center justify-center">
 <span className="text-sm font-black text-slate-900 dark:text-white leading-none">{score}</span>
 <span className="text-[8px] font-bold text-slate-500">%</span>
 </div>
 </div>
 <div className="flex-1">
 <h3 className="text-xs font-black uppercase tracking-widest text-slate-900 dark:text-white flex items-center gap-1.5 mb-1">
 <Award size={14} className="text-indigo-500" />
 {t('auto.zgodność_compliance', { defaultValue: i18n.t('auto.zgodnosc_compliance', { defaultValue: "Zgodność (Compliance)" }) })}
 </h3>
 <p className="text-[10px] text-slate-600 dark:text-slate-400 font-medium leading-relaxed">
 {t('diet.yesterday_compliance_sub', { defaultValue: 'Podsumowanie zgodności z wczorajszego dnia' })}
 </p>
 </div>
 </div>

 <div className="bg-white/50 dark:bg-slate-900/50 rounded-xl p-3 mb-4">
 <p className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 leading-relaxed">
 <span className="font-black">{t('auto.glikosense', { defaultValue: 'GlikoSense:' })} </span> 
 {recommendationStr}
 </p>
 </div>

 </div>
 );
}

