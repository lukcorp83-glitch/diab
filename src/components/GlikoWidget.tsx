import { useLogsStore } from "../stores/useLogsStore";
import { motion } from 'motion/react';
import { Radio, Droplet, Cylinder, Clock, ChevronRight, Utensils, Syringe, Waves } from 'lucide-react';
import { LogEntry } from '../types';
import { cn, getMealAbsorptionTime } from '../lib/utils';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { AnimatedNumber } from "./common/AnimatedNumber";

interface GlikoWidgetProps {
  setTab: (t: string) => void;
  iob: number;
  todayStats: {
    carbs: number;
    insulin: number;
    bolus?: number;
    basal?: number;
    scheduledBasal?: number;
    savedBasal?: number;
    isApproximate?: boolean;
    hasBasal?: boolean;
    basalRatio?: number;
    bolusRatio?: number;
  };
  trend?: { icon: React.ReactNode, color: string, text: string, deltaText?: string, direction?: string } | null;
  tir: { low: number; inRange: number; high: number };
  hba1c: number;
  glassmorphismEnabled?: boolean;
  compact?: boolean;
}

export const FloatingTrendArrow = ({ trend }: { trend: { icon?: React.ReactNode; color?: string; direction?: string } }) => {
  const dir = trend.direction || '';
  const isUp = dir === 'UP' || dir === 'UP_FAST';
  const isDown = dir === 'DOWN' || dir === 'DOWN_FAST';
  const isStable = dir === 'STABLE';

  const animateProps = isUp 
    ? { y: [0, -3.5, 0] }
    : isDown 
    ? { y: [0, 3.5, 0] }
    : isStable 
    ? { x: [0, 2, 0] }
    : { scale: [1, 1.08, 1] };

  return (
    <motion.div
      animate={animateProps}
      transition={{
        repeat: Infinity,
        duration: dir.includes('FAST') ? 1.2 : 2.0,
        ease: "easeInOut"
      }}
      className={cn("origin-center inline-flex items-center", trend.color)}
    >
      {trend.icon}
    </motion.div>
  );
};

