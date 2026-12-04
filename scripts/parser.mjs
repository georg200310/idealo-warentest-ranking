/**
 * Parser für idealo-Produktseiten.
 *
 * Aus einer idealo-Produktseite werden der Produktname, der Bestpreis und die
 * Einträge unter „Testberichte – von uns für Dich zusammengefasst“ gelesen.
 * Wichtig: Die angezeigte Durchschnittsnote („Note ∅“) ist NICHT die Note der
 * Stiftung Warentest. Für das Ranking zählt ausschließlich der einzelne
 * Testeintrag, dessen Quelle „Stiftung Warentest“ ist.
 */

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  euro: '€',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß'
};

export function decodeEntities(value = '') {
  return String(value).replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const hex = entity[1] === 'x' || entity[1] === 'X';
      const code = Number.parseInt(hex ? entity.slice(2) : entity.slice(1), hex ? 16 : 10);
      if (Number.isFinite(code) && code > 0) return String.fromCodePoint(code);
      return match;
    }
    return NAMED_ENTITIES[entity] ?? NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

export function normalizeText(value = '') {
  return decodeEntities(String(value))
    .normalize('NFC')
    .replace(/[\u00a0\u202f\u2009]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripTags(value = '') {
  return normalizeText(String(value).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' '));
}

export function parseGermanPrice(value) {
  if (value === null || value === undefined) return null;
  const cleaned = normalizeText(value)
    .replace(/[€$]/g, '')
    .replace(/\s/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  const price = Number.parseFloat(cleaned);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

export function formatEuro(value) {
  if (!Number.isFinite(value)) return null;
  return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
    .format(value)
    .replace(/\u00a0/g, ' ');
}

export function parseGrade(value) {
  const match = /([1-6][,.]\d)/.exec(normalizeText(value));
  if (!match) return null;
  const grade = Number.parseFloat(match[1].replace(',', '.'));
  return Number.isFinite(grade) && grade >= 1 && grade <= 6 ? grade : null;
}

/** Stiftung-Warentest-Notenschlüssel: 1,0–1,5 sehr gut … 5,6–6,0 sehr mangelhaft. */
export function gradeLabel(grade) {
  if (!Number.isFinite(grade)) return null;
  if (grade <= 1.5) return 'sehr gut';
  if (grade <= 2.5) return 'gut';
  if (grade <= 3.5) return 'befriedigend';
  if (grade <= 4.5) return 'ausreichend';
  if (grade <= 5.5) return 'mangelhaft';
  return 'sehr mangelhaft';
}

function parseDateParts(value) {
  const match = /\((\d{1,2})\.(\d{1,2})\.(\d{2,4})\)/.exec(value || '');
  if (!match) return { date: null, dateText: null };
  const day = match[1].padStart(2, '0');
  const month = match[2].padStart(2, '0');
  let year = Number.parseInt(match[3], 10);
  if (year < 100) year += year <= 40 ? 2000 : 1900;
  return {
    date: `${String(year).padStart(4, '0')}-${month}-${day}`,
    dateText: `${day}.${month}.${year}`
  };
}

function absoluteUrl(href, base = 'https://www.idealo.de') {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

/**
 * Liest alle Testeinträge aus dem Testberichte-Block einer idealo-Seite.
 * @returns {Array<object>} Einträge mit tester, grade, gradeText, label, date, verdict …
 */
export function parseTestEntries(html) {
  if (!html) return [];
  const entries = [];
  const itemPattern = /<li class="productTests-listItem[^"]*">([\s\S]*?)<\/li>/g;
  for (const match of String(html).matchAll(itemPattern)) {
    const item = match[1];

    const gradeText = stripTags(
      (/<span class="placement-rank">([\s\S]*?)<\/span>/.exec(item) || [])[1] || ''
    );
    const grade = parseGrade(gradeText);

    const verdictMatch = /Fazit:([\s\S]*?)(?:<br\s*\/?>|<\/div>|<\/p>|$)/i.exec(item);
    const verdict = verdictMatch ? normalizeText(`Fazit:${verdictMatch[1]}`) : null;

    const linkMatch = /<a[^>]*productTests-listItemTestLink[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(
      item
    );
    if (!linkMatch) continue;
    const rawTester = stripTags(linkMatch[2]);
    if (!rawTester) continue;

    const { date, dateText } = parseDateParts(rawTester);
    const tester = normalizeText(rawTester.replace(/\s*\(\d{1,2}\.\d{1,2}\.\d{2,4}\)\s*$/, ''));

    entries.push({
      tester,
      grade,
      gradeText: gradeText || null,
      label: gradeLabel(grade),
      date,
      dateText,
      verdict,
      reportUrl: absoluteUrl(decodeEntities(linkMatch[1]))
    });
  }
  return entries;
}

export function isWarentestEntry(entry) {
  return /\bstiftung\s+warentest\b/i.test(entry?.tester || '');
}

/**
 * Wählt den aktuellsten Stiftung-Warentest-Eintrag aus allen Testberichten.
 * Gibt null zurück, wenn das Produkt (noch) keine Stiftung-Warentest-Note hat.
 */
export function findWarentestEntry(entries = []) {
  const matches = entries.filter((entry) => isWarentestEntry(entry) && entry.grade !== null);
  if (!matches.length) return null;
  return matches
    .slice()
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
}

function extractName(html) {
  const h1 = /<h1[^>]*id="oopStage-title"[^>]*>([\s\S]*?)<\/h1>/i.exec(html)
    || /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const fromHeading = h1 ? stripTags(h1[1]) : '';
  if (fromHeading) return fromHeading;
  const title = /<title>([\s\S]*?)<\/title>/i.exec(html);
  if (!title) return null;
  return normalizeText(decodeEntities(title[1]).split(/\s+ab\s+/)[0]) || null;
}

function extractBrand(html, name) {
  const jsonLd = /"brand"\s*:\s*\{\s*"@type"\s*:\s*"Brand"\s*,\s*"name"\s*:\s*"([^"]+)"/i.exec(html);
  if (jsonLd) return normalizeText(jsonLd[1]);

  const itemProp = /itemprop="brand"[^>]*>([\s\S]*?)</i.exec(html);
  if (itemProp) {
    const brand = stripTags(itemProp[1]);
    if (brand) return brand;
  }

  const known = [
    'Bowers & Wilkins',
    'Beats By Dre',
    'Sennheiser',
    'Technics',
    'Soundcore',
    'Samsung',
    'Apple',
    'Sony',
    'Bose',
    'JBL',
    'Sonos',
    'Nothing',
    'Teufel',
    'Marshall',
    'Shokz',
    'Huawei',
    'Google',
    'Xiaomi'
  ];
  const lower = (name || '').toLowerCase();
  return known.find((brand) => lower.startsWith(brand.toLowerCase())) || null;
}

function extractPrice(html) {
  const title = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const titleText = title ? normalizeText(decodeEntities(title[1])) : '';
  const fromTitle = /\bab\s+([\d.]+,\d{2})\s*€/i.exec(titleText);
  if (fromTitle) return parseGermanPrice(fromTitle[1]);

  const jsonLd = /"price"\s*:\s*"?([\d.]+(?:[.,]\d{1,2})?)"?/i.exec(html);
  if (jsonLd) return parseGermanPrice(jsonLd[1]);

  const anyPrice = /([\d.]{1,10},\d{2})\s*€/.exec(normalizeText(decodeEntities(html.slice(0, 200000))));
  return anyPrice ? parseGermanPrice(anyPrice[1]) : null;
}

function extractIdealoAverage(html) {
  const block = /Durchschnittsnote aus\s+(\d+)\s+Tests?/i.exec(html);
  if (!block) return { grade: null, gradeText: null, testCount: null };

  // Die Note steht in derselben "placement"-Box wie der Durchschnitt, aber
  // hinter dem schließenden div der Referenzzeile – daher ein kurzes Fenster.
  const window = html.slice(block.index + block[0].length, block.index + block[0].length + 500);
  const gradeText = stripTags((/<span class="placement-rank">([\s\S]*?)<\/span>/.exec(window) || [])[1] || '');
  return {
    grade: parseGrade(gradeText),
    gradeText: gradeText || null,
    testCount: Number.parseInt(block[1], 10) || null
  };
}

function extractImage(html) {
  const og = /<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html);
  if (og) return decodeEntities(og[1]);
  const twitter = /<meta[^>]+name="twitter:image"[^>]+content="([^"]+)"/i.exec(html);
  return twitter ? decodeEntities(twitter[1]) : null;
}

