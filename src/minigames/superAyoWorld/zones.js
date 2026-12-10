// Gli scenari di Super Ayo World.
//
// Ci sono scenari principali (Pescarola, Tunisia...) che possono avere scenari secondari
// (Via Agucchi, Centro Sportivo...). Durante la partita capitano, in ordine casuale:
// - tutti gli scenari secondari, con il titolo del principale e il loro nome come sottotitolo;
// - gli scenari principali senza secondari, con il solo titolo.
// Si può passare da uno scenario a qualunque altro, anche di un principale diverso.
// Tra due principali diversi c'è un portale; tra due secondari dello stesso principale un cartello.
// Tutti gli scenari durano uguale (ZONE_LENGTH).
//
// Per aggiungere uno scenario (principale o secondario): una voce in SCENARIOS qui sotto,
// i disegni dei nemici in art.js (ZONE_ART) e lo sfondo in scenery.js (PAINTERS), con lo stesso id.
// Facoltativi: i colori della discesa a corsie (THEMES in LaneRun.js) e del fondo dei buchi
// (PIT_COLORS in SuperAyoWorldScene.js). Per togliere uno scenario basta togliere la sua voce qui.
//
// Campi di ogni scenario giocabile:
// - id: nome interno (lo stesso in art.js e scenery.js)
// - vehicle: la tavola di Ayo (vedi BOARDS in art.js)
// - gravity / jumpScale: lo spazio è più "leggero" ma i salti restano alti uguali
// - shooter: 'drone' (vola e mira), 'turret' (da terra, in orizzontale), 'mortar' (fuochi ad arco)
// - special: nemico tipico dello scenario ('meteor' cade dall'alto, 'shark' salta fuori dall'acqua,
//   'roller' rotola verso Ayo); il disegno è il ruolo 'special' in ZONE_ART
// - noGaps: niente buchi nel terreno (in mare si galleggia sempre)
// - waves: il terreno è acqua che scorre (mare, fognature)
// - weather: particelle in primo piano ('rain', 'snow', 'dust', 'drips', 'sparks')
// - tratti speciali (giro della morte, volo, jetpack, discesa, muro, sottosopra): in tutti gli scenari,
//   vedi SPECIALS in LevelGenerator.js
// - pillar: colori delle colonne del tratto in volo [corpo, luce, ombra, dettaglio]
// - wall: il muro da sfondare toccando veloce (stile e colori [corpo, luce, ombra, dettaglio])
// - underground: scenario sotto terra; si può mettere sullo scenario principale e vale per tutti i suoi
//   secondari (come gli altri campi scritti lì). Entrando Ayo scende in un buco nel terreno e cade giù
//   nella terra, uscendo sale da una scala e salta fuori da un tombino (al posto del portale)

export const ZONE_LENGTH = 4200; // pixel da percorrere in ogni scenario prima del passaggio al successivo

