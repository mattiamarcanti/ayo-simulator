// Guida e info di Ayo Simulator: indice, sezioni che si aprono su telefono, ricerca, e le tabelle che
// dipendono dai cataloghi del gioco (oggetti, sfondi, personaggi, livelli), lette da ../data/*.json così
// restano aggiornate da sole. Le costanti qui sotto sono copiate dal gioco (non si può importare
// src/config.js: usa Phaser) e vanno tenute allineate. kits.js, bosses.js, upgrades.js, chemistry.js e stats.js (Ayo Motorball) invece non usano la grafica e si importano.

import { drawBackgroundDate } from '../src/backgroundDate.js';
import { chemistryWith } from '../src/chemistry.js';
import { SKY_H, SKY_W, drawSkyArt } from '../src/skyArt.js';
import { BOSSES } from '../src/minigames/ayoRoyale/bosses.js';
import { LANGUAGES, addTranslations, dateText, getLanguage, isRtl, loadLanguage, savedLanguage, tr } from '../src/i18n.js';
import { motorTexts } from '../src/minigames/ayoMotorball/stats.js';
import { kitFor, moveNumbers, movePhoto } from '../src/minigames/ayoRoyale/kits.js';
import { UPGRADES } from '../src/minigames/ayoRoyale/upgrades.js';

const ROOT = '../';

// da src/config.js
const AURA = { first: 100, factor: 1.5 };
const LEVEL_COLORS = [
  { min: 20, color: '#b5180f', name: 'Rosso infuocato' },
  { min: 15, color: '#ffc83d', name: 'Oro' },
  { min: 10, color: '#2e7bff', name: 'Blu elettrico' },
  { min: 1, color: '#b45cff', name: 'Viola' },
];
const HAPPINESS_LEVELS = [
  { min: 10, color: '#38b764', mood: 'Felicissimo' },
  { min: 9, color: '#38b764', mood: 'Molto felice' },
  { min: 7, color: '#a7f070', mood: 'Felice' },
  { min: 6, color: '#ffcd75', mood: 'Sereno' },
  { min: 5, color: '#ffcd75', mood: 'Tranquillo' },
  { min: 3, color: '#ef7d57', mood: 'Nervoso' },
  { min: 0, color: '#e04a5f', mood: 'Arrabbiato' },
];
const HAPPINESS_SCORE_STEP = 0.1;
const COIN_PACKS = [
  { coins: 2000, price: 1 },
  { coins: 12000, price: 5 },
  { coins: 30000, price: 10 },
  { coins: 70000, price: 20 },
  { coins: 1000000, price: 250 },
];
const BODY_PARTS = { head: 'assets/ayo/body/testa_ayo_1.png', arms: 'assets/ayo/body/braccia_ayo_1.png' };
const LAYER_ORDER = [{ body: 'head' }, { slot: 'pants' }, { slot: 'shoes' }, { body: 'arms' }, { slot: 'shirt' }, { slot: 'accessory' }, { slot: 'held' }];
const OUTFIT_COVERS = ['accessory', 'shirt', 'pants', 'shoes'];
const SLOTS = [
  ['held', 'Oggetti'], ['accessory', 'Accessori'], ['shirt', 'Sopra'], ['pants', 'Sotto'],
  ['shoes', 'Scarpe'], ['outfit', 'Outfit'], ['special', 'Varianti'], ['pet', 'Speciali'],
];
// da src/characters.js e src/scenes/CharactersScene.js
const HEAD_CROP = { x: 13, y: 0, w: 26, h: 30 };
const STATS = [['traits', 'wow', 'Effetto Wow'], ['traits', 'aura', 'Aura'],
  ['traits', 'sympathy', 'Simpatia'], ['volley', 'serve', 'Battuta'],
  ['volley', 'receive', 'Ricezione'], ['volley', 'set', 'Palleggio'], ['volley', 'attack', 'Schiacciata'],
  ['motorball', 'speed', 'Velocità'], ['motorball', 'boost', 'Turbo'], ['motorball', 'shot', 'Tiro'], ['motorball', 'control', 'Controllo']];
