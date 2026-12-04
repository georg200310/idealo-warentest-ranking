import test from 'node:test';
import assert from 'node:assert/strict';

import { isIdealoProductUrl, server } from '../server.mjs';

test('akzeptiert nur idealo-Produktseiten für den Live-Abruf', () => {
  assert.equal(
    isIdealoProductUrl(
      'https://www.idealo.de/preisvergleich/OffersOfProduct/207829082_-quietcomfort-ultra-2-generation-bose.html'
    ),
    true
  );
  assert.equal(isIdealoProductUrl('https://www.idealo.de/preisvergleich/ProductCategory/2520.html'), false);
  assert.equal(isIdealoProductUrl('https://example.com/preisvergleich/OffersOfProduct/123.html'), false);
  assert.equal(isIdealoProductUrl('http://www.idealo.de/preisvergleich/OffersOfProduct/123.html'), false);
  assert.equal(isIdealoProductUrl('https://www.idealo.de.evil.example/preisvergleich/OffersOfProduct/123.html'), false);
  assert.equal(isIdealoProductUrl('keine url'), false);
});

test('Server liefert nur bekannte Seiten und JSON-Fehler für APIs', async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);

  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  const unknownApi = await fetch(`${base}/api/nope`);
  assert.equal(unknownApi.status, 404);
  assert.match(unknownApi.headers.get('content-type'), /application\/json/);

  const dotfile = await fetch(`${base}/.git/config`);
  assert.equal(dotfile.status, 404);

  const unknownPage = await fetch(`${base}/gibt-es-nicht`);
  assert.equal(unknownPage.status, 404);
});
