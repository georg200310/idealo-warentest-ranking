import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildFormOptions,
  buildSpecRows,
  compareByGrade,
  gradeClass,
  gradeOrder,
  idealoAverageText,
  summarize
} from '../scripts/ui-model.mjs';

const formatNumber = (value) => String(value).replace('.', ',');

test('Bauform-Chips tragen den Namen als Label und die Anzahl als Wert', () => {
  const chips = buildFormOptions([
    { form: 'In-Ear' },
    { form: 'In-Ear' },
    { form: 'Bügel' },
    {}
  ]);
  assert.deepEqual(chips, [
    ['alle', 'Alle', 4],
    ['In-Ear', 'In-Ear', 2],
    ['Bügel', 'Bügel', 1],
    ['Kopfhörer', 'Kopfhörer', 1]
  ]);
  for (const [, label, count] of chips) {
    assert.equal(typeof label, 'string');
    assert.equal(typeof count, 'number');
    assert.ok(!label.includes('undefined'));
  }
});

test('Detailzeilen unterscheiden kein ANC, fehlende Werte und echte Angaben', () => {
  const rows = new Map(
    buildSpecRows(
      {
        brand: 'Apple',
        form: 'In-Ear',
        anc: false,
        batteryHours: null,
        weightGrams: 5,
        bluetooth: null
      },
      formatNumber
    )
  );
  assert.equal(rows.get('Geräuschunterdrückung'), 'nein (kein ANC)');
  assert.equal(rows.get('Akkulaufzeit'), 'keine Angabe');
  assert.equal(rows.get('Gewicht'), '5 g');
  assert.equal(rows.get('Bluetooth'), 'keine Angabe');

  const unknown = new Map(buildSpecRows({ anc: null }, formatNumber));
  assert.equal(unknown.get('Geräuschunterdrückung'), 'keine Angabe');
});

test('idealo-Durchschnitt wird aus der Zahl formatiert, nicht aus dem Seed-Text', () => {
  assert.equal(
    idealoAverageText({ idealoGrade: 1.4, idealoTestCount: 44 }, formatNumber),
    'sehr gut (1,4) (44 Tests)'
  );
  assert.equal(idealoAverageText({ idealoGrade: 2.3 }, formatNumber), 'gut (2,3)');
  assert.equal(idealoAverageText({ idealoGrade: null, idealoGradeText: 'alt' }), 'alt');
  assert.equal(idealoAverageText({ idealoGrade: null }), 'keine Angabe');
});

test('Kennzahlen bleiben bei leerem Datensatz leer', () => {
  assert.deepEqual(summarize([]), { count: 0, graded: 0, best: null, cheapest: null });
  const { best, cheapest, count, graded } = summarize([
    { name: 'A', price: 300, warentest: { grade: 1.6 } },
    { name: 'B', price: 100, warentest: { grade: 1.5 } },
    { name: 'C', price: 50, warentest: { grade: 2.0 } }
  ]);
  assert.equal(count, 3);
  assert.equal(graded, 3);
  assert.equal(best.name, 'B');
  assert.equal(cheapest.name, 'C');
});

test('Notenskala deckt auch sehr mangelhaft ab', () => {
  assert.deepEqual(gradeOrder, [
    'sehr gut',
    'gut',
    'befriedigend',
    'ausreichend',
    'mangelhaft',
    'sehr mangelhaft'
  ]);
  assert.equal(gradeClass('sehr mangelhaft'), 'g-sehr-mangelhaft');
  assert.equal(gradeClass('Mangelhaft'), 'g-mangelhaft');
  assert.equal(gradeClass(null), 'g-unbekannt');
});

test('Sortierung nach Note nutzt bei Gleichstand den Preis', () => {
  const list = [
    { name: 'teuer', price: 300, warentest: { grade: 1.5 } },
    { name: 'günstig', price: 100, warentest: { grade: 1.5 } },
    { name: 'besser', price: 500, warentest: { grade: 1.3 } }
  ].sort(compareByGrade);
  assert.deepEqual(list.map((product) => product.name), ['besser', 'günstig', 'teuer']);
});
