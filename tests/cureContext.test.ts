import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCureFocus,
  buildLocalIntelligenceSummary,
  detectLearnedMealHabit,
  computeMorningNightSummary,
  computeWeeklyComparison,
  computeMealHistoryEffect,
  detectMissingMealWindow,
  computeWeekendVsWeekdayComparison,
  detectUnlinkedRecentMeal,
  computeContextualNutritionTip,
  detect7DayPattern,
  computeDietAlignmentSummary,
  detectPenNeedleUsage,
  computeTimeOfDayStability,
  detectUpcomingTrainingHabit,
  computeStabilityStreak,
  computeCureFocusList,
  detectScheduleDrift,
} from '../src/services/cureContextEngine.ts';
import type { LogEntry } from '../src/types.ts';

test('Cure pomija alert sprzętu gdy skipEquipmentAlert=true (obsługiwane przez AtAGlance)', () => {
  const now = new Date('2026-12-18T14:00:00Z').getTime();
  const res = computeCureFocus({
    logs: [],
    currentGlucose: 118,
    trendText: '→',
    iob: 1.2,
    cob: 0,
    now,
    lang: 'pl',
    infusionRemainingMs: 4 * 60 * 60 * 1000,
    skipEquipmentAlert: true,
  });

  assert.notEqual(res.mode, 'equipment');
});

test('Cure przełącza się w kontekst po treningu przez 3 godziny od wysiłku', () => {
  const now = new Date('2026-12-18T14:00:00Z').getTime();
  const logs: LogEntry[] = [
    { id: 't1', type: 'activity', value: 45, timestamp: now - 40 * 60 * 1000 },
  ];

  const res = computeCureFocus({
    logs,
    currentGlucose: 112,
    trendText: '↘',
    iob: 0.8,
    cob: 10,
    now,
    lang: 'pl',
  });

  assert.equal(res.mode, 'post_training');
  assert.equal(res.actionTab, 'meal-plate');
});

test('Cure wyświetla podsumowanie przed snem wieczorem i wykrywa późny posiłek WBT', () => {
  const now = new Date(2026, 11, 18, 22, 15, 0).getTime();
  const logs: LogEntry[] = [
    {
      id: 'm1',
      type: 'meal',
      value: 45,
      protein: 28,
      fat: 22,
      timestamp: now - 90 * 60 * 1000,
    },
  ];

  const res = computeCureFocus({
    logs,
    currentGlucose: 132,
    trendText: '→',
    iob: 1.5,
    cob: 24,
    now,
    lang: 'pl',
  });

  assert.equal(res.mode, 'bedtime');
  assert.match(res.subtitle, /białka\/tłuszczu/i);
  assert.equal(res.actionTab, 'bedside-clock');
});

