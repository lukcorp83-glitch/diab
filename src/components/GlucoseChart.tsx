import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLogsStore } from "../stores/useLogsStore";
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'react-hot-toast';
import { LogEntry, UserSettings } from '../types';
import { MLAnalyzer } from '../services/mlSugarAnalyzer';
import { PredictionAccuracyTracker } from '../lib/predictionAccuracyTracker';
import { getTs, cn } from '../lib/utils';
import { Haptics } from '../lib/haptics';
import { getBasalRateAtTime } from '../lib/nightscoutUtils';
import GlikoSenseIcon from './GlikoSenseIcon';

import { Plus, Minus, Maximize2, Move, Droplets, Signal, Apple, Syringe, Activity, Zap, Waves, X } from 'lucide-react';
import { useTranslation } from "react-i18next";
import i18n from "../i18n";

// Insulin on Board calculation using a more realistic decay model
const calculateIOBAt = (time: number, boluses: LogEntry[], diaHours: number) => {
 const diaMs = diaHours * 60 * 60 * 1000;
 return boluses.reduce((sum, b) => {
 const timeSince = time - getTs(b.timestamp);
 if (timeSince < 0 || timeSince >= diaMs) return sum;
 
 const x = timeSince / diaMs;
 // Cubic decay for realistic sigmoid shape
 const remaining = Math.max(0, 1 - (3 * Math.pow(x, 2) - 2 * Math.pow(x, 3)));
 
 return sum + b.value * remaining;
 }, 0);
};

// Insulin Activity Profile (Action Curve) - peaks around 60-90 min then decays
const calculateActivityAt = (time: number, boluses: LogEntry[], diaHours: number) => {
 const diaMs = diaHours * 60 * 60 * 1000;
 return boluses.reduce((sum, b) => {
 const timeSince = time - getTs(b.timestamp);
 if (timeSince < 0 || timeSince >= diaMs) return sum;
 
 const x = timeSince / diaMs;
 // A skewed curve that peaks around 0.2-0.25 (approx 1h for 4h DIA)
 // and returns to 0 at the end of DIA.
 const activity = Math.max(0, 15 * x * Math.pow(1 - x, 3));
 
 return sum + b.value * activity;
 }, 0);
};

interface GlucoseChartProps {
 hours: number;
 targetMin: number;
 targetMax: number;
 theme: 'light' | 'dark' | 'system';
 settings?: UserSettings;
 showLoopSimulation?: boolean;
 showMLPrediction?: boolean;
 showBasal?: boolean;
 onToggleBasal?: () => void;
 pumpStatus?: any;
 compact?: boolean;
}

