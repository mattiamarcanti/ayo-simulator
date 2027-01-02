// Pannello dell'amministratore di Ayo Simulator (pagina admin/, aperta dalle Impostazioni del gioco: "Area riservata").
//
// - Si entra con email e password di Supabase Auth. Tutti i dati arrivano dalle funzioni admin_* del
//   database (supabase/migrations/003_admin_panel.sql), che rispondono solo agli utenti in private.admins:
//   la pagina può essere trovata da chiunque, ma senza l'account admin non mostra niente.
// - Sessione salvata in localStorage (AUTH_KEY), separata da quella del gioco.
// - Nessun dato dei giocatori passa da innerHTML: tutto il testo va nei nodi con textContent (h()).
import { drawBackgroundDate } from '../src/backgroundDate.js';
import { SUPABASE_KEY, SUPABASE_URL } from '../src/cloud/config.js';

const AUTH_KEY = 'ayo-admin-auth';
const ROOT = '../'; // la pagina sta in admin/, i file del gioco un livello sopra
const PAGE = 100; // righe dello storico per pagina
const ONLINE_MS = 3 * 60 * 1000; // "online" = attività negli ultimi 3 minuti
const TEST_SITE = 'https://ayo-simulator-test.mattiamarcanti99.workers.dev/'; // sito di prova su Cloudflare (branch test)
const LOGO = `${ROOT}icons/icon-192.png`; // lo stesso logo del gioco

// ─── Nomi mostrati ──────────────────────────────────────────────────────────────────────────────

const VOLLEY_FIELDS = { indoor: 'Indoor', beach: 'Beach' };
const MINIGAMES = { super_ayo_world: 'Super Ayo World', ayo_volley: 'Ayo Volley', ayo_kart: 'Ayo Kart', ayo_royale: 'Ayo Battle', ayo_royale_double: 'Ayo Battle Doppia', ayo_royale_teams: 'Ayo Battle Squadre', ayo_motorball: 'Ayo Motorball', ayodoku: 'Ayodoku', ayodoku_big: 'Ayodoku Grande', ayodoku_double: 'Ayodoku Doppio' };
// card che possono avere la striscia "NUOVO" (scheda Novità), oltre a oggetti e personaggi: quelle della pagina
// Minigiochi e quelle delle modalità (gli id sono quelli di registry.js e dei file modes.js)
const GAME_CARDS = ['super_ayo_world', 'ayo_volley', 'ayo_kart', 'ayo_royale', 'ayo_motorball', 'ayodoku'];
const MODE_CARDS = {
  ayo_royale: 'Ayo Battle: Sopravvivenza', ayo_royale_double: 'Ayo Battle: Doppia Sopravvivenza', ayo_royale_teams: 'Ayo Battle: Battaglia a Squadre',
  ayodoku: 'Ayodoku: Normale', ayodoku_big: 'Ayodoku: Grande', ayodoku_double: 'Ayodoku: Ayo doppio',
};
const SCENES = {
  Boot: 'Caricamento', Welcome: 'Benvenuto', Home: 'Home', Leaderboard: 'Classifica', Minigames: 'Minigiochi', Shop: 'Negozio', Wardrobe: 'Guardaroba',
  Characters: 'Personaggi', Settings: 'Impostazioni', Handshake: 'Handshake', Results: 'Risultati',
  SuperAyoWorld: 'Super Ayo World', VolleySetup: 'Ayo Volley (squadre)', VolleyLobby: 'Ayo Volley (sala online)', AyoVolley: 'Ayo Volley (partita)',
  KartSetup: 'Ayo Kart (partenza)', AyoKart: 'Ayo Kart (gara)',
  RoyaleModes: 'Ayo Battle (modalità)', RoyaleSetup: 'Ayo Battle (partenza)', AyoRoyale: 'Ayo Battle (partita)',
  DoubleSetup: 'Ayo Battle Doppia (compagno)', AyoDouble: 'Ayo Battle Doppia (partita)',
  TeamsSetup: 'Ayo Battle Squadre (partenza)', AyoTeams: 'Ayo Battle Squadre (partita)',
  MotorballSetup: 'Ayo Motorball (squadre)', AyoMotorball: 'Ayo Motorball (partita)',
  AyodokuSetup: 'Ayodoku (modalità)', AyodokuLobby: 'Ayodoku (sala online)', Ayodoku: 'Ayodoku (partita)',
};
// aumento vero di ogni handshake in Ayo Battle (battleGain in kits.js); le altre statistiche salgono di 1
const GAINS = { 'battle.hp': '69', 'battle.damage': '31', 'battle.range': '0,16', 'battle.speed': '0,01' };
// "volley.attack+battle.hp" -> "+1 Schiacciata, +69 Vita (Battle)" (null se non c'è niente)
const statNames = (ids) => (ids ? ids.split('+').map((id) => `+${GAINS[id] ?? 1} ${STATS[id] ?? id}`).join(', ') : null);
const HANDSHAKES = { high_five: 'Il Ciocco', five_guns: 'Barça Sign' };
const SLOTS = [
  ['outfit', 'Outfit'], ['shirt', 'Sopra'], ['pants', 'Sotto'], ['shoes', 'Scarpe'],
  ['accessory', 'Accessori'], ['held', 'In mano'], ['special', 'Varianti'], ['pet', 'Speciali'], ['background', 'Sfondo'],
];
const STATS = {
  'traits.wow': 'Effetto Wow', 'traits.aura': 'Aura', 'traits.sympathy': 'Simpatia', 'volley.serve': 'Battuta',
  'volley.receive': 'Ricezione', 'volley.set': 'Palleggio', 'volley.attack': 'Schiacciata',
  'motorball.speed': 'Velocità (Motorball)', 'motorball.boost': 'Turbo (Motorball)', 'motorball.shot': 'Tiro (Motorball)', 'motorball.control': 'Controllo (Motorball)',
  'battle.hp': 'Vita (Battle)', 'battle.damage': 'Danni (Battle)', 'battle.range': 'Distanza (Battle)', 'battle.speed': 'Velocità (Battle)',
};
const MOODS = [
  [10, 'Felicissimo'], [9, 'Molto felice'], [7, 'Felice'], [6, 'Sereno'], [5, 'Tranquillo'], [3, 'Nervoso'], [0, 'Arrabbiato'],
];
// come LEVEL_COLORS in src/config.js
const LEVEL_COLORS = [[20, '#b5180f'], [15, '#d9a21b'], [10, '#2e7bff'], [1, '#b45cff']];
// come AURA in src/config.js
const AURA = { first: 100, factor: 1.5 };

// Disegno di Ayo: come BODY_PARTS e LAYER_ORDER in src/config.js (che qui non si può importare: usa Phaser).
const BODY = { head: 'assets/ayo/body/testa_ayo_1.png', arms: 'assets/ayo/body/braccia_ayo_1.png' };
const LAYERS = ['head', 'pants', 'shoes', 'arms', 'shirt', 'accessory', 'held'];
const DRAWN_SLOTS = ['pants', 'shoes', 'shirt', 'accessory', 'held'];
const AYO_W = 50;
const AYO_H = 98;
const HEAD_CROP = { x: 13, y: 0, w: 26, h: 30 }; // come in src/characters.js
const SKY = ['#3b7fd9', '#73eff7'];
const GRASS = '#38b764';

// Filtri dello storico. kinds = solo questi tipi; exclude = tutti tranne questi.
const FILTERS = [
  { id: 'all', label: 'Tutto', exclude: ['scene_open'] },
  { id: 'games', label: 'Partite', kinds: ['game', 'minigame_quit'] },
  { id: 'purchases', label: 'Acquisti', kinds: ['purchase', 'coin_request'] },
  { id: 'levels', label: 'Livelli', kinds: ['level_up'] },
  { id: 'handshakes', label: 'Handshake', kinds: ['handshake'] },
  { id: 'sessions', label: 'Accessi', kinds: ['session', 'player_created', 'save_recovered', 'save_replaced', 'player_renamed'] },
  { id: 'outfit', label: 'Vestiti', kinds: ['equip', 'unequip'] },
  { id: 'taps', label: 'Tocchi su Ayo', kinds: ['ayo_tap'] },
  { id: 'admin', label: 'Modifiche admin', kinds: ['admin_change'] },
  { id: 'errors', label: 'Errori', kinds: ['error'] },
  { id: 'nav', label: 'Schermate', kinds: ['scene_open'] },
  { id: 'everything', label: 'Proprio tutto' },
];

// ─── Utilità ────────────────────────────────────────────────────────────────────────────────────

// Elemento HTML: h('div', { class: 'x', onclick: fn }, 'testo', figlio...). Il testo è sempre testo.
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

const fmt = (n) => (n === null || n === undefined ? '–' : Number(n).toLocaleString('it-IT'));
const pad2 = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const sameDay = (a, b) => a.toDateString() === b.toDateString();

