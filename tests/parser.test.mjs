import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseProductPage,
  parseTestEntries,
  parseGermanPrice,
  gradeLabel,
  sortProducts,
  mergeProducts,
  mergeProduct,
  normalizeText
} from '../scripts/parser.mjs';

const URL_BOSE =
  'https://www.idealo.de/preisvergleich/OffersOfProduct/207829082_-quietcomfort-ultra-2-generation-bose.html';

const boseHtml = `<!doctype html><html lang="de"><head>
<meta property="og:image" content="https://cdn.idealo.com/folder/Product/207829/0/207829082/s1_produktbild_max/bose.jpg">
<title>Bose QuietComfort Ultra (2. Generation) ab 310,09&nbsp;€ (Dezember 2026) | idealo.de</title>
</head><body>
<h1 id="oopStage-title"><span>Bose QuietComfort Ultra (2. Generation)</span></h1>
<div class="productTests-total">Durchschnittsnote aus 25 Tests<span class="placement-rank">gut (1,7)</span></div>
<ul class="productTests-list">
  <li class="productTests-listItem row">
    <div class="productTests-listItemTest">
      <span class="placement-rank">gut (1,7)</span>
      Fazit: Ein starker Transparenzmodus und ein guter Klang. <br>
      <a class="productTests-listItemTestLink" href="/offerpage/redirect/testreport/1">Audio Vision online (02.03.26)</a>
    </div>
  </li>
  <li class="productTests-listItem row">
    <div class="productTests-listItemTest">
      <span class="placement-rank">gut (1,6)</span>
      Fazit: Der Kopfhörer liefert einen sehr guten Sound und besitzt eine hervorragende Geräuschunterdrückung. <br>
      <a class="productTests-listItemTestLink" href="/offerpage/redirect/testreport/2">Stiftung Warentest online (28.01.26)</a>
    </div>
  </li>
  <li class="productTests-listItem row">
    <div class="productTests-listItemTest">
      <span class="placement-rank">gut (1,7)</span>
      Fazit: Ein früherer Testeintrag der Stiftung. <br>
      <a class="productTests-listItemTestLink" href="/offerpage/redirect/testreport/3">Stiftung Warentest online (04.12.24)</a>
    </div>
  </li>
</ul>
</body></html>`;

test('nimmt die einzelne Stiftung-Warentest-Note, nicht die idealo-Durchschnittsnote', () => {
  const product = parseProductPage({ html: boseHtml, url: URL_BOSE, retrievedAt: '2026-12-04' });
  assert.equal(product.warentest.grade, 1.6);
  assert.equal(product.warentest.gradeText, 'gut (1,6)');
  assert.equal(product.warentest.label, 'gut');
  assert.equal(product.warentest.date, '2026-01-28');
  assert.equal(product.idealoGrade, 1.7);
  assert.equal(product.idealoTestCount, 25);
});

test('wählt bei mehreren Stiftung-Einträgen den neuesten', () => {
  const product = parseProductPage({ html: boseHtml, url: URL_BOSE });
  assert.equal(product.warentest.date, '2026-01-28');
  assert.equal(product.warentest.history.length, 1);
  assert.equal(product.warentest.history[0].date, '2024-12-04');
});

