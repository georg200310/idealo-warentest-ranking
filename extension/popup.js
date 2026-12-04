'use strict';

const storageApi = globalThis.browser?.storage ?? globalThis.chrome?.storage;
const countElement = document.getElementById('count');
const statusElement = document.getElementById('status');
const previewElement = document.getElementById('preview');

const escapeHtml = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));

async function getProducts() {
  const result = await storageApi.local.get({ products: [] });
  return Array.isArray(result.products) ? result.products : [];
}

function sorted(products) {
  return products.slice().sort(
    (a, b) =>
      (a.warentest?.grade ?? 99) - (b.warentest?.grade ?? 99) ||
      (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY)
  );
}

async function refresh() {
  const products = sorted(await getProducts());
  countElement.textContent = String(products.length);

  previewElement.innerHTML = products
    .slice(0, 5)
    .map(
      (product) =>
        `<li><span>${escapeHtml(product.name)}</span><b>${escapeHtml(product.warentest?.gradeText || '–')}</b></li>`
    )
    .join('');
}

document.getElementById('refresh').addEventListener('click', async () => {
  await refresh();
  statusElement.textContent = 'Liste aktualisiert.';
});

document.getElementById('export').addEventListener('click', async () => {
  const products = sorted(await getProducts());
  const withGrade = products.filter((product) => product.warentest?.grade);

  if (!withGrade.length) {
    statusElement.textContent = 'Noch keine Produkte gespeichert.';
    return;
  }

  const ranking = {
    generatedAt: new Date().toISOString(),
    source: 'idealo.de – Eintrag „Stiftung Warentest“ auf der jeweiligen Produktseite',
    sourceUrl: 'https://www.idealo.de/preisvergleich/ProductCategory/2520.html',
    retrievedOn: new Date().toISOString().slice(0, 10),
    productCount: withGrade.length,
    products: withGrade
  };

  const blob = new Blob([JSON.stringify(ranking, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ranking.json';
  anchor.click();
  URL.revokeObjectURL(url);
  statusElement.textContent = `ranking.json mit ${withGrade.length} Produkten erstellt.`;
});

document.getElementById('clear').addEventListener('click', async () => {
  if (!confirm('Alle lokal gespeicherten Produkte löschen?')) return;
  await storageApi.local.set({ products: [] });
  await refresh();
  statusElement.textContent = 'Lokale Liste gelöscht.';
});

refresh();