function dayLabel(date) {
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (sameDay(date, today)) return 'Oggi';
  if (sameDay(date, yesterday)) return 'Ieri';
  return date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short', year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

function when(value) {
  if (!value) return '–';
  const date = new Date(value);
  return `${dayLabel(date)} ${hhmm(date)}`;
}

function ago(value) {
  if (!value) return 'mai';
  const ms = Date.now() - new Date(value).getTime();
  if (ms < 60000) return 'adesso';
  if (ms < 3600000) return `${Math.floor(ms / 60000)} min fa`;
  if (ms < 86400000) return `${Math.floor(ms / 3600000)} ore fa`;
  return when(value);
}

function duration(ms) {
  if (!ms && ms !== 0) return null;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${pad2(s % 60)} s`;
  return `${Math.floor(m / 60)} h ${pad2(m % 60)} min`;
}

function device(ua) {
  if (!ua) return 'dispositivo sconosciuto';
  let m = ua.match(/iPhone OS (\d+)[._](\d+)/);
  if (m) return `iPhone, iOS ${m[1]}.${m[2]}`;
  m = ua.match(/iPad.*OS (\d+)[._](\d+)/);
  if (m) return `iPad, iOS ${m[1]}.${m[2]}`;
  m = ua.match(/Android (\d+(?:\.\d+)?)/);
  if (m) return `Android ${m[1]}`;
  if (/Windows/.test(ua)) return 'Windows';
  if (/Macintosh/.test(ua)) return 'Mac';
  return ua.slice(0, 60);
}

const mood = (n) => MOODS.find(([min]) => n >= min)?.[1] ?? '';
const levelColor = (lv) => LEVEL_COLORS.find(([min]) => lv >= min)?.[1] ?? LEVEL_COLORS.at(-1)[1];

// Punti aura con cui comincia il livello `level` (come auraAtLevel in src/save.js).
function auraAtLevel(level) {
  let aura = 0;
  for (let l = 1; l < level; l++) aura += Math.round(AURA.first * AURA.factor ** (l - 1));
  return aura;
}

function levelInfo(aura) {
  const step = (lv) => Math.round(AURA.first * AURA.factor ** (lv - 1));
  let level = 1;
  let rest = Math.max(0, Math.floor(aura ?? 0));
  while (rest >= step(level)) {
    rest -= step(level);
    level += 1;
  }
  return { level, into: rest, need: step(level) };
}

const logo = (size) => h('img', { class: 'logo', src: LOGO, alt: '', width: size, height: size });

const lvBadge = (level) => h('span', { class: 'lv', style: `background:${levelColor(level ?? 1)}` }, `LV ${level ?? 1}`);

let toastTimer = null;
function toast(text) {
  document.querySelector('.toast')?.remove();
  const node = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(node);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.remove(), 3500);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copiato!');
  } catch {
    prompt('Copia il testo:', text);
  }
}

// ─── Supabase: accesso e funzioni del database ──────────────────────────────────────────────────

class ApiError extends Error {
  constructor(message, status = 0, code = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let session = (() => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_KEY));
  } catch {
    return null;
  }
})();

function storeSession(next) {
  session = next;
  if (next) localStorage.setItem(AUTH_KEY, JSON.stringify(next));
  else localStorage.removeItem(AUTH_KEY);
}

async function fetchJson(url, options) {
  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new ApiError('Niente internet: riprova.', 0, 'offline');
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    throw new ApiError(data?.error_description || data?.msg || data?.message || `Errore ${res.status}`, res.status, data?.code ?? data?.error_code ?? null);
  }
  return data;
}

async function authToken(grant, body) {
  const data = await fetchJson(`${SUPABASE_URL}/auth/v1/token?grant_type=${grant}`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  storeSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    email: data.user?.email ?? session?.email ?? '',
  });
}

let refreshing = null;
function refreshSession() {
  if (!session?.refresh_token) return Promise.reject(new ApiError('Sessione scaduta', 401));
  refreshing ??= authToken('refresh_token', { refresh_token: session.refresh_token })
    .catch((error) => {
      if (error.status >= 400 && error.status < 500) storeSession(null);
      throw error;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function accessToken() {
  if (!session) throw new ApiError('Non sei entrato', 401);
  if (session.expires_at * 1000 - Date.now() < 60000) await refreshSession();
  return session.access_token;
}

async function rpc(name, args = {}, retry = true) {
  const token = await accessToken();
  try {
    return await fetchJson(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch (error) {
    if (error.status === 401 && retry) {
      await refreshSession();
      return rpc(name, args, false);
    }
    throw error;
  }
}

async function logout() {
  const token = session?.access_token;
  storeSession(null);
  if (token) {
    fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  render();
}

// ─── Cataloghi del gioco (nomi degli oggetti e dei personaggi) ──────────────────────────────────

let items = []; // nell'ordine del catalogo (= ordine di disegno negli accessori)
const itemById = new Map();
const characterById = new Map();

async function loadCatalogs() {
  const [itemList, characterList] = await Promise.all([
    fetch(`${ROOT}data/items.json`).then((r) => r.json()).catch(() => []),
    fetch(`${ROOT}data/characters.json`).then((r) => r.json()).catch(() => []),
  ]);
  items = itemList;
  for (const item of itemList) itemById.set(item.id, item);
  for (const c of characterList) characterById.set(c.id, c);
}

const itemName = (id) => itemById.get(id)?.name ?? id;
const characterName = (id) => (id === 'ayo' ? 'Ayo' : characterById.get(id)?.name ?? id);

// ─── Disegno di Ayo (stesse regole di AyoSprite) ────────────────────────────────────────────────

const images = new Map();
function loadImage(path) {
  if (!path) return Promise.resolve(null);
  if (!images.has(path)) {
    images.set(path, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = encodeURI(ROOT + path);
    }));
  }
  return images.get(path);
}

const blank = new WeakMap(); // PNG tutto trasparente = "disegno in arrivo"
function isBlank(img) {
  if (!blank.has(img)) {
    const c = h('canvas', { width: img.width, height: img.height });
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    let empty = true;
    try {
      const data = ctx.getImageData(0, 0, img.width, img.height).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]) { empty = false; break; }
      }
    } catch {
      empty = false;
    }
    blank.set(img, empty);
  }
  return blank.get(img);
}

// Colorazione come setTint di Phaser (moltiplica i colori).
function tinted(img, color) {
  const c = h('canvas', { width: img.width, height: img.height });
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(img, 0, 0);
  return c;
}

function wornIds(equipped, slot) {
  const value = equipped?.[slot];
  if (Array.isArray(value)) return value.filter((id) => typeof id === 'string');
  return typeof value === 'string' ? [value] : [];
}

// Come OUTFIT_COVERS in src/config.js: con un outfit niente accessori, maglia, pantaloni né scarpe.
const OUTFIT_COVERS = ['accessory', 'shirt', 'pants', 'shoes'];

function outfitCovering(equipped, slot) {
  const outfit = itemById.get(equipped?.outfit);
  if (!outfit) return null;
  const covers = OUTFIT_COVERS.includes(slot) || outfit.parts?.[slot]
    || (Array.isArray(outfit.covers) && outfit.covers.includes(slot));
  return covers ? outfit : null;
}

// L'animale accanto ad Ayo (slot "pet", il Gatto), spostato di `dx` come in AyoSprite; x, y = angolo del
// riquadro 50×98 di Ayo.
async function drawPet(ctx, equipped, x, y) {
  const pet = itemById.get(equipped?.pet);
  const img = pet?.slot === 'pet' ? await loadImage(pet.image) : null;
  if (img) ctx.drawImage(img, x + (pet.dx ?? 0), y);
}

// Ayo vestito su una tela 50×98 (senza l'animale, che sta fuori dal riquadro: drawPet).
async function drawAyo(equipped) {
  // versione speciale di Ayo (Ayo Robot, Baby Ayo: slot "special"): solo la sua immagine, come in AyoSprite
  const special = itemById.get(equipped?.special);
  const specialImg = special?.slot === 'special' ? await loadImage(special.image) : null;
  if (specialImg && !isBlank(specialImg)) {
    const canvas = h('canvas', { width: AYO_W, height: AYO_H });
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(specialImg, Math.round((AYO_W - specialImg.width) / 2), AYO_H - specialImg.height);
    return canvas;
  }
  const shown = new Map(); // livello -> [immagini]
  const show = (name, img) => shown.set(name, [...(shown.get(name) ?? []), img]);
  let under = null; // le gambe con le mutande sotto ai pantaloni corti (`under`, come in AyoSprite)
  const hidden = new Set(); // livelli del corpo tolti da un oggetto (`replaces`: casco, balaklava)
  const fullOutfit = itemById.get(equipped?.outfit);
  if (fullOutfit && BODY[fullOutfit.replaces]) hidden.add(fullOutfit.replaces); // Super Ayo: niente braccia
  for (const slot of DRAWN_SLOTS) {
    const outfit = outfitCovering(equipped, slot);
    if (outfit) {
      const img = await loadImage(outfit.parts?.[slot]);
      if (img && !isBlank(img)) show(slot, outfit.tint ? tinted(img, outfit.tint) : img);
      continue;
    }
    const ids = wornIds(equipped, slot);
    // prima casco e balaklava (`replaces`), così occhiali e collana restano sopra (come in AyoSprite)
    const worn = items.filter((it) => it.slot === slot && ids.includes(it.id))
      .sort((x, y) => Boolean(y.replaces) - Boolean(x.replaces));
    for (const item of worn) {
      // come wornImage in src/catalog.js: `variants` = un'altra immagine se indossa anche quell'oggetto
      const variant = Object.entries(item.variants ?? {}).find(([id]) => {
        const other = itemById.get(id);
        return other && wornIds(equipped, other.slot).includes(id) && !outfitCovering(equipped, other.slot);
      });
      const img = await loadImage(variant ? variant[1] : item.image);
      if (!img || isBlank(img)) continue;
      if (item.beneath === 'pants') { // scalzo: i piedi stanno sotto ai pantaloni
        under ??= img;
        continue;
      }
      if (BODY[item.replaces]) hidden.add(item.replaces);
      show(slot, item.tint ? tinted(img, item.tint) : img);
      if (slot === 'pants') under = await loadImage(item.under);
    }
  }
  const canvas = h('canvas', { width: AYO_W, height: AYO_H });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (const layer of LAYERS) {
    let list = shown.get(layer) ?? [];
    if (layer !== 'accessory') list = list.slice(0, 1);
    if (!list.length && BODY[layer] && !hidden.has(layer)) {
      const body = await loadImage(BODY[layer]);
      if (body) list = [body];
    }
    if (layer === 'pants' && under) list = [under, ...list];
    for (const img of list) ctx.drawImage(img, Math.round((AYO_W - img.width) / 2), AYO_H - img.height);
  }
  return canvas;
}

// Ayo davanti al suo sfondo, come nella Home: tela 90×120, piedi alla riga 108.
async function drawScene(equipped, scale = 2) {
  const W = 90;
  const H = 120;
  const FEET = 108;
  const canvas = h('canvas', { class: 'pixel', width: W, height: H, style: `width:${W * scale}px;height:${H * scale}px` });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const bg = itemById.get(wornIds(equipped, 'background')[0]);
  const bgImg = bg?.image ? await loadImage(bg.image) : null;
  if (bgImg) {
    const y = bg.ground !== undefined ? FEET - bg.ground : H - bgImg.height;
    ctx.drawImage(bgImg, Math.round((W - bgImg.width) / 2), y);
    if (bg.date) drawBackgroundDate(ctx, bg.date, Math.round((W - bgImg.width) / 2), y);
    // striscia sempre in cima (testata, logo), come in src/backgrounds.js
    const topImg = bg.top ? await loadImage(bg.top) : null;
    if (topImg) ctx.drawImage(topImg, Math.round((W - topImg.width) / 2), 0);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, FEET);
    grad.addColorStop(0, SKY[0]);
    grad.addColorStop(1, SKY[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, FEET);
    ctx.fillStyle = GRASS;
    ctx.fillRect(0, FEET, W, H - FEET);
  }
  const ayoX = Math.round((W - AYO_W) / 2);
  ctx.drawImage(await drawAyo(equipped), ayoX, FEET - AYO_H);
  await drawPet(ctx, equipped, ayoX, FEET - AYO_H);
  return canvas;
}

async function thumb(equipped) {
  const ayo = await drawAyo(equipped ?? {});
  ayo.className = 'pixel thumb';
  if (!itemById.has(equipped?.pet)) return ayo;
  // col Gatto accanto la miniatura è più larga; a sinistra di Ayo si tolgono 8 colonne vuote
  const canvas = h('canvas', { class: 'pixel thumb', width: 56, height: AYO_H, style: 'width:56px' });
  const ctx = canvas.getContext('2d');
  ctx.drawImage(ayo, -8, 0);
  await drawPet(ctx, equipped, -8, 0);
  return canvas;
}

// Faccia (riquadro della testa) da un PNG 50×98, o il PNG intero se più piccolo.
function faceCanvas(img) {
  const c = h('canvas', { class: 'pixel', width: HEAD_CROP.w, height: HEAD_CROP.h });
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (!img) return c;
  if (img.width === AYO_W && img.height === AYO_H) {
    ctx.drawImage(img, HEAD_CROP.x, HEAD_CROP.y, HEAD_CROP.w, HEAD_CROP.h, 0, 0, HEAD_CROP.w, HEAD_CROP.h);
  } else {
    const s = Math.min(HEAD_CROP.w / img.width, HEAD_CROP.h / img.height);
    ctx.drawImage(img, (HEAD_CROP.w - img.width * s) / 2, HEAD_CROP.h - img.height * s, img.width * s, img.height * s);
  }
  return c;
}

// Mette in `slot` il risultato di una promessa (es. una tela) appena è pronto.
function later(promise, className = '') {
  const slot = h('span', { class: className });
  promise.then((node) => slot.replaceWith(node)).catch(() => {});
  return slot;
}

// ─── Descrizione delle righe dello storico ──────────────────────────────────────────────────────

function describe(row) {
  const d = row.data ?? {};
  switch (row.kind) {
    case 'session': {
      const length = d.last_active_at ? new Date(d.last_active_at) - new Date(row.at) : 0;
      return {
        ico: '📲',
        text: 'Ha aperto il gioco',
        meta: [d.standalone ? 'app sulla Home' : 'browser', device(d.device), length > 60000 ? `attivo per ${duration(length)}` : null],
      };
    }
    case 'game': {
      const s = d.stats ?? {};
      const extra = [];
      if (d.minigame_id === 'ayo_volley') {
        extra.push(`${s.won ? 'Vinta' : 'Persa'} ${s.pointsWon ?? 0}-${s.pointsLost ?? 0}`);
        if (s.online) extra.push(`online contro ${s.opponent ?? '?'}${s.forfeit ? ' (a tavolino)' : ''}`);
        if (s.mode) extra.push(s.mode === 'beach' ? 'Beach' : 'Indoor');
        if (Array.isArray(s.home)) extra.push(`squadra: ${s.home.filter(Boolean).map(characterName).join(', ')}`);
        if (Array.isArray(s.away)) extra.push(`contro: ${s.away.filter(Boolean).map(characterName).join(', ')}`);
      } else if (d.minigame_id === 'ayo_kart') {
        if (s.track) extra.push(s.track);
        if (s.position !== undefined) extra.push(`${s.position}° su ${s.racers ?? 12}`);
        if (s.timeMs) extra.push(`tempo ${Math.floor(s.timeMs / 60000)}:${((s.timeMs % 60000) / 1000).toFixed(2).padStart(5, '0')}`);
        if (s.coins !== undefined) extra.push(`${fmt(s.coins)} Ayocoins presi`);
      } else if (d.minigame_id === 'ayo_royale') {
        if (s.map) extra.push(s.map);
        if (s.position !== undefined) extra.push(`${s.position}° su ${s.players ?? 10}`);
        if (s.kills !== undefined) extra.push(`${s.kills} eliminati`);
        if (s.damage !== undefined) extra.push(`${fmt(s.damage)} danni`);
        if (s.cubes) extra.push(`${s.cubes} Cubi Potenza`);
      } else if (d.minigame_id === 'ayo_royale_double') {
        if (s.map) extra.push(s.map);
        if (s.mate) extra.push(`con ${characterName(s.mate)}`);
        if (s.waves !== undefined) extra.push(`${s.waves} ondate`);
        if (s.bosses) extra.push(`${s.bosses} boss`);
        if (s.kills !== undefined) extra.push(`${s.kills} eliminati`);
        if (s.revives) extra.push(`${s.revives} rianimazioni`);
      } else if (d.minigame_id === 'ayo_royale_teams') {
        extra.push(s.won ? 'Vinta' : 'Persa');
        if (s.map) extra.push(s.map);
        if (s.kills !== undefined) extra.push(`${s.kills} eliminati, ${s.deaths ?? 0} morti, ${s.assists ?? 0} assist`);
        if (s.level !== undefined) extra.push(`livello ${s.level}`);
        if (s.towers !== undefined) extra.push(`torri: ${s.towers} distrutte, ${s.lostTowers ?? 0} perse`);
        if (s.vehicles) extra.push(`${s.vehicles} veicoli`);
        if (s.damage !== undefined) extra.push(`${fmt(s.damage)} danni`);
      } else if (d.minigame_id === 'ayo_motorball') {
        extra.push(`${s.won ? 'Vinta' : 'Persa'} ${s.goalsFor ?? 0}-${s.goalsAgainst ?? 0}${s.overtime ? ' al gol d\'oro' : ''}`);
        if (s.goals !== undefined) extra.push(`${s.goals} gol, ${s.assists ?? 0} assist, ${s.saves ?? 0} parate`);
        if (s.demos) extra.push(`${s.demos} demolizioni`);
        if (s.best) extra.push('migliore in campo');
        if (s.mates) extra.push(`con ${s.mates.split('+').map(characterName).join(' e ')}`);
      } else if (d.minigame_id.startsWith('ayodoku')) {
        extra.push(s.won ? 'Vinta' : 'Persa');
        if (s.online) extra.push(`online contro ${s.opponent ?? '?'}${s.forfeit ? ' (a tavolino)' : ''}`);
        if (s.found !== undefined) extra.push(`${s.found} Ayo su ${s.total}`);
        if (s.timeMs ?? s.playedMs) extra.push(`tempo ${duration(s.timeMs ?? s.playedMs)}`);
      } else if (d.minigame_id === 'super_ayo_world') {
        if (s.distance !== undefined) extra.push(`${fmt(s.distance)} m`);
        if (s.zonesCleared !== undefined) extra.push(`${s.zonesCleared} scenari`);
        if (s.coins !== undefined) extra.push(`${fmt(s.coins)} Ayocoins raccolti`);
        if (s.location) extra.push(`fine: ${[s.location, s.area].filter(Boolean).join(' / ')}`);
      }
      return {
        ico: d.is_record ? '🏆' : '🎮',
        text: `${MINIGAMES[d.minigame_id] ?? d.minigame_id}: ${fmt(d.final_score)} punti${d.is_record ? ' — RECORD!' : ''}`,
        meta: [
          Number(d.multiplier) > 1 ? `base ${fmt(d.base_score)} ×${Number(d.multiplier).toFixed(1)}` : null,
          `+${fmt(d.coins)} Ayocoins`, `+${fmt(d.aura)} aura`, duration(d.duration_ms), ...extra,
        ],
      };
    }
    case 'minigame_quit':
      return { ico: '🚪', text: `Ha lasciato ${MINIGAMES[d.minigame_id] ?? d.minigame_id} a metà`, meta: [duration(d.duration_ms)] };
    case 'purchase':
      return d.kind === 'character'
        ? { ico: '🧑', text: `Ha sbloccato il personaggio ${characterName(d.target_id)}`, meta: [`${fmt(d.price)} Ayocoins`, d.coins_after != null ? `restano ${fmt(d.coins_after)}` : null] }
        : { ico: '🛒', text: `Ha comprato ${itemName(d.target_id)}`, meta: [`${fmt(d.price)} Ayocoins`, d.coins_after != null ? `restano ${fmt(d.coins_after)}` : null] };
    case 'coin_request':
      return {
        ico: '💶',
        text: `Vuole comprare ${fmt(d.coins)} Ayocoins con PayPal`,
        meta: [`${String(d.price).replace('.', ',')} ${d.currency === 'EUR' ? '€' : d.currency ?? ''}`, 'controlla PayPal e aggiungi gli Ayocoins da Modifica'],
        cls: 'warn',
      };
    case 'coin_shop_open':
      return { ico: '🪙', text: 'Ha aperto Compra Ayocoins' };
    case 'volley_online_invite':
      return { ico: '🏐', text: `Ha sfidato ${d.opponent ?? '?'} ad Ayo Volley online`, meta: [VOLLEY_FIELDS[d.mode]] };
    case 'volley_online_match':
      return { ico: '🏐', text: `Sfida di Ayo Volley online con ${d.opponent ?? '?'}`, meta: [VOLLEY_FIELDS[d.mode], d.host ? 'ha sfidato lui' : 'ha accettato lui'] };
    case 'ayodoku_online_invite':
      return { ico: '🧩', text: `Ha sfidato ${d.opponent ?? '?'} ad Ayodoku online`, meta: [MINIGAMES[d.mode]] };
    case 'ayodoku_online_match':
      return { ico: '🧩', text: `Sfida di Ayodoku online con ${d.opponent ?? '?'}`, meta: [MINIGAMES[d.mode], d.host ? 'sfida mandata' : 'sfida accettata'] };
    case 'level_up':
      return {
        ico: '⭐',
        text: `È salito al livello ${d.level}`,
        meta: [`${fmt(d.aura_total)} aura in tutto`, d.unlocked?.length ? `sbloccati: ${d.unlocked.map(characterName).join(', ')}` : null],
      };
    case 'handshake':
      return {
        ico: '🤝',
        text: `Handshake ${HANDSHAKES[d.type] ?? d.type ?? ''}`.trim(),
        meta: [statNames(d.stat), d.attempts > 1 ? `${d.attempts} tentativi` : null, d.happiness_after !== null && d.happiness_after !== undefined ? `felicità ${d.happiness_after}/10` : null],
      };
    case 'equip':
      return { ico: '👕', text: `Ha messo ${itemName(d.id)}`, meta: [SLOTS.find(([s]) => s === d.slot)?.[1]] };
    case 'unequip':
      return { ico: '👕', text: `Ha tolto ${d.id ? itemName(d.id) : 'un oggetto'}`, meta: [SLOTS.find(([s]) => s === d.slot)?.[1]] };
    case 'scene_open':
      return { ico: '📄', text: `Schermata ${SCENES[d.scene] ?? d.scene}` };
    case 'ayo_tap':
      return { ico: '👆', text: 'Ha toccato Ayo', meta: [d.quote ? `“${d.quote}”` : null] };
    case 'error':
      return { ico: '⚠️', text: `Errore: ${d.message ?? ''}`, meta: [d.scene ? `schermata ${SCENES[d.scene] ?? d.scene}` : null, d.source ? `${d.source}:${d.line ?? ''}` : null], cls: 'bad' };
    case 'player_created':
      return { ico: '🆕', text: `Nuovo giocatore: ${d.name ?? ''}` };
    case 'player_renamed':
      return { ico: '✏️', text: `Ha cambiato nome: ${d.from ?? '?'} → ${d.to ?? '?'}` };
    case 'save_recovered':
      return { ico: '♻️', text: 'Ha recuperato i progressi su un altro telefono', meta: [d.replaced ? 'progressi del telefono sostituiti' : 'tenuti quelli del telefono'] };
    case 'save_replaced':
      return d.reason === 'sync'
        ? { ico: '🔄', text: 'Ha preso i progressi più recenti da un altro dispositivo' }
        : { ico: '♻️', text: 'Salvataggio sostituito', meta: [d.reason === 'recover' ? 'recupero' : d.reason] };
    case 'admin_change': {
      const b = d.before ?? {};
      const a = d.after ?? {};
      const parts = [
        b.coins !== a.coins ? `Ayocoins ${fmt(b.coins)} → ${fmt(a.coins)}` : null,
        b.level !== a.level ? `livello ${b.level} → ${a.level}` : null,
        b.happiness !== a.happiness ? `felicità ${b.happiness} → ${a.happiness}` : null,
      ].filter(Boolean);
      return {
        ico: '🛠️',
        text: 'Modifica dell’admin applicata',
        meta: [parts.join(', ') || 'nessun cambiamento', d.unlocked?.length ? `sbloccati: ${d.unlocked.map(characterName).join(', ')}` : null],
      };
    }
    case 'setting':
      if (d.drivingStyle) return { ico: '🏎️', text: `Stile di guida di Ayo: ${d.drivingStyle}` };
      if (d.language) return { ico: '🌍', text: `Lingua del gioco: ${{ it: 'italiano', en: 'inglese', es: 'spagnolo', fr: 'francese', ar: 'arabo', zh: 'cinese' }[d.language] ?? d.language}` };
      if ('notifications' in d) return { ico: '🔔', text: `Notifiche ${d.notifications ? 'accese' : 'spente'}`, meta: [d.reward ? `premio: +${fmt(d.reward)} Ayocoins` : null] };
      return { ico: '⚙️', text: `Impostazioni: suono ${d.sound ? 'acceso' : 'spento'}` };
    default:
      return { ico: '•', text: row.kind, meta: [JSON.stringify(d).slice(0, 200)] };
  }
}

// Storico con filtri e "carica altre". playerId = solo quel giocatore (pagina del giocatore).
function feedSection({ playerId = null, players = null, filter = 'all', limit = PAGE } = {}) {
  const state = { filter, player: playerId, rows: [], done: false };
  const list = h('ul', { class: 'feed' });
  const more = h('button', { class: 'btn block', onclick: () => load(false) }, 'Carica altre');
  const status = h('p', { class: 'muted center small' });
  const chips = h('div', { class: 'chips' });

  const drawChips = () => chips.replaceChildren(...FILTERS.map((f) => h('button', {
    class: `chip${state.filter === f.id ? ' on' : ''}`,
    onclick: () => {
      state.filter = f.id;
      drawChips();
      load(true);
    },
  }, f.label)));

  const select = players && h('select', {
    onchange: (e) => {
      state.player = e.target.value || null;
      load(true);
    },
  }, h('option', { value: '' }, 'Tutti i giocatori'), players.map((p) => h('option', { value: p.id }, p.name)));

  async function load(reset) {
    if (reset) {
      state.rows = [];
      state.done = false;
      list.replaceChildren();
    }
    const f = FILTERS.find((x) => x.id === state.filter) ?? FILTERS[0];
    more.disabled = true;
    status.textContent = 'Caricamento…';
    try {
      const rows = await rpc('admin_activity', {
        p_player: state.player,
        p_kinds: f.kinds ?? null,
        p_exclude: f.exclude ?? null,
        p_before: state.rows.at(-1)?.at ?? null,
        p_limit: limit,
      });
      let lastDay = state.rows.length ? dayLabel(new Date(state.rows.at(-1).at)) : null;
      for (const row of rows) {
        const date = new Date(row.at);
        const day = dayLabel(date);
        if (day !== lastDay) {
          list.append(h('li', { class: 'day-sep' }, day));
          lastDay = day;
        }
        const info = describe(row);
        list.append(h('li', {},
          h('div', { class: 'ico' }, info.ico),
          h('div', { class: 'body' },
            playerId ? null : h('a', { class: 'who', href: `#player/${row.player_id}` }, row.player_name),
            h('div', { class: `what ${info.cls ?? ''}` }, info.text),
            info.meta?.filter(Boolean).length ? h('div', { class: 'meta' }, info.meta.filter(Boolean).join(' · ')) : null),
          h('div', { class: 'when' }, hhmm(date))));
      }
      state.rows.push(...rows);
      state.done = rows.length < limit;
      status.textContent = state.rows.length ? (state.done ? 'Non c’è altro.' : '') : 'Niente da mostrare.';
    } catch (error) {
      status.textContent = errorText(error);
    }
    more.disabled = false;
    more.classList.toggle('hidden', state.done);
  }

  drawChips();
  load(true);
  return h('div', {}, select ? h('div', { style: 'margin-bottom:8px' }, select) : null, chips, list, status, more);
}

