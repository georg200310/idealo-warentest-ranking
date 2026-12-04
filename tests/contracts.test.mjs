import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (path) => JSON.parse(await readFile(join(ROOT, path), 'utf8'));

test('Erweiterungsmanifest ist ein gültiges MV3-Objekt', async () => {
  const manifest = await readJson('extension/manifest.json');
  assert.equal(Array.isArray(manifest), false, 'Manifest darf kein Array sein');
  assert.equal(manifest.manifest_version, 3);
  assert.equal(typeof manifest.name, 'string');
  assert.equal(typeof manifest.version, 'string');
  assert.ok(manifest.action?.default_popup, 'Popup fehlt');
  assert.ok(manifest.content_scripts?.some((entry) => entry.js?.includes('content.js')));
  assert.ok(manifest.host_permissions?.some((pattern) => pattern.includes('idealo.de')));
});

test('Datensatz enthält alle 308 test.de-Modelle und nur öffentliche Noten', async () => {
  const data = await readJson('data/ranking.json');
  assert.ok(Array.isArray(data.products));
  assert.equal(data.products.length, 308, 'test.de-Tabelle hat 308 Modelle');
  assert.equal(data.productCount, data.products.length);
  assert.equal(data.testdeCount, 308);
  assert.equal(data.gradedCount, 181, '181 Noten sind öffentlich belegt');
  assert.match(data.source, /test\.de/);

  const ids = new Set();
  const testdeIds = new Set();
  let graded = 0;
  for (const product of data.products) {
    assert.ok(product.id, `Produkt ohne ID: ${product.name}`);
    assert.ok(!ids.has(product.id), `Doppelte ID: ${product.id}`);
    ids.add(product.id);
    assert.ok(product.name && product.brand, `Name oder Marke fehlt: ${product.id}`);
    assert.ok(product.form, `Bauform fehlt bei ${product.name}`);
    assert.ok(Number.isFinite(product.price), `Preis fehlt bei ${product.name}`);
    assert.ok(product.testde?.detailUrl?.includes('test.de/Bluetooth-Kopfhoerer-Test-4378783-detail/'), `test.de-Link fehlt bei ${product.name}`);
    assert.ok(product.testde.id && !testdeIds.has(product.testde.id), `Doppelte test.de-ID: ${product.testde.id}`);
    testdeIds.add(product.testde.id);
    assert.ok(product.image, `Bild fehlt bei ${product.name}`);
    await access(join(ROOT, product.image));

    if (Number.isFinite(product.warentest?.grade)) {
      graded += 1;
      assert.ok(product.warentest.grade >= 1 && product.warentest.grade <= 6, `Ungültige Note bei ${product.name}`);
      assert.ok(product.warentest.date, `Testdatum fehlt bei ${product.name}`);
      assert.ok(product.url?.includes('idealo.de/preisvergleich/OffersOfProduct/'), `idealo-Link fehlt bei ${product.name}`);
    } else {
      assert.equal(product.warentest, null, `Note ohne öffentliche Quelle bei ${product.name}`);
      assert.equal(product.url, null, `idealo-Link ohne Note bei ${product.name}`);
    }
  }
  assert.equal(graded, 181);
});

test('Statische Seite lädt Stile und Skript aus eigenen Dateien', async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="styles\.css\?v=[\w.-]+">/);
  assert.match(html, /<script type="module" src="app\.js\?v=[\w.-]+"><\/script>/);
  assert.match(html, /id="ranking-title"/);
  assert.match(html, /id="lookupForm"/);
});
