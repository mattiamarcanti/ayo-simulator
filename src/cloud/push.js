// Notifiche sul telefono (Web Push): si accendono e si spengono in Impostazioni.
//
// - Il browser dà un'iscrizione (endpoint e chiavi) che va nel database (push_subscribe); da lì la Edge
//   Function "push" di Supabase spedisce, e sw.js mostra la notifica anche a gioco chiuso.
// - Servono il service worker (quindi HTTPS: niente sito di test in http), internet e un giocatore online.
//   Su iPhone e iPad solo dall'app aggiunta alla Home, da iOS 16.4: nel browser risultano da installare.
// - L'iscrizione si rimanda a ogni apertura del gioco (refreshPush): può cambiare da sola, e il telefono può
//   essere stato ricollegato al giocatore.
import { getPlayer, isCloudEnabled, playerRpc, track } from './cloud.js';
import { claimPushReward } from '../save.js';

const ENABLED_KEY = 'ayo-simulator-push'; // '1' = il giocatore ha acceso le notifiche su questo telefono
const INVITED_KEY = 'ayo-simulator-push-invited'; // '1' = ha già risposto all'invito della Home
const KEY_TRIES = 5; // la chiave del server si crea alla prima richiesta in assoluto: si aspetta un attimo
const KEY_WAIT = 1500;
const SW_WAIT = 10000;

const MESSAGES = {
  unsupported: 'Questo browser non può ricevere notifiche',
  install: 'Prima aggiungi il gioco alla schermata Home e aprilo da lì',
  denied: 'Le notifiche sono bloccate: sbloccale nelle impostazioni del browser o del telefono',
  dismissed: 'Notifiche non attivate',
  no_player: 'Prima scegli il tuo nome',
  offline: 'Serve internet. Riprova quando sei online',
  error: 'Notifiche non disponibili ora. Riprova più tardi',
};
export const pushMessage = (code) => MESSAGES[code] ?? MESSAGES.error;

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function isEnabled() {
  try {
    return localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function setEnabled(on) {
  try {
    if (on) localStorage.setItem(ENABLED_KEY, '1');
    else localStorage.removeItem(ENABLED_KEY);
  } catch {
    // archivio non disponibile: alla prossima apertura risultano spente
  }
}

// 'on', 'off' (si possono accendere) oppure perché non si può: 'install', 'unsupported', 'denied', 'no_player'.
export function pushStatus() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIOS && !isInstalled() ? 'install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'denied';
  if (!isCloudEnabled() || !getPlayer()) return 'no_player';
  return isEnabled() && Notification.permission === 'granted' ? 'on' : 'off';
}

// L'invito della Home ad accendere le notifiche: una volta sola per telefono, e solo a chi può farlo subito.
export function shouldInvitePush() {
  try {
    return localStorage.getItem(INVITED_KEY) !== '1' && pushStatus() === 'off' && Notification.permission === 'default';
  } catch {
    return false;
  }
}

export function pushInviteAnswered() {
  try {
    localStorage.setItem(INVITED_KEY, '1');
  } catch {
    // archivio non disponibile: l'invito tornerà
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function registration() {
  const ready = await Promise.race([navigator.serviceWorker.ready, wait(SW_WAIT)]);
  if (!ready) throw new Error('Service worker non pronto');
  return ready;
}

async function serverKey() {
  for (let i = 0; i < KEY_TRIES; i++) {
    const key = await playerRpc('push_public_key');
    if (key) return Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    await wait(KEY_WAIT);
  }
  throw new Error('Chiave delle notifiche non ancora pronta');
}

const sameKey = (buffer, key) => {
  const bytes = buffer ? new Uint8Array(buffer) : null;
  return bytes?.length === key.length && bytes.every((b, i) => b === key[i]);
};

// Iscrive il telefono (o riusa l'iscrizione che c'è) e la manda al database.
async function subscribe() {
  const [{ pushManager }, key] = await Promise.all([registration(), serverKey()]);
  let subscription = await pushManager.getSubscription();
  if (subscription && !sameKey(subscription.options?.applicationServerKey, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  const result = await playerRpc('push_subscribe', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  if (!result?.ok) throw new Error(result?.error ?? 'Iscrizione rifiutata');
}

// Va chiamata direttamente da un tocco: il permesso si può chiedere solo lì (iOS).
// La prima volta dà anche il premio in Ayocoins (reward, 0 se già ricevuto).
// Restituisce { ok: true, reward } oppure { ok: false, error: codice di pushMessage }.
export async function enablePush() {
  const status = pushStatus();
  if (status !== 'off' && status !== 'on') return { ok: false, error: status };
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return { ok: false, error: permission === 'denied' ? 'denied' : 'dismissed' };
    await subscribe();
    setEnabled(true);
    const reward = claimPushReward();
    track('setting', { notifications: true, reward });
    return { ok: true, reward };
  } catch (error) {
    console.warn('[push] notifiche non attivate', error);
    return { ok: false, error: error.offline ? 'offline' : 'error' };
  }
}

export async function disablePush() {
  try {
    // tolta l'iscrizione dal telefono non arriva più niente, anche se il database non risponde
    const subscription = await (await registration()).pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch (error) {
    console.warn('[push] notifiche non disattivate', error);
    return { ok: false, error: 'error' };
  }
  setEnabled(false);
  track('setting', { notifications: false });
  playerRpc('push_unsubscribe').catch(() => {}); // se non arriva, la toglie il primo invio (risposta 410)
  return { ok: true };
}

// All'apertura del gioco, se le notifiche sono accese.
export async function refreshPush() {
  if (pushStatus() !== 'on') return;
  try {
    await subscribe();
  } catch (error) {
    console.warn('[push] iscrizione non aggiornata', error);
  }
}