// ─── Viste ──────────────────────────────────────────────────────────────────────────────────────

function errorText(error) {
  if (error?.message === 'not_admin') return 'Questo account non è amministratore.';
  if (error?.code === 'PGRST202' || error?.status === 404) return 'Manca la funzione nel database: esegui supabase/migrations/003_admin_panel.sql.';
  return error?.message ?? String(error);
}

// Tempo col gioco sullo schermo (secondi) e partite finite di ogni giocatore; null se manca la migrazione 011.
const readUsage = () => rpc('admin_usage').catch((error) => {
  if (error?.code === 'PGRST202' || error?.status === 404) return null;
  throw error;
});

function usageCard(usage) {
  if (!usage) return h('div', { class: 'card' }, h('h2', {}, 'Tempo di utilizzo'), h('p', { class: 'muted' }, 'Manca la funzione nel database: esegui supabase/migrations/011_usage_private.sql.'));
  const total = usage.reduce((sum, u) => sum + u.active_s, 0);
  const games = usage.reduce((sum, u) => sum + u.games, 0);
  return h('div', { class: 'card' }, h('h2', {}, 'Tempo di utilizzo'),
    h('table', {},
      h('tr', {}, h('th', {}, 'Giocatore'), h('th', { class: 'num' }, 'Tempo'), h('th', { class: 'num' }, 'Partite')),
      h('tr', {}, h('td', {}, h('b', {}, 'Tutti')), h('td', { class: 'num nowrap' }, h('b', {}, duration(total * 1000))), h('td', { class: 'num' }, h('b', {}, fmt(games)))),
      usage.map((u) => h('tr', {},
        h('td', {}, h('a', { href: `#player/${u.player_id}` }, u.player_name)),
        h('td', { class: 'num nowrap' }, duration(u.active_s * 1000)),
        h('td', { class: 'num' }, fmt(u.games))))),
    h('p', { class: 'small muted', style: 'margin:10px 0 0' }, 'Conta solo il gioco aperto sullo schermo, non in sottofondo. Il tempo prima del 31 dicembre 2026 è una stima.'));
}

