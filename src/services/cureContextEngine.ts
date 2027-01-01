import { LogEntry, UserSettings } from '../types';
import { getTs, getLocalDateKey } from '../lib/utils';
import { getDietName, hasLikelyGluten } from '../lib/dietHelper';

export type CureFocusMode =
  | 'equipment'
  | 'post_training'
  | 'bedtime'
  | 'morning_night'
  | 'meal_habit'
  | 'meal_history_effect'
  | 'missing_meal_window'
  | 'weekend_rhythm'
  | 'unlinked_entry'
  | 'contextual_tip'
  | 'pattern_7d'
  | 'diet_alignment'
  | 'pen_needle_reminder'
  | 'time_of_day_stability'
  | 'upcoming_training_habit'
  | 'stability_streak'
  | 'schedule_drift'
  | 'weekly_trend'
  | 'weekly_summary'
  | 'review_14d'
  | 'forecast_watch'
  | 'site_wear_comparison'
  | 'today_vs_baseline'
  | 'meal_time_comparison'
  | 'glikosense_pattern'
  | 'calm';

export interface CureMetricChip {
  label: string;
  value: string;
  tone?: 'neutral' | 'emerald' | 'amber' | 'sky' | 'rose';
}

export interface CureFocusResult {
  mode: CureFocusMode;
  badge: string;
  title: string;
  subtitle: string;
  chips: CureMetricChip[];
  actionLabel?: string;
  actionTab?: string;
  priority: 'normal' | 'attention';
  confidenceScore?: number;
}

export interface CureNutriMealSummary {
  name: string;
  count: number;
  toleranceScore: number;
  category: 'golden' | 'tricky' | 'neutral';
  avgMaxBg?: number;
  avgReturnTime?: number;
}

export interface CureNutriProfileInput {
  overallTolerance?: number;
  allMeals?: CureNutriMealSummary[];
  goldenMeals?: CureNutriMealSummary[];
  trickyMeals?: CureNutriMealSummary[];
  updatedAt?: number;
}

export interface CureForecastInput {
  predictedNextHour?: number;
  predictedNext2Hours?: number;
  predictedPeak?: { value: number; minutesFromNow?: number };
  predictedTrough?: { value: number; minutesFromNow?: number };
  accuracy?: number;
  datasetSize?: number;
  riskOfHypo?: boolean;
  stackingAlert?: boolean;
  updatedAt?: number;
}

export interface CureFocusInput {
  logs: LogEntry[];
  settings?: Partial<UserSettings>;
  currentGlucose?: number | null;
  trendText?: string;
  iob: number;
  cob: number;
  now?: number;
  lang?: 'pl' | 'en';
  sensorRemainingMs?: number | null;
  infusionRemainingMs?: number | null;
  skipEquipmentAlert?: boolean;
  weights?: Partial<Record<CureFocusMode, number>>;
  snoozedModes?: CureFocusMode[];
  lastStatsVisitMs?: number | null;
  nutriProfile?: CureNutriProfileInput | null;
  forecast?: CureForecastInput | null;
}

const CURE_WEIGHTS_STORAGE_KEY = 'gliko_cure_learned_weights_v1';
const CURE_BUCKET_WEIGHTS_KEY = 'gliko_cure_bucket_weights_v1';
const CURE_SNOOZE_STORAGE_KEY = 'gliko_cure_snooze_v1';
const CURE_LAST_STATS_KEY = 'gliko_last_stats_visit';

export type CureTimeBucket = 'night' | 'morning' | 'afternoon' | 'evening';

export function getCureTimeBucket(now: number = Date.now()): CureTimeBucket {
  const h = new Date(now).getHours();
  if (h < 6) return 'night';
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}

function getDateKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pickVariant(variants: string[], now: number, salt: number): string {
  if (variants.length === 0) return '';
  const twoHourSlot = Math.floor(now / (2 * 60 * 60 * 1000));
  const idx = Math.abs(twoHourSlot + salt) % variants.length;
  return variants[idx];
}

function computeSiteWearComparison(
  logs: LogEntry[],
  now: number,
  targetMin: number,
  targetMax: number
): { available: boolean; day1Tir: number; day3Tir: number; day1Avg: number; day3Avg: number; cycles: number } {
  const cutoff = now - 30 * 24 * 60 * 60 * 1000;
  const siteChanges = (logs || [])
    .filter((l) => {
      if (l.type !== 'site_change') return false;
      const n = String(l.notes || '').toLowerCase();
      if (n.includes('zbiorniczk') || n.includes('cartridge') || n.includes('reservoir') || n.includes('bater') || n.includes('battery')) {
        return false;
      }
      const ts = getTs(l.timestamp);
      return ts >= cutoff && ts <= now;
    })
    .map((l) => getTs(l.timestamp))
    .sort((a, b) => a - b);

  if (siteChanges.length < 2) {
    return { available: false, day1Tir: 0, day3Tir: 0, day1Avg: 0, day3Avg: 0, cycles: 0 };
  }

  const glucose = (logs || [])
    .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && Number(l.value || 0) > 20 && getTs(l.timestamp) >= cutoff)
    .map((l) => ({ ts: getTs(l.timestamp), val: Number(l.value || 0) }));

  const day1Vals: number[] = [];
  const day3Vals: number[] = [];
  for (let i = 0; i < siteChanges.length; i++) {
    const start = siteChanges[i];
    const nextStart = i + 1 < siteChanges.length ? siteChanges[i + 1] : now;
    for (const g of glucose) {
      if (g.ts < start || g.ts >= nextStart) continue;
      const ageH = (g.ts - start) / 3_600_000;
      if (ageH <= 24) day1Vals.push(g.val);
      else if (ageH >= 48 && ageH <= 96) day3Vals.push(g.val);
    }
  }

  if (day1Vals.length < 15 || day3Vals.length < 15) {
    return { available: false, day1Tir: 0, day3Tir: 0, day1Avg: 0, day3Avg: 0, cycles: 0 };
  }

  const calc = (arr: number[]) => ({
    tir: Math.round((arr.filter((v) => v >= targetMin && v <= targetMax).length / arr.length) * 100),
    avg: Math.round(arr.reduce((s, v) => s + v, 0) / arr.length),
  });
  const d1 = calc(day1Vals);
  const d3 = calc(day3Vals);
  if (Math.abs(d1.tir - d3.tir) < 5 && Math.abs(d1.avg - d3.avg) < 10) {
    return { available: false, day1Tir: d1.tir, day3Tir: d3.tir, day1Avg: d1.avg, day3Avg: d3.avg, cycles: siteChanges.length };
  }
  return { available: true, day1Tir: d1.tir, day3Tir: d3.tir, day1Avg: d1.avg, day3Avg: d3.avg, cycles: siteChanges.length };
}

function computeTodayVsBaseline(
  logs: LogEntry[],
  now: number,
  targetMin: number,
  targetMax: number
): { available: boolean; todayTir: number; baseTir: number; diffPct: number; todayCount: number; hourLabel: string } {
  const startToday = new Date(now);
  startToday.setHours(0, 0, 0, 0);
  const todayStartMs = startToday.getTime();
  const elapsedMs = now - todayStartMs;
  if (elapsedMs < 3 * 3_600_000) {
    return { available: false, todayTir: 0, baseTir: 0, diffPct: 0, todayCount: 0, hourLabel: '' };
  }

  const weekStartMs = todayStartMs - 7 * 24 * 3_600_000;
  const todayVals: number[] = [];
  const baseVals: number[] = [];

  for (const l of logs || []) {
    if (l.type !== 'glucose' && (l.type as any) !== 'sgv') continue;
    const val = Number(l.value || 0);
    if (!Number.isFinite(val) || val <= 20) continue;
    const ts = getTs(l.timestamp);
    if (ts >= todayStartMs && ts <= now) {
      todayVals.push(val);
    } else if (ts >= weekStartMs && ts < todayStartMs) {
      const d = new Date(ts);
      const dayMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      if (ts - dayMidnight <= elapsedMs) {
        baseVals.push(val);
      }
    }
  }

  if (todayVals.length < 10 || baseVals.length < 30) {
    return { available: false, todayTir: 0, baseTir: 0, diffPct: 0, todayCount: todayVals.length, hourLabel: '' };
  }

  const todayTir = Math.round((todayVals.filter((v) => v >= targetMin && v <= targetMax).length / todayVals.length) * 100);
  const baseTir = Math.round((baseVals.filter((v) => v >= targetMin && v <= targetMax).length / baseVals.length) * 100);
  const diffPct = todayTir - baseTir;
  if (Math.abs(diffPct) < 6) {
    return { available: false, todayTir, baseTir, diffPct, todayCount: todayVals.length, hourLabel: '' };
  }
  const hourLabel = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return { available: true, todayTir, baseTir, diffPct, todayCount: todayVals.length, hourLabel };
}

function computeMealTimeComparison(
  logs: LogEntry[],
  now: number
): {
  available: boolean;
  mealName: string;
  slotA: string;
  slotB: string;
  peakA: number;
  peakB: number;
  countA: number;
  countB: number;
} {
  const cutoff = now - 30 * 24 * 3_600_000;
  const glucose = (logs || [])
    .filter((l) => (l.type === 'glucose' || (l.type as any) === 'sgv') && Number(l.value || 0) > 20 && getTs(l.timestamp) >= cutoff)
    .map((l) => ({ ts: getTs(l.timestamp), val: Number(l.value || 0) }))
    .sort((a, b) => a.ts - b.ts);

  if (glucose.length < 40) {
    return { available: false, mealName: '', slotA: '', slotB: '', peakA: 0, peakB: 0, countA: 0, countB: 0 };
  }

  const mapBucket = (h: number): 'morning' | 'afternoon' | 'evening' | null => {
    if (h >= 5 && h < 11) return 'morning';
    if (h >= 11 && h < 17) return 'afternoon';
    if (h >= 17 && h < 23) return 'evening';
    return null;
  };

  type BucketMap = Record<'morning' | 'afternoon' | 'evening', number[]>;
  const mealMap = new Map<string, { displayName: string; buckets: BucketMap }>();

  for (const l of logs || []) {
    if (l.type !== 'meal' && !(l.type === 'bolus' && l.linkedMeal?.name)) continue;
    const ts = getTs(l.timestamp);
    if (ts < cutoff || ts > now) continue;
    const rawName = (l.type === 'meal' ? l.notes : l.linkedMeal?.name) || '';
    const clean = rawName.trim();
    if (clean.length < 3 || clean.toLowerCase() === 'posiłek' || clean.toLowerCase() === 'meal') continue;
    const bucket = mapBucket(new Date(ts).getHours());
    if (!bucket) continue;

    const post = glucose.filter((g) => g.ts >= ts + 20 * 60_000 && g.ts <= ts + 150 * 60_000);
    if (post.length < 3) continue;
    const peak = Math.max(...post.map((g) => g.val));

    const key = clean.toLowerCase().slice(0, 26);
    if (!mealMap.has(key)) {
      mealMap.set(key, {
        displayName: clean.slice(0, 32),
        buckets: { morning: [], afternoon: [], evening: [] },
      });
    }
    mealMap.get(key)!.buckets[bucket].push(peak);
  }

  let best: {
    mealName: string;
    slotA: string;
    slotB: string;
    peakA: number;
    peakB: number;
    countA: number;
    countB: number;
    diff: number;
  } | null = null;

  for (const entry of mealMap.values()) {
    const validSlots = (['morning', 'afternoon', 'evening'] as const).filter((b) => entry.buckets[b].length >= 2);
    if (validSlots.length < 2) continue;
    for (let i = 0; i < validSlots.length; i++) {
      for (let j = i + 1; j < validSlots.length; j++) {
        const bA = validSlots[i];
        const bB = validSlots[j];
        const pA = Math.round(entry.buckets[bA].reduce((s, v) => s + v, 0) / entry.buckets[bA].length);
        const pB = Math.round(entry.buckets[bB].reduce((s, v) => s + v, 0) / entry.buckets[bB].length);
        const diff = Math.abs(pA - pB);
        if (diff >= 18 && (!best || diff > best.diff)) {
          best = {
            mealName: entry.displayName,
            slotA: bA,
            slotB: bB,
            peakA: pA,
            peakB: pB,
            countA: entry.buckets[bA].length,
            countB: entry.buckets[bB].length,
            diff,
          };
        }
      }
    }
  }

  if (!best) {
    return { available: false, mealName: '', slotA: '', slotB: '', peakA: 0, peakB: 0, countA: 0, countB: 0 };
  }
  return { available: true, ...best };
}

export function loadSnoozedCureModes(now: number = Date.now()): CureFocusMode[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CURE_SNOOZE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, string>;
    const today = getDateKey(now);
    return Object.entries(parsed)
      .filter(([, day]) => day === today)
      .map(([mode]) => mode as CureFocusMode);
  } catch {
    return [];
  }
}

export function snoozeCureModeToday(mode: CureFocusMode, now: number = Date.now()): CureFocusMode[] {
  const today = getDateKey(now);
  let nextMap: Record<string, string> = {};
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CURE_SNOOZE_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
      for (const [k, v] of Object.entries(parsed)) {
        if (v === today) nextMap[k] = v;
      }
      nextMap[mode] = today;
      localStorage.setItem(CURE_SNOOZE_STORAGE_KEY, JSON.stringify(nextMap));
    }
  } catch {}
  return Object.keys(nextMap) as CureFocusMode[];
}