const DEFAULT_STAT = 70;
const AYO = {
  id: 'ayo',
  name: 'Ayo',
  default: true,
  description: "Il protagonista del gioco. È bellissimo e tutte lo vogliono.",
  driving: 'A scelta',
  stats: { traits: { wow: 80, aura: 80, sympathy: 82 }, volley: { serve: 81, receive: 75, set: 76, attack: 82 }, motorball: { speed: 81, boost: 79, shot: 82, control: 80 } },
};
// da src/minigames/ayoKart/AyoKartScene.js
const POSITION_POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
const POSITION_MONEY = [500, 400, 330, 280, 240, 210, 180, 160, 140, 120, 110, 100];
// da src/minigames/ayoRoyale/AyoRoyaleScene.js
const PLACE_POINTS = [3000, 2200, 1800, 1500, 1200, 1000, 800, 600, 400, 200];
const PLACE_MONEY = [500, 350, 280, 240, 210, 180, 160, 140, 120, 100];

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

// ---------- piccoli aiuti ----------

const $ = (id) => document.getElementById(id);
const asset = (path) => ROOT + encodeURI(path);
// 12.500 (anche le migliaia di 4 cifre col punto, come nel gioco)
const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'html') node.innerHTML = value;
    else if (key === 'text') node.textContent = tr(value);
    else if (key === 'style') node.style.cssText = value;
    else node.setAttribute(key, key === 'alt' || key === 'data-label' ? tr(value) : value);
  }
  for (const child of [].concat(children)) if (child != null) node.append(typeof child === 'string' ? tr(child) : child);
  return node;
}

