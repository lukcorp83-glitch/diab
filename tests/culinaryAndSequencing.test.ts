import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePlateCulinaryMatrix } from '../src/lib/culinaryMatrix.ts';
import { getPlateGroupedSequence } from '../src/lib/foodSequencing.ts';
import { PlateItem } from '../src/types.ts';

function makeItem(overrides: Partial<PlateItem> & { name: string }): PlateItem {
  return {
    id: overrides.id || overrides.name.toLowerCase().replace(/\s+/g, '_'),
    plateItemId: overrides.plateItemId || `pi_${overrides.name}`,
    name: overrides.name,
    carbs: overrides.carbs ?? 0,
    protein: overrides.protein ?? 0,
    fat: overrides.fat ?? 0,
    fiber: overrides.fiber ?? 0,
    gi: overrides.gi ?? 50,
    weight: overrides.weight ?? 100,
    category: overrides.category || 'Inne',
    ...overrides,
  };
}

test('analyzePlateCulinaryMatrix zwraca stan domyślny dla pustego talerza', () => {
  const res = analyzePlateCulinaryMatrix([]);
  assert.equal(res.hasAcidicBuffer, false);
  assert.equal(res.hasGelFiber, false);
  assert.equal(res.estimatedGastricTransitMinutes, 120);
  assert.equal(res.digestiveRestState, 'unknown');
});

test('analyzePlateCulinaryMatrix wykrywa bufor kwasowy, błonnik żelujący i różnicę tekstury', () => {
  const smoothie = analyzePlateCulinaryMatrix([
    makeItem({ name: 'Smoothie owocowe', carbs: 14, protein: 1, fat: 0.5, weight: 250 }),
  ]);
  assert.equal(smoothie.textureForm, 'liquid_smoothie');

  const bufferedMeal = analyzePlateCulinaryMatrix([
    makeItem({ name: 'Kapusta kiszona', carbs: 3, protein: 1, fat: 0.2, fiber: 3, weight: 100 }),
    makeItem({ name: 'Nasiona chia', carbs: 5, protein: 17, fat: 30, fiber: 34, weight: 30 }),
    makeItem({ name: 'Kurczak grillowany', carbs: 0, protein: 22, fat: 4, weight: 150 }),
  ]);
  assert.equal(bufferedMeal.hasAcidicBuffer, true);
  assert.equal(bufferedMeal.hasGelFiber, true);
  assert.equal(bufferedMeal.textureForm, 'solid');
  assert.ok(bufferedMeal.estimatedGastricTransitMinutes > smoothie.estimatedGastricTransitMinutes);
});

test('analyzePlateCulinaryMatrix rozpoznaje odstęp od ostatniego posiłku (MMC)', () => {
  const now = Date.now();
  const item = [makeItem({ name: 'Ryż brązowy', carbs: 28, protein: 3, fat: 1, weight: 120 })];

  const fasting = analyzePlateCulinaryMatrix(item, [
    { type: 'meal', timestamp: now - 5 * 60 * 60 * 1000, value: 40 },
  ]);
  assert.equal(fasting.digestiveRestState, 'fasting_cleared');

  const recent = analyzePlateCulinaryMatrix(item, [
    { type: 'meal', timestamp: now - 30 * 60 * 1000, value: 40 },
  ]);
  assert.equal(recent.digestiveRestState, 'recently_eaten');
});

test('getPlateGroupedSequence scala składniki kanapki w jedno danie złożone, zachowując warzywo na starcie', () => {
  const sequence = getPlateGroupedSequence([
    makeItem({ name: 'Chleb tostowy razowy', carbs: 42, protein: 8, fat: 3, category: 'Pieczywo', weight: 60 }),
    makeItem({ name: 'Salami', carbs: 1, protein: 20, fat: 28, category: 'Mięso', weight: 40 }),
    makeItem({ name: 'Sałata rzymska', carbs: 2, protein: 1, fat: 0.2, fiber: 2, category: 'Warzywa', weight: 50 }),
    makeItem({ name: 'Jabłko świeże', carbs: 12, protein: 0.3, fat: 0.2, category: 'Owoce', weight: 120 }),
  ]);

  const keys = sequence.map((s) => s.stepInfo.key);
  assert.deepEqual(keys, ['fiber', 'composite', 'dessert']);
});

test('getPlateGroupedSequence porządkuje klasyczny posiłek rozdzielny w kolejności 1 -> 2 -> 3 -> 4', () => {
  const sequence = getPlateGroupedSequence([
    makeItem({ name: 'Ryż basmati', carbs: 28, protein: 3, fat: 0.5, category: 'Zboża', weight: 150 }),
    makeItem({ name: 'Pierś z kurczaka', carbs: 0, protein: 23, fat: 2, category: 'Mięso', weight: 150 }),
    makeItem({ name: 'Brokuł gotowany', carbs: 4, protein: 3, fat: 0.4, fiber: 3, category: 'Warzywa', weight: 120 }),
    makeItem({ name: 'Czekolada mleczna', carbs: 55, protein: 7, fat: 30, category: 'Słodycze', weight: 20 }),
  ]);

  assert.deepEqual(
    sequence.map((s) => s.stepInfo.step),
    [1, 2, 3, 4],
  );
});