test('Cure uczy się powtarzalnego dania o tej porze z ostatnich 14 dni', () => {
  const now = new Date(2026, 11, 18, 13, 0, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [
    { id: 'm1', type: 'meal', value: 40, description: 'Owsianka', timestamp: now - 1 * dayMs - 10 * 60 * 1000 },
    { id: 'm2', type: 'meal', value: 45, description: 'Owsianka', timestamp: now - 2 * dayMs + 15 * 60 * 1000 },
    { id: 'm3', type: 'meal', value: 35, description: 'Kanapka', timestamp: now - 4 * dayMs },
  ];

  const habit = detectLearnedMealHabit(logs, now);
  assert.equal(habit.matched, true);
  assert.equal(habit.topMealName, 'Owsianka');

  const res = computeCureFocus({
    logs,
    currentGlucose: 110,
    iob: 0,
    cob: 0,
    now,
    lang: 'pl',
  });
  assert.equal(res.mode, 'meal_habit');
  assert.match(res.title, /Owsianka/);
});

test('Cure wylicza poranny przegląd nocy oraz porównanie tydzień do tygodnia', () => {
  const morningNow = new Date(2026, 11, 18, 7, 30, 0).getTime();
  const nightLogs: LogEntry[] = Array.from({ length: 8 }, (_, idx) => ({
    id: `g${idx}`,
    type: 'glucose',
    value: idx === 0 ? 195 : 115,
    timestamp: new Date(2026, 11, 18, 1 + Math.floor(idx / 2), (idx % 2) * 30, 0).getTime(),
  }));

  const night = computeMorningNightSummary(nightLogs, morningNow, 70, 180);
  assert.equal(night.available, true);
  assert.equal(night.tirPct, 88);
  assert.equal(night.minBg, 115);
  assert.equal(night.maxBg, 195);

  const dayMs = 24 * 60 * 60 * 1000;
  const weekLogs: LogEntry[] = [
    ...Array.from({ length: 24 }, (_, i) => ({
      id: `w1_${i}`,
      type: 'glucose' as const,
      value: 110,
      timestamp: morningNow - (i + 1) * 3600 * 1000,
    })),
    ...Array.from({ length: 24 }, (_, i) => ({
      id: `w2_${i}`,
      type: 'glucose' as const,
      value: i < 12 ? 210 : 120,
      timestamp: morningNow - 8 * dayMs - i * 3600 * 1000,
    })),
  ];

  const weekly = computeWeeklyComparison(weekLogs, morningNow, 70, 180);
  assert.equal(weekly.available, true);
  assert.equal(weekly.thisWeekTir, 100);
  assert.equal(weekly.prevWeekTir, 50);
  assert.equal(weekly.diffPct, 50);
});

test('Cure analizuje pamięć efektu powtarzalnego posiłku (czas szczytu i przyrost)', () => {
  const now = new Date(2026, 11, 18, 9, 30, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const meal1 = now - 3 * dayMs;
  const meal2 = now - 6 * dayMs;

  const logs: LogEntry[] = [
    { id: 'now_m', type: 'meal', value: 40, notes: 'Owsianka', timestamp: now - 20 * 60000 },
    { id: 'm1', type: 'meal', value: 40, notes: 'Owsianka', timestamp: meal1 },
    { id: 'g1_b', type: 'glucose', value: 100, timestamp: meal1 - 5 * 60000 },
    { id: 'g1_p', type: 'glucose', value: 145, timestamp: meal1 + 60 * 60000 },
    { id: 'm2', type: 'meal', value: 40, notes: 'Owsianka', timestamp: meal2 },
    { id: 'g2_b', type: 'glucose', value: 110, timestamp: meal2 - 5 * 60000 },
    { id: 'g2_p', type: 'glucose', value: 150, timestamp: meal2 + 50 * 60000 },
  ];

  const effect = computeMealHistoryEffect(logs, now);
  assert.equal(effect.available, true);
  assert.equal(effect.mealName, 'Owsianka');
  assert.equal(effect.samples, 2);
  assert.equal(effect.avgPeakMinutes, 55);
  assert.equal(effect.avgPeakDelta, 43);
});

test('Cure wykrywa brakujący wpis w typowym oknie posiłku z ostatnich 14 dni', () => {
  const now = new Date(2026, 11, 18, 13, 30, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [1, 2, 3, 4].map((d) => ({
    id: `lunch_${d}`,
    type: 'meal',
    value: 50,
    timestamp: now - d * dayMs - 10 * 60000,
  }));

  const missing = detectMissingMealWindow(logs, now);
  assert.equal(missing.missing, true);
  assert.equal(missing.sampleDays, 4);

  const withToday = detectMissingMealWindow(
    [...logs, { id: 'lunch_today', type: 'meal', value: 45, timestamp: now - 15 * 60000 }],
    now
  );
  assert.equal(withToday.missing, false);
});

test('Cure w weekend porównuje dni robocze z weekendami (TIR i średnia)', () => {
  // 2026-12-19 to sobota
  const saturdayNow = new Date(2026, 11, 19, 11, 0, 0).getTime();
  const weekdayBase = new Date(2026, 11, 16, 10, 0, 0).getTime(); // środa
  const prevWeekend = new Date(2026, 11, 12, 10, 0, 0).getTime(); // sobota

  const logs: LogEntry[] = [
    ...Array.from({ length: 14 }, (_, i) => ({
      id: `wd_${i}`,
      type: 'glucose' as const,
      value: 115,
      timestamp: weekdayBase + i * 3600 * 1000,
    })),
    ...Array.from({ length: 14 }, (_, i) => ({
      id: `we_${i}`,
      type: 'glucose' as const,
      value: i < 7 ? 210 : 130,
      timestamp: prevWeekend + i * 3600 * 1000,
    })),
  ];

  const cmp = computeWeekendVsWeekdayComparison(logs, saturdayNow, 70, 180);
  assert.equal(cmp.available, true);
  assert.equal(cmp.weekdayTir, 100);
  assert.equal(cmp.weekendTir, 50);
  assert.equal(cmp.diffPct, -50);
});

test('Cure wykrywa niepołączony posiłek z ostatnich 2h oraz pomija gdy jest powiązany bolus', () => {
  const now = new Date(2026, 11, 18, 13, 30, 0).getTime();
  const mealTs = now - 30 * 60000;

  const unlinked = detectUnlinkedRecentMeal(
    [{ id: 'm1', type: 'meal', value: 42, timestamp: mealTs }],
    now,
    true
  );
  assert.equal(unlinked.found, true);
  assert.equal(unlinked.carbs, 42);

  const linked = detectUnlinkedRecentMeal(
    [
      { id: 'm1', type: 'meal', value: 42, timestamp: mealTs },
      { id: 'b1', type: 'bolus', value: 4, timestamp: mealTs + 5 * 60000 },
    ],
    now,
    true
  );
  assert.equal(linked.found, false);
});

test('Cure generuje kontekstową wskazówkę żywieniową dla WBT lub niskiego błonnika', () => {
  const now = new Date(2026, 11, 18, 15, 0, 0).getTime();
  const wbtTip = computeContextualNutritionTip(
    [{ id: 'm_wbt', type: 'meal', value: 50, protein: 30, fat: 25, timestamp: now - 40 * 60000 }],
    now
  );
  assert.equal(wbtTip.available, true);
  assert.equal(wbtTip.kind, 'wbt');

  const lowFiberTip = computeContextualNutritionTip(
    [{ id: 'm_lf', type: 'meal', value: 40, protein: 2, fat: 1, fiber: 0.5, timestamp: now - 40 * 60000 }],
    now
  );
  assert.equal(lowFiberTip.available, true);
  assert.equal(lowFiberTip.kind, 'low_fiber');
});

test('Cure wykrywa powtarzalny 7-dniowy trend o tej samej porze dnia', () => {
  const now = new Date(2026, 11, 18, 8, 0, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [];
  for (let d = 1; d <= 5; d++) {
    const base = now - d * dayMs;
    logs.push({ id: `r1_${d}`, type: 'glucose', value: 110, timestamp: base - 30 * 60000 });
    logs.push({ id: `r2_${d}`, type: 'glucose', value: 150, timestamp: base + 20 * 60000 });
  }

  const pattern = detect7DayPattern(logs, now);
  assert.equal(pattern.available, true);
  assert.equal(pattern.direction, 'rise');
  assert.equal(pattern.daysMatched, 5);
  assert.equal(pattern.avgDelta, 40);
});

test('Cure ocenia zgodność z aktywną dietą oraz liczy użycia igły w trybie penów', () => {
  const now = new Date(2026, 11, 18, 18, 0, 0).getTime();
  const dietLogs: LogEntry[] = [
    { id: 'd1', type: 'meal', value: 30, gi: 40, timestamp: now - 4 * 3600 * 1000 },
    { id: 'd2', type: 'meal', value: 35, gi: 75, timestamp: now - 2 * 3600 * 1000 },
  ];
  const diet = computeDietAlignmentSummary(dietLogs, now, 'low-gi');
  assert.equal(diet.available, true);
  assert.equal(diet.scorePct, 50);
  assert.equal(diet.todayCarbs, 65);

  const penLogs: LogEntry[] = [
    { id: 'n0', type: 'site_change', value: 1, notes: 'Zmiana igły w penie', timestamp: now - 2 * 24 * 3600 * 1000 },
    { id: 's1', type: 'bolus', value: 4, timestamp: now - 20 * 3600 * 1000 },
    { id: 's2', type: 'bolus', value: 5, timestamp: now - 15 * 3600 * 1000 },
    { id: 's3', type: 'bolus', value: 4, timestamp: now - 10 * 3600 * 1000 },
    { id: 's4', type: 'bolus', value: 3, timestamp: now - 2 * 3600 * 1000 },
  ];
  const pen = detectPenNeedleUsage(penLogs, now, 'pen');
  assert.equal(pen.due, true);
  assert.equal(pen.shotsSinceChange, 4);
});

test('Cure wylicza najstabilniejszą i najsłabszą porę doby z ostatnich 14 dni', () => {
  const now = new Date(2026, 11, 18, 12, 0, 0).getTime();
  const logs: LogEntry[] = [
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `morn_${i}`,
      type: 'glucose' as const,
      value: 115,
      timestamp: new Date(2026, 11, 15, 8, i * 5, 0).getTime(),
    })),
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `eve_${i}`,
      type: 'glucose' as const,
      value: i < 6 ? 215 : 130,
      timestamp: new Date(2026, 11, 15, 20, i * 5, 0).getTime(),
    })),
  ];

  const stability = computeTimeOfDayStability(logs, now, 70, 180);
  assert.equal(stability.available, true);
  assert.equal(stability.bestKey, 'morning');
  assert.equal(stability.bestTir, 100);
  assert.equal(stability.worstKey, 'evening');
  assert.equal(stability.worstTir, 40);
});

