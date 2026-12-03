// Registra il service worker (sw.js), che salva il gioco per giocare offline,
// e mostra un avviso quando è pronta una versione nuova.

const DEV_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
const BANNER_TIME = 12000;

let updating = false;
let hideTimer = 0;

export function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // In locale il service worker nasconderebbe le modifiche ai file: resta spento,
  // a meno di aprire la pagina con ?sw (es. http://localhost:8000/?sw=1) per provarlo.
  const isDev = DEV_HOSTS.includes(location.hostname) && !new URLSearchParams(location.search).has('sw');
  if (isDev) {
    removeServiceWorker();
    return;
  }

  // Si ricarica solo dopo un tocco sull'avviso: alla prima installazione il controllo
  // passa al service worker senza bisogno di ricaricare.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload();
  });

  // Prima si carica il gioco, poi si scarica la copia per l'offline.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

async function register() {
  let registration;
  try {
    registration = await navigator.serviceWorker.register('./sw.js');
  } catch (error) {
    console.warn('Service worker non registrato', error);
    return;
  }

  offerUpdate(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') offerUpdate(worker);
    });
  });

  // Su iPhone l'app resta aperta a lungo in background: al ritorno si controlla se c'è una versione nuova.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    registration.update().catch(() => {});
    offerUpdate(registration.waiting);
  });
}

// Una versione nuova è scaricata e aspetta: si avvisa il giocatore.
// Se non tocca l'avviso, parte comunque la prossima volta che l'app viene chiusa e riaperta.
function offerUpdate(worker) {
  // Senza un controller è la prima installazione, non un aggiornamento.
  if (!worker || !navigator.serviceWorker.controller || updating) return;

  const banner = document.getElementById('update-banner');
  if (!banner) return;
  banner.textContent = 'Nuova versione! Tocca per aggiornare';
  banner.hidden = false;
  banner.onclick = () => {
    updating = true;
    banner.textContent = 'Aggiornamento…';
    if (worker.state === 'activated') location.reload();
    else worker.postMessage({ type: 'SKIP_WAITING' });
  };

  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!updating) banner.hidden = true;
  }, BANNER_TIME);
}

async function removeServiceWorker() {
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((registration) => registration.unregister()));
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('ayo-')).map((name) => caches.delete(name)));
  } catch {
    // niente da togliere
  }
}
