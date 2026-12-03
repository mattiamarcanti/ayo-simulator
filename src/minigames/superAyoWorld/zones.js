// Le zone di Super Ayo World. L'ordine delle location è casuale (vedi buildRoute);
// le zone della stessa location (es. le tre della Tunisia) si attraversano una dopo l'altra.
// Tra due location diverse c'è un portale; dentro la stessa location si cambia zona con un cartello.
//
// Per aggiungere una location: una voce qui, i disegni dei nemici in art.js (ZONE_ART)
// e lo sfondo in scenery.js (PAINTERS), con lo stesso id.
//
// - vehicle: la tavola di Ayo (vedi BOARDS in art.js)
// - gravity / jumpScale: lo spazio è più "leggero" ma i salti restano alti uguali
// - length: pixel da percorrere prima del portale
// - shooter: 'drone' (vola e mira), 'turret' (da terra, in orizzontale), 'mortar' (fuochi ad arco)
// - special: nemico tipico della zona ('meteor', 'shark', 'roller')
// - noGaps: niente buchi nel terreno (in mare si galleggia sempre)
// - weather: particelle in primo piano
// - tratti speciali (giro della morte, volo, discesa, muro, sottosopra): in tutte le zone, vedi SPECIALS in LevelGenerator.js
// - pillar: colori delle colonne del tratto in volo [corpo, luce, ombra, dettaglio]
// - wall: il muro da sfondare toccando veloce (stile e colori [corpo, luce, ombra, dettaglio])
export const ZONES = [
  {
    id: 'pescarola',
    location: 'PESCAROLA',
    area: 'Il quartiere',
    vehicle: 'skate',
    gravity: 2000,
    jumpScale: 1,
    length: 5200,
    shooter: 'drone',
    special: null,
    weather: 'rain',
    tint: '#4a3f6a',
    pillar: ['#6a6e7e', '#8d90a0', '#4a4c58', '#ff4fa0'],
    wall: { style: 'shutter', colors: ['#8a93a3', '#b8c0cc', '#5a6170', '#ff4fa0'] },
  },
  {
    id: 'space',
    location: 'SPAZIO',
    area: 'Oltre le stelle',
    vehicle: 'jet',
    gravity: 1400,
    jumpScale: 0.84,
    length: 5200,
    shooter: 'drone',
    special: 'meteor',
    weather: null,
    tint: '#2c0f4a',
    pillar: ['#5a6478', '#8a93a6', '#3a404c', '#4ef0ff'],
    wall: { style: 'rock', colors: ['#7a6a8e', '#9a8aae', '#4a3f5a', '#4ef0ff'] },
  },
  {
    id: 'desert',
    location: 'TUNISIA',
    area: 'Il deserto',
    vehicle: 'sand',
    gravity: 2000,
    jumpScale: 1,
    length: 3300,
    shooter: 'turret',
    special: null,
    weather: 'dust',
    tint: '#e3b46a',
    pillar: ['#d6aa62', '#e8c27a', '#a8793f', '#c4622d'],
    wall: { style: 'rock', colors: ['#c98a4b', '#e8aa6a', '#8a5a34', '#f8e2b0'] },
  },
  {
    id: 'medina',
    location: 'TUNISIA',
    area: 'La medina',
    vehicle: 'skate',
    gravity: 2000,
    jumpScale: 1,
    length: 3000,
    shooter: 'mortar',
    special: null,
    weather: null,
    tint: '#2f6fd6',
    pillar: ['#f4f1ea', '#ffffff', '#c8c0b0', '#2f6fd6'],
    wall: { style: 'gate', colors: ['#2f6fd6', '#5a92ec', '#1a3f8a', '#f2c84b'] },
  },
  {
    id: 'sea',
    location: 'TUNISIA',
    area: 'Il mare',
    vehicle: 'surf',
    gravity: 2000,
    jumpScale: 1,
    length: 3300,
    shooter: 'turret',
    special: 'shark',
    noGaps: true,
    weather: null,
    tint: '#2f8fd8',
    pillar: ['#4a5866', '#62727f', '#2e3a46', '#3fbf6a'],
    wall: { style: 'rock', colors: ['#4a5866', '#62727f', '#2e3a46', '#ffffff'] },
  },
  {
    id: 'dolomiti',
    location: 'DOLOMITI',
    area: 'Tra le montagne',
    vehicle: 'snow',
    gravity: 2000,
    jumpScale: 1,
    length: 5200,
    shooter: 'turret',
    special: 'roller',
    weather: 'snow',
    tint: '#bfe2ff',
    pillar: ['#bfe2ff', '#ffffff', '#7fb0e0', '#5ad1ff'],
    wall: { style: 'ice', colors: ['#a8d8ff', '#e6f6ff', '#6aa8e0', '#ffffff'] },
  },
];

// Quante location diverse ci sono (per il resoconto: "location raggiunte").
export const LOCATIONS = [...new Set(ZONES.map((zone) => zone.location))];

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Un "giro": tutte le location una volta, in ordine casuale (anche le zone dentro una location).
// La prima location del giro nuovo non è mai quella appena finita.
// Restituisce gli indici in ZONES.
export function buildRoute(avoidLocation = null) {
  const groups = new Map();
  ZONES.forEach((zone, index) => {
    if (!groups.has(zone.location)) groups.set(zone.location, []);
    groups.get(zone.location).push(index);
  });
  const order = shuffle([...groups.values()]);
  if (order.length > 1 && ZONES[order[0][0]].location === avoidLocation) {
    const k = 1 + Math.floor(Math.random() * (order.length - 1));
    [order[0], order[k]] = [order[k], order[0]];
  }
  return order.flatMap((group) => shuffle(group));
}
