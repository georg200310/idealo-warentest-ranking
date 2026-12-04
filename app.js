import {
  buildFormOptions,
  buildSpecRows,
  compareByGrade,
  gradeClass,
  gradeOrder,
  gradeValue,
  idealoAverageText,
  priceValue,
  summarize
} from './scripts/ui-model.mjs?v=5.0.1';

(() => {
  'use strict';

  const state = {
    products: [],
    query: '',
    form: 'alle',
    grade: '',
    maxPrice: null,
    sort: 'grade',
    meta: null,
    loaded: false,
    gradeRanks: new Map()
  };

  const euro = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
  const numberDE = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dateLong = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: 'long', year: 'numeric' });

  const $ = (selector) => document.querySelector(selector);

  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[character]));

  const gradeText = (product) => {
    if (!product.warentest) return '–';
    const grade = Number(product.warentest.grade);
    return Number.isFinite(grade) ? numberDE.format(grade) : String(product.warentest.gradeText || '–');
  };

  const stripFazit = (text) => String(text || '').replace(/^Fazit:\s*/, '').trim();

  const formatPrice = (price) => (Number.isFinite(price) ? euro.format(price) : '–');

  const formatDate = (iso, fallback) => {
    if (!iso) return fallback || '–';
    const parsed = new Date(`${iso}T12:00:00`);
    return Number.isNaN(parsed.getTime()) ? fallback || iso : dateLong.format(parsed);
  };

  async function loadData() {
    const countElement = $('#count');
    countElement.textContent = 'Ranking wird geladen …';
    try {
      const response = await fetch(`data/ranking.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('data/ranking.json konnte nicht geladen werden.');
      const data = await response.json();
      state.meta = data;
      state.loaded = true;
      state.products = Array.isArray(data) ? data : (data.products || []);
      buildControls();
      computeGradeRanks();
      resetEmptyState();
      renderStats();
      renderDataStatus();
      render();
    } catch (error) {
      state.products = [];
      state.meta = null;
      state.loaded = false;
      state.gradeRanks = new Map();
      countElement.textContent = 'Datensatz konnte nicht geladen werden.';
      $('#grid').innerHTML = '';
      renderStats();
      renderDataStatus();
      const empty = $('#empty');
      empty.hidden = false;
      empty.querySelector('h3').textContent = 'Datensatz nicht erreichbar';
      empty.querySelector('p').textContent = 'Bitte die Seite über den lokalen Server starten (npm start) oder data/ranking.json prüfen.';
      empty.querySelector('button').hidden = true;
    }
  }

  /** Rang ist immer die Position nach Stiftung-Note – unabhängig von der Sortierung. */
  function computeGradeRanks() {
    const ranked = state.products
      .filter((product) => Number.isFinite(product.warentest?.grade))
      .sort(compareByGrade);
    state.gradeRanks = new Map(ranked.map((product, index) => [String(product.id), index + 1]));
  }

  function resetEmptyState() {
    const empty = $('#empty');
    if (!empty) return;
    empty.querySelector('h3').textContent = 'Keine Treffer';
    empty.querySelector('p').textContent = 'Für diese Kombination gibt es kein Modell im Datensatz.';
    empty.querySelector('button').hidden = false;
  }

  function buildControls() {
    const gradeCounts = new Map();
    let ungraded = 0;
    let maxPrice = 0;

    for (const product of state.products) {
      const label = product.warentest?.label;
      if (Number.isFinite(product.warentest?.grade) && label) {
        gradeCounts.set(label, (gradeCounts.get(label) || 0) + 1);
      } else if (!Number.isFinite(product.warentest?.grade)) {
        ungraded += 1;
      }
      if (Number.isFinite(product.price)) maxPrice = Math.max(maxPrice, product.price);
    }

    const chipContainer = $('#formChips');
    chipContainer.innerHTML = '';
    for (const [value, label, count] of buildFormOptions(state.products)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.form = value;
      button.setAttribute('aria-pressed', String(state.form === value));
      button.innerHTML = `${escapeHtml(label)} <span>${count}</span>`;
      button.addEventListener('click', () => {
        state.form = value;
        chipContainer.querySelectorAll('.chip').forEach((chip) => {
          chip.setAttribute('aria-pressed', String(chip.dataset.form === value));
        });
        render();
      });
      chipContainer.append(button);
    }

    const gradeSelect = $('#grade');
    const current = gradeSelect.value;
    gradeSelect.innerHTML = '<option value="">Alle Noten</option>';
    for (const label of gradeOrder) {
      if (!gradeCounts.has(label)) continue;
      const option = document.createElement('option');
      option.value = label;
      option.textContent = `${label[0].toUpperCase()}${label.slice(1)} (${gradeCounts.get(label)})`;
      gradeSelect.append(option);
    }
    if (ungraded) {
      const option = document.createElement('option');
      option.value = '__none__';
      option.textContent = `Ohne öffentliche Note (${ungraded})`;
      gradeSelect.append(option);
    }
    gradeSelect.value = current;
    state.grade = current;

    const slider = $('#maxPrice');
    const upper = Math.max(100, Math.ceil(maxPrice / 50) * 50);
    slider.min = '0';
    slider.max = String(upper);
    slider.step = '5';
    if (state.maxPrice === null) {
      slider.value = String(upper);
      $('#priceOut').textContent = 'alle';
    } else {
      slider.value = String(Math.min(state.maxPrice, upper));
      $('#priceOut').textContent = `bis ${euro.format(state.maxPrice)}`;
    }
  }

  function renderStats() {
    const { count, graded, best, cheapest } = summarize(state.products);
    const generated = state.meta?.generatedAt ? new Date(state.meta.generatedAt) : null;

    const stats = [
      { label: 'Modelle', value: String(count), note: `${graded} mit öffentlicher Note` },
      {
        label: 'Beste Note',
        value: best ? gradeText(best) : '–',
        note: best ? `${best.name}` : 'Stiftung Warentest',
        accent: true
      },
      {
        label: 'Günstigster Preis',
        value: cheapest ? formatPrice(cheapest.price) : '–',
        note: cheapest ? `${cheapest.name}${cheapest.warentest ? '' : ' (ohne Note)'}` : 'Preisvergleich'
      },
      {
        label: 'Datenstand',
        value: generated && !Number.isNaN(generated.getTime())
          ? generated.toLocaleDateString('de-DE', { day: '2-digit', month: 'short', year: 'numeric' })
          : state.meta?.retrievedOn || '–',
        note: 'test.de + idealo'
      }
    ];

    $('#stats').innerHTML = stats.map((stat) => `
      <div class="stat">
        <dt>${escapeHtml(stat.label)}</dt>
        <dd class="${stat.accent ? 'accent' : ''}">${escapeHtml(stat.value)}<small>${escapeHtml(stat.note)}</small></dd>
      </div>
    `).join('');
  }

  function renderDataStatus() {
    if (!state.loaded) {
      $('#dataStatus').innerHTML =
        '<b>Keine Verbindung.</b> data/ranking.json konnte nicht geladen werden. Bitte die App über <code>npm start</code> öffnen.';
      return;
    }
    const meta = state.meta || {};
    const generated = meta.generatedAt ? new Date(meta.generatedAt) : null;
    const stamp = generated && !Number.isNaN(generated.getTime())
      ? generated.toLocaleString('de-DE', { dateStyle: 'long', timeStyle: 'short' })
      : 'unbekannt';
    $('#dataStatus').innerHTML = `<b>${state.products.length} Modelle</b> aus der test.de-Tabelle, davon <b>${escapeHtml(String(meta.gradedCount ?? state.gradeRanks.size))}</b> mit öffentlicher Stiftung-Note. Stand ${escapeHtml(stamp)}. ${escapeHtml(meta.source || '')} ${escapeHtml(meta.note || '')}`;
  }

  function filteredProducts() {
    const query = state.query.trim().toLowerCase();
    const maxPrice = state.maxPrice;

    const list = state.products.filter((product) => {
      if (state.form !== 'alle' && (product.form || 'Kopfhörer') !== state.form) return false;
      if (state.grade === '__none__' && Number.isFinite(product.warentest?.grade)) return false;
      if (state.grade && state.grade !== '__none__' && product.warentest?.label !== state.grade) return false;
      if (maxPrice !== null && !(Number.isFinite(product.price) && product.price <= maxPrice)) return false;
      if (!query) return true;
      const haystack = [
        product.name,
        product.brand,
        product.form,
        product.testde?.program,
        product.warentest?.label,
        product.warentest?.gradeText,
        product.warentest?.verdict || 'Note nicht öffentlich'
      ].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(query);
    });

    switch (state.sort) {
      case 'price':
        return list.sort((a, b) => priceValue(a) - priceValue(b) || gradeValue(a) - gradeValue(b));
      case 'date':
        return list.sort(
          (a, b) =>
            String(b.warentest?.date || b.testde?.published || '').localeCompare(
              String(a.warentest?.date || a.testde?.published || '')
            ) || gradeValue(a) - gradeValue(b)
        );
      case 'name':
        return list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'de'));
      default:
        return list.sort(compareByGrade);
    }
  }

  function cardHtml(product) {
    const grade = product.warentest;
    const hasGrade = Number.isFinite(grade?.grade);
    const label = hasGrade ? grade.label : 'nicht öffentlich';
    const verdict = hasGrade ? stripFazit(grade?.verdict) : '';
    const rank = state.gradeRanks.get(String(product.id));
    const image = product.image
      ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" width="300" height="250">`
      : `<span class="g-unbekannt" style="padding:10px 14px;border-radius:10px;font-size:12px;font-weight:700">Kein Bild</span>`;
    const priceLabel = product.priceSource === 'idealo' ? 'idealo ab' : 'test.de Ø';
    const dateLabel = hasGrade ? 'Stiftung Warentest' : 'Veröffentlicht';
    const dateValue = hasGrade
      ? formatDate(grade?.date, grade?.dateText)
      : formatDate(product.testde?.published, product.testde?.publishedText);
    const rankAria = rank ? `Platz ${rank} nach Stiftung-Warentest-Note` : 'Keine öffentliche Stiftung-Warentest-Note';

    return `
      <article class="card" data-id="${escapeHtml(product.id)}">
        <div class="thumb">
          <span class="rank ${rank && rank <= 3 ? 'top' : ''} ${rank ? '' : 'muted'}" aria-label="${rankAria}">${rank ? String(rank).padStart(2, '0') : '–'}</span>
          <span class="grade ${hasGrade ? gradeClass(label) : 'g-unbekannt'}">${hasGrade ? escapeHtml(gradeText(product)) : '–'}<small>${escapeHtml(label)}</small></span>
          ${image}
        </div>
        <div class="card-body">
          <p class="card-kicker">
            <span>${escapeHtml(product.brand || 'Kopfhörer')}</span>
            <span class="kicker-dot" aria-hidden="true"></span>
            <span>${escapeHtml(product.form || 'Kopfhörer')}</span>
            ${product.anc ? '<span class="kicker-dot" aria-hidden="true"></span><span>ANC</span>' : ''}
          </p>
          <h3>${escapeHtml(product.name)}</h3>
          <p class="verdict">${
            hasGrade
              ? verdict
                ? escapeHtml(verdict)
                : 'Kein Fazit im idealo-Eintrag hinterlegt.'
              : 'Note und Fazit auf test.de nur mit Zugang sichtbar.'
          }</p>
          <div class="card-meta">
            <div class="price"><small>${priceLabel}</small>${escapeHtml(formatPrice(product.price))}</div>
            <div class="test-date">${dateLabel}<b>${escapeHtml(dateValue)}</b></div>
          </div>
          <div class="card-actions">
            <button class="btn" type="button" data-detail="${escapeHtml(product.id)}">Details</button>
            ${product.url ? `<a class="btn btn-idealo" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">idealo ↗</a>` : ''}
          </div>
        </div>
      </article>
    `;
  }

  function render() {
    const list = filteredProducts();
    const grid = $('#grid');
    grid.innerHTML = list.map(cardHtml).join('');
    $('#empty').hidden = list.length !== 0;

    const headings = {
      grade: 'Nach Stiftung-Warentest-Note sortiert',
      price: 'Nach Preis sortiert',
      date: 'Nach Veröffentlichung sortiert',
      name: 'Alphabetisch sortiert'
    };
    const heading = $('#ranking-title');
    if (heading) heading.textContent = headings[state.sort] || headings.grade;

    const hint = $('#rankHint');
    if (hint) {
      const gradedCount = state.products.filter((product) => Number.isFinite(product.warentest?.grade)).length;
      hint.textContent = state.sort === 'grade'
        ? `Platz nach Stiftung-Note · ${gradedCount} von ${state.products.length} mit öffentlicher Note`
        : 'Platznummern gibt es nur für Modelle mit öffentlicher Stiftung-Note';
    }

    const gradedCount = state.products.filter((product) => Number.isFinite(product.warentest?.grade)).length;
    const ungradedCount = state.products.length - gradedCount;
    const sectionHints = {
      grade: `${gradedCount} Modelle haben eine öffentliche Stiftung-Note. Die übrigen ${ungradedCount} sind mit „Note nicht öffentlich“ markiert und stehen am Ende.`,
      price: `Sortiert nach Preis; bei gleichem Preis nach Note. ${gradedCount} Modelle haben eine öffentliche Note.`,
      date: `Neueste test.de-Veröffentlichung zuerst. Platznummern gibt es nur für die ${gradedCount} Modelle mit öffentlicher Note.`,
      name: `Alphabetisch sortiert. Platznummern gibt es nur für die ${gradedCount} Modelle mit öffentlicher Note.`
    };
    const sectionHint = $('#sectionHint');
    if (sectionHint) sectionHint.textContent = sectionHints[state.sort] || sectionHints.grade;

    const count = state.products.length;
    $('#count').innerHTML = list.length === count
      ? `<strong>${count}</strong> Modelle im Datensatz`
      : `<strong>${list.length}</strong> von ${count} Modellen`;
  }

  function openDetail(id) {
    const product = state.products.find((item) => String(item.id) === String(id));
    if (!product) return;

    const grade = product.warentest;
    const hasGrade = Number.isFinite(grade?.grade);
    const verdict = hasGrade ? stripFazit(grade?.verdict) : '';
    const specs = [
      ...buildSpecRows(product, numberDE.format),
      ['Testprogramm', product.testde?.program || 'keine Angabe'],
      ['Veröffentlicht', product.testde?.publishedText || 'keine Angabe'],
      ['Verfügbarkeit', product.testde?.available ? 'im Handel' : 'nicht mehr im Handel']
    ];
    const history = Array.isArray(grade?.history) ? grade.history : [];
    const priceLabel = product.priceSource === 'idealo' ? 'idealo-Bestpreis' : 'test.de-Durchschnittspreis';
    const priceStand = product.priceSource === 'idealo'
      ? formatDate(product.retrievedAt?.slice(0, 10), product.retrievedAt)
      : product.priceDate || '–';
    const testdeLink = product.testde?.detailUrl
      ? `<a class="btn" href="${escapeHtml(product.testde.detailUrl)}" target="_blank" rel="noopener noreferrer">Auf test.de ansehen ↗</a>`
      : '';

    $('#detailBody').innerHTML = `
      <div class="detail-top">
        <div class="detail-image">
          ${product.image ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="300" height="250">` : ''}
        </div>
        <div>
          <p class="detail-kicker">${escapeHtml(product.brand || '')} · ${escapeHtml(product.form || '')}${product.anc ? ' · ANC' : ''}</p>
          <h2 id="detailTitle">${escapeHtml(product.name)}</h2>
          <div class="detail-grade">
            ${
              hasGrade
                ? `<span class="grade ${gradeClass(grade.label)}">${escapeHtml(gradeText(product))}<small>${escapeHtml(grade.label)}</small></span>
                   <span style="font-size:13px;color:var(--muted)">Stiftung Warentest<br><b style="color:var(--ink)">${escapeHtml(formatDate(grade?.date, grade?.dateText))}</b></span>`
                : `<span class="grade g-unbekannt">–<small>nicht öffentlich</small></span>
                   <span style="font-size:13px;color:var(--muted)">Stiftung Warentest<br><b style="color:var(--ink)">Note nicht öffentlich</b></span>`
            }
          </div>
          <p class="detail-price"><span class="big">${escapeHtml(formatPrice(product.price))}</span><span class="was">${priceLabel}${product.offers ? ` · ${product.offers} Angebote` : ''} · Stand ${escapeHtml(priceStand)}</span></p>
          <div class="detail-cta">
            ${product.url ? `<a class="btn btn-solid" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">Bei idealo ansehen ↗</a>` : ''}
            ${testdeLink}
            <button class="btn" type="button" id="detailCloseBottom">Schließen</button>
          </div>
        </div>
      </div>
      <div class="detail-copy">
        <h3>${hasGrade ? 'Fazit aus dem idealo-Testeintrag' : 'Note und Fazit nicht öffentlich'}</h3>
        ${
          hasGrade
            ? `<blockquote>${verdict ? escapeHtml(verdict) : 'Für dieses Modell ist im idealo-Eintrag kein Fazit hinterlegt.'}</blockquote>
               <p class="detail-note">Quelle: ${escapeHtml(grade?.tester || 'Stiftung Warentest')} · Veröffentlicht am ${escapeHtml(grade?.dateText || '–')} · Erfasst am ${escapeHtml(product.retrievedAt ? formatDate(product.retrievedAt.slice(0, 10)) : '–')}</p>`
            : `<p>Die Stiftung Warentest veröffentlicht die Note für dieses Modell auf test.de nur mit kostenpflichtigem Zugang. Die App zeigt deshalb die öffentlichen Produktdaten – die Note wurde nicht geschätzt.</p>
               <p class="detail-note">Öffentliche Produktdaten von test.de, Veröffentlichung ${escapeHtml(product.testde?.publishedText || '–')}.${product.testde?.detailUrl ? ` <a href="${escapeHtml(product.testde.detailUrl)}" target="_blank" rel="noopener noreferrer">Zur Testseite ↗</a>` : ''}</p>`
        }
      </div>
      <div class="detail-specs">
        <h3>Produktdaten</h3>
        <dl class="specs">
          ${specs.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
          <div><dt>idealo-Durchschnitt</dt><dd>${escapeHtml(idealoAverageText(product, numberDE.format))}</dd></div>
        </dl>
        <p class="detail-note">Der idealo-Durchschnitt fasst alle Testberichte zusammen und ist <b>nicht</b> die Note der Stiftung Warentest. Für das Ranking zählt ausschließlich der Stiftung-Eintrag.</p>
        <p class="detail-note">Bauform, ANC und Gewicht sind öffentliche test.de-Produktdaten. Akku und Testwerte können kostenpflichtig sein.</p>
        ${history.length ? `
          <div class="detail-history">
            <h3>Weitere Stiftung-Warentest-Einträge</h3>
            <ul class="history-list">
              ${history.map((entry) => `<li><span>${escapeHtml(entry.tester || 'Stiftung Warentest')}</span><b>${escapeHtml(entry.gradeText || '–')} · ${escapeHtml(entry.dateText || '–')}</b></li>`).join('')}
            </ul>
          </div>` : ''}
      </div>
    `;

    const dialog = $('#detail');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    $('#detailCloseBottom')?.addEventListener('click', closeDetail);
  }

  function closeDetail() {
    const dialog = $('#detail');
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    document.body.style.overflow = '';
  }

  function downloadCsv() {
    const list = filteredProducts();
    const rows = [
      ['Platz (nach Note)', 'Name', 'Marke', 'Bauform', 'ANC', 'Stiftung-Warentest-Note', 'Note (Text)', 'Veröffentlicht', 'Preis (EUR)', 'Preisquelle', 'Testprogramm', 'test.de-Link', 'idealo-Link', 'idealo-Durchschnitt', 'Fazit']
    ];
    for (const product of list) {
      rows.push([
        state.gradeRanks.get(String(product.id)) ?? '',
        product.name,
        product.brand,
        product.form,
        product.anc === true ? 'ja' : product.anc === false ? 'nein' : 'keine Angabe',
        product.warentest?.grade ?? '',
        product.warentest?.gradeText ?? '',
        product.warentest?.date || product.testde?.published || '',
        Number.isFinite(product.price) ? product.price.toFixed(2).replace('.', ',') : '',
        product.priceSource === 'idealo' ? 'idealo' : 'test.de',
        product.testde?.program ?? '',
        product.testde?.detailUrl ?? '',
        product.url ?? '',
        Number.isFinite(product.idealoGrade) ? product.idealoGrade.toFixed(1).replace('.', ',') : '',
        stripFazit(product.warentest?.verdict)
      ]);
    }
    const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const csv = `\ufeff${rows.map((row) => row.map(escapeCell).join(';')).join('\r\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'kopfhoerer-testde.csv';
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  }

  function resetFilters() {
    state.query = '';
    state.form = 'alle';
    state.grade = '';
    state.maxPrice = null;
    state.sort = 'grade';
    $('#search').value = '';
    $('#grade').value = '';
    $('#sort').value = 'grade';
    $('#maxPrice').value = $('#maxPrice').max;
    $('#priceOut').textContent = 'alle';
    document.querySelectorAll('#formChips .chip').forEach((chip) => {
      chip.setAttribute('aria-pressed', String(chip.dataset.form === 'alle'));
    });
    render();
  }

  function showLookupNotice(type, html) {
    $('#lookupResult').innerHTML = `<div class="notice ${type}">${html}</div>`;
  }

  function renderLookupProduct(product, message) {
    const grade = product.warentest;
    if (!grade) {
      $('#lookupResult').innerHTML = `
        <div class="notice info">
          <b>${escapeHtml(product.name)}</b>${product.price ? ` · ab ${escapeHtml(formatPrice(product.price))}` : ''}<br>
          ${escapeHtml(message || 'Kein Stiftung-Warentest-Eintrag mit Note auf dieser Seite gefunden.')}
          ${product.url ? `<br><a href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">Produktseite öffnen ↗</a>` : ''}
        </div>`;
      return;
    }

    $('#lookupResult').innerHTML = `
      <div class="result-card">
        <div class="result-grade ${gradeClass(grade.label)}">${escapeHtml(numberDE.format(grade.grade))}<small>${escapeHtml(grade.label)}</small></div>
        <div>
          <h3>${escapeHtml(product.name)}</h3>
          <p>${escapeHtml(product.brand || '')} · ${escapeHtml(formatPrice(product.price))} · Test ${escapeHtml(grade.dateText || '–')}</p>
          ${grade.verdict ? `<p class="fazit">${escapeHtml(stripFazit(grade.verdict))}</p>` : ''}
          <div class="links">
            ${product.url ? `<a href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer">Bei idealo ansehen ↗</a>` : ''}
          </div>
        </div>
      </div>`;
  }

  async function lookup(event) {
    event.preventDefault();
    const input = $('#lookupUrl');
    const button = $('#lookupButton');
    const url = input.value.trim();

    if (!/idealo\.de\/preisvergleich\/OffersOfProduct\/\d+/i.test(url)) {
      showLookupNotice('error', 'Bitte einen idealo-Produktlink mit <code>/preisvergleich/OffersOfProduct/…</code> einfügen.');
      return;
    }

    button.disabled = true;
    button.textContent = 'Lese Seite …';
    showLookupNotice('info', 'Die idealo-Seite wird abgerufen und ausgewertet …');

    try {
      const response = await fetch(`api/lookup?url=${encodeURIComponent(url)}`);
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) throw new Error('static');
      const data = await response.json();

      if (!response.ok) {
        showLookupNotice(
          'error',
          `<b>Abruf nicht möglich.</b><br>${escapeHtml(data.message || 'Unbekannter Fehler.')}`
        );
        return;
      }

      renderLookupProduct(data.product, data.message);
    } catch (error) {
      if (error.message === 'static') {
        showLookupNotice(
          'info',
          '<b>Live-Abruf ist hier nicht verfügbar.</b><br>Diese Seite läuft ohne Server. Starte die App mit <code>npm start</code>, um idealo-Produktlinks direkt zu prüfen – oder nutze die Browser-Erweiterung.'
        );
      } else {
        showLookupNotice('error', `<b>Verbindung fehlgeschlagen.</b><br>${escapeHtml(error.message)}`);
      }
    } finally {
      button.disabled = false;
      button.textContent = 'Abrufen';
    }
  }

  // Events
  $('#search').addEventListener('input', (event) => {
    state.query = event.target.value;
    render();
  });

  $('#grade').addEventListener('change', (event) => {
    state.grade = event.target.value;
    render();
  });

  $('#sort').addEventListener('change', (event) => {
    state.sort = event.target.value;
    render();
  });

  $('#maxPrice').addEventListener('input', (event) => {
    const value = Number(event.target.value);
    const max = Number(event.target.max);
    state.maxPrice = value >= max ? null : value;
    $('#priceOut').textContent = state.maxPrice === null ? 'alle' : `bis ${euro.format(value)}`;
    render();
  });

  $('#filters').addEventListener('submit', (event) => event.preventDefault());

  $('#reset').addEventListener('click', (event) => {
    event.preventDefault();
    resetFilters();
  });

  $('#emptyReset').addEventListener('click', resetFilters);
  $('#reload').addEventListener('click', loadData);
  $('#exportCsv').addEventListener('click', downloadCsv);
  $('#lookupForm').addEventListener('submit', lookup);

  $('#grid').addEventListener('click', (event) => {
    const detailButton = event.target.closest('[data-detail]');
    if (detailButton) {
      openDetail(detailButton.dataset.detail);
      return;
    }
    if (event.target.closest('a')) return;
    const card = event.target.closest('.card');
    if (card) openDetail(card.dataset.id);
  });

  $('#detailClose').addEventListener('click', closeDetail);
  $('#detail').addEventListener('click', (event) => {
    if (event.target === event.currentTarget) closeDetail();
  });
  $('#detail').addEventListener('close', () => {
    document.body.style.overflow = '';
  });

  loadData();
})();
