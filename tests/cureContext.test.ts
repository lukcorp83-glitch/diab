import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCureFocus,
  detectLearnedMealHabit,
  computeMorningNightSummary,
  computeWeeklyComparison,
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