test('Cure przypomina o zbliżającej się typowej porze treningu w dany dzień tygodnia', () => {
  // Piątek 17:15
  const fridayNow = new Date(2026, 11, 18, 17, 15, 0).getTime();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [
    { id: 'tr1', type: 'activity', value: 45, timestamp: fridayNow - weekMs + 45 * 60000 },
    { id: 'tr2', type: 'activity', value: 50, timestamp: fridayNow - 2 * weekMs + 45 * 60000 },
  ];

  const res = detectUpcomingTrainingHabit(logs, fridayNow);
  assert.equal(res.upcoming, true);
  assert.equal(res.typicalHourLabel, '18:00');
  assert.equal(res.sampleCount, 2);
});

test('Cure zlicza serię stabilnych dni bez głębokich spadków i z TIR >=70%', () => {
  const now = new Date(2026, 11, 18, 12, 0, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [];

  // 3 poprzednie dni z rzędu: po 12 stabilnych odczytów (100% w zakresie)
  for (let d = 1; d <= 3; d++) {
    for (let i = 0; i < 12; i++) {
      logs.push({
        id: `st_${d}_${i}`,
        type: 'glucose',
        value: 115,
        timestamp: now - d * dayMs + i * 3600 * 1000 - 6 * 3600 * 1000,
      });
    }
  }
  // Dzień 4 wstecz z głębokim spadkiem przerywa serię
  for (let i = 0; i < 12; i++) {
    logs.push({
      id: `st_4_${i}`,
      type: 'glucose',
      value: i === 0 ? 52 : 120,
      timestamp: now - 4 * dayMs + i * 3600 * 1000 - 6 * 3600 * 1000,
    });
  }

  const streak = computeStabilityStreak(logs, now, 70, 180);
  assert.equal(streak.available, true);
  assert.equal(streak.streakDays, 3);
  assert.equal(streak.avgTir, 100);
});

test('Cure zwraca listę wielu obserwacji, obsługuje snooze i wykrywa przesunięcie rytmu dnia', () => {
  const now = new Date(2026, 11, 18, 13, 30, 0).getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const logs: LogEntry[] = [
    // Ostatnie 7 dni: posiłki ok. 15:00
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `rec_${i}`,
      type: 'meal' as const,
      value: 40,
      timestamp: new Date(2026, 11, 17 - i, 15, 0, 0).getTime(),
    })),
    // Poprzednie 21 dni: posiłki ok. 12:30 (przesunięcie ~150 min później)
    ...Array.from({ length: 6 }, (_, i) => ({
      id: `prev_${i}`,
      type: 'meal' as const,
      value: 40,
      timestamp: new Date(2026, 11, 10 - i, 12, 30, 0).getTime(),
    })),
    // Niepołączony posiłek sprzed 30 min
    { id: 'unlinked_now', type: 'meal', value: 35, timestamp: now - 30 * 60000 },
  ];

  const drift = detectScheduleDrift(logs, now);
  assert.equal(drift.shifted, true);
  assert.equal(drift.direction, 'later');
  assert.ok(drift.shiftMinutes >= 60);

  const list = computeCureFocusList({ logs, iob: 0, cob: 20, now }, 4);
  assert.ok(list.length >= 2);
  const topMode = list[0].mode;

  const afterSnooze = computeCureFocusList(
    { logs, iob: 0, cob: 20, now, snoozedModes: [topMode] },
    4
  );
  assert.ok(!afterSnooze.some((x) => x.mode === topMode));
});

