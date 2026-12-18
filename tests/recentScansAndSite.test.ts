import test from 'node:test';
import assert from 'node:assert/strict';
import { extractInfusionSite } from '../src/lib/utils.ts';
import { appendRecentAiScan, SavedAiMealScan } from '../src/stores/useMealPlateStore.ts';

test('extractInfusionSite odczytuje pole site i różne formaty notatek logu', () => {
  assert.equal(
    extractInfusionSite({ site: 'Prawy pośladek', notes: 'Wymiana wkłucia - Lewy brzuch' }),
    'Prawy pośladek',
  );

  assert.equal(
    extractInfusionSite({ notes: 'Wymiana wkłucia - Prawy brzuch (Smart Equipment)' }),
    'Prawy brzuch',
  );

  assert.equal(
    extractInfusionSite({ notes: 'Miejsce: Lewe ramię' }),
    'Lewe ramię',
  );

  assert.equal(
    extractInfusionSite({ notes: 'Zmiana zestawu (Prawe udo)' }),
    'Prawe udo',
  );
});

test('extractInfusionSite ignoruje zbiorniczek i zwraca fallback dla pustych danych', () => {
  assert.equal(
    extractInfusionSite({ site: 'Wymiana zbiorniczka', notes: 'Wymiana zbiorniczka - Zbiorniczek' }),
    'Lewy brzuch',
  );

  assert.equal(extractInfusionSite(undefined), 'Lewy brzuch');
  assert.equal(extractInfusionSite(''), 'Lewy brzuch');
});

test('appendRecentAiScan utrzymuje limit 10 skanów i chroni limit localStorage dla starszych zdjęć', () => {
  const bigPhoto = 'data:image/jpeg;base64,' + 'A'.repeat(90_000);
  const smallPhoto = 'data:image/jpeg;base64,abc123';

  let list: SavedAiMealScan[] = [];
  for (let i = 1; i <= 12; i++) {
    const res = appendRecentAiScan(list, {
      id: `scan_${i}`,
      source: i % 2 === 0 ? 'menu' : 'plate',
      photo: i === 5 ? smallPhoto : bigPhoto,
      result: { item: i },
      timestamp: 1000 + i,
    });
    list = res.next;
  }

  assert.equal(list.length, 10);
  assert.equal(list[0].id, 'scan_12');
  assert.equal(list[9].id, 'scan_3');

  // 4 najnowsze (indeksy 0..3) zachowują pełne zdjęcia Base64
  for (let idx = 0; idx < 4; idx++) {
    assert.ok(list[idx].photo !== null, `Pozycja ${idx} powinna zachować zdjęcie`);
  }

  // Od indeksu 4 wzwyż ciężkie zdjęcia (>80k) są przycinane do null
  for (let idx = 4; idx < list.length; idx++) {
    if (list[idx].id === 'scan_5') {
      assert.equal(list[idx].photo, smallPhoto);
    } else {
      assert.equal(list[idx].photo, null, `Ciężkie zdjęcie na pozycji ${idx} powinno zostać wyczyszczone`);
    }
  }
});