export default function GlucoseChart({ 
 hours, 
 targetMin, 
 targetMax, 
 theme, 
 settings, 
 showLoopSimulation, 
 showMLPrediction,
 showBasal: propShowBasal,
 onToggleBasal,
 pumpStatus,
 compact = false
}: GlucoseChartProps) {
 const logs = useLogsStore((state) => state.logs);
 const { t } = useTranslation();
 const [crosshair, setCrosshair] = useState<{ x: number, data: any, tClick: number } | null>(null);
 const lastCrosshairSetAtRef = useRef<number>(0);
 const [internalShowBasal, setInternalShowBasal] = useState<boolean>(() => {
   try {
     const saved = localStorage.getItem('glikosfera_chart_basal');
     return saved !== null ? JSON.parse(saved) : true;
   } catch (_) {
     return true;
   }
 });
 const showBasal = propShowBasal !== undefined ? propShowBasal : internalShowBasal;

 const handleToggleBasal = (e: React.MouseEvent) => {
   e.stopPropagation();
   Haptics.selection();
   if (onToggleBasal) {
     onToggleBasal();
   } else {
     setInternalShowBasal(prev => {
       const next = !prev;
       try { localStorage.setItem('glikosfera_chart_basal', JSON.stringify(next)); } catch (_) {}
       return next;
     });
   }
 };
 const [mlPredictionDataState, setMlPredictionDataState] = useState<{timestamp: number, value: number, confidenceMin?: number, confidenceMax?: number}[]>([]);
 const [isMlProcessing, setIsMlProcessing] = useState(false);
 const [engineRefreshTick, setEngineRefreshTick] = useState(0);

 useEffect(() => {
   const onEngineChange = () => setEngineRefreshTick((v) => v + 1);
   window.addEventListener('storage', onEngineChange);
   window.addEventListener('glikosense_backend_changed', onEngineChange);
   return () => {
     window.removeEventListener('storage', onEngineChange);
     window.removeEventListener('glikosense_backend_changed', onEngineChange);
   };
 }, []);

 useEffect(() => {
 if (!showMLPrediction || logs.length < 5) {
 setMlPredictionDataState([]);
 return;
 }

 let isMounted = true;
 const runAnalysis = async () => {
 setIsMlProcessing(true);
 try {
 // Use 'quick' mode for the chart to keep it responsive
 const result = await MLAnalyzer.analyzeData(logs, engineRefreshTick > 0, 'quick');
 if (isMounted && result.predictionCurve) {
 setMlPredictionDataState(result.predictionCurve.map(p => ({
 timestamp: p.timestamp,
 value: p.value,
 confidenceMin: p.confidenceMin,
 confidenceMax: p.confidenceMax
 })));
 }
 } catch (err) {
 console.error("ML Prediction error in chart:", err);
 } finally {
 if (isMounted) setIsMlProcessing(false);
 }
 };

 runAnalysis();
 return () => { isMounted = false; };
 }, [logs, showMLPrediction, engineRefreshTick]);
 
 // Interactive View State
 const [zoomLevel, setZoomLevel] = useState(1); // 1 = default (hours), higher = zoom in
 const [panOffsetMs, setPanOffsetMs] = useState(0);
 const [isDragging, setIsDragging] = useState(false);
 const [lastX, setLastX] = useState<number | null>(null);

  const prevHoursRef = useRef<number>(hours);
  const hasAnimatedRef = useRef<boolean>(false);
  const animStartTimeRef = useRef<number | null>(null);

  useEffect(() => {
    // Reset view when base hours change
    setZoomLevel(1);
    setPanOffsetMs(0);
    if (prevHoursRef.current !== hours) {
      prevHoursRef.current = hours;
      hasAnimatedRef.current = false;
      animStartTimeRef.current = null;
    }
  }, [hours]);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const pendingPanRef = React.useRef<number>(0);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const handleZoomIn = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomLevel(prev => Math.min(prev * 1.4, 30));
  };

  const handleZoomOut = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomLevel(prev => Math.max(prev / 1.4, 0.1));
  };

  const handleReset = (e: React.MouseEvent) => {
    e.stopPropagation();
    setZoomLevel(1);
    setPanOffsetMs(0);
  };

  const minPanOffset = useMemo(() => {
    if (!logs || logs.length === 0) return -7 * 24 * 60 * 60 * 1000;
    let earliest = Date.now();
    for (const l of logs) {
      const ts = (l as any).timestamp || ((l as any).createdAt ? new Date((l as any).createdAt).getTime() : 0);
      if (ts > 0 && ts < earliest) earliest = ts;
    }
    return Math.min(-24 * 60 * 60 * 1000, earliest - Date.now() - 12 * 60 * 60 * 1000);
  }, [logs]);

  const clampPanOffset = useCallback((offset: number) => {
    return Math.max(minPanOffset, Math.min(0, offset));
  }, [minPanOffset]);

  const handleMouseDownNative = (e: React.MouseEvent) => {
    setIsDragging(true);
    setLastX(e.clientX);
  };

  const handleMouseMoveNative = (e: React.MouseEvent) => {
    if (isDragging && lastX !== null && containerRef.current) {
      const width = containerRef.current.clientWidth || 1000;
      const rangeMs = (hours * 60 * 60 * 1000) / zoomLevel;
      const msPerPixel = rangeMs / width;
      const deltaX = e.clientX - lastX;
      setLastX(e.clientX);
      pendingPanRef.current += deltaX * msPerPixel;

      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          const delta = pendingPanRef.current;
          pendingPanRef.current = 0;
          rafIdRef.current = null;
          if (delta !== 0) {
            setPanOffsetMs(prev => clampPanOffset(prev - delta));
          }
        });
      }
    }
  };

  const handleMouseUpNative = () => {
    setIsDragging(false);
    setLastX(null);
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingPanRef.current = 0;
  };

  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const touchAxisLockRef = useRef<'x' | 'y' | null>(null);

  const handleTouchStartNative = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      if (compact && zoomLevel <= 1) {
        touchStartPosRef.current = null;
        touchAxisLockRef.current = 'y';
        setIsDragging(false);
        return;
      }
      touchStartPosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      touchAxisLockRef.current = null;
      setIsDragging(true);
      setLastX(e.touches[0].clientX);
    }
  };

  const handleTouchMoveNative = (e: React.TouchEvent) => {
    if (compact && zoomLevel <= 1) return;
    if (isDragging && e.touches.length === 1 && lastX !== null && containerRef.current) {
      const currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;

      if (touchAxisLockRef.current === null && touchStartPosRef.current) {
        const dx = Math.abs(currentX - touchStartPosRef.current.x);
        const dy = Math.abs(currentY - touchStartPosRef.current.y);
        if (dx < 8 && dy < 8) return;
        touchAxisLockRef.current = dy >= dx * 0.9 ? 'y' : 'x';
      }
      if (touchAxisLockRef.current === 'y') return;

      const width = containerRef.current.clientWidth || 1000;
      const rangeMs = (hours * 60 * 60 * 1000) / zoomLevel;
      const msPerPixel = rangeMs / width;
      const deltaX = currentX - lastX;
      setLastX(currentX);
      pendingPanRef.current += deltaX * msPerPixel;

      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          const delta = pendingPanRef.current;
          pendingPanRef.current = 0;
          rafIdRef.current = null;
          if (delta !== 0) {
            setPanOffsetMs(prev => clampPanOffset(prev - delta));
          }
        });
      }
    }
  };

  // Pre-sort and partition logs ONCE when logs change, rather than on every pan move
  const partitionedLogs = useMemo(() => {
    const getLogTs = (l: any) => l.timestamp || (l.createdAt ? new Date(l.createdAt).getTime() : 0);
    const gLogs: any[] = [];
    const bLogs: any[] = [];
    const mLogs: any[] = [];
    const siteLogs: any[] = [];
    const sensorLogs: any[] = [];
    const basalLogs: any[] = [];

    for (let i = 0; i < (logs || []).length; i++) {
      const l = logs[i];
      const ts = getLogTs(l);
      if (l.type === 'glucose' || l.type === 'sgv') {
        gLogs.push({ ...l, timestamp: ts });
      } else if (l.type === 'bolus' || (l.type as any) === 'insulin') {
        bLogs.push({ ...l, timestamp: ts });
      } else if (l.type === 'meal') {
        const mealCarbs = Number((l as any).carbs ?? l.value ?? 0);
        const mealProt = Number((l as any).protein || 0);
        const mealFat = Number((l as any).fat || 0);
        if (mealCarbs > 0 || mealProt > 0 || mealFat > 0) {
          mLogs.push({ ...l, timestamp: ts });
        }
      } else if (l.type === 'site_change') {
        siteLogs.push({ ...l, timestamp: ts });
      } else if (l.type === 'sensor_change') {
        sensorLogs.push({ ...l, timestamp: ts });
      } else if (l.type === 'basal') {
        basalLogs.push({ ...l, timestamp: ts });
      }
    }

    gLogs.sort((a, b) => a.timestamp - b.timestamp);
    bLogs.sort((a, b) => a.timestamp - b.timestamp);
    mLogs.sort((a, b) => a.timestamp - b.timestamp);
    siteLogs.sort((a, b) => a.timestamp - b.timestamp);
    sensorLogs.sort((a, b) => a.timestamp - b.timestamp);
    basalLogs.sort((a, b) => a.timestamp - b.timestamp);

    return { gLogs, bLogs, mLogs, siteLogs, sensorLogs, basalLogs };
  }, [logs]);

  // Compute insulin stacking events ONCE when boluses change, NOT during pan
  const stackingEvents = useMemo(() => {
    const diaHours = settings?.dia || 4;
    const { bLogs } = partitionedLogs;
    const events = new Set<number>();
    const diaMs = diaHours * 60 * 60 * 1000;

    for (let i = 1; i < bLogs.length; i++) {
      const current = bLogs[i];
      let startIdx = i - 1;
      while (startIdx >= 0 && current.timestamp - bLogs[startIdx].timestamp < diaMs) {
        startIdx--;
      }
      const previousBoluses = bLogs.slice(startIdx + 1, i);
      if (previousBoluses.length > 0) {
        const activeInsulinBefore = calculateIOBAt(current.timestamp - 1000, previousBoluses, diaHours);
        if (activeInsulinBefore > 0.5) {
          events.add(current.timestamp);
        }
      }
    }
    return events;
  }, [partitionedLogs, settings?.dia]);

  const handleWheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaY) > 0) {
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      setZoomLevel(prev => {
        const next = prev * factor;
        return Math.max(0.1, Math.min(30, next));
      });
    }
  };

 const { chartData, chartMinY, chartMaxY, now, lastMlTimestamp, xAxisTicks, start, end, hasData } = useMemo(() => {
  // Stabilizacja 'now' do najbliższej minuty, by uniknąć ciągłego jittera milisekund
  let now = Math.floor(Date.now() / 60000) * 60000;
  const { gLogs, bLogs, mLogs, siteLogs, sensorLogs } = partitionedLogs;
  
  // Logic for 'now' focus
  if (gLogs.length > 0) {
  const latestLogTime = gLogs[gLogs.length - 1].timestamp;
  if (Date.now() - latestLogTime > 2 * 60 * 60 * 1000) {
  now = latestLogTime + 30 * 60 * 1000;
  }
  }

 const predictionTime = 2 * 60 * 60 * 1000;
 const baseRangeMs = hours * 60 * 60 * 1000;
 const rangeMs = baseRangeMs / zoomLevel;
 
 const totalMs = (showMLPrediction || showLoopSimulation) ? rangeMs + predictionTime : rangeMs;
 const start = now - rangeMs + panOffsetMs;
 const end = start + totalMs;

 const dataG = gLogs.filter(l => l.timestamp >= start - rangeMs && l.timestamp <= end + rangeMs);
 const dataB = bLogs.filter(l => l.timestamp >= start - rangeMs && l.timestamp <= end + rangeMs);
 const dataM = mLogs.filter(l => l.timestamp >= start - rangeMs && l.timestamp <= end + rangeMs);
 const dataSite = siteLogs.filter(l => l.timestamp >= start - rangeMs && l.timestamp <= end + rangeMs);
 const dataSensor = sensorLogs.filter(l => l.timestamp >= start - rangeMs && l.timestamp <= end + rangeMs);

 const diaHours = settings?.dia || 4;
 const diaMs = diaHours * 60 * 60 * 1000;

  let loopPredictions: { timestamp: number, value: number, actionType?: 'bolus' | 'suspend', actionAmount?: number }[] = [];
  let mlPredictionData: { timestamp: number, value: number, confidenceMin?: number, confidenceMax?: number }[] = [];
  
  if (dataG.length > 0 && mlPredictionDataState.length > 0) {
    const lastG = dataG[dataG.length - 1];
    const latestPredictedTime = mlPredictionDataState[mlPredictionDataState.length - 1].timestamp;

    // Upewnij się, że krzywa przewidywania wybiega w przyszłość względem ostatniego odczytu cukru
    if (latestPredictedTime > lastG.timestamp) {
      const futurePreds = mlPredictionDataState.filter(p => p.timestamp > lastG.timestamp);
      
      if (futurePreds.length > 0) {
        // Oblicz przesunięcie (offset), aby linia startowała DOKŁADNIE z aktualnego punktu cukru bez skoku pionowego
        const anchorPred = mlPredictionDataState.find(p => Math.abs(p.timestamp - lastG.timestamp) <= 300000) || mlPredictionDataState[0];
        const offset = anchorPred ? (lastG.value - anchorPred.value) : 0;

        mlPredictionData = [
          {
            timestamp: lastG.timestamp,
            value: lastG.value,
            confidenceMin: lastG.value,
            confidenceMax: lastG.value
          },
          ...futurePreds.map(p => ({
            timestamp: p.timestamp,
            value: Math.max(30, Math.min(450, Math.round(p.value + offset))),
            confidenceMin: p.confidenceMin !== undefined ? Math.max(30, Math.min(450, Math.round(p.confidenceMin + offset))) : undefined,
            confidenceMax: p.confidenceMax !== undefined ? Math.max(30, Math.min(450, Math.round(p.confidenceMax + offset))) : undefined,
          }))
        ];
      }
    }
  }
 
 if ((showLoopSimulation || showMLPrediction) && dataG.length >= 2) {
 const last = dataG[dataG.length - 1];
 let prev = dataG[dataG.length - 2];
 
 for (let i = dataG.length - 2; i >= 0; i--) {
 if (last.timestamp - dataG[i].timestamp >= 20 * 60000) {
 prev = dataG[i];
 break;
 }
 }
 
 let velocity = 0;
 const timeDiffMin = (last.timestamp - prev.timestamp) / 60000;
 if (timeDiffMin > 0) {
 velocity = (last.value - prev.value) / timeDiffMin;
 }
 
 const diaMs = (settings?.dia || 4) * 60 * 60 * 1000;
 const nowMs = last.timestamp; 
 
 const iob = logs
 .filter(l => (l.type === 'bolus' || (l.type as any) === 'insulin') && nowMs - l.timestamp < diaMs && nowMs - l.timestamp >= 0)
 .reduce((sum, b) => {
 const timeSince = nowMs - b.timestamp;
 const x = timeSince / diaMs;
 const decay = Math.max(0, 1 - (3 * Math.pow(x, 2) - 2 * Math.pow(x, 3)));
 return sum + (b.value * decay);
 }, 0);
 
 const digestionMs = 2.5 * 60 * 60 * 1000;
 const cob = logs
 .filter(l => (l.type === 'meal' || ((l.type === 'bolus' || (l.type as any) === 'insulin') && l.linkedMeal?.carbs)) && nowMs - l.timestamp < digestionMs && nowMs - l.timestamp >= 0)
 .reduce((sum, m) => {
 const timeSince = nowMs - m.timestamp;
 const decay = Math.max(0, 1 - (timeSince / digestionMs));
 return sum + ((m.type === 'meal' ? (m.value || 0) : (m.linkedMeal?.carbs || 0)) * decay);
 }, 0);

 const isf = settings?.isf || 50; 
 const cr = settings?.wwRatio || 15;
 
 const expectedBgRise = (cob / cr) * isf;
 
 const steps = 12; 
 let loopVal = last.value;
 let simulatedIob = iob;
 
 for (let i = 1; i <= steps; i++) {
 const pTime = last.timestamp + i * 10 * 60000;
 
 const dampening = Math.max(0, 1 - (i / (steps * 0.6)));
 const trendImpact = velocity * 10 * dampening;
 
 if (showLoopSimulation) {
 const targetMiddle = (targetMin + targetMax) / 2;
 let loopAdjustment = 0;
 let actionType: 'bolus' | 'suspend' | undefined;
 let actionAmount: number | undefined;
 
 if (loopVal > targetMax) {
 if (simulatedIob < 2) {
 const neededDrop = loopVal - targetMiddle;
 const insulinNeeded = neededDrop / isf;
 const appliedInsulin = Math.min(insulinNeeded * 0.2, 0.5); 
 if (appliedInsulin > 0.05) {
 simulatedIob += appliedInsulin;
 actionType = 'bolus';
 actionAmount = appliedInsulin;
 }
 }
 } else if (loopVal < targetMin + 10) {
 const preventedDrop = (0.2 / 6) * isf;
 loopAdjustment = preventedDrop; 
 simulatedIob = Math.max(0, simulatedIob - 0.05);
 actionType = 'suspend';
 actionAmount = 0.2;
 }
 
 const loopNetExpectedChange = expectedBgRise - (simulatedIob * isf);
 const loopTheoreticalImpact = (loopNetExpectedChange / steps) * (1 - dampening * 0.3);
 
 loopVal += trendImpact + loopTheoreticalImpact + loopAdjustment;
 
 // Smoother regression to mean, only if far out
 const meanPull = (targetMiddle - loopVal) * 0.02;
 loopVal += meanPull;

 if (loopVal < 40) loopVal = 40;
 if (loopVal > 400) loopVal = 400;
 
 loopPredictions.push({ timestamp: pTime, value: loopVal, actionType, actionAmount });
 }
 }
 }

 const allVals = [
 ...dataG.map(l => l.value), 
 ...loopPredictions.map(p => p.value),
 ...mlPredictionData.map(p => p.value)
 ].filter(v => typeof v === 'number' && !isNaN(v));

 let chartMinY = 0;
 let chartMaxY = Math.max(200, (targetMax || 180) + 20);

 if (allVals.length > 0) {
 const minData = Math.min(...allVals);
 const maxData = Math.max(...allVals);
 const dynamicMin = Math.max(0, minData - 20);
 const dynamicMax = maxData + 20;

 chartMinY = Math.min(dynamicMin, (targetMin || 70) - 10);
 if (chartMinY < 0) chartMinY = 0;
 
 chartMaxY = Math.max(dynamicMax, (targetMax || 180) + 10);
 }

 let timeMap = new Map<number, any>();
 const addPoint = (time: number, key: string, value: any, extra?: any) => {
 const roundedTime = Math.round(time / 60000) * 60000;
 if (!timeMap.has(roundedTime)) timeMap.set(roundedTime, { timestamp: roundedTime });
 const p = timeMap.get(roundedTime);
 p[key] = value;
 if (extra) Object.assign(p, extra);
 };

 const absoluteLatest = gLogs.length > 0 ? gLogs[gLogs.length - 1].timestamp : 0;
 
 let globalVelocity = 0;
 if (gLogs.length >= 2) {
 const last = gLogs[gLogs.length - 1];
 let prev = gLogs[gLogs.length - 2];
 for (let i = gLogs.length - 2; i >= 0; i--) {
 if (last.timestamp - gLogs[i].timestamp >= 20 * 60000) {
 prev = gLogs[i];
 break;
 }
 }
 const timeDiffMin = (last.timestamp - prev.timestamp) / 60000;
 if (timeDiffMin > 0) {
 globalVelocity = (last.value - prev.value) / timeDiffMin;
 }
 }

 const startRoundedMap = Math.round(start / 60000) * 60000;
 
 dataG.forEach(d => addPoint(d.timestamp, 'glucose', d.value, { 
 originalG: d, 
 isLatest: d.timestamp === absoluteLatest,
 velocity: d.timestamp === absoluteLatest ? globalVelocity : undefined
 }));
 dataB.forEach(d => {
 addPoint(d.timestamp, 'bolusVal', true, { 
 originalB: d, 
 bolusY: chartMinY,
 stackingWarning: stackingEvents.has(d.timestamp)
 });
   const carbsVal = d.linkedMeal?.carbs || (d as any).carbs;
   if (carbsVal > 0) {
   addPoint(d.timestamp, 'mealVal', true, { 
   originalM: { ...d, type: 'meal', value: carbsVal }, 
   mealY: chartMinY 
   });
   }
 });

 // Add points for the IOB curve every 5 minutes on clean 5-minute ticks to ensure perfect alignment
 const roundedStart = Math.floor(start / 300000) * 300000;
 const roundedEnd = Math.ceil(end / 300000) * 300000;
 for (let t = roundedStart; t <= roundedEnd; t += 5 * 60000) {
 if (!timeMap.has(t)) timeMap.set(t, { timestamp: t });
 }

 // Now calculate IOB and Activity for EVERY point in the map to prevent gaps
 const relevantBoluses = bLogs.filter(l => l.timestamp >= start - diaMs && l.timestamp <= end);
 timeMap.forEach((point, t) => {
 point.iob = calculateIOBAt(t, relevantBoluses, diaHours);
 point.activity = calculateActivityAt(t, relevantBoluses, diaHours);
 });

 dataM.forEach(d => addPoint(d.timestamp, 'mealVal', true, { originalM: d, mealY: chartMinY }));
 dataSite.forEach(d => addPoint(d.timestamp, 'siteVal', true, { originalSite: d, yVal: chartMaxY }));
 dataSensor.forEach(d => addPoint(d.timestamp, 'sensorVal', true, { originalSensor: d, yVal: chartMaxY }));

 loopPredictions.forEach(p => addPoint(p.timestamp, 'loopPrediction', p.value, { loopAction: p.actionType }));
 mlPredictionData.forEach(p => addPoint(p.timestamp, 'mlPrediction', p.value, { mlConfMin: p.confidenceMin, mlConfMax: p.confidenceMax }));

 // Stitch predictions to the last actual glucose point to ensure lines are connected
 if (dataG.length > 0) {
 const lastG = dataG[dataG.length - 1];
 const lastGTimeRounded = Math.round(lastG.timestamp / 60000) * 60000;
 const lastPoint = timeMap.get(lastGTimeRounded);
 const lastVal = lastG.value;
 if (lastPoint) {
 if (showLoopSimulation && loopPredictions.length > 0) {
 lastPoint.loopPrediction = lastVal;
 }
 if (showMLPrediction && mlPredictionData.length > 0) {
 lastPoint.mlPrediction = lastVal;
 }
 }
 }

 const startRounded = Math.round(start / 60000) * 60000;
 const endRounded = Math.round(end / 60000) * 60000;
 if (!timeMap.has(startRounded)) timeMap.set(startRounded, { timestamp: startRounded });
 if (!timeMap.has(endRounded)) timeMap.set(endRounded, { timestamp: endRounded });

 const sortedData = Array.from(timeMap.values()).sort((a, b) => a.timestamp - b.timestamp);
 const lastMlTimestamp = mlPredictionData.length > 0 ? mlPredictionData[mlPredictionData.length - 1].timestamp : 0;
 
 // Check if we actually have any data to show
 const hasData = logs.length > 0 || loopPredictions.length > 0 || mlPredictionData.length > 0;

 // Generate helpful ticks: Every hour or 2, Now
 const xAxisTicks: number[] = [];
 const interval = hours > 12 ? 4 * 60 * 60000 : (hours > 6 ? 2 * 60 * 60000 : 60 * 60000);
 
 let currentTick = Math.ceil(start / interval) * interval;
 while (currentTick < end) {
 if (Math.abs(currentTick - now) > Math.max(40 * 60000, rangeMs * 0.12)) { 
 xAxisTicks.push(currentTick);
 }
 currentTick += interval;
 }
 xAxisTicks.push(now);
 
 // Ensure we have space for prediction labeling if enabled
 if (showMLPrediction || showLoopSimulation) {
 const predLabel = end - (10 * 60000);
 if (Math.abs(predLabel - now) > 30 * 60000) {
 xAxisTicks.push(end);
 }
 }

 xAxisTicks.sort((a, b) => a - b);

 return { chartData: sortedData, chartMinY, chartMaxY, now, lastMlTimestamp, xAxisTicks, start, end, hasData };
 }, [logs, hours, targetMin, targetMax, settings?.dia, settings?.isf, settings?.wwRatio, settings?.ecoMode, showLoopSimulation, showMLPrediction, mlPredictionDataState, zoomLevel, panOffsetMs]);

  // Oblicz schodkowy profil dawkowania bazy dla aktualnie widocznego zakresu czasowego [start, end]
  const basalSegments = useMemo(() => {
    if (!showBasal) return [];
    const stepMs = 15 * 60 * 1000;
    const segs: { start: number; end: number; rate: number; isTemp: boolean }[] = [];
    let t = start;
    let prevRate: number | null = null;
    let prevTemp: boolean = false;
    let segStart = t;

    while (t <= end) {
      const { rate, isTemp } = getBasalRateAtTime(t, settings, pumpStatus, partitionedLogs.basalLogs);
      if (prevRate === null) {
        prevRate = rate;
        prevTemp = isTemp;
        segStart = t;
      } else if (Math.abs(rate - prevRate) > 0.001 || isTemp !== prevTemp) {
        segs.push({ start: segStart, end: t, rate: prevRate, isTemp: prevTemp });
        prevRate = rate;
        prevTemp = isTemp;
        segStart = t;
      }
      t += stepMs;
    }
    if (prevRate !== null) {
      segs.push({ start: segStart, end, rate: prevRate, isTemp: prevTemp });
    }
    return segs;
  }, [showBasal, start, end, settings, pumpStatus, partitionedLogs.basalLogs]);

  const isDark = theme === 'dark' || (theme === 'system' && typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isEco = settings?.ecoMode || false;
    const animDuration = 420; // 420ms ultra-smooth progressive trace

    // Animuj tylko przy pierwszym wejściu lub po zmianie zakresu godzin (o ile nie jest to tryb eco lub przeciąganie)
    if (!hasAnimatedRef.current && animStartTimeRef.current === null && !isEco && !isDragging) {
      animStartTimeRef.current = performance.now();
    }

    let frameId: number;

    const draw = (nowTime?: number) => {
      const currentTime = typeof nowTime === 'number' ? nowTime : performance.now();

      let progress = 1;
      if (!isEco && !isDragging && !hasAnimatedRef.current && animStartTimeRef.current !== null) {
        const elapsed = currentTime - animStartTimeRef.current;
        if (elapsed >= animDuration) {
          hasAnimatedRef.current = true;
          animStartTimeRef.current = null;
          progress = 1;
        } else {
          const rawProgress = Math.min(1, elapsed / animDuration);
          progress = 1 - Math.pow(1 - rawProgress, 3);
        }
      } else {
        progress = 1;
      }

      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        // Kontener może nie być jeszcze zwymiarowany podczas montowania tabu
        frameId = requestAnimationFrame(draw);
        return;
      }

      // Ograniczamy DPR do 2.0 (Retina) na telefonach z ekranami 3.0x/3.5x, co zmniejsza obciążenie GPU o ponad 60%
      // przy zachowaniu idealnej, żyletkowej ostrości wykresu
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const w = rect.width;
      const h = rect.height;

      ctx.clearRect(0, 0, w, h);
 
 const pL = 20, pR = 10, pT = 10, pB = 20;
 const cw = w - pL - pR;
 const ch = h - pT - pB;
 
 const getX = (t) => pL + ((t - start) / (end - start)) * cw;
 const getY = (v) => pT + ch - ((v - chartMinY) / (chartMaxY - chartMinY)) * ch;
  // 5. Glass Target Band (Szklista Strefa Docelowa 70-140 mg/dL)
  const yMin = getY(targetMin || 70);
  const yMax = getY(targetMax || 180);
  const tHeight = Math.max(0, yMin - yMax);

  const targetGrad = ctx.createLinearGradient(0, yMax, 0, yMin);
  targetGrad.addColorStop(0, isDark ? 'rgba(110, 231, 183, 0.09)' : 'rgba(52, 211, 153, 0.08)');
  targetGrad.addColorStop(0.5, isDark ? 'rgba(110, 231, 183, 0.03)' : 'rgba(52, 211, 153, 0.02)');
  targetGrad.addColorStop(1, isDark ? 'rgba(110, 231, 183, 0.09)' : 'rgba(52, 211, 153, 0.08)');
  ctx.fillStyle = targetGrad;
  ctx.fillRect(pL, Math.max(0, yMax), cw, tHeight);

  ctx.strokeStyle = isDark ? 'rgba(110, 231, 183, 0.32)' : 'rgba(52, 211, 153, 0.35)';
  ctx.lineWidth = 1;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(pL, yMin);
  ctx.lineTo(pL + cw, yMin);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(pL, yMax);
  ctx.lineTo(pL + cw, yMax);
  ctx.stroke();
  ctx.setLineDash([]);
 
 // X axis ticks
 ctx.font = 'bold 9px sans-serif';
 ctx.textAlign = 'center';
 ctx.textBaseline = 'top';
 ctx.fillStyle = isDark ? '#64748b' : '#94a3b8';
 ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
 ctx.lineWidth = 1;
 
 let shownFuture2h = false;
 for (const t of xAxisTicks) {
 const x = getX(t);
 const diff = Math.abs(t - now);
 let text = '';
 if (diff < 30000) text = 'TERAZ';
 else if (t > now + 30000) {
   if (t - now >= 110 * 60 * 1000 && !shownFuture2h) {
     text = '+2H';
     shownFuture2h = true;
   }
 }
 else text = new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
 
 if (text) ctx.fillText(text, x, h - pB + 5);
 }
 
 // Y axis labels (priorytet dla granic zakresu docelowego, bez nakładania i kolizji z dolną linią bazy)
 ctx.textAlign = 'right';
 ctx.textBaseline = 'middle';
 const yTargetMinPos = targetMin ? getY(targetMin) : null;
 const yTargetMaxPos = targetMax ? getY(targetMax) : null;
 const minLabelGapPx = 14;
 const yFloorClamp = h - pB - 6;
 const yCeilClamp = pT + 5;

 const yLabels: Array<{ value: number; y: number }> = [];
 if (targetMax) {
   yLabels.push({ value: targetMax, y: Math.max(yCeilClamp, Math.min(yFloorClamp, getY(targetMax))) });
 }
 if (targetMin && targetMin !== targetMax) {
   yLabels.push({ value: targetMin, y: Math.max(yCeilClamp, Math.min(yFloorClamp, getY(targetMin))) });
 }
 if (chartMaxY && (!yTargetMaxPos || Math.abs(getY(chartMaxY) - yTargetMaxPos) >= minLabelGapPx)) {
   yLabels.push({ value: chartMaxY, y: Math.max(yCeilClamp, getY(chartMaxY)) });
 }
 if (chartMinY && (!yTargetMinPos || Math.abs(getY(chartMinY) - yTargetMinPos) >= minLabelGapPx)) {
   yLabels.push({ value: chartMinY, y: Math.min(yFloorClamp, getY(chartMinY)) });
 }
 yLabels.forEach(({ value, y }) => {
   ctx.fillText(Math.round(value).toString(), pL - 2, y);
 });
 
 // Now Line
 const xNow = getX(now);
 ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
 ctx.setLineDash([3, 3]);
 ctx.beginPath();
 ctx.moveTo(xNow, pT);
 ctx.lineTo(xNow, h - pB);
 ctx.stroke();
 ctx.setLineDash([]);

  // ----------------------------------------------------
  // Dyskretny schodkowy pas dawkowania bazy (Basal Rate Stepped Band) przy dolnej krawędzi
  // ----------------------------------------------------
  if (showBasal && basalSegments.length > 0) {
    const basalBandHeight = 22;
    const basalBandBottom = h - pB;
    const basalBandTop = basalBandBottom - basalBandHeight;
    const maxBasalInView = Math.max(0.4, ...basalSegments.map(s => s.rate));

    ctx.save();

    // 1. Tło i schodkowe wypełnienie (miękki ambient gradient ku dołowi)
    const basalGrad = ctx.createLinearGradient(0, basalBandTop, 0, basalBandBottom);
    basalGrad.addColorStop(0, isDark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(2, 132, 199, 0.22)');
    basalGrad.addColorStop(0.5, isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.10)');
    basalGrad.addColorStop(1, isDark ? 'rgba(56, 189, 248, 0.03)' : 'rgba(2, 132, 199, 0.02)');
    ctx.fillStyle = basalGrad;

    ctx.beginPath();
    const firstX = Math.max(pL, getX(basalSegments[0].start));
    ctx.moveTo(firstX, basalBandBottom);

    for (let i = 0; i < basalSegments.length; i++) {
      const seg = basalSegments[i];
      const x1 = Math.max(pL, Math.min(pL + cw, getX(seg.start)));
      const x2 = Math.max(pL, Math.min(pL + cw, getX(seg.end)));
      if (x2 <= x1) continue;
      const stepH = seg.rate > 0 ? Math.max(2, (seg.rate / maxBasalInView) * (basalBandHeight - 3)) : 0;
      const stepY = basalBandBottom - stepH;

      ctx.lineTo(x1, stepY);
      ctx.lineTo(x2, stepY);
    }
    const lastX = Math.min(pL + cw, getX(basalSegments[basalSegments.length - 1].end));
    ctx.lineTo(lastX, basalBandBottom);
    ctx.closePath();
    ctx.fill();

    // 2. Schodkowa linia profilu
    for (let i = 0; i < basalSegments.length; i++) {
      const seg = basalSegments[i];
      const x1 = Math.max(pL, Math.min(pL + cw, getX(seg.start)));
      const x2 = Math.max(pL, Math.min(pL + cw, getX(seg.end)));
      if (x2 <= x1) continue;
      const stepH = seg.rate > 0 ? Math.max(2, (seg.rate / maxBasalInView) * (basalBandHeight - 3)) : 0;
      const stepY = basalBandBottom - stepH;

      ctx.beginPath();
      ctx.strokeStyle = seg.isTemp 
        ? (isDark ? '#38bdf8' : '#0284c7') 
        : (isDark ? 'rgba(56, 189, 248, 0.75)' : 'rgba(2, 132, 199, 0.75)');
      ctx.lineWidth = seg.isTemp ? 1.8 : 1.2;
      if (seg.isTemp) {
        ctx.setLineDash([4, 2]);
      } else {
        ctx.setLineDash([]);
      }
      ctx.moveTo(x1, stepY);
      ctx.lineTo(x2, stepY);
      ctx.stroke();

      // Połączenie pionowe z kolejnym segmentem
      if (i < basalSegments.length - 1) {
        const nextSeg = basalSegments[i + 1];
        const nextH = nextSeg.rate > 0 ? Math.max(2, (nextSeg.rate / maxBasalInView) * (basalBandHeight - 3)) : 0;
        const nextY = basalBandBottom - nextH;
        ctx.beginPath();
        ctx.setLineDash([]);
        ctx.moveTo(x2, stepY);
        ctx.lineTo(x2, nextY);
        ctx.stroke();
      }
    }

    // 3. Subtelna linia podłogi pasma
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
    ctx.lineWidth = 1;
    ctx.moveTo(pL, basalBandBottom);
    ctx.lineTo(pL + cw, basalBandBottom);
    ctx.stroke();

    // 4. Etykieta BAZA na lewej krawędzi pasma
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = isDark ? 'rgba(56, 189, 248, 0.65)' : 'rgba(2, 132, 199, 0.75)';
    ctx.fillText('BAZA', pL + 4, basalBandTop + 3);

    ctx.restore();
  }
 
 // Activity
  // Dynamiczny Cień Aktywnej Insuliny (IOB / Insulin Activity Shadow)
  ctx.beginPath();
  let firstA = true;
  const actPts: { x: number; y: number }[] = [];
  for (const d of chartData) {
    if (d.activity !== undefined && !isNaN(d.activity)) {
      const x = getX(d.timestamp);
      const y = pT + ch - Math.min(1, Math.max(0, d.activity / 5)) * ch;
      actPts.push({ x, y });
      if (firstA) { ctx.moveTo(x, pT + ch); ctx.lineTo(x, y); firstA = false; }
      else ctx.lineTo(x, y);
    }
  }
  if (!firstA && chartData.length > 0) {
    const lastX = getX(chartData[chartData.length - 1].timestamp);
    ctx.lineTo(lastX, pT + ch);
    ctx.closePath();

    // 1. Wyraźny gradient wypełnienia cienia insuliny
    const grad = ctx.createLinearGradient(0, pT, 0, pT + ch);
    grad.addColorStop(0, isDark ? 'rgba(244, 114, 182, 0.55)' : 'rgba(219, 39, 119, 0.45)');
    grad.addColorStop(0.5, isDark ? 'rgba(236, 72, 153, 0.25)' : 'rgba(236, 72, 153, 0.20)');
    grad.addColorStop(1, 'rgba(236, 72, 153, 0.02)');
    ctx.fillStyle = grad;
    ctx.fill();

    // 2. Wyraźna linia obrysu aktywnej insuliny
    if (actPts.length > 0) {
      ctx.beginPath();
      ctx.moveTo(actPts[0].x, actPts[0].y);
      for (let i = 1; i < actPts.length - 1; i++) {
        const xc = (actPts[i].x + actPts[i + 1].x) / 2;
        const yc = (actPts[i].y + actPts[i + 1].y) / 2;
        ctx.quadraticCurveTo(actPts[i].x, actPts[i].y, xc, yc);
      }
      if (actPts.length > 1) ctx.lineTo(actPts[actPts.length - 1].x, actPts[actPts.length - 1].y);
      ctx.strokeStyle = isDark ? 'rgba(244, 114, 182, 0.9)' : 'rgba(219, 39, 119, 0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
 }
 
 // ML Prediction - Ślad historycznych prognoz (Co przewidywał model vs rzeczywisty odczyt)
 if (showMLPrediction) {
 const rawPastPreds = PredictionAccuracyTracker.getHistory()
 .filter((r) => r.targetTime >= start && r.targetTime <= now && r.predictedBg > 0)
 .sort((a, b) => a.targetTime - b.targetTime);
 const pastPreds: typeof rawPastPreds = [];
 for (const rec of rawPastPreds) {
 const prev = pastPreds[pastPreds.length - 1];
 if (!prev || rec.targetTime - prev.targetTime >= 20 * 60000) {
 pastPreds.push(rec);
 } else if ((prev.actualBg === undefined || prev.actualBg <= 0) && rec.actualBg && rec.actualBg > 0) {
 pastPreds[pastPreds.length - 1] = rec;
 }
 }

 if (pastPreds.length > 0) {
 ctx.save();
 if (pastPreds.length > 1) {
 ctx.beginPath();
 ctx.moveTo(getX(pastPreds[0].targetTime), getY(pastPreds[0].predictedBg));
 for (let i = 1; i < pastPreds.length; i++) {
 ctx.lineTo(getX(pastPreds[i].targetTime), getY(pastPreds[i].predictedBg));
 }
 ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(217, 119, 6, 0.35)';
 ctx.lineWidth = 1.5;
 ctx.setLineDash([3, 3]);
 ctx.stroke();
 ctx.setLineDash([]);
 }

 for (const rec of pastPreds) {
 const px = getX(rec.targetTime);
 const py = getY(rec.predictedBg);
 if (rec.actualBg && rec.actualBg > 0) {
 const ay = getY(rec.actualBg);
 ctx.beginPath();
 ctx.moveTo(px, py);
 ctx.lineTo(px, ay);
 ctx.strokeStyle = rec.isHit
 ? (isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(16, 185, 129, 0.35)')
 : (isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(217, 119, 6, 0.35)');
 ctx.lineWidth = 1;
 ctx.setLineDash([2, 2]);
 ctx.stroke();
 ctx.setLineDash([]);
 }
 ctx.beginPath();
 ctx.moveTo(px, py - 4);
 ctx.lineTo(px + 4, py);
 ctx.lineTo(px, py + 4);
 ctx.lineTo(px - 4, py);
 ctx.closePath();
 const isEvaluated = rec.actualBg !== undefined && rec.actualBg > 0;
 ctx.fillStyle = isEvaluated ? (rec.isHit ? '#10b981' : '#fbbf24') : '#94a3b8';
 ctx.fill();
 ctx.lineWidth = 1.25;
 ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
 ctx.stroke();
 }
 ctx.restore();
 }
 }

 // ML Prediction - Confidence Cloud (Chmura Pewności)
 if (showMLPrediction) {
 const cPts = chartData.filter(d => d.mlPrediction !== undefined && d.mlConfMin !== undefined && d.mlConfMax !== undefined);
 if (cPts.length > 1) {
 ctx.beginPath();
 ctx.moveTo(getX(cPts[0].timestamp), getY(cPts[0].mlConfMax));
 for (let i = 1; i < cPts.length; i++) {
 ctx.lineTo(getX(cPts[i].timestamp), getY(cPts[i].mlConfMax));
 }
 for (let i = cPts.length - 1; i >= 0; i--) {
 ctx.lineTo(getX(cPts[i].timestamp), getY(cPts[i].mlConfMin));
 }
 ctx.closePath();
 ctx.fillStyle = isDark ? 'rgba(251, 191, 36, 0.15)' : 'rgba(251, 191, 36, 0.20)';
 ctx.fill();
 }

 ctx.beginPath();
 const mPts = chartData.filter(d => d.mlPrediction !== undefined).map(d => ({ x: getX(d.timestamp), y: getY(d.mlPrediction) }));
 if (mPts.length > 0) {
 ctx.moveTo(mPts[0].x, mPts[0].y);
 for (let i = 1; i < mPts.length - 1; i++) {
 const xc = (mPts[i].x + mPts[i + 1].x) / 2;
 const yc = (mPts[i].y + mPts[i + 1].y) / 2;
 ctx.quadraticCurveTo(mPts[i].x, mPts[i].y, xc, yc);
 }
 if (mPts.length > 1) ctx.lineTo(mPts[mPts.length - 1].x, mPts[mPts.length - 1].y);
 }
 ctx.strokeStyle = '#fbbf24';
 ctx.lineWidth = 3;
 ctx.setLineDash([6,4]);
 ctx.stroke();
 ctx.setLineDash([]);
 
 const lastMl = chartData.find(d => d.timestamp === lastMlTimestamp);
 if (lastMl && lastMl.mlPrediction !== undefined) {
 const x = getX(lastMl.timestamp);
 const y = getY(lastMl.mlPrediction);
 
 ctx.beginPath();
 ctx.arc(x, y, 4, 0, 2*Math.PI);
 ctx.fillStyle = '#fbbf24';
 ctx.fill();
 ctx.lineWidth = 2;
 ctx.strokeStyle = '#ffffff';
 ctx.stroke();
 }
 }
 
 // Loop
 if (showLoopSimulation) {
 ctx.beginPath();
 const lPts = chartData.filter(d => d.loopPrediction !== undefined).map(d => ({ x: getX(d.timestamp), y: getY(d.loopPrediction) }));
 if (lPts.length > 0) {
 ctx.moveTo(lPts[0].x, lPts[0].y);
 for (let i = 1; i < lPts.length - 1; i++) {
 const xc = (lPts[i].x + lPts[i + 1].x) / 2;
 const yc = (lPts[i].y + lPts[i + 1].y) / 2;
 ctx.quadraticCurveTo(lPts[i].x, lPts[i].y, xc, yc);
 }
 if (lPts.length > 1) ctx.lineTo(lPts[lPts.length - 1].x, lPts[lPts.length - 1].y);
 }
 ctx.strokeStyle = '#10b981';
 ctx.lineWidth = 2.5;
 ctx.setLineDash([4,4]);
 ctx.stroke();
 ctx.setLineDash([]);
 
 ctx.font = '12px serif';
 ctx.textBaseline = 'middle';
 ctx.textAlign = 'center';
 for (const d of chartData) {
 if (d.loopPrediction !== undefined && d.loopAction) {
 const x = getX(d.timestamp);
 const y = getY(d.loopPrediction);
 if (d.loopAction === 'bolus') ctx.fillText('💉', x, y - 8);
 if (d.loopAction === 'suspend') {
 ctx.fillStyle = '#ef4444';
 ctx.fillRect(x - 4, y + 4, 8, 8);
 }
 }
 }
 }
 
 // Glucose Line Gradient
 const lineGrad = ctx.createLinearGradient(0, pT, 0, pT + ch);
 const clamp = (val: number) => Math.max(0, Math.min(1, val));
 const p230 = clamp((getY(230) - pT) / ch);
 const pMax = clamp((getY(targetMax || 180) - pT) / ch);
 const pMin = clamp((getY(targetMin || 70) - pT) / ch);

 const colorHighV = isDark ? '#fdba74' : '#fb923c'; // pastel peach
 const colorHigh = isDark ? '#fde047' : '#facc15'; // pastel amber
 const colorNormal = isDark ? '#6ee7b7' : '#34d399'; // pastel mint green in target range
 const colorLow = isDark ? '#fda4af' : '#fb7185'; // pastel coral rose

 try {
 lineGrad.addColorStop(0, colorHighV);
 lineGrad.addColorStop(p230, colorHighV);
 lineGrad.addColorStop(p230 + 0.001, colorHigh); // +0.001 to avoid overlap issues in some browsers
 lineGrad.addColorStop(pMax, colorHigh);
 lineGrad.addColorStop(pMax + 0.001, colorNormal);
 lineGrad.addColorStop(pMin, colorNormal);
 lineGrad.addColorStop(pMin + 0.001, colorLow);
 lineGrad.addColorStop(1, colorLow);
 } catch (e) {
 // fallback
 }

  // Progressive Path Trace Animation - Ograniczenie rysowania do postępu animacji
  ctx.save();
  ctx.beginPath();
  ctx.rect(pL, 0, Math.max(0, cw * progress), h);
  ctx.clip();

  ctx.beginPath();
  const gPts = chartData.filter(d => d.glucose !== undefined && !isNaN(d.glucose)).map(d => ({ x: getX(d.timestamp), y: getY(d.glucose) }));
  if (gPts.length > 0) {
    // 1. Ambient Glow Fill (Wypełnienie łuną świetlną pod linią wykresu)
    if (gPts.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(gPts[0].x, gPts[0].y);
      for (let i = 1; i < gPts.length - 1; i++) {
        const xc = (gPts[i].x + gPts[i + 1].x) / 2;
        const yc = (gPts[i].y + gPts[i + 1].y) / 2;
        ctx.quadraticCurveTo(gPts[i].x, gPts[i].y, xc, yc);
      }
      ctx.lineTo(gPts[gPts.length - 1].x, gPts[gPts.length - 1].y);
      ctx.lineTo(gPts[gPts.length - 1].x, pT + ch);
      ctx.lineTo(gPts[0].x, pT + ch);
      ctx.closePath();

      const ambientGrad = ctx.createLinearGradient(0, pT, 0, pT + ch);
      ambientGrad.addColorStop(0, isDark ? 'rgba(110, 231, 183, 0.16)' : 'rgba(52, 211, 153, 0.12)');
      ambientGrad.addColorStop(pMax, isDark ? 'rgba(110, 231, 183, 0.09)' : 'rgba(52, 211, 153, 0.06)');
      ambientGrad.addColorStop(pMin, isDark ? 'rgba(110, 231, 183, 0.03)' : 'rgba(52, 211, 153, 0.02)');
      ambientGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = ambientGrad;
      ctx.fill();
      ctx.restore();
    }

    // 2. Rysowanie wyrazistej linii glikemii z poświatą neonową
    ctx.beginPath();
    ctx.moveTo(gPts[0].x, gPts[0].y);
    for (let i = 1; i < gPts.length - 1; i++) {
      const xc = (gPts[i].x + gPts[i + 1].x) / 2;
      const yc = (gPts[i].y + gPts[i + 1].y) / 2;
      ctx.quadraticCurveTo(gPts[i].x, gPts[i].y, xc, yc);
    }
    if (gPts.length > 1) {
      ctx.lineTo(gPts[gPts.length - 1].x, gPts[gPts.length - 1].y);
    }
  }
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 3;
  if (isDark) {
    ctx.shadowBlur = 4;
    ctx.shadowColor = 'rgba(110, 231, 183, 0.35)';
  } else {
    ctx.shadowBlur = 2;
    ctx.shadowColor = 'rgba(52, 211, 153, 0.2)';
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
 
 // Glucose dots
 ctx.textBaseline = 'middle';
 ctx.textAlign = 'center';
 for (const d of chartData) {
 if (d.glucose !== undefined && !isNaN(d.glucose)) {
 const x = getX(d.timestamp);
 const y = getY(d.glucose);
 
 let fill = colorNormal;
 if (d.glucose < (targetMin || 70)) {
 fill = colorLow;
 } else if (d.glucose > 230) {
 fill = colorHighV;
 } else if (d.glucose > (targetMax || 180)) {
 fill = colorHigh;
 }
 
 if (d.isLatest) {
 ctx.beginPath();
 ctx.arc(x, y, 5.5, 0, 2*Math.PI);
 ctx.fillStyle = fill;
 ctx.fill();
 ctx.lineWidth = 2;
 ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
 ctx.stroke();
 }
 
 if (d.isLatest && d.velocity !== undefined) {
 let arrow = '→';
 const cgmDir = String(d.originalG?.direction || '').toLowerCase();

 // Przy bardzo gwałtownych zmianach (>= 3 mg/dL/min lub wskaźnik DoubleUp z CGM) pojawiają się dwie wyraźne strzałki
 if (cgmDir.includes('doubleup') || d.velocity >= 3) {
 arrow = '↑↑';
 } else if (cgmDir.includes('singleup') || d.velocity > 1) {
 arrow = '↑';
 } else if (cgmDir.includes('fortyfiveup') || cgmDir.includes('45up') || d.velocity > 0.5) {
 arrow = '↗';
 } else if (cgmDir.includes('doubledown') || d.velocity <= -3) {
 arrow = '↓↓';
 } else if (cgmDir.includes('singledown') || d.velocity < -1) {
 arrow = '↓';
 } else if (cgmDir.includes('fortyfivedown') || cgmDir.includes('45down') || d.velocity < -0.5) {
 arrow = '↘';
 }

 ctx.font = '900 24px sans-serif';
 ctx.fillStyle = fill;
 ctx.shadowColor = 'rgba(0,0,0,0.8)';
 ctx.shadowBlur = 6;
 ctx.fillText(arrow, x + (arrow.length > 1 ? 30 : 24), y);
 ctx.shadowBlur = 0;
 }
 }
 }

  // Automatyczne flagowanie szczytów i dołków (Callouts)
  const windowMs = 35 * 60000; // 35 minutes window (70 mins total)
  const gPtsData = chartData.filter(d => d.glucose !== undefined && !isNaN(d.glucose));
  
  for (let i = 0; i < gPtsData.length; i++) {
    const d = gPtsData[i];
    const val = d.glucose!;
    const isPeak = val >= (targetMax || 180);
    const isValley = val <= (targetMin || 70);
    
    if (isPeak || isValley) {
      let strictlyLocal = true;
      for (let j = 0; j < gPtsData.length; j++) {
        if (i === j) continue;
        const diffMs = Math.abs(gPtsData[j].timestamp - d.timestamp);
        if (diffMs <= windowMs) {
          if (isPeak) {
            if (gPtsData[j].glucose! > val) { strictlyLocal = false; break; }
            if (gPtsData[j].glucose! === val && j < i) { strictlyLocal = false; break; }
          }
          if (isValley) {
            if (gPtsData[j].glucose! < val) { strictlyLocal = false; break; }
            if (gPtsData[j].glucose! === val && j < i) { strictlyLocal = false; break; }
          }
        }
      }
      
      if (strictlyLocal) {
        const x = getX(d.timestamp);
        const y = getY(val);
        const labelY = isPeak ? y - 20 : y + 20;
        
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        const text = Math.round(val).toString();
        const textWidth = ctx.measureText(text).width;
        const padding = 5;
        
        // Cienka linia łącząca kropkę z pigułką
        ctx.beginPath();
        ctx.moveTo(x, y + (isPeak ? -6 : 6));
        ctx.lineTo(x, labelY + (isPeak ? 8 : -8));
        ctx.strokeStyle = isPeak ? 'rgba(239, 68, 68, 0.4)' : 'rgba(59, 130, 246, 0.4)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Tło pigułki
        ctx.beginPath();
        const rw = textWidth + padding * 2;
        const rh = 16;
        const rx = x - rw / 2;
        const ry = labelY - rh / 2;
        if (ctx.roundRect) {
          ctx.roundRect(rx, ry, rw, rh, 4);
        } else {
          ctx.fillRect(rx, ry, rw, rh); // fallback dla bardzo starych przeglądarek
        }
        ctx.fillStyle = isPeak ? 'rgba(239, 68, 68, 0.95)' : 'rgba(59, 130, 246, 0.95)';
        ctx.fill();
        ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        
        // Tekst
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, x, labelY);
      }
    }
  }
  ctx.restore(); // Koniec clip maski linii glikemii

  // Iskra czołowa (laser trace spark) podczas trwania animacji
  if (progress < 1 && !isEco && !isDragging && gPts.length > 0) {
    const leadX = pL + cw * progress;
    const closest = gPts.find(p => p.x >= leadX) || gPts[gPts.length - 1];
    const sparkY = closest ? closest.y : pT + ch / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(leadX, sparkY, 4, 0, 2 * Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = isDark ? '#a5b4fc' : '#6366f1';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.strokeStyle = isDark ? '#818cf8' : '#4f46e5';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
 
 // Bolus, Meal, Site, Sensor
 ctx.font = '14px serif';
 ctx.textAlign = 'center';
 ctx.textBaseline = 'middle';
 
 const dropletsPathStrings = [
 "M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z",
 "M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"
 ];
 
 const signalPathStrings = [
 "M2 20h.01",
 "M7 20v-4",
 "M12 20v-8",
 "M17 20V8",
 "M22 4v16"
 ];
 
 const syringePathStrings = [
 "m18 2 4 4", "m17 7 3-3", "M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5", "m9 11 4 4", "m5 19-3 3", "m14 4 6 6"
 ];
 
 const applePathStrings = [
 "M12 6.528V3a1 1 0 0 1 1-1h0",
 "M18.237 21A15 15 0 0 0 22 11a6 6 0 0 0-10-4.472A6 6 0 0 0 2 11a15.1 15.1 0 0 0 3.763 10 3 3 0 0 0 3.648.648 5.5 5.5 0 0 1 5.178 0A3 3 0 0 0 18.237 21"
 ];

  // Rejestr narysowanych pigułek na wykresie w celu zapobiegania nachodzeniu na siebie
  const placedBadges: { x: number; y: number; w: number; h: number }[] = [];

  const getCollisionFreeY = (targetX: number, initialY: number, width: number, height: number): number => {
    let finalY = initialY;
    let hasOverlap = true;
    let attempts = 0;

    while (hasOverlap && attempts < 5) {
      hasOverlap = false;
      for (const b of placedBadges) {
        const dx = Math.abs(targetX - b.x);
        const dy = Math.abs(finalY - b.y);
        if (dx < (width + b.w) / 2 + 8 && dy < (height + b.h) / 2 + 4) {
          hasOverlap = true;
          if (finalY - 24 < pT + 20) {
            finalY = b.y + b.h / 2 + height / 2 + 6;
          } else {
            finalY = b.y - b.h / 2 - height / 2 - 6;
          }
          break;
        }
      }
      attempts++;
    }
    return finalY;
  };

  for (const d of chartData) {
    const x = Math.round(getX(d.timestamp));
    if (d.bolusVal && d.originalB) {
      const rawVal = d.originalB.value || 0;
      const bVal = Math.round(rawVal * 10) / 10;
      const bText = bVal % 1 !== 0 ? bVal.toFixed(1) : bVal.toString();
      const yObj = Math.round(getY(chartMinY));
      const bh = Math.round(Math.min(40, bVal * 5));
      const gY = d.glucose !== undefined ? getY(d.glucose) : yObj;

      const isTroughOrLow = (d.glucose !== undefined && d.glucose < 85) || 
        chartData.some(cd => Math.abs(cd.timestamp - d.timestamp) <= 20 * 60000 && cd.glucose !== undefined && cd.glucose < 85);
      
      // Bezpośrednia kolizja: linia glikemii przebiega bardzo nisko (tuż nad paskami bolusa)
      const directCollision = gY >= yObj - bh - 20;
      const shouldElevate = isTroughOrLow && directCollision;

      if (shouldElevate) {
        let targetY = gY - 35;
        if (targetY < pT + 22) targetY = Math.min(yObj - 25, gY + 30);

        const text = `${bText}J`;
        ctx.font = 'bold 10px sans-serif';
        const tw = ctx.measureText(text).width + 20;
        const th = 18;

        const elevatedY = getCollisionFreeY(x, targetY, tw, th);
        placedBadges.push({ x, y: elevatedY, w: tw, h: th });

        ctx.beginPath();
        ctx.setLineDash([3, 3]);
        ctx.moveTo(x, yObj - 5);
        ctx.lineTo(x, elevatedY + 10);
        ctx.strokeStyle = isDark ? 'rgba(129, 140, 248, 0.7)' : 'rgba(79, 70, 229, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);

        const rx = x - tw / 2;
        const ry = elevatedY - th / 2;

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx, ry, tw, th, 6);
        else ctx.fillRect(rx, ry, tw, th);
        ctx.fillStyle = isDark ? 'rgba(30, 27, 75, 0.95)' : 'rgba(238, 242, 255, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(x - tw / 2 + 3, elevatedY - 7);
        ctx.scale(0.55, 0.55);
        ctx.strokeStyle = '#6366f1';
        ctx.lineWidth = 2 / 0.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        syringePathStrings.forEach(s => ctx.stroke(new Path2D(s)));
        ctx.restore();

        ctx.fillStyle = isDark ? '#e0e7ff' : '#312e81';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + 5, elevatedY);

        if (d.stackingWarning) {
          ctx.font = '10px serif';
          ctx.fillText('⚠️', x + tw / 2 + 8, elevatedY);
        }
      } else {
        ctx.fillStyle = 'rgba(79, 70, 229, 0.4)';
        ctx.fillRect(x - 2, yObj - bh, 4, bh);
        
        ctx.save();
        ctx.translate(x - 8, yObj - bh - 18);
        ctx.scale(0.66, 0.66);
        ctx.strokeStyle = '#818cf8';
        ctx.lineWidth = 2 / 0.66;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        syringePathStrings.forEach(s => ctx.stroke(new Path2D(s)));
        ctx.restore();
        
        if (d.stackingWarning) {
          ctx.font = '12px serif';
          ctx.fillText('⚠️', x, yObj - bh - 26);
        }
      }
    }
    if (d.mealVal) {
      const mVal = d.originalM?.value || d.originalM?.carbs || 0;
      const yObj = Math.round(getY(chartMinY));
      const gY = d.glucose !== undefined ? getY(d.glucose) : yObj;

      const isTroughOrLow = (d.glucose !== undefined && d.glucose < 85) || 
        chartData.some(cd => Math.abs(cd.timestamp - d.timestamp) <= 20 * 60000 && cd.glucose !== undefined && cd.glucose < 85);

      const directCollision = gY >= yObj - 45;
      const shouldElevate = isTroughOrLow && directCollision;

      if (shouldElevate) {
        let targetY = gY - 35;
        if (targetY < pT + 22) targetY = Math.min(yObj - 25, gY + 30);

        const mText = mVal > 0 ? `${Math.round(mVal)}g` : '';
        ctx.font = 'bold 10px sans-serif';
        const tw = ctx.measureText(mText).width + (mText ? 20 : 16);
        const th = 18;

        const elevatedY = getCollisionFreeY(x, targetY, tw, th);
        placedBadges.push({ x, y: elevatedY, w: tw, h: th });

        ctx.beginPath();
        ctx.setLineDash([3, 3]);
        ctx.moveTo(x, yObj - 5);
        ctx.lineTo(x, elevatedY + 10);
        ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.7)' : 'rgba(245, 158, 11, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);

        const rx = x - tw / 2;
        const ry = elevatedY - th / 2;

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(rx, ry, tw, th, 6);
        else ctx.fillRect(rx, ry, tw, th);
        ctx.fillStyle = isDark ? 'rgba(69, 26, 3, 0.95)' : 'rgba(254, 243, 199, 0.95)';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(x - tw / 2 + 3, elevatedY - 7);
        ctx.scale(0.55, 0.55);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2 / 0.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        applePathStrings.forEach(s => ctx.stroke(new Path2D(s)));
        ctx.restore();

        if (mText) {
          ctx.fillStyle = isDark ? '#fef3c7' : '#78350f';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(mText, x + 5, elevatedY);
        }
      } else {
        let baseCy = Math.round(getY(chartMinY)) - 10;
        if (d.bolusVal) baseCy -= Math.round(Math.min(40, (d.originalB?.value||0)*5)) + 10;
        
        ctx.beginPath();
        ctx.arc(x, baseCy - 5, 12, 0, 2 * Math.PI);
        ctx.fillStyle = isDark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(255, 255, 255, 0.9)';
        ctx.fill();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(x - 8, baseCy - 13);
        ctx.scale(0.66, 0.66);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2 / 0.66;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        applePathStrings.forEach(s => ctx.stroke(new Path2D(s)));
        ctx.restore();
      }
    }
 if (d.siteVal) {
 const cy = Math.round(getY(chartMaxY) + 15);
 ctx.save();
 ctx.translate(x - 8, cy - 8);
 ctx.scale(0.65, 0.65);
 ctx.strokeStyle = '#14b8a6'; // teal-500
 ctx.lineWidth = 2 / 0.65;
 ctx.lineCap = 'round';
 ctx.lineJoin = 'round';
 dropletsPathStrings.forEach(s => ctx.stroke(new Path2D(s)));
 ctx.restore();
 }
 if (d.sensorVal) {
 const cy = Math.round(getY(chartMaxY) + (d.siteVal ? 35 : 15));
 ctx.save();
 ctx.translate(x - 8, cy - 8);
 ctx.scale(0.65, 0.65);
 ctx.strokeStyle = '#6366f1'; // indigo-500
 ctx.lineWidth = 2.5 / 0.65;
 ctx.lineCap = 'round';
 ctx.lineJoin = 'round';
 signalPathStrings.forEach(s => ctx.stroke(new Path2D(s)));
 ctx.restore();
 }
 }

  // 6. Wskaźnik i pigułka aktualnego cukru na prawej krawędzi (Styl TradingView / Dexcom)
  const lastKnownGlucose = chartData.filter(d => d.glucose !== undefined && d.glucose > 0).slice(-1)[0];
  if (lastKnownGlucose && lastKnownGlucose.glucose) {
    const gVal = Math.round(lastKnownGlucose.glucose);
    const gY = getY(gVal);
    const gX = getX(lastKnownGlucose.timestamp);
    const isHypo = gVal < (targetMin || 70);
    const isHyper = gVal > (targetMax || 180);
    const badgeColor = isHypo ? '#f43f5e' : isHyper ? '#f59e0b' : '#10b981';

    // Przerywana linia pozioma od punktu do prawej krawędzi
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = badgeColor;
    ctx.lineWidth = 1.2;
    ctx.moveTo(gX, gY);
    ctx.lineTo(w - pR, gY);
    ctx.stroke();
    ctx.restore();

    // Pulsujący punkt bieżącego odczytu
    ctx.save();
    ctx.beginPath();
    ctx.arc(gX, gY, 5, 0, 2 * Math.PI);
    ctx.fillStyle = badgeColor;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Pigułka z wartością na prawej krawędzi (oś Y)
    const badgeW = 42;
    const badgeH = 20;
    const badgeX = w - badgeW - 3;
    const clampedY = Math.max(pT + badgeH / 2, Math.min(h - pB - badgeH / 2, gY));
    const badgeY = clampedY - badgeH / 2;

    ctx.save();
    ctx.shadowColor = badgeColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
    } else {
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
    }
    ctx.fillStyle = badgeColor;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 10);
    } else {
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);
    }
    ctx.stroke();

    ctx.font = 'bold 10px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${gVal}`, badgeX + badgeW / 2, clampedY);
    ctx.restore();
  }
 
 // Draw Crosshair Line
 if (crosshair) {
 const cx = getX(crosshair.data.timestamp);
 ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)';
 ctx.lineWidth = 1;
 ctx.beginPath();
 ctx.moveTo(cx, pT);
 ctx.lineTo(cx, h - pB);
 ctx.stroke();
 
 if (crosshair.data.glucose !== undefined) {
 const cy = getY(crosshair.data.glucose);
 ctx.beginPath();
 ctx.arc(cx, cy, 6, 0, 2*Math.PI);
 ctx.fillStyle = isDark ? '#ffffff' : '#000000';
 ctx.fill();
 }
 }

    // Jeśli animacja rysowania trwa, zamawiamy kolejną klatkę
    if (progress < 1 && !isEco && !isDragging && !hasAnimatedRef.current) {
      frameId = requestAnimationFrame(draw);
    }
  };
 
 const triggerDraw = () => {
 cancelAnimationFrame(frameId);
 frameId = requestAnimationFrame(draw);
 };
 
 triggerDraw();
 window.addEventListener('resize', triggerDraw);
 return () => {
 window.removeEventListener('resize', triggerDraw);
 cancelAnimationFrame(frameId);
 };
 }, [chartData, start, end, chartMinY, chartMaxY, targetMin, targetMax, now, isDark, showLoopSimulation, showMLPrediction, showBasal, basalSegments, xAxisTicks, lastMlTimestamp]);

  const lastHapticPointRef = React.useRef<number | null>(null);
  const lastHapticZoneRef = React.useRef<'hypo' | 'hyper' | 'tir' | null>(null);
  const isScrubbingRef = React.useRef<boolean>(false);

  const performScrubAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const clickY = clientY - rect.top;
    
    const pL = 20, pR = 10;
    const cw = rect.width - pL - pR;
    if (cw <= 0) return;
    const tClick = start + ((clickX - pL) / cw) * (end - start);
    
    // Sprawdzamy czy dotknięto w dolną sekcję wykresu (gdzie są ikony bolusa i posiłku)
    const isBottomTap = clickY > rect.height - 60;
    
    let closestTimeDiff = Infinity;
    let closestData: any = null;
    
    // Najpierw szukamy zdarzeń (bolus/posiłek), jeśli dotknięto na dole (do 90 minut)
    if (isBottomTap) {
      for (const d of chartData) {
        if (!d.bolusVal && !d.mealVal) continue;
        const diff = Math.abs(d.timestamp - tClick);
        if (diff < closestTimeDiff && diff < 90 * 60000) { 
          closestTimeDiff = diff;
          closestData = d;
        }
      }
    }
    
    // W przeciwnym razie szukamy najbliższego punktu glukozy
    if (!closestData) {
      closestTimeDiff = Infinity;
      for (const d of chartData) {
        const diff = Math.abs(d.timestamp - tClick);
        if (diff < closestTimeDiff && diff < 45 * 60000) { 
          closestTimeDiff = diff;
          closestData = d;
        }
      }
    }
    
    if (closestData) {
      if (lastHapticPointRef.current !== closestData.timestamp) {
        if (closestData.glucose !== undefined && !isNaN(closestData.glucose)) {
          const gVal = Number(closestData.glucose);
          const currentZone: 'hypo' | 'hyper' | 'tir' = gVal < targetMin ? 'hypo' : gVal > targetMax ? 'hyper' : 'tir';
          
          if (currentZone === 'hypo') {
            // Cukier poniżej celu: wyraźniejszy impuls przy wejściu w hipo lub tyknięcie na kolejnych punktach hipo
            if (lastHapticZoneRef.current !== 'hypo') {
              Haptics.light();
            } else {
              Haptics.tick();
            }
          } else if (currentZone === 'hyper') {
            // Cukier powyżej celu: impuls przy wejściu w hiper lub tyknięcie na kolejnych punktach hiper
            if (lastHapticZoneRef.current !== 'hyper') {
              Haptics.light();
            } else {
              Haptics.tick();
            }
          }
          // Gdy currentZone === 'tir' (w zakresie celu) -> telefon nie wibruje!

          lastHapticZoneRef.current = currentZone;
        } else if (closestData.bolusVal || closestData.mealVal || closestData.siteVal || closestData.sensorVal) {
          Haptics.selectionStart();
        }
        lastHapticPointRef.current = closestData.timestamp;
      }
      lastCrosshairSetAtRef.current = Date.now();
      setCrosshair({ x: clickX, data: closestData, tClick });
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    performScrubAt(e.clientX, e.clientY);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch (_) {}
    isScrubbingRef.current = true;
    performScrubAt(e.clientX, e.clientY);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    performScrubAt(e.clientX, e.clientY);
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isScrubbingRef.current) {
      isScrubbingRef.current = false;
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

 return (
 <div 
 ref={containerRef} 
 className={`relative w-full h-full ${compact ? 'min-h-[205px]' : 'min-h-[300px]'} flex-1 flex flex-col select-none touch-pan-y`} 
 style={{ 
 WebkitTapHighlightColor: 'transparent',
 WebkitUserSelect: 'none',
 msUserSelect: 'none',
 userSelect: 'none',
 touchAction: 'pan-y' 
 }} 
 onClick={() => {
   if (Date.now() - lastCrosshairSetAtRef.current < 350) return;
   setCrosshair(null);
 }} 
 onWheel={handleWheel}
 onMouseDown={handleMouseDownNative}
 onMouseMove={handleMouseMoveNative}
 onMouseUp={handleMouseUpNative}
 onMouseLeave={handleMouseUpNative}
 onTouchStart={handleTouchStartNative}
 onTouchMove={handleTouchMoveNative}
 onTouchEnd={handleMouseUpNative}
 onTouchCancel={handleMouseUpNative}
 >
 
 {/* Kompaktowy pasek sterowania nad wykresem (nie zasłania krzywej) */}
 <div className="flex items-center justify-between gap-2 px-1 pb-2 pointer-events-auto">
   <div className="flex items-center gap-1.5">
     <button
       onClick={handleZoomIn}
       className="h-8 px-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-slate-700/80 active:scale-95 transition-all cursor-pointer"
       title={t('auto.powiększ', { defaultValue: i18n.t('auto.powieksz', { defaultValue: "Powiększ" }) })}
     >
       <Plus size={15} />
     </button>
     <button
       onClick={handleZoomOut}
       className="h-8 px-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-slate-700/80 active:scale-95 transition-all cursor-pointer"
       title={t('auto.pomniejsz', { defaultValue: 'Pomniejsz' })}
     >
       <Minus size={15} />
     </button>
     <button
       onClick={handleReset}
       className="h-8 px-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-200 flex items-center justify-center hover:bg-slate-200/80 dark:hover:bg-slate-700/80 active:scale-95 transition-all cursor-pointer"
       title={t('auto.reset', { defaultValue: 'Reset' })}
     >
       <Maximize2 size={14} />
     </button>
     <button
       onClick={handleToggleBasal}
       className={cn(
         "h-8 px-2.5 rounded-xl border flex items-center gap-1.5 text-[10px] font-bold active:scale-95 transition-all cursor-pointer",
         showBasal
           ? "bg-sky-500/15 text-sky-600 border-sky-500/30 dark:bg-sky-500/20 dark:text-sky-300 dark:border-sky-500/35"
           : "bg-slate-100/90 dark:bg-slate-800/80 border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400"
       )}
       title={t('chart.basal_toggle', { defaultValue: 'Przełącz wykres bazy (ON/OFF)' })}
     >
       <Waves size={13} />
       <span>{t('chart.basal', { defaultValue: 'Baza' })}</span>
     </button>
   </div>

   <AnimatePresence>
     {isMlProcessing && (
       <motion.div
         initial={{ opacity: 0 }}
         animate={{ opacity: 1 }}
         exit={{ opacity: 0 }}
         className="bg-slate-100/90 dark:bg-slate-800/80 px-2.5 py-1 rounded-full border-0 shadow-xs flex items-center gap-1.5"
       >
         <div className="w-2 h-2 rounded-full border-2 border-accent-500 border-t-transparent animate-spin" />
         <span className="text-[9px] font-black uppercase tracking-wider text-accent-500 dark:text-accent-400">{t('auto.glikosense_myśli', { defaultValue: i18n.t('auto.glikosense_mysli', { defaultValue: "GlikoSense myśli..." }) })}</span>
       </motion.div>
     )}
   </AnimatePresence>
 </div>


 <div className={`w-full relative ${compact ? 'h-[200px] sm:h-[240px]' : 'h-[280px] sm:h-[340px] landscape:h-[230px] md:landscape:h-[300px] lg:landscape:h-[340px]'} outline-none focus:outline-none focus-visible:outline-none`}>
 {!hasData && (
 <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center p-6 bg-slate-50/50 dark:bg-slate-900/50 backdrop-blur-[2px] rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 glass-target">
 <div className="w-12 h-12 rounded-full bg-accent-500/10 flex items-center justify-center mb-4 animate-pulse">
 <Move className="text-accent-500" size={24} />
 </div>
 <h3 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-tighter italic mb-1">{t('auto.brak_danych_do_wyświetlenia', { defaultValue: i18n.t('auto.brak_danych_do_wyswietlen', { defaultValue: "Brak danych do wyświetlenia" }) })}</h3>
 <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400 max-w-[200px] leading-relaxed">{t('auto.system_właśnie_synchronizuje_twoje_', { defaultValue: i18n.t('auto.system_wlasnie_synchroniz', { defaultValue: "System właśnie synchronizuje Twoje ostatnie wyniki z Nightscout. Zaraz się pojawią!" }) })}</p>
 </div>
 )}
 {hasData ? (
 <div className="absolute inset-0 pointer-events-auto">
 <canvas 
 ref={canvasRef}
 className="w-full h-full outline-none select-none touch-pan-y" 
 onClick={handleCanvasClick}
 onPointerDown={handleCanvasPointerDown}
 onPointerMove={handleCanvasPointerMove}
 onPointerUp={handleCanvasPointerUp}
 onPointerCancel={handleCanvasPointerUp}
 style={{ cursor: "pointer", touchAction: "pan-y" }} 
 />
 </div>
 ) : null}
 
 <AnimatePresence>
 {crosshair && (
 <motion.div
 initial={{ opacity: 0, y: 5 }}
 animate={{ opacity: 1, y: 0 }}
 exit={{ opacity: 0, scale: 0.95 }}
 className="absolute top-2 pointer-events-none z-30 flex flex-col items-center"
 style={{
 left: `clamp(105px, ${20 + ((crosshair.data.timestamp - start) / (end - start)) * (containerRef.current?.clientWidth ? containerRef.current.clientWidth - 30 : 300)}px, calc(100% - 95px))`
 }}
 >
 <div className="pointer-events-auto relative bg-slate-900/95 dark:bg-slate-900/95 backdrop-blur-xl text-white p-3.5 rounded-[1.75rem] shadow-2xl border-0 min-w-[155px] -translate-x-1/2 text-center space-y-1.5">
 <button
   type="button"
   onPointerDown={(e) => e.stopPropagation()}
   onClick={(e) => {
     e.stopPropagation();
     Haptics.light();
     setCrosshair(null);
   }}
   aria-label="Zamknij dymek"
   className="absolute top-2 right-2 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer"
 >
   <X size={12} />
 </button>
 <div className="text-[10px] font-extrabold text-slate-400 bg-white/5 px-2.5 py-0.5 rounded-full inline-block">
 {new Date(crosshair.data.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
 </div>
 {crosshair.data.glucose !== undefined && !isNaN(crosshair.data.glucose) && (
 <>
 <div className="flex items-center justify-center gap-1.5 pt-0.5">
 <Droplets size={16} className={crosshair.data.glucose < targetMin ? 'text-rose-400' : crosshair.data.glucose > targetMax ? 'text-amber-400' : 'text-emerald-400'} />
 <span className="text-2xl font-black tracking-tight">{Math.round(crosshair.data.glucose)}</span>
 <span className="text-[10px] font-bold text-slate-400">mg/dL</span>
 </div>
 <div className="flex items-center justify-center">
 <span className={cn(
 "text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full inline-block",
 crosshair.data.glucose < targetMin
 ? "bg-rose-500/20 text-rose-300"
 : crosshair.data.glucose > targetMax
 ? "bg-amber-500/20 text-amber-300"
 : "bg-emerald-500/20 text-emerald-300"
 )}>
 {crosshair.data.glucose < targetMin
 ? t('chart.zone_hypo', { defaultValue: 'Poniżej normy' })
 : crosshair.data.glucose > targetMax
 ? t('chart.zone_hyper', { defaultValue: 'Powyżej normy' })
 : t('chart.zone_tir', { defaultValue: 'W normie TIR' })}
 </span>
 </div>
 </>
 )}
 {(() => {
   if (!showMLPrediction) return null;
   const candidates = PredictionAccuracyTracker.getHistory().filter(
     (r) => Math.abs(r.targetTime - crosshair.data.timestamp) <= 15 * 60000 && r.predictedBg > 0
   );
   if (candidates.length === 0) return null;
   const matchedRec = candidates.reduce((best, cur) =>
     Math.abs(cur.targetTime - crosshair.data.timestamp) < Math.abs(best.targetTime - crosshair.data.timestamp)
       ? cur
       : best
   );
   const isEvaluated = matchedRec.actualBg !== undefined && matchedRec.actualBg > 0;
   const badgeClass = isEvaluated
     ? matchedRec.isHit
       ? "bg-emerald-500/15 border-emerald-500/25 text-emerald-300"
       : "bg-amber-500/15 border-amber-500/20 text-amber-300"
     : "bg-slate-500/20 border-slate-400/25 text-slate-300";
   return (
     <div className={cn("flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl border", badgeClass)}>
       <GlikoSenseIcon size={12} isAnalyzing={false} />
       <span className="text-xs font-black">{matchedRec.predictedBg} mg/dL</span>
       {matchedRec.errorMgDl !== undefined && (
         <span className="text-[9px] font-bold opacity-80">(±{matchedRec.errorMgDl})</span>
       )}
       {matchedRec.source === 'hindsight' && (
         <span className="text-[8px] font-black uppercase tracking-wider opacity-70" title="Test wsteczny">WST.</span>
       )}
     </div>
   );
 })()}
 {crosshair.data.originalB && (
 <div className="flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl bg-indigo-500/15 border border-indigo-500/20 text-indigo-300">
 <Syringe size={12} className="text-indigo-400" />
 <span className="text-[10px] font-bold">{t('auto.bolus', { defaultValue: 'Bolus' })}:</span>
 <span className="text-xs font-black">{Number(crosshair.data.originalB.value).toFixed(2).replace(/\.?0+$/, '') || '0'} {t('auto.j', { defaultValue: 'j.' })}</span>
 </div>
 )}
 {crosshair.data.originalM && (
 <div className="flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl bg-amber-500/15 border border-amber-500/20 text-amber-300">
 <Apple size={12} className="text-amber-400" />
 <span className="text-[10px] font-bold">{t('auto.węgle', { defaultValue: i18n.t('auto.wegle', { defaultValue: "Węgle" }) })}:</span>
 <span className="text-xs font-black">{Number(crosshair.data.originalM.value).toFixed(1).replace(/\.0$/, '')} g</span>
 </div>
 )}
 {(() => {
   if (!showBasal) return null;
   const b = getBasalRateAtTime(crosshair.data.timestamp, settings, pumpStatus, partitionedLogs.basalLogs);
   if (!b || b.rate <= 0) return null;
   return (
     <div className="flex items-center justify-center gap-1.5 px-2 py-1 rounded-xl bg-sky-500/15 border border-sky-500/20 text-sky-300">
       <Waves size={12} className="text-sky-400" />
       <span className="text-[10px] font-bold">{t('chart.basal', { defaultValue: 'Baza' })}:</span>
       <span className="text-xs font-black">{Number(b.rate).toFixed(3).replace(/\.?0+$/, '') || '0'} {t('auto.j_h', { defaultValue: 'j/h' })}</span>
       {b.isTemp && (
         <span className="text-[8px] uppercase tracking-wider px-1 py-0.5 bg-sky-500/30 rounded text-sky-200 font-black">
           {t('chart.temp', { defaultValue: 'Tymcz.' })}
         </span>
       )}
     </div>
   );
 })()}
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 </div>
 );
}