test('Cure integruje nutriProfile z GlikoSense dla posiłków z min. 2 próbkami i ignoruje pojedyncze', () => {
  const now = new Date(2026, 11, 18, 13, 30, 0).getTime();
  const mealTimes = [now - 5 * 86400_000, now - 3 * 86400_000, now - 45 * 60_000];
  const logs: any[] = [];

  mealTimes.forEach((ts, idx) => {
    logs.push({ id: `m_${idx}`, type: 'meal', notes: 'Owsianka z borówkami', value: 45, timestamp: ts });
    logs.push({ id: `b_${idx}`, type: 'bolus', value: 4.5, timestamp: ts - 5 * 60_000 });
    logs.push({ id: `g0_${idx}`, type: 'glucose', value: 105, timestamp: ts });
    logs.push({ id: `g1_${idx}`, type: 'glucose', value: 158, timestamp: ts + 65 * 60_000 });
  });

  const reliableList = computeCureFocusList(
    {
      logs,
      iob: 3.5,
      cob: 30,
      now,
      lang: 'pl',
      nutriProfile: {
        overallTolerance: 72,
        allMeals: [
          { name: 'Owsianka z borówkami', count: 4, toleranceScore: 54, category: 'tricky' },
        ],
      },
    },
    4
  );

  const memoryCard = reliableList.find((c) => c.mode === 'meal_history_effect');
  assert.ok(memoryCard);
  assert.equal(memoryCard.priority, 'attention');
  assert.ok(memoryCard.chips.some((ch) => ch.label === 'Stabilność' && ch.value === '54/100'));

  const unreliableList = computeCureFocusList(
    {
      logs,
      iob: 3.5,
      cob: 30,
      now,
      lang: 'pl',
      nutriProfile: {
        overallTolerance: 72,
        allMeals: [
          { name: 'Owsianka z borówkami', count: 1, toleranceScore: 54, category: 'tricky' },
        ],
      },
    },
    4
  );

  const cardWithoutReliableNutri = unreliableList.find((c) => c.mode === 'meal_history_effect');
  assert.ok(cardWithoutReliableNutri);
  assert.equal(cardWithoutReliableNutri.priority, 'normal');
  assert.ok(!cardWithoutReliableNutri.chips.some((ch) => ch.label === 'Stabilność'));
});