export function loadCureBucketWeights(): Record<string, number> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CURE_BUCKET_WEIGHTS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function loadCureWeights(): Partial<Record<CureFocusMode, number>> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(CURE_WEIGHTS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Online reinforcement learning: wzmacnia tryby, z których użytkownik korzysta,
 * oraz osłabia te, które zwija/pomija.
 */
export function recordCureFeedback(
  mode: CureFocusMode,
  outcome: 'engaged' | 'dismissed',
  now: number = Date.now()
): Partial<Record<CureFocusMode, number>> {
  const weights = loadCureWeights();
  const current = typeof weights[mode] === 'number' ? (weights[mode] as number) : 1.0;
  const delta = outcome === 'engaged' ? 0.15 : -0.12;
  const next = Math.max(0.3, Math.min(2.0, Number((current + delta).toFixed(2))));
  const updated = { ...weights, [mode]: next };

  const bucket = getCureTimeBucket(now);
  const bucketWeights = loadCureBucketWeights();
  const bucketKey = `${mode}@${bucket}`;
  const curBucket = typeof bucketWeights[bucketKey] === 'number' ? bucketWeights[bucketKey] : 1.0;
  const nextBucket = Math.max(0.5, Math.min(1.6, Number((curBucket + delta * 0.75).toFixed(2))));
  const updatedBuckets = { ...bucketWeights, [bucketKey]: nextBucket };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CURE_WEIGHTS_STORAGE_KEY, JSON.stringify(updated));
      localStorage.setItem(CURE_BUCKET_WEIGHTS_KEY, JSON.stringify(updatedBuckets));
    }
  } catch {}
  return updated;
}

export function markStatsVisited(now: number = Date.now()): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CURE_LAST_STATS_KEY, String(now));
    }
  } catch {}
}

export function getLastStatsVisitMs(): number | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CURE_LAST_STATS_KEY);
    const num = raw ? Number(raw) : 0;
    return num > 0 ? num : null;
  } catch {
    return null;
  }
}

/**
 * Uczy się lokalnie z ostatnich 14 dni historii posiłków:
 * wykrywa typową porę dnia (±45 min) oraz najczęściej powtarzające się danie o tej porze.
 */
export function detectLearnedMealHabit(
  logs: LogEntry[],
  now: number
): { matched: boolean; sampleCount: number; typicalHourLabel: string; topMealName?: string; topMealCount: number } {
  const fourteenDaysAgo = now - 14 * 24 * 60 * 60 * 1000;
  const recentWindowMs = 90 * 60 * 1000;

  const nowDate = new Date(now);
  const nowMinutesOfDay = nowDate.getHours() * 60 + nowDate.getMinutes();

  const mealLogs = logs.filter((l) => {
    if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
    if (l.type === 'carbs' && !l.linkedMeal && Number(l.value || 0) < 12) return false;
    const ts = getTs(l.eatenAt || l.timestamp);
    return ts >= fourteenDaysAgo && ts <= now;
  });

  const hasRecentMeal = mealLogs.some((l) => now - getTs(l.eatenAt || l.timestamp) < recentWindowMs);
  if (hasRecentMeal) {
    return { matched: false, sampleCount: 0, typicalHourLabel: '', topMealCount: 0 };
  }

  const matchingDays = new Set<string>();
  const mealNameCounts = new Map<string, { label: string; count: number }>();
  let diffSum = 0;
  let matchCount = 0;

  for (const m of mealLogs) {
    const ts = getTs(m.eatenAt || m.timestamp);
    const d = new Date(ts);
    const mins = d.getHours() * 60 + d.getMinutes();
    let signedDiff = mins - nowMinutesOfDay;
    if (signedDiff > 720) signedDiff -= 1440;
    else if (signedDiff < -720) signedDiff += 1440;
    const wrappedDiff = Math.abs(signedDiff);
    if (wrappedDiff <= 30) {
      const dayKey = getLocalDateKey(d);
      if (!matchingDays.has(dayKey)) {
        matchingDays.add(dayKey);
        diffSum += signedDiff;
        matchCount++;
      }

      const rawName = String(
        m.linkedMeal?.name ||
          (m.linkedMeal as any)?.description ||
          m.notes ||
          m.description ||
          ''
      ).trim();
      const cleanName = rawName.replace(/\(.*?\)/g, '').trim();
      if (cleanName && cleanName.length >= 3 && !/^posiłek$|^meal$/i.test(cleanName)) {
        const key = cleanName.toLowerCase();
        const prev = mealNameCounts.get(key);
        mealNameCounts.set(key, { label: cleanName, count: (prev?.count || 0) + 1 });
      }
    }
  }

  if (matchCount < 3) {
    return { matched: false, sampleCount: matchCount, typicalHourLabel: '', topMealCount: 0 };
  }

  let topMealName: string | undefined;
  let topMealCount = 0;
  for (const entry of mealNameCounts.values()) {
    if (entry.count > topMealCount) {
      topMealCount = entry.count;
      topMealName = entry.label;
    }
  }

  const avgMins = (nowMinutesOfDay + Math.round(diffSum / matchCount) + 1440) % 1440;
  const hh = String(Math.floor(avgMins / 60)).padStart(2, '0');
  const mm = String(avgMins % 60).padStart(2, '0');
  return {
    matched: true,
    sampleCount: matchCount,
    typicalHourLabel: `${hh}:${mm}`,
    topMealName: topMealCount >= 2 ? topMealName : undefined,
    topMealCount,
  };
}

/**
 * Poranne podsumowanie nocy („na czczo”) między 05:00 a 11:00,
 * jeśli od ostatniego posiłku minęło co najmniej 9 godzin.
 */
export function computeMorningNightSummary(
  logs: LogEntry[],
  now: number,
  targetMin: number = 70,
  targetMax: number = 180
): { available: boolean; tirPct: number; minBg: number; maxBg: number; samples: number } {
  const hour = new Date(now).getHours();
  if (hour < 5 || hour >= 11) {
    return { available: false, tirPct: 0, minBg: 0, maxBg: 0, samples: 0 };
  }

  const latestMeal = logs
    .filter((l) => l.type === 'meal' || l.type === 'carbs' || !!l.linkedMeal)
    .map((l) => getTs(l.eatenAt || l.timestamp))
    .filter((ts) => ts <= now)
    .sort((a, b) => b - a)[0];

  if (latestMeal && now - latestMeal < 9 * 60 * 60 * 1000) {
    return { available: false, tirPct: 0, minBg: 0, maxBg: 0, samples: 0 };
  }

  const nightStart = new Date(now);
  nightStart.setHours(0, 0, 0, 0);
  const nightEnd = new Date(now);
  nightEnd.setHours(6, 0, 0, 0);

  const nightReadings = logs.filter((l) => {
    if (l.type !== 'glucose' && l.type !== 'sgv') return false;
    const ts = getTs(l.timestamp);
    return ts >= nightStart.getTime() && ts <= Math.min(now, nightEnd.getTime()) && l.value > 0;
  });

  if (nightReadings.length < 6) {
    return { available: false, tirPct: 0, minBg: 0, maxBg: 0, samples: nightReadings.length };
  }

  let inRange = 0;
  let minBg = Infinity;
  let maxBg = 0;
  for (const r of nightReadings) {
    if (r.value >= targetMin && r.value <= targetMax) inRange++;
    if (r.value < minBg) minBg = r.value;
    if (r.value > maxBg) maxBg = r.value;
  }

  return {
    available: true,
    tirPct: Math.round((inRange / nightReadings.length) * 100),
    minBg: Math.round(minBg),
    maxBg: Math.round(maxBg),
    samples: nightReadings.length,
  };
}

function normalizeMealLabel(log: LogEntry): string {
  const raw = (log.linkedMeal?.name || log.notes || '').replace(/\(.*?\)/g, '').trim();
  if (!raw || raw.length < 3 || raw.length > 45) return '';
  return raw;
}

/**
 * Pamięć efektu powtarzalnych posiłków: jeśli w ostatnich 2h zapisano nazwany posiłek,
 * analizuje historyczne 2.5-godzinne okna CGM po tym samym posiłku z ostatnich 30 dni.
 */
export function computeMealHistoryEffect(
  logs: LogEntry[],
  now: number
): {
  available: boolean;
  mealName: string;
  samples: number;
  avgPeakMinutes: number;
  avgPeakDelta: number;
} {
  const twoHoursMs = 2 * 60 * 60 * 1000;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  const recentMeals = logs
    .filter((l) => {
      if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
      const ts = getTs(l.eatenAt || l.timestamp);
      return ts <= now && now - ts <= twoHoursMs && normalizeMealLabel(l) !== '';
    })
    .sort((a, b) => getTs(b.eatenAt || b.timestamp) - getTs(a.eatenAt || a.timestamp));

  if (recentMeals.length === 0) {
    return { available: false, mealName: '', samples: 0, avgPeakMinutes: 0, avgPeakDelta: 0 };
  }

  const targetMeal = recentMeals[0];
  const mealName = normalizeMealLabel(targetMeal);
  const mealKey = mealName.toLowerCase();

  const historicalMatches = logs.filter((l) => {
    if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
    const ts = getTs(l.eatenAt || l.timestamp);
    if (ts >= now - twoHoursMs || now - ts > thirtyDaysMs) return false;
    return normalizeMealLabel(l).toLowerCase() === mealKey;
  });

  if (historicalMatches.length < 2) {
    return { available: false, mealName, samples: historicalMatches.length, avgPeakMinutes: 0, avgPeakDelta: 0 };
  }

  const glucoseLogs = logs
    .filter((l) => (l.type === 'glucose' || l.type === 'sgv') && l.value > 0)
    .map((l) => ({ ts: getTs(l.timestamp), val: l.value }));

  let sumMinutes = 0;
  let sumDelta = 0;
  let validSamples = 0;

  for (const hm of historicalMatches) {
    const mTs = getTs(hm.eatenAt || hm.timestamp);
    const baselineCandidates = glucoseLogs.filter((g) => g.ts >= mTs - 20 * 60000 && g.ts <= mTs + 5 * 60000);
    const postCandidates = glucoseLogs.filter((g) => g.ts >= mTs + 15 * 60000 && g.ts <= mTs + 150 * 60000);
    if (baselineCandidates.length === 0 || postCandidates.length === 0) continue;

    baselineCandidates.sort((a, b) => Math.abs(a.ts - mTs) - Math.abs(b.ts - mTs));
    const baseVal = baselineCandidates[0].val;

    let peak = postCandidates[0];
    for (const p of postCandidates) {
      if (p.val > peak.val) peak = p;
    }

    sumMinutes += Math.round((peak.ts - mTs) / 60000);
    sumDelta += peak.val - baseVal;
    validSamples++;
  }

  if (validSamples < 2) {
    return { available: false, mealName, samples: validSamples, avgPeakMinutes: 0, avgPeakDelta: 0 };
  }

  return {
    available: true,
    mealName,
    samples: validSamples,
    avgPeakMinutes: Math.round(sumMinutes / validSamples),
    avgPeakDelta: Math.round(sumDelta / validSamples),
  };
}

/**
 * Wykrywa sytuację, gdy użytkownik w ostatnich 14 dniach regularnie rejestrował posiłek
 * w bieżącej porze dnia (±30 min), ale dzisiaj w tym oknie brakuje jeszcze wpisu.
 */
export function detectMissingMealWindow(
  logs: LogEntry[],
  now: number
): { missing: boolean; typicalHourLabel: string; sampleDays: number } {
  const nowDate = new Date(now);
  const nowDayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;

  const matchedDays = new Set<string>();
  let diffSum = 0;
  let hasMealTodayNearNow = false;

  for (const l of logs) {
    if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) continue;
    if (l.type === 'carbs' && !l.linkedMeal && Number(l.value || 0) < 12) continue;
    const ts = getTs(l.eatenAt || l.timestamp);
    if (ts > now || now - ts > fourteenDaysMs) continue;

    const d = new Date(ts);
    const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const mins = d.getHours() * 60 + d.getMinutes();
    let signedDiff = mins - nowMinutes;
    if (signedDiff > 720) signedDiff -= 1440;
    else if (signedDiff < -720) signedDiff += 1440;
    const wrapDiff = Math.abs(signedDiff);

    if (dayKey === nowDayKey) {
      if (wrapDiff <= 60) {
        hasMealTodayNearNow = true;
      }
      continue;
    }

    if (wrapDiff <= 30 && !matchedDays.has(dayKey)) {
      matchedDays.add(dayKey);
      diffSum += signedDiff;
    }
  }

  if (hasMealTodayNearNow || matchedDays.size < 4) {
    return { missing: false, typicalHourLabel: '', sampleDays: matchedDays.size };
  }

  const avgMins = (nowMinutes + Math.round(diffSum / matchedDays.size) + 1440) % 1440;
  const hh = String(Math.floor(avgMins / 60)).padStart(2, '0');
  const mm = String(avgMins % 60).padStart(2, '0');
  return {
    missing: true,
    typicalHourLabel: `${hh}:${mm}`,
    sampleDays: matchedDays.size,
  };
}

/**
 * Porównuje dni robocze (pn-pt) z weekendami (sb-nd) z ostatnich 30 dni.
 * Aktywne w sobotę i niedzielę, gdy różnica TIR wynosi co najmniej 5% lub średnia różni się o >=10 mg/dL.
 */
