// Edge Function "push" di Supabase: spedisce le notifiche del gioco (Web Push) ai telefoni.
//
// Pubblicarla (una volta sola, e di nuovo se questo file cambia), PRIMA della migrazione 005:
//   Supabase → Edge Functions → Deploy a new function → Via Editor → nome: push → incollare tutto questo
//   file → Deploy. Poi, nei dettagli della funzione, spegnere "Verify JWT" (chi può usarla lo decide il
//   codice segreto, vedi sotto). Non servono segreti né variabili da impostare.
//
// - La chiama solo il database (private.push_kick) col codice segreto nell'intestazione x-push-secret.
//   Il codice lo controllano le funzioni push_* del database: senza quello giusto non esce niente.
// - Alla prima chiamata crea le chiavi VAPID (firmano le richieste ai servizi di notifiche) e le salva nel
//   database (push_store_keys). Non vanno mai cambiate: i telefoni già iscritti non riceverebbero più niente.
// - Niente librerie: cifratura (RFC 8291, aes128gcm) e firma (RFC 8292) con la crittografia del sistema.

const SUPABASE_URL = 'https://ewegszlhfipkzxnfnadu.supabase.co';
const SUPABASE_KEY = 'sb_publishable_-RL5dcVM7CJkO1kHw2XQ3A_gFzQ4h-K'; // pubblica, la stessa di src/cloud/config.js
const SUBJECT = 'https://mattiamarcanti.github.io/ayo-simulator/'; // chi manda, per i servizi di notifiche
const BATCH = 50;
const MAX_BATCHES = 20;
const SEND_TIMEOUT = 10000;
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

const utf8 = (text) => new TextEncoder().encode(text);

export function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

// Corpo cifrato della notifica: lo può leggere solo il telefono con quelle chiavi (p256dh, auth).
// `keys` e `salt` si passano solo nelle prove; di solito sono nuovi ogni volta.
export async function encrypt(text, p256dh, auth, keys = null, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const phoneKey = fromBase64Url(p256dh);
  const pair = keys ?? await crypto.subtle.generateKey(P256, true, ['deriveBits']);
  const ourKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: await crypto.subtle.importKey('raw', phoneKey, P256, false, []) }, pair.privateKey, 256));
  const secret = await hkdf(fromBase64Url(auth), shared, concat(utf8('WebPush: info\0'), phoneKey, ourKey), 32);
  const contentKey = await hkdf(salt, secret, utf8('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, utf8('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, concat(utf8(text), new Uint8Array([2]))));
  // sale, grandezza del blocco (4096), lunghezza della chiave (65), chiave, testo cifrato
  return concat(salt, new Uint8Array([0, 0, 16, 0, ourKey.length]), ourKey, sealed);
}

// Chiavi VAPID nuove: { publicKey: base64url, privateKey: JWK }.
export async function createKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return {
    publicKey: toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateKey: { kty, crv, x, y, d },
  };
}

// Firma per il servizio di notifiche (il sito dell'endpoint), valida 12 ore.
export async function vapidHeader(endpoint, keys) {
  const part = (value) => toBase64Url(utf8(JSON.stringify(value)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, utf8(unsigned));
  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}

// Spedisce una notifica; restituisce lo stato HTTP del servizio (201 = presa in consegna, 0 = irraggiungibile).
async function deliver(item, keys) {
  try {
    const response = await fetch(item.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(item.endpoint, keys),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(item.ttl),
        Urgency: 'normal',
      },
      body: await encrypt(JSON.stringify(item.payload), item.p256dh, item.auth),
      redirect: 'manual',
      signal: AbortSignal.timeout(SEND_TIMEOUT),
    });
    if (!response.ok) console.warn('notifica rifiutata', response.status, await response.text());
    else await response.body?.cancel();
    return response.status;
  } catch (error) {
    console.warn('notifica non spedita', error);
    return 0;
  }
}

async function rpc(name, args) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  if (!response.ok) throw Object.assign(new Error(`${name}: ${text}`), { status: response.status });
  return text ? JSON.parse(text) : null;
}

export async function handle(request) {
  const secret = request.headers.get('x-push-secret');
  if (request.method !== 'POST' || !secret) return new Response('Vietato', { status: 403 });
  try {
    let sent = 0;
    for (let i = 0; i < MAX_BATCHES; i++) {
      const claim = await rpc('push_claim', { p_secret: secret, p_limit: BATCH });
      if (!claim.public_key) {
        const fresh = await createKeys();
        await rpc('push_store_keys', { p_secret: secret, p_public: fresh.publicKey, p_private: fresh.privateKey });
        break; // senza chiavi nessun telefono può essersi iscritto: non c'è niente da spedire
      }
      if (!claim.items.length) break;
      const keys = { publicKey: claim.public_key, privateKey: claim.private_key };
      const results = await Promise.all(claim.items.map(async (item) => ({ id: item.id, status: await deliver(item, keys) })));
      await rpc('push_done', { p_secret: secret, p_results: results });
      sent += results.filter((r) => r.status >= 200 && r.status < 300).length;
      if (claim.items.length < BATCH) break;
    }
    return Response.json({ ok: true, sent });
  } catch (error) {
    console.error(error);
    return new Response('Errore', { status: error.status === 401 || error.status === 403 ? 403 : 500 });
  }
}

Deno.serve(handle);
