// Ayo Battle: vita, velocità, attacco e Super di ogni personaggio (id come in data/characters.json).
// Le misure sono in caselle della mappa, i tempi in secondi, gli angoli in radianti.
//
// Un personaggio nuovo del catalogo senza voce qui usa DEFAULT_KIT.
//
// Attacchi e Super (campo `type`):
// - burst: n colpi in fila, uno ogni `gap` secondi (n: 1 = colpo singolo)
// - spread: n colpi a ventaglio larghi in tutto `spread`
// - wave: un'onda larga che attraversa i nemici
// - cone: colpisce subito tutti in un cono (larghezza `angle`), se non c'è un muro in mezzo
// - lob: lancio a parabola, passa sopra i muri ed esplode dove cade (raggio `area`)
// - rain: n bombe a caso intorno al punto
// - dash: scatto in avanti che colpisce chi si incontra
// - slash: sceglie un nemico a tiro (il più vicino a dove si mira), scatta fino a lui seguendolo e gli dà n colpi,
//   uno ogni `gap` secondi, tenendolo fermo (`hold`); senza nessuno a tiro la Super non parte e resta carica
// - pulse: onda tutto intorno, raggio `area`
// - heal: ricarica la vita e fa correre per un po'
// Campi facoltativi dei colpi: pierce (attraversa i nemici), breaks (rompe muri e cespugli), bounces (rimbalzi
// sui muri), returns (torna indietro come un boomerang), area (esplode alla fine), slow / stun (secondi),
// push (spinta), puddle (pozza che fa danno: { dps, life }).
// `kind` è il disegno del colpo (effects.js); con `kinds` i colpi di una raffica usano a turno quei disegni.
// `name` e `text` si leggono nel gioco (sezione Personaggi, scheda BATTLE) e nella guida.

export const MAX_AMMO = 3;