function normalizeForm(value) {
  const text = normalizeText(value).toLowerCase();
  if (!text) return null;
  if (text.includes('in-ear') || text.includes('im ohr')) return 'In-Ear';
  if (text.includes('over-ear') || text.includes('on-ear')) return 'Bügel';
  if (text.includes('open-ear') || text.includes('knochenschall') || text.includes('ohrbügel')) return 'Offen';
  return null;
}

/**
 * Liest die Produktdaten-Tabelle und die Merkmals-Chips der idealo-Seite.
 * Alle Werte sind Angaben aus den idealo-Produktdaten, nicht aus dem Test.
 */
function extractSpecs(html) {
  const rows = new Map();
  const rowPattern = /<td[^>]*>\s*([^<]{1,40}?)\s*<\/td>\s*<td[^>]*>\s*([^<]{1,120}?)\s*<\/td>/g;
  for (const match of html.matchAll(rowPattern)) {
    const label = normalizeText(match[1]);
    const value = normalizeText(match[2]);
    if (label && value && !rows.has(label)) rows.set(label, value);
  }

  // Die Merkmals-Chips direkt unter dem Produktnamen (Bluetooth, Akku, Gewicht …)
  // sind die zuverlässigste Quelle. Sie liegen weit oben, aber nicht innerhalb
  // der ersten 180 kB, daher gezielt über die Klasse einsammeln.
  const chipPattern = /<span[^>]*class="[^"]*oopStage-productInfoTopItem[^"]*"[^>]*>([\s\S]*?)<\/span>/g;
  const chips = [...html.matchAll(chipPattern)].map((match) => stripTags(match[1])).join(' | ');
  const specText = chips || stripTags(html.slice(0, 350000));

  const title = /<title>([\s\S]*?)<\/title>/i.exec(html);
  const titleText = title ? normalizeText(decodeEntities(title[1])) : '';

  const batteryMatch = /(\d+(?:[.,]\d+)?)\s*h\s*Akkulaufzeit/i.exec(specText);
  const weightMatch = /Gewicht\s*([\d.,]+)\s*g\b/i.exec(specText);
  const bluetoothMatch = /Bluetooth\s*(\d+(?:\.\d+)?)/i.exec(specText);
  const offersMatch = /(\d[\d.]*)\s+Angebote\b/i.exec(titleText);
  const formValue = rows.get('Trageweise') || rows.get('Bauform') || specText;

  return {
    form: normalizeForm(formValue),
    anc: /aktive geräuschunterdrückung/i.test(specText),
    batteryHours: batteryMatch ? parseGermanPrice(batteryMatch[1]) : null,
    weightGrams: weightMatch ? parseGermanPrice(weightMatch[1]) : null,
    bluetooth: bluetoothMatch ? bluetoothMatch[1] : null,
    offers: offersMatch ? Number.parseInt(offersMatch[1].replace(/\./g, ''), 10) : null
  };
}