export function computeWeekendVsWeekdayComparison(
  logs: LogEntry[],
  now: number,
  targetMin: number = 70,
  targetMax: number = 180
): {
  available: boolean;
  weekdayTir: number;
  weekendTir: number;
  diffPct: number;
  avgDiffMgDl: number;
} {
  const day = new Date(now).getDay();
  if (day !== 0 && day !== 6) {
    return { available: false, weekdayTir: 0, weekendTir: 0, diffPct: 0, avgDiffMgDl: 0 };
  }

  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  let weekdayIn = 0;
  let weekdayTotal = 0;
  let weekdaySum = 0;
  let weekendIn = 0;
  let weekendTotal = 0;
  let weekendSum = 0;

  for (const l of logs) {
    if ((l.type !== 'glucose' && l.type !== 'sgv') || !(l.value > 0)) continue;
    const ts = getTs(l.timestamp);
    if (ts > now || now - ts > thirtyDaysMs) continue;

    const d = new Date(ts).getDay();
    const inRange = l.value >= targetMin && l.value <= targetMax;
    if (d === 0 || d === 6) {
      weekendTotal++;
      weekendSum += l.value;
      if (inRange) weekendIn++;
    } else {
      weekdayTotal++;
      weekdaySum += l.value;
      if (inRange) weekdayIn++;
    }
  }

  if (weekdayTotal < 12 || weekendTotal < 12) {
    return { available: false, weekdayTir: 0, weekendTir: 0, diffPct: 0, avgDiffMgDl: 0 };
  }

  const weekdayTir = Math.round((weekdayIn / weekdayTotal) * 100);
  const weekendTir = Math.round((weekendIn / weekendTotal) * 100);
  const diffPct = weekendTir - weekdayTir;
  const avgDiffMgDl = Math.round(weekendSum / weekendTotal - weekdaySum / weekdayTotal);

  if (Math.abs(diffPct) < 5 && Math.abs(avgDiffMgDl) < 10) {
    return { available: false, weekdayTir, weekendTir, diffPct, avgDiffMgDl };
  }

  return { available: true, weekdayTir, weekendTir, diffPct, avgDiffMgDl };
}

/**
 * 2. Wykrywa niepołączony wpis posiłku z ostatnich 2 godzin (bez powiązanego wpisu bolusa w oknie ±20 min).
 */
export function detectUnlinkedRecentMeal(
  logs: LogEntry[],
  now: number,
  isInsulinMode: boolean = true
): { found: boolean; carbs: number; timeLabel: string } {
  if (!isInsulinMode) return { found: false, carbs: 0, timeLabel: '' };
  const twoHoursMs = 2 * 60 * 60 * 1000;
  const twentyMinMs = 20 * 60 * 1000;

  const recentMeals = logs
    .filter((l) => {
      if (l.type !== 'meal' && l.type !== 'carbs') return false;
      if (l.linkedMeal) return false;
      const ts = getTs(l.eatenAt || l.timestamp);
      return ts <= now && now - ts <= twoHoursMs && Number(l.value || 0) >= 10;
    })
    .sort((a, b) => getTs(b.eatenAt || b.timestamp) - getTs(a.eatenAt || a.timestamp));

  if (recentMeals.length === 0) return { found: false, carbs: 0, timeLabel: '' };

  const boluses = logs.filter((l) => l.type === 'bolus' || (l.type as string) === 'insulin');
  for (const meal of recentMeals) {
    const mTs = getTs(meal.eatenAt || meal.timestamp);
    const hasNearbyBolus = boluses.some((b) => Math.abs(getTs(b.timestamp) - mTs) <= twentyMinMs);
    if (!hasNearbyBolus) {
      const d = new Date(mTs);
      const timeLabel = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      return { found: true, carbs: Math.round(Number(meal.value || 0)), timeLabel };
    }
  }
  return { found: false, carbs: 0, timeLabel: '' };
}

/**
 * 3. Kontekstowa wskazówka żywieniowa dobrana do ostatniego posiłku z 3h (zamiast losowych ciekawostek).
 */
export function computeContextualNutritionTip(
  logs: LogEntry[],
  now: number
): { available: boolean; kind: 'wbt' | 'low_fiber'; titlePl: string; titleEn: string; descPl: string; descEn: string } {
  const threeHoursMs = 3 * 60 * 60 * 1000;
  const recentMeals = logs
    .filter((l) => {
      if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
      const ts = getTs(l.eatenAt || l.timestamp);
      return ts <= now && now - ts <= threeHoursMs;
    })
    .sort((a, b) => getTs(b.eatenAt || b.timestamp) - getTs(a.eatenAt || a.timestamp));

  if (recentMeals.length === 0) {
    return { available: false, kind: 'wbt', titlePl: '', titleEn: '', descPl: '', descEn: '' };
  }

  const m: any = recentMeals[0].linkedMeal || recentMeals[0];
  const protein = Number(m.protein || 0);
  const fat = Number(m.fat || 0);
  const carbs = Number(m.carbs || recentMeals[0].value || 0);
  const fiber = Number(m.fiber || 0);
  const wbt = (protein * 4 + fat * 9) / 100;

  if (wbt >= 1.5) {
    return {
      available: true,
      kind: 'wbt',
      titlePl: 'Posiłek o dłuższym profilu wchłaniania (WBT)',
      titleEn: 'Meal with extended absorption profile (FPU)',
      descPl: 'Tłuszcz i białko spowalniają opróżnianie żołądka — późniejsze uwalnianie energii może trwać 4–6h.',
      descEn: 'Fat and protein slow gastric emptying — later energy release can span 4–6 hours.',
    };
  }

  if (carbs >= 25 && fiber < 2) {
    return {
      available: true,
      kind: 'low_fiber',
      titlePl: 'Szybsze wchłanianie (niski udział błonnika)',
      titleEn: 'Faster absorption profile (low fiber)',
      descPl: 'W kolejnym podobnym zestawie dodatek surowych warzyw przed posiłkiem naturalnie spowalnia pasaż.',
      descEn: 'Adding raw vegetables before a similar meal naturally slows gastric transit.',
    };
  }

  return { available: false, kind: 'wbt', titlePl: '', titleEn: '', descPl: '', descEn: '' };
}

/**
 * 4. Wykrywa powtarzający się kierunek zmian glikemii w obecnym oknie doby (±60 min) w ostatnich 7 dniach.
 */
export function detect7DayPattern(
  logs: LogEntry[],
  now: number
): { available: boolean; direction: 'rise' | 'drop'; daysMatched: number; avgDelta: number; hourLabel: string } {
  const nowDate = new Date(now);
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const todayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;

  const byDay = new Map<string, Array<{ ts: number; val: number }>>();
  for (const l of logs) {
    if ((l.type !== 'glucose' && l.type !== 'sgv') || !(l.value > 0)) continue;
    const ts = getTs(l.timestamp);
    if (ts > now || now - ts > sevenDaysMs) continue;
    const d = new Date(ts);
    const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (dk === todayKey) continue;
    const mins = d.getHours() * 60 + d.getMinutes();
    const diff = Math.abs(mins - nowMins);
    if (Math.min(diff, 1440 - diff) <= 60) {
      const arr = byDay.get(dk) || [];
      arr.push({ ts, val: l.value });
      byDay.set(dk, arr);
    }
  }

  let riseDays = 0;
  let dropDays = 0;
  let riseSum = 0;
  let dropSum = 0;

  for (const pts of byDay.values()) {
    if (pts.length < 2) continue;
    pts.sort((a, b) => a.ts - b.ts);
    if (pts[pts.length - 1].ts - pts[0].ts < 25 * 60_000) continue;
    const delta = pts[pts.length - 1].val - pts[0].val;
    if (delta >= 28) {
      riseDays++;
      riseSum += delta;
    } else if (delta <= -25) {
      dropDays++;
      dropSum += delta;
    }
  }

  const hh = String(nowDate.getHours()).padStart(2, '0');
  const mm = nowDate.getMinutes() >= 30 ? '30' : '00';
  const hourLabel = `${hh}:${mm}`;

  if (riseDays >= 4) {
    return { available: true, direction: 'rise', daysMatched: riseDays, avgDelta: Math.round(riseSum / riseDays), hourLabel };
  }
  if (dropDays >= 4) {
    return { available: true, direction: 'drop', daysMatched: dropDays, avgDelta: Math.round(dropSum / dropDays), hourLabel };
  }

  return { available: false, direction: 'rise', daysMatched: 0, avgDelta: 0, hourLabel };
}

/**
 * 5. Ocena zgodności dzisiejszych posiłków z aktywną dietą użytkownika.
 */
export function computeDietAlignmentSummary(
  logs: LogEntry[],
  now: number,
  activeDiet?: string | null
): { available: boolean; dietName: string; mealsCount: number; todayCarbs: number; scorePct: number } {
  if (!activeDiet) return { available: false, dietName: '', mealsCount: 0, todayCarbs: 0, scorePct: 0 };

  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const startMs = startOfDay.getTime();

  const todayMeals = logs.filter((l) => {
    if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
    const ts = getTs(l.eatenAt || l.timestamp);
    return ts >= startMs && ts <= now;
  });

  const displayDietName = getDietName(activeDiet) || activeDiet;
  if (todayMeals.length < 2) {
    return { available: false, dietName: displayDietName, mealsCount: todayMeals.length, todayCarbs: 0, scorePct: 0 };
  }

  let totalCarbs = 0;
  let alignedCount = 0;
  let evaluatedCount = 0;
  for (const m of todayMeals) {
    const src: any = m.linkedMeal || m;
    const carbs = Number(src.carbs ?? (m.type === 'meal' || m.type === 'carbs' ? m.value : 0) ?? 0);
    const protein = Number(src.protein || 0);
    const fat = Number(src.fat || 0);
    const fiber = Number(src.fiber || 0);
    const gi = typeof src.gi === 'number' ? src.gi : null;
    const mealName = String(src.name || src.description || (m as any).note || '').toLowerCase();
    const ts = getTs(m.eatenAt || m.timestamp);
    const hour = new Date(ts).getHours();
    const totalMacroKcal = carbs * 4 + protein * 4 + fat * 9;
    totalCarbs += carbs;

    if (activeDiet === 'keto') {
      evaluatedCount++;
      if (carbs <= 12) alignedCount++;
    } else if (activeDiet === 'low-carb') {
      evaluatedCount++;
      if (carbs <= 25) alignedCount++;
    } else if (activeDiet === 'low-gi') {
      if (gi !== null) {
        evaluatedCount++;
        if (gi <= 55) alignedCount++;
      } else {
        evaluatedCount++;
        if (carbs <= 25 || protein >= 10 || fiber >= 4) alignedCount++;
      }
    } else if (activeDiet === 'plate') {
      evaluatedCount++;
      if (totalMacroKcal > 0) {
        const carbPct = (carbs * 4) / totalMacroKcal;
        const proteinPct = (protein * 4) / totalMacroKcal;
        if (carbPct <= 0.5 && (proteinPct >= 0.12 || fiber >= 3)) alignedCount++;
      } else if (carbs <= 45) {
        alignedCount++;
      }
    } else if (activeDiet === 'dash') {
      evaluatedCount++;
      const fatPct = totalMacroKcal > 0 ? (fat * 9) / totalMacroKcal : 0;
      if (fatPct <= 0.35 && (fiber >= 3 || protein >= 8 || carbs <= 50)) alignedCount++;
    } else if (activeDiet === 'if') {
      evaluatedCount++;
      // Check against default IF eating window (10:00 - 18:00), or saved state if available
      let startHour = 10;
      let endHour = 18;
      try {
        const saved = localStorage.getItem('glikocontrol_if_state');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (typeof parsed.startHour === 'number') {
            startHour = parsed.startHour;
            endHour = (startHour + 8) % 24;
          }
        }
      } catch {}
      const inWindow = startHour < endHour ? hour >= startHour && hour < endHour : hour >= startHour || hour < endHour;
      if (inWindow) alignedCount++;
    } else if (activeDiet === 'gluten') {
      evaluatedCount++;
      if (!hasLikelyGluten(mealName)) alignedCount++;
    } else {
      evaluatedCount++;
      alignedCount++;
    }
  }

  const scorePct = evaluatedCount > 0 ? Math.round((alignedCount / evaluatedCount) * 100) : 0;
  return {
    available: true,
    dietName: displayDietName,
    mealsCount: todayMeals.length,
    todayCarbs: Math.round(totalCarbs),
    scorePct,
  };
}

/**
 * 6. W trybie penów liczy wpisy od ostatniej zmiany igły i przypomina o jej wymianie (>= 4 wpisy).
 */
export function detectPenNeedleUsage(
  logs: LogEntry[],
  now: number,
  treatmentMode?: string
): { due: boolean; shotsSinceChange: number } {
  if (treatmentMode !== 'pen') return { due: false, shotsSinceChange: 0 };
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  const lastNeedleTs = logs
    .filter((l) => {
      if (l.type !== 'site_change') return false;
      const n = (l.notes || '').toLowerCase();
      return n.includes('igł') || n.includes('needle');
    })
    .map((l) => getTs(l.timestamp))
    .filter((ts) => ts <= now)
    .sort((a, b) => b - a)[0] || (now - sevenDaysMs);

  const shotsSinceChange = logs.filter((l) => {
    if (l.type !== 'bolus' && (l.type as string) !== 'insulin') return false;
    const ts = getTs(l.timestamp);
    return ts > lastNeedleTs && ts <= now;
  }).length;

  return { due: shotsSinceChange >= 4, shotsSinceChange };
}

/**
 * 2 (nowy). Dzieli ostatnie 14 dni na 4 bloki doby (noc, poranek, popołudnie, wieczór)
 * i znajduje najstabilniejszy oraz najbardziej zmienny blok, jeśli różnica TIR >= 10%.
 */
