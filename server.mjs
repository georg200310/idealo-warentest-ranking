#!/usr/bin/env node
/**
 * Lokaler Server für die Kopfhörer-Check-App.
 *
 * - liefert die statische Website aus
 * - stellt den Datensatz unter /api/products bereit
 * - ruft mit /api/lookup eine idealo-Produktseite ab und gibt die
 *   Stiftung-Warentest-Note zurück
 *
 * Wichtig: idealo blockiert Abrufe von Rechenzentrums-IP-Adressen häufig mit
 * HTTP 403. Der Live-Abruf funktioniert deshalb vor allem auf einem normalen
 * Internetanschluss. Die App fällt in diesem Fall auf den gespeicherten
 * Datensatz zurück und erklärt die Grenze im Browser.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { parseProductPage } from './scripts/parser.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number.parseInt(process.env.PORT || '3000', 10);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

const IDEALO_HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'de-DE,de;q=0.9,en;q=0.6',
  'cache-control': 'no-cache'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body)
  });
  res.end(body);
}

async function serveStatic(req, res, pathname) {
  if (pathname !== '/') {
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      sendJson(res, 400, { error: 'bad_request', message: 'Ungültiger Pfad.' });
      return;
    }
    if (decoded.split('/').some((segment) => segment.startsWith('.'))) {
      sendJson(res, 404, { error: 'not_found' });
      return;
    }
  }

  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const target = join(ROOT, normalize(relative));
  if (target !== ROOT && !target.startsWith(ROOT + sep)) {
    sendJson(res, 403, { error: 'forbidden' });
    return;
  }

  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(target);
    const extension = extname(target).toLowerCase();
    const revalidate = ['.html', '.css', '.js', '.mjs'].includes(extension);
    res.writeHead(200, {
      'content-type': MIME[extension] || 'application/octet-stream',
      'content-length': body.length,
      'cache-control': target.endsWith('ranking.json')
        ? 'no-store'
        : revalidate
          ? 'no-cache'
          : 'public, max-age=3600'
    });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not_found', message: 'Datei nicht gefunden.' });
  }
}

function readBody(req, limit = 10_000) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('request_too_large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function isIdealoProductUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === 'https:' &&
      /(^|\.)idealo\.de$/i.test(url.hostname) &&
      /^\/preisvergleich\/OffersOfProduct\/\d+/i.test(url.pathname)
    );
  } catch {
    return false;
  }
}

async function lookup(url) {
  const response = await fetch(url, {
    headers: IDEALO_HEADERS,
    redirect: 'follow',
    signal: AbortSignal.timeout(20_000)
  });

  if (response.status === 403 || response.status === 429 || response.status === 503) {
    return {
      status: 502,
      payload: {
        error: 'blocked',
        status: response.status,
        message:
          'idealo hat den Abruf abgelehnt (Bot-Schutz). Starte den Abruf auf einem normalen Internetanschluss oder nutze die Browser-Erweiterung auf einer selbst geöffneten Produktseite.'
      }
    };
  }

  if (!response.ok) {
    return {
      status: 502,
      payload: {
        error: 'upstream',
        status: response.status,
        message: `idealo antwortete mit HTTP ${response.status}.`
      }
    };
  }

  const html = await response.text();
  const product = parseProductPage({
    html,
    url: response.url || url,
    retrievedAt: new Date().toISOString()
  });

  if (!product) {
    return {
      status: 422,
      payload: { error: 'unparsable', message: 'Die Seite konnte nicht gelesen werden.' }
    };
  }

  if (!product.warentest) {
    return {
      status: 200,
      payload: {
        product,
        message:
          'Dieses Produkt hat auf idealo aktuell keinen Stiftung-Warentest-Eintrag mit Note.'
      }
    };
  }

  return { status: 200, payload: { product } };
}

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

  try {
    if (requestUrl.pathname === '/api/health') {
      sendJson(res, 200, { ok: true, service: 'kopfhoerer-check' });
      return;
    }

    if (requestUrl.pathname === '/api/products') {
      const raw = await readFile(join(ROOT, 'data', 'ranking.json'), 'utf8');
      res.writeHead(200, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store'
      });
      res.end(raw);
      return;
    }

    if (requestUrl.pathname === '/api/lookup') {
      let target = requestUrl.searchParams.get('url') || '';

      if (req.method === 'POST') {
        const body = await readBody(req);
        try {
          target = JSON.parse(body).url || target;
        } catch {
          sendJson(res, 400, { error: 'bad_request', message: 'Ungültiges JSON.' });
          return;
        }
      }

      if (!isIdealoProductUrl(target)) {
        sendJson(res, 400, {
          error: 'invalid_url',
          message:
            'Bitte eine idealo-Produktseite angeben, z. B. https://www.idealo.de/preisvergleich/OffersOfProduct/…'
        });
        return;
      }

      const result = await lookup(target);
      sendJson(res, result.status, result.payload);
      return;
    }

    if (requestUrl.pathname.startsWith('/api/')) {
      sendJson(res, 404, { error: 'not_found', message: 'Unbekannter API-Endpunkt.' });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'method_not_allowed' });
      return;
    }

    await serveStatic(req, res, requestUrl.pathname);
  } catch (error) {
    const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    sendJson(res, isTimeout ? 504 : 500, {
      error: isTimeout ? 'timeout' : 'internal',
      message: isTimeout
        ? 'idealo hat nicht rechtzeitig geantwortet.'
        : 'Unerwarteter Fehler beim Abruf.'
    });
  }
});

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  server.listen(PORT, HOST, () => {
    console.log(`Kopfhörer-Check läuft auf http://localhost:${PORT} (${HOST})`);
    console.log('Live-Abruf: idealo blockiert häufig IP-Adressen von Servern (HTTP 403).');
  });
}

export { server };
