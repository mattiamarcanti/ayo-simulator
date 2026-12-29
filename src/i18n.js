// Lingue del gioco (Impostazioni → LINGUA). I testi nel codice e nei cataloghi restano in ITALIANO: si traducono
// solo quando si scrivono sullo schermo (pixelText in ui/text.js, htmlPanel.js, stage.js e hud.js di Ayo Battle,
// guida.js), cercando la frase italiana in data/i18n/<lingua>.json. Una frase che manca resta in italiano.
// Le frasi con pezzi variabili nel dizionario hanno dei segnaposto e si riconoscono anche già composte:
// "GIRO {n}/{n2}" vale per "GIRO 1/3". {n}, {n2}... = numeri (anche 1:23, ×1.6, 3/10), {x} e {y} = nomi o altri
// testi, tradotti a loro volta (es. il nome di un oggetto). Dettagli in CLAUDE.md, "Lingue".
// Niente import: questo file lo usa anche la guida.

// I percorsi sono scritti per intero: così il service worker li trova e le lingue funzionano anche offline.
export const LANGUAGES = [
  { id: 'it', name: 'Italiano', file: null },
  { id: 'en', name: 'English', file: 'data/i18n/en.json' },
  { id: 'es', name: 'Español', file: 'data/i18n/es.json' },
  { id: 'fr', name: 'Français', file: 'data/i18n/fr.json' },
  { id: 'ar', name: 'العربية', file: 'data/i18n/ar.json' },
  { id: 'zh', name: '中文', file: 'data/i18n/zh.json' },
];

const KEY = 'ayo-simulator-lang'; // per dispositivo, fuori dal salvataggio (serve anche prima di leggerlo)
const CACHE_MAX = 3000;

let language = 'it';
let exact = new Map(); // frase italiana -> traduzione
let anyCase = new Map(); // la stessa in minuscolo: "TRIPLA PALLONATA" trova "Tripla pallonata"
let templates = []; // { re, names, text }, dalla più precisa alla più generica
const cache = new Map();
// In locale: le frasi che non hanno trovato una traduzione (window.i18nMissing nella console), per vedere cosa manca.
const missing = ['localhost', '127.0.0.1'].includes(location.hostname) ? new Set() : null;
if (missing) window.i18nMissing = missing;

export const getLanguage = () => language;
export const isRtl = () => language === 'ar';

export function savedLanguage() {
  try {
    const id = localStorage.getItem(KEY);
    return LANGUAGES.some((l) => l.id === id) ? id : 'it';
  } catch {
    return 'it';
  }
}

// Carica la lingua e la rende attiva. `root` = dove sta il gioco rispetto alla pagina. Restituisce false (e
// resta la lingua di prima) se il dizionario non si può leggere.
export async function loadLanguage(id, root = './') {
  const def = LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];
  let dictionary = {};
  if (def.file) {
    try {
      const response = await fetch(root + def.file, { cache: 'no-cache' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      dictionary = await response.json();
    } catch (error) {
      console.warn('Lingua non caricata', def.id, error);
      return false;
    }
  }
  language = def.id;
  exact = new Map();
  anyCase = new Map();
  templates = [];
  cache.clear();
  addTranslations(dictionary);
  document.documentElement.lang = language;
  return true;
}

// Aggiunge altre frasi alla lingua attiva (la guida ha un dizionario suo).
export function addTranslations(dictionary) {
  for (const [source, text] of Object.entries(dictionary)) {
    if (/\{\w+\}/.test(source)) templates.push(makeTemplate(source, text));
    else {
      exact.set(source, text);
      anyCase.set(source.toLowerCase(), text);
    }
  }
  templates.sort((a, b) => b.weight - a.weight);
  cache.clear();
}

// Cambia lingua e la ricorda. La copia nella cache "language" serve al service worker, che non vede
// localStorage, per tradurre le notifiche.
export async function setLanguage(id) {
  if (!await loadLanguage(id)) return false;
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // niente memoria: vale fino alla chiusura
  }
  rememberForNotifications();
  document.dispatchEvent(new Event('ayo-language'));
  return true;
}

export function rememberForNotifications() {
  globalThis.caches?.open('language')
    .then((store) => store.put('./language', new Response(language)))
    .catch(() => {});
}

function makeTemplate(source, text) {
  const names = [];
  const re = source.split(/(\{\w+\})/).map((part) => {
    const name = part.match(/^\{(\w+)\}$/)?.[1];
    if (!name) return part.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    names.push(name);
    return name[0] === 'n' ? '([\\d.,:/×+~-]+)' : '([^\\n]+?)';
  }).join('');
  return { re: new RegExp(`^${re}$`), names, text, weight: source.replace(/\{\w+\}/g, '').length };
}

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);

// Il testo (in italiano, anche già composto) nella lingua scelta.
export function tr(value) {
  const source = String(value ?? '');
  if (language === 'it' || !source) return source;
  let result = cache.get(source);
  if (result === undefined) {
    result = localNumbers(translate(source, 0));
    if (cache.size >= CACHE_MAX) cache.clear();
    cache.set(source, result);
  }
  return result;
}

function translate(source, depth) {
  const core = source.trim();
  if (!/\p{L}/u.test(core)) return source;
  const found = lookUp(core, depth);
  if (found === null) missing?.add(core);
  return found === null ? source : source.replace(core, () => found);
}

function lookUp(core, depth) {
  const same = exact.get(core);
  if (same !== undefined) return same;
  // la stessa frase scritta con altre maiuscole ("OGGETTI" / "Oggetti")
  const loose = anyCase.get(core.toLowerCase());
  if (loose !== undefined) return matchCase(core, loose);
  if (depth > 2) return null;
  for (const { re, names, text } of templates) {
    const match = core.match(re);
    if (!match) continue;
    const values = {};
    names.forEach((name, i) => { values[name] = name[0] === 'n' ? match[i + 1] : translate(match[i + 1], depth + 1); });
    return fill(text, values);
  }
  return null;
}

function matchCase(source, text) {
  if (source === source.toUpperCase()) return text.toUpperCase();
  if (source === source.toLowerCase()) return text.toLowerCase();
  // da tutto maiuscolo a normale: resta grande solo la prima lettera
  return text === text.toUpperCase() ? text.charAt(0) + text.slice(1).toLowerCase() : text;
}

// La data, col mese già in italiano ("dic" o "dicembre"): in cinese l'ordine è anno, mese, giorno.
export function dateText(day, month, year) {
  return language === 'zh' ? `${year}年${tr(month)}${day}日` : `${day} ${tr(month)} ${year}`;
}

// I numeri sono scritti all'italiana (10.000 e 8,6): inglese, arabo e cinese usano 10,000 e 8.6, il francese 10 000.
// I tempi (1:23.456) non si toccano. Niente "lookbehind" nelle espressioni: sugli iPhone vecchi non c'è.
function localNumbers(text) {
  if (language === 'es') return text;
  const separator = language === 'fr' ? '\u00a0' : ',';
  let result = text;
  if (language !== 'fr') result = result.replace(/(^|[^\d.,:])(\d+),(\d{1,2})(?![\d,])/g, '$1$2.$3');
  return result.replace(/(^|[^\d.,:])(\d{1,3}(?:\.\d{3})+)(?!\d)/g, (all, before, n) => before + n.replace(/\./g, separator));
}