async function viewOverview() {
  const [o, players, usage] = await Promise.all([rpc('admin_overview'), rpc('admin_players'), readUsage()]);
  const boards = await Promise.all(Object.keys(MINIGAMES).map((id) =>
    rpc('leaderboard', { p_minigame: id, p_limit: 10 }).then((rows) => [id, rows]).catch(() => [id, []])));
  const maxGames = Math.max(1, ...o.days.map((d) => d.games));
  const online = players.filter((p) => p.last_seen && Date.now() - new Date(p.last_seen) < ONLINE_MS);

  return h('div', {},
    h('div', { class: 'stats', style: 'margin-bottom:12px' },
      stat(o.players, 'giocatori', o.new_players_7d ? `+${o.new_players_7d} questa settimana` : null),
      stat(o.online_now, 'online ora'),
      stat(o.active_today, 'attivi oggi'),
      stat(o.games_today, 'partite oggi'),
      stat(o.games, 'partite in tutto'),
      stat(o.coins_spent, 'Ayocoins spesi', `${fmt(o.purchases)} acquisti`),
      stat(o.errors_7d, 'errori in 7 giorni', null, o.errors_7d ? 'bad' : null)),
    online.length ? h('div', { class: 'card' }, h('h2', {}, 'Online adesso'),
      h('div', { class: 'tags' }, online.map((p) => h('a', { class: 'tag', href: `#player/${p.id}` }, h('span', { class: 'dot on' }), p.name)))) : null,
    usageCard(usage),
    h('div', { class: 'card' }, h('h2', {}, 'Ultimi 14 giorni'),
      h('table', {},
        h('tr', {}, h('th', {}, 'Giorno'), h('th', { class: 'num' }, 'Giocatori'), h('th', { class: 'num' }, 'Partite'), h('th', {}, '')),
        o.days.map((d) => h('tr', {},
          h('td', { class: 'nowrap' }, dayLabel(new Date(`${d.day}T12:00:00`))),
          h('td', { class: 'num' }, fmt(d.players)),
          h('td', { class: 'num' }, fmt(d.games)),
          h('td', { style: 'width:40%' }, h('div', { style: `height:8px;border-radius:4px;background:var(--accent);width:${Math.round((d.games / maxGames) * 100)}%` })))))),
    boards.map(([id, rows]) => h('div', { class: 'card' }, h('h2', {}, `Classifica ${MINIGAMES[id]}`),
      rows.length
        ? h('table', {}, rows.map((r) => h('tr', {},
          h('td', { class: 'num', style: 'width:2em' }, `${r.place}.`),
          h('td', {}, r.player_name),
          h('td', { class: 'num' }, fmt(r.best_score)),
          h('td', { class: 'num muted small' }, when(r.achieved_at)))))
        : h('p', { class: 'muted' }, 'Nessuna partita.'))),
    h('div', { class: 'card' }, h('h2', {}, 'Ultime attività'), feedSection({ limit: 15 })));
}

