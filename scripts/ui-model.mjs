/**
 * Reine Darstellungslogik, die ohne DOM auskommt und deshalb direkt getestet
 * werden kann. `app.js` importiert diese Funktionen für Filter, Karten und
 * Detailansicht.
 */

export const gradeOrder = [
  'sehr gut',
  'gut',
  'befriedigend',
  'ausreichend',
  'mangelhaft',
  'sehr mangelhaft'
];

const gradeClasses = {
  'sehr gut': 'g-sehr-gut',
  gut: 'g-gut',
  befriedigend: 'g-befriedigend',
  ausreichend: 'g-ausreichend',
  mangelhaft: 'g-mangelhaft',
  'sehr mangelhaft': 'g-sehr-mangelhaft'
};

export function gradeClass(label) {
  return gradeClasses[String(label || '').toLowerCase()] || 'g-unbekannt';
}

export const priceValue = (product) =>
  Number.isFinite(product.price) ? product.price : Number.POSITIVE_INFINITY;

export const gradeValue = (product) =>
  Number.isFinite(product.warentest?.grade) ? product.warentest.grade : Number.POSITIVE_INFINITY;

/** Einheitliche Sortierung: Note aufsteigend, bei Gleichstand Preis aufsteigend. */
export function compareByGrade(a, b) {
  return gradeValue(a) - gradeValue(b) || priceValue(a) - priceValue(b);
}

/** Chips für die Bauform: Wert, sichtbares Label und Anzahl. */
export function buildFormOptions(products) {
  const counts = new Map();
  for (const product of products) {
    const form = product.form || 'Kopfhörer';
    counts.set(form, (counts.get(form) || 0) + 1);
  }
  const forms = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de'))
    .map(([form, count]) => [form, form, count]);
  return [['alle', 'Alle', products.length], ...forms];
}

const NO_DATA = 'keine Angabe';

/**
 * Zeilen der Detailansicht. Fehlende Werte werden ausdrücklich als
 * „keine Angabe“ ausgegeben; `anc: false` bedeutet „kein ANC“, nicht „unbekannt“.
 */
export function buildSpecRows(product, formatNumber = (value) => String(value)) {
  const number = (value, unit) =>
    Number.isFinite(value) ? `${formatNumber(value)} ${unit}` : NO_DATA;

  return [
    ['Marke', product.brand || NO_DATA],
    ['Bauform', product.form || NO_DATA],
    [
      'Geräuschunterdrückung',
      product.anc === true ? 'aktiv (ANC)' : product.anc === false ? 'nein (kein ANC)' : NO_DATA
    ],
    ['Akkulaufzeit', number(product.batteryHours, 'h')],
    ['Gewicht', number(product.weightGrams, 'g')],
    ['Bluetooth', product.bluetooth || NO_DATA]
  ];
}

const gradeLabels = [
  [1.5, 'sehr gut'],
  [2.5, 'gut'],
  [3.5, 'befriedigend'],
  [4.5, 'ausreichend'],
  [5.5, 'mangelhaft']
];

/** idealo-Durchschnitt als Text – nie mit der Stiftung-Note verwechseln. */
export function idealoAverageText(product, formatNumber = (value) => String(value)) {
  const grade = product.idealoGrade;
  const count = Number.isFinite(product.idealoTestCount) ? ` (${product.idealoTestCount} Tests)` : '';

  if (Number.isFinite(grade)) {
    const label = gradeLabels.find(([limit]) => grade <= limit)?.[1] || 'sehr mangelhaft';
    return `${label} (${formatNumber(grade)})${count}`;
  }
  return product.idealoGradeText || NO_DATA;
}

/** Kennzahlen für den Kopfbereich; bei leerer Liste bleiben alle Werte leer. */
export function summarize(products) {
  const best = products
    .filter((product) => Number.isFinite(product.warentest?.grade))
    .reduce(
      (current, product) =>
        !current || product.warentest.grade < current.warentest.grade ? product : current,
      null
    );
  const cheapest = products
    .filter((product) => Number.isFinite(product.price))
    .reduce((current, product) => (!current || product.price < current.price ? product : current), null);

  const graded = products.filter((product) => Number.isFinite(product.warentest?.grade)).length;

  return { count: products.length, graded, best, cheapest };
}
