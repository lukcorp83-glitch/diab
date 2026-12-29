import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLogsStore } from "../stores/useLogsStore";
import { dailyStatsService, DailySummary } from "../services/dailyStatsService";
import { motion, AnimatePresence } from 'motion/react';
import { UserSettings } from '../types';
import { Calendar, Droplets, Utensils, Syringe, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, ActivitySquare, AlertTriangle, Signal, CheckCircle2, X, History } from 'lucide-react';
import { cn } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { cureBentoDirectional } from '../lib/cureMotion';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import AnimatedNumber from './common/AnimatedNumber';
import AGPReport from './AGPReport';

interface StatisticsViewProps {
  settings?: UserSettings;
  onOpenDayLog?: (dayKey: string) => void;
}

interface DayStats {
  dateStr: string;
  carbs: number;
  insulin: number;
  hypos: number;
  hypers: number;
  siteChange: boolean;
  sensorChange: boolean;
  glucoseCount: number;
  glucoseSum: number;
  inRangeCount: number;
  avgGlucose?: number;
  tir?: number;
}

interface MonthStats {
  monthKey: string;
  monthName: string;
  totalCarbs: number;
  totalInsulin: number;
  siteChanges: number;
  sensorChanges: number;
  hypos: number;
  hypers: number;
  avgGlucose?: number;
  tir?: number;
  glucoseCount: number;
  days: Record<string, DayStats>;
}

