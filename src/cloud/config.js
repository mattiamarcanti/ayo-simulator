// Collegamento al database online (Supabase). Lo schema è in supabase/schema.sql.
//
// La chiave "publishable" è pubblica per costruzione: finisce nel browser di chiunque apra il gioco.
// Cosa si può leggere o scrivere lo decidono i permessi e la Row Level Security del database.
// La chiave segreta (sb_secret_... o service_role) NON va mai messa qui né altrove nel repository.
export const SUPABASE_URL = 'https://ewegszlhfipkzxnfnadu.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_-RL5dcVM7CJkO1kHw2XQ3A_gFzQ4h-K';

// In locale (il computer dell'autore) il gioco non manda niente al database, così le prove con la
// modalità prova (oggetti tutti posseduti, handshake ripetibile) non sporcano i dati veri.
// Per provarlo in locale: aprire la pagina con ?cloud=1 (resta acceso finché non si apre con ?cloud=0).
const DEV_FLAG = 'ayo-simulator-cloud-dev';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

function devCloud() {
  try {
    const param = new URLSearchParams(location.search).get('cloud');
    if (param === '1') localStorage.setItem(DEV_FLAG, '1');
    if (param === '0') localStorage.removeItem(DEV_FLAG);
    return localStorage.getItem(DEV_FLAG) === '1';
  } catch {
    return false;
  }
}

export const CLOUD_ENABLED = !LOCAL || devCloud();