export default function GlikoWidget({ setTab, iob, todayStats, trend, tir, hba1c, glassmorphismEnabled, compact }: GlikoWidgetProps) {
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const lastGlucose = logs.find(l => l.type === 'glucose');
 const lastBolus = logs.find(l => l.type === 'bolus');
 const lastMeal = logs.find(l => l.type === 'meal');

 const getTimeAgo = (timestamp: number) => {
 const min = Math.round((Date.now() - timestamp) / 60000);
 if (min < 1) return 'teraz';
 if (min < 60) return `${min}m temu`;
 return `${Math.round(min / 60)}h temu`;
 };

 const currentTime = Date.now();
 let mealProgress = -1;
 
 if (lastMeal) {
 const mWW = lastMeal.value !== undefined ? lastMeal.value / 10 : (lastMeal as any).carbs !== undefined ? (lastMeal as any).carbs / 10 : 0;
 const mWBT = ((lastMeal.protein || 0) * 4 + (lastMeal.fat || 0) * 9) / 100;
 const durationH = getMealAbsorptionTime(mWW, mWBT);
 if (durationH > 0) {
 const ageH = (currentTime - (lastMeal.timestamp || 0)) / (1000 * 60 * 60);
 if (ageH < durationH) {
 mealProgress = Math.max(0, Math.min(1, ageH / durationH));
 }
 }
 }

 if (compact) {
 return (
 <motion.div 
 whileTap={{ scale: 0.98 }}
 onClick={() => setTab('chart')}
 className={cn(
 "p-4 text-slate-900 dark:text-white shadow-2xl rounded-[2rem] border-l-[6px] overflow-hidden relative group h-full flex flex-col justify-between min-h-[160px] cursor-pointer",
 glassmorphismEnabled ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset" : "bg-white/60 dark:bg-slate-950/60 border border-slate-200/50 dark:border-slate-800",
 (lastGlucose?.value || 100) > 180 ? 'border-l-amber-500' :
 (lastGlucose?.value || 100) < 70 ? 'border-l-rose-500' :
 'border-l-emerald-500'
 )}
 >
 {/* Background Accent (Animated Pulse) */}
 <motion.div 
 animate={{ 
 scale: [1, 1.2, 1], 
 opacity: [0.05, 0.1, 0.05] 
 }}
 transition={{ 
 duration: 10, 
 repeat: Infinity,
 ease: "easeInOut"
 }}
 className={cn(
 "absolute top-0 right-0 w-32 h-32 blur-[50px] -mr-16 -mt-16 transition-colors duration-1000",
 (lastGlucose?.value || 100) > 180 ? 'bg-amber-500/30' :
 (lastGlucose?.value || 100) < 70 ? 'bg-rose-500/30' :
 'bg-emerald-500/30'
 )}
 />

 <div className="flex justify-between items-center relative z-10 mb-1">
 <span className="text-[9px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">{t('auto.glikemia', { defaultValue: 'Glikemia' })}</span>
 <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500">
 {lastGlucose ? getTimeAgo(lastGlucose.timestamp) : '--'}
 </span>
 </div>

 <div className="relative z-10 my-auto flex flex-col justify-center">
 <div className="flex items-baseline gap-1 justify-center py-1">
 <motion.div
  key={`glucose-compact-${lastGlucose?.timestamp || 'none'}`}
  initial={{ scale: 0.94, opacity: 0.8 }}
  animate={{ scale: 1, opacity: 1 }}
  transition={{ type: "spring", stiffness: 400, damping: 25 }}
  className="inline-block"
 >
  <AnimatedNumber 
   value={lastGlucose?.value}
   decimals={0}
   fallback="--"
   className="text-4xl font-black text-slate-900 dark:text-white leading-none tracking-tighter tabular-nums"
   />
 </motion.div>
 <div className="flex flex-col items-start">
 <span className="text-[9px] font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-tighter leading-none">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span>
 {trend && (
 <div className="scale-90 origin-left mt-0.5">
  <FloatingTrendArrow trend={trend} />
 </div>
 )}
 </div>
 </div>
 
 <div className="flex justify-center mt-1">
 <span className={`p-0.5 px-2 rounded-full text-[8px] font-black uppercase inline-block border ${
 (lastGlucose?.value || 100) > 180 ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
 (lastGlucose?.value || 100) < 70 ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' :
 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
 }`}>
 {(lastGlucose?.value || 100) > 180 ? 'Wysoki' : (lastGlucose?.value || 100) < 70 ? 'Niski' : 'Norma'}
 </span>
 </div>
 </div>

 <div className="pt-2 border-t border-slate-200/50 dark:border-white/5 relative z-10 flex items-center justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400">
 <span>{t('auto.iob', { defaultValue: 'IOB:' })} <AnimatedNumber value={iob} decimals={1} suffix="j" className="font-black text-accent-500" /></span>
 <span>{t('auto.hba1c', { defaultValue: 'HbA1c:' })} <span className="font-black text-accent-500">{hba1c > 0 ? hba1c.toFixed(1) : '--'}%</span></span>
 </div>
 </motion.div>
 );
 }

 return (
 <motion.div 
 whileTap={{ scale: 0.98 }}
 onClick={() => setTab('chart')}
 className={cn(
 "p-6 text-slate-900 dark:text-white shadow-2xl rounded-[2rem] border-l-[6px] overflow-hidden relative group breath",
 glassmorphismEnabled ? "backdrop-blur-xl bg-white/20 dark:bg-white/5 shadow-[0_8px_32px_rgba(0,0,0,0.15)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.3)] border border-white/50 dark:border-white/10 ring-1 ring-white/30 dark:ring-white/10 ring-inset" : "bg-white/60 dark:bg-slate-950/60 border border-slate-200/50 dark:border-slate-800",
 (lastGlucose?.value || 100) > 180 ? 'border-l-amber-500' :
 (lastGlucose?.value || 100) < 70 ? 'border-l-rose-500' :
 'border-l-emerald-500'
 )}
 >
 {/* Background Accent (Animated Pulse) */}
 <motion.div 
 animate={{ 
 scale: [1, 1.2, 1], 
 opacity: [0.1, 0.2, 0.1] 
 }}
 transition={{ 
 duration: 10, 
 repeat: Infinity,
 ease: "easeInOut"
 }}
 className={cn(
 "absolute top-0 right-0 w-64 h-64 blur-[100px] -mr-32 -mt-32 transition-colors duration-1000",
 (lastGlucose?.value || 100) > 180 ? 'bg-amber-500/30' :
 (lastGlucose?.value || 100) < 70 ? 'bg-rose-500/30' :
 'bg-emerald-500/30'
 )}
 />

 <div className="flex justify-between items-center mb-6 relative z-10">
 <div className="flex items-center gap-2">
 <motion.div 
 animate={{ scale: [1, 1.2, 1] }} 
 transition={{ repeat: Infinity, duration: 1.5, ease: "easeInOut" }}
 className="p-2 bg-emerald-500/10 rounded-xl border border-emerald-500/20"
 >
 <Radio size={16} className="text-emerald-500" />
 </motion.div>
 <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">{t('auto.stan_glikemii', { defaultValue: 'Stan Glikemii' })}</span>
 </div>
 
 <div className="bg-slate-100/50 dark:bg-white/5 px-3 py-1.5 rounded-full flex items-center gap-1.5 backdrop-blur-md border border-slate-200/50 dark:border-white/5">
 <span className="text-[8px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{t('auto.est_hba1c', { defaultValue: 'EST. HbA1c' })}</span>
 <span className="text-[10px] font-black text-accent-600 dark:text-accent-400">{hba1c > 0 ? hba1c.toFixed(1) : '--'}%</span>
 </div>
 </div>

 <div className="grid grid-cols-1 gap-8 relative z-10">
 <div className="flex items-end justify-between border-b border-slate-200/50 dark:border-white/5 pb-6">
 <div>
 <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest block mb-1">{t('auto.ostatni_pomiar', { defaultValue: 'Ostatni Pomiar' })}</span>
 <div className="flex items-baseline gap-2">
 <motion.div
  key={`glucose-full-${lastGlucose?.timestamp || 'none'}`}
  initial={{ scale: 0.94, opacity: 0.8 }}
  animate={{ scale: 1, opacity: 1 }}
  transition={{ type: "spring", stiffness: 350, damping: 22 }}
  className="inline-block"
 >
  <AnimatedNumber 
   value={lastGlucose?.value}
   decimals={0}
   fallback="--"
   className="text-5xl font-black text-slate-900 dark:text-white leading-none tracking-tighter tabular-nums"
   />
 </motion.div>
 <div className="flex flex-col">
 <span className="text-sm font-bold text-slate-400 dark:text-slate-500 uppercase tracking-tighter leading-none">{t('auto.mg_dl', { defaultValue: 'mg/dL' })}</span>
 {trend && (
 <div className="flex items-center gap-0.5 mt-0.5">
  <FloatingTrendArrow trend={trend} />
  {trend.deltaText && (
   <span className={cn("text-[10px] font-black tracking-tighter opacity-80 ml-0.5", trend.color)}>
    {trend.deltaText}
   </span>
  )}
 </div>
 )}
 </div>
 </div>
 </div>
 <div className="text-right">
 <div className="flex items-baseline justify-end gap-1.5 mb-2">
 <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest block">{t('auto.insulina_aktywna', { defaultValue: 'Insulina Aktywna' })}</span>
 <span className="text-xl font-black text-accent-600 dark:text-accent-400 tracking-tight tabular-nums"><AnimatedNumber value={iob} decimals={2} /><span className="text-[10px] ml-0.5 opacity-50">j</span></span>
 </div>
 
 <motion.div 
 key={`label-${lastGlucose?.timestamp || 'none'}`}
 initial={{ x: 10, opacity: 0 }}
 animate={{ x: 0, opacity: 1 }}
 className={`p-1 px-3 rounded-full text-[9px] font-black uppercase inline-block border ${
 (lastGlucose?.value || 100) > 180 ? 'bg-amber-500/10 text-amber-600 border-amber-500/20' :
 (lastGlucose?.value || 100) < 70 ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' :
 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
 }`}>
 {(lastGlucose?.value || 100) > 180 ? 'Wysoki' : (lastGlucose?.value || 100) < 70 ? 'Niski' : 'W Normie'}
 </motion.div>
 <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 flex items-center justify-end gap-1 mt-2">
 <Clock size={10} /> {lastGlucose ? getTimeAgo(lastGlucose.timestamp) : '--'}
 </span>
 </div>
 </div>

 <div className="grid grid-cols-2 gap-4">
 <motion.div whileHover={{ scale: 1.02 }} className="bg-slate-100/50 dark:bg-white/5 p-4 rounded-2xl border border-slate-200/50 dark:border-white/5 flex flex-col justify-between glass-target">
 <div>
 <div className="flex items-center justify-between mb-1.5">
 <div className="flex items-center gap-1.5">
 <Cylinder size={12} className="text-accent-500" />
 <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest">
   {todayStats.hasBasal ? t('chart.tdd_est', { defaultValue: 'Szacowane TDD' }) : t('auto.dziś_jednostek', { defaultValue: i18n.t('auto.dzis_jednostek', { defaultValue: "Dziś Jednostek" }) })}
 </span>
 </div>
 {todayStats.hasBasal && (
   <span className="text-[7.5px] font-black px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20" title={t('chart.approx_telemetry', { defaultValue: '*Wartość przybliżona (telemetria pompy)' })}>
     ~SZACUNEK
   </span>
 )}
 </div>
 <div className="flex items-baseline gap-1">
 {todayStats.hasBasal && <span className="text-sm font-bold text-slate-400">~</span>}
 <AnimatedNumber value={todayStats.insulin} decimals={1} className="text-2xl font-black text-slate-800 dark:text-white" />
 <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">{t('auto.j', { defaultValue: 'j.' })}</span>
 </div>

 {todayStats.hasBasal && (
   <div className="mt-1 flex flex-col gap-0.5">
     <div className="flex items-center justify-between text-[9px] font-bold text-slate-500 dark:text-slate-400">
       <span className="flex items-center gap-1 text-pink-500">
         <Syringe size={9} />
         {Number(todayStats.bolus || 0).toFixed(1)}j ({todayStats.bolusRatio || 0}%)
       </span>
       <span className="flex items-center gap-1 text-sky-500">
         <Waves size={9} />
         ~{Number(todayStats.basal || 0).toFixed(1)}j ({todayStats.basalRatio || 0}%)
       </span>
     </div>

     {(todayStats.savedBasal || 0) > 0.1 && (
       <div className="mt-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/20 text-[8px] font-bold text-emerald-600 dark:text-emerald-400 flex items-center justify-between" title={t('chart.pump_suspended_info', { defaultValue: `Pompa wstrzymała ~${todayStats.savedBasal} j bazy przy spadkach cukru`, units: todayStats.savedBasal })}>
         <span>{t('chart.suspended_during_drops', { defaultValue: 'Wstrzymano przy spadkach' })}:</span>
         <span className="font-black">~{todayStats.savedBasal} j</span>
       </div>
     )}
   </div>
 )}
 </div>
 <div className="mt-1.5 pt-1.5 border-t border-slate-200/40 dark:border-white/10 flex items-center justify-between">
 <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
   {t('auto.ostatnia', { defaultValue: 'Ostatnia:' })} <span className="font-extrabold text-slate-700 dark:text-slate-200">{lastBolus ? getTimeAgo(lastBolus.timestamp) : '--'}</span>
 </span>
 {todayStats.hasBasal && (
   <span className="text-[8px] font-semibold text-slate-400 dark:text-slate-500 italic" title={t('chart.approx_telemetry', { defaultValue: '*Wartość przybliżona (telemetria pompy)' })}>
     *telemetria
   </span>
 )}
 </div>
 </motion.div>

 <motion.div whileHover={{ scale: 1.02 }} className="bg-slate-100/50 dark:bg-white/5 p-4 rounded-2xl border border-slate-200/50 dark:border-white/5 flex flex-col justify-between glass-target">
 <div>
 <div className="flex items-center gap-2 mb-2">
 {mealProgress >= 0 ? (
  <div className="relative flex items-center justify-center w-5 h-5 -ml-1">
  <svg className="w-full h-full transform -rotate-90 absolute inset-0" viewBox="0 0 48 48">
  <circle cx="24" cy="24" r="22" stroke="currentColor" strokeWidth="4" fill="transparent" className="text-amber-500/20" />
  <circle 
  cx="24" 
  cy="24" 
  r="22" 
  stroke="currentColor" 
  strokeWidth="4" 
  fill="transparent" 
  strokeDasharray="138.2" 
  strokeDashoffset={138.2 * (1 - mealProgress)} 
  className="text-amber-500 transition-all duration-1000" 
  />
  </svg>
  <Utensils size={10} className="text-amber-500 z-10" />
  </div>
  ) : (
  <Utensils size={12} className="text-amber-500" />
  )}
 <span className="text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 tracking-widest">{t('auto.dziś_węglowodany', { defaultValue: i18n.t('auto.dzis_weglowodany', { defaultValue: "Dziś Węglowodany" }) })}</span>
 </div>
 <div className="flex items-baseline gap-1">
 <AnimatedNumber value={todayStats.carbs} decimals={1} className="text-2xl font-black text-slate-800 dark:text-white" />
 <span className="text-[10px] font-bold text-slate-400 uppercase tracking-tighter">g</span>
 </div>
 </div>
 <div className="mt-1.5 pt-1.5 border-t border-slate-200/40 dark:border-white/10">
 <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 block truncate">
   {t('auto.ostatni', { defaultValue: 'Ostatni:' })} <span className="font-extrabold text-slate-700 dark:text-slate-200">{lastMeal ? getTimeAgo(lastMeal.timestamp) : '--'}</span>
 </span>
 </div>
 </motion.div>
 </div>
 </div>

 {/* TIR Bar Integrated */}
 <div className="pt-4 border-t border-slate-200/50 dark:border-white/5">
 <div className="flex justify-between items-center mb-2">
 <p className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">{t('auto.w_zakresie_tir', { defaultValue: 'W Zakresie (TIR)' })}</p>
 <motion.span 
 key={tir.inRange}
 initial={{ scale: 1.5, opacity: 0 }}
 animate={{ scale: 1, opacity: 1 }}
 className="text-[10px] font-black text-emerald-600 dark:text-emerald-400"
 >
 {tir.inRange}%
 </motion.span>
 </div>
 <div className="h-1.5 w-full bg-slate-200/50 dark:bg-white/5 rounded-full overflow-hidden flex">
 <motion.div 
 initial={{ width: 0 }} animate={{ width: `${tir.low}%` }} transition={{ duration: 1, ease: 'easeOut' }}
 className="bg-rose-500 h-full" 
 />
 <motion.div 
 initial={{ width: 0 }} animate={{ width: `${tir.inRange}%` }} transition={{ duration: 1, delay: 0.2, ease: 'easeOut' }}
 className="bg-emerald-500 h-full" 
 />
 <motion.div 
 initial={{ width: 0 }} animate={{ width: `${tir.high}%` }} transition={{ duration: 1, delay: 0.4, ease: 'easeOut' }}
 className="bg-amber-500 h-full" 
 />
 </div>
 </div>
 </motion.div>
 );
}