function stat(value, label, sub = null, cls = null) {
  return h('div', { class: 'stat' }, h('b', { class: cls }, typeof value === 'string' ? value : fmt(value)), h('span', {}, label), sub ? h('div', { class: 'small muted' }, sub) : null);
}

async function viewActivity() {
  const players = await rpc('admin_players');
  const sorted = [...players].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  return h('div', { class: 'card' }, feedSection({ players: sorted }));
}

const SORTS = {
  seen: ['Ultimo accesso', (a, b) => new Date(b.last_seen ?? 0) - new Date(a.last_seen ?? 0)],
  level: ['Livello', (a, b) => (b.aura ?? 0) - (a.aura ?? 0)],
  coins: ['Ayocoins', (a, b) => (b.coins ?? 0) - (a.coins ?? 0)],
  games: ['Partite', (a, b) => b.games - a.games],
  name: ['Nome', (a, b) => a.name.localeCompare(b.name, 'it')],
  new: ['Iscrizione', (a, b) => new Date(b.created_at) - new Date(a.created_at)],
};
let playerSort = 'seen';

async function viewPlayers() {
  const players = await rpc('admin_players');
  const list = h('ul', { class: 'players' });
  const search = h('input', { type: 'search', placeholder: `Cerca tra ${players.length} giocatori`, oninput: draw });
  const sort = h('select', {
    onchange: (e) => {
      playerSort = e.target.value;
      draw();
    },
  }, Object.entries(SORTS).map(([id, [label]]) => h('option', { value: id, selected: id === playerSort }, label)));

  function draw() {
    const q = search.value.trim().toLowerCase();
    const shown = players.filter((p) => p.name.toLowerCase().includes(q)).sort(SORTS[playerSort][1]);
    list.replaceChildren(...shown.map((p) => {
      const isOnline = p.last_seen && Date.now() - new Date(p.last_seen) < ONLINE_MS;
      return h('li', {}, h('a', { href: `#player/${p.id}` },
        later(thumb(p.equipped), 'thumb'),
        h('div', { class: 'info' },
          h('div', { class: 'name' }, p.name, ' ', lvBadge(p.level)),
          h('div', { class: 'sub' }, `🪙 ${fmt(p.coins)} · ✨ ${fmt(p.aura)} aura · 😊 ${p.happiness ?? '–'}/10`),
          h('div', { class: 'sub' }, h('span', { class: `dot${isOnline ? ' on' : ''}` }), `${isOnline ? 'online' : ago(p.last_seen)} · ${fmt(p.games)} partite · ${fmt(p.sessions)} accessi`),
          p.locked_until && new Date(p.locked_until) > new Date() ? h('div', { class: 'sub bad' }, '🔒 recupero bloccato (troppi codici sbagliati)') : null,
          p.devices === 0 ? h('div', { class: 'sub warn' }, 'nessun telefono collegato') : null)));
    }));
    if (!shown.length) list.append(h('p', { class: 'muted center' }, 'Nessun giocatore.'));
  }
  draw();
  return h('div', {}, h('div', { class: 'row', style: 'margin-bottom:10px' }, h('div', { class: 'grow' }, search), h('div', { style: 'width:150px' }, sort)), list);
}

