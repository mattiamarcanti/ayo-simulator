// Registra il service worker (sw.js): con internet il gioco arriva sempre aggiornato
// dalla rete, senza internet parte con l'ultima versione salvata.

const DEV_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export function setupServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  // In locale il service worker resta spento, così si lavora senza copie salvate di mezzo.
  // Per provarlo aprire la pagina con ?sw (es. http://localhost:8000/?sw=1).
  const isDev = DEV_HOSTS.includes(location.hostname) && !new URLSearchParams(location.search).has('sw');
  if (isDev) {
    removeServiceWorker();
    return;
  }

  // Prima si carica il gioco, poi si scarica la copia per l'offline.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

async function register() {
  try {
    await navigator.serviceWorker.register('./sw.js');
  } catch (error) {
    console.warn('Service worker non registrato', error);
  }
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
