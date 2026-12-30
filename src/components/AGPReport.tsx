import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import {
 ComposedChart,
 Area,
 Line,
 XAxis,
 YAxis,
 CartesianGrid,
 Tooltip,
 ResponsiveContainer,
 ReferenceLine,
 ReferenceArea
} from 'recharts';
import { LogEntry, UserSettings } from '../types';
import { ChevronLeft, Info, Calendar, AlertTriangle, ActivitySquare } from 'lucide-react';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { useBackButton } from "../hooks/useBackButton";
import { Haptics } from "../lib/haptics";

interface AGPReportProps {
 settings: UserSettings;
 onClose: () => void;
 theme: 'light' | 'dark' | 'system';
}

const getTs = (ts: unknown): number => {
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const num = Number(ts);
    if (Number.isFinite(num) && num > 0) return num;
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const isGlucoseEntry = (l: any): boolean => {
  return l?.type === 'glucose' || l?.type === 'sgv' || (typeof l?.bg === 'number' && l.bg > 0);
};

const getPercentile = (sortedData: number[], p: number) => {
 if (sortedData.length === 0) return 0;
 if (sortedData.length === 1) return sortedData[0];
 const index = (p / 100) * (sortedData.length - 1);
 const lower = Math.floor(index);
 const upper = Math.ceil(index);
 const weight = index - lower;
 return sortedData[lower] * (1 - weight) + sortedData[upper] * weight;
};

export default function AGPReport({ settings, onClose, theme }: AGPReportProps) {
 useBackButton(true, onClose);
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const isDark = theme === 'dark' || (theme === 'system' && typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
 const [daysBack, setDaysBack] = useState(14);

 const availableDays = useMemo(() => {
 const glucoseLogs = logs.filter(isGlucoseEntry);
 if (glucoseLogs.length === 0) return [7];
 
 const uniqueDays = new Set<string>();
 glucoseLogs.forEach(l => {
 const ts = getTs(l.timestamp);
 if (ts > 0) uniqueDays.add(new Date(ts).toLocaleDateString());
 });
 const activeDays = uniqueDays.size;
 
 // Opcje pokazują się jeśli mamy zebrane dane przynajmniej z połowy danego przedziału
 const options = [7, 14, 30, 90].filter(d => activeDays >= (d * 0.5));
 return options.length > 0 ? options : [7];
 }, [logs]);

 useEffect(() => {
 if (!availableDays.includes(daysBack)) {
 setDaysBack(availableDays[0]);
 }
 }, [availableDays, daysBack]);

 const agpData = useMemo(() => {
 const cutoffTime = Date.now() - (daysBack * 24 * 60 * 60 * 1000);
 const glucoseLogs = logs.filter(
 (l) => isGlucoseEntry(l) && getTs(l.timestamp) >= cutoffTime
 );

 // Aby wykres AGP miał sens statystyczny, potrzebujemy przynajmniej puli 30 odczytów
 if (glucoseLogs.length < 30) return [];

 // Create 48 buckets (one for every 30 minutes)
 const buckets: { [key: number]: number[] } = {};
 for (let i = 0; i < 48; i++) {
 buckets[i] = [];
 }

 glucoseLogs.forEach(log => {
 const val = Number(log.value || log.bg || 0);
 const ts = getTs(log.timestamp);
 if (!val || ts <= 0) return;
 const d = new Date(ts);
 const bucketIdx = d.getHours() * 2 + Math.floor(d.getMinutes() / 30);
 buckets[bucketIdx].push(val);
 });

 const data = [];
 for (let i = 0; i <= 48; i++) {
 // Dla 48 duplikujemy 0 by domknąć wykres na 24:00
 const idx = i === 48 ? 0 : i; 
 const sorted = buckets[idx].sort((a, b) => a - b);
 
 const hour = Math.floor(i / 2);
 const min = (i % 2) * 30;
 const timeStr = `${hour.toString().padStart(2, '0')}:${min.toString().padStart(2, '0')}`;

 if (sorted.length > 0) {
 data.push({
 time: timeStr,
 p10_90: [getPercentile(sorted, 10), getPercentile(sorted, 90)],
 p25_75: [getPercentile(sorted, 25), getPercentile(sorted, 75)],
 median: getPercentile(sorted, 50),
 count: sorted.length
 });
 } else {
 data.push({
 time: timeStr,
 p10_90: [null, null],
 p25_75: [null, null],
 median: null,
 count: 0
 });
 }
 }
 return data;
 }, [logs, daysBack]);

 const targetMin = settings.targetMin || 70;
 const targetMax = settings.targetMax || 180;

 const yDomain = useMemo<[number, number]>(() => {
 if (agpData.length === 0) return [40, 300];
 let minVal = 40;
 let maxVal = Math.max(260, targetMax + 40);
 agpData.forEach((d) => {
 const low = d.p10_90?.[0];
 const high = d.p10_90?.[1];
 if (typeof low === 'number' && low > 0 && low < minVal) minVal = low;
 if (typeof high === 'number' && high > maxVal) maxVal = high;
 });
 return [
 Math.max(20, Math.min(40, Math.floor(minVal / 10) * 10)),
 Math.ceil(maxVal / 20) * 20,
 ];
 }, [agpData, targetMax]);

 const incidentStats = useMemo(() => {
 const cutoffTime = Date.now() - (daysBack * 24 * 60 * 60 * 1000);
 const glucoseLogs = logs
 .filter((l) => isGlucoseEntry(l) && getTs(l.timestamp) >= cutoffTime)
 .sort((a, b) => getTs(a.timestamp) - getTs(b.timestamp));

 let hypos = 0;
 let hypers = 0;
 
 const hypoHours = new Array(24).fill(0);
 const hyperHours = new Array(24).fill(0);
 
 let currentState: 'normal' | 'hypo' | 'hyper' = 'normal';
 let lastTimestamp = 0;

 glucoseLogs.forEach(log => {
 const ts = getTs(log.timestamp);
 if (ts <= 0) return;
 if (lastTimestamp > 0 && (ts - lastTimestamp) > 2 * 60 * 60 * 1000) {
 currentState = 'normal';
 }
 lastTimestamp = ts;
 
 const val = Number(log.value || log.bg || 0);
 if (!val) return;
 
 let newState: 'normal' | 'hypo' | 'hyper' = 'normal';
 if (val < targetMin) newState = 'hypo';
 else if (val > targetMax) newState = 'hyper';
 
 const hour = new Date(ts).getHours();

 if (newState === 'hypo' && currentState !== 'hypo') {
 hypos++;
 hypoHours[hour]++;
 } else if (newState === 'hyper' && currentState !== 'hyper') {
 hypers++;
 hyperHours[hour]++;
 }
 
 currentState = newState;
 });

 const findPeakHour = (hoursArr: number[]) => {
 let maxIdx = -1;
 let maxVal = 0;
 for (let i = 0; i < 24; i++) {
 if (hoursArr[i] > maxVal) {
 maxVal = hoursArr[i];
 maxIdx = i;
 }
 }
 if (maxIdx === -1 || maxVal === 0) return null;
 return { hour: maxIdx, count: maxVal };
 };

 const peakHypo = findPeakHour(hypoHours);
 const peakHyper = findPeakHour(hyperHours);

 const firstTs = getTs(glucoseLogs[0]?.timestamp) || Date.now();
 const actualDaysSpan = Math.max(1, Math.ceil((Date.now() - firstTs) / (1000 * 60 * 60 * 24)));
 const effectiveDays = Math.min(daysBack, actualDaysSpan);

 const avgHyposPerWeek = Math.round((hypos / effectiveDays) * 7);
 const avgHypersPerWeek = Math.round((hypers / effectiveDays) * 7);

 return {
 hypos, hypers, avgHyposPerWeek, avgHypersPerWeek, peakHypo, peakHyper, effectiveDays
 };
 }, [logs, daysBack, targetMin, targetMax]);

 const CustomTooltip = ({ active, payload, label }: any) => {
 if (active && payload && payload.length) {
 const data = payload[0].payload;
 if (data.count === 0) return null;
 return (
 <div className="bg-slate-900/95 text-white p-3 rounded-2xl shadow-xl border-0 text-xs font-medium space-y-1 z-50">
 <p className="font-bold text-accent-400 mb-2">{label}</p>
 <div className="flex justify-between gap-4">
 <span className="opacity-70">10% - 90%:</span>
 <span>{Math.round(data.p10_90[0])} - {Math.round(data.p10_90[1])}</span>
 </div>
 <div className="flex justify-between gap-4">
 <span className="opacity-70">25% - 75%:</span>
 <span>{Math.round(data.p25_75[0])} - {Math.round(data.p25_75[1])}</span>
 </div>
 <div className="flex justify-between gap-4 text-accent-400 font-bold mt-1 pt-1 border-t border-white/10">
 <span>{t('auto.mediana', { defaultValue: 'Mediana:' })}</span>
 <span>{Math.round(data.median)}</span>
 </div>
 <div className="text-[9px] opacity-50 mt-2 text-right">
 
 {t('auto.próbki', { defaultValue: i18n.t('auto.probki', { defaultValue: "Próbki:" }) })} {data.count}
 </div>
 </div>
 );
 }
 return null;
 };

 return (
 <div className="fixed inset-0 pt-safe pb-safe z-[100] bg-[#f8fafc] dark:bg-[#020617] flex flex-col animation-fade-in">
 {/* Header 2.1 */}
 <div className="pt-safe px-4 pb-3 flex items-center justify-between bg-[#f8fafc] dark:bg-[#020617]">
 <div className="flex items-center gap-3">
 <button
 onClick={() => { Haptics.light(); onClose(); }}
 className="w-10 h-10 rounded-2xl bg-slate-200/70 dark:bg-white/[0.06] hover:bg-slate-200 dark:hover:bg-white/[0.1] flex items-center justify-center transition-all active:scale-95 cursor-pointer"
 >
 <ChevronLeft size={20} className="text-slate-700 dark:text-slate-200" />
 </button>
 <div>
 <h1 className="font-display font-black text-base tracking-tight text-slate-900 dark:text-white leading-tight">
 {t('auto.ambulatory_glucose_profile', { defaultValue: 'Profil Glikemii (AGP)' })}
 </h1>
 <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-[0.18em]">
 {t('auto.standard_kliniczny_agp', { defaultValue: 'Dobowy profil odczytów (AGP)' })}
 </p>
 </div>
 </div>
 </div>

 {/* Content */}
 <div className="flex-1 overflow-y-auto px-4 pb-6 pt-1 space-y-4">
 
 {/* Kontrolki */}
 <div className="bg-white/90 dark:bg-white/[0.04] border-0 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] rounded-[1.75rem] p-3.5 flex flex-wrap gap-3 items-center justify-between">
 <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 text-xs font-black uppercase tracking-wider">
 <Calendar size={15} className="text-accent-500" />
 {t('auto.zakres_analizy', { defaultValue: 'Zakres analizy' })}
 </div>
 <div className="flex bg-slate-100 dark:bg-white/[0.05] p-1 rounded-full gap-1">
 {availableDays.map(d => (
 <button
 key={d}
 onClick={() => { Haptics.selection(); setDaysBack(d); }}
 className={`px-3.5 py-1.5 rounded-full text-[11px] font-black transition-all cursor-pointer ${
 daysBack === d 
 ? 'bg-accent-500 text-white shadow-sm' 
 : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
 }`}
 >
 {d}D
 </button>
 ))}
 </div>
 </div>

 {/* Info box */}
 <div className="bg-indigo-500/10 dark:bg-indigo-500/[0.08] border-0 rounded-[1.75rem] p-4 flex gap-3">
 <Info className="text-indigo-500 shrink-0 mt-0.5" size={18} />
 <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1.5 font-medium">
 <p><strong>{t('auto.czym_jest_agp', { defaultValue: 'Czym jest AGP?' })}</strong> {t('auto.to_nałożenie_na_siebie_wszystkich_d', { defaultValue: i18n.t('auto.to_nalozenie_na_siebie_ws', { defaultValue: "To nałożenie na siebie wszystkich dób z wybranego okresu. Pokazuje jak typowo zachowuje się Twój cukier o danej porze dnia." }) })}</p>
 <ul className="list-disc pl-4 space-y-0.5 opacity-85 text-[11px]">
 <li><strong className="text-emerald-600 dark:text-emerald-400">{t('auto.ciemna_linia_mediana', { defaultValue: 'Zielona linia (Mediana)' })}</strong> {t('auto.najczęstszy_poziom_cukru_o_tej_porz', { defaultValue: i18n.t('auto.najczestszy_poziom_cukru', { defaultValue: "- najczęstszy poziom cukru o tej porze." }) })}</li>
 <li><strong>{t('auto.ciemny_pas_25_75', { defaultValue: 'Ciemniejszy pas (25-75%)' })}</strong> {t('auto.połowa_wszystkich_twoich_wyników_mi', { defaultValue: i18n.t('auto.polowa_wskich_twoich', { defaultValue: "- połowa wszystkich Twoich wyników mieści się w tym przedziale. Jeśli pas jest wąski, cukry są stabilne." }) })}</li>
 <li><strong>{t('auto.jasny_pas_10_90', { defaultValue: 'Jasny pas (10-90%)' })}</strong> {t('auto.margines_błędów_i_wahań_pokazuje_sk', { defaultValue: i18n.t('auto.margines_bledow_i_wahan_p', { defaultValue: "- margines błędów i wahań. Pokazuje skrajne wyrzuty i spadki." }) })}</li>
 </ul>
 </div>
 </div>

 {/* Wykres 2.1 */}
 <div className="bg-white/95 dark:bg-white/[0.04] border-0 shadow-[0_12px_30px_-14px_rgba(15,23,42,0.14)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] rounded-[2rem] p-4 md:p-5 h-[390px] md:h-[470px] flex flex-col relative">
 <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-1">
 <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
 {daysBack}D • {targetMin}–{targetMax} mg/dL
 </span>
 <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 dark:text-slate-400">
 <span className="flex items-center gap-1.5">
 <span className="w-3 h-0.5 rounded-full bg-emerald-500" />
 Mediana
 </span>
 <span className="flex items-center gap-1.5">
 <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500/45" />
 25–75%
 </span>
 <span className="flex items-center gap-1.5">
 <span className="w-2.5 h-2.5 rounded-sm bg-indigo-400/20" />
 10–90%
 </span>
 </div>
 </div>

 {agpData.length === 0 ? (
 <div className="flex-1 flex flex-col items-center justify-center p-6 text-center z-10">
 <div className="w-16 h-16 bg-slate-100 dark:bg-white/[0.05] rounded-full flex items-center justify-center mb-4">
 <Info size={28} className="text-slate-400" />
 </div>
 <h3 className="text-base font-black text-slate-700 dark:text-slate-200 mb-2">{t('auto.brak_wystarczajacej_ilosci_da', { defaultValue: 'Brak wystarczającej ilości danych' })}</h3>
 <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
 {t('auto.aby_wykres_agp_byl_statystyczni', { defaultValue: 'Aby wykres AGP był statystycznie poprawny, potrzebuje przynajmniej 30 odczytów glikemii w wybranym okresie. Zwiększ zakres dni lub dodaj więcej pomiarów.' })}
 </p>
 </div>
 ) : (
 <div className="flex-1 min-h-0">
 <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 500, height: 250 }}>
 <ComposedChart data={agpData} margin={{ top: 10, right: 8, left: -22, bottom: 0 }}>
 <defs>
 <linearGradient id="agpOuterGrad" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0%" stopColor="#6366f1" stopOpacity={0.22} />
 <stop offset="100%" stopColor="#6366f1" stopOpacity={0.08} />
 </linearGradient>
 <linearGradient id="agpInnerGrad" x1="0" y1="0" x2="0" y2="1">
 <stop offset="0%" stopColor="#6366f1" stopOpacity={0.44} />
 <stop offset="100%" stopColor="#6366f1" stopOpacity={0.24} />
 </linearGradient>
 </defs>
 <CartesianGrid strokeDasharray="3 3" stroke={isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.07)'} vertical={false} />
 
 <XAxis 
 dataKey="time" 
 tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 700 }}
 tickMargin={8}
 interval={5}
 axisLine={false}
 tickLine={false}
 />
 
 <YAxis 
 domain={yDomain}
 tick={{ fill: isDark ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 700 }}
 axisLine={false}
 tickLine={false}
 />

 <Tooltip content={<CustomTooltip />} cursor={{ stroke: isDark ? '#475569' : '#cbd5e1', strokeWidth: 1.5, strokeDasharray: '4 4' }} />

 <ReferenceArea y1={targetMin} y2={targetMax} fill="#10b981" fillOpacity={isDark ? 0.08 : 0.06} />
 <ReferenceLine y={targetMax} stroke="#f59e0b" strokeDasharray="3 3" opacity={0.45} />
 <ReferenceLine y={targetMin} stroke="#ef4444" strokeDasharray="3 3" opacity={0.45} />

 {/* Obszar 10% - 90% */}
 <Area 
 type="monotone" 
 dataKey="p10_90" 
 stroke="none" 
 fill="url(#agpOuterGrad)"
 isAnimationActive={true}
 connectNulls
 />
 
 {/* Obszar 25% - 75% */}
 <Area 
 type="monotone" 
 dataKey="p25_75" 
 stroke="none" 
 fill="url(#agpInnerGrad)"
 isAnimationActive={true}
 connectNulls
 />
 
 {/* Mediana 50% */}
 <Line 
 type="monotone" 
 dataKey="median" 
 stroke={isDark ? '#34d399' : '#059669'} 
 strokeWidth={3.5} 
 dot={false}
 isAnimationActive={true}
 connectNulls
 />
 </ComposedChart>
 </ResponsiveContainer>
 </div>
 )}
 </div>

 {/* Statystyki Incydentów */}
 {agpData.length > 0 && (
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-10">
 <div className="bg-rose-500/10 dark:bg-rose-950/35 border-0 shadow-sm rounded-[1.75rem] p-5 flex flex-col relative overflow-hidden group transition-colors">
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 font-bold">
 <AlertTriangle size={20} />
 <span>{t('auto.niedocukrzenia_hipo', { defaultValue: 'Niedocukrzenia (Hipo)' })}</span>
 </div>
 <div className="bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
 {daysBack} {t('auto.dni', { defaultValue: 'Dni' })}
 </div>
 </div>
 
 <div className="flex items-baseline gap-2 mb-1">
 <span className="text-4xl font-black text-rose-700 dark:text-rose-500 leading-none tracking-tighter">{incidentStats.hypos}</span>
 <span className="text-xs font-bold text-rose-600/70 uppercase tracking-widest">{t('auto.incydentów', { defaultValue: 'Incydentów' })}</span>
 </div>
 
 <p className="text-sm font-medium text-rose-800/80 dark:text-rose-300/80 mb-4">
 {t('auto.srednio', { defaultValue: 'Średnio' })} <strong className="text-rose-600 dark:text-rose-400 font-black">{incidentStats.avgHyposPerWeek}</strong> {t('auto.incydentow_na_tydzien', { defaultValue: 'incydentów na tydzień.' })}
 </p>
 
 {incidentStats.peakHypo && (
 <div className="mt-auto bg-white/80 dark:bg-slate-900/70 rounded-2xl p-4 text-xs font-medium text-rose-900 dark:text-rose-200 border-0 shadow-xs">
 <span className="block text-[10px] uppercase font-black tracking-wider text-rose-500/80 mb-1">{t('auto.agp_peak_risk', { defaultValue: 'Największe Ryzyko' })}</span>
 {t('auto.agp_peak_drops', { defaultValue: 'Najczęstsze spadki w godzinach:' })} <strong className="text-rose-600 dark:text-rose-400 font-black">{String(incidentStats.peakHypo.hour).padStart(2, '0')}:00 - {String(incidentStats.peakHypo.hour + 1).padStart(2, '0')}:00</strong> 
 <span className="block mt-1 opacity-70">{t('auto.agp_peak_count', { count: incidentStats.peakHypo.count, defaultValue: `(${incidentStats.peakHypo.count} incydentów w tym przedziale)` })}</span>
 </div>
 )}
 </div>

 <div className="bg-orange-500/10 dark:bg-orange-950/35 border-0 shadow-sm rounded-[1.75rem] p-5 flex flex-col relative overflow-hidden group transition-colors">
 <div className="flex items-center justify-between mb-4">
 <div className="flex items-center gap-2 text-orange-600 dark:text-orange-400 font-bold">
 <ActivitySquare size={20} />
 <span>{t('auto.przecukrzenia_hiper', { defaultValue: 'Przecukrzenia (Hiper)' })}</span>
 </div>
 <div className="bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
 {daysBack} {t('auto.dni', { defaultValue: 'Dni' })}
 </div>
 </div>
 
 <div className="flex items-baseline gap-2 mb-1">
 <span className="text-4xl font-black text-orange-700 dark:text-orange-500 leading-none tracking-tighter">{incidentStats.hypers}</span>
 <span className="text-xs font-bold text-orange-600/70 uppercase tracking-widest">{t('auto.incydentów', { defaultValue: 'Incydentów' })}</span>
 </div>
 
 <p className="text-sm font-medium text-orange-800/80 dark:text-orange-300/80 mb-4">
 {t('auto.srednio', { defaultValue: 'Średnio' })} <strong className="text-orange-600 dark:text-orange-400 font-black">{incidentStats.avgHypersPerWeek}</strong> {t('auto.incydentow_na_tydzien', { defaultValue: 'incydentów na tydzień.' })}
 </p>
 
 {incidentStats.peakHyper && (
 <div className="mt-auto bg-white/80 dark:bg-slate-900/70 rounded-2xl p-4 text-xs font-medium text-orange-900 dark:text-orange-200 border-0 shadow-xs">
 <span className="block text-[10px] uppercase font-black tracking-wider text-orange-500/80 mb-1">{t('auto.agp_peak_risk', { defaultValue: 'Największe Ryzyko' })}</span>
 {t('auto.agp_peak_rises', { defaultValue: 'Najczęstsze wzrosty w godzinach:' })} <strong className="text-orange-600 dark:text-orange-400 font-black">{String(incidentStats.peakHyper.hour).padStart(2, '0')}:00 - {String(incidentStats.peakHyper.hour + 1).padStart(2, '0')}:00</strong> 
 <span className="block mt-1 opacity-70">{t('auto.agp_peak_count', { count: incidentStats.peakHyper.count, defaultValue: `(${incidentStats.peakHyper.count} incydentów w tym przedziale)` })}</span>
 </div>
 )}
 </div>
 </div>
 )}
 </div>
 </div>
 );
}

