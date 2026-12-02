import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProductPage, sortProducts } from '../scripts/parser.mjs';

const boseText = `
Testberichte - von uns für Dich zusammengefasst
Durchschnittsnote aus 23 Tests
gut (1,7)
Image
gut (1,6)
gut (1,6)
Fazit: Der Kopfhörer liefert einen sehr guten Sound. Die Akkulaufzeit beträgt 36 Stunden.
Stiftung Warentest online (28.01.26)
`;

test('nimmt die einzelne Stiftung-Warentest-Note und nicht die idealo-Durchschnittsnote', () => {
  const product = parseProductPage({
    text: `Bose QuietComfort Ultra Kopfhörer ab 305,99 € ${boseText}`,
    name: 'Bose QuietComfort Ultra (2. Generation)',
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/example.html'
  });
  assert.equal(product.warentestGrade, 1.6);
  assert.equal(product.warentestGradeText, '1,6');
  assert.equal(product.testDate, '28.01.26');
  assert.equal(product.price, 305.99);
});

test('liest eine Stiftung-Warentest-Note 2,5', () => {
  const product = parseProductPage({
    text: 'JLab GO POP ANC Kopfhörer ab 27,99 € Testberichte - von uns für Dich zusammengefasst Durchschnittsnote aus 3 Tests gut (2,3) gut (2,5) gut (2,5) Fazit: Die Klangqualität ist in Ordnung. Stiftung Warentest online (28.01.26)',
    name: 'JLab GO POP ANC',
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/example2.html'
  });
  assert.equal(product.warentestGrade, 2.5);
  assert.equal(product.price, 27.99);
});

test('ignoriert Produkte ohne einzelnen Stiftung-Warentest-Eintrag', () => {
  const product = parseProductPage({
    text: 'Kopfhörer ab 49,99 € Testberichte Durchschnittsnote gut (1,7) von 5 Tests.',
    name: 'Beispiel Kopfhörer',
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/example3.html'
  });
  assert.equal(product, null);
});

test('sortiert zuerst nach Note und bei gleicher Note nach Preis', () => {
  const sorted = sortProducts([
    { name: 'A', warentestGrade: 2.0, price: 99 },
    { name: 'B', warentestGrade: 1.5, price: 150 },
    { name: 'C', warentestGrade: 2.0, price: 49 }
  ]);
  assert.deepEqual(sorted.map(item => item.name), ['B', 'C', 'A']);
});