export const KITS = {
  ayo: {
    hp: 5200, speed: 3.15, reload: 1.35,
    attack: { name: 'Tripla pallonata', text: "Tre palloni da pallavolo uno dietro l'altro.", type: 'burst', kind: 'volley', n: 3, gap: 0.1, dmg: 440, range: 8.6, speed: 14.5, r: 0.27 },
    super: { name: 'Schiacciata Infuocata', text: 'Un pallone di fuoco che attraversa i nemici, rompe i muri ed esplode.', type: 'burst', kind: 'fireball', n: 1, dmg: 1500, range: 10.5, speed: 15, r: 0.6, pierce: true, breaks: true, area: 2.3, push: 7 },
    superNeed: 3600,
  },
  morad: {
    hp: 5600, speed: 3.2, reload: 1.4,
    attack: { name: 'Note Trap', text: 'Cinque note a ventaglio: da vicino fanno malissimo.', type: 'spread', kind: 'note', n: 5, spread: 0.62, dmg: 340, range: 6.4, speed: 13.5, r: 0.24 },
    super: { name: 'Pelele', text: 'Una pioggia di note trap speciali che rimbalzano sui muri.', type: 'spread', kind: 'trap_note', n: 9, spread: 1.5, dmg: 460, range: 11, speed: 13, r: 0.3, bounces: 3 },
    superNeed: 3700,
  },
  yamal: {
    hp: 4500, speed: 3.4, reload: 1.3,
    attack: { name: 'Tiro imparabile', text: 'Un pallone che rimbalza sui muri fino a 2 volte.', type: 'burst', kind: 'soccer', n: 1, dmg: 1080, range: 8.5, speed: 14, r: 0.3, bounces: 2 },
    super: { name: 'Raffica di gol', text: 'Cinque palloni a ventaglio che rimbalzano sui muri.', type: 'spread', kind: 'soccer', n: 5, spread: 0.8, dmg: 760, range: 10, speed: 15, r: 0.32, bounces: 3 },
    superNeed: 3800,
  },
  alessia_lanza: {
    hp: 4600, speed: 3.15, reload: 1.5,
    attack: { name: 'Selfie', text: 'Un flash che colpisce subito tutti quelli davanti.', type: 'cone', kind: 'flash', angle: 0.85, dmg: 980, range: 5.2 },
    super: { name: 'Post Virale', text: 'Un flash enorme che stordisce tutti quelli davanti.', type: 'cone', kind: 'flash', angle: 1.3, dmg: 700, range: 7, stun: 1.4 },
    superNeed: 3600,
  },
  lello: {
    hp: 4700, speed: 3.1, reload: 1.6,
    attack: { name: 'Bustina del tè', text: 'Passa sopra i muri ed esplode dove cade.', type: 'lob', kind: 'teabag', dmg: 980, range: 7.5, time: 0.75, area: 1.4 },
    super: { name: 'Bomba di Maradona', text: 'Un petardo gigante: esplosione enorme che rompe i muri.', type: 'lob', kind: 'petard', dmg: 1900, range: 8, time: 1, area: 3, breaks: true, push: 9 },
    superNeed: 3900,
  },
  capo_plaza: {
    hp: 5300, speed: 3.1, reload: 1.5,
    attack: { name: "Disco d'oro", text: "Attraversa i nemici e torna indietro, colpendo anche al ritorno.", type: 'burst', kind: 'gold_disc', n: 1, dmg: 640, range: 7.2, speed: 13, r: 0.36, pierce: true, returns: true },
    super: { name: 'Dischi di platino', text: 'Cinque dischi a ventaglio che vanno e tornano.', type: 'spread', kind: 'platinum_disc', n: 5, spread: 1.4, dmg: 760, range: 8, speed: 13, r: 0.4, pierce: true, returns: true },
    superNeed: 3800,
  },
  sydney_sweeney: {
    hp: 4600, speed: 3.15, reload: 1.35,
    attack: { name: 'Pioggia di stelle', text: 'Sei stelle velocissime in fila.', type: 'burst', kind: 'star', n: 6, gap: 0.07, dmg: 205, range: 8.4, speed: 15, r: 0.22, jitter: 0.07 },
    super: { name: 'Applausi', text: 'Recupera vita e corre più veloce per 4 secondi.', type: 'heal', kind: 'heal', heal: 2400, haste: 4 },
    superNeed: 3600,
  },
  tota: {
    hp: 4700, speed: 3.1, reload: 1.7,
    attack: { name: 'No Understand', text: 'Due punti interrogativi esplosivi, più o meno dove mira.', type: 'rain', kind: 'question', n: 2, scatter: 0.9, dmg: 540, range: 7, time: 0.7, area: 1.1 },
    super: { name: 'You Girl', text: 'Un cuore gigante che attraversa i nemici.', type: 'burst', kind: 'heart', n: 1, dmg: 900, range: 9, speed: 13, r: 0.6, pierce: true },
    superNeed: 3700,
  },
  olise: {
    hp: 3900, speed: 3.15, reload: 1.9,
    attack: { name: 'Tiro da lontano', text: 'Un tiro solo, veloce e fortissimo.', type: 'burst', kind: 'soccer', n: 1, dmg: 1200, range: 10.5, speed: 19, r: 0.26 },
    super: { name: 'Punizione Infuocata', text: 'Un tiro lunghissimo che attraversa i nemici e rompe i muri.', type: 'burst', kind: 'fireball', n: 1, dmg: 1700, range: 14, speed: 20, r: 0.42, pierce: true, breaks: true, push: 5 },
    superNeed: 3900,
  },
  baby_gang: {
    hp: 6300, speed: 3.0, reload: 1.6,
    attack: { name: 'Cassa a palla', text: "Un'onda sonora larga che attraversa i nemici.", type: 'wave', kind: 'wave', dmg: 1000, range: 6.8, speed: 12, r: 0.85, pierce: true },
    super: { name: 'Bassi potenti', text: "Un'onda tutto intorno che spinge via i nemici.", type: 'pulse', kind: 'pulse', dmg: 1100, area: 3.6, push: 9 },
    superNeed: 3800,
  },
  elisa: {
    hp: 5100, speed: 3.1, reload: 1.6,
    attack: { name: 'Voce Ipnotica', text: "Un'onda larga che attraversa i nemici e li rallenta.", type: 'wave', kind: 'voice', dmg: 860, range: 7.8, speed: 11, r: 1, pierce: true, slow: 0.9 },
    super: { name: 'Suspense', text: 'Blocca tutti quelli davanti per quasi 2 secondi.', type: 'cone', kind: 'voice', angle: 1.2, dmg: 600, range: 7.5, stun: 1.7 },
    superNeed: 3700,
  },
  // Tutte le statistiche che si vedono sono quasi al massimo (99 sulla barra), come negli altri minigiochi, ma deve essere solo un
  // po' più forte degli altri (richiesta dell'autore): lo tengono a bada `reload` e `superNeed`, più alti. Ritoccandolo, simulare.
  nucchio: {
    hp: 6250, speed: 3.39, reload: 1.6,
    attack: { name: 'Patatine e Hotdog', text: 'Lancia due patatine e due hotdog in fila, da lontano.', type: 'burst', kind: 'fries', kinds: ['fries', 'hotdog'], n: 4, gap: 0.09, dmg: 415, range: 10.35, speed: 15, r: 0.26 },
    super: { name: 'Crypto Leggendaria', text: 'Una criptovaluta che arriva dallo spazio e si schianta sui nemici.', type: 'lob', kind: 'crypto', dmg: 1900, range: 10, time: 1, area: 2.7, breaks: true, push: 8 },
    superNeed: 5600,
  },
  alex: {
    hp: 5200, speed: 3.2, reload: 1.45,
    attack: { name: 'Action Figure', text: 'Lancia tre action figure in fila: eroe, robot e guerriero manga.', type: 'burst', kind: 'figure_hero', kinds: ['figure_hero', 'figure_robot', 'figure_manga'], n: 3, gap: 0.12, dmg: 370, range: 7.8, speed: 14, r: 0.28 },
    super: { name: 'Attacco con katana', text: 'Sceglie un avversario, scatta verso di lui e lo colpisce cinque volte con la katana.', type: 'slash', kind: 'katana', n: 5, gap: 0.14, dmg: 360, range: 7.5, speed: 24, hold: 0.35, push: 6 },
    superNeed: 3800,
  },
};