async function viewPlayer(id) {
  const [p, usage] = await Promise.all([rpc('admin_player', { p_player: id }), readUsage()]);
  if (!p) return h('div', { class: 'card' }, h('p', {}, 'Giocatore non trovato (forse è stato cancellato).'), h('a', { href: '#players' }, '← Giocatori'));
  const save = p.save ?? {};
  const equipped = save.equipped ?? {};
  const lv = levelInfo(p.aura ?? save.aura);
  const isOnline = p.last_session?.last_active_at && Date.now() - new Date(p.last_session.last_active_at) < ONLINE_MS;
  const locked = p.locked_until && new Date(p.locked_until) > new Date();

  // codice di recupero: nascosto finché non si tocca "Mostra"
  const codeBox = h('div', { class: 'row' },
    h('span', { class: 'code mono grow' }, '••••-••••-••••'),
    h('button', {
      class: 'btn small',
      onclick: (e) => {
        codeBox.firstChild.textContent = p.recovery_code ?? '(nessuno)';
        e.target.replaceWith(h('button', { class: 'btn small', onclick: () => copy(p.recovery_code ?? '') }, 'Copia'));
      },
    }, 'Mostra'));

  const records = Object.entries(save.records ?? {});
  const owned = Array.isArray(save.owned) ? save.owned : [];
  const characters = ['ayo', ...(Array.isArray(save.characters) ? save.characters : [])];
  const handshakes = Array.isArray(save.handshakes) ? [...save.handshakes].sort((a, b) => String(b.day).localeCompare(a.day)) : [];

  return h('div', {},
    h('p', { style: 'margin:0 0 8px' }, h('a', { href: '#players' }, '← Giocatori')),
    h('div', { class: 'card' },
      h('h2', { style: 'font-size:22px;margin-bottom:4px' }, p.name, ' ', lvBadge(p.level ?? lv.level)),
      h('div', { class: 'small muted' }, h('span', { class: `dot${isOnline ? ' on' : ''}` }),
        isOnline ? 'online adesso' : `ultimo accesso ${ago(p.last_session?.last_active_at)}`,
        ` · iscritto ${when(p.created_at)}`),
      h('div', { class: 'stats', style: 'margin-top:12px' },
        stat(p.coins ?? save.points, 'Ayocoins'),
        stat(p.aura ?? save.aura, 'aura', `${fmt(lv.into)}/${fmt(lv.need)} verso il livello ${lv.level + 1}`),
        stat(p.happiness, 'felicità /10', mood(p.happiness ?? 0)),
        stat(p.minigames.reduce((n, g) => n + g.games, 0), 'partite'),
        stat(p.sessions, 'accessi'),
        usage ? stat(duration((usage.find((u) => u.player_id === id)?.active_s ?? 0) * 1000), 'tempo di utilizzo') : null,
        stat(p.coins_spent, 'Ayocoins spesi'),
        stat(p.handshakes, 'handshake'))),

    editCard(p, save),

    h('div', { class: 'card' }, h('h2', {}, 'Aspetto attuale'),
      h('div', { class: 'preview' },
        later(drawScene(equipped, 2)),
        h('dl', { class: 'slots' }, SLOTS.map(([slot, label]) => {
          const ids = wornIds(equipped, slot);
          const covered = slot !== 'outfit' && outfitCovering(equipped, slot);
          return h('div', {}, h('dt', {}, label),
            h('dd', {}, ids.length ? ids.map(itemName).join(', ') : '—', covered && ids.length ? h('span', { class: 'muted small' }, ' (sotto l’outfit)') : null));
        })))),

    h('div', { class: 'card' }, h('h2', {}, 'Codice di recupero'),
      codeBox,
      h('p', { class: 'small muted', style: 'margin:8px 0 0' },
        locked ? h('span', { class: 'bad' }, `🔒 Recupero bloccato fino alle ${hhmm(new Date(p.locked_until))}. `) : null,
        p.failed_attempts ? `${p.failed_attempts} codici sbagliati di fila. ` : null,
        'Da dare a chi cambia telefono: lo scrive in "Ho già giocato su un altro telefono".'),
      locked || p.failed_attempts ? h('button', { class: 'btn small', style: 'margin-top:8px', onclick: () => act('admin_unlock', { p_player: id }, 'Recupero sbloccato') }, 'Sblocca il recupero') : null),

    h('div', { class: 'card' }, h('h2', {}, 'Telefoni'),
      h('dl', { class: 'kv' },
        h('dt', {}, 'Collegati'), h('dd', {}, p.devices.length ? `${p.devices.length} (${p.devices.map((d) => when(d.linked_at)).join(', ')})` : 'nessuno'),
        h('dt', {}, 'Ultimo'), h('dd', {}, p.last_session ? `${device(p.last_session.device)} · ${p.last_session.standalone ? 'app sulla Home' : 'browser'}` : '–'),
        h('dt', {}, 'Salvato online'), h('dd', {}, when(p.last_sync)))),

    h('div', { class: 'card' }, h('h2', {}, 'Minigiochi'),
      p.minigames.length || records.length
        ? h('div', { class: 'scroll-x' }, h('table', {},
          h('tr', {}, h('th', {}, 'Gioco'), h('th', { class: 'num' }, 'Partite'), h('th', { class: 'num' }, 'Record'), h('th', { class: 'num' }, 'Minuti'), h('th', { class: 'num' }, 'Ayocoins'), h('th', { class: 'num' }, 'Aura')),
          [...new Set([...p.minigames.map((g) => g.minigame_id), ...records.map(([k]) => k)])].map((gid) => {
            const g = p.minigames.find((x) => x.minigame_id === gid) ?? {};
            return h('tr', {},
              h('td', {}, MINIGAMES[gid] ?? gid),
              h('td', { class: 'num' }, fmt(g.games ?? 0)),
              h('td', { class: 'num' }, fmt(save.records?.[gid] ?? g.best)),
              h('td', { class: 'num' }, fmt(g.minutes ?? 0)),
              h('td', { class: 'num' }, fmt(g.coins ?? 0)),
              h('td', { class: 'num' }, fmt(g.aura ?? 0)));
          })))
        : h('p', { class: 'muted' }, 'Nessuna partita.'),
      save.volley ? h('p', { class: 'small muted', style: 'margin:10px 0 0' },
        `Ayo Volley, ultime squadre (${save.volley.mode === 'beach' ? 'Beach' : 'Indoor'}): `,
        (save.volley.home ?? []).filter(Boolean).map(characterName).join(', '), ' contro ',
        (save.volley.away ?? []).filter(Boolean).map(characterName).join(', ')) : null),

    h('div', { class: 'card' }, h('h2', {}, `Personaggi (${characters.length})`),
      h('div', { class: 'faces' }, characters.map((cid) => h('div', { class: 'face' },
        cid === 'ayo'
          ? later(drawAyo(equipped).then((full) => {
            const c = faceCanvas(full);
            return c;
          }))
          : later(loadImage(characterById.get(cid)?.face).then(faceCanvas)),
        h('div', {}, characterName(cid)))))),

    h('div', { class: 'card' }, h('h2', {}, `Oggetti posseduti (${owned.length})`),
      SLOTS.map(([slot, label]) => {
        const mine = items.filter((it) => it.slot === slot && owned.includes(it.id));
        return mine.length ? h('div', {}, h('h3', {}, label), h('div', { class: 'tags' }, mine.map((it) => h('span', { class: 'tag' }, it.name)))) : null;
      }),
      owned.filter((oid) => !itemById.has(oid)).length
        ? h('p', { class: 'small muted' }, `Non più nel catalogo: ${owned.filter((oid) => !itemById.has(oid)).join(', ')}`) : null),

    h('div', { class: 'card' }, h('h2', {}, 'Handshake degli ultimi 10 giorni'),
      handshakes.length
        ? h('div', { class: 'tags' }, handshakes.map((x) => h('span', { class: 'tag' }, `${dayLabel(new Date(`${x.day}T12:00:00`))}: ${statNames([x.stat, x.battle].filter(Boolean).join('+')) ?? '—'}`)))
        : h('p', { class: 'muted' }, 'Nessuno.'),
      h('p', { class: 'small muted', style: 'margin:8px 0 0' }, `Suono ${save.settings?.sound === false ? 'spento' : 'acceso'} · salvataggio v${save.version ?? '?'}`)),

    h('div', { class: 'card' }, h('h2', {}, 'Gestione'),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', onclick: () => rename(p) }, '✏️ Rinomina'),
        h('button', { class: 'btn', onclick: () => resetCode(p) }, '🔑 Codice nuovo'),
        h('button', { class: 'btn', onclick: () => unlink(p) }, '📵 Scollega telefoni'),
        h('button', { class: 'btn danger', onclick: () => remove(p) }, '🗑️ Cancella')),
      h('p', { class: 'small muted', style: 'margin:10px 0 0' },
        'Scollega telefoni: i telefoni di questo giocatore non salvano più online e alla prossima apertura richiedono il nome; '
        + 'col nome e il codice nuovo si recuperano i progressi. Cancella: il giocatore e tutto il suo storico spariscono dal database '
        + '(i progressi nel suo telefono restano).')),

    h('div', { class: 'card' }, h('h2', {}, 'Attività'), feedSection({ playerId: id, limit: 50 })),

    h('div', { class: 'card' }, h('details', {}, h('summary', {}, 'Salvataggio completo (JSON)'),
      h('pre', { class: 'mono' }, JSON.stringify(save, null, 2)))));
}

// Notifiche sul telefono dei giocatori (supabase/migrations/005_push_notifications.sql e la Edge Function "push").
async function viewPush() {
  let info;
  try {
    info = await rpc('admin_push_info');
  } catch (error) {
    if (error.code !== 'PGRST202' && error.status !== 404) throw error;
    return h('div', { class: 'card' }, h('p', { class: 'error' },
      'Le notifiche non sono ancora attive: pubblica la Edge Function "push" (supabase/functions/push/index.ts) ed esegui supabase/migrations/005_push_notifications.sql.'));
  }
  const devices = info.players.reduce((n, p) => n + p.devices, 0);
  const phones = (n) => (n === 1 ? '1 telefono' : `${fmt(n)} telefoni`);
  const to = h('select', {}, h('option', { value: '' }, `Tutti (${phones(devices)})`),
    info.players.map((p) => h('option', { value: p.id }, `${p.name} (${phones(p.devices)})`)));
  const title = h('input', { type: 'text', maxlength: '60', placeholder: 'Titolo' });
  const body = h('input', { type: 'text', maxlength: '300', placeholder: 'Testo' });
  const send = h('button', {
    class: 'btn primary block',
    style: 'margin-top:10px',
    disabled: !devices,
    onclick: async () => {
      if (!title.value.trim() || !body.value.trim()) {
        toast('Scrivi titolo e testo.');
        return;
      }
      if (!confirm(`Mandare la notifica a ${to.selectedOptions[0].textContent}?\n\n${title.value.trim()}\n${body.value.trim()}`)) return;
      send.disabled = true;
      const result = await act('admin_send_push', { p_title: title.value, p_body: body.value, p_player: to.value || null },
        (r) => `In partenza verso ${phones(r.devices)}`);
      if (!result) send.disabled = false;
    },
  }, 'Manda la notifica');

  return h('div', {},
    info.ready ? null : h('div', { class: 'card' }, h('p', { class: 'error', style: 'margin:0' },
      'Il servizio che spedisce le notifiche non ha ancora risposto. Aggiorna tra qualche secondo; se resta così, controlla che la Edge Function "push" sia pubblicata con "Verify JWT" spento.')),
    h('div', { class: 'card' }, h('h2', {}, 'Nuova notifica'),
      h('label', { class: 'field' }, h('span', {}, 'A chi'), to),
      h('label', { class: 'field', style: 'margin-top:8px' }, h('span', {}, 'Titolo'), title),
      h('label', { class: 'field', style: 'margin-top:8px' }, h('span', {}, 'Testo'), body),
      send,
      h('p', { class: 'small muted', style: 'margin:10px 0 0' }, devices
        ? 'Arriva solo a chi ha acceso le notifiche nelle Impostazioni del gioco.'
        : 'Nessuno ha ancora acceso le notifiche nelle Impostazioni del gioco.')),
    h('div', { class: 'card' }, h('h2', {}, 'Ultime notifiche'),
      info.messages.length
        ? h('ul', { class: 'feed' }, info.messages.map((m) => h('li', {},
          h('div', { class: 'ico' }, m.kind === 'handshake' ? '🤝' : '🔔'),
          h('div', { class: 'body' },
            h('div', { class: 'who' }, m.title),
            h('div', { class: 'what' }, m.body),
            h('div', { class: 'meta' }, [
              m.kind === 'handshake' ? 'promemoria automatico' : `a ${m.player_name ?? 'tutti'}`,
              `spedita a ${fmt(m.delivered)} di ${phones(m.devices)}`,
            ].join(' · '))),
          h('div', { class: 'when' }, when(m.created_at)))))
        : h('p', { class: 'muted' }, 'Nessuna notifica mandata.')));
}

