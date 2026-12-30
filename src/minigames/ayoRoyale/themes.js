// Ayo Battle: gli scenari. Sono gli stessi di Super Ayo World (richiesta dell'autore): uno per ogni scenario che si gioca là
// (superAyoWorld/zones.js), con lo stesso id. Il nome (`name`) dice anche il luogo, se no non si capisce dov'è:
// "Centro Sportivo della Pescarola", non "Centro Sportivo" (nomi scelti dall'autore). A ogni partita se ne pesca uno a caso;
// "Beyond the AyoVerse" mescola muri, pavimenti e colori di tutti gli altri.
// Il titolo della mappa è la disposizione ("Labirinto", map.js) e sotto lo scenario.
//
// Uno scenario nuovo in Super Ayo World va aggiunto anche qui.
//
// Colori come [tinta 0-360, saturazione 0-100, luminosità 0-100].
// - ground / ground2: i due colori del pavimento; floor: che disegno ha (floors.js); line: il colore delle righe e dei dettagli
// - walls: due tipi di muro, [forma, colore delle schegge quando si rompe]; forme in props.js, coi loro colori
// - bush: [forma, colore]; water: colore dell'acqua (o dell'acido, del liquido delle macchine...); cloud: la nube che stringe la mappa
// - glow: l'acqua fa luce; stars: al posto dell'acqua c'è il vuoto con le stelle
// - weather: pioggia, neve... (arena.js, WEATHER); light: colore del sole, del cielo e forza della luce
// - tint: colore dato a muri e cespugli (solo in Beyond the AyoVerse: gli altri hanno i loro)
const THEMES = [
  {
    id: 'pescarola', name: 'Via Agucchi in Pescarola', floor: 'asphalt', line: [45, 80, 66],
    ground: [228, 10, 45], ground2: [228, 10, 42], walls: [['garage', [218, 12, 60]], ['bin', [150, 48, 36]]],
    bush: ['hedge', [122, 38, 36]], water: [212, 34, 46], cloud: [322, 75, 64], weather: 'rain',
    light: { sun: '#ffe9d8', sky: '#cfd4f4', floor: '#6a6480', power: 2.1 },
  },
  {
    id: 'sport', name: 'Centro Sportivo della Pescarola', floor: 'courts', line: [212, 58, 48],
    ground: [8, 50, 48], ground2: [8, 50, 45], walls: [['bleacher', [212, 62, 52]], ['ball', [0, 0, 96]]],
    bush: ['grass', [112, 52, 38]], water: [196, 80, 58], cloud: [285, 60, 64],
    light: { sun: '#fff4dc', sky: '#e2f0ff', floor: '#a06a4a', power: 2.4 },
  },
  {
    id: 'bologna', name: 'Centro storico di Bologna', floor: 'cobbles', line: [36, 40, 76],
    ground: [20, 22, 56], ground2: [18, 20, 52], walls: [['portico', [18, 62, 54]], ['parmigiano', [42, 75, 60]]],
    bush: ['geranium', [122, 42, 34]], water: [164, 34, 42], cloud: [295, 55, 62],
    light: { sun: '#ffe2b8', sky: '#ffeedd', floor: '#a06a4a', power: 2.5 },
  },
  {
    id: 'colli', name: 'Colli bolognesi', floor: 'meadow', line: [30, 46, 46],
    ground: [92, 42, 52], ground2: [90, 42, 48], walls: [['hay', [44, 72, 58]], ['cask', [24, 50, 42]]],
    bush: ['vine', [100, 45, 34]], water: [200, 60, 54], cloud: [305, 60, 64],
    light: { sun: '#fff0cc', sky: '#e4f2ff', floor: '#7a9a55', power: 2.6 },
  },
  {
    id: 'medina', name: 'Città di Tunisi', floor: 'zellige', line: [217, 66, 51],
    ground: [34, 50, 72], ground2: [32, 46, 67], walls: [['medina', [40, 30, 92]], ['jar', [16, 60, 48]]],
    bush: ['bougainvillea', [324, 70, 54]], water: [188, 72, 48], cloud: [262, 58, 62],
    light: { sun: '#fff2d2', sky: '#e6f4ff', floor: '#b08a65', power: 2.4 },
  },
  {
    id: 'sea', name: 'Mare della Tunisia', floor: 'shore', line: [184, 60, 62],
    ground: [42, 58, 72], ground2: [41, 55, 69], walls: [['cabin', [205, 62, 62]], ['umbrella', [355, 75, 58]]],
    bush: ['palms', [128, 44, 38]], water: [192, 82, 44], cloud: [280, 58, 64],
    light: { sun: '#fff2d0', sky: '#d8f4ff', floor: '#b09a65', power: 2.5 },
  },
  {
    id: 'desert', name: 'Deserto della Tunisia', floor: 'dunes', line: [32, 52, 54],
    ground: [38, 66, 66], ground2: [36, 62, 62], walls: [['sandstone', [28, 56, 56]], ['cactus', [130, 45, 40]]],
    bush: ['grass', [74, 44, 36]], water: [176, 62, 46], cloud: [285, 60, 62], weather: 'dust',
    light: { sun: '#ffe2b0', sky: '#ffe9cf', floor: '#b08a55', power: 2.7 },
  },
  {
    id: 'roman', name: 'Resti romani', floor: 'mosaic', line: [10, 60, 42],
    ground: [38, 34, 60], ground2: [36, 32, 56], walls: [['ruin', [14, 50, 45]], ['column', [40, 36, 76]]],
    bush: ['hedge', [98, 32, 32]], water: [186, 48, 30], cloud: [278, 50, 58], weather: 'dust',
    light: { sun: '#ffcf96', sky: '#d8b898', floor: '#5a4030', power: 2.3 },
  },
  {
    id: 'metro', name: 'Metropolitana', floor: 'platform', line: [48, 95, 60],
    ground: [240, 7, 58], ground2: [240, 7, 55], walls: [['tiles', [60, 12, 88]], ['turnstile', [44, 90, 56]]],
    bush: ['planter', [132, 42, 38]], water: [224, 36, 24], cloud: [335, 70, 62],
    light: { sun: '#f4f6ff', sky: '#dfe6ff', floor: '#606078', power: 2.0 },
  },
  {
    id: 'sewer', name: 'Fognature', floor: 'wet', line: [84, 60, 46],
    ground: [118, 14, 38], ground2: [118, 15, 35], walls: [['mossy', [112, 22, 38]], ['pipe', [22, 42, 42]]],
    bush: ['algae', [92, 58, 40]], water: [84, 72, 46], glow: true, cloud: [290, 48, 58], weather: 'drips',
    light: { sun: '#e4ffd0', sky: '#b8dcb0', floor: '#304a34', power: 2.1 },
  },
  {
    id: 'production', name: 'Produzione della New Ancorvis', floor: 'lab', line: [212, 74, 52],
    ground: [214, 24, 66], ground2: [214, 24, 62], walls: [['cabinet', [212, 28, 86]], ['tooth', [44, 30, 90]]],
    bush: ['bristles', [200, 70, 56]], water: [196, 84, 54], cloud: [322, 62, 64],
    light: { sun: '#ffffff', sky: '#eaf4ff', floor: '#8a9ab0', power: 1.9 },
  },
  {
    id: 'testing', name: 'Collaudo della New Ancorvis', floor: 'lab', line: [146, 60, 46],
    ground: [156, 14, 70], ground2: [156, 15, 66], walls: [['hazard', [146, 60, 48]], ['denture', [350, 62, 62]]],
    bush: ['bristles', [146, 56, 46]], water: [168, 64, 48], cloud: [300, 56, 64],
    light: { sun: '#ffffff', sky: '#eafff4', floor: '#88a094', power: 1.9 },
  },
  {
    id: 'lasermelt', name: 'Laser melting della New Ancorvis', floor: 'factory', line: [350, 96, 52],
    ground: [214, 10, 64], ground2: [214, 10, 60], walls: [['laser', [214, 14, 84]], ['robot', [46, 90, 54]]],
    bush: ['curtain', [156, 64, 38]], water: [190, 82, 50], cloud: [268, 58, 62],
    light: { sun: '#ffffff', sky: '#e8eeff', floor: '#8088a0', power: 1.95 },
  },
  {
    id: 'dolomiti', name: 'Montagna', floor: 'snow', line: [208, 55, 84],
    ground: [212, 34, 78], ground2: [212, 36, 74], walls: [['ice', [200, 75, 74]], ['pine', [150, 36, 34]]],
    bush: ['frosted', [162, 32, 40]], water: [202, 72, 48], cloud: [322, 66, 66], weather: 'snow',
    light: { sun: '#fff6ea', sky: '#d6e8ff', floor: '#8ea6c8', power: 2.0 },
  },
  {
    id: 'space', name: 'Spazio', floor: 'moon', line: [186, 90, 62],
    ground: [262, 12, 46], ground2: [262, 13, 43], walls: [['module', [218, 14, 62]], ['crystals', [186, 90, 62]]],
    bush: ['alien', [286, 56, 52]], water: [250, 60, 12], stars: true, cloud: [318, 80, 60],
    light: { sun: '#ffffff', sky: '#b8b4f0', floor: '#3a2e5a', power: 2.5 },
  },
  { id: 'ayoverse', name: 'Beyond the AyoVerse', random: true },
];