export default function StatisticsView({ settings, onOpenDayLog }: StatisticsViewProps) {
  const logs = useLogsStore((state) => state.logs);
  const { t, i18n: i18nHook } = useTranslation();
  const locale = i18nHook.language?.startsWith('en') ? 'en-US' : 'pl-PL';
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<{ dayKey: string; dayNum: number; monthName: string; stats: DayStats } | null>(null);
  const [showAGP, setShowAGP] = useState(false);
  const savedSummaries = useMemo(() => dailyStatsService.getLocalSummaries(), [logs.length]);
  const todayKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }, []);

  useEffect(() => {
    if (!selectedDay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedDay(null);
      if (e.key === 'ArrowLeft') goToPrevDay();
      if (e.key === 'ArrowRight') goToNextDay();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDay]);

  const monthsData = useMemo(() => {
    const data: Record<string, MonthStats> = {};
    const targetMin = settings?.targetMin || 70;
    const targetMax = settings?.targetMax || 180;

    const initDayStats = (dayKey: string): DayStats => ({
      dateStr: dayKey,
      carbs: 0,
      insulin: 0,
      hypos: 0,
      hypers: 0,
      siteChange: false,
      sensorChange: false,
      glucoseCount: 0,
      glucoseSum: 0,
      inRangeCount: 0
    });

    const initMonthStats = (monthKey: string, date: Date): MonthStats => ({
      monthKey,
      monthName: new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(date),
      totalCarbs: 0,
      totalInsulin: 0,
      siteChanges: 0,
      sensorChanges: 0,
      hypos: 0,
      hypers: 0,
      avgGlucose: 0,
      tir: 0,
      glucoseCount: 0,
      days: {}
    });

    // 0. Załaduj podsumowania dni zapisane trwale w danych użytkownika (chmura Firestore / localStorage)
    Object.values(savedSummaries || {}).forEach(s => {
      if (!s || !s.dateStr) return;
      const parts = s.dateStr.split('-');
      if (parts.length < 3) return;
      const year = parseInt(parts[0], 10);
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, monthIdx, day);
      if (isNaN(d.getTime())) return;
      const monthKey = `${parts[0]}-${parts[1]}`;
      
      if (!data[monthKey]) {
        data[monthKey] = initMonthStats(monthKey, d);
      }
      data[monthKey].days[s.dateStr] = {
        dateStr: s.dateStr,
        carbs: s.carbs || 0,
        insulin: s.insulin || 0,
        hypos: s.hypos || 0,
        hypers: s.hypers || 0,
        siteChange: !!s.siteChange,
        sensorChange: !!s.sensorChange,
        glucoseCount: s.glucoseCount || 0,
        glucoseSum: s.avgGlucose && s.glucoseCount ? s.avgGlucose * s.glucoseCount : 0,
        inRangeCount: s.tir && s.glucoseCount ? Math.round((s.tir / 100) * s.glucoseCount) : 0,
        avgGlucose: s.avgGlucose,
        tir: s.tir
      };
    });

    // Sprawdzamy, które dni mają rzeczywiste wpisy w tablicy logs (aby zaktualizować je na żywo)
    const activeLogDayKeys = new Set<string>();
    logs.forEach(l => {
      const ts = l.timestamp || l.createdAt || 0;
      const d = new Date(ts);
      if (!isNaN(d.getTime())) {
        const dk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        activeLogDayKeys.add(dk);
      }
    });

    // Resetujemy dni obecne w logs do czystych wartości, aby przeliczyć je dokładnie ze świeżych logów
    activeLogDayKeys.forEach(dayKey => {
      const parts = dayKey.split('-');
      const monthKey = `${parts[0]}-${parts[1]}`;
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      if (!data[monthKey]) {
        data[monthKey] = initMonthStats(monthKey, d);
      }
      data[monthKey].days[dayKey] = initDayStats(dayKey);
    });

    // 1. Przetwarzanie wszystkich logów (posiłki, bolusy, wymiany)
    logs.forEach(log => {
      const ts = log.timestamp || log.createdAt || 0;
      const date = new Date(ts);
      if (isNaN(date.getTime())) return;
      
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      
      if (!data[monthKey]) {
        data[monthKey] = initMonthStats(monthKey, date);
      }
      
      if (!data[monthKey].days[dayKey]) {
        data[monthKey].days[dayKey] = initDayStats(dayKey);
      }

      // Węglowodany (meal, carbs, linkedMeal)
      const carbVal = Number(
        (log.type === 'meal' || (log.type as any) === 'carbs')
          ? (log.value || (log as any).carbs || (log as any).linkedMeal?.carbs || 0)
          : ((log as any).carbs || (log as any).linkedMeal?.carbs || 0)
      );
      if (carbVal > 0) {
        data[monthKey].days[dayKey].carbs += carbVal;
      }
      
      // Insulina (bolus, units, dose, amount, enteredinsulin)
      const insulinVal = Number(
        (log.type === 'bolus' || (log.type as any) === 'insulin')
          ? (log.value || (log as any).insulin || (log as any).units || (log as any).dose || (log as any).amount || (log as any).enteredinsulin || 0)
          : ((log as any).insulin || (log as any).units || (log as any).dose || (log as any).amount || (log as any).enteredinsulin || 0)
      );
      if (insulinVal > 0) {
        data[monthKey].days[dayKey].insulin += insulinVal;
      }
      
      // Wymiany osprzętu
      if (log.type === 'site_change' || (log.type as any) === 'site') {
        data[monthKey].days[dayKey].siteChange = true;
      }
      if (log.type === 'sensor_change' || (log.type as any) === 'sensor') {
        data[monthKey].days[dayKey].sensorChange = true;
      }
    });

    // 2. Przetwarzanie odczytów glukozy (glucose, sgv, cgm)
    const glucoseLogs = logs
      .filter(l => l.type === 'glucose' || (l.type as any) === 'sgv' || (l.type as any) === 'cgm' || (Number((l as any).sgv || 0) > 0))
      .sort((a, b) => (a.timestamp || (a.createdAt ? new Date(a.createdAt).getTime() : 0)) - (b.timestamp || (b.createdAt ? new Date(b.createdAt).getTime() : 0)));
    
    let currentState: 'normal' | 'hypo' | 'hyper' = 'normal';
    let lastTimestamp = 0;

    glucoseLogs.forEach(log => {
      const ts = log.timestamp || (log.createdAt ? new Date(log.createdAt).getTime() : 0);
      const date = new Date(ts);
      if (isNaN(date.getTime())) return;
      
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      
      if (!data[monthKey]) {
        data[monthKey] = initMonthStats(monthKey, date);
      }

      if (!data[monthKey].days[dayKey]) {
        data[monthKey].days[dayKey] = initDayStats(dayKey);
      }

      // Reset stanu przy przerwie w danych powyżej 2 godzin
      if (lastTimestamp > 0 && (ts - lastTimestamp) > 2 * 60 * 60 * 1000) {
        currentState = 'normal';
      }
      lastTimestamp = ts;

      const val = Number(log.value || (log as any).sgv || 0);
      if (val > 0) {
        const day = data[monthKey].days[dayKey];
        day.glucoseCount += 1;
        day.glucoseSum += val;
        if (val >= targetMin && val <= targetMax) {
          day.inRangeCount += 1;
        }

        let newState: 'normal' | 'hypo' | 'hyper' = 'normal';
        if (val < targetMin) newState = 'hypo';
        else if (val > targetMax) newState = 'hyper';

        if (newState === 'hypo' && currentState !== 'hypo') {
          day.hypos += 1;
        } else if (newState === 'hyper' && currentState !== 'hyper') {
          day.hypers += 1;
        }

        currentState = newState;
      }
    });

    // 3. Obliczenie średnich i TIR dla każdego dnia oraz spójne przeliczenie całego miesiąca
    Object.values(data).forEach(month => {
      let mCarbs = 0;
      let mInsulin = 0;
      let mSiteChanges = 0;
      let mSensorChanges = 0;
      let mHypos = 0;
      let mHypers = 0;
      let mGlucoseCount = 0;
      let mGlucoseSum = 0;
      let mInRangeCount = 0;

      Object.values(month.days).forEach(day => {
        mCarbs += day.carbs || 0;
        mInsulin += day.insulin || 0;
        if (day.siteChange) mSiteChanges += 1;
        if (day.sensorChange) mSensorChanges += 1;
        mHypos += day.hypos || 0;
        mHypers += day.hypers || 0;

        if (day.glucoseCount > 0) {
          if (!day.avgGlucose && day.glucoseSum > 0) {
            day.avgGlucose = Math.round(day.glucoseSum / day.glucoseCount);
          }
          if (day.tir === undefined && day.glucoseCount > 0) {
            day.tir = Math.round((day.inRangeCount / day.glucoseCount) * 100);
          }
          mGlucoseCount += day.glucoseCount;
          mGlucoseSum += (day.avgGlucose ? day.avgGlucose * day.glucoseCount : day.glucoseSum);
          mInRangeCount += (day.tir !== undefined ? Math.round((day.tir / 100) * day.glucoseCount) : day.inRangeCount);
        }
      });

      month.totalCarbs = mCarbs;
      month.totalInsulin = mInsulin;
      month.siteChanges = mSiteChanges;
      month.sensorChanges = mSensorChanges;
      month.hypos = mHypos;
      month.hypers = mHypers;
      month.glucoseCount = mGlucoseCount;
      if (mGlucoseCount > 0) {
        month.avgGlucose = Math.round(mGlucoseSum / mGlucoseCount);
        month.tir = Math.round((mInRangeCount / mGlucoseCount) * 100);
      }
    });

    return Object.values(data).sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [logs, savedSummaries, settings?.targetMin, settings?.targetMax, locale]);

  const allAvailableDays = useMemo(() => {
    const list: { dayKey: string; dayNum: number; monthName: string; stats: DayStats }[] = [];
    monthsData.forEach((m) => {
      Object.entries(m.days).forEach(([dayKey, stats]) => {
        if (stats.carbs > 0 || stats.insulin > 0 || stats.glucoseCount > 0 || stats.siteChange || stats.sensorChange) {
          const dayNum = parseInt(dayKey.split('-')[2] || '0', 10);
          list.push({ dayKey, dayNum, monthName: m.monthName, stats });
        }
      });
    });
    return list.sort((a, b) => a.dayKey.localeCompare(b.dayKey));
  }, [monthsData]);

  const currentDayIdx = selectedDay
    ? allAvailableDays.findIndex((d) => d.dayKey === selectedDay.dayKey)
    : -1;
  const hasPrevDay = currentDayIdx > 0;
  const hasNextDay = currentDayIdx >= 0 && currentDayIdx < allAvailableDays.length - 1;

  const goToPrevDay = () => {
    if (!hasPrevDay) return;
    Haptics.light();
    setSelectedDay(allAvailableDays[currentDayIdx - 1]);
  };

  const goToNextDay = () => {
    if (!hasNextDay) return;
    Haptics.light();
    setSelectedDay(allAvailableDays[currentDayIdx + 1]);
  };

  // Zapisujemy zagregowane podsumowania dni do danych użytkownika (chmura Firebase i localStorage)
  const isSavingRef = useRef(false);
  useEffect(() => {
    if (monthsData.length === 0 || isSavingRef.current) return;
    const summariesToSave: DailySummary[] = [];

    monthsData.forEach(m => {
      Object.values(m.days).forEach(d => {
        if (d.carbs > 0 || d.insulin > 0 || d.glucoseCount > 0 || d.siteChange || d.sensorChange) {
          summariesToSave.push({
            dateStr: d.dateStr,
            carbs: d.carbs,
            insulin: d.insulin,
            hypos: d.hypos,
            hypers: d.hypers,
            siteChange: d.siteChange,
            sensorChange: d.sensorChange,
            glucoseCount: d.glucoseCount,
            avgGlucose: d.avgGlucose,
            tir: d.tir,
            updatedAt: Date.now()
          });
        }
      });
    });

    if (summariesToSave.length > 0) {
      dailyStatsService.saveSummaries(summariesToSave);
    }
  }, [monthsData]);

  // Domyślnie rozwiń najświeższy miesiąc
  useEffect(() => {
    if (monthsData.length > 0 && !expandedMonth) {
      setExpandedMonth(monthsData[0].monthKey);
    }
  }, [monthsData, expandedMonth]);

  const daysOfData = useMemo(() => {
    let count = 0;
    monthsData.forEach(m => {
      Object.values(m.days).forEach(d => {
        if (d.carbs > 0 || d.insulin > 0 || d.glucoseCount > 0 || d.siteChange || d.sensorChange) {
          count++;
        }
      });
    });
    return count;
  }, [monthsData]);

  if (monthsData.length === 0) {
    return (
      <div className="text-center text-slate-500 mt-10">
        {t('auto.brak_danych_do_wyświetlenia_statyst', { defaultValue: i18n.t('auto.brak_danych_do_wyswietlen', { defaultValue: "Brak danych do wyświetlenia statystyk." }) })}
      </div>
    );
  }

  const targetMin = settings?.targetMin || 70;
  const targetMax = settings?.targetMax || 180;
  const motionEnabled = !settings?.ecoMode;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {daysOfData > 0 && (
          <div
            style={cureBentoDirectional('left', 0, motionEnabled).style}
            className={cn(
              "flex-1 min-w-[200px] bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-400 px-3.5 py-2.5 rounded-full text-xs font-medium text-center flex items-center justify-center gap-2",
              cureBentoDirectional('left', 0, motionEnabled).className
            )}
          >
            <Calendar size={14} className="shrink-0" />
            <span>
              {t('auto.statystyki_wygenerowane_na_podstaw', { defaultValue: "Statystyki wygenerowane na podstawie" })}{" "}
              <span className="font-black">{daysOfData}</span>{" "}
              {t('auto.ostatnich_dni', { defaultValue: "ostatnich dni logów." })}
            </span>
          </div>
        )}
        {settings && (
          <button
            type="button"
            onClick={() => {
              Haptics.light();
              setShowAGP(true);
            }}
            style={cureBentoDirectional('right', 80, motionEnabled).style}
            className={cn(
              "px-4 py-2.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black uppercase tracking-wider shadow-sm shadow-indigo-600/20 active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer shrink-0",
              cureBentoDirectional('right', 80, motionEnabled).className
            )}
          >
            <ActivitySquare size={14} />
            <span>{t('auto.stat_open_agp', { defaultValue: 'Raport AGP' })}</span>
          </button>
        )}
      </div>
      {monthsData.map((month, monthIdx) => {
        const isExpanded = expandedMonth === month.monthKey;
        
        const daysWithCarbs = Object.values(month.days).filter(d => d.carbs > 0).length || 1;
        const avgCarbs = month.totalCarbs / daysWithCarbs;
        
        const daysWithInsulin = Object.values(month.days).filter(d => d.insulin > 0).length || 1;
        const avgInsulin = month.totalInsulin / daysWithInsulin;
        const weekdayLabels = i18n.language?.startsWith('en')
          ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
          : ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'Sb', 'Nd'];

        const summaryGrid = (
          <div className="space-y-2.5 h-full flex flex-col justify-between">
                {/* Asymetryczne Bento: lewa połowa (1/2) = główna karta miesiąca, prawa połowa (1/2) = 2x2 mniejsze statystyki */}
                <div className="grid grid-cols-12 gap-2.5 flex-1">
                  <div className="col-span-6 rounded-[1.75rem] bg-gradient-to-br from-emerald-500/14 via-teal-500/10 to-indigo-500/10 p-3.5 sm:p-4 flex flex-col justify-between min-w-0 overflow-hidden">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 min-w-0">
                        <ActivitySquare size={14} className="shrink-0" />
                        <span className="text-[9.5px] font-black uppercase tracking-wider truncate">
                          {t('auto.srednia_glikemia', { defaultValue: 'Średnia glikemia' })}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl sm:text-4xl font-black text-emerald-700 dark:text-emerald-400 leading-none tabular-nums">
                          {month.avgGlucose && month.avgGlucose > 0 ? <AnimatedNumber value={month.avgGlucose} /> : '—'}
                        </span>
                        <span className="text-[10px] font-bold text-emerald-600/75 whitespace-nowrap">mg/dL</span>
                      </div>
                    </div>

                    <div className="mt-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-1 text-teal-700 dark:text-teal-400">
                        <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-wider truncate">
                          <CheckCircle2 size={12} className="shrink-0" />
                          TIR
                        </span>
                        <span className="text-sm font-black tabular-nums">
                          {month.glucoseCount > 0 ? <AnimatedNumber value={month.tir ?? 0} suffix="%" /> : '—'}
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-white/60 dark:bg-slate-950/40 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                          style={{ width: `${month.glucoseCount > 0 ? Math.min(100, month.tir ?? 0) : 0}%` }}
                        />
                      </div>
                      {month.glucoseCount > 0 && (
                        <p className="text-[9px] font-bold text-teal-700/70 dark:text-teal-300/70 truncate">
                          {month.glucoseCount} pom.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Prawa połowa: 2x2 mniejsze kafle */}
                  <div className="col-span-6 grid grid-cols-2 gap-2">
                    <div className="bg-amber-500/12 rounded-[1.35rem] p-2.5 flex flex-col justify-between min-w-0 overflow-hidden">
                      <div className="flex items-center gap-1 text-amber-600 min-w-0">
                        <Utensils size={12} className="shrink-0" />
                        <span className="text-[8.5px] font-black uppercase tracking-wider truncate">{t('auto.ww_short', { defaultValue: 'Węgl.' })}</span>
                      </div>
                      <div>
                        <span className="text-sm sm:text-base font-black text-amber-700 dark:text-amber-400 leading-none block tabular-nums">
                          <AnimatedNumber value={Math.round(month.totalCarbs)} suffix="g" />
                        </span>
                        <span className="text-[8.5px] font-bold text-amber-600/75 whitespace-nowrap">~{Math.round(avgCarbs)}/d</span>
                      </div>
                    </div>

                    <div className="bg-indigo-500/12 rounded-[1.35rem] p-2.5 flex flex-col justify-between min-w-0 overflow-hidden">
                      <div className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 min-w-0">
                        <Syringe size={12} className="shrink-0" />
                        <span className="text-[8.5px] font-black uppercase tracking-wider truncate">{t('auto.insulina', { defaultValue: 'Insulina' })}</span>
                      </div>
                      <div>
                        <span className="text-sm sm:text-base font-black text-indigo-700 dark:text-indigo-400 leading-none block tabular-nums">
                          <AnimatedNumber value={month.totalInsulin} decimals={1} suffix="j" />
                        </span>
                        <span className="text-[8.5px] font-bold text-indigo-600/75 whitespace-nowrap">~{avgInsulin.toFixed(1)}/d</span>
                      </div>
                    </div>

                    <div className="bg-rose-500/12 rounded-[1.35rem] p-2.5 flex flex-col justify-between min-w-0">
                      <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400 min-w-0">
                        <AlertTriangle size={12} className="shrink-0" />
                        <span className="text-[8.5px] font-black uppercase tracking-wider truncate">{t('auto.hipo', { defaultValue: 'Hipo' })}</span>
                      </div>
                      <span className="text-lg font-black text-rose-700 dark:text-rose-400 leading-none tabular-nums">{month.hypos}</span>
                    </div>

                    <div className="bg-orange-500/12 rounded-[1.35rem] p-2.5 flex flex-col justify-between min-w-0">
                      <div className="flex items-center gap-1 text-orange-600 dark:text-orange-400 min-w-0">
                        <ActivitySquare size={12} className="shrink-0" />
                        <span className="text-[8.5px] font-black uppercase tracking-wider truncate">{t('auto.hiper', { defaultValue: 'Hiper' })}</span>
                      </div>
                      <span className="text-lg font-black text-orange-700 dark:text-orange-400 leading-none tabular-nums">{month.hypers}</span>
                    </div>
                  </div>
                </div>

                {/* Dolny rząd: wymiany osprzętu w pigułkach */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="bg-teal-500/10 rounded-full px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 truncate">
                      <Droplets size={13} className="shrink-0" />
                      {t('auto.wymiany_wkłuć', { defaultValue: i18n.t('auto.wymiany_wkluc', { defaultValue: "Wymiany wkłuć" }) })}
                    </span>
                    <span className="text-sm font-black text-teal-700 dark:text-teal-300 tabular-nums shrink-0">{month.siteChanges}</span>
                  </div>

                  <div className="bg-indigo-500/10 rounded-full px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[9.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 truncate">
                      <Signal size={13} className="shrink-0" />
                      {t('auto.wymiany_sensorów', { defaultValue: i18n.t('auto.wymiany_sensorow', { defaultValue: "Wymiany sensorów" }) })}
                    </span>
                    <span className="text-sm font-black text-indigo-700 dark:text-indigo-300 tabular-nums shrink-0">{month.sensorChanges}</span>
                  </div>
                </div>
          </div>
        );

        const monthAnim = cureBentoDirectional(monthIdx % 2 === 0 ? 'left' : 'right', 110 + Math.min(monthIdx, 6) * 70, motionEnabled);
        return (
          <div
            key={month.monthKey}
            style={monthAnim.style}
            className={cn(
              "bg-white/95 dark:bg-slate-900/80 border-0 rounded-[2rem] overflow-hidden transition-all shadow-[0_10px_24px_-10px_rgba(15,23,42,0.1)] dark:shadow-[0_12px_26px_-10px_rgba(0,0,0,0.55)]",
              monthAnim.className
            )}
          >
            {/* Nagłówek miesiąca */}
            <div 
              onClick={() => {
                Haptics.light();
                setExpandedMonth(isExpanded ? null : month.monthKey);
              }}
              className="px-5 pt-5 pb-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
            >
              <div className="flex justify-between items-center">
                <h3 className="font-black text-lg capitalize flex items-center gap-2 dark:text-white">
                  <Calendar size={18} className="text-indigo-500" />
                  {month.monthName}
                </h3>
                {isExpanded ? <ChevronUp size={20} className="text-slate-400" /> : <ChevronDown size={20} className="text-slate-400" />}
              </div>
            </div>

            {!isExpanded && (
              <div
                onClick={() => {
                  Haptics.light();
                  setExpandedMonth(month.monthKey);
                }}
                className="px-5 pb-5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                {summaryGrid}
              </div>
            )}

            {/* Zestawienie dzienne (Kalendarz) + na PC duży kwadrat podsumowania wtopiony w lewy górny róg siatki Bento */}
            <AnimatePresence>
              {isExpanded && (() => {
                const [yearStr, monthStr] = month.monthKey.split('-');
                const year = parseInt(yearStr);
                const monthIdx = parseInt(monthStr) - 1;
                const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
                const firstDayOfMonth = new Date(year, monthIdx, 1).getDay();
                const startOffset = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;
                const blankDays = Array(startOffset).fill(null);
                
                const monthDays = Array.from({length: daysInMonth}, (_, i) => {
                  const d = i + 1;
                  const dayKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
                  const jsDay = new Date(year, monthIdx, d).getDay();
                  const weekdayShort = weekdayLabels[jsDay === 0 ? 6 : jsDay - 1];
                  return { d, dayKey, weekdayShort, stats: month.days[dayKey] };
                });

                return (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="px-4 sm:px-5 pb-5"
                  >
                    <div className="space-y-2">
                      <div className="flex justify-between items-center mb-2">
                        <h4 className="text-[10px] font-black uppercase text-slate-400 tracking-widest">
                          {t('auto.zestawienie_dzienne', { defaultValue: 'Zestawienie Dzienne' })}
                        </h4>
                        <div className="flex items-center gap-2 text-[9px] text-slate-400 font-bold">
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            {t('auto.norma', { defaultValue: 'W normie' })}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                            {t('auto.hipo', { defaultValue: 'Hipo' })}
                          </span>
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-orange-500"></span>
                            {t('auto.hiper', { defaultValue: 'Hiper' })}
                          </span>
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center mb-1 lg:hidden">
                        {weekdayLabels.map(day => (
                          <div key={day} className="text-[9px] font-black uppercase text-slate-400">{day}</div>
                        ))}
                      </div>
                      
                      <div className="grid grid-cols-7 gap-1 lg:gap-1.5 lg:auto-rows-fr">
                        {/* Duży kwadrat podsumowania: na telefonie nad kalendarzem, na PC 3×2 w lewym górnym rogu siatki */}
                        <div className="col-span-7 mb-2 lg:mb-0 lg:col-span-3 lg:row-span-2 lg:pr-1">
                          {summaryGrid}
                        </div>
                        {blankDays.map((_, i) => (
                          <div key={`blank-${i}`} className="min-h-[4.6rem] sm:min-h-[5.4rem] rounded-xl bg-slate-50 dark:bg-transparent lg:hidden"></div>
                        ))}
                        {monthDays.map(({ d, dayKey, weekdayShort, stats }) => {
                          const isToday = dayKey === todayKey;
                          const hasData = stats && (
                            stats.carbs > 0 || 
                            stats.insulin > 0 || 
                            stats.glucoseCount > 0 || 
                            stats.siteChange || 
                            stats.sensorChange || 
                            stats.hypos > 0 || 
                            stats.hypers > 0
                          );

                          return (
                            <motion.div
                              key={dayKey}
                              whileTap={hasData ? { scale: 0.94 } : undefined}
                              onClick={() => {
                                if (hasData && stats) {
                                  Haptics.light();
                                  setSelectedDay({ dayKey, dayNum: d, monthName: month.monthName, stats });
                                }
                              }}
                              className={cn(
                                "min-h-[4.6rem] sm:min-h-[5.4rem] rounded-xl flex flex-col justify-between items-center relative border p-1 py-1.5 transition-colors shadow-sm select-none",
                                hasData
                                  ? "bg-white dark:bg-slate-800/60 border-slate-100 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-500/40 cursor-pointer"
                                  : "bg-slate-50/50 dark:bg-slate-800/10 border-transparent opacity-40",
                                isToday && "ring-2 ring-indigo-500/70 dark:ring-indigo-400/70 opacity-100"
                              )}
                            >
                              <span className={cn(
                                "text-[10px] sm:text-xs font-black absolute top-1 left-1.5 leading-none", 
                                isToday
                                  ? "text-indigo-600 dark:text-indigo-400"
                                  : hasData
                                    ? "text-slate-700 dark:text-slate-300"
                                    : "text-slate-400"
                              )}>
                                {d}
                                <span className="hidden lg:inline opacity-55 font-bold text-[9px] ml-1 uppercase">{weekdayShort}</span>
                              </span>

                              {/* Wskaźniki wymiany wkłucia i sensora na górze */}
                              <div className="absolute top-1 right-1.5 flex gap-0.5 z-10">
                                {stats?.sensorChange && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shadow-sm animate-pulse" title={t('auto.dzień_wymiany_sensora', { defaultValue: i18n.t('auto.dzien_wymiany_sensora', { defaultValue: "Dzień wymiany sensora" }) })} />
                                )}
                                {stats?.siteChange && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shadow-sm animate-pulse" title={t('auto.dzień_wymiany_wkłucia', { defaultValue: i18n.t('auto.dzien_wymiany_wklucia', { defaultValue: "Dzień wymiany wkłucia" }) })} />
                                )}
                              </div>
                              
                              {stats && (
                                <div className="flex flex-col items-center justify-between h-full w-full">
                                  {/* 1. Węglowodany i Insulina w jednym wierszu */}
                                  <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 w-full mt-3 px-0.5 text-center">
                                    {stats.carbs > 0 && (
                                      <div className="text-[8px] sm:text-[9.5px] font-black text-amber-500 leading-none" title={t('auto.węglowodany', { defaultValue: i18n.t('auto.weglowodany', { defaultValue: "Węglowodany" }) })}>
                                        {Math.round(stats.carbs)}g
                                      </div>
                                    )}
                                    {stats.insulin > 0 && (
                                      <div className="text-[8px] sm:text-[9.5px] font-black text-indigo-600 dark:text-indigo-400 leading-none" title={t('auto.insulina', { defaultValue: 'Insulina' })}>
                                        {stats.insulin.toFixed(1)}j
                                      </div>
                                    )}
                                  </div>

                                  {/* 2. Średnia glikemia danego dnia z kolorowaniem statusu */}
                                  {stats.avgGlucose !== undefined && stats.avgGlucose > 0 && (
                                    <div 
                                      className={cn(
                                        "text-[8px] sm:text-[9.5px] font-black px-1 py-0.5 rounded-md leading-tight text-center my-auto transition-transform hover:scale-105",
                                        stats.avgGlucose < targetMin 
                                          ? "bg-rose-500/15 text-rose-600 dark:text-rose-400" 
                                          : stats.avgGlucose > targetMax 
                                            ? "bg-orange-500/15 text-orange-600 dark:text-orange-400" 
                                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                      )}
                                      title={t('auto.stat_day_title', { avg: stats.avgGlucose, tir: stats.tir ?? 0, count: stats.glucoseCount, defaultValue: `Średnia glikemia: ${stats.avgGlucose} mg/dL | W normie: ${stats.tir ?? 0}% | Pomiarów: ${stats.glucoseCount}` })}
                                    >
                                      {stats.avgGlucose}
                                      <span className="text-[6.5px] opacity-75 font-semibold ml-0.5">mg</span>
                                    </div>
                                  )}

                                  {/* 3. Hipoglikemia / Hiperglikemia / Wymiany na dole */}
                                  {(stats.hypos > 0 || stats.hypers > 0 || stats.siteChange || stats.sensorChange) && (
                                    <div className="flex flex-wrap gap-0.5 sm:gap-1 justify-center items-center w-full mt-auto pt-0.5">
                                      {stats.hypos > 0 && (
                                        <div className="text-white bg-rose-500 text-[7px] sm:text-[8px] px-0.5 sm:px-1 py-0.5 rounded font-black leading-none min-w-[12px] text-center" title={`Niski cukier: ${stats.hypos} razy`}>
                                          {stats.hypos}↓
                                        </div>
                                      )}
                                      {stats.hypers > 0 && (
                                        <div className="text-white bg-orange-500 text-[7px] sm:text-[8px] px-0.5 sm:px-1 py-0.5 rounded font-black leading-none min-w-[12px] text-center" title={`Wysoki cukier: ${stats.hypers} razy`}>
                                          {stats.hypers}↑
                                        </div>
                                      )}
                                      {stats.siteChange && (
                                        <div className="flex items-center justify-center text-white bg-teal-500 p-0.5 rounded shadow-sm hover:scale-110 transition-transform" title={t('auto.wymiana_wkłucia', { defaultValue: i18n.t('auto.wymiana_wklucia', { defaultValue: "Wymiana wkłucia" }) })}>
                                          <Droplets size={8} className="stroke-[3]" />
                                        </div>
                                      )}
                                      {stats.sensorChange && (
                                        <div className="flex items-center justify-center text-white bg-indigo-500 p-0.5 rounded shadow-sm hover:scale-110 transition-transform" title={t('auto.wymiana_sensora', { defaultValue: 'Wymiana sensora' })}>
                                          <Signal size={8} className="stroke-[3]" />
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </motion.div>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                );
              })()}
            </AnimatePresence>
          </div>
        );
      })}

      {/* Powiększony podgląd wybranego dnia z rozmyciem tła */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {selectedDay && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => { Haptics.light(); setSelectedDay(null); }}
              className="fixed inset-0 z-[120] bg-slate-950/60 backdrop-blur-md flex items-center justify-center p-4"
            >
              <motion.div
                key={selectedDay.dayKey}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={{ left: hasNextDay ? 0.35 : 0.08, right: hasPrevDay ? 0.35 : 0.08 }}
                onDragEnd={(_e, info) => {
                  if (info.offset.x > 65 || info.velocity.x > 350) {
                    goToPrevDay();
                  } else if (info.offset.x < -65 || info.velocity.x < -350) {
                    goToNextDay();
                  }
                }}
                initial={{ scale: 0.78, opacity: 0, y: 18 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.82, opacity: 0, y: 12 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white dark:bg-slate-900 rounded-[2rem] border-0 shadow-2xl p-6 space-y-5 relative overflow-hidden touch-pan-y"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-indigo-500">
                      {t('auto.podsumowanie_dnia', { defaultValue: 'Podsumowanie dnia' })}
                    </p>
                    <h3 className="text-xl font-black text-slate-900 dark:text-white capitalize mt-0.5">
                      {selectedDay.dayNum} {selectedDay.monthName}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={goToPrevDay}
                      disabled={!hasPrevDay}
                      className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors active:scale-90 cursor-pointer"
                      aria-label={t('auto.stat_prev_day', { defaultValue: "Poprzedni dzień" })}
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={goToNextDay}
                      disabled={!hasNextDay}
                      className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-600 dark:text-slate-300 transition-colors active:scale-90 cursor-pointer"
                      aria-label={t('auto.stat_next_day', { defaultValue: "Następny dzień" })}
                    >
                      <ChevronRight size={18} />
                    </button>
                    <button
                      type="button"
                      onClick={() => { Haptics.light(); setSelectedDay(null); }}
                      className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-slate-300 transition-colors active:scale-90 cursor-pointer"
                      aria-label={t('auto.stat_close', { defaultValue: "Zamknij" })}
                    >
                      <X size={18} />
                    </button>
                  </div>
                </div>

                {/* Główne 4 metryki dnia */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-emerald-500/12 border-0">
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 mb-1">
                      <ActivitySquare size={14} />
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {t('auto.srednia_glikemia', { defaultValue: 'Średnia glikemia' })}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400">
                        {selectedDay.stats.avgGlucose && selectedDay.stats.avgGlucose > 0 ? selectedDay.stats.avgGlucose : '—'}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-600/70">mg/dL</span>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-teal-500/12 border-0">
                    <div className="flex items-center gap-1.5 text-teal-600 dark:text-teal-400 mb-1">
                      <CheckCircle2 size={14} />
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {t('auto.w_normie_tir', { defaultValue: 'W normie (TIR)' })}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-teal-700 dark:text-teal-400">
                        {selectedDay.stats.glucoseCount > 0 ? <AnimatedNumber value={selectedDay.stats.tir ?? 0} suffix="%" /> : '—'}
                      </span>
                      {selectedDay.stats.glucoseCount > 0 && (
                        <span className="text-[11px] font-bold text-teal-600/70">
                          ({selectedDay.stats.glucoseCount} pom.)
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-amber-500/12 border-0">
                    <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 mb-1">
                      <Utensils size={14} />
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {t('auto.węglowodany', { defaultValue: 'Węglowodany' })}
                      </span>
                    </div>
                    <span className="text-2xl font-black text-amber-700 dark:text-amber-500">
                      {Math.round(selectedDay.stats.carbs)}g
                    </span>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-indigo-500/12 border-0">
                    <div className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 mb-1">
                      <Syringe size={14} />
                      <span className="text-[10px] font-bold uppercase tracking-wider">
                        {t('auto.insulina', { defaultValue: 'Insulina' })}
                      </span>
                    </div>
                    <span className="text-2xl font-black text-indigo-700 dark:text-indigo-400">
                      {selectedDay.stats.insulin.toFixed(1)}j
                    </span>
                  </div>
                </div>

                {/* Pasek TIR dnia */}
                {selectedDay.stats.glucoseCount > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <span>{t('auto.w_zakresie', { defaultValue: 'Czas w zakresie' })}</span>
                      <span className="text-emerald-600 dark:text-emerald-400">{selectedDay.stats.tir ?? 0}%</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(100, selectedDay.stats.tir ?? 0)}%` }}
                        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 rounded-full"
                      />
                    </div>
                  </div>
                )}

                {/* Odczyty poza progiem i wymiany osprzętu */}
                {(selectedDay.stats.hypos > 0 || selectedDay.stats.hypers > 0 || selectedDay.stats.siteChange || selectedDay.stats.sensorChange) && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                    {selectedDay.stats.hypos > 0 && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-black">
                        <AlertTriangle size={13} />
                        <span>{t('auto.stat_below_thr', { count: selectedDay.stats.hypos, defaultValue: `Poniżej progu: ${selectedDay.stats.hypos}×` })}</span>
                      </div>
                    )}
                    {selectedDay.stats.hypers > 0 && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/15 text-orange-600 dark:text-orange-400 text-xs font-black">
                        <ActivitySquare size={13} />
                        <span>{t('auto.stat_above_thr', { count: selectedDay.stats.hypers, defaultValue: `Powyżej progu: ${selectedDay.stats.hypers}×` })}</span>
                      </div>
                    )}
                    {selectedDay.stats.siteChange && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-400 text-xs font-black">
                        <Droplets size={13} />
                        <span>{t('auto.wymiana_wkłucia', { defaultValue: 'Wymiana wkłucia' })}</span>
                      </div>
                    )}
                    {selectedDay.stats.sensorChange && (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-xs font-black">
                        <Signal size={13} />
                        <span>{t('auto.wymiana_sensora', { defaultValue: 'Wymiana sensora' })}</span>
                      </div>
                    )}
                  </div>
                )}

                {onOpenDayLog && (
                  <button
                    type="button"
                    onClick={() => {
                      Haptics.light();
                      const dayKey = selectedDay.dayKey;
                      setSelectedDay(null);
                      onOpenDayLog(dayKey);
                    }}
                    className="w-full h-11 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xs uppercase tracking-wider shadow-md shadow-indigo-600/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <History size={15} />
                    <span>{t('auto.stat_open_day_log', { defaultValue: 'Zobacz wpisy z tego dnia' })}</span>
                    <ChevronRight size={15} />
                  </button>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}

      <AnimatePresence>
        {showAGP && settings && (
          <AGPReport
            settings={settings}
            onClose={() => setShowAGP(false)}
            theme={document.documentElement.classList.contains('dark') ? 'dark' : 'light'}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
