const NORMALIZE_SPACES = /\s+/g;

export function normalizeText(value = '') {
  return String(value).replace(NORMALIZE_SPACES, ' ').trim();
}

export function parseGermanPrice(text) {
  if (!text) return null;
  const normalized = String(text).replace(/\./g, '').replace(',', '.');
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

function findWarentestEntry(text) {
  const heading = /Testberichte\s*[-–]/i.exec(text);
  if (!heading) return null;

  const sectionStart = heading.index;
  const rest = text.slice(sectionStart);
  const match = /Stiftung\s+Warentest(?:\s+online)?/i.exec(rest);
  if (!match) return null;

  const sourceIndex = sectionStart + match.index;
  const beforeSource = text.slice(Math.max(sectionStart, sourceIndex - 900), sourceIndex);
  const fazitIndex = beforeSource.lastIndexOf('Fazit:');

  // Bei idealo steht die einzelne Testnote direkt vor dem Fazit des jeweiligen
  // Testeintrags. Die allgemeine Durchschnittsnote steht weiter oben.
  const ratingArea = fazitIndex >= 0
    ? beforeSource.slice(Math.max(0, fazitIndex - 280), fazitIndex)
    : beforeSource.slice(-420);

  const gradeMatches = [...ratingArea.matchAll(/(?:sehr\s+gut|gut|befriedigend|ausreichend|mangelhaft)?\s*\(\s*([1-6][,.]\d)\s*\)/gi)];
  if (gradeMatches.length === 0) return null;

  const gradeText = gradeMatches.at(-1)[1].replace('.', ',');
  const grade = Number.parseFloat(gradeText.replace(',', '.'));
  if (!Number.isFinite(grade) || grade < 1 || grade > 6) return null;

  const afterSource = text.slice(sourceIndex, sourceIndex + 120);
  const date = /Stiftung\s+Warentest(?:\s+online)?\s*\((\d{2}\.\d{2}\.\d{2,4})\)/i.exec(afterSource);

  return {
    grade,
    gradeText,
    source: 'Stiftung Warentest',
    testDate: date?.[1] ?? null
  };
}

export function parseProductPage({ text, name, url }) {
  const cleanText = normalizeText(text);
  const cleanName = normalizeText(name);
  if (!cleanName || !url) return null;

  if (!/(kopfhörer|headset|earbuds|earphones|airpods)/i.test(`${cleanName} ${cleanText.slice(0, 5000)}`)) {
    return null;
  }

  const rating = findWarentestEntry(cleanText);
  if (!rating) return null;

  const priceArea = cleanText.slice(0, 4500);
  const priceMatch = /(?:\bab\s*)?([\d.]+,\d{2})\s*€/i.exec(priceArea);
  const price = priceMatch ? parseGermanPrice(priceMatch[1]) : null;

  return {
    name: cleanName,
    price,
    priceText: priceMatch ? `${priceMatch[1]} €` : 'Preis nicht erkannt',
    warentestGrade: rating.grade,
    warentestGradeText: rating.gradeText,
    testSource: rating.source,
    testDate: rating.testDate,
    url,
    scrapedAt: new Date().toISOString()
  };
}

export function sortProducts(products) {
  return [...products].sort((a, b) => {
    const gradeCompare = a.warentestGrade - b.warentestGrade;
    if (gradeCompare !== 0) return gradeCompare;
    return (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY);
  });
}