export function computeTimeOfDayStability(
  logs: LogEntry[],
  now: number,
  targetMin: number = 70,
  targetMax: number = 180
): {
  available: boolean;
  bestKey: 'night' | 'morning' | 'afternoon' | 'evening';
  bestTir: number;
  worstKey: 'night' | 'morning' | 'afternoon' | 'evening';
  worstTir: number;
} {
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const buckets: Record<'night' | 'morning' | 'afternoon' | 'evening', { inRange: number; total: number }> = {
    night: { inRange: 0, total: 0 },
    morning: { inRange: 0, total: 0 },
    afternoon: { inRange: 0, total: 0 },
    evening: { inRange: 0, total: 0 },
  };

  for (const l of logs) {
    if ((l.type !== 'glucose' && l.type !== 'sgv') || !(l.value > 0)) continue;
    const ts = getTs(l.timestamp);
    if (ts > now || now - ts > fourteenDaysMs) continue;
    const h = new Date(ts).getHours();
    const key = h < 6 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
    buckets[key].total++;
    if (l.value >= targetMin && l.value <= targetMax) buckets[key].inRange++;
  }

  const valid = (Object.keys(buckets) as Array<'night' | 'morning' | 'afternoon' | 'evening'>)
    .filter((k) => buckets[k].total >= 8)
    .map((k) => ({ key: k, tir: Math.round((buckets[k].inRange / buckets[k].total) * 100) }));

  if (valid.length < 2) {
    return { available: false, bestKey: 'morning', bestTir: 0, worstKey: 'evening', worstTir: 0 };
  }

  valid.sort((a, b) => b.tir - a.tir);
  const best = valid[0];
  const worst = valid[valid.length - 1];
  if (best.tir - worst.tir < 10) {
    return { available: false, bestKey: best.key, bestTir: best.tir, worstKey: worst.key, worstTir: worst.tir };
  }

  return {
    available: true,
    bestKey: best.key,
    bestTir: best.tir,
    worstKey: worst.key,
    worstTir: worst.tir,
  };
}

/**
 * 4 (nowy). Uczy się typowych dni tygodnia i godzin treningów (activity) z ostatnich 30 dni.
 * Jeśli dziś w oknie [teraz, +90 min] zwykle był trening (>=2 razy) i dziś jeszcze go nie zapisano, przypomina.
 */
export function detectUpcomingTrainingHabit(
  logs: LogEntry[],
  now: number
): { upcoming: boolean; typicalHourLabel: string; sampleCount: number } {
  const nowDate = new Date(now);
  const todayDow = nowDate.getDay();
  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();
  const todayKey = `${nowDate.getFullYear()}-${nowDate.getMonth()}-${nowDate.getDate()}`;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  let hasActivityToday = false;
  const matchedDays = new Set<string>();
  let minsSum = 0;

  for (const l of logs) {
    if (l.type !== 'activity') continue;
    // GlikoTrening zapisuje osobny wpis startu i końca — zliczamy tylko sesję, nie oba końce
    if ((l as any).isCompleted === true && (l as any).source === 'glikotrening') continue;
    const ts = getTs(l.timestamp);
    if (ts > now || now - ts > thirtyDaysMs) continue;
    const d = new Date(ts);
    const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    if (dk === todayKey) {
      hasActivityToday = true;
      continue;
    }
    if (d.getDay() !== todayDow) continue;
    const mins = d.getHours() * 60 + d.getMinutes();
    if (mins >= nowMins - 15 && mins <= nowMins + 90 && !matchedDays.has(dk)) {
      matchedDays.add(dk);
      minsSum += mins;
    }
  }

  const matchCount = matchedDays.size;
  if (hasActivityToday || matchCount < 2) {
    return { upcoming: false, typicalHourLabel: '', sampleCount: matchCount };
  }

  const avgMins = Math.round(minsSum / matchCount) % 1440;
  const hh = String(Math.floor(avgMins / 60)).padStart(2, '0');
  const mm = String(Math.floor(avgMins % 60)).padStart(2, '0');
  return { upcoming: true, typicalHourLabel: `${hh}:${mm}`, sampleCount: matchCount };
}

/**
 * 3 (seria stabilności). Zlicza kolejne zakończone dni wstecz (od wczoraj),
 * w których każdy dzień miał >=12 odczytów, brak głębokich spadków (<60 mg/dL) oraz TIR >=70%.
 */
export function computeStabilityStreak(
  logs: LogEntry[],
  now: number,
  targetMin: number = 70,
  targetMax: number = 180
): { available: boolean; streakDays: number; avgTir: number } {
  const lowFloor = Math.min(60, targetMin - 10);
  const byDay = new Map<string, number[]>();

  for (const l of logs) {
    if ((l.type !== 'glucose' && l.type !== 'sgv') || !(l.value > 0)) continue;
    const ts = getTs(l.timestamp);
    if (ts > now) continue;
    const d = new Date(ts);
    const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const arr = byDay.get(dk) || [];
    arr.push(l.value);
    byDay.set(dk, arr);
  }

  let streakDays = 0;
  let tirSum = 0;
  const dayMs = 24 * 60 * 60 * 1000;

  for (let offset = 1; offset <= 14; offset++) {
    const d = new Date(now - offset * dayMs);
    const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const vals = byDay.get(dk);
    if (!vals || vals.length < 12) break;

    const hasDeepLow = vals.some((v) => v < lowFloor);
    const inRange = vals.filter((v) => v >= targetMin && v <= targetMax).length;
    const tir = Math.round((inRange / vals.length) * 100);

    if (hasDeepLow || tir < 70) break;
    streakDays++;
    tirSum += tir;
  }

  if (streakDays < 3) {
    return { available: false, streakDays, avgTir: 0 };
  }

  return {
    available: true,
    streakDays,
    avgTir: Math.round(tirSum / streakDays),
  };
}

/**
 * Wykrywa przesunięcie rytmu dnia (ostatnie 7 dni vs poprzednie 21 dni) na podstawie pory pierwszego posiłku dnia (04:00–14:00).
 */
export function detectScheduleDrift(
  logs: LogEntry[],
  now: number
): { shifted: boolean; shiftMinutes: number; direction: 'later' | 'earlier' } {
  const dayMs = 24 * 60 * 60 * 1000;
  const sevenAgo = now - 7 * dayMs;
  const twentyEightAgo = now - 28 * dayMs;

  const firstMealByDay = new Map<string, { mins: number; isRecent: boolean }>();

  for (const l of logs) {
    if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) continue;
    if (l.type === 'carbs' && !l.linkedMeal && Number(l.value || 0) < 12) continue;
    const ts = getTs(l.eatenAt || l.timestamp);
    if (ts > now || ts < twentyEightAgo) continue;
    const d = new Date(ts);
    const mins = d.getHours() * 60 + d.getMinutes();
    if (mins < 4 * 60 || mins > 16 * 60) continue;
    const dk = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const existing = firstMealByDay.get(dk);
    if (!existing || mins < existing.mins) {
      firstMealByDay.set(dk, { mins, isRecent: ts >= sevenAgo });
    }
  }

  let recentSum = 0;
  let recentCount = 0;
  let prevSum = 0;
  let prevCount = 0;

  for (const entry of firstMealByDay.values()) {
    if (entry.isRecent) {
      recentSum += entry.mins;
      recentCount++;
    } else {
      prevSum += entry.mins;
      prevCount++;
    }
  }

  if (recentCount < 4 || prevCount < 6) {
    return { shifted: false, shiftMinutes: 0, direction: 'later' };
  }

  const diff = Math.round(recentSum / recentCount - prevSum / prevCount);
  if (Math.abs(diff) < 60) {
    return { shifted: false, shiftMinutes: diff, direction: diff >= 0 ? 'later' : 'earlier' };
  }

  return {
    shifted: true,
    shiftMinutes: Math.abs(diff),
    direction: diff > 0 ? 'later' : 'earlier',
  };
}

/**
 * Porównuje czas w zakresie (TIR) z ostatnich 7 dni względem poprzednich 7 dni.
 */
export function computeWeeklyComparison(
  logs: LogEntry[],
  now: number,
  targetMin: number = 70,
  targetMax: number = 180
): { available: boolean; thisWeekTir: number; prevWeekTir: number; diffPct: number } {
  const dayMs = 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * dayMs;
  const fourteenDaysAgo = now - 14 * dayMs;

  let thisIn = 0;
  let thisTotal = 0;
  let prevIn = 0;
  let prevTotal = 0;

  for (const l of logs) {
    if ((l.type !== 'glucose' && l.type !== 'sgv') || !l.value || l.value <= 0) continue;
    const ts = getTs(l.timestamp);
    if (ts > now || ts < fourteenDaysAgo) continue;
    const isIn = l.value >= targetMin && l.value <= targetMax;
    if (ts >= sevenDaysAgo) {
      thisTotal++;
      if (isIn) thisIn++;
    } else {
      prevTotal++;
      if (isIn) prevIn++;
    }
  }

  if (thisTotal < 20 || prevTotal < 20) {
    return { available: false, thisWeekTir: 0, prevWeekTir: 0, diffPct: 0 };
  }

  const thisWeekTir = Math.round((thisIn / thisTotal) * 100);
  const prevWeekTir = Math.round((prevIn / prevTotal) * 100);
  return {
    available: true,
    thisWeekTir,
    prevWeekTir,
    diffPct: thisWeekTir - prevWeekTir,
  };
}

export function loadCachedGlikoSenseForecast(): CureForecastInput | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const saved = localStorage.getItem('glikosense_cure_forecast');
    return saved ? (JSON.parse(saved) as CureForecastInput) : null;
  } catch {
    return null;
  }
}

export function loadCachedNutriProfile(): CureNutriProfileInput | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const saved = localStorage.getItem('glikosense_nutri_profile');
    return saved ? (JSON.parse(saved) as CureNutriProfileInput) : null;
  } catch {
    return null;
  }
}

export interface CureActivePatterns {
  dawn: boolean;
  somogyi: boolean;
  pizza: boolean;
  exercise: boolean;
  weekend: boolean;
  stress: boolean;
}

export function loadCachedGlikoSenseRules(now: number = Date.now()): CureActivePatterns {
  const empty: CureActivePatterns = {
    dawn: false,
    somogyi: false,
    pizza: false,
    exercise: false,
    weekend: false,
    stress: false,
  };
  try {
    if (typeof localStorage === 'undefined') return empty;
    const raw = localStorage.getItem('glikosense_medical_rules');
    if (!raw) return empty;
    const rules = JSON.parse(raw) || {};
    const meta = rules.patternMeta || {};
    const ttlMs = 14 * 24 * 60 * 60 * 1000;
    const isFresh = (key: string) => {
      const lastSeenAt = meta[key]?.lastSeenAt;
      if (!lastSeenAt) return true;
      return now - lastSeenAt <= ttlMs;
    };
    return {
      dawn: Boolean(rules.dawnPhenomenonEnabled) && isFresh('dawn'),
      somogyi: Boolean(rules.somogyiEnabled) && isFresh('somogyi'),
      pizza: Number(rules.pizzaEffectMultiplier) > 1.0 && isFresh('pizza'),
      exercise: Boolean(rules.delayedExerciseEnabled) && isFresh('exercise'),
      weekend: Boolean(rules.weekendInertiaEnabled) && isFresh('weekend'),
      stress: Boolean(rules.stressSensitivityEnabled) && isFresh('stress'),
    };
  } catch {
    return empty;
  }
}

export function findMatchingNutriMeal(
  mealName: string | undefined,
  nutriProfile?: CureNutriProfileInput | null
): CureNutriMealSummary | null {
  if (!mealName || !nutriProfile) return null;
  const query = mealName.trim().toLowerCase();
  if (!query) return null;
  const pool =
    nutriProfile.allMeals && nutriProfile.allMeals.length > 0
      ? nutriProfile.allMeals
      : [...(nutriProfile.goldenMeals || []), ...(nutriProfile.trickyMeals || [])];

  // Bramka wiarygodności: wymagamy co najmniej 2 powtórzeń dania w profilu GlikoSense
  const reliable = pool.filter((m) => typeof m.count === 'number' && m.count >= 2 && m.name);
  const exact = reliable.find((m) => m.name.trim().toLowerCase() === query);
  if (exact) return exact;
  return (
    reliable.find((m) => {
      const candidate = m.name.trim().toLowerCase();
      return candidate.includes(query) || query.includes(candidate);
    }) || null
  );
}

/**
 * Główny silnik kontekstowy Cure: wybiera i punktuje (z adaptacyjnymi wagami)
 * najważniejszy wgląd na dany moment, w 100% zgodny z MDR/SaMD.
 */
export function computeCureFocus(input: CureFocusInput): CureFocusResult {
  return computeCureFocusList(input, 1)[0];
}

/**
 * Zwraca do `limit` najważniejszych, nie-wyciszonych obserwacji Cure posortowanych po wadze.
 */
