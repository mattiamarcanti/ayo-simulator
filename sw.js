// Service worker di Ayo Simulator: salva tutti i file del gioco, così dopo il primo
// caricamento si gioca anche offline.
//
// A OGNI RILASCIO incrementare VERSION (ayo-v1 → ayo-v2 → ...): è il cambio di questo
// file che fa scaricare la versione nuova. Altrimenti l'app installata resta a quella vecchia.
const VERSION = 'ayo-v1';
const CACHE_PREFIX = 'ayo-';

// File di base. Il resto (moduli in src/, PNG dei vestiti...) viene trovato da solo
// seguendo gli import dei moduli e i percorsi scritti nel codice e nei JSON:
// aggiungere un oggetto o un modulo non richiede di toccare questo elenco.
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './sw.js',
  './lib/phaser.min.js',
  './assets/fonts/press-start-2p.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/main.js',
  './data/items.json',
  './data/quotes.json',
];

const ROOT = new URL('./', self.location).href;

// import ... from './x.js', import './x.js', export ... from './x.js', import('./x.js')
const IMPORT_RE = /\b(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g;
// Percorsi di file del gioco scritti come stringhe, relativi alla pagina (es. 'assets/ayo/body/testa.png').
const ASSET_RE = /^(?:\.\/)?(?:assets|data|icons|lib)\/[^'"`$\n]+\.(?:png|jpe?g|gif|webp|json|woff2?|ttf|mp3|ogg|wav|m4a)$/i;
const STRING_RE = /['"`]([^'"`\n]+)['"`]/g;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    // cache: 'reload' salta la cache HTTP del browser: si salvano sempre i file appena pubblicati.
    await cache.addAll(CORE.map((path) => new Request(path, { cache: 'reload' })));
    await precacheReferences(cache);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== VERSION)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

// La pagina chiede di passare subito alla versione nuova (tocco sull'avviso di aggiornamento).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(request.mode === 'navigate' ? openPage(request) : cacheFirst(request));
});

// La pagina del gioco: sempre quella salvata (anche con ?parametri), la rete solo se manca.
// Si legge solo dalla cache di questa versione: mentre una versione nuova aspetta,
// la vecchia non deve mescolare i suoi file con quelli nuovi.
async function openPage(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request, { ignoreSearch: true }) || await cache.match(ROOT);
  if (cached) return cached;
  return fetch(request);
}

async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const cached = await cache.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  // Un file sfuggito alla lista viene salvato al primo uso.
  if (response.ok && response.type === 'basic') {
    cache.put(request, response.clone()).catch(() => {});
  }
  return response;
}

// Segue import e percorsi a partire dai file di base e salva tutto quello che trova.
async function precacheReferences(cache) {
  const seen = new Set(CORE.map((path) => new URL(path, ROOT).href));
  const queue = [...seen].filter(isScanned);

  while (queue.length > 0) {
    const url = queue.shift();
    const response = await cache.match(url);
    if (!response) continue;

    for (const next of findReferences(url, await response.text())) {
      if (seen.has(next)) continue;
      seen.add(next);
      try {
        const fresh = await fetch(new Request(next, { cache: 'reload' }));
        if (!fresh.ok) throw new Error(`HTTP ${fresh.status}`);
        await cache.put(next, fresh);
        if (isScanned(next)) queue.push(next);
      } catch (error) {
        // Un file mancante non blocca il resto: se serve, verrà salvato al primo uso online.
        console.warn('[sw] file non salvato:', next, error);
      }
    }
  }
}

// Si leggono solo i moduli del gioco e i JSON, non Phaser.
function isScanned(url) {
  if (!url.startsWith(ROOT)) return false;
  const path = url.slice(ROOT.length).split('?')[0];
  return (path.startsWith('src/') && path.endsWith('.js')) || path.endsWith('.json');
}

function findReferences(url, text) {
  const found = new Set();
  const addAsset = (value) => {
    if (ASSET_RE.test(value)) found.add(new URL(value, ROOT).href);
  };

  if (url.split('?')[0].endsWith('.json')) {
    try {
      walkStrings(JSON.parse(text), addAsset);
    } catch {
      // JSON non valido: niente da seguire
    }
    return found;
  }

  for (const match of text.matchAll(IMPORT_RE)) {
    const specifier = match[1] || match[2];
    // Solo moduli locali: './x.js' e '../x.js'.
    if (/^\.\.?\//.test(specifier) && specifier.endsWith('.js')) {
      found.add(new URL(specifier, url).href);
    }
  }
  for (const match of text.matchAll(STRING_RE)) addAsset(match[1]);
  return found;
}

function walkStrings(value, visit) {
  if (typeof value === 'string') visit(value);
  else if (Array.isArray(value)) value.forEach((item) => walkStrings(item, visit));
  else if (value && typeof value === 'object') Object.values(value).forEach((item) => walkStrings(item, visit));
}
