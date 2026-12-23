// Client minimo per Supabase con fetch, senza librerie: accesso anonimo (Auth) e API REST del database.
// - Il primo accesso crea un utente anonimo (niente email né password); la sessione resta nel telefono
//   (localStorage) e si rinnova da sola.
// - Le richieste falliscono con CloudError: `offline` = rete assente o troppo lenta, altrimenti `status`
//   e `code` sono quelli di Supabase (es. 23505 = valore già usato, 42501 = permesso negato).
import { SUPABASE_KEY, SUPABASE_URL } from './config.js';

const AUTH_KEY = 'ayo-simulator-auth';
const TIMEOUT = 12000;
const EARLY_REFRESH = 60; // secondi: il token si rinnova un minuto prima che scada

export class CloudError extends Error {
  constructor(message, { status = 0, code = null, offline = false } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.offline = offline;
  }
}

let session = readSession();
let pendingAuth = null;

function readSession() {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY));
    return s?.access_token && s?.refresh_token ? s : null;
  } catch {
    return null;
  }
}

function storeSession(data) {
  const now = Math.floor(Date.now() / 1000);
  session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Number.isFinite(data.expires_at) ? data.expires_at : now + (data.expires_in ?? 3600),
    user_id: data.user?.id ?? session?.user_id ?? null,
  };
  try {
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  } catch {
    // spazio pieno: la sessione resta in memoria
  }
  return session;
}

function clearSession() {
  session = null;
  try {
    localStorage.removeItem(AUTH_KEY);
  } catch {
    // niente da togliere
  }
}

async function send(path, { method = 'GET', body, headers = {}, token = null } = {}) {
  const h = { apikey: SUPABASE_KEY, ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = `Bearer ${token}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  let response;
  let text;
  try {
    response = await fetch(SUPABASE_URL + path, {
      method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    text = await response.text();
  } catch {
    throw new CloudError('Rete non raggiungibile', { offline: true });
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message = data?.message || data?.msg || data?.error_description || `HTTP ${response.status}`;
    throw new CloudError(message, { status: response.status, code: data?.code ?? data?.error_code ?? null });
  }
  return data;
}

// Un solo accesso o rinnovo alla volta, anche se più richieste partono insieme.
function once(fn) {
  if (!pendingAuth) pendingAuth = fn().finally(() => { pendingAuth = null; });
  return pendingAuth;
}

const signUp = async () => storeSession(await send('/auth/v1/signup', { method: 'POST', body: {} }));
const signInAnonymously = () => once(signUp);

const refreshSession = () => once(async () => {
  try {
    return storeSession(await send('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: session.refresh_token },
    }));
  } catch (error) {
    // sessione non più valida: se ne fa una nuova (poi il cloud ricollega il giocatore col codice di recupero)
    if (!error.offline && error.status >= 400 && error.status < 500) {
      clearSession();
      return signUp();
    }
    throw error;
  }
});

async function accessToken(force = false) {
  if (!session) return (await signInAnonymously()).access_token;
  if (force || session.expires_at - EARLY_REFRESH <= Date.now() / 1000) return (await refreshSession()).access_token;
  return session.access_token;
}

// Richiesta all'API del database come utente (anonimo). Se il token risulta scaduto si rinnova e si riprova.
async function request(path, options = {}) {
  try {
    return await send(path, { ...options, token: await accessToken() });
  } catch (error) {
    if (error.status !== 401) throw error;
    return send(path, { ...options, token: await accessToken(true) });
  }
}

export const hasSession = () => Boolean(session);

// Token dell'utente (anonimo) per Realtime, rinnovato se sta per scadere. null senza sessione o senza rete:
// i canali pubblici di Realtime funzionano anche solo con la chiave pubblica.
export async function realtimeToken() {
  if (!session) return null;
  try {
    return await accessToken();
  } catch {
    return null;
  }
}

// Funzione del database (es. create_player).
export const rpc = (name, args = {}) => request(`/rest/v1/rpc/${name}`, { method: 'POST', body: args });

// Righe nuove; quelle con un id già presente (invio ripetuto) vengono ignorate.
export const insertRows = (table, rows) => request(`/rest/v1/${table}?on_conflict=id`, {
  method: 'POST',
  body: rows,
  headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
});

// Crea la riga o, se esiste già (stessa `key`), la aggiorna.
export const upsertRow = (table, row, key) => request(`/rest/v1/${table}?on_conflict=${key}`, {
  method: 'POST',
  body: row,
  headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
});

// Aggiorna le righe che rispettano il filtro (es. "id=eq.123").
export const updateRows = (table, filter, values) => request(`/rest/v1/${table}?${filter}`, {
  method: 'PATCH',
  body: values,
  headers: { Prefer: 'return=minimal' },
});

export const selectRows = (table, query) => request(`/rest/v1/${table}?${query}`);
