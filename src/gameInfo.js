// Informazioni sul gioco (Impostazioni): versione, data dell'ultimo aggiornamento e commit.
// Le scrive la GitHub Action che pubblica il gioco (.github/workflows/pages.yml) in data/version.json:
// { version, date (ISO), sha }. Versione = l'ultimo tag (es. una release "v1.0"), altrimenti "v" + il numero
// di commit (es. v39). Il file arriva col resto del gioco: il service worker lo salva, quindi si vede anche
// offline e corrisponde sempre alla versione che il telefono sta usando. In locale il file non c'è.
const VERSION_FILE = './data/version.json';

// { version, date, sha } oppure null (in locale, o offline senza copia salvata)
export async function fetchGameInfo() {
  try {
    const response = await fetch(VERSION_FILE, { cache: 'no-cache' });
    if (!response.ok) return null;
    const info = await response.json();
    return info?.sha ? info : null;
  } catch {
    return null;
  }
}

const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

// "7 dic 2026, 22:18" (ora del telefono)
export function formatInfoDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${hh}:${mm}`;
}