export function computeCureFocusList(input: CureFocusInput, limit: number = 4): CureFocusResult[] {
  const {
    logs,
    settings,
    currentGlucose = null,
    trendText = '→',
    iob,
    cob,
    now = Date.now(),
    lang = 'pl',
    sensorRemainingMs = null,
    infusionRemainingMs = null,
    skipEquipmentAlert = false,
    weights = {},
    snoozedModes,
    lastStatsVisitMs = null,
  } = input;

  const isEn = lang === 'en';
  const targetMin = settings?.targetMin || 70;
  const targetMax = settings?.targetMax || 180;
  const iobLabel = `${Math.max(0, iob).toFixed(1)} ${isEn ? 'U' : 'j.'}`;
  const cobLabel = `${Math.max(0, Math.round(cob))} g`;
  const glucoseLabel =
    currentGlucose && currentGlucose > 0
      ? `${Math.round(currentGlucose)} mg/dL ${trendText}`
      : '—';

  const bucket = getCureTimeBucket(now);
  const bucketWeights = loadCureBucketWeights();
  const snoozedSet = new Set<CureFocusMode>(
    Array.isArray(snoozedModes) ? snoozedModes : loadSnoozedCureModes(now)
  );

  const weightOf = (mode: CureFocusMode) => {
    const base = typeof weights[mode] === 'number' ? (weights[mode] as number) : 1.0;
    const bVal = typeof bucketWeights[`${mode}@${bucket}`] === 'number' ? bucketWeights[`${mode}@${bucket}`] : 1.0;
    return base * bVal;
  };

  const candidates: Array<{ score: number; result: CureFocusResult }> = [];

  // 1. Sprzęt (tylko jeśli nie jest wyłączony przez AtAGlance)
  if (!skipEquipmentAlert) {
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    const infusionUrgent = infusionRemainingMs !== null && infusionRemainingMs <= twelveHoursMs;
    const sensorUrgent = sensorRemainingMs !== null && sensorRemainingMs <= twelveHoursMs;

    if (infusionUrgent || sensorUrgent) {
      const targetMs = infusionUrgent ? (infusionRemainingMs as number) : (sensorRemainingMs as number);
      const isExpired = targetMs <= 0;
      const hoursLeft = Math.max(1, Math.ceil(Math.abs(targetMs) / 3600000));
      const devicePl = infusionUrgent ? 'wkłucia' : 'sensora';
      const deviceEn = infusionUrgent ? 'infusion set' : 'sensor';

      candidates.push({
        score: (isExpired ? 120 : 100) * weightOf('equipment'),
        result: {
          mode: 'equipment',
          priority: 'attention',
          badge: isEn ? 'CURE • EQUIPMENT' : 'CURE • SPRZĘT',
          title: isExpired
            ? isEn
              ? `Planned ${deviceEn} change time reached`
              : `Minął zaplanowany czas wymiany ${devicePl}`
            : isEn
              ? `Upcoming ${deviceEn} change (~${hoursLeft}h)`
              : `Zbliża się wymiana ${devicePl} (~${hoursLeft}h)`,
          subtitle: isEn
            ? 'Check your equipment tab and log the replacement when ready.'
            : 'Sprawdź zakładkę Osprzęt i zarejestruj wymianę w dzienniku.',
          chips: [
            { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'neutral' },
            { label: 'IOB', value: iobLabel, tone: 'sky' },
          ],
          actionLabel: isEn ? 'Open Equipment' : 'Otwórz Osprzęt',
          actionTab: 'profile:devices',
        },
      });
    }
  }

  // 2. Po aktywności fizycznej (ostatnie 3h)
  const threeHoursMs = 3 * 60 * 60 * 1000;
  const latestTraining = logs
    .filter((l) => l.type === 'activity')
    .sort((a, b) => getTs(b.timestamp) - getTs(a.timestamp))[0];

  if (latestTraining) {
    const elapsedMs = now - getTs(latestTraining.timestamp);
    if (elapsedMs >= 0 && elapsedMs <= threeHoursMs) {
      const minsAgo = Math.max(1, Math.round(elapsedMs / 60000));
      const timeAgoLabel =
        minsAgo >= 60 ? `${Math.floor(minsAgo / 60)}h ${minsAgo % 60}m` : `${minsAgo} min`;

      candidates.push({
        score: 90 * weightOf('post_training'),
        result: {
          mode: 'post_training',
          priority: 'normal',
          badge: isEn ? 'CURE • AFTER ACTIVITY' : 'CURE • PO AKTYWNOŚCI',
          title: isEn ? `Activity logged ${timeAgoLabel} ago` : `Aktywność zapisana ${timeAgoLabel} temu`,
          subtitle: isEn
            ? 'Keep an eye on telemetry trends and active insulin after movement.'
            : 'Zwróć uwagę na bieżący trend odczytów oraz aktywną insulinę po wysiłku.',
          chips: [
            { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'emerald' },
            { label: 'IOB', value: iobLabel, tone: 'sky' },
            { label: 'COB', value: cobLabel, tone: 'amber' },
          ],
          actionLabel: isEn ? 'Add snack / meal' : 'Dodaj posiłek',
          actionTab: 'meal-plate',
        },
      });
    }
  }

  // 3. Wieczorne podsumowanie przed snem (21:00 - 01:00)
  const hour = new Date(now).getHours();
  if (hour >= 21 || hour < 1) {
    const recentWbtMeal = logs.some((l) => {
      if (l.type !== 'meal' && l.type !== 'carbs' && !l.linkedMeal) return false;
      const ts = getTs(l.eatenAt || l.timestamp);
      if (now - ts > 3.5 * 60 * 60 * 1000 || ts > now) return false;
      const src: any = l.linkedMeal ? l.linkedMeal : l;
      const wbt = ((Number(src.protein) || 0) * 4 + (Number(src.fat) || 0) * 9) / 100;
      return wbt >= 1.5;
    });

    candidates.push({
      score: 80 * weightOf('bedtime'),
      result: {
        mode: 'bedtime',
        priority: 'normal',
        badge: isEn ? 'CURE • BEDTIME SUMMARY' : 'CURE • PRZED SNEM',
        title: isEn ? 'Evening telemetry snapshot' : 'Wieczorne podsumowanie danych',
        subtitle: recentWbtMeal
          ? isEn
            ? 'A higher fat/protein meal was logged within the last 3.5h (longer absorption window).'
            : 'W ostatnich 3.5h zapisano posiłek z wyższym udziałem białka/tłuszczu (dłuższe wchłanianie).'
          : isEn
            ? 'Key active values gathered in one place before rest.'
            : 'Najważniejsze aktywne wartości zebrane w jednym miejscu przed snem.',
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'emerald' },
          { label: 'IOB', value: iobLabel, tone: 'sky' },
          { label: 'COB', value: cobLabel, tone: cob > 0 ? 'amber' : 'neutral' },
        ],
        actionLabel: isEn ? 'Nightstand Clock' : 'Nocny Stolik',
        actionTab: 'bedside-clock',
      },
    });
  }

  // 4. Poranny przegląd nocy („na czczo”)
  const morningNight = computeMorningNightSummary(logs, now, targetMin, targetMax);
  if (morningNight.available) {
    candidates.push({
      score: 75 * weightOf('morning_night'),
      result: {
        mode: 'morning_night',
        priority: 'normal',
        badge: isEn ? 'CURE • NIGHT SUMMARY' : 'CURE • PODSUMOWANIE NOCY',
        title: isEn
          ? `Night in range: ${morningNight.tirPct}% (${morningNight.minBg}–${morningNight.maxBg} mg/dL)`
          : `Noc w zakresie: ${morningNight.tirPct}% (${morningNight.minBg}–${morningNight.maxBg} mg/dL)`,
        subtitle: isEn
          ? `Fasting morning summary based on ${morningNight.samples} nighttime readings.`
          : `Poranny przegląd na czczo na podstawie ${morningNight.samples} odczytów z nocy.`,
        chips: [
          { label: isEn ? 'Night TIR' : 'Nocny TIR', value: `${morningNight.tirPct}%`, tone: morningNight.tirPct >= 70 ? 'emerald' : 'amber' },
          { label: 'IOB', value: iobLabel, tone: 'sky' },
        ],
        actionLabel: isEn ? 'Open Meal Plate' : 'Otwórz Talerz',
        actionTab: 'meal-plate',
      },
    });
  }

  // 5. Wyuczone powtarzalne danie / rytm dnia (14 dni) + brakujące okno posiłku (bez duplikatu)
  const habit = detectLearnedMealHabit(logs, now);
  const missingMeal = detectMissingMealWindow(logs, now);
  if (habit.matched && !(missingMeal.missing && !habit.topMealName)) {
    const habitNutri = findMatchingNutriMeal(habit.topMealName, input.nutriProfile);
    const habitChips: CureMetricChip[] = [
      { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'neutral' },
      { label: 'IOB', value: iobLabel, tone: 'sky' },
      { label: 'COB', value: cobLabel, tone: 'neutral' },
    ];
    if (habitNutri) {
      habitChips.push({
        label: isEn ? 'Stability' : 'Stabilność',
        value: `${Math.round(habitNutri.toleranceScore)}/100`,
        tone: habitNutri.category === 'golden' ? 'emerald' : habitNutri.category === 'tricky' ? 'amber' : 'sky',
      });
    }
    candidates.push({
      score: (habit.topMealName ? 74 : 68) * weightOf('meal_habit'),
      result: {
        mode: 'meal_habit',
        priority: 'normal',
        badge: isEn ? 'CURE • LEARNED RHYTHM' : 'CURE • TWÓJ RYTM DNIA',
        title: habit.topMealName
          ? isEn
            ? `Usually around ${habit.typicalHourLabel}: ${habit.topMealName}`
            : `Zwykle ok. ${habit.typicalHourLabel} wybierasz: ${habit.topMealName}`
          : isEn
            ? `Usual meal window around ${habit.typicalHourLabel}`
            : `Zwykle o tej porze (~${habit.typicalHourLabel}) zapisujesz posiłek`,
        subtitle: habitNutri
          ? isEn
            ? `${habit.sampleCount}× in the last 14 days • GlikoSense stability: ${Math.round(habitNutri.toleranceScore)}/100 (${habitNutri.count} logs).`
            : `${habit.sampleCount}× w ostatnich 14 dniach • stabilność GlikoSense: ${Math.round(habitNutri.toleranceScore)}/100 (${habitNutri.count} wpisów).`
          : isEn
            ? `Logged ${habit.sampleCount}× around this time in the last 14 days.`
            : `Zapisywano ${habit.sampleCount}× o tej porze w ostatnich 14 dniach.`,
        chips: habitChips,
        actionLabel: isEn ? 'Log like before' : 'Otwórz Talerz',
        actionTab: 'meal-plate',
      },
    });
  }

  // 6. Porównanie tydzień do tygodnia (gdy jest wyraźna zmiana >= 3% lub w spokojnym momencie)
  const weekly = computeWeeklyComparison(logs, now, targetMin, targetMax);
  if (weekly.available && Math.abs(weekly.diffPct) >= 3) {
    const sign = weekly.diffPct > 0 ? '+' : '';
    candidates.push({
      score: 58 * weightOf('weekly_trend'),
      result: {
        mode: 'weekly_trend',
        priority: 'normal',
        badge: isEn ? 'CURE • 7D VS PREV 7D' : 'CURE • TYDZIEŃ DO TYGODNIA',
        title: isEn
          ? `7-day TIR: ${weekly.thisWeekTir}% (${sign}${weekly.diffPct}% vs last week)`
          : `TIR z 7 dni: ${weekly.thisWeekTir}% (${sign}${weekly.diffPct}% względem poprzedniego)`,
        subtitle: isEn
          ? 'Automatic comparison of your last 7 days against the prior week.'
          : 'Automatyczne porównanie ostatnich 7 dni z poprzednim tygodniem.',
        chips: [
          { label: isEn ? 'This week' : 'Ten tydzień', value: `${weekly.thisWeekTir}%`, tone: weekly.diffPct >= 0 ? 'emerald' : 'amber' },
          { label: isEn ? 'Prev week' : 'Poprzedni', value: `${weekly.prevWeekTir}%`, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 7. Okresowy przegląd 14 dni (gdy dawno nie otwierano statystyk)
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  // 7a. Krótkie podsumowanie tygodnia (niedziela wieczór / poniedziałek rano)
  const nowDate = new Date(now);
  const dow = nowDate.getDay();
  const hourNow = nowDate.getHours();
  const isWeeklyRecapWindow = (dow === 0 && hourNow >= 18) || (dow === 1 && hourNow < 12);
  if (isWeeklyRecapWindow) {
    const cutoff7d = now - sevenDaysMs;
    const minTarget = settings?.targetMin ?? 70;
    const maxTarget = settings?.targetMax ?? 180;
    let gTotal = 0;
    let gInRange = 0;
    let mealCount = 0;
    let eqChanges = 0;
    for (const l of logs) {
      const ts = getTs(l.timestamp);
      if (!ts || ts < cutoff7d || ts > now) continue;
      if ((l.type === 'glucose' || (l.type as any) === 'sgv') && typeof l.value === 'number' && l.value > 0) {
        gTotal += 1;
        if (l.value >= minTarget && l.value <= maxTarget) gInRange += 1;
      } else if (l.type === 'meal' || l.linkedMeal) {
        mealCount += 1;
      } else if (l.type === 'site_change' || l.type === 'sensor_change') {
        eqChanges += 1;
      }
    }
    if (gTotal >= 12) {
      const tir7d = Math.round((gInRange / gTotal) * 100);
      candidates.push({
        score: 76 * weightOf('weekly_summary'),
        result: {
          mode: 'weekly_summary',
          priority: 'normal',
          badge: isEn ? 'CURE • WEEKLY SUMMARY' : 'CURE • PODSUMOWANIE TYGODNIA',
          title: isEn ? 'Last 7 days overview' : 'Bilans ostatnich 7 dni',
          subtitle: isEn
            ? 'Quick recap of your weekly entries. Open Statistics or AGP Report for the full breakdown.'
            : 'Szybkie podsumowanie wpisów z tygodnia. Pełny rozkład znajdziesz w Statystykach i Raporcie AGP.',
          chips: [
            { label: 'TIR 7d', value: `${tir7d}%`, tone: tir7d >= 70 ? 'emerald' : 'amber' },
            { label: isEn ? 'Meals' : 'Posiłki', value: String(mealCount), tone: 'sky' },
            { label: isEn ? 'Changes' : 'Wymiany', value: String(eqChanges), tone: 'neutral' },
          ],
          actionLabel: isEn ? 'Open Statistics' : 'Zobacz Statystyki',
          actionTab: 'statistics',
        },
      });
    }
  }
  if (logs.length >= 30 && (!lastStatsVisitMs || now - lastStatsVisitMs >= sevenDaysMs)) {
    candidates.push({
      score: 48 * weightOf('review_14d'),
      result: {
        mode: 'review_14d',
        priority: 'normal',
        badge: isEn ? 'CURE • 14D REVIEW' : 'CURE • PRZEGLĄD DANYCH',
        title: isEn ? '14-day summary is ready' : 'Podsumowanie 14 dni jest gotowe',
        subtitle: isEn
          ? 'Useful to review before a visit or to track your recent patterns.'
          : 'Warto zajrzeć przed wizytą lub żeby zobaczyć swoje ostatnie trendy.',
        chips: [
          { label: 'IOB', value: iobLabel, tone: 'sky' },
          { label: 'COB', value: cobLabel, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'View Statistics' : 'Zobacz Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 8. Pamięć efektu powtarzalnych posiłków (ostatnie 2h + historia 30 dni + spójność z GlikoSense)
  const mealEffect = computeMealHistoryEffect(logs, now);
  if (mealEffect.available) {
    const sign = mealEffect.avgPeakDelta >= 0 ? '+' : '';
    const effectNutri = findMatchingNutriMeal(mealEffect.mealName, input.nutriProfile);
    const isTrickyMeal = effectNutri ? effectNutri.category === 'tricky' || effectNutri.toleranceScore < 65 : false;
    const effectChips: CureMetricChip[] = [
      { label: isEn ? 'Peak time' : 'Czas szczytu', value: `~${mealEffect.avgPeakMinutes} min`, tone: 'sky' },
      { label: isEn ? 'Avg delta' : 'Śr. zmiana', value: `${sign}${mealEffect.avgPeakDelta} mg/dL`, tone: mealEffect.avgPeakDelta > 60 ? 'amber' : 'emerald' },
    ];
    if (effectNutri) {
      effectChips.push({
        label: isEn ? 'Stability' : 'Stabilność',
        value: `${Math.round(effectNutri.toleranceScore)}/100`,
        tone: effectNutri.category === 'golden' ? 'emerald' : effectNutri.category === 'tricky' ? 'amber' : 'sky',
      });
    }
    candidates.push({
      score: (isTrickyMeal ? 84 : 76) * weightOf('meal_history_effect'),
      result: {
        mode: 'meal_history_effect',
        priority: isTrickyMeal ? 'attention' : 'normal',
        badge: isEn ? 'CURE • MEAL MEMORY' : 'CURE • PAMIĘĆ POSIŁKU',
        title: pickVariant(
          isEn
            ? [
                `After "${mealEffect.mealName}": avg peak ~${mealEffect.avgPeakMinutes} min (${sign}${mealEffect.avgPeakDelta} mg/dL)`,
                `30-day pattern for "${mealEffect.mealName}": ${sign}${mealEffect.avgPeakDelta} mg/dL`,
                `Meal telemetry "${mealEffect.mealName}": peak around ~${mealEffect.avgPeakMinutes} min`,
              ]
            : [
                `Po „${mealEffect.mealName}”: szczyt średnio po ~${mealEffect.avgPeakMinutes} min (${sign}${mealEffect.avgPeakDelta} mg/dL)`,
                `Zapis z 30 dni dla „${mealEffect.mealName}”: średnio ${sign}${mealEffect.avgPeakDelta} mg/dL`,
                `Profil posiłku „${mealEffect.mealName}”: maksimum po ok. ${mealEffect.avgPeakMinutes} min`,
              ],
          now,
          8
        ),
        subtitle: effectNutri
          ? isEn
            ? `From ${mealEffect.samples} logs in 30 days • GlikoSense stability: ${Math.round(effectNutri.toleranceScore)}/100.`
            : `Statystyka z ${mealEffect.samples} wpisów z 30 dni • stabilność GlikoSense: ${Math.round(effectNutri.toleranceScore)}/100.`
          : isEn
            ? `Observed across ${mealEffect.samples} previous logs of this meal in the last 30 days.`
            : `Statystyka z ${mealEffect.samples} wcześniejszych wpisów tego posiłku z ostatnich 30 dni.`,
        chips: effectChips,
        actionLabel: isEn ? 'Open Chart' : 'Zobacz Wykres',
        actionTab: 'chart',
      },
    });
  }

  // 9. Wykrywanie brakującego wpisu w typowym oknie posiłku (14 dni) — tylko gdy nie dubluje karty meal_habit z nazwą dania
  if (missingMeal.missing && !(habit.matched && habit.topMealName)) {
    candidates.push({
      score: 72 * weightOf('missing_meal_window'),
      result: {
        mode: 'missing_meal_window',
        priority: 'normal',
        badge: isEn ? 'CURE • MEAL WINDOW' : 'CURE • OKNO POSIŁKU',
        title: pickVariant(
          isEn
            ? [
                `Usually around ${missingMeal.typicalHourLabel} you log a meal`,
                `Typical meal window around ${missingMeal.typicalHourLabel}`,
                `Recent days show a meal entry near ${missingMeal.typicalHourLabel}`,
              ]
            : [
                `Zwykle ok. ${missingMeal.typicalHourLabel} zapisujesz posiłek`,
                `Typowe okno posiłku w okolicach ${missingMeal.typicalHourLabel}`,
                `W ostatnich dniach o ${missingMeal.typicalHourLabel} pojawiał się wpis posiłku`,
              ],
          now,
          9
        ),
        subtitle: isEn
          ? `No meal entry recorded today yet (${missingMeal.sampleDays}× in the last 14 days).`
          : `Dzisiaj brak jeszcze wpisu o tej porze (${missingMeal.sampleDays}× w ostatnich 14 dniach).`,
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'neutral' },
          { label: 'COB', value: cobLabel, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Meal Plate' : 'Uzupełnij w Talerzu',
        actionTab: 'meal-plate',
      },
    });
  }

  // 10. Rytm tygodnia: dni robocze vs weekend (aktywne w sobotę i niedzielę)
  const weekendRhythm = computeWeekendVsWeekdayComparison(logs, now, targetMin, targetMax);
  if (weekendRhythm.available) {
    const sign = weekendRhythm.diffPct > 0 ? '+' : '';
    candidates.push({
      score: 62 * weightOf('weekend_rhythm'),
      result: {
        mode: 'weekend_rhythm',
        priority: 'normal',
        badge: isEn ? 'CURE • WEEKEND RHYTHM' : 'CURE • RYTM WEEKENDU',
        title: isEn
          ? `Weekends vs weekdays: ${sign}${weekendRhythm.diffPct}% TIR`
          : `Weekendy vs dni robocze: ${sign}${weekendRhythm.diffPct}% czasu w zakresie`,
        subtitle: isEn
          ? `30-day telemetry comparison: weekdays ${weekendRhythm.weekdayTir}% vs weekends ${weekendRhythm.weekendTir}%.`
          : `Porównanie z 30 dni: dni robocze ${weekendRhythm.weekdayTir}% vs weekendy ${weekendRhythm.weekendTir}%.`,
        chips: [
          { label: isEn ? 'Weekdays' : 'Robocze', value: `${weekendRhythm.weekdayTir}%`, tone: 'neutral' },
          { label: isEn ? 'Weekends' : 'Weekendy', value: `${weekendRhythm.weekendTir}%`, tone: weekendRhythm.diffPct >= 0 ? 'emerald' : 'amber' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 11. Niepołączone węglowodany / posiłek z ostatnich 2h
  const unlinkedMeal = detectUnlinkedRecentMeal(logs, now, settings?.treatmentMode !== 'diet_only');
  if (unlinkedMeal.found) {
    candidates.push({
      score: 77 * weightOf('unlinked_entry'),
      result: {
        mode: 'unlinked_entry',
        priority: 'normal',
        badge: isEn ? 'CURE • UNLINKED ENTRY' : 'CURE • DZIENNIK WPISÓW',
        title: isEn
          ? `Unlinked meal (+${unlinkedMeal.carbs}g carbs) at ${unlinkedMeal.timeLabel}`
          : `Niepołączony posiłek (+${unlinkedMeal.carbs}g W) z ${unlinkedMeal.timeLabel}`,
        subtitle: isEn
          ? 'No matching dose log found within ±20 min of this meal.'
          : 'Brak powiązanego wpisu dawki w oknie ±20 min od tego posiłku.',
        chips: [
          { label: isEn ? 'Carbs' : 'Węglowodany', value: `${unlinkedMeal.carbs}g`, tone: 'amber' },
          { label: isEn ? 'Time' : 'Godzina', value: unlinkedMeal.timeLabel, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open History' : 'Otwórz Historię',
        actionTab: 'history',
      },
    });
  }

  // 12. Kontekstowa wskazówka żywieniowa na bazie ostatniego posiłku
  const nutritionTip = computeContextualNutritionTip(logs, now);
  if (nutritionTip.available) {
    candidates.push({
      score: 54 * weightOf('contextual_tip'),
      result: {
        mode: 'contextual_tip',
        priority: 'normal',
        badge: isEn ? 'CURE • NUTRITION CONTEXT' : 'CURE • KONTEKST POSIŁKU',
        title: isEn ? nutritionTip.titleEn : nutritionTip.titlePl,
        subtitle: isEn ? nutritionTip.descEn : nutritionTip.descPl,
        chips: [
          { label: 'COB', value: cobLabel, tone: cob > 0 ? 'amber' : 'neutral' },
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Chart' : 'Zobacz Wykres',
        actionTab: 'chart',
      },
    });
  }

  // 13. Powtarzalny wzorzec 7 dni o tej porze
  const pattern7d = detect7DayPattern(logs, now);
  if (pattern7d.available) {
    const sign = pattern7d.avgDelta > 0 ? '+' : '';
    candidates.push({
      score: 66 * weightOf('pattern_7d'),
      result: {
        mode: 'pattern_7d',
        priority: 'normal',
        badge: isEn ? 'CURE • 7-DAY PATTERN' : 'CURE • WZORZEC 7 DNI',
        title: isEn
          ? `${pattern7d.daysMatched}/7 recent days around ${pattern7d.hourLabel}: avg ${sign}${pattern7d.avgDelta} mg/dL`
          : `W ${pattern7d.daysMatched} z 7 dni ok. ${pattern7d.hourLabel}: śr. ${sign}${pattern7d.avgDelta} mg/dL`,
        subtitle: isEn
          ? 'Recurring telemetry pattern observed in the same time window.'
          : 'Powtarzalny kierunek zmian na wykresie w tym samym oknie czasowym.',
        chips: [
          { label: isEn ? 'Window' : 'Pora', value: pattern7d.hourLabel, tone: 'sky' },
          { label: isEn ? 'Avg change' : 'Śr. zmiana', value: `${sign}${pattern7d.avgDelta} mg/dL`, tone: pattern7d.direction === 'drop' ? 'rose' : 'amber' },
        ],
        actionLabel: isEn ? 'Open GlikoSense' : 'Otwórz GlikoSense',
        actionTab: 'ai',
      },
    });
  }

  // 14. Zgodność dzisiejszych posiłków z aktywną dietą
  const dietSummary = computeDietAlignmentSummary(logs, now, settings?.activeDiet);
  if (dietSummary.available) {
    candidates.push({
      score: 56 * weightOf('diet_alignment'),
      result: {
        mode: 'diet_alignment',
        priority: 'normal',
        badge: isEn ? 'CURE • DIET SCORE' : 'CURE • ZGODNOŚĆ Z DIETĄ',
        title: isEn
          ? `Today's ${dietSummary.mealsCount} meals: ${dietSummary.scorePct}% aligned (${dietSummary.dietName})`
          : `Dzisiejsze ${dietSummary.mealsCount} posiłki: ${dietSummary.scorePct}% zgodności (${dietSummary.dietName})`,
        subtitle: isEn
          ? `Total carbs logged today: ${dietSummary.todayCarbs}g.`
          : `Łącznie zapisano dzisiaj ${dietSummary.todayCarbs}g węglowodanów.`,
        chips: [
          { label: isEn ? 'Alignment' : 'Zgodność', value: `${dietSummary.scorePct}%`, tone: dietSummary.scorePct >= 75 ? 'emerald' : 'amber' },
          { label: isEn ? 'Carbs' : 'Węgle', value: `${dietSummary.todayCarbs}g`, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Diets' : 'Moduł Diet',
        actionTab: 'diets',
      },
    });
  }

  // 15. Licznik użyć igły w trybie penów
  const penNeedle = detectPenNeedleUsage(logs, now, settings?.treatmentMode);
  if (penNeedle.due) {
    candidates.push({
      score: 70 * weightOf('pen_needle_reminder'),
      result: {
        mode: 'pen_needle_reminder',
        priority: 'normal',
        badge: isEn ? 'CURE • PEN CARE' : 'CURE • HIGIENA PENA',
        title: isEn
          ? `${penNeedle.shotsSinceChange} entries since last needle change log`
          : `${penNeedle.shotsSinceChange} wpisów od ostatniej zmiany igły`,
        subtitle: isEn
          ? 'Consider logging a fresh pen needle in Equipment when you swap it.'
          : 'Pamiętaj o zapisaniu nowej igły w Osprzęcie po wymianie.',
        chips: [
          { label: isEn ? 'Entries' : 'Wpisy', value: `${penNeedle.shotsSinceChange}`, tone: 'amber' },
        ],
        actionLabel: isEn ? 'Open Equipment' : 'Otwórz Osprzęt',
        actionTab: 'profile:devices',
      },
    });
  }

  // 16. Stabilność pór doby z ostatnich 14 dni
  const todStability = computeTimeOfDayStability(logs, now, targetMin, targetMax);
  if (todStability.available) {
    const labelPl: Record<string, string> = { night: 'noc (00–06)', morning: 'poranek (06–12)', afternoon: 'popołudnie (12–18)', evening: 'wieczór (18–24)' };
    const labelEn: Record<string, string> = { night: 'night (00–06)', morning: 'morning (06–12)', afternoon: 'afternoon (12–18)', evening: 'evening (18–24)' };
    candidates.push({
      score: 52 * weightOf('time_of_day_stability'),
      result: {
        mode: 'time_of_day_stability',
        priority: 'normal',
        badge: isEn ? 'CURE • 14D TIME BLOCKS' : 'CURE • PORY DOBY (14 DNI)',
        title: isEn
          ? `Steadiest window: ${labelEn[todStability.bestKey]} (${todStability.bestTir}% TIR)`
          : `Najstabilniejsza pora: ${labelPl[todStability.bestKey]} (${todStability.bestTir}% w zakresie)`,
        subtitle: isEn
          ? `Highest variability in ${labelEn[todStability.worstKey]} (${todStability.worstTir}% TIR).`
          : `Większa zmienność przypada na ${labelPl[todStability.worstKey]} (${todStability.worstTir}% w zakresie).`,
        chips: [
          { label: isEn ? 'Best' : 'Najlepsza', value: `${todStability.bestTir}%`, tone: 'emerald' },
          { label: isEn ? 'Watch' : 'Uwaga', value: `${todStability.worstTir}%`, tone: 'amber' },
        ],
        actionLabel: isEn ? 'Open Stats' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 17. Zbliżająca się typowa pora treningu (nauczona z ostatnich 30 dni)
  const upcomingTraining = detectUpcomingTrainingHabit(logs, now);
  if (upcomingTraining.upcoming) {
    candidates.push({
      score: 73 * weightOf('upcoming_training_habit'),
      result: {
        mode: 'upcoming_training_habit',
        priority: 'normal',
        badge: isEn ? 'CURE • ACTIVITY RHYTHM' : 'CURE • PORA AKTYWNOŚCI',
        title: isEn
          ? `Usual training window around ${upcomingTraining.typicalHourLabel}`
          : `Zwykle ok. ${upcomingTraining.typicalHourLabel} rejestrujesz trening`,
        subtitle: isEn
          ? `Pattern learned from ${upcomingTraining.sampleCount} similar sessions on this weekday.`
          : `Wzorzec z ${upcomingTraining.sampleCount} podobnych sesji w ten dzień tygodnia.`,
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'emerald' },
          { label: 'IOB', value: iobLabel, tone: 'sky' },
        ],
        actionLabel: isEn ? 'Open Training' : 'Moduł Treningu',
        actionTab: 'training',
      },
    });
  }

  // 18. Seria stabilnych dni (pozytywne wzmocnienie)
  const streak = computeStabilityStreak(logs, now, targetMin, targetMax);
  if (streak.available) {
    candidates.push({
      score: 55 * weightOf('stability_streak'),
      result: {
        mode: 'stability_streak',
        priority: 'normal',
        badge: isEn ? 'CURE • STABILITY STREAK' : 'CURE • SERIA STABILNOŚCI',
        title: isEn
          ? `${streak.streakDays} steady days in a row (avg ${streak.avgTir}% TIR)`
          : `${streak.streakDays} stabilne dni z rzędu (śr. ${streak.avgTir}% w zakresie)`,
        subtitle: isEn
          ? 'No readings below 60 mg/dL and ≥70% daily time in range across this streak.'
          : 'Brak odczytów poniżej 60 mg/dL i co najmniej 70% czasu w zakresie każdego dnia.',
        chips: [
          { label: isEn ? 'Streak' : 'Seria', value: isEn ? `${streak.streakDays}d` : `${streak.streakDays} dni`, tone: 'emerald' },
          { label: isEn ? 'Avg TIR' : 'Śr. TIR', value: `${streak.avgTir}%`, tone: 'emerald' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 19. Przesunięcie rytmu dnia (7 dni vs poprzednie 21 dni)
  const drift = detectScheduleDrift(logs, now);
  if (drift.shifted) {
    const dirPl = drift.direction === 'later' ? 'później' : 'wcześniej';
    const dirEn = drift.direction === 'later' ? 'later' : 'earlier';
    candidates.push({
      score: 57 * weightOf('schedule_drift'),
      result: {
        mode: 'schedule_drift',
        priority: 'normal',
        badge: isEn ? 'CURE • RHYTHM SHIFT' : 'CURE • ZMIANA RYTMU',
        title: isEn
          ? `First meal shifted ~${drift.shiftMinutes} min ${dirEn} this week`
          : `Pierwszy posiłek dnia przesunął się o ~${drift.shiftMinutes} min ${dirPl}`,
        subtitle: isEn
          ? 'Compared last 7 days against the preceding 3 weeks.'
          : 'Porównanie ostatnich 7 dni z wcześniejszymi 3 tygodniami.',
        chips: [
          { label: isEn ? 'Shift' : 'Przesunięcie', value: `~${drift.shiftMinutes} min`, tone: 'sky' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 20. Sygnał wyprzedzający z GlikoSense (bramka wiarygodności: accuracy >= 70, świeży i na min. 20 próbkach)
  const fc = input.forecast;
  const fcFresh = !fc?.updatedAt || now - fc.updatedAt <= 30 * 60_000;
  const fcEnoughData = fc?.datasetSize === undefined || fc.datasetSize >= 20;
  const fcReliable = Boolean(fc && typeof fc.accuracy === 'number' && fc.accuracy >= 70 && fcFresh && fcEnoughData);

  if (fcReliable && fc) {
    const troughVal = fc.predictedTrough?.value;
    const peakVal = fc.predictedPeak?.value;
    const isDropWatch = Boolean(fc.riskOfHypo || (typeof troughVal === 'number' && troughVal > 0 && troughVal < targetMin));
    const isPeakWatch = Boolean(!isDropWatch && typeof peakVal === 'number' && peakVal > targetMax + 40);

    if (isDropWatch || isPeakWatch || fc.stackingAlert) {
      const relaxedModes = new Set<CureFocusMode>(['stability_streak', 'weekly_trend', 'weekly_summary', 'weekend_rhythm', 'review_14d']);
      for (const c of candidates) {
        if (relaxedModes.has(c.result.mode)) {
          c.score = Math.max(10, c.score - 25);
        }
      }

      const targetVal = isDropWatch
        ? Math.round(troughVal || fc.predictedNextHour || targetMin)
        : Math.round(peakVal || fc.predictedNextHour || targetMax);
      const minsInfo = isDropWatch ? fc.predictedTrough?.minutesFromNow : fc.predictedPeak?.minutesFromNow;
      const horizonLabel = typeof minsInfo === 'number' && minsInfo > 0 ? `~${Math.round(minsInfo)} min` : '1–2h';

      candidates.push({
        score: (isDropWatch ? 86 : 79) * weightOf('forecast_watch'),
        result: {
          mode: 'forecast_watch',
          priority: isDropWatch ? 'attention' : 'normal',
          badge: isEn ? 'CURE × GLIKOSENSE • TREND' : 'CURE × GLIKOSENSE • TREND',
          title: isDropWatch
            ? isEn
              ? `GlikoSense trend watch: possible dip near ${targetVal} mg/dL (${horizonLabel})`
              : `Obserwacja trendu GlikoSense: możliwy spadek w okolice ${targetVal} mg/dL (${horizonLabel})`
            : isPeakWatch
              ? isEn
                ? `GlikoSense trend watch: possible rise near ${targetVal} mg/dL (${horizonLabel})`
                : `Obserwacja trendu GlikoSense: możliwy wzrost w okolice ${targetVal} mg/dL (${horizonLabel})`
              : isEn
                ? 'GlikoSense noticed overlapping recent entries'
                : 'GlikoSense zauważył nakładające się ostatnie wpisy',
          subtitle: isEn
            ? `Source: GlikoSense (model confidence ${Math.round(fc.accuracy || 0)}%). Keep an eye on upcoming CGM readings.`
            : `Źródło: GlikoSense (pewność modelu ${Math.round(fc.accuracy || 0)}%). Warto obserwować najbliższe odczyty CGM.`,
          chips: [
            { label: isEn ? 'Confidence' : 'Pewność', value: `${Math.round(fc.accuracy || 0)}%`, tone: 'sky' },
            ...(fc.predictedNextHour
              ? [{ label: '+1h', value: `${Math.round(fc.predictedNextHour)} mg/dL`, tone: (isDropWatch ? 'amber' : 'neutral') as CureMetricChip['tone'] }]
              : []),
          ],
          actionLabel: isEn ? 'Open GlikoSense' : 'Otwórz GlikoSense',
          actionTab: 'ai',
        },
      });
    }
  }

  // 21. Stabilność po wymianie wkłucia (Dzień 1 vs Dzień 3+)
  const siteWear = computeSiteWearComparison(logs, now, targetMin, targetMax);
  if (siteWear.available) {
    const isLowerLater = siteWear.day3Tir <= siteWear.day1Tir - 5;
    candidates.push({
      score: (isLowerLater ? 75 : 65) * weightOf('site_wear_comparison'),
      result: {
        mode: 'site_wear_comparison',
        priority: 'normal',
        badge: isEn ? 'CURE • SITE CYCLE' : 'CURE • CYKL WKŁUCIA',
        title: pickVariant(
          isEn
            ? [
                `After site entry: Day 1 (${siteWear.day1Tir}% in range) vs Day 3+ (${siteWear.day3Tir}%)`,
                `Site wear stats: ${siteWear.day1Tir}% in first 24h vs ${siteWear.day3Tir}% after 48h`,
                `30-day cycle readings: first 24h avg ${siteWear.day1Avg} mg/dL, after 48h ${siteWear.day3Avg} mg/dL`,
              ]
            : [
                `Zapisy po wymianie wkłucia: Dzień 1 (${siteWear.day1Tir}%) vs Dzień 3+ (${siteWear.day3Tir}%)`,
                `Statystyka cyklu wkłucia: ${siteWear.day1Tir}% w 1. dobie wobec ${siteWear.day3Tir}% po 48h`,
                `Średnia po wymianie: pierwsze 24h ${siteWear.day1Avg} mg/dL, po 48h ${siteWear.day3Avg} mg/dL`,
              ],
          now,
          21
        ),
        subtitle: isEn
          ? `30-day comparison across ${siteWear.cycles} site entries (${siteWear.day1Avg} vs ${siteWear.day3Avg} mg/dL avg).`
          : `Zestawienie z ${siteWear.cycles} wpisów wymiany z 30 dni (średnia ${siteWear.day1Avg} vs ${siteWear.day3Avg} mg/dL).`,
        chips: [
          { label: isEn ? 'Day 1' : 'Dzień 1', value: `${siteWear.day1Tir}%`, tone: 'emerald' },
          { label: isEn ? 'Day 3+' : 'Dzień 3+', value: `${siteWear.day3Tir}%`, tone: isLowerLater ? 'amber' : 'sky' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 22. Porównanie: Dziś do tej godziny vs średnia z 7 dni
  const todayBase = computeTodayVsBaseline(logs, now, targetMin, targetMax);
  if (todayBase.available) {
    const isHigher = todayBase.diffPct > 0;
    const absDiff = Math.abs(todayBase.diffPct);
    candidates.push({
      score: 77 * weightOf('today_vs_baseline'),
      result: {
        mode: 'today_vs_baseline',
        priority: 'normal',
        badge: isEn ? 'CURE • TODAY VS 7D' : 'CURE • DZIŚ VS TYDZIEŃ',
        title: pickVariant(
          isEn
            ? isHigher
              ? [
                  `Today until ${todayBase.hourLabel}: ${todayBase.todayTir}% in range (7d avg: ${todayBase.baseTir}%)`,
                  `Higher in-range share today (+${absDiff}% vs your 7-day average at this hour)`,
                  `Day summary up to ${todayBase.hourLabel}: ${todayBase.todayTir}% vs ${todayBase.baseTir}% typical`,
                ]
              : [
                  `Today until ${todayBase.hourLabel}: ${todayBase.todayTir}% in range (7d avg: ${todayBase.baseTir}%)`,
                  `More variability today up to ${todayBase.hourLabel}: ${todayBase.todayTir}% vs ${todayBase.baseTir}%`,
                  `Today vs last 7 days at ${todayBase.hourLabel}: -${absDiff}% in-range difference`,
                ]
            : isHigher
              ? [
                  `Dziś do ${todayBase.hourLabel}: ${todayBase.todayTir}% w zakresie (średnia 7 dni: ${todayBase.baseTir}%)`,
                  `Dzisiaj o +${absDiff}% więcej odczytów w zakresie niż zwykle o tej porze`,
                  `Rytm dnia do ${todayBase.hourLabel}: ${todayBase.todayTir}% wobec średniej ${todayBase.baseTir}% (7 dni)`,
                ]
              : [
                  `Dziś do ${todayBase.hourLabel}: ${todayBase.todayTir}% w zakresie (średnia z 7 dni: ${todayBase.baseTir}%)`,
                  `Większa zmienność dzisiaj do ${todayBase.hourLabel}: ${todayBase.todayTir}% vs ${todayBase.baseTir}%`,
                  `Zestawienie dnia do ${todayBase.hourLabel}: różnica -${absDiff}% względem 7 dni`,
                ],
          now,
          22
        ),
        subtitle: isEn
          ? `Based on ${todayBase.todayCount} readings logged today compared to the same hours over the last 7 days.`
          : `Porównanie ${todayBase.todayCount} dzisiejszych odczytów z tymi samymi godzinami z ostatnich 7 dni.`,
        chips: [
          { label: isEn ? 'Today' : 'Dziś', value: `${todayBase.todayTir}%`, tone: isHigher ? 'emerald' : 'amber' },
          { label: isEn ? '7d avg' : 'Śr. 7d', value: `${todayBase.baseTir}%`, tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  // 23. Ten sam posiłek o różnych porach dnia (30 dni)
  const mealTimeComp = computeMealTimeComparison(logs, now);
  if (mealTimeComp.available) {
    const slotNamesPl: Record<string, string> = { morning: 'rano', afternoon: 'popołudnie', evening: 'wieczór' };
    const slotNamesEn: Record<string, string> = { morning: 'morning', afternoon: 'afternoon', evening: 'evening' };
    const labelA = isEn ? slotNamesEn[mealTimeComp.slotA] : slotNamesPl[mealTimeComp.slotA];
    const labelB = isEn ? slotNamesEn[mealTimeComp.slotB] : slotNamesPl[mealTimeComp.slotB];
    const calmSlot = mealTimeComp.peakA <= mealTimeComp.peakB ? labelA : labelB;
    const calmPeak = Math.min(mealTimeComp.peakA, mealTimeComp.peakB);
    candidates.push({
      score: 74 * weightOf('meal_time_comparison'),
      result: {
        mode: 'meal_time_comparison',
        priority: 'normal',
        badge: isEn ? 'CURE • MEAL BY TIME' : 'CURE • PORA POSIŁKU',
        title: pickVariant(
          isEn
            ? [
                `"${mealTimeComp.mealName}" by time: ${labelA} avg ${mealTimeComp.peakA} vs ${labelB} ${mealTimeComp.peakB} mg/dL`,
                `Time-of-day data for "${mealTimeComp.mealName}": calmer peak in the ${calmSlot} (${calmPeak} mg/dL)`,
                `Same meal ("${mealTimeComp.mealName}") showed different 30d peaks: ${mealTimeComp.peakA} vs ${mealTimeComp.peakB} mg/dL`,
              ]
            : [
                `„${mealTimeComp.mealName}” o różnych porach: ${labelA} śr. ${mealTimeComp.peakA} vs ${labelB} ${mealTimeComp.peakB} mg/dL`,
                `Porównanie pór dla „${mealTimeComp.mealName}”: spokojniejszy szczyt (${calmPeak} mg/dL) — ${calmSlot}`,
                `Ten sam posiłek („${mealTimeComp.mealName}”) dawał inne szczyty: ${mealTimeComp.peakA} vs ${mealTimeComp.peakB} mg/dL`,
              ],
          now,
          23
        ),
        subtitle: isEn
          ? `30-day average post-meal peak (${mealTimeComp.countA}x ${labelA}, ${mealTimeComp.countB}x ${labelB}).`
          : `Średni szczyt poposiłkowy z 30 dni (${mealTimeComp.countA}× ${labelA}, ${mealTimeComp.countB}× ${labelB}).`,
        chips: [
          { label: labelA, value: `${mealTimeComp.peakA}`, tone: mealTimeComp.peakA <= mealTimeComp.peakB ? 'emerald' : 'amber' },
          { label: labelB, value: `${mealTimeComp.peakB}`, tone: mealTimeComp.peakB <= mealTimeComp.peakA ? 'emerald' : 'amber' },
        ],
        actionLabel: isEn ? 'Open Meal Plate' : 'Otwórz Talerz',
        actionTab: 'meal-plate',
      },
    });
  }

  // 24. Świeże wzorce GlikoSense dopasowane do bieżącej chwili (max 1 aktywny kontekst)
  const gsPatterns = loadCachedGlikoSenseRules(now);
  const dayOfWeek = new Date(now).getDay();
  const isWeekendNow = dayOfWeek === 0 || dayOfWeek === 6;
  const elapsedSinceTrainingMs = latestTraining ? now - getTs(latestTraining.timestamp) : -1;
  const inDelayedExerciseWindow =
    gsPatterns.exercise &&
    elapsedSinceTrainingMs > threeHoursMs &&
    elapsedSinceTrainingMs <= 12 * 60 * 60 * 1000;

  if (inDelayedExerciseWindow) {
    const hoursAgo = Math.max(3, Math.round(elapsedSinceTrainingMs / 3600000));
    candidates.push({
      score: 79 * weightOf('glikosense_pattern'),
      result: {
        mode: 'glikosense_pattern',
        priority: 'normal',
        badge: isEn ? 'CURE • GLIKOSENSE PATTERN' : 'CURE • WZORZEC GLIKOSENSE',
        title: pickVariant(
          isEn
            ? [
                `Activity logged ${hoursAgo}h ago — watch evening/night trends`,
                `Delayed activity pattern active (${hoursAgo}h since workout log)`,
                `${hoursAgo}h post-activity: recent logs often showed lower readings later`,
              ]
            : [
                `Aktywność sprzed ${hoursAgo}h — zwróć uwagę na późniejsze odczyty`,
                `Wzorzec po wysiłku (${hoursAgo}h od wpisu w dzienniku)`,
                `${hoursAgo}h po treningu: ostatnie 14 dni pokazywały niższe odczyty wieczorem/nocą`,
              ],
          now,
          24
        ),
        subtitle: isEn
          ? 'Based on a GlikoSense pattern confirmed in the last 14 days (informational log note).'
          : 'Na podstawie wzorca GlikoSense potwierdzonego w ostatnich 14 dniach (notatka informacyjna).',
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'emerald' },
          { label: isEn ? 'Since log' : 'Od wpisu', value: `${hoursAgo}h`, tone: 'sky' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  } else if (gsPatterns.dawn && hour >= 5 && hour < 10) {
    candidates.push({
      score: 76 * weightOf('glikosense_pattern'),
      result: {
        mode: 'glikosense_pattern',
        priority: 'normal',
        badge: isEn ? 'CURE • MORNING PATTERN' : 'CURE • WZORZEC PORANNY',
        title: pickVariant(
          isEn
            ? [
                'Morning rise pattern observed in recent 14-day logs',
                'Recent mornings often showed an upward trend before breakfast',
                'GlikoSense noted a recurring early-morning rise in your history',
              ]
            : [
                'W ostatnich 14 dniach często występował poranny wzrost przed posiłkiem',
                'Poranny wzorzec w dzienniku: trend wzrostowy we wczesnych godzinach',
                'GlikoSense odnotowało powtarzający się wzrost odczytów rano',
              ],
          now,
          24
        ),
        subtitle: isEn
          ? 'Compare today’s morning curve with your recent 14-day history.'
          : 'Porównaj dzisiejszą krzywą poranną z historią ostatnich 14 dni.',
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'amber' },
          { label: isEn ? 'Window' : 'Okno', value: '05–09', tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open AGP' : 'Krzywa AGP',
        actionTab: 'agp',
      },
    });
  } else if (gsPatterns.weekend && isWeekendNow && !weekendRhythm.available) {
    candidates.push({
      score: 70 * weightOf('glikosense_pattern'),
      result: {
        mode: 'glikosense_pattern',
        priority: 'normal',
        badge: isEn ? 'CURE • WEEKEND PATTERN' : 'CURE • WZORZEC WEEKENDU',
        title: pickVariant(
          isEn
            ? [
                'Weekend rhythm differs from weekdays in your recent logs',
                'Active weekend pattern: readings followed a different curve on days off',
                'GlikoSense noted a distinct weekend profile over the last 14 days',
              ]
            : [
                'W ostatnich 14 dniach profil w weekendy różnił się od dni roboczych',
                'Wzorzec weekendowy: inne tempo odczytów w dni wolne',
                'GlikoSense zauważyło odmienny rytm danych w weekendy',
              ],
          now,
          24
        ),
        subtitle: isEn
          ? 'Informational pattern from your recent telemetry history.'
          : 'Obserwacja statystyczna z ostatnich zapisów w dzienniku.',
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'sky' },
          { label: isEn ? 'Scope' : 'Zakres', value: isEn ? 'Weekend' : 'Weekend', tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  } else if (gsPatterns.stress && !isWeekendNow && hour >= 6 && hour < 11) {
    candidates.push({
      score: 71 * weightOf('glikosense_pattern'),
      result: {
        mode: 'glikosense_pattern',
        priority: 'normal',
        badge: isEn ? 'CURE • WEEKDAY RHYTHM' : 'CURE • RYTM ROBOCZY',
        title: pickVariant(
          isEn
            ? [
                'Higher weekday morning variability seen in recent logs',
                'Morning readings varied more on weekdays over the last 14 days',
                'Active weekday pattern: wider morning range in recent history',
              ]
            : [
                'Większa zmienność porannych odczytów w dni robocze (ostatnie 14 dni)',
                'Wzorzec dni roboczych: szerszy rozrzut odczytów rano',
                'GlikoSense odnotowało większe wahania poranne w dni tygodnia',
              ],
          now,
          24
        ),
        subtitle: isEn
          ? 'Useful context when reviewing your morning chart and schedule.'
          : 'Dodatkowy kontekst przy przeglądzie porannego wykresu i planu dnia.',
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'amber' },
          { label: isEn ? 'Window' : 'Okno', value: '06–11', tone: 'neutral' },
        ],
        actionLabel: isEn ? 'Open Statistics' : 'Statystyki',
        actionTab: 'statistics',
      },
    });
  }

  const activeCandidates = candidates.filter((c) => !snoozedSet.has(c.result.mode));
  if (activeCandidates.length > 0) {
    // Rotacja co 2h dla kart o zwykłym priorytecie, żeby Cure nie pokazywało ciągle tej samej jednej obserwacji
    const rotationModes: CureFocusMode[] = [
      'today_vs_baseline',
      'meal_time_comparison',
      'site_wear_comparison',
      'time_of_day_stability',
      'meal_history_effect',
      'weekly_trend',
      'pattern_7d',
    ];
    const rotSlot = Math.floor(now / (2 * 60 * 60 * 1000));
    const spotlightMode = rotationModes[rotSlot % rotationModes.length];

    for (const c of activeCandidates) {
      if (c.result.priority === 'normal' && c.result.mode === spotlightMode) {
        c.score += 12;
      }
    }

    activeCandidates.sort((a, b) => b.score - a.score);

    // Unikaj dublowania tej samej dziedziny w jednym rzucie (np. dwa różne tryby o posiłkach lub dwa o całym tygodniu)
    const selected: CureFocusResult[] = [];
    const usedTopics = new Set<string>();
    const topicOf = (m: CureFocusMode): string => {
      if (m === 'meal_time_comparison' || m === 'meal_history_effect') return 'meal_stats';
      if (m === 'today_vs_baseline' || m === 'weekly_trend') return 'day_week_tir';
      return m;
    };

    for (const c of activeCandidates) {
      const topic = topicOf(c.result.mode);
      if (usedTopics.has(topic)) continue;
      usedTopics.add(topic);
      selected.push(c.result);
      if (selected.length >= Math.max(1, Math.min(limit, 3))) break;
    }

    if (selected.length > 0) return selected;
  }

  // Spokojny stan domyślny
  return [{
    mode: 'calm',
    priority: 'normal',
    badge: isEn ? 'CURE • NOW' : 'CURE • NA TERAZ',
    title: isEn ? 'Everything looks organized right now' : 'Wszystko uporządkowane na ten moment',
    subtitle: isEn
      ? 'No urgent reminders or upcoming equipment changes.'
      : 'Brak pilnych przypomnień i zbliżających się wymian w dzienniku.',
    chips: [
      { label: 'IOB', value: iobLabel, tone: 'sky' },
      { label: 'COB', value: cobLabel, tone: 'amber' },
    ],
  }];
}

/**
 * Buduje zwięzłe podsumowanie wniosków z lokalnych silników GlikoSense i Cure
 * jako dodatkowy kontekst dla Gemini 4 (czat, asystent, raporty).
 */
export function buildLocalIntelligenceSummary(
  logs?: LogEntry[],
  settings?: Partial<UserSettings>,
  nutriProfileOverride?: CureNutriProfileInput | null
): string {
  const parts: string[] = [];
  const nutri = nutriProfileOverride !== undefined ? nutriProfileOverride : loadCachedNutriProfile();

  if (nutri) {
    const reliableGolden = (nutri.goldenMeals || []).filter((m) => m.count >= 2).slice(0, 3);
    const reliableTricky = (nutri.trickyMeals || []).filter((m) => m.count >= 2).slice(0, 3);
    const nutriLines: string[] = [];
    if (typeof nutri.overallTolerance === 'number') {
      nutriLines.push(`ogólna stabilność posiłków: ${Math.round(nutri.overallTolerance)}/100`);
    }
    if (reliableGolden.length > 0) {
      nutriLines.push(
        `najstabilniejsze dania: ${reliableGolden.map((m) => `${m.name} (${Math.round(m.toleranceScore)}/100, ${m.count}x)`).join(', ')}`
      );
    }
    if (reliableTricky.length > 0) {
      nutriLines.push(
        `dania o większej zmienności: ${reliableTricky.map((m) => `${m.name} (${Math.round(m.toleranceScore)}/100, ${m.count}x)`).join(', ')}`
      );
    }
    if (nutriLines.length > 0) {
      parts.push(`GlikoSense (historia posiłków): ${nutriLines.join('; ')}.`);
    }
  }

  if (logs && logs.length > 0) {
    const cureInsights = computeCureFocusList(
      { logs, settings, iob: 0, cob: 0, nutriProfile: nutri },
      3
    ).filter((c) => c.mode !== 'calm');
    if (cureInsights.length > 0) {
      parts.push(
        `Cure (bieżące obserwacje nawyków): ${cureInsights
          .slice(0, 2)
          .map((c) => c.title)
          .join(' | ')}.`
      );
    }
  }

  return parts.join('\n');
}