test('Cure pokazuje forecast_watch przy wysokiej pewności GlikoSense (accuracy >= 70) i ignoruje przy niskiej', () => {
  const now = new Date(2026, 11, 18, 14, 0, 0).getTime();
  const logs: LogEntry[] = [
    { id: 'g1', type: 'glucose', value: 112, timestamp: now - 5 * 60_000 },
  ];

  const withReliableForecast = computeCureFocusList(
    {
      logs,
      iob: 1.5,
      cob: 10,
      now,
      lang: 'pl',
      forecast: {
        predictedNextHour: 76,
        predictedTrough: { value: 64, minutesFromNow: 55 },
        accuracy: 82,
        datasetSize: 45,
        riskOfHypo: true,
        updatedAt: now - 2 * 60_000,
      },
    },
    4
  );

  const watchCard = withReliableForecast.find((c) => c.mode === 'forecast_watch');
  assert.ok(watchCard);
  assert.equal(watchCard.priority, 'attention');
  assert.ok(watchCard.chips.some((ch) => ch.label === 'Pewność' && ch.value === '82%'));

  const withLowConfidenceForecast = computeCureFocusList(
    {
      logs,
      iob: 1.5,
      cob: 10,
      now,
      lang: 'pl',
      forecast: {
        predictedNextHour: 76,
        predictedTrough: { value: 64, minutesFromNow: 55 },
        accuracy: 45,
        datasetSize: 45,
        riskOfHypo: true,
        updatedAt: now - 2 * 60_000,
      },
    },
    4
  );

  assert.ok(!withLowConfidenceForecast.some((c) => c.mode === 'forecast_watch'));
});