async function getJSON(path) {
  try {
    const response = await fetch(ROOT + path, { cache: 'no-cache' });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

// ---------- Ayo composto dai livelli PNG (stesse regole di AyoSprite, in piccolo) ----------

// worn: { slot: oggetto o lista di oggetti (accessori) }
function ayoLayers(worn) {
  // versione speciale di Ayo (Ayo Robot, Baby Ayo): solo la sua immagine
  if (worn.special?.image) return [worn.special.image];
  const outfit = worn.outfit ?? null;
  const covered = new Set(outfit ? [...OUTFIT_COVERS, ...(outfit.covers ?? [])] : []);
  const inSlot = (slot) => {
    if (outfit && covered.has(slot)) return outfit.parts?.[slot] ? [{ image: outfit.parts[slot] }] : [];
    return [].concat(worn[slot] ?? []);
  };
  const replaced = new Set();
  for (const slot of ['accessory', 'shirt', 'pants', 'shoes', 'held']) {
    for (const item of inSlot(slot)) if (item.replaces) replaced.add(item.replaces);
  }
  if (outfit?.replaces) replaced.add(outfit.replaces);
  const layers = [];
  for (const layer of LAYER_ORDER) {
    if (layer.body) {
      if (!replaced.has(layer.body)) layers.push(BODY_PARTS[layer.body]);
    } else {
      // scalzo (`beneath`): i piedi stanno sotto ai pantaloni
      if (layer.slot === 'pants') for (const item of inSlot('shoes')) if (item.beneath === 'pants') layers.push(item.image);
      for (const item of inSlot(layer.slot)) {
        if (item.beneath) continue;
        if (item.under) layers.push(item.under); // le gambe con le mutande sotto ai pantaloni corti
        if (item.image) layers.push(item.image);
      }
    }
  }
  return layers;
}

function fillAyo(target, worn) {
  target.replaceChildren(...ayoLayers(worn).map((src) => el('img', { src: asset(src), alt: '', class: 'pixel' })));
}

function ayoBox(worn, scale = 2) {
  const box = el('span', { class: 'ayo', style: `width:${50 * scale}px;height:${98 * scale}px` });
  fillAyo(box, worn);
  // l'animale (il Gatto) sta accanto, spostato di `dx` pixel: il riquadro gli lascia posto a destra
  if (worn.pet?.image) {
    const dx = (worn.pet.dx ?? 0) * scale;
    box.append(el('img', { src: asset(worn.pet.image), alt: '', class: 'pixel', style: `left:${dx}px` }));
    box.style.marginRight = `${Math.max(0, dx - 11 * scale)}px`; // il disegno del Gatto finisce 11 colonne prima del bordo
  }
  return box;
}

// Faccia di un personaggio: il riquadro della testa del PNG 50×98, ingrandito.
function faceBox(src, scale = 2, title = '') {
  const { x, y, w, h } = HEAD_CROP;
  return el('span', {
    class: 'face',
    title,
    role: 'img',
    'aria-label': title,
    style: `width:${w * scale}px;height:${h * scale}px;background-image:url("${asset(src)}");`
      + `background-size:${50 * scale}px ${98 * scale}px;background-position:-${x * scale}px -${y * scale}px`,
  });
}

// ---------- lingua ----------

// La guida è scritta in italiano in index.html. Nelle altre lingue ogni pezzo di testo (paragrafo, voce, cella...) si
// cerca, col suo HTML dentro, in i18n/<lingua>.json; quello che manca resta in italiano. Nomi di oggetti, personaggi e
// mosse arrivano dal dizionario del gioco (../data/i18n). La lingua è quella passata dal gioco (?lang=) o scelta qui.
const TEXT_BLOCKS = 'h1,h2,h3,h4,p,li,dt,dd,td,th,figcaption,caption,summary,.note-box,.hatnote,.catlinks,.toc-label,.wordmark small,.tabs a,.tabs span,button';

async function setupLanguage() {
  const asked = new URLSearchParams(location.search).get('lang');
  const id = LANGUAGES.some((l) => l.id === asked) ? asked : savedLanguage();
  const select = $('language');
  for (const { id: value, name } of LANGUAGES) select.append(new Option(name, value));
  select.addEventListener('change', () => {
    const url = new URL(location.href);
    url.searchParams.set('lang', select.value);
    location.replace(url);
  });
  if (await loadLanguage(id, ROOT) && id !== 'it') {
    addTranslations(await getJSON(`guida/i18n/${id}.json`) ?? {});
    document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
    for (const node of document.querySelectorAll(TEXT_BLOCKS)) {
      if (node.querySelector(TEXT_BLOCKS) || !node.textContent.trim()) continue;
      const source = node.innerHTML.replace(/\s+/g, ' ').trim();
      const text = tr(source);
      if (text !== source) node.innerHTML = text;
    }
    for (const name of ['aria-label', 'placeholder', 'alt']) {
      for (const node of document.querySelectorAll(`[${name}]`)) node.setAttribute(name, tr(node.getAttribute(name)));
    }
  }
  select.value = getLanguage();
}

// ---------- indice, sezioni, ricerca ----------

const MOBILE = window.matchMedia('(max-width: 720px)');

function openSection(section) {
  if (section) section.classList.add('open');
}

function buildToc() {
  const list = $('toc-list');
  let n = 0;
  for (const section of document.querySelectorAll('section.collapsible')) {
    n += 1;
    const h2 = section.querySelector('h2');
    const li = el('li', {}, el('a', { href: `#${section.id}` }, [el('span', { class: 'num', text: String(n) }), h2.textContent]));
    const subs = [...section.querySelectorAll('h3[id]')];
    if (subs.length) {
      const sub = el('ol');
      subs.forEach((h3, i) => sub.append(el('li', {}, el('a', { href: `#${h3.id}` }, [el('span', { class: 'num', text: `${n}.${i + 1}` }), h3.textContent]))));
      li.append(sub);
    }
    list.append(li);
  }
  $('toc-toggle').addEventListener('click', () => {
    const hidden = $('toc').classList.toggle('hidden');
    $('toc-toggle').textContent = tr(hidden ? '[mostra]' : '[nascondi]');
  });
}

function setupSections() {
  for (const section of document.querySelectorAll('section.collapsible')) {
    section.querySelector('h2').addEventListener('click', () => {
      if (MOBILE.matches) section.classList.toggle('open');
    });
  }
  // un collegamento interno apre la sezione in cui porta
  const follow = () => {
    const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    if (!target) return;
    openSection(target.closest('section.collapsible'));
    target.scrollIntoView();
  };
  window.addEventListener('hashchange', follow);
  if (location.hash) requestAnimationFrame(follow);
}

// Cerca il testo nella pagina: apre la sezione, porta al primo paragrafo che lo contiene e lo evidenzia.
function setupSearch() {
  let last = null;
  $('search').addEventListener('submit', (event) => {
    event.preventDefault();
    const query = $('search-input').value.trim().toLowerCase();
    last?.classList.remove('search-hit');
    if (!query) return;
    const blocks = document.querySelectorAll('main p, main li, main dt, main dd, main td, main h2, main h3, main h4');
    const hit = [...blocks].find((node) => node.textContent.toLowerCase().includes(query) && !node.closest('#toc'));
    if (!hit) {
      $('search-input').setCustomValidity(tr('Nessun risultato'));
      $('search-input').reportValidity();
      setTimeout(() => $('search-input').setCustomValidity(''), 1500);
      return;
    }
    openSection(hit.closest('section.collapsible'));
    hit.classList.add('search-hit');
    hit.scrollIntoView({ block: 'center' });
    last = hit;
    $('search-input').blur();
  });
}

// ---------- tabelle fisse ----------

function fillCoinPacks() {
  const table = $('coin-packs');
  table.append(el('tr', {}, [el('th', { text: 'Ayocoins' }), el('th', { text: 'Prezzo' })]));
  for (const pack of COIN_PACKS) {
    table.append(el('tr', {}, [el('td', { class: 'num', text: num(pack.coins) }), el('td', { class: 'num', text: `${pack.price} €` })]));
  }
}

function fillHappiness() {
  const table = $('happiness-table');
  table.append(el('tr', {}, [el('th', { text: 'Felicità' }), el('th', { text: 'Umore' }), el('th', { text: 'Punteggio' })]));
  for (let h = 10; h >= 0; h--) {
    const level = HAPPINESS_LEVELS.find((l) => h >= l.min);
    const mult = (1 + h * HAPPINESS_SCORE_STEP).toFixed(1).replace('.0', '').replace('.', ',');
    table.append(el('tr', {}, [
      el('td', { class: 'center', text: `${h}/10` }),
      el('td', {}, [el('span', { class: 'swatch', style: `background:${level.color}` }), level.mood]),
      el('td', { class: 'center', text: `×${mult}` }),
    ]));
  }
}

function fillKart() {
  const table = $('kart-table');
  table.append(el('tr', {}, [el('th', { text: 'Posizione' }), el('th', { text: 'Punti posizione' }), el('th', { text: 'Punteggio di base' }), el('th', { text: 'Ayocoins' })]));
  POSITION_POINTS.forEach((points, i) => {
    table.append(el('tr', {}, [
      el('td', { class: 'center', text: `${i + 1}°` }),
      el('td', { class: 'num', text: String(points) }),
      el('td', { class: 'num', text: num(points * 200) }),
      el('td', { class: 'num', text: num(POSITION_MONEY[i]) }),
    ]));
  });
}

function fillRoyale() {
  const table = $('royale-table');
  table.append(el('tr', {}, [el('th', { text: 'Posizione' }), el('th', { text: 'Punteggio di base' }), el('th', { text: 'Ayocoins' })]));
  PLACE_POINTS.forEach((points, i) => {
    table.append(el('tr', {}, [
      el('td', { class: 'center', text: `${i + 1}°` }),
      el('td', { class: 'num', text: num(points) }),
      el('td', { class: 'num', text: num(PLACE_MONEY[i]) }),
    ]));
  });
}

// Doppia Sopravvivenza: potenziamenti (upgrades.js) e boss (bosses.js).
function fillDouble() {
  $('upgrades-table').replaceChildren(
    el('tr', {}, [el('th', { text: 'Potenziamento' }), el('th', { text: 'Cosa fa' }), el('th', { text: 'Quante volte' })]),
    ...UPGRADES.map((u) => el('tr', {}, [el('th', { scope: 'row', text: u.name }), el('td', { text: u.text }), el('td', { class: 'center', text: u.max ? `Al massimo ${u.max}` : 'Sempre' })])),
  );
  $('bosses-table').replaceChildren(
    el('tr', {}, [el('th', { text: 'Boss' }), el('th', { text: 'Com\'è' }), el('th', { text: 'Attacco' }), el('th', { text: 'Super' })]),
    ...BOSSES.map((b) => el('tr', {}, [el('th', { scope: 'row', text: b.name }), el('td', { text: b.text }), el('td', { text: b.kit.attack.name }), el('td', { text: b.kit.super.name })])),
  );
}

// Attacco e Super di ogni personaggio in Ayo Battle: nomi, testi e numeri da kits.js, foto in assets/battle/ (movePhoto).
function fillBattle(characters) {
  const move = (c, key, label) => {
    const spec = kitFor(c.id)[key];
    return el('td', { 'data-label': label }, [
      el('img', { src: `../${movePhoto(c.id, key)}`, width: '480', height: '300', loading: 'lazy', alt: `${c.name} usa ${spec.name}` }),
      el('b', { text: spec.name }),
      el('p', { text: spec.text }),
      el('small', { text: moveNumbers(spec) }),
    ]);
  };
  $('battle-table').replaceChildren(
    el('tr', { class: 'head' }, [el('th', { text: 'Personaggio' }), el('th', { text: 'Attacco' }), el('th', { text: 'Super' })]),
    ...[AYO, ...characters].map((c) => el('tr', {}, [
      el('th', { scope: 'row' }, [c.name, el('small', { text: `Vita ${kitFor(c.id).hp}` }), el('small', { text: `Velocità ${String(kitFor(c.id).speed).replace('.', ',')}` })]),
      move(c, 'attack', 'Attacco'), move(c, 'super', 'Super'),
    ])),
  );
}

function fillLevels(characters) {
  const table = $('levels-table');
  table.replaceChildren(el('tr', {}, [el('th', { text: 'Livello' }), el('th', { text: 'Aura per salire' }), el('th', { text: 'Aura totale' }), el('th', { text: 'Colore' }), el('th', { text: 'Si sblocca' })]));
  let total = 0;
  for (let level = 1; level <= 20; level++) {
    const color = LEVEL_COLORS.find((c) => level >= c.min);
    const unlocks = characters.filter((c) => c.unlockLevel === level).map((c) => c.name).join(', ');
    table.append(el('tr', {}, [
      el('td', { class: 'center', text: String(level) }),
      el('td', { class: 'num', text: level === 1 ? '—' : num(AURA.first * AURA.factor ** (level - 2)) }),
      el('td', { class: 'num', text: num(total) }),
      el('td', {}, [el('span', { class: 'swatch', style: `background:${color.color}` }), color.name]),
      el('td', { text: unlocks }),
    ]));
    total += Math.round(AURA.first * AURA.factor ** (level - 1));
  }
}

// ---------- cataloghi ----------

function fillCatalog(items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const defaults = Object.fromEntries(['shirt', 'pants', 'shoes'].map((slot) => [slot, items.find((i) => i.slot === slot && i.default)]));
  const catalog = $('catalog');
  catalog.replaceChildren();
  for (const [slot, label] of SLOTS) {
    const list = items.filter((item) => item.slot === slot).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
    if (!list.length) continue;
    catalog.append(el('h4', { text: label }));
    const table = el('table', { class: 'wikitable' });
    table.append(el('tr', {}, [el('th', { text: 'Aspetto' }), el('th', { text: 'Nome' }), el('th', { text: 'Prezzo' }), el('th', { text: 'Note' })]));
    for (const item of list) {
      const worn = { ...defaults };
      if (slot === 'accessory') worn.accessory = [item];
      else worn[slot] = item;
      const notes = [];
      if (item.default) notes.push('Già tuo fin dall\'inizio');
      if (item.replaces === 'head') notes.push('Prende il posto della testa');
      for (const id of item.excludes ?? []) if (byId.has(id)) notes.push(`Non va con ${byId.get(id).name}`);
      for (const other of items) if (other.excludes?.includes(item.id)) notes.push(`Non va con ${other.name}`);
      if (slot === 'outfit') notes.push(item.covers?.includes('held') ? 'Completo intero: di Ayo resta solo la testa' : 'Completo: resta solo l\'oggetto in mano');
      if (slot === 'pet') notes.push('Sta accanto ad Ayo senza prendere il suo posto: va con qualunque vestito, outfit o variante');
      if (slot === 'special') notes.push('Prende il posto di Ayo ovunque: nome, faccia, statistiche (tutte a ' + item.stats?.volley?.serve + ')'
        + (item.model ? ' e personaggio 3D nei minigiochi' : '. Nei minigiochi in 3D si vede ancora Ayo normale'));
      table.append(el('tr', {}, [
        el('td', { class: 'img' }, ayoBox(worn, 1)),
        el('td', { text: item.name }),
        el('td', { class: 'num', text: item.price == null ? '--' : item.price === 0 ? 'Gratis' : num(item.price) }),
        el('td', { text: notes.map(tr).join('. ') }),
      ]));
    }
    catalog.append(el('div', { class: 'table-wrap' }, table));
  }

  const gallery = $('backgrounds');
  gallery.replaceChildren();
  const backgrounds = items.filter((item) => item.slot === 'background' && !item.hidden).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  for (const bg of backgrounds) {
    const frame = el('div', { class: 'frame' });
    if (bg.builtin === 'sky') {
      const canvas = el('canvas', { width: SKY_W, height: SKY_H, class: 'pixel', style: 'width:84px;height:150px' });
      drawSkyArt(canvas.getContext('2d'));
      frame.append(canvas);
    }
    if (bg.image) frame.append(el('img', { src: asset(bg.image), alt: bg.name, class: 'pixel', style: 'width:84px;height:150px;max-height:none' }));
    if (bg.date) {
      const canvas = el('canvas', { width: 90, height: 160, class: 'pixel top' });
      drawBackgroundDate(canvas.getContext('2d'), bg.date);
      frame.append(canvas);
    }
    if (bg.top) frame.append(el('img', { src: asset(bg.top), alt: '', class: 'pixel top' }));
    const price = bg.price ? `${num(bg.price)} Ayocoins` : 'Gratis';
    gallery.append(el('li', {}, [frame, el('div', { class: 'caption' }, [el('b', { text: bg.name }), el('small', { text: price })])]));
  }

  const clothes = items.filter((item) => item.slot !== 'background').length;
  $('info-items').textContent = tr(`${clothes} oggetti, ${backgrounds.length} sfondi`);
}

function unlockText(c) {
  if (c.default) return 'Dall\'inizio';
  if (Number.isInteger(c.unlockLevel)) return `Livello ${c.unlockLevel}`;
  if (c.price != null) return `${num(c.price)} Ayocoins`;
  return 'Non ancora in vendita';
}

function fillCharacters(characters, ayoHead) {
  const all = [{ ...AYO, face: ayoHead }, ...characters];
  const table = $('characters-table');
  table.replaceChildren(el('tr', {}, [
    el('th', { text: 'Faccia' }), el('th', { text: 'Nome' }), el('th', { text: 'Si sblocca' }),
    ...STATS.map(([, , label]) => el('th', { text: label })), el('th', { text: 'Stile di guida' }), el('th', { text: 'Intese' }),
  ]));
  const dl = $('characters-list');
  dl.replaceChildren();
  for (const c of all) {
    table.append(el('tr', {}, [
      el('td', { class: 'img' }, c.face ? faceBox(c.face, 2, c.name) : '?'),
      el('td', {}, el('b', { text: c.name })),
      el('td', { text: unlockText(c) }),
      ...STATS.map(([group, key]) => {
        const value = (name) => c.stats?.[group]?.[name] ?? DEFAULT_STAT;
        // Ayo Motorball: i valori veri della macchina
        const text = group === 'motorball' ? motorTexts({ speed: value('speed'), boost: value('boost'), shot: value('shot'), control: value('control') })[key] : String(value(key));
        return el('td', { class: 'num', text });
      }),
      el('td', { text: c.driving ?? '-' }),
      el('td', { text: chemistryWith(c.id).map((id) => tr(all.find((other) => other.id === id)?.name)).filter(Boolean).join(', ') || '-' }),
    ]));
    dl.append(el('dt', { text: c.name }), el('dd', { text: c.description ?? '' }));
  }
  $('info-characters').textContent = String(all.length);
}

function fillQuotes(quotes) {
  const box = $('quotes');
  box.replaceChildren(...quotes.map((q) => el('blockquote', { text: `«${tr(q.replace(/\s*\{nome\}/g, ''))}»` })));
}

function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return { day: dateText(d.getDate(), MONTHS[d.getMonth()], d.getFullYear()), time: `${hh}:${mm}` };
}

function fillVersion(info) {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  $('info-version').textContent = info?.version ?? (local ? tr('sviluppo') : '—');
  $('info-commit').textContent = [info?.minor, info?.sha?.slice(0, 7)].filter(Boolean).join('-') || '—';
  const date = info ? formatDate(info.date) : null;
  $('info-date').textContent = date ? date.day : '—';
  if (date) $('footer-updated').textContent = tr(`Questa pagina è stata modificata per l'ultima volta il ${date.day} alle ${date.time}.`);
}

// ---------- avvio ----------

async function start() {
  await setupLanguage();
  buildToc();
  setupSections();
  setupSearch();
  fillCoinPacks();
  fillHappiness();
  fillKart();
  fillRoyale();
  fillDouble();

  const [items, characters, quotes, info] = await Promise.all([
    getJSON('data/items.json'), getJSON('data/characters.json'), getJSON('data/quotes.json'), getJSON('data/version.json'),
  ]);
  fillVersion(info);
  if (items) {
    const defaults = Object.fromEntries(['shirt', 'pants', 'shoes'].map((slot) => [slot, items.find((i) => i.slot === slot && i.default)]));
    fillAyo($('infobox-ayo'), defaults);
    fillAyo($('thumb-home-ayo'), defaults);
    fillCatalog(items);
  }
  fillLevels(characters ?? []);
  fillBattle(characters ?? []);
  if (characters) fillCharacters(characters, BODY_PARTS.head);
  if (quotes) fillQuotes(quotes);
}

start();
