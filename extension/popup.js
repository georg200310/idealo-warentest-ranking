const storageApi = globalThis.browser?.storage ?? globalThis.chrome?.storage;\nconst countElement = document.getElementById('count');
const statusElement = document.getElementById('status');

async function getProducts() {
  const result = await storageApi.local.get({ products: [] });
  return Array.isArray(result.products) ? result.products : [];
}

async function refreshCount() {
  const products = await getProducts();
  countElement.textContent = String(products.length);
}

document.getElementById('refresh').addEventListener('click', refreshCount);

document.getElementById('export').addEventListener('click', async () => {
  const products = await getProducts();
  const ranking = {
    generatedAt: new Date().toISOString(),
    source: 'Vom Nutzer auf idealo-Produktseiten sichtbare Einträge „Stiftung Warentest“',
    searchQueries: [],
    scannedProductPages: products.length,
    matchedProducts: products.length,
    products: products.sort((a, b) =>
      (a.warentestGrade ?? 99) - (b.warentestGrade ?? 99) ||
      (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY)
    )
  };

  const blob = new Blob([JSON.stringify(ranking, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ranking.json';
  anchor.click();
  URL.revokeObjectURL(url);
  statusElement.textContent = 'ranking.json wurde erstellt.';
});

document.getElementById('clear').addEventListener('click', async () => {
  if (!confirm('Alle lokal gespeicherten Produkte löschen?')) return;
  await storageApi.local.set({ products: [] });
  await refreshCount();
  statusElement.textContent = 'Lokale Liste gelöscht.';
});

refreshCount();