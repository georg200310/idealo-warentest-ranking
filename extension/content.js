(() => {
  'use strict';

  if (window.__idealoWarentestCollectorLoaded) return;
  window.__idealoWarentestCollectorLoaded = true;

  const storageApi = globalThis.browser?.storage ?? globalThis.chrome?.storage;
  const BUTTON_ID = 'idealo-warentest-save';

  if (!storageApi) return;

  const normalize = (value) => String(value || '').replace(/\s+/g, ' ').replace(/\u00a0/g, ' ').trim();

  const KNOWN_BRANDS = [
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

  function parseGrade(text) {
    const match = /([1-6][,.]\d)/.exec(normalize(text));
    if (!match) return null;
    const grade = Number.parseFloat(match[1].replace(',', '.'));
    return Number.isFinite(grade) && grade >= 1 && grade <= 6 ? grade : null;
  }

  function gradeLabel(grade) {
    if (!Number.isFinite(grade)) return null;
    if (grade <= 1.5) return 'sehr gut';
    if (grade <= 2.5) return 'gut';
    if (grade <= 3.5) return 'befriedigend';
    if (grade <= 4.5) return 'ausreichend';
    if (grade <= 5.5) return 'mangelhaft';
    return 'sehr mangelhaft';
  }

  function parseDate(value) {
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

  function parseGermanPrice(value) {
    const cleaned = normalize(value).replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.');
    const price = Number.parseFloat(cleaned);
    return Number.isFinite(price) && price >= 0 ? price : null;
  }

  function formatEuro(value) {
    if (!Number.isFinite(value)) return null;
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
  }

  /** Liest alle Testeinträge direkt aus dem DOM des Testberichte-Blocks. */
  function readTestEntries() {
    const items = Array.from(document.querySelectorAll('.productTests-listItem'));
    const entries = [];

    for (const item of items) {
      const link = item.querySelector('.productTests-listItemTestLink');
      if (!link) continue;

      const testerRaw = normalize(link.textContent);
      if (!testerRaw) continue;

      const rank = item.querySelector('.placement-rank');
      const gradeText = normalize(rank?.textContent || '');
      const grade = parseGrade(gradeText || testerRaw);
      const { date, dateText } = parseDate(testerRaw);
      const tester = normalize(testerRaw.replace(/\s*\(\d{1,2}\.\d{1,2}\.\d{2,4}\)\s*$/, ''));

      const itemText = normalize(item.innerText);
      let verdict = null;
      const fazitIndex = itemText.indexOf('Fazit:');
      if (fazitIndex >= 0) {
        verdict = itemText.slice(fazitIndex);
        const testerIndex = verdict.lastIndexOf(testerRaw);
        if (testerIndex > 0) verdict = verdict.slice(0, testerIndex);
        verdict = normalize(verdict);
      }

      entries.push({
        tester,
        grade,
        gradeText: gradeText || null,
        label: gradeLabel(grade),
        date,
        dateText,
        verdict,
        reportUrl: link.href || null
      });
    }

    return entries;
  }

  function readWarentest() {
    const entries = readTestEntries()
      .filter((entry) => /stiftung\s+warentest/i.test(entry.tester) && entry.grade !== null)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    if (!entries.length) return null;

    const [best, ...rest] = entries;
    return { ...best, history: rest };
  }

  function readName() {
    const heading = document.querySelector('#oopStage-title') || document.querySelector('h1');
    const name = normalize(heading?.textContent);
    if (name) return name;
    return normalize(document.title.split(/\s+ab\s+/)[0]);
  }

  function readBrand(name) {
    const lower = (name || '').toLowerCase();
    return KNOWN_BRANDS.find((brand) => lower.startsWith(brand.toLowerCase())) || name.split(' ')[0] || null;
  }

  function readPrice() {
    const title = document.title || '';
    const fromTitle = /ab\s+([\d.]+,\d{2})\s*€/i.exec(normalize(title));
    if (fromTitle) return parseGermanPrice(fromTitle[1]);

    const meta = document.querySelector('meta[property="product:price:amount"]');
    if (meta?.content) return parseGermanPrice(meta.content);

    const text = normalize(document.body?.innerText || '').slice(0, 4000);
    const fallback = /(?:ab\s*)?([\d.]+,\d{2})\s*€/.exec(text);
    return fallback ? parseGermanPrice(fallback[1]) : null;
  }

  function readImage() {
    const og = document.querySelector('meta[property="og:image"]');
    return og?.content || null;
  }

  // Hinweis: Die Extraktionsregeln müssen mit scripts/parser.mjs übereinstimmen.
  // Content-Scripts können das Node-Modul nicht direkt importieren.

  /** Produktdaten aus den Merkmals-Chips und der Daten-Tabelle der Seite. */
  function readSpecs() {
    const chips = Array.from(document.querySelectorAll('.oopStage-productInfoTopItem'))
      .map((element) => normalize(element.textContent))
      .join(' | ');

    const rows = new Map();
    document.querySelectorAll('tr').forEach((row) => {
      const cells = row.querySelectorAll('td');
      if (cells.length !== 2) return;
      const label = normalize(cells[0].textContent);
      const value = normalize(cells[1].textContent);
      if (label && value && !rows.has(label)) rows.set(label, value);
    });

    const text = chips || normalize(document.body?.innerText || '').slice(0, 20000);
    const battery = /(\d+(?:[.,]\d+)?)\s*h\s*Akkulaufzeit/i.exec(text);
    const weight = /Gewicht\s*([\d.,]+)\s*g\b/i.exec(text);
    const bluetooth = /Bluetooth\s*(\d+(?:\.\d+)?)/i.exec(text);
    const formValue = rows.get('Trageweise') || rows.get('Bauform') || text;
    const normalizedForm = normalize(formValue).toLowerCase();
    const form = normalizedForm.includes('in-ear') || normalizedForm.includes('im ohr')
      ? 'In-Ear'
      : normalizedForm.includes('over-ear') || normalizedForm.includes('on-ear')
        ? 'Bügel'
        : normalizedForm.includes('open-ear') || normalizedForm.includes('knochenschall')
          ? 'Offen'
          : null;

    const offersMatch = /(\d[\d.]*)\s+Angebote\b/.exec(normalize(document.title));

    return {
      form,
      anc: /aktive geräuschunterdrückung/i.test(text),
      batteryHours: battery ? parseGermanPrice(battery[1]) : null,
      weightGrams: weight ? parseGermanPrice(weight[1]) : null,
      bluetooth: bluetooth ? bluetooth[1] : null,
      offers: offersMatch ? Number.parseInt(offersMatch[1].replace(/\./g, ''), 10) : null
    };
  }

  /** idealo-Durchschnitt über alle Testberichte – ausdrücklich nicht die Stiftung-Note. */
  function readIdealoAverage() {
    const total = document.querySelector('.productTests-total');
    if (!total) return { grade: null, gradeText: null, count: null };
    const text = normalize(total.innerText || total.textContent);
    const gradeText = normalize(total.querySelector('.placement-rank')?.textContent || '');
    const countMatch = /Durchschnittsnote aus\s+(\d+)/.exec(text);
    return {
      grade: parseGrade(gradeText),
      gradeText: gradeText || null,
      count: countMatch ? Number.parseInt(countMatch[1], 10) : null
    };
  }

  function productId() {
    const match = /OffersOfProduct\/(\d+)/.exec(location.href);
    return match ? match[1] : location.href;
  }

  async function addToRanking() {
    const warentest = readWarentest();
    if (!warentest) {
      throw new Error('Kein Stiftung-Warentest-Eintrag mit Note auf dieser Seite gefunden.');
    }

    const name = readName();
    const price = readPrice();
    const specs = readSpecs();
    const average = readIdealoAverage();

    const product = {
      id: productId(),
      name,
      brand: readBrand(name),
      ...specs,
      url: location.href.split('#')[0],
      image: readImage(),
      price,
      priceText: formatEuro(price),
      idealoGrade: average.grade,
      idealoGradeText: average.gradeText,
      idealoTestCount: average.count,
      warentest: {
        grade: warentest.grade,
        gradeText: warentest.gradeText,
        label: warentest.label,
        date: warentest.date,
        dateText: warentest.dateText,
        tester: warentest.tester,
        verdict: warentest.verdict,
        reportUrl: warentest.reportUrl,
        history: warentest.history || []
      },
      retrievedAt: new Date().toISOString()
    };

    const stored = await storageApi.local.get({ products: [] });
    const products = Array.isArray(stored.products) ? stored.products : [];
    const index = products.findIndex(
      (item) => String(item.id) === String(product.id) || item.url === product.url
    );

    if (index >= 0) products[index] = product;
    else products.push(product);

    products.sort(
      (a, b) =>
        (a.warentest?.grade ?? 99) - (b.warentest?.grade ?? 99) ||
        (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY)
    );

    await storageApi.local.set({ products });
    return { product, total: products.length };
  }

  function mountButton() {
    if (!document.body || document.getElementById(BUTTON_ID)) return;

    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.textContent = '＋ Zum Ranking hinzufügen';
    Object.assign(button.style, {
      position: 'fixed',
      right: '22px',
      bottom: '22px',
      zIndex: '2147483647',
      border: '0',
      borderRadius: '12px',
      padding: '13px 17px',
      background: '#0d5c3f',
      color: '#fff',
      font: '600 14px -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif',
      boxShadow: '0 8px 26px rgba(9,40,28,.35)',
      cursor: 'pointer',
      maxWidth: 'min(360px, calc(100vw - 44px))',
      textAlign: 'left'
    });

    button.addEventListener('click', async () => {
      button.disabled = true;
      button.style.cursor = 'wait';
      button.textContent = 'Prüfe Produktseite …';

      try {
        const { product, total } = await addToRanking();
        button.textContent = `✓ Gespeichert: Note ${product.warentest.gradeText} · ${total} im Ranking`;
        button.style.background = '#0a3f2b';
      } catch (error) {
        button.textContent = `Nicht gespeichert: ${error.message}`;
        button.style.background = '#8d2b2b';
      } finally {
        button.disabled = false;
        button.style.cursor = 'pointer';
        window.setTimeout(() => {
          if (!button.isConnected) return;
          button.textContent = '＋ Zum Ranking hinzufügen';
          button.style.background = '#0d5c3f';
        }, 5000);
      }
    });

    document.body.appendChild(button);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton, { once: true });
  } else {
    mountButton();
  }
})();