test('liest Name, Preis, Marke und Bild', () => {
  const product = parseProductPage({ html: boseHtml, url: URL_BOSE });
  assert.equal(product.name, 'Bose QuietComfort Ultra (2. Generation)');
  assert.equal(product.price, 310.09);
  assert.equal(product.priceText, '310,09 €');
  assert.equal(product.brand, 'Bose');
  assert.match(product.image, /^https:\/\/cdn\.idealo\.com\//);
  assert.equal(product.id, '207829082');
});

test('liest die idealo-Durchschnittsnote auch bei verschachtelten Referenzzeilen', () => {
  const html = `<html><head><title>Bose QuietComfort Ultra ab 269,00&nbsp;€ | idealo.de</title></head><body>
    <h1 id="oopStage-title"><span>Bose QuietComfort Ultra</span></h1>
    <div class="placement placement--productTests">
      <div class="placement-reference">Durchschnittsnote aus 26 Tests</div>
      <span class="placement-rank">gut (1,5)</span>
    </div>
    <ul><li class="productTests-listItem row"><div><span class="placement-rank">gut (2,0)</span>
    Fazit: Test. <br><a class="productTests-listItemTestLink" href="/x">Andere Quelle online (01.05.25)</a></div></li></ul>
    </body></html>`;
  const product = parseProductPage({
    html,
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/203265148_-quietcomfort-ultra-bose.html'
  });
  assert.equal(product.idealoGrade, 1.5);
  assert.equal(product.idealoTestCount, 26);
  assert.equal(product.warentest, null);
});

test('Produkt ohne Stiftung-Warentest-Eintrag liefert warentest: null', () => {
  const html = `<html><head><title>Sony WH-1000XM5 ab 199,00 € | idealo.de</title></head>
    <body><h1 id="oopStage-title"><span>Sony WH-1000XM5</span></h1>
    <div class="productTests-total">Durchschnittsnote aus 34 Tests<span class="placement-rank">sehr gut (1,4)</span></div>
    <ul><li class="productTests-listItem row"><div><span class="placement-rank">sehr gut (1,4)</span>
    Fazit: Klang stark. <br><a class="productTests-listItemTestLink" href="/x">Audiovision online (23.08.26)</a></div></li></ul>
    </body></html>`;
  const product = parseProductPage({
    html,
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/201949755_-wh-1000xm5-sony.html'
  });
  assert.equal(product.warentest, null);
  assert.equal(product.idealoGrade, 1.4);
});

test('verarbeitet geschützte Leerzeichen und HTML-Entities', () => {
  assert.equal(normalizeText('Stiftung&nbsp;Warentest\u00a0online'), 'Stiftung Warentest online');
  const entries = parseTestEntries(
    '<li class="productTests-listItem row"><span class="placement-rank">sehr gut (1,5)</span>' +
      'Fazit: Top &amp; gut.<br><a class="productTests-listItemTestLink" href="/t">Stiftung Warentest online (16.12.25)</a></li>'
  );
  assert.equal(entries.length, 1);
  assert.equal(entries[0].tester, 'Stiftung Warentest online');
  assert.equal(entries[0].verdict, 'Fazit: Top & gut.');
  assert.equal(entries[0].date, '2025-12-16');
  assert.equal(entries[0].dateText, '16.12.2025');
});

test('parst deutsche Preisformate', () => {
  assert.equal(parseGermanPrice('1.234,56 €'), 1234.56);
  assert.equal(parseGermanPrice('43,90'), 43.9);
  assert.equal(parseGermanPrice(''), null);
});

test('ordnet Stiftung-Warentest-Noten den richtigen Labels zu', () => {
  assert.equal(gradeLabel(1.3), 'sehr gut');
  assert.equal(gradeLabel(1.6), 'gut');
  assert.equal(gradeLabel(3.0), 'befriedigend');
  assert.equal(gradeLabel(4.0), 'ausreichend');
  assert.equal(gradeLabel(5.0), 'mangelhaft');
  assert.equal(gradeLabel(5.5), 'mangelhaft');
  assert.equal(gradeLabel(5.6), 'sehr mangelhaft');
  assert.equal(gradeLabel(6.0), 'sehr mangelhaft');
});

test('sortiert nach Note und bei Gleichstand nach Preis', () => {
  const sorted = sortProducts([
    { name: 'A', warentest: { grade: 2.0 }, price: 99 },
    { name: 'B', warentest: { grade: 1.5 }, price: 150 },
    { name: 'C', warentest: { grade: 2.0 }, price: 49 }
  ]);
  assert.deepEqual(sorted.map((item) => item.name), ['B', 'C', 'A']);
});

test('liest Produktdaten (Bauform, ANC, Akku, Gewicht, Bluetooth) von der Seite', () => {
  const html = `<html><head><title>Sony WH-1000XM6 ab 322,99&nbsp;€ (Dezember 2026) | Vergleiche 108 Angebote auf idealo.de</title></head><body>
    <h1 id="oopStage-title"><span>Sony WH-1000XM6</span></h1>
    <table><tr><td>Trageweise</td><td>Over-Ear</td></tr><tr><td>Gewicht</td><td>254&nbsp;g</td></tr></table>
    <span>40 h Akkulaufzeit</span><span>Bluetooth 5.3</span><span>aktive Geräuschunterdrückung</span>
    <div class="productTests-total"><div>Durchschnittsnote aus 44 Tests</div><span class="placement-rank">sehr gut (1,4)</span></div>
    <ul><li class="productTests-listItem row"><span class="placement-rank">sehr gut (1,5)</span>
    Fazit: Stark. <br><a class="productTests-listItemTestLink" href="/t">Stiftung Warentest online (16.12.25)</a></li></ul>
    </body></html>`;
  const product = parseProductPage({
    html,
    url: 'https://www.idealo.de/preisvergleich/OffersOfProduct/206509477_-wh-1000xm6-sony.html'
  });
  assert.equal(product.form, 'Bügel');
  assert.equal(product.anc, true);
  assert.equal(product.batteryHours, 40);
  assert.equal(product.weightGrams, 254);
  assert.equal(product.bluetooth, '5.3');
  assert.equal(product.offers, 108);
});

test('erhält beim Zusammenführen gepflegte Felder und lokale Bilder', () => {
  const current = {
    id: '1',
    name: 'Sony WH-1000XM6',
    form: 'Bügel',
    anc: true,
    batteryHours: 40,
    weightGrams: 254,
    image: 'assets/products/1.jpg',
    price: 322.99,
    warentest: { grade: 1.5, date: '2025-12-16', history: [{ grade: 1.6, date: '2024-01-01' }] }
  };
  const incoming = {
    id: '1',
    name: 'Sony WH-1000XM6',
    brand: 'Sony',
    form: null,
    anc: null,
    batteryHours: null,
    weightGrams: null,
    image: 'https://cdn.idealo.com/x.jpg',
    price: 310,
    warentest: { grade: 1.5, date: '2025-12-16', verdict: 'Neu', history: [] }
  };
  const merged = mergeProduct(current, incoming);
  assert.equal(merged.form, 'Bügel');
  assert.equal(merged.anc, true);
  assert.equal(merged.batteryHours, 40);
  assert.equal(merged.image, 'assets/products/1.jpg');
  assert.equal(merged.price, 310);
  assert.equal(merged.warentest.history[0].grade, 1.6);
  assert.equal(merged.warentest.verdict, 'Neu');
});

test('führt neue Produkte mit dem Datensatz zusammen, ohne Duplikate', () => {
  const existing = [
    { id: '1', name: 'Alt', price: 100, warentest: { grade: 2.2 } },
    { id: '2', name: 'Bleibt', price: 50, warentest: { grade: 1.9 } }
  ];
  const incoming = [
    { id: '1', name: 'Alt', price: 90, warentest: { grade: 1.7 } },
    { id: '3', name: 'Neu', price: 70, warentest: { grade: 1.5 } }
  ];
  const merged = mergeProducts(existing, incoming);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged.map((item) => item.name), ['Neu', 'Alt', 'Bleibt']);
  assert.equal(merged.find((item) => item.id === '1').price, 90);
});
