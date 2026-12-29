import React, { useState, useEffect } from 'react';
import { UserSettings } from "../types";
import GlucoseChart from "./GlucoseChart";
import { Haptics } from "../lib/haptics";
import GlikoSenseIcon from "./GlikoSenseIcon";
import { Activity, Apple, Droplets, Signal, Syringe, Waves } from "lucide-react";
import { cn, safeJsonParse } from "../lib/utils";
import { cureBentoDirectional } from "../lib/cureMotion";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

import SegmentedButton from './common/SegmentedButton';

interface ChartFullViewProps {
 settings: UserSettings;
 theme: 'light' | 'dark' | 'system';
 setTab: (tab: string) => void;
 pumpStatus?: any;
}

export default function ChartFullView({ settings,
 theme,
 setTab,
 pumpStatus,
}: ChartFullViewProps) {
 const { t } = useTranslation();
 const [range, setRange] = useState<number>(() => {
 const saved = localStorage.getItem('glikosfera_chart_range');
 return saved ? parseInt(saved, 10) : 6;
 });

 useEffect(() => {
 localStorage.setItem('glikosfera_chart_range', range.toString());
 }, [range]);
 
 const [showLoopSimulation, setShowLoopSimulation] = useState(() =>
   safeJsonParse<boolean>(localStorage.getItem('glikosfera_loop_simulation'), true)
 );
 
 const [showBasal, setShowBasal] = useState(() =>
   safeJsonParse<boolean>(localStorage.getItem('glikosfera_chart_basal'), true)
 );

 const [showMLPrediction, setShowMLPrediction] = useState(() =>
   safeJsonParse<boolean>(localStorage.getItem('glikosfera_ml_prediction'), true)
 );

 useEffect(() => {
 localStorage.setItem('glikosfera_loop_simulation', JSON.stringify(showLoopSimulation));
 }, [showLoopSimulation]);

 useEffect(() => {
 localStorage.setItem('glikosfera_ml_prediction', JSON.stringify(showMLPrediction));
 }, [showMLPrediction]);

 useEffect(() => {
   try {
     localStorage.setItem('glikosfera_chart_basal', JSON.stringify(showBasal));
   } catch (_) {}
 }, [showBasal]);

 const motionEnabled = !settings?.ecoMode;

 return (
 <div className="flex flex-col h-full w-full min-h-[600px] gap-6">
 <div
   style={cureBentoDirectional('scale', 0, motionEnabled).style}
   className={cn("flex flex-col gap-2", cureBentoDirectional('scale', 0, motionEnabled).className)}
 >
 <h2 className="text-2xl font-black text-slate-800 dark:text-white px-2 italic tracking-tighter">
 
 {t('auto.szczegóły_glikemii', { defaultValue: i18n.t('auto.szczegoly_glikemii', { defaultValue: "Szczegóły Glikemii" }) })}
 </h2>
 <p className="text-[10px] font-black text-slate-400 px-2 uppercase tracking-widest">{t('auto.pełny_podgląd_danych_z_ostatnich_go', { defaultValue: i18n.t('auto.pelny_podglad_danych_z_os', { defaultValue: "Pełny podgląd danych z ostatnich godzin" }) })}</p>
 </div>

    <div
      style={cureBentoDirectional('left', 90, motionEnabled).style}
      className={cn("flex flex-col gap-3 px-2", cureBentoDirectional('left', 90, motionEnabled).className)}
    >
      <SegmentedButton
        value={range}
        onChange={(h) => setRange(h)}
        options={[
          { value: 3, label: '3H' },
          { value: 6, label: '6H' },
          { value: 12, label: '12H' },
          { value: 24, label: '24H' },
        ]}
      />

 <div className="flex gap-2">
 <button
 onClick={() => {
 Haptics.selection();
 setShowLoopSimulation(!showLoopSimulation);
 }}
 className={cn(
 "flex-1 flex justify-center items-center gap-1.5 py-2.5 rounded-full text-[10px] font-black uppercase transition-colors tracking-tight cursor-pointer active:scale-95",
 showLoopSimulation
 ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
 : "bg-slate-200/60 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400",
 )}
 >
 <Activity size={14} />
 
 {t('auto.pętla', { defaultValue: i18n.t('auto.petla', { defaultValue: "Pętla" }) })} {showLoopSimulation ? "ON" : "OFF"}
 </button>

 <button
 onClick={() => {
 Haptics.selection();
 setShowMLPrediction(!showMLPrediction);
 }}
 className={cn(
 "flex-1 flex justify-center items-center gap-1.5 py-2.5 rounded-full text-[10px] font-black uppercase transition-colors tracking-tight cursor-pointer active:scale-95",
 showMLPrediction
 ? "bg-accent-500/15 text-accent-600 dark:text-accent-400"
 : "bg-slate-200/60 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400",
 )}
 >
 <GlikoSenseIcon size={14} isAnalyzing={showMLPrediction} />
 
 {t('auto.glikosense', { defaultValue: 'GlikoSense' })} {showMLPrediction ? "ON" : "OFF"}
 </button>

 <button
 onClick={() => {
 Haptics.selection();
 setShowBasal(!showBasal);
 }}
 className={cn(
 "flex-1 flex justify-center items-center gap-1.5 py-2.5 rounded-full text-[10px] font-black uppercase transition-colors tracking-tight cursor-pointer active:scale-95",
 showBasal
 ? "bg-sky-500/15 text-sky-600 dark:text-sky-400"
 : "bg-slate-200/60 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400",
 )}
 >
 <Waves size={14} />
 {t('chart.basal', { defaultValue: 'Baza' })} {showBasal ? "ON" : "OFF"}
 </button>
 </div>
 </div>

 <div
   style={cureBentoDirectional('right', 160, motionEnabled).style}
   className={cn(
     "flex-1 w-full bg-white/95 dark:bg-slate-900/75 rounded-[2rem] p-3.5 sm:p-4 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] border-0 flex flex-col relative min-h-[400px] glass-target",
     cureBentoDirectional('right', 160, motionEnabled).className
   )}
 >
 <div className="flex-1 w-full relative min-h-0 h-full">
 <GlucoseChart
 hours={range}
 targetMin={settings.targetMin}
 targetMax={settings.targetMax}
 theme={theme}
 settings={settings}
 showLoopSimulation={showLoopSimulation}
 showMLPrediction={showMLPrediction}
 showBasal={showBasal}
 onToggleBasal={() => setShowBasal(!showBasal)}
 pumpStatus={pumpStatus}
 />
 </div>
 </div>

 <div className="w-full flex items-center gap-4 overflow-x-auto scrollbar-hide py-3 px-1 snap-x">
 {showBasal && (
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-sky-500">
 <div className="p-1 max-w-fit rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
 <Waves size={10} strokeWidth={2.5} />
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('chart.basal_profile', { defaultValue: 'Baza (j/h)' })}</span>
 </div>
 )}
 <div className="flex items-center gap-1.5 snap-start shrink-0">
 <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 border border-white dark:border-slate-800 shadow-sm" />
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.glukoza', { defaultValue: 'Glukoza' })}</span>
 </div>
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-pink-500">
 <div className="p-1 max-w-fit rounded-lg bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
 <Syringe size={10} strokeWidth={2.5} />
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.bolus_iob', { defaultValue: 'Bolus / IOB' })}</span>
 </div>
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-amber-500">
 <div className="p-1 max-w-fit rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
 <Apple size={10} strokeWidth={2.5} />
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.węgle_ww', { defaultValue: i18n.t('auto.wegle_ww', { defaultValue: "Węgle (WW)" }) })}</span>
 </div>
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-rose-500">
 <div className="p-1 max-w-fit rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
 <span className="text-[10px] leading-none mb-0.5">⚠️</span>
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest flex items-center">{t('auto.nakładanie_dawek', { defaultValue: i18n.t('auto.nakladanie_dawek', { defaultValue: "Nakładanie dawek" }) })}</span>
 </div>
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-teal-500">
 <div className="p-1 max-w-fit rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center">
 <Droplets size={10} strokeWidth={2.5} />
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.wkłucie', { defaultValue: i18n.t('auto.wklucie', { defaultValue: "Wkłucie" }) })}</span>
 </div>
 <div className="flex items-center gap-1.5 snap-start shrink-0 text-indigo-500">
 <div className="p-1 max-w-fit rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center">
 <Signal size={10} strokeWidth={2.5} />
 </div>
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.sensor', { defaultValue: 'Sensor' })}</span>
 </div>
 <div 
 onClick={() => {
 Haptics.selection();
 setShowLoopSimulation(!showLoopSimulation);
 }}
 className={cn(
 "flex items-center gap-1.5 snap-start shrink-0 cursor-pointer transition-all hover:opacity-80 active:scale-95",
 showLoopSimulation ? "opacity-100" : "opacity-30"
 )}
 >
 <div className="w-3 h-[2px] border-b-2 border-emerald-500 border-dashed" />
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.prognoza_pętli', { defaultValue: i18n.t('auto.prognoza_petli', { defaultValue: "Prognoza Pętli" }) })}</span>
 </div>
 <div 
 onClick={() => {
 Haptics.selection();
 setShowMLPrediction(!showMLPrediction);
 }}
 className={cn(
 "flex items-center gap-1.5 snap-start shrink-0 cursor-pointer transition-all hover:opacity-80 active:scale-95",
 showMLPrediction ? "opacity-100" : "opacity-30"
 )}
 >
 <div className="w-3 h-[2px] border-b-2 border-amber-400 border-dashed" />
 <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">{t('auto.glikosense', { defaultValue: 'GlikoSense' })}</span>
 </div>
 </div>
 </div>
 );
}