// Novità: le card del gioco con la striscia rossa "NUOVO" (supabase/migrations/012_new_badges.sql). Ogni interruttore
// vale subito; i telefoni lo vedono cambiando schermata, al massimo dopo un minuto.
const newState = { kind: 'item', query: '' }; // resta passando da una scheda all'altra

// Tutte le card che possono avere la striscia, nell'ordine dei cataloghi: { id, kind, name, group, picture }.
function badgeCards() {
  const slots = new Map(SLOTS);
  const order = SLOTS.map(([slot]) => slot);
  return [
    // come nel negozio: niente capi iniziali né oggetti nascosti
    ...items.filter((it) => !it.default && !it.hidden).sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot))
      .map((it) => ({ id: `item:${it.id}`, kind: 'item', name: it.name, group: slots.get(it.slot) ?? it.slot, picture: () => itemPicture(it) })),
    ...[...characterById.values()].map((c) => ({ id: `character:${c.id}`, kind: 'character', name: c.name, group: 'Personaggio', picture: () => loadImage(c.face).then(faceCanvas) })),
    ...GAME_CARDS.map((id) => ({ id: `game:${id}`, kind: 'game', name: MINIGAMES[id] ?? id, group: 'Card della pagina Minigiochi' })),
    ...Object.entries(MODE_CARDS).map(([id, name]) => ({ id: `mode:${id}`, kind: 'game', name, group: 'Card della modalità' })),
  ];
}

// Un oggetto in piccolo: solo la parte disegnata (gli sfondi interi), come nelle card del negozio.
async function itemPicture(item) {
  const paths = item.image ? [item.image] : LAYERS.map((layer) => item.parts?.[layer]).filter(Boolean);
  const imgs = (await Promise.all(paths.map(loadImage))).filter((img) => img && !isBlank(img));
  const canvas = h('canvas', { class: 'pixel', width: 1, height: 1 });
  if (!imgs.length) return canvas;
  const all = h('canvas', { width: imgs[0].width, height: imgs[0].height });
  const ctx = all.getContext('2d', { willReadFrequently: true });
  for (const img of imgs) ctx.drawImage(item.tint ? tinted(img, item.tint) : img, 0, 0);
  const { data } = ctx.getImageData(0, 0, all.width, all.height);
  let [x0, y0, x1, y1] = [all.width, all.height, 0, 0];
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const x = ((i - 3) / 4) % all.width;
    const y = Math.floor((i - 3) / 4 / all.width);
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  canvas.width = x1 - x0 + 1;
  canvas.height = y1 - y0 + 1;
  canvas.getContext('2d').drawImage(all, -x0, -y0);
  return canvas;
}

async function viewNew() {
  let ids; // le card con la striscia, dall'ultima aggiunta
  try {
    ids = await rpc('new_badges');
  } catch (error) {
    if (error.code !== 'PGRST202' && error.status !== 404) throw error;
    return h('div', { class: 'card' }, h('p', { class: 'error' },
      'Le novità non sono ancora attive: esegui supabase/migrations/012_new_badges.sql nel SQL Editor di Supabase.'));
  }
  const cards = badgeCards();
  const kinds = [['item', 'Negozio'], ['character', 'Personaggi'], ['game', 'Giochi e modalità']];
  const pictures = new Map(); // disegni già pronti: gli elenchi si rifanno a ogni tocco
  const picture = (card) => {
    const box = h('span', { class: 'new-pic' });
    if (!card.picture) return h('span', { class: 'new-pic' }, '🎮');
    if (!pictures.has(card.id)) pictures.set(card.id, card.picture());
    pictures.get(card.id).then((canvas) => {
      const copy = h('canvas', { class: 'pixel', width: canvas.width, height: canvas.height });
      copy.getContext('2d').drawImage(canvas, 0, 0);
      box.replaceChildren(copy);
    }).catch(() => {});
    return box;
  };

  const current = h('div', { class: 'card' });
  const chips = h('div', { class: 'chips' });
  const list = h('ul', { class: 'new-list' });
  const search = h('input', {
    type: 'search',
    placeholder: 'Cerca per nome…',
    value: newState.query,
    oninput: () => {
      newState.query = search.value;
      draw();
    },
  });

  // Mette o toglie la striscia: si vede subito, e se il database dice di no torna com'era.
  async function set(changed, on) {
    const apply = (value) => {
      ids = value ? [...changed.filter((id) => !ids.includes(id)), ...ids] : ids.filter((id) => !changed.includes(id));
      draw();
    };
    apply(on);
    try {
      await rpc('admin_set_badges', { p_ids: changed, p_on: on });
    } catch (error) {
      apply(!on);
      toast(errorText(error));
    }
  }

  function row(card) {
    const on = ids.includes(card.id);
    return h('li', {}, h('button', {
      class: 'new-row', role: 'switch', 'aria-checked': String(on), onclick: () => set([card.id], !on),
    }, picture(card),
    h('span', { class: 'grow' }, h('b', {}, card.name), h('span', { class: 'small muted' }, card.group)),
    h('span', { class: `switch${on ? ' on' : ''}` })));
  }

  function drawCurrent() {
    const byId = new Map(cards.map((card) => [card.id, card]));
    current.replaceChildren(
      h('div', { class: 'row' },
        h('h2', { class: 'grow', style: 'margin:0' }, `Adesso col banner (${ids.length})`),
        ids.length > 1 ? h('button', {
          class: 'btn small danger',
          onclick: () => {
            if (confirm(`Togliere il banner NUOVO da tutte le ${ids.length} card?`)) set([...ids], false);
          },
        }, 'Togli tutti') : null),
      ids.length
        ? h('div', { class: 'tags', style: 'margin-top:10px' }, ids.map((id) => h('button', {
          class: 'tag new-tag', title: 'Togli il banner', onclick: () => set([id], false),
        }, byId.get(id)?.name ?? id, h('span', { 'aria-hidden': 'true' }, ' ✕'))))
        : h('p', { class: 'muted', style: 'margin:8px 0 0' }, 'Nessuna card: accendi un interruttore qui sotto.'));
  }

  function drawList() {
    const query = newState.query.trim().toLowerCase();
    // cercando si guarda in tutte le schede
    const shown = cards.filter((card) => (query ? card.name.toLowerCase().includes(query) : card.kind === newState.kind));
    list.replaceChildren(...(shown.length ? shown.map(row) : [h('li', { class: 'muted pad center' }, 'Niente con questo nome.')]));
  }

  function draw() {
    drawCurrent();
    chips.replaceChildren(...kinds.map(([kind, label]) => h('button', {
      class: `chip${newState.kind === kind && !newState.query.trim() ? ' on' : ''}`,
      onclick: () => {
        newState.kind = kind;
        newState.query = '';
        search.value = '';
        draw();
      },
    }, label)));
    drawList();
  }

  draw();
  return h('div', {},
    current,
    h('div', { class: 'card' },
      h('h2', {}, 'Metti o togli il banner'),
      h('p', { class: 'small muted', style: 'margin:0 0 10px' },
        'La striscia rossa NUOVO compare nell’angolo in alto a destra della card, per tutti i giocatori, entro un minuto (serve internet).'),
      search,
      h('div', { style: 'height:10px' }),
      chips,
      list));
}

// ─── Gestione ───────────────────────────────────────────────────────────────────────────────────

