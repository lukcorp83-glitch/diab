import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PET_EVOLUTIONS,
  EXPEDITIONS,
  EXPEDITION_GEAR,
  PET_WINGS,
  PET_TAILS,
  PET_GEAR_ACCESSORIES,
  PET_COLORS,
  PET_AURAS,
  GARDEN_DECORS,
  ALBUM_STICKERS,
  getPetEvolution,
  calculateLevelProgress,
  calculateExpeditionDurationMs,
  isExpeditionUnlocked,
} from '../src/data/petWorldData.ts';

test('Ewolucje towarzysza poprawnie mapują poziomy na etapy', () => {
  assert.equal(PET_EVOLUTIONS.length, 4);
  assert.equal(getPetEvolution(1).stage, 'sprout');
  assert.equal(getPetEvolution(3).stage, 'sprout');
  assert.equal(getPetEvolution(4).stage, 'explorer');
  assert.equal(getPetEvolution(7).stage, 'explorer');
  assert.equal(getPetEvolution(8).stage, 'guardian');
  assert.equal(getPetEvolution(12).stage, 'guardian');
  assert.equal(getPetEvolution(13).stage, 'master');
  assert.equal(getPetEvolution(25).stage, 'master');
});

test('calculateLevelProgress poprawnie liczy wielokrotne awanse i wykrywa ewolucję', () => {
  // Brak awansu
  const noUp = calculateLevelProgress(1, 20, 30);
  assert.equal(noUp.nextLevel, 1);
  assert.equal(noUp.nextXp, 50);
  assert.equal(noUp.leveledUp, false);
  assert.equal(noUp.evolved, false);

  // Przejście przez poziom 3 -> 4 wyzwala ewolucję (sprout -> explorer)
  const evo1 = calculateLevelProgress(3, 250, 60);
  assert.equal(evo1.nextLevel, 4);
  assert.equal(evo1.nextXp, 10);
  assert.equal(evo1.leveledUp, true);
  assert.equal(evo1.evolved, true);
  assert.equal(evo1.prevEvolution.stage, 'sprout');
  assert.equal(evo1.nextEvolution.stage, 'explorer');

  // Wielokrotny skok XP (1 -> 3) bez zmiany etapu
  const multi = calculateLevelProgress(1, 0, 310);
  assert.equal(multi.nextLevel, 3);
  assert.equal(multi.nextXp, 10);
  assert.equal(multi.leveledUp, true);
  assert.equal(multi.evolved, false);
});

test('Blokady poziomów wypraw działają zgodnie z wymaganym minLevel', () => {
  const berryForest = EXPEDITIONS.find((e) => e.id === 'berry_forest');
  const crystalCave = EXPEDITIONS.find((e) => e.id === 'crystal_cave');
  assert.ok(berryForest);
  assert.ok(crystalCave);

  assert.equal(isExpeditionUnlocked(berryForest, 1), true);
  assert.equal(isExpeditionUnlocked(crystalCave, 1), false);
  assert.equal(isExpeditionUnlocked(crystalCave, crystalCave.minLevel || 6), true);

  // Wyprawy powinny mieć rosnące lub dodatnie progi poziomów
  for (const exp of EXPEDITIONS) {
    assert.ok(exp.durationMs > 0);
    assert.ok(exp.rewardCoins > 0);
    assert.ok((exp.minLevel || 1) >= 1);
  }
});

test('Ekwipunek wyprawowy realnie skraca czas wyprawy i ma zdefiniowane bonusy', () => {
  const compass = EXPEDITION_GEAR.find((g) => g.id === 'magic_compass');
  assert.ok(compass);
  assert.equal(compass.timeMultiplier, 0.75);

  const baseDuration = 60 * 60 * 1000; // 1h
  assert.equal(calculateExpeditionDurationMs(baseDuration, 'none'), baseDuration);
  assert.equal(calculateExpeditionDurationMs(baseDuration, 'magic_compass'), 45 * 60 * 1000);
  // Minimalny próg bezpieczeństwa 60s
  assert.equal(calculateExpeditionDurationMs(30_000, 'magic_compass'), 60_000);
});

test('Powiązania odblokowań wypraw i naklejek wskazują na istniejące elementy świata', () => {
  const stickerIds = new Set(ALBUM_STICKERS.map((s) => s.id));
  const wingIds = new Set(PET_WINGS.map((w) => w.id));
  const tailIds = new Set(PET_TAILS.map((t) => t.id));
  const accIds = new Set(PET_GEAR_ACCESSORIES.map((a) => a.id));
  const colorIds = new Set(PET_COLORS.map((c) => c.id));
  const auraIds = new Set(PET_AURAS.map((a) => a.id));
  const decorIds = new Set(GARDEN_DECORS.map((d) => d.id));
  const gearIds = new Set(EXPEDITION_GEAR.map((g) => g.id));

  for (const exp of EXPEDITIONS) {
    assert.ok(stickerIds.has(exp.stickerId), `Brak naklejki ${exp.stickerId}`);
    if (exp.unlockWingId) assert.ok(wingIds.has(exp.unlockWingId));
    if (exp.unlockTailId) assert.ok(tailIds.has(exp.unlockTailId));
    if (exp.unlockAccessoryId) assert.ok(accIds.has(exp.unlockAccessoryId));
    if (exp.unlockColorId) assert.ok(colorIds.has(exp.unlockColorId));
    if (exp.unlockAuraId) assert.ok(auraIds.has(exp.unlockAuraId));
    if (exp.unlockDecorId) assert.ok(decorIds.has(exp.unlockDecorId));
    if (exp.unlockGearId) assert.ok(gearIds.has(exp.unlockGearId));
  }
});