test('buildLocalIntelligenceSummary łączy wiarygodne dania z GlikoSense i obserwacje Cure dla Gemini 4', () => {
  const now = Date.now();
  const logs: LogEntry[] = [
    { id: 'm1', type: 'meal', value: 40, notes: 'Kanapka', timestamp: now - 40 * 60_000 },
  ];
  const summary = buildLocalIntelligenceSummary(logs, undefined, {
    overallTolerance: 84,
    goldenMeals: [{ name: 'Owsianka', count: 5, toleranceScore: 91, category: 'golden' }],
    trickyMeals: [{ name: 'Pizza', count: 1, toleranceScore: 42, category: 'tricky' }],
  });

  assert.ok(summary.includes('ogólna stabilność posiłków: 84/100'));
  assert.ok(summary.includes('Owsianka (91/100, 5x)'));
  assert.ok(!summary.includes('Pizza'));
  assert.ok(summary.includes('Cure (bieżące obserwacje nawyków):'));
});

test('Cure pokazuje weekly_summary w niedzielę wieczór i liczy TIR 7d, posiłki oraz wymiany', () => {
  // Niedziela 2026-12-27 19:00 lokalnie
  const now = new Date(2026, 11, 27, 19, 0, 0).getTime();
  const logs: LogEntry[] = [];
  for (let i = 0; i < 16; i++) {
    logs.push({
      id: `wg_${i}`,
      type: 'glucose',
      value: i < 12 ? 120 : 210, // 75% w zakresie 70-180
      timestamp: now - (i * 6 + 1) * 3_600_000,
    });
  }
  logs.push({ id: 'wm1', type: 'meal', value: 45, timestamp: now - 24 * 3_600_000 });
  logs.push({ id: 'wm2', type: 'meal', value: 50, timestamp: now - 48 * 3_600_000 });
  logs.push({ id: 'ws1', type: 'site_change', value: 0, timestamp: now - 72 * 3_600_000 });

  const sundayList = computeCureFocusList({ logs, iob: 0, cob: 0, now, lang: 'pl' }, 6);
  const card = sundayList.find((c) => c.mode === 'weekly_summary');
  assert.ok(card);
  assert.equal(card.chips.find((c) => c.label === 'TIR 7d')?.value, '75%');
  assert.equal(card.chips.find((c) => c.label === 'Posiłki')?.value, '2');
  assert.equal(card.chips.find((c) => c.label === 'Wymiany')?.value, '1');
  assert.equal(card.actionTab, 'statistics');

  // Środa 14:00 -> nie powinno być weekly_summary
  const wed = new Date(2026, 11, 23, 14, 0, 0).getTime();
  const wedList = computeCureFocusList({ logs, iob: 0, cob: 0, now: wed, lang: 'pl' }, 6);
  assert.ok(!wedList.some((c) => c.mode === 'weekly_summary'));
});