export function productIdFromUrl(url) {
  const match = /OffersOfProduct\/(\d+)/i.exec(String(url || ''));
  return match ? match[1] : null;
}

/**
 * Parst eine komplette idealo-Produktseite.
 * @param {{html: string, url: string, retrievedAt?: string}} input
 */
export function parseProductPage({ html, url, retrievedAt } = {}) {
  if (!html || !url) return null;

  const name = extractName(html);
  if (!name) return null;

  const entries = parseTestEntries(html);
  const warentest = findWarentestEntry(entries);
  const average = extractIdealoAverage(html);
  const specs = extractSpecs(html);
  const price = extractPrice(html);
  const now = retrievedAt || new Date().toISOString();

  const history = entries
    .filter((entry) => isWarentestEntry(entry) && entry.grade !== null)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .slice(1);

  return {
    id: productIdFromUrl(url) || normalizeText(name).toLowerCase(),
    name,
    brand: extractBrand(html, name),
    form: specs.form,
    anc: specs.anc,
    batteryHours: specs.batteryHours,
    weightGrams: specs.weightGrams,
    bluetooth: specs.bluetooth,
    url: String(url),
    image: extractImage(html),
    price,
    priceText: formatEuro(price),
    offers: specs.offers,
    idealoGrade: average.grade,
    idealoGradeText: average.gradeText,
    idealoTestCount: average.testCount,
    warentest: warentest
      ? {
          grade: warentest.grade,
          gradeText: warentest.gradeText,
          label: warentest.label,
          date: warentest.date,
          dateText: warentest.dateText,
          tester: warentest.tester,
          verdict: warentest.verdict,
          reportUrl: warentest.reportUrl,
          history
        }
      : null,
    retrievedAt: now
  };
}