// Riquadro "Modifica": monete, livello e felicità. La modifica resta in attesa nel database finché il
// telefono del giocatore non la prende (alla prossima apertura del gioco, o entro un minuto se sta giocando).
function editCard(p, save) {
  const owned = Array.isArray(save.characters) ? save.characters : [];
  const input = (value, min, max) => h('input', {
    type: 'number', inputmode: 'numeric', min: String(min), max: max ? String(max) : null, step: '1', value: String(value ?? ''),
  });
  const coins = input(p.coins ?? save.points ?? 0, 0);
  const level = input(p.level ?? 1, 1, 100);
  const happiness = input(p.happiness ?? 0, 0, 10);
  const hint = h('p', { class: 'small muted', style: 'margin:8px 0 0' });

  // cosa succede cambiando il livello: punti aura e personaggi sbloccati
  const showHint = () => {
    const lv = Math.floor(Number(level.value));
    if (!Number.isFinite(lv) || lv === p.level || lv < 1) {
      hint.textContent = 'Cambiando il livello, i punti aura diventano il minimo di quel livello e si sbloccano i personaggi dei livelli raggiunti.';
      return;
    }
    const unlocks = [...characterById.values()].filter((c) => c.unlockLevel && c.unlockLevel <= lv && !owned.includes(c.id));
    hint.textContent = `Livello ${lv}: ${fmt(auraAtLevel(lv))} punti aura`
      + (unlocks.length ? `, sblocca ${unlocks.map((c) => c.name).join(', ')}.` : '.')
      + (lv < (p.level ?? 1) ? ' Abbassando il livello, i personaggi già sbloccati restano.' : '');
  };
  level.addEventListener('input', showHint);
  showHint();

  // null = non cambia (campo vuoto o uguale a ora)
  const value = (node, current, min, max) => {
    const raw = node.value.trim();
    if (raw === '') return null;
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`Valore non valido: ${raw} (da ${fmt(min)} a ${fmt(max)})`);
    return n === current ? null : n;
  };

  const saveButton = h('button', {
    class: 'btn primary block',
    style: 'margin-top:10px',
    onclick: async () => {
      let args;
      try {
        args = {
          p_player: p.id,
          p_coins: value(coins, p.coins, 0, 1000000000),
          p_level: value(level, p.level, 1, 100),
          p_happiness: value(happiness, p.happiness, 0, 10),
        };
      } catch (error) {
        toast(error.message);
        return;
      }
      const parts = [
        args.p_coins !== null ? `Ayocoins ${fmt(p.coins)} → ${fmt(args.p_coins)}` : null,
        args.p_level !== null ? `livello ${p.level} → ${args.p_level}` : null,
        args.p_happiness !== null ? `felicità ${p.happiness} → ${args.p_happiness}` : null,
      ].filter(Boolean);
      if (!parts.length) {
        toast('Niente da cambiare.');
        return;
      }
      if (!confirm(`Cambiare ${p.name}?\n\n${parts.join('\n')}\n\nArriva al giocatore alla prossima apertura del gioco (o entro un minuto se sta giocando).`)) return;
      await act('admin_set_player', args, 'Modifica salvata: in attesa del telefono del giocatore');
    },
  }, 'Salva modifiche');

  const changes = Array.isArray(p.changes) ? p.changes : [];
  const describeChange = (c) => [
    c.coins !== null ? `Ayocoins ${fmt(c.coins)}` : null,
    c.level !== null ? `livello ${c.level}` : null,
    c.happiness !== null ? `felicità ${c.happiness}` : null,
  ].filter(Boolean).join(', ');
  const pending = changes.filter((c) => !c.applied_at);
  const applied = changes.filter((c) => c.applied_at).slice(0, 3);

  return h('div', { class: 'card' }, h('h2', {}, 'Modifica'),
    h('div', { class: 'fields' },
      h('label', { class: 'field' }, h('span', {}, 'Ayocoins'), coins),
      h('label', { class: 'field' }, h('span', {}, 'Livello'), level),
      h('label', { class: 'field' }, h('span', {}, 'Felicità (0-10)'), happiness)),
    hint,
    saveButton,
    pending.length ? h('div', {}, h('h3', {}, 'In attesa del telefono'),
      pending.map((c) => h('div', { class: 'row change' },
        h('div', { class: 'grow' }, `⏳ ${describeChange(c)}`, h('div', { class: 'small muted' }, `chiesta ${when(c.created_at)}`)),
        h('button', { class: 'btn small', onclick: () => act('admin_cancel_change', { p_change: c.id }, 'Modifica annullata') }, 'Annulla')))) : null,
    applied.length ? h('div', {}, h('h3', {}, 'Applicate'),
      applied.map((c) => h('div', { class: 'change small' }, `✅ ${describeChange(c)} · ${when(c.applied_at)}`))) : null,
    h('p', { class: 'small muted', style: 'margin:10px 0 0' },
      'I valori qui sopra sono quelli dell’ultimo salvataggio arrivato online. La modifica resta in attesa finché il telefono '
      + 'del giocatore non la prende: alla prossima apertura del gioco, o entro un minuto se sta giocando.'));
}

const RESULT_ERRORS = {
  invalid_name: 'Nome non valido: da 2 a 16 caratteri.',
  name_taken: 'Questo nome è già preso.',
  not_found: 'Giocatore non trovato.',
  invalid_text: 'Titolo (fino a 60 caratteri) e testo (fino a 300) sono obbligatori.',
  no_devices: 'Nessun telefono con le notifiche accese.',
};

async function act(fn, args, done) {
  try {
    const result = await rpc(fn, args);
    if (result && result.ok === false) {
      toast(RESULT_ERRORS[result.error] ?? result.error);
      return null;
    }
    if (done) toast(typeof done === 'function' ? done(result) : done);
    render();
    return result;
  } catch (error) {
    toast(errorText(error));
    return null;
  }
}

function rename(p) {
  const name = prompt(`Nuovo nome per ${p.name}:`, p.name);
  if (name === null || name.trim() === p.name) return;
  act('admin_rename_player', { p_player: p.id, p_name: name }, (r) => `Ora si chiama ${r.name}`);
}

async function resetCode(p) {
  if (!confirm(`Codice di recupero nuovo per ${p.name}?\n\nQuello di adesso non varrà più.`)) return;
  const r = await act('admin_reset_code', { p_player: p.id });
  if (r) alert(`Codice nuovo di ${p.name}:\n\n${r.recovery_code}`);
}

async function unlink(p) {
  if (!confirm(`Scollegare tutti i telefoni di ${p.name}?\n\nNon salveranno più online e alla prossima apertura il gioco chiederà di nuovo il nome. Il codice di recupero cambia.`)) return;
  const r = await act('admin_unlink_devices', { p_player: p.id });
  if (r) alert(`${r.devices} telefoni scollegati.\n\nCodice nuovo di ${p.name}:\n\n${r.recovery_code}`);
}

async function remove(p) {
  const typed = prompt(`Cancellare ${p.name} e tutto il suo storico? Non si torna indietro.\n\nPer confermare scrivi il nome: ${p.name}`);
  if (typed === null) return;
  if (typed.trim().toLowerCase() !== p.name.toLowerCase()) {
    toast('Il nome non corrisponde: niente cancellato.');
    return;
  }
  const r = await act('admin_delete_player', { p_player: p.id }, `${p.name} cancellato`);
  if (r) location.hash = '#players';
}

// ─── Accesso ────────────────────────────────────────────────────────────────────────────────────

function viewLogin(message = '') {
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const error = h('div', { class: 'error' }, message);
  const go = h('button', { class: 'btn primary', type: 'submit' }, 'Entra');
  return h('div', { class: 'login' },
    logo(72),
    h('h1', {}, 'Ayo Admin'),
    h('p', { class: 'muted', style: 'margin:0' }, 'Pannello dell’amministratore di Ayo Simulator.'),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        go.disabled = true;
        error.textContent = '';
        try {
          await authToken('password', { email: email.value.trim(), password: password.value });
          render();
        } catch (err) {
          error.textContent = err.status === 400 ? 'Email o password sbagliate.' : errorText(err);
          go.disabled = false;
        }
      },
    }, email, password, error, go));
}

function viewNotAdmin() {
  return h('div', { class: 'login' },
    logo(72),
    h('h1', {}, 'Non sei amministratore'),
    h('p', {}, `L’account ${session?.email ?? ''} è entrato, ma non è tra gli amministratori.`),
    h('p', { class: 'small muted' }, 'Nel SQL Editor di Supabase:'),
    h('pre', { class: 'mono card' }, `insert into private.admins (user_id)\nselect id from auth.users where email = '${session?.email ?? 'tua@email.it'}';`),
    h('button', { class: 'btn', onclick: logout }, 'Esci'));
}

// ─── Struttura della pagina e navigazione ───────────────────────────────────────────────────────

const TABS = [['overview', 'Riepilogo'], ['activity', 'Attività'], ['players', 'Giocatori'], ['new', 'Novità'], ['push', 'Notifiche']];
let isAdmin = null;
let renderId = 0;

async function render() {
  const app = document.getElementById('app');
  const id = ++renderId;
  if (!session) {
    isAdmin = null;
    app.replaceChildren(viewLogin());
    return;
  }
  if (isAdmin === null) {
    try {
      isAdmin = await rpc('admin_check');
    } catch (error) {
      if (!session) {
        app.replaceChildren(viewLogin('Sessione scaduta: entra di nuovo.'));
      } else {
        app.replaceChildren(h('div', { class: 'login' }, h('p', { class: 'error' }, errorText(error)),
          h('div', { class: 'row' }, h('button', { class: 'btn', onclick: render }, 'Riprova'), h('button', { class: 'btn', onclick: logout }, 'Esci'))));
      }
      return;
    }
  }
  if (!isAdmin) {
    app.replaceChildren(viewNotAdmin());
    return;
  }

  const [view, arg] = location.hash.slice(1).split('/');
  const current = TABS.some(([t]) => t === view) || view === 'player' ? view : 'overview';
  const tabOn = current === 'player' ? 'players' : current;
  const main = h('main', {}, h('p', { class: 'muted center pad' }, 'Caricamento…'));
  app.replaceChildren(
    h('header', {},
      h('div', { class: 'topbar' },
        logo(32),
        h('h1', {}, 'Ayo Admin'),
        h('a', { class: 'btn small nowrap', href: TEST_SITE, target: '_blank', rel: 'noopener' }, 'Sito di test'),
        h('button', { class: 'btn icon-btn', title: 'Aggiorna', onclick: render }, '↻'),
        h('button', { class: 'btn small', onclick: logout }, 'Esci')),
      h('nav', { class: 'tabs' }, TABS.map(([t, label]) => h('a', { href: `#${t}`, class: t === tabOn ? 'on' : '' }, label)))),
    main);

  try {
    const content = current === 'player' ? await viewPlayer(arg)
      : current === 'activity' ? await viewActivity()
        : current === 'players' ? await viewPlayers()
          : current === 'new' ? await viewNew()
            : current === 'push' ? await viewPush()
              : await viewOverview();
    if (id === renderId) main.replaceChildren(content);
  } catch (error) {
    if (id !== renderId) return;
    if (!session) {
      render();
      return;
    }
    main.replaceChildren(h('div', { class: 'card' }, h('p', { class: 'error' }, errorText(error)), h('button', { class: 'btn', onclick: render }, 'Riprova')));
  }
}

addEventListener('hashchange', () => {
  scrollTo(0, 0);
  render();
});

await loadCatalogs();
render();
