// Ayo Royale: vita, velocità, attacco e Super di ogni personaggio (id come in data/characters.json).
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
// - pulse: onda tutto intorno, raggio `area`
// - heal: ricarica la vita e fa correre per un po'
// Campi facoltativi dei colpi: pierce (attraversa i nemici), breaks (rompe muri e cespugli), bounces (rimbalzi
// sui muri), returns (torna indietro come un boomerang), area (esplode alla fine), slow / stun (secondi),
// push (spinta), puddle (pozza che fa danno: { dps, life }).
// `kind` è il disegno del colpo (effects.js).

export const MAX_AMMO = 3;

export const KITS = {
  ayo: {
    hp: 5200, speed: 3.15, reload: 1.35,
    attack: { name: 'Tripla pallonata', type: 'burst', kind: 'volley', n: 3, gap: 0.1, dmg: 440, range: 8.6, speed: 14.5, r: 0.27 },
    super: { name: 'Schiacciata infuocata', type: 'burst', kind: 'fireball', n: 1, dmg: 1500, range: 10.5, speed: 15, r: 0.6, pierce: true, breaks: true, area: 2.3, push: 7 },
    superNeed: 3600,
  },
  morad: {
    hp: 5600, speed: 3.2, reload: 1.4,
    attack: { name: 'Raffica di note', type: 'spread', kind: 'note', n: 5, spread: 0.62, dmg: 340, range: 6.4, speed: 13.5, r: 0.24 },
    super: { name: 'Scatto', type: 'dash', kind: 'dash', dmg: 1000, range: 6, speed: 17, push: 5 },
    superNeed: 3600,
  },
  yamal: {
    hp: 4500, speed: 3.4, reload: 1.3,
    attack: { name: 'Tiro a rimbalzo', type: 'burst', kind: 'soccer', n: 1, dmg: 1080, range: 8.5, speed: 14, r: 0.3, bounces: 2 },
    super: { name: 'Cinque palloni', type: 'spread', kind: 'soccer', n: 5, spread: 0.8, dmg: 760, range: 10, speed: 15, r: 0.32, bounces: 3 },
    superNeed: 3800,
  },
  alessia_lanza: {
    hp: 4600, speed: 3.15, reload: 1.5,
    attack: { name: 'Selfie col flash', type: 'cone', kind: 'flash', angle: 0.85, dmg: 980, range: 5.2 },
    super: { name: 'Post virale', type: 'cone', kind: 'flash', angle: 1.3, dmg: 700, range: 7, stun: 1.4 },
    superNeed: 3600,
  },
  lello: {
    hp: 4700, speed: 3.1, reload: 1.6,
    attack: { name: 'Bustine del tè', type: 'lob', kind: 'teabag', dmg: 980, range: 7.5, time: 0.75, area: 1.4 },
    super: { name: 'Teiera bollente', type: 'lob', kind: 'teapot', dmg: 1100, range: 8, time: 0.9, area: 2.4, puddle: { dps: 420, life: 4 } },
    superNeed: 3800,
  },
  capo_plaza: {
    hp: 5300, speed: 3.1, reload: 1.5,
    attack: { name: 'Vinile', type: 'burst', kind: 'disc', n: 1, dmg: 640, range: 7.2, speed: 13, r: 0.36, pierce: true, returns: true },
    super: { name: 'Disco di platino', type: 'spread', kind: 'disc', n: 5, spread: 1.4, dmg: 760, range: 8, speed: 13, r: 0.4, pierce: true, returns: true },
    superNeed: 3800,
  },
  sydney_sweeney: {
    hp: 4600, speed: 3.15, reload: 1.35,
    attack: { name: 'Pioggia di stelle', type: 'burst', kind: 'star', n: 6, gap: 0.07, dmg: 205, range: 8.4, speed: 15, r: 0.22, jitter: 0.07 },
    super: { name: 'Applausi', type: 'heal', kind: 'heal', heal: 2400, haste: 4 },
    superNeed: 3600,
  },
  tota: {
    hp: 4700, speed: 3.1, reload: 1.7,
    attack: { name: 'Boh!', type: 'rain', kind: 'question', n: 2, scatter: 0.9, dmg: 640, range: 7, time: 0.7, area: 1.2 },
    super: { name: 'Boh boh boh!', type: 'rain', kind: 'question', n: 9, scatter: 3, dmg: 760, range: 7.5, time: 0.85, area: 1.4, breaks: true },
    superNeed: 4000,
  },
  olise: {
    hp: 3900, speed: 3.15, reload: 1.9,
    attack: { name: 'Tiro da lontano', type: 'burst', kind: 'soccer', n: 1, dmg: 1200, range: 10.5, speed: 19, r: 0.26 },
    super: { name: 'Punizione', type: 'burst', kind: 'fireball', n: 1, dmg: 1700, range: 14, speed: 20, r: 0.42, pierce: true, breaks: true, push: 5 },
    superNeed: 3900,
  },
  baby_gang: {
    hp: 6300, speed: 3.0, reload: 1.6,
    attack: { name: 'Cassa a palla', type: 'wave', kind: 'wave', dmg: 1000, range: 6.8, speed: 12, r: 0.85, pierce: true },
    super: { name: 'Bassi potenti', type: 'pulse', kind: 'pulse', dmg: 1100, area: 3.6, push: 9 },
    superNeed: 3800,
  },
  elisa: {
    hp: 5100, speed: 3.1, reload: 1.6,
    attack: { name: 'Voce ipnotica', type: 'wave', kind: 'voice', dmg: 860, range: 7.8, speed: 11, r: 1, pierce: true, slow: 0.9 },
    super: { name: 'Suspense', type: 'cone', kind: 'voice', angle: 1.2, dmg: 600, range: 7.5, stun: 1.7 },
    superNeed: 3700,
  },
  nucchio: {
    hp: 4700, speed: 3.2, reload: 1.35,
    attack: { name: "Gettoni d'oro", type: 'burst', kind: 'coin', n: 4, gap: 0.09, dmg: 310, range: 8.8, speed: 15, r: 0.25 },
    super: { name: 'To the moon', type: 'lob', kind: 'rocket', dmg: 1900, range: 10, time: 1, area: 2.7, breaks: true, push: 8 },
    superNeed: 3900,
  },
};

export const DEFAULT_KIT = KITS.ayo;
export const kitFor = (id) => KITS[id] ?? DEFAULT_KIT;
