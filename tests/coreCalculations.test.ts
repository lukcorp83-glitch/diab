import test from 'node:test';
import assert from 'node:assert/strict';
import {
  safeJsonParse,
  calculateIOB,
  getEffectiveIOB,
  calculateCOB,
  getCumulativeAbsorption,
} from '../src/lib/utils.ts';
import {
  normalizeTrendToArrow,
  calculatePreBolusWaitTime,
} from '../src/services/preBolusMath.ts';
import type { LogEntry } from '../src/types.ts';

test('safeJsonParse zwraca sparsowany obiekt lub bezpieczny fallback', () => {
  assert.deepEqual(safeJsonParse('{"a":1}', { a: 0 }), { a: 1 });
  assert.deepEqual(safeJsonParse(null, { a: 0 }), { a: 0 });
  assert.deepEqual(safeJsonParse('{broken-json', { ok: false }), { ok: false });
});

test('calculateIOB liczy aktywną insulinę z krzywej zaniku i deduplikuje okno 2-minutowe', () => {
  const bucketStart = Math.floor(Date.now() / 120_000) * 120_000;
  const logs: LogEntry[] = [
    { id: '1', type: 'bolus', value: 4, timestamp: bucketStart + 5_000 },
    { id: '2', type: 'bolus', value: 4, timestamp: bucketStart + 1_000 }, // ta sama 2-minutowa paczka
    { id: '3', type: 'bolus', value: 5, timestamp: bucketStart - 5 * 60 * 60 * 1000 }, // po 4h DIA -> ignorowane
  ];

  const iob = calculateIOB(logs, 4);
  assert.ok(iob > 3.9 && iob <= 4.01, `Oczekiwano IOB ~4.0, otrzymano ${iob}`);
});

test('getEffectiveIOB preferuje świeże dane pompy i chroni przed brakiem najnowszego bolusa z 15 min', () => {
  const now = Date.now();
  const freshPump = {
    activeInsulin: 2.2,
    lastUpdate: { seconds: Math.floor(now / 1000) - 60 },
  };
  const stalePump = {
    activeInsulin: 0.5,
    lastUpdate: { seconds: Math.floor(now / 1000) - 40 * 60 },
  };

  // Brak nowego bolusa w ostatnich 15 min -> ufa świeżej pompie
  const olderBolusLogs: LogEntry[] = [
    { id: 'b1', type: 'bolus', value: 4, timestamp: now - 30 * 60 * 1000 },
  ];
  assert.equal(getEffectiveIOB(olderBolusLogs, freshPump, 4), 2.2);

  // Świeży bolus z ostatnich 5 min jeszcze niezsynchronizowany z pompą -> bierze max(local, pump)
  const brandNewBolusLogs: LogEntry[] = [
    { id: 'b2', type: 'bolus', value: 5, timestamp: now - 2 * 60 * 1000 },
  ];
  const effectiveNew = getEffectiveIOB(brandNewBolusLogs, freshPump, 4);
  assert.ok(effectiveNew > 4.9, `Oczekiwano ~5.0, otrzymano ${effectiveNew}`);

  // Przestarzałe dane pompy (>20 min) -> wraca do obliczeń lokalnych
  const effectiveStale = getEffectiveIOB(brandNewBolusLogs, stalePump, 4);
  assert.ok(effectiveStale > 4.9, `Oczekiwano lokalnego IOB ~5.0, otrzymano ${effectiveStale}`);
});

test('calculateCOB liczy pozostałe węglowodany i pomija całkowicie wchłonięte posiłki', () => {
  const now = Date.now();
  const logs: LogEntry[] = [
    { id: 'm1', type: 'meal', value: 40, timestamp: now }, // świeże 40g
    { id: 'm2', type: 'meal', value: 30, timestamp: now - 6 * 60 * 60 * 1000 }, // stare -> 0
  ];

  const cob = calculateCOB(logs, 180);
  assert.ok(cob > 39.5 && cob <= 40.0, `Oczekiwano COB ~40g, otrzymano ${cob}`);
});

test('normalizeTrendToArrow konwertuje kody Nightscout na strzałki Unicode', () => {
  assert.equal(normalizeTrendToArrow('DoubleUp'), '↑↑');
  assert.equal(normalizeTrendToArrow('SingleUp'), '↑');
  assert.equal(normalizeTrendToArrow('FortyFiveUp'), '↗');
  assert.equal(normalizeTrendToArrow('Flat'), '→');
  assert.equal(normalizeTrendToArrow('FortyFiveDown'), '↘');
  assert.equal(normalizeTrendToArrow('SingleDown'), '↓');
  assert.equal(normalizeTrendToArrow('DoubleDown'), '↓↓');
});

test('calculatePreBolusWaitTime respektuje progi niskiej glikemii, trendy i typ insuliny', () => {
  // Niska glikemia < 80 -> brak odstępu
  assert.equal(calculatePreBolusWaitTime(72, '→', 'novorapid').waitMinutes, 0);

  // Norma <= 105 ze spadkiem -> brak odstępu
  assert.equal(calculatePreBolusWaitTime(98, '↓', 'novorapid').waitMinutes, 0);

  // Ultraszybka insulina (Fiasp) ma krótszy odstęp niż standardowa
  const fiasp = calculatePreBolusWaitTime(145, '→', 'fiasp').waitMinutes;
  const rapid = calculatePreBolusWaitTime(145, '→', 'novorapid').waitMinutes;
  assert.ok(fiasp < rapid, `Oczekiwano krótszego czasu dla Fiasp (${fiasp}) niż NovoRapid (${rapid})`);

  // Maksymalny odstęp nie przekracza 40 min
  const extreme = calculatePreBolusWaitTime(320, '↑↑', 'actrapid').waitMinutes;
  assert.ok(extreme <= 40, `Oczekiwano <= 40 min, otrzymano ${extreme}`);
});

test('calculateCOB i getCumulativeAbsorption pomijają posiłki scalone z bolusem (mergedIntoBolusId)', () => {
  const now = Date.now();
  const logs: LogEntry[] = [
    {
      id: 'b1',
      type: 'bolus',
      value: 2.2,
      timestamp: now,
      linkedMeal: { name: 'Śniadanie', carbs: 45, protein: 23, fat: 18 },
    },
    {
      id: 'm_dup',
      type: 'meal',
      value: 45,
      timestamp: now + 5_000,
      mergedIntoBolusId: 'b1',
    } as LogEntry,
  ];

  const cob = calculateCOB(logs, 180);
  assert.ok(cob > 44.5 && cob <= 45.0, `Oczekiwano COB ~45g bez dublowania, otrzymano ${cob}`);

  const absorption = getCumulativeAbsorption(logs, now);
  assert.equal(absorption.activeMeals.length, 1);
  assert.equal(absorption.totalActiveWW, 4.5);
});
