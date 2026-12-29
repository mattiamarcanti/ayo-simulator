// Service worker di Ayo Simulator: "prima la rete".
// - Con internet ogni file arriva dalla rete, quindi il gioco è sempre aggiornato
//   all'ultimo push, senza numeri di versione da cambiare.
// - Ogni file scaricato viene salvato: senza internet (o con la rete troppo lenta)
//   il gioco parte con l'ultima versione vista.
// - Eccezione: i personaggi 3D (.vrm, 4-8 MB l'uno) arrivano subito dalla copia salvata, e intanto si
//   chiede al server se sono cambiati (cacheFirst): la versione nuova si vede dalla partita dopo.
//   Riscaricarli ogni volta rendeva lentissimo l'avvio di Ayo Volley sul telefono.
//
// Non serve cambiare CACHE a ogni rilascio: si cambia solo se si vuole buttare via
// tutto quello che è salvato sui telefoni e riscaricarlo da capo.
const CACHE = 'ayo-v1';
const CACHE_PREFIX = 'ayo-';

// Oltre questo tempo senza risposta dalla rete si usa la copia salvata
// (la rete intanto continua a scaricare e aggiorna la copia per la volta dopo).
const NETWORK_TIMEOUT = 3000;

// File di base. Il resto (moduli in src/, PNG dei vestiti...) viene trovato da solo
// seguendo gli import dei moduli e i percorsi scritti nel codice e nei JSON:
// aggiungere un oggetto o un modulo non richiede di toccare questo elenco.
const CORE = [
  './',
  './index.html',
  './manifest.json',
  './lib/phaser.min.js',
  './assets/fonts/press-start-2p.woff2',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './src/main.js',
  './data/items.json',
  './data/quotes.json',
  './data/characters.json',
];

const ROOT = new URL('./', self.location).href;

// import ... from './x.js', import './x.js', export ... from './x.js', import('./x.js')
const IMPORT_RE = /\b(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/g;
// Percorsi di file del gioco scritti come stringhe, relativi alla pagina (es. 'assets/ayo/body/testa.png').
const ASSET_RE = /^(?:\.\/)?(?:assets|data|icons|lib)\/[^'"`$\n]+\.(?:png|jpe?g|gif|webp|json|woff2?|ttf|mp3|ogg|wav|m4a|vrm|glb)$/i;
const STRING_RE = /['"`]([^'"`\n]+)['"`]/g;
// File grandi che cambiano di rado: prima la copia salvata (cacheFirst).
const BIG_RE = /\.(?:vrm|glb)$/i;

// Alla prima apertura si salva subito tutto il gioco, così funziona offline anche
// nelle parti non ancora visitate.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' salta la cache HTTP del browser: si salvano sempre i file appena pubblicati.
    await cache.addAll(CORE.map((path) => new Request(path, { cache: 'reload' })));
    await precacheReferences(cache);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Le richieste ad altri siti passano dritte, senza copie salvate: tra queste il database online
  // (Supabase), che deve rispondere sempre coi dati veri.
  if (url.origin !== self.location.origin) return;

  // La pagina si salva senza ?parametri, così ?sw=1 e simili ritrovano la stessa copia.
  const isPage = request.mode === 'navigate';
  const key = isPage ? url.origin + url.pathname : request;
  // no-cache: il browser chiede sempre al server se il file è cambiato
  // (GitHub Pages altrimenti lo terrebbe vecchio fino a 10 minuti).
  if (BIG_RE.test(url.pathname)) {
    event.respondWith(cacheFirst(event, request));
    return;
  }
  const network = fetch(isPage ? new Request(url.href, { cache: 'no-cache' }) : new Request(request, { cache: 'no-cache' }));
  // Il file arriva al gioco subito; la copia si salva in parallelo, e il service worker
  // resta vivo finché il salvataggio finisce (anche se ha già risposto con la copia vecchia).
  event.waitUntil(network.then((response) => save(key, response)).catch(() => {}));
  event.respondWith(networkFirst(network, key, isPage));
});

// Notifica spedita dalla Edge Function "push" (supabase/functions/push): { title, body, tag }.
// Va mostrata sempre, anche col gioco aperto: iOS toglie il permesso a chi riceve notifiche senza mostrarle.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data?.json() ?? {};
  } catch {
    // contenuto illeggibile: si mostra il messaggio generico
  }
  event.waitUntil((async () => {
    const { lang, translate } = await notificationLanguage();
    await self.registration.showNotification(translate(data.title || 'Ayo Simulator'), {
      body: translate(data.body || 'Ayo ti aspetta!'),
      icon: './icons/icon-192.png',
      tag: data.tag,
      lang,
    });
  })());
});

// La lingua scelta nel gioco (la lascia src/i18n.js nella cache "language") e il suo dizionario. Si traducono solo le
// frasi che ci sono nel dizionario (il promemoria dell'handshake): quelle scritte dall'admin restano com'è scritto.
async function notificationLanguage() {
  const italian = { lang: 'it', translate: (text) => text };
  try {
    const saved = await (await caches.open('language')).match('./language');
    const lang = saved ? await saved.text() : 'it';
    if (lang === 'it') return italian;
    const path = `./data/i18n/${lang}.json`;
    const response = await caches.match(path) ?? await fetch(path);
    const dictionary = await response.json();
    return { lang, translate: (text) => dictionary[text] ?? text };
  } catch {
    return italian;
  }
}

// Toccandola si torna al gioco, se è già aperto, altrimenti si apre.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    // non la guida né il pannello admin, che stanno sotto lo stesso indirizzo
    const game = windows.find((client) => [ROOT, `${ROOT}index.html`].includes(client.url.split(/[?#]/)[0]));
    if (game) await game.focus();
    else await self.clients.openWindow(ROOT);
  })());
});

function save(key, response) {
  if (!response.ok || response.type !== 'basic') return undefined;
  // La copia va fatta subito, prima che il gioco inizi a leggere la risposta.
  const copy = response.clone();
  return caches.open(CACHE).then((cache) => cache.put(key, copy));
}

// La copia salvata subito; poi, in sottofondo, si chiede al server se il file è cambiato. Con ETag o
// Last-Modified della copia la risposta è "304, non cambiato", senza riscaricare i megabyte del file.
async function cacheFirst(event, request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (!cached) {
    const response = await fetch(new Request(request, { cache: 'no-cache' }));
    event.waitUntil(Promise.resolve(save(request, response)).catch(() => {}));
    return response;
  }
  event.waitUntil(refresh(cache, request, cached).catch(() => {}));
  return cached;
}

async function refresh(cache, request, cached) {
  const headers = {};
  const etag = cached.headers.get('ETag');
  const modified = cached.headers.get('Last-Modified');
  if (etag) headers['If-None-Match'] = etag;
  if (modified) headers['If-Modified-Since'] = modified;
  const response = await fetch(request.url, { cache: 'no-store', headers });
  if (response.status === 200 && response.type === 'basic') await cache.put(request, response);
}

async function networkFirst(network, key, isPage) {
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT, null));
  try {
    const response = await Promise.race([network, timeout]);
    if (response?.ok) return response;
  } catch {
    // offline: si usa la copia salvata
  }

  const cache = await caches.open(CACHE);
  const cached = await cache.match(key, { ignoreSearch: isPage }) || (isPage && await cache.match(ROOT));
  if (cached) return cached;
  // Nessuna copia: si aspetta la rete comunque (o si mostra il suo errore).
  return network;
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