export function sortProducts(products = []) {
  return products.slice().sort((a, b) => {
    const gradeA = a?.warentest?.grade ?? Number.POSITIVE_INFINITY;
    const gradeB = b?.warentest?.grade ?? Number.POSITIVE_INFINITY;
    if (gradeA !== gradeB) return gradeA - gradeB;
    const priceA = Number.isFinite(a?.price) ? a.price : Number.POSITIVE_INFINITY;
    const priceB = Number.isFinite(b?.price) ? b.price : Number.POSITIVE_INFINITY;
    return priceA - priceB;
  });
}

const PRESERVE_WHEN_MISSING = [
  'form',
  'anc',
  'batteryHours',
  'weightGrams',
  'bluetooth',
  'offers',
  'image',
  'imageSource',
  'idealoGrade',
  'idealoGradeText',
  'idealoTestCount'
];

/**
 * Ein einzelnes Produkt zusammenführen. Fehlende Felder des neuen Stands
 * überschreiben keine bereits gepflegten Werte (z. B. Bauform, Akku oder das
 * lokal gespeicherte Produktbild).
 */
export function mergeProduct(current, incoming) {
  const next = { ...current, ...incoming };

  for (const key of PRESERVE_WHEN_MISSING) {
    if (incoming?.[key] === null || incoming?.[key] === undefined) {
      next[key] = current?.[key] ?? null;
    }
  }

  // Ein lokal gespeichertes Bild nicht durch die CDN-URL ersetzen.
  if (typeof current?.image === 'string' && current.image.startsWith('assets/') && incoming?.image) {
    next.image = current.image;
  }

  if (incoming?.warentest) {
    const previousHistory = Array.isArray(current?.warentest?.history) ? current.warentest.history : [];
    const nextHistory = Array.isArray(incoming.warentest.history) ? incoming.warentest.history : [];
    next.warentest = {
      ...incoming.warentest,
      history: nextHistory.length ? nextHistory : previousHistory
    };
  }

  return next;
}

/**
 * Führt neu erfasste Produkte mit dem bestehenden Datensatz zusammen.
 * Ein vorhandener Eintrag wird nur ersetzt, wenn der neue eine
 * Stiftung-Warentest-Note oder einen neueren Datenstand hat.
 */
export function mergeProducts(existing = [], incoming = []) {
  const byKey = new Map();
  const keyOf = (product) =>
    String(product?.id || product?.url || product?.name || '').trim().toLowerCase();

  for (const product of existing) {
    const key = keyOf(product);
    if (key) byKey.set(key, product);
  }

  for (const product of incoming) {
    const key = keyOf(product);
    if (!key) continue;
    const current = byKey.get(key);
    if (!current) {
      byKey.set(key, product);
      continue;
    }
    const currentHasGrade = Boolean(current.warentest?.grade);
    const nextHasGrade = Boolean(product.warentest?.grade);
    if (nextHasGrade || !currentHasGrade) {
      byKey.set(key, mergeProduct(current, product));
    }
  }

  return sortProducts([...byKey.values()]);
}