// Tutto a caso, ma con tinte ben distanti tra loro: così muri, cespugli e pavimento non si confondono.
function randomTheme(r, theme) {
  const others = THEMES.filter((t) => !t.random);
  const any = (key) => r.pick(others)[key];
  const h = r.range(0, 360);
  const step = r.pick([120, 100, 140]);
  const dark = r() < 0.4;
  const s = r.range(30, 60);
  const l = dark ? 34 : 64;
  const [a, b] = [any('walls')[0][0], any('walls')[1][0]];
  return {
    ...theme, floor: any('floor'), line: [h + 180, 80, 62],
    ground: [h, s, l], ground2: [h, s, l - 4],
    walls: [[a, [h + step, 70, 60]], [b, [h + step + 40, 65, 58]]],
    bush: [any('bush')[0], [h - step, 60, dark ? 52 : 42]], water: [h + 180, 85, 48], stars: r() < 0.3,
    cloud: [h + 60, 65, 62], weather: r.pick(['confetti', 'confetti', 'snow', 'sparks']), tint: { walls: [[h + step, 75, 80], [h + step + 40, 75, 80]], bush: [h - step, 65, 78] },
    light: { sun: '#ffffff', sky: '#eef0ff', floor: '#808090', power: 2.3 },
  };
}

export const css = ([h, s, l], dl = 0, ds = 0) => `hsl(${((h % 360) + 360) % 360}, ${Math.max(0, Math.min(100, s + ds))}%, ${Math.max(0, Math.min(100, l + dl))}%)`;

// Lo scenario della partita. `id`: uno preciso (per provarlo).
export function pickTheme(r, id = null) {
  const theme = THEMES.find((t) => t.id === id) ?? r.pick(THEMES);
  return theme.random ? randomTheme(r, theme) : theme;
}
