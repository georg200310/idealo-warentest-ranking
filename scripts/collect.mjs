#!/usr/bin/env node
/**
 * Sammelt Stiftung-Warentest-Noten von idealo-Produktseiten und schreibt sie
 * in data/ranking.json.
 *
 * Beispiele:
 *   npm run collect -- --url "https://www.idealo.de/preisvergleich/OffersOfProduct/207829082_-quietcomfort-ultra-2-generation-bose.html"
 *   npm run collect -- --html daten/gespeichert.html
 *   npm run collect -- --html-dir daten/seiten --dry-run
 *
 * Hinweis: idealo blockiert Server-Abrufe oft mit HTTP 403. Gespeicherte
 * Seiten (Strg+S im Browser) oder der Export der Browser-Erweiterung sind
 * dann der zuverlässige Weg.
 */
import { readFile, readdir, writeFile, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { parseProductPage, mergeProducts } from './parser.mjs';

const ARGS = process.argv.slice(2);
const ROOT = resolve(process.cwd());

const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'de-DE,de;q=0.9,en;q=0.6'
};

function usage() {
  console.log(`Kopfhörer-Check Collector

Optionen:
  --url <idealo-url>   Produktseite abrufen (mehrfach möglich)
  --html <datei>       lokal gespeicherte Produktseite lesen (mehrfach möglich)
  --html-dir <ordner>  alle .html-Dateien im Ordner lesen
  --json <datei>       Export der Browser-Erweiterung einlesen (mehrfach möglich)
  --out <datei>        Zieldatei (Standard: data/ranking.json)
  --dry-run            nichts schreiben, nur anzeigen
  --help               diese Hilfe

Beispiel:
  npm run collect -- --url "https://www.idealo.de/preisvergleich/OffersOfProduct/207829082_-quietcomfort-ultra-2-generation-bose.html"
`);
}

function valuesFor(flag) {
  const values = [];
  ARGS.forEach((arg, index) => {
    if (arg === flag && ARGS[index + 1]) values.push(ARGS[index + 1]);
    if (arg.startsWith(`${flag}=`)) values.push(arg.slice(flag.length + 1));
  });
  return values;
}

function hasFlag(flag) {
  return ARGS.includes(flag);
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000)
  });
  if (!response.ok) {
    const error = new Error(
      response.status === 403
        ? 'HTTP 403 – idealo blockiert Server-Abrufe. Nutze --html mit einer im Browser gespeicherten Seite oder die Erweiterung.'
        : `HTTP ${response.status} beim Abruf von ${url}`
    );
    error.code = response.status;
    throw error;
  }
  const html = await response.text();
  return { html, url: response.url || url };
}

function canonicalUrl(html) {
  const link = /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i.exec(html);
  if (link) return link[1];
  const og = /<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i.exec(html);
  return og ? og[1] : null;
}

async function main() {
  if (hasFlag('--help') || ARGS.length === 0) {
    usage();
    process.exit(0);
  }

  const urls = valuesFor('--url');
  const files = valuesFor('--html');
  const dirs = valuesFor('--html-dir');
  const jsonFiles = valuesFor('--json');
  const out = resolve(valuesFor('--out')[0] || join(ROOT, 'data', 'ranking.json'));
  const dryRun = hasFlag('--dry-run');

  for (const dir of dirs) {
    const entries = await readdir(resolve(dir), { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile() && /\.html?$/i.test(entry.name)) {
        files.push(join(dir, entry.name));
      }
    }
  }

  const collected = [];
  const problems = [];

  for (const url of urls) {
    try {
      console.log(`→ rufe ab: ${url}`);
      const { html, url: finalUrl } = await fetchPage(url);
      const product = parseProductPage({ html, url: finalUrl, retrievedAt: new Date().toISOString() });
      if (!product) throw new Error('Seite konnte nicht gelesen werden.');
      if (!product.warentest) {
        problems.push(`${product.name}: kein Stiftung-Warentest-Eintrag gefunden.`);
        continue;
      }
      collected.push(product);
      console.log(`  ✓ ${product.name}: ${product.warentest.gradeText} (${product.warentest.dateText})`);
    } catch (error) {
      problems.push(`${url}: ${error.message}`);
      console.error(`  ✗ ${error.message}`);
    }
  }

  for (const file of files) {
    try {
      const html = await readFile(resolve(file), 'utf8');
      const url = canonicalUrl(html);
      if (!url) throw new Error('keine canonical-/og:url-Angabe gefunden – bitte mit --url erfassen.');
      const product = parseProductPage({ html, url, retrievedAt: new Date().toISOString() });
      if (!product) throw new Error('Seite konnte nicht gelesen werden.');
      if (!product.warentest) {
        problems.push(`${product.name} (${file}): kein Stiftung-Warentest-Eintrag gefunden.`);
        continue;
      }
      collected.push(product);
      console.log(`  ✓ ${product.name}: ${product.warentest.gradeText} (${product.warentest.dateText})`);
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      console.error(`  ✗ ${file}: ${error.message}`);
    }
  }

  for (const file of jsonFiles) {
    try {
      const parsed = JSON.parse(await readFile(resolve(file), 'utf8'));
      const items = Array.isArray(parsed) ? parsed : parsed.products || [];
      const valid = items.filter((product) => product?.warentest?.grade);
      if (!valid.length) throw new Error('keine Produkte mit Stiftung-Warentest-Note');
      collected.push(...valid);
      console.log(`  ✓ ${valid.length} Produkt(e) aus ${file} übernommen`);
    } catch (error) {
      problems.push(`${file}: ${error.message}`);
      console.error(`  ✗ ${file}: ${error.message}`);
    }
  }

  if (!collected.length) {
    console.error('\nKeine Produkte erfasst.');
    if (problems.length) console.error(problems.join('\n'));
    process.exit(1);
  }

  let dataset;
  try {
    dataset = JSON.parse(await readFile(out, 'utf8'));
  } catch {
    dataset = { products: [] };
  }

  const products = mergeProducts(dataset.products || [], collected);
  const now = new Date();
  const next = {
    ...dataset,
    generatedAt: now.toISOString(),
    retrievedOn: now.toISOString().slice(0, 10),
    source: 'idealo.de – Eintrag „Stiftung Warentest“ auf der jeweiligen Produktseite',
    sourceUrl: 'https://www.idealo.de/preisvergleich/ProductCategory/2520.html',
    productCount: products.length,
    products
  };

  if (dryRun) {
    console.log(`\n--dry-run: ${products.length} Produkte, nichts geschrieben.`);
    return;
  }

  const temp = `${out}.tmp`;
  await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  await rename(temp, out);
  console.log(`\n${collected.length} Produkt(e) übernommen, ${products.length} im Datensatz → ${out}`);

  if (problems.length) {
    console.log('\nHinweise:');
    for (const problem of problems) console.log(`- ${problem}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
