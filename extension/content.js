(() => {
  if (window.__idealoWarentestCollectorLoaded) return;
  window.__idealoWarentestCollectorLoaded = true;

  const storageApi = globalThis.browser?.storage ?? globalThis.chrome?.storage;

  const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();

  function extractWarentest(text) {
    const heading = /Testberichte\s*[-–]/i.exec(text);
    if (!heading) return null;

    const rest = text.slice(heading.index);
    const source = /Stiftung\s+Warentest(?:\s+online)?/i.exec(rest);
    if (!source) return null;

    const sourceIndex = heading.index + source.index;
    const before = text.slice(Math.max(heading.index, sourceIndex - 900), sourceIndex);
    const fazitIndex = before.lastIndexOf('Fazit:');
    const ratingArea = fazitIndex >= 0
      ? before.slice(Math.max(0, fazitIndex - 280), fazitIndex)
      : before.slice(-420);

    const matches = [...ratingArea.matchAll(/(?:sehr\s+gut|gut|befriedigend|ausreichend|mangelhaft)?\s*\(\s*([1-6][,.]\d)\s*\)/gi)];
    if (!matches.length) return null;

    const gradeText = matches.at(-1)[1].replace('.', ',');
    const grade = Number.parseFloat(gradeText.replace(',', '.'));
    if (!Number.isFinite(grade) || grade < 1 || grade > 6) return null;

    const after = text.slice(sourceIndex, sourceIndex + 120);
    const dateMatch = /Stiftung\s+Warentest(?:\s+online)?\s*\((\d{2}\.\d{2}\.\d{2,4})\)/i.exec(after);

    return {
      grade,
      gradeText,
      testDate: dateMatch?.[1] || null,
      testSource: 'Stiftung Warentest'
    };
  }

  function extractPrice(text) {
    const area = text.slice(0, 5000);
    const match = /(?:\bab\s*)?([\d.]+,\d{2})\s*€/i.exec(area);
    if (!match) return { price: null, priceText: 'Preis nicht erkannt' };

    const price = Number.parseFloat(match[1].replace(/\./g, '').replace(',', '.'));
    return {
      price: Number.isFinite(price) ? price : null,
      priceText: match[1] + ' €'
    };
  }

  function addCollectorButton() {
    if (!document.body || document.getElementById('idealo-warentest-save')) return;

    const button = document.createElement('button');
    button.id = 'idealo-warentest-save';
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
      background: '#142b4b',
      color: '#fff',
      font: '600 14px Arial,sans-serif',
      boxShadow: '0 6px 24px rgba(0,0,0,.24)',
      cursor: 'pointer'
    });

    button.addEventListener('click', async () => {
      button.disabled = true;
      button.textContent = 'Prüfe Produktseite …';

      try {
        const text = normalize(document.body.innerText || '');
        const rating = extractWarentest(text);
        if (!rating) {
          throw new Error('Kein eindeutiger Eintrag „Stiftung Warentest“ mit Note gefunden.');
        }

        const name = normalize(document.querySelector('h1')?.innerText || document.title);
        const priceInfo = extractPrice(text);
        const product = {
          name,
          ...priceInfo,
          warentestGrade: rating.grade,
          warentestGradeText: rating.gradeText,
          testSource: rating.testSource,
          testDate: rating.testDate,
          url: location.href.split('#')[0],
          scrapedAt: new Date().toISOString()
        };

        const stored = await storageApi.local.get({ products: [] });
        const products = Array.isArray(stored.products) ? stored.products : [];
        const existingIndex = products.findIndex(item => item.url === product.url);

        if (existingIndex >= 0) products[existingIndex] = product;
        else products.push(product);

        products.sort((a, b) =>
          (a.warentestGrade ?? 99) - (b.warentestGrade ?? 99) ||
          (a.price ?? Number.POSITIVE_INFINITY) - (b.price ?? Number.POSITIVE_INFINITY)
        );

        await storageApi.local.set({ products });
        button.textContent = '✓ Gespeichert – ' + rating.gradeText;
        button.style.background = '#17633b';
      } catch (error) {
        button.textContent = 'Nicht gespeichert: ' + error.message;
        button.style.background = '#8d2b2b';
      } finally {
        button.disabled = false;
      }
    });

    document.body.appendChild(button);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', addCollectorButton, { once: true });
  } else {
    addCollectorButton();
  }
})();