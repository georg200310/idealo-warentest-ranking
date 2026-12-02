import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseProductPage, sortProducts } from './parser.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_FILE = resolve(ROOT, 'data/ranking.json');
const BASE_SEARCH_URL = 'https://www.idealo.de/preisvergleich/MainSearchProductCategory.html';
const DEFAULT_QUERIES = [
  'Kopfhörer',
  'Bluetooth-Kopfhörer',
  'In-Ear-Kopfhörer',
  'Over-Ear-Kopfhörer'
];

const CONFIG = {
  queries: (process.env.IDEALO_SEARCH_QUERIES || DEFAULT_QUERIES.join('|'))
    .split('|').map(value => value.trim()).filter(Boolean),
  maxProductsPerQuery: positiveInt(process.env.MAX_PRODUCTS_PER_QUERY, 20),
  maxProducts: positiveInt(process.env.MAX_PRODUCTS, 80),
  delayMs: positiveInt(process.env.REQUEST_DELAY_MS, 1800),
  pageTimeoutMs: positiveInt(process.env.PAGE_TIMEOUT_MS, 45000)
};

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const sleep = ms => new Promise(resolvePromise => setTimeout(resolvePromise, ms));

class AccessBlockedError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AccessBlockedError';
  }
}

function isAccessBlock(status, text = '') {
  return status === 403 || status === 429 || /captcha|access denied|zugriff verweigert|verify you are human/i.test(text);
}

function makeSearchUrl(query) {
  const url = new URL(BASE_SEARCH_URL);
  url.searchParams.set('q', query);
  return url.toString();
}

async function checkResponse(response, page) {
  const status = response?.status() ?? 0;
  if (isAccessBlock(status)) {
    throw new AccessBlockedError(`idealo antwortet mit HTTP ${status}. Der automatische Lauf wurde beendet; es wird keine Zugriffssperre umgangen.`);
  }
  if (status >= 400) {
    throw new Error(`Seite nicht abrufbar (HTTP ${status}): ${page.url()}`);
  }

  const bodyText = await page.locator('body').innerText({ timeout: 10000 }).catch(() => '');
  if (isAccessBlock(status, bodyText)) {
    throw new AccessBlockedError('Die Seite zeigt eine Zugriffskontrolle oder CAPTCHA. Der Lauf wurde ohne Umgehungsversuch beendet.');
  }
}

async function collectSearchUrls(page, query) {
  const searchUrl = makeSearchUrl(query);
  const response = await page.goto(searchUrl, {
    waitUntil: 'domcontentloaded',
    timeout: CONFIG.pageTimeoutMs
  });
  await checkResponse(response, page);
  await page.waitForTimeout(1200);

  const urls = await page.locator('a[href*="/preisvergleich/OffersOfProduct/"]').evaluateAll(anchors =>
    anchors.map(anchor => anchor.href).filter(Boolean)
  );
  const unique = [...new Set(urls.map(value => value.split('#')[0]))];
  return unique.slice(0, CONFIG.maxProductsPerQuery);
}

async function readProduct(page, url) {
  const response = await page.goto(url, {
    waitUntil: 'domcontentloaded',
    timeout: CONFIG.pageTimeoutMs
  });
  await checkResponse(response, page);
  await page.waitForTimeout(350);

  const [name, text] = await Promise.all([
    page.locator('h1').first().innerText().catch(() => page.title()),
    page.locator('body').innerText({ timeout: 10000 })
  ]);

  return parseProductPage({ text, name, url: page.url().split('#')[0] });
}

async function main() {
  console.log(`Starte idealo-Entwicklungslauf: ${CONFIG.queries.length} Suchbegriffe, maximal ${CONFIG.maxProducts} Produktseiten.`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 1440, height: 1000 }
  });
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(CONFIG.pageTimeoutMs);

  const productUrls = new Set();
  const searchSummary = [];
  const products = [];
  let scanned = 0;

  try {
    for (const query of CONFIG.queries) {
      if (productUrls.size >= CONFIG.maxProducts) break;
      console.log(`Suche: ${query}`);
      const urls = await collectSearchUrls(page, query);
      let added = 0;
      for (const url of urls) {
        if (productUrls.size >= CONFIG.maxProducts) break;
        if (!productUrls.has(url)) {
          productUrls.add(url);
          added++;
        }
      }
      searchSummary.push({ query, foundLinks: urls.length, addedUnique: added });
      await sleep(CONFIG.delayMs);
    }

    if (productUrls.size === 0) {
      throw new Error('Keine Produktlinks gefunden. Es wurde keine bestehende Rangliste überschrieben.');
    }

    for (const url of productUrls) {
      scanned++;
      console.log(`[${scanned}/${productUrls.size}] Prüfe ${url}`);
      try {
        const product = await readProduct(page, url);
        if (product) products.push(product);
      } catch (error) {
        if (error instanceof AccessBlockedError) throw error;
        console.warn(`Produkt übersprungen: ${error.message}`);
      }
      if (scanned < productUrls.size) await sleep(CONFIG.delayMs);
    }

    if (products.length === 0) {
      throw new Error('Auf den geprüften Seiten wurde keine eindeutige Stiftung-Warentest-Note erkannt. Die bestehende Rangliste bleibt erhalten.');
    }

    const sorted = sortProducts(products);
    let previous = { products: [] };
    try {
      previous = JSON.parse(await readFile(OUTPUT_FILE, 'utf8'));
    } catch {
      // Erste Ausführung: Es gibt noch keine vorhandene Rangliste.
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      source: 'idealo-Produktseiten, sichtbarer Eintrag „Stiftung Warentest“',
      searchQueries: searchSummary,
      scannedProductPages: scanned,
      matchedProducts: sorted.length,
      previousMatchedProducts: Array.isArray(previous.products) ? previous.products.length : 0,
      products: sorted
    };

    await mkdir(dirname(OUTPUT_FILE), { recursive: true });
    await writeFile(OUTPUT_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`Fertig: ${sorted.length} passende Kopfhörer von ${scanned} geprüften Produktseiten gespeichert.`);
  } finally {
    await context.close();
    await browser.close();
  }
}

main().catch(error => {
  console.error(`Automatische Aktualisierung abgebrochen: ${error.message}`);
  process.exitCode = 1;
});
