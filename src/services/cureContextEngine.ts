import { LogEntry, UserSettings } from '../types';
import { getTs } from '../lib/utils';

export type CureFocusMode =
  | 'equipment'
  | 'post_training'
  | 'bedtime'
  | 'morning_night'
  | 'meal_habit'
  | 'weekly_trend'
  | 'review_14d'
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
  lastStatsVisitMs?: number | null;
}

const CURE_WEIGHTS_STORAGE_KEY = 'gliko_cure_learned_weights_v1';
const CURE_LAST_STATS_KEY = 'gliko_last_stats_visit';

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
  outcome: 'engaged' | 'dismissed'
): Partial<Record<CureFocusMode, number>> {
  const weights = loadCureWeights();
  const current = typeof weights[mode] === 'number' ? (weights[mode] as number) : 1.0;
  const delta = outcome === 'engaged' ? 0.15 : -0.12;
  const next = Math.max(0.3, Math.min(2.0, Number((current + delta).toFixed(2))));
  const updated = { ...weights, [mode]: next };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CURE_WEIGHTS_STORAGE_KEY, JSON.stringify(updated));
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
    const ts = getTs(l.eatenAt || l.timestamp);
    return ts >= fourteenDaysAgo && ts <= now;
  });

  const hasRecentMeal = mealLogs.some((l) => now - getTs(l.eatenAt || l.timestamp) < recentWindowMs);
  if (hasRecentMeal) {
    return { matched: false, sampleCount: 0, typicalHourLabel: '', topMealCount: 0 };
  }

  const matchingDays = new Set<string>();
  const mealNameCounts = new Map<string, { label: string; count: number }>();
  let minutesSum = 0;
  let matchCount = 0;

  for (const m of mealLogs) {
    const ts = getTs(m.eatenAt || m.timestamp);
    const d = new Date(ts);
    const mins = d.getHours() * 60 + d.getMinutes();
    const diff = Math.abs(mins - nowMinutesOfDay);
    const wrappedDiff = Math.min(diff, 1440 - diff);
    if (wrappedDiff <= 45) {
      const dayKey = d.toISOString().slice(0, 10);
      if (!matchingDays.has(dayKey)) {
        matchingDays.add(dayKey);
        minutesSum += mins;
        matchCount++;
      }

      const rawName = String((m as any).linkedMeal?.description || m.description || '').trim();
      const cleanName = rawName.replace(/\(\d+g.*?\)/gi, '').trim();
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

  const avgMins = Math.round(minutesSum / matchCount) % 1440;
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

/**
 * Główny silnik kontekstowy Cure: wybiera i punktuje (z adaptacyjnymi wagami)
 * najważniejszy wgląd na dany moment, w 100% zgodny z MDR/SaMD.
 */
export function computeCureFocus(input: CureFocusInput): CureFocusResult {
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

  const weightOf = (mode: CureFocusMode) =>
    typeof weights[mode] === 'number' ? (weights[mode] as number) : 1.0;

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

  // 5. Wyuczone powtarzalne danie / rytm dnia (14 dni)
  const habit = detectLearnedMealHabit(logs, now);
  if (habit.matched) {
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
        subtitle: isEn
          ? `Learned from ${habit.sampleCount} recent days in your logbook.`
          : `Model wyuczył ten wzorzec z ${habit.sampleCount} ostatnich dni w dzienniku.`,
        chips: [
          { label: isEn ? 'Glucose' : 'Odczyt', value: glucoseLabel, tone: 'neutral' },
          { label: 'IOB', value: iobLabel, tone: 'sky' },
          { label: 'COB', value: cobLabel, tone: 'neutral' },
        ],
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
  if (logs.length >= 30 && (!lastStatsVisitMs || now - lastStatsVisitMs >= sevenDaysMs)) {
    candidates.push({
      score: 48 * weightOf('review_14d'),
      result: {
        mode: 'review_14d',
        priority: 'normal',
        badge: isEn ? 'CURE • 14D REVIEW' : 'CURE • PRZEGLĄD DANYCH',
        title: isEn ? '14-day summary & AGP ready' : 'Podsumowanie 14 dni i wykres AGP gotowe',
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

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].result;
  }

  // 8. Spokojny stan domyślny
  return {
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
  };
}