// Scenario principale: { title, areas: [scenari secondari] } oppure { title, ...campi dello scenario }.
// Scenario secondario: { area: 'Sottotitolo', ...campi dello scenario }.
export const SCENARIOS = [
  {
    title: 'PESCAROLA',
    areas: [
      {
        id: 'pescarola',
        area: 'Via Agucchi',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'drone',
        special: null,
        weather: 'rain',
        pillar: ['#6a6e7e', '#8d90a0', '#4a4c58', '#ff4fa0'],
        wall: { style: 'shutter', colors: ['#8a93a3', '#b8c0cc', '#5a6170', '#ff4fa0'] },
      },
      {
        id: 'sport',
        area: 'Centro Sportivo',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: null,
        weather: null,
        pillar: ['#d84a3a', '#f07a5a', '#9a2e24', '#ffffff'],
        wall: { style: 'shutter', colors: ['#3a7fd0', '#6aa8ec', '#24548e', '#ffd23f'] },
      },
    ],
  },
  {
    title: 'TUNISIA',
    areas: [
      {
        id: 'medina',
        area: 'Città',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'mortar',
        special: null,
        weather: null,
        pillar: ['#f4f1ea', '#ffffff', '#c8c0b0', '#2f6fd6'],
        wall: { style: 'gate', colors: ['#2f6fd6', '#5a92ec', '#1a3f8a', '#f2c84b'] },
      },
      {
        id: 'sea',
        area: 'Mare',
        vehicle: 'surf',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: 'shark',
        noGaps: true,
        waves: true,
        weather: null,
        pillar: ['#4a5866', '#62727f', '#2e3a46', '#3fbf6a'],
        wall: { style: 'rock', colors: ['#4a5866', '#62727f', '#2e3a46', '#ffffff'] },
      },
      {
        id: 'desert',
        area: 'Deserto',
        vehicle: 'sand',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: null,
        weather: 'dust',
        pillar: ['#d6aa62', '#e8c27a', '#a8793f', '#c4622d'],
        wall: { style: 'rock', colors: ['#c98a4b', '#e8aa6a', '#8a5a34', '#f8e2b0'] },
      },
    ],
  },
  {
    title: 'SOTTOTERRA',
    underground: true, // si entra scendendo in un buco nel terreno e si esce risalendo (vedi undergroundPassage)
    areas: [
      {
        id: 'roman',
        area: 'Resti romani',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'mortar',
        special: null,
        weather: 'dust',
        pillar: ['#c9b48e', '#e6d6b4', '#8f7a58', '#b8442e'],
        wall: { style: 'bricks', colors: ['#b0553a', '#d27a58', '#6e3222', '#e6d6b4'] },
      },
      {
        id: 'metro',
        area: 'Metropolitana',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: null,
        weather: null,
        pillar: ['#e8e8e0', '#ffffff', '#a8a8a0', '#e53b3b'],
        wall: { style: 'shutter', colors: ['#8a93a3', '#b8c0cc', '#5a6170', '#e53b3b'] },
      },
      {
        id: 'sewer',
        area: 'Fognature',
        vehicle: 'surf',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: 'shark',
        noGaps: true,
        waves: true,
        weather: 'drips',
        pillar: ['#4a6a4e', '#6a8a64', '#2e4430', '#9adf4a'],
        wall: { style: 'bricks', colors: ['#4e6a4a', '#6e8a62', '#2c3e2c', '#9adf4a'] },
      },
    ],
  },
  {
    title: 'NEW ANCORVIS',
    areas: [
      {
        id: 'production',
        area: 'Produzione',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: null,
        weather: null,
        pillar: ['#dfe6ee', '#ffffff', '#9aa8b8', '#1f7ae0'],
        wall: { style: 'shutter', colors: ['#c8d2de', '#eef2f6', '#8a96a6', '#1f7ae0'] },
      },
      {
        id: 'testing',
        area: 'Collaudo',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'drone',
        special: null,
        weather: null,
        pillar: ['#f2f6fa', '#ffffff', '#b4c2d0', '#2fc46a'],
        wall: { style: 'hazard', colors: ['#d8e0ea', '#f4f8fc', '#9aa8b8', '#2fc46a'] },
      },
      {
        id: 'lasermelt',
        area: 'Laser melting',
        vehicle: 'skate',
        gravity: 2000,
        jumpScale: 1,
        shooter: 'turret',
        special: 'meteor',
        weather: 'sparks',
        pillar: ['#4a505c', '#6a7280', '#2c3038', '#ff7a1c'],
        wall: { style: 'hazard', colors: ['#4a505c', '#6a7280', '#2c3038', '#ffd23f'] },
      },
    ],
  },
  {
    title: 'MONTAGNA',
    id: 'dolomiti', // si chiamava Dolomiti: l'id resta quello, è nelle statistiche delle partite
    vehicle: 'snow',
    gravity: 2000,
    jumpScale: 1,
    shooter: 'turret',
    special: 'roller',
    weather: 'snow',
    pillar: ['#bfe2ff', '#ffffff', '#7fb0e0', '#5ad1ff'],
    wall: { style: 'ice', colors: ['#a8d8ff', '#e6f6ff', '#6aa8e0', '#ffffff'] },
  },
  {
    title: 'SPAZIO',
    id: 'space',
    vehicle: 'jet',
    gravity: 1400,
    jumpScale: 0.84,
    shooter: 'drone',
    special: 'meteor',
    weather: null,
    pillar: ['#5a6478', '#8a93a6', '#3a404c', '#4ef0ff'],
    wall: { style: 'rock', colors: ['#7a6a8e', '#9a8aae', '#4a3f5a', '#4ef0ff'] },
  },
];

// Gli scenari che si giocano davvero, uno per voce: location = titolo, area = sottotitolo (o null).
export const ZONES = SCENARIOS.flatMap(({ title, areas, ...main }) => (areas
  ? areas.map((zone) => ({ ...main, ...zone, location: title, length: ZONE_LENGTH }))
  : [{ ...main, location: title, area: null, length: ZONE_LENGTH }]));

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Un "giro": tutti gli scenari una volta, in ordine casuale.
// Il primo scenario del giro nuovo non è mai quello appena finito.
// Restituisce gli indici in ZONES.
export function buildRoute(avoidIndex = null) {
  const order = shuffle(ZONES.map((_, index) => index));
  if (order.length > 1 && order[0] === avoidIndex) {
    const k = 1 + Math.floor(Math.random() * (order.length - 1));
    [order[0], order[k]] = [order[k], order[0]];
  }
  return order;
}