export const DEFAULT_KIT = KITS.ayo;
export const kitFor = (id) => KITS[id] ?? DEFAULT_KIT;

// ---------- Per la sezione Personaggi e per la guida (niente import qui: la guida legge questo file) ----------

const comma = (n) => String(n).replace('.', ',');

// Le statistiche in Ayo Battle: nome e valori che valgono 65 e 100 sulla barra. La barra parte da 65, da dove
// statBar.js la fa gialla (verde da 80): mai arancione (richiesta dell'autore).
const BATTLE_STATS = {
  hp: { label: 'Vita', lo: 3900, hi: 6300, digits: 0 },
  damage: { label: 'Danni', lo: 600, hi: 1700, digits: 0 },
  range: { label: 'Distanza', lo: 5, hi: 10.5, digits: 2 },
  speed: { label: 'Velocità', lo: 2.9, hi: 3.4, digits: 2 },
};
// [chiave, nome], come in STAT_GROUPS di src/characters.js
export const BATTLE_STAT_NAMES = Object.entries(BATTLE_STATS).map(([key, s]) => [key, s.label]);

// Quanto vale un punto della barra (il +1 di un handshake) in vita, danni, caselle...
const perPoint = ({ lo, hi }) => (hi - lo) / 35;

// Lo stesso, scritto: '69' (Vita), '31' (Danni), '0,16' (Distanza), '0,01' (Velocità).
export const battleGain = (key) => comma(Number(perPoint(BATTLE_STATS[key]).toFixed(BATTLE_STATS[key].digits)));

// "Danni" è quanto fa un attacco se colpisce con tutti i colpi (il disco colpisce anche al ritorno).
const kitValues = ({ hp, speed, attack }) => ({
  hp, damage: attack.dmg * (attack.n ?? 1) * (attack.returns ? 2 : 1), range: attack.range, speed,
});

// Le statistiche di un personaggio sulla barra, da 65 a 100: { hp, damage, range, speed }. Si calcolano dai
// numeri di KITS, quindi seguono da sole ogni modifica.
export function battleStats(id) {
  const values = kitValues(kitFor(id));
  return Object.fromEntries(Object.entries(BATTLE_STATS).map(([key, { lo, hi }]) =>
    [key, Math.round(Math.max(65, Math.min(100, 65 + ((values[key] - lo) / (hi - lo)) * 35)))]));
}

