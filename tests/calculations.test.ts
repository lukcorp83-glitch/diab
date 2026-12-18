import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMealAbsorptionTime,
  getCumulativeAbsorption,
  calculateCOB,
  calculateIOB,
  getEffectiveIOB,
} from '../src/lib/utils.ts';
import {
  normalizeTrendToArrow,
  calculatePreBolusWaitTime,
} from '../src/services/preBolusMath.ts';
import { LogEntry } from '../src/types.ts';

test('getCumulativeAbsorption deduplikuje posiłek i powiązany bolus z tej samej minuty', () => {
  const now = Date.now();
  const mealTime = now - 30 * 60 * 1000;

  const logs: LogEntry[] = [
    {
      id: 'm1',
      type: 'meal',
      value: 40, // 4 WW
      protein: 15,
      fat: 10,
      timestamp: mealTime,
    },
    {
      id: 'b1',
      type: 'bolus',
      value: 4,
      timestamp: mealTime + 10_000, // ta sama minuta
      linkedMeal: {
        name: 'Kanapka',
        carbs: 40,
        protein: 15,
        fat: 10,
      },
    },
  ];

  const state = getCumulativeAbsorption(logs, now);
  assert.equal(state.isAbsorbing, true);
  assert.equal(state.activeMeals.length, 1);
  assert.equal(state.totalActiveWW, 4);
});

test('getCumulativeAbsorption sumuje dwa różne aktywne posiłki', () => {
  const now = Date.now();
  const logs: LogEntry[] = [
    { id: 'm1', type: 'meal', value: 30, timestamp: now - 60 * 60 * 1000 },
    { id: 'm2', type: 'carbs', value: 20, timestamp: now - 15 * 60 * 1000 },
  ];

  const state = getCumulativeAbsorption(logs, now);
  assert.equal(state.isAbsorbing, true);
  assert.equal(state.activeMeals.length, 2);
  assert.equal(state.totalActiveWW, 5);
});

test('calculateCOB uwzględnia dłuższe okno wchłaniania dla posiłków WBT', () => {
  const now = Date.now();
  // Pizza 4h temu (dużo WBT -> czas wchłaniania 8h)
  const pizzaTime = now - 4 * 60 * 60 * 1000;
  const pizzaLog: LogEntry = {
    id: 'pizza',
    type: 'meal',
    value: 60, // 6 WW
    protein: 35,
    fat: 30, // (35*4 + 30*9)/100 = 4.1 WBT -> 8h
    timestamp: pizzaTime,
  };

  assert.equal(getMealAbsorptionTime(6, 4.1), 8);
  const cob = calculateCOB([pizzaLog], 180);
  assert.ok(cob > 25 && cob < 35, `Oczekiwano ~30g COB w połowie 8h wchłaniania, otrzymano ${cob}`);
});

test('getEffectiveIOB bezpiecznie łączy IOB lokalne i z pompy', () => {
  const now = Date.now();
  const logs: LogEntry[] = [
    { id: 'b1', type: 'bolus', value: 5, timestamp: now - 5 * 60 * 1000 },
  ];

  const localIob = calculateIOB(logs, 4);
  assert.ok(localIob > 4.5);

  // Gdy pompa nie zsynchronizowała jeszcze świeżego bolusa (<15 min)
  const effective = getEffectiveIOB(logs, {
    activeInsulin: 1.0,
    lastUpdate: { seconds: Math.floor(now / 1000) },
  }, 4);
  assert.ok(Math.abs(effective - localIob) < 0.001);
});

test('normalizeTrendToArrow zamienia techniczne nazwy Nightscout/xDrip na strzałki', () => {
  assert.equal(normalizeTrendToArrow('FortyFiveUp'), '↗');
  assert.equal(normalizeTrendToArrow('DoubleDown'), '↓↓');
  assert.equal(normalizeTrendToArrow('Flat'), '→');
  assert.equal(normalizeTrendToArrow('SingleUp'), '↑');
});

test('calculatePreBolusWaitTime zeruje czas przy niskiej normie i spadku', () => {
  const lowDrop = calculatePreBolusWaitTime(95, 'SingleDown');
  assert.equal(lowDrop.waitMinutes, 0);

  const highRise = calculatePreBolusWaitTime(185, 'DoubleUp');
  assert.ok(highRise.waitMinutes >= 20 && highRise.waitMinutes <= 40);

  const ultraFast = calculatePreBolusWaitTime(120, 'Flat', 'Fiasp');
  assert.ok(ultraFast.waitMinutes < 10);
});