// Il kit con i punti in più degli handshake ({ hp: 2, range: 1 }): ogni punto vale quanto un punto della barra.
// Danni e distanza crescono nella stessa proporzione anche per la Super.
export function boostKit(kit, points = {}) {
  if (!Object.values(points).some((n) => n > 0)) return kit;
  const values = kitValues(kit);
  const add = (key) => (points[key] ?? 0) * perPoint(BATTLE_STATS[key]);
  const dmg = 1 + add('damage') / values.damage;
  const range = 1 + add('range') / values.range;
  const move = (m) => ({ ...m, ...(m.dmg && { dmg: m.dmg * dmg }), ...(m.range && { range: m.range * range }) });
  return { ...kit, hp: Math.round(kit.hp + add('hp')), speed: kit.speed + add('speed'), attack: move(kit.attack), super: move(kit.super) };
}

// Come si scrivono: { hp: { text: '5269', extra: '+69' }, ... }. `extra` è vuoto senza punti in più.
export function battleTexts(id, points = {}) {
  const base = kitValues(kitFor(id));
  return Object.fromEntries(Object.entries(BATTLE_STATS).map(([key, s]) => {
    const n = points[key] ?? 0;
    if (!n) return [key, { text: comma(base[key]), extra: '' }];
    const show = (v) => comma(Number(v.toFixed(s.digits)));
    return [key, { text: show(base[key] + n * perPoint(s)), extra: `+${show(n * perPoint(s))}` }];
  }));
}

// I numeri di un attacco o di una Super in una riga, es. "3 × 440 danni, distanza 8,6".
export function moveNumbers(s) {
  if (s.heal) return `+${s.heal} punti vita`;
  const reach = s.range ? `distanza ${comma(s.range)}` : `raggio ${comma(s.area)}`;
  const stun = s.stun ? `, stordisce ${comma(s.stun)} s` : '';
  return `${s.n > 1 ? `${s.n} × ` : ''}${s.dmg} danni, ${reach}${stun}`;
}

// Foto di ogni mossa (attacco, Super), prese dal gioco: nella scheda BATTLE dei Personaggi e nella guida.
// Percorsi scritti per intero, uno per riga: così il service worker li trova e si vedono anche offline.
const PHOTOS = {
  ayo: { attack: 'assets/battle/ayo-attack.jpg', super: 'assets/battle/ayo-super.jpg' },
  morad: { attack: 'assets/battle/morad-attack.jpg', super: 'assets/battle/morad-super.jpg' },
  yamal: { attack: 'assets/battle/yamal-attack.jpg', super: 'assets/battle/yamal-super.jpg' },
  alessia_lanza: { attack: 'assets/battle/alessia_lanza-attack.jpg', super: 'assets/battle/alessia_lanza-super.jpg' },
  lello: { attack: 'assets/battle/lello-attack.jpg', super: 'assets/battle/lello-super.jpg' },
  capo_plaza: { attack: 'assets/battle/capo_plaza-attack.jpg', super: 'assets/battle/capo_plaza-super.jpg' },
  tota: { attack: 'assets/battle/tota-attack.jpg', super: 'assets/battle/tota-super.jpg' },
  sydney_sweeney: { attack: 'assets/battle/sydney_sweeney-attack.jpg', super: 'assets/battle/sydney_sweeney-super.jpg' },
  olise: { attack: 'assets/battle/olise-attack.jpg', super: 'assets/battle/olise-super.jpg' },
  baby_gang: { attack: 'assets/battle/baby_gang-attack.jpg', super: 'assets/battle/baby_gang-super.jpg' },
  elisa: { attack: 'assets/battle/elisa-attack.jpg', super: 'assets/battle/elisa-super.jpg' },
  nucchio: { attack: 'assets/battle/nucchio-attack.jpg', super: 'assets/battle/nucchio-super.jpg' },
  alex: { attack: 'assets/battle/alex-attack.jpg', super: 'assets/battle/alex-super.jpg' },
};

// move: 'attack' o 'super'. Chi non ha mosse sue usa quelle (e le foto) di Ayo, come kitFor.
export const movePhoto = (id, move) => (PHOTOS[id] ?? PHOTOS.ayo)[move];
