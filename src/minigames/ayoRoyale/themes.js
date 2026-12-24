// Ayo Battle: l'ambiente della mappa. A ogni partita se ne pesca uno a caso e i suoi colori si spostano un po'
// (`shift`, gradi di tinta): due partite nello stesso ambiente non sono mai uguali. "Ayoverse" ha i colori del
// tutto a caso.
// `name` è la seconda parte del titolo della mappa, dopo la disposizione: "Laghetti" + "di neve delle Dolomiti".
//
// Colori come [tinta 0-360, saturazione 0-100, luminosità 0-100].
// - ground / ground2: le caselle del pavimento, a scacchi
// - walls: due tipi di muro, [forma, colore]; forme in WALL_SHAPES di arena.js
// - bush: [forma, colore]; water: colore dell'acqua (o della lava...); cloud: la nube che stringe la mappa
// - court: colore dei campi da pallavolo dipinti a terra (solo nel campetto)
// - specks: macchioline del pavimento; light: colore del sole, del cielo e forza della luce
const THEMES = [
  {
    id: 'meadow', name: 'negli orti di Pescarola', shift: 14,
    ground: [92, 48, 56], ground2: [92, 48, 52], specks: ['flower', [50, 95, 70]],
    walls: [['block', [28, 48, 62]], ['rock', [215, 12, 62]]], bush: ['grass', [128, 58, 36]], water: [198, 80, 56],
    cloud: [310, 70, 66], light: { sun: '#fff2d6', sky: '#dff0ff', floor: '#7a9a55', power: 2.5 },
  },
  {
    id: 'desert', name: 'nel deserto di Tunisi', shift: 10,
    ground: [38, 62, 68], ground2: [36, 58, 63], specks: ['stone', [28, 40, 50]],
    walls: [['block', [18, 58, 55]], ['cactus', [130, 45, 40]]], bush: ['grass', [62, 55, 42]], water: [184, 70, 50],
    cloud: [285, 60, 62], light: { sun: '#ffe2b0', sky: '#ffe9cf', floor: '#b08a55', power: 2.7 },
  },
  {
    id: 'snow', name: 'di neve delle Dolomiti', shift: 16,
    ground: [215, 30, 74], ground2: [215, 32, 69], specks: ['stone', [210, 35, 88]],
    walls: [['block', [192, 72, 62]], ['rock', [220, 22, 80]]], bush: ['grass', [225, 45, 93]], water: [205, 75, 45],
    cloud: [322, 70, 66], light: { sun: '#fff6ea', sky: '#d6e8ff', floor: '#8ea6c8', power: 2.2 },
  },
  {
    id: 'neon', name: 'al neon della New Ancorvis', shift: 40,
    ground: [246, 32, 26], ground2: [246, 32, 22], specks: ['line', [300, 90, 62]],
    walls: [['block', [286, 72, 56]], ['crystal', [186, 90, 56]]], bush: ['round', [165, 75, 42]], water: [190, 95, 50],
    cloud: [335, 90, 62], light: { sun: '#d9d0ff', sky: '#a9a0ff', floor: '#5a3a8a', power: 2.3 },
  },
  {
    id: 'lava', name: 'di lava nella fine del mondo', shift: 8,
    ground: [14, 14, 30], ground2: [14, 14, 26], specks: ['line', [18, 95, 52]],
    walls: [['rock', [12, 16, 44]], ['crystal', [32, 92, 56]]], bush: ['round', [350, 52, 34]], water: [18, 98, 54], glow: true,
    cloud: [270, 55, 60], light: { sun: '#ffd0a0', sky: '#ffb090', floor: '#803018', power: 2.6 },
  },
  {
    id: 'autumn', name: "d'autunno in Via Agucchi", shift: 12,
    ground: [48, 42, 52], ground2: [46, 42, 48], specks: ['flower', [18, 85, 58]],
    walls: [['barrel', [24, 52, 48]], ['rock', [30, 12, 56]]], bush: ['round', [20, 78, 50]], water: [200, 45, 45],
    cloud: [300, 45, 62], light: { sun: '#ffdca8', sky: '#ffeeda', floor: '#96703c', power: 2.5 },
  },
  {
    id: 'reef', name: 'sotto al mare in Riviera', shift: 18,
    ground: [188, 48, 58], ground2: [188, 48, 53], specks: ['stone', [45, 60, 76]],
    walls: [['rock', [345, 55, 62]], ['barrel', [30, 45, 46]]], bush: ['grass', [150, 62, 36]], water: [225, 70, 38],
    cloud: [262, 60, 60], light: { sun: '#e0fff8', sky: '#b8f0ff', floor: '#3a8a90', power: 2.3 },
  },
  {
    id: 'volley', name: 'al campetto di Pallavolo', shift: 6,
    ground: [212, 44, 47], ground2: [212, 44, 43], specks: ['none'], court: [20, 72, 60],
    walls: [['block', [46, 88, 58]], ['ball', [0, 0, 96]]], bush: ['grass', [112, 55, 38]], water: [190, 85, 58],
    cloud: [300, 65, 64], light: { sun: '#fff4dc', sky: '#e2f0ff', floor: '#a06a4a', power: 2.4 },
  },
  { id: 'ayoverse', name: 'beyond the Ayoverse', random: true },
];

// "Ayoverse": tinte a caso ma ben distanti tra loro, così muri, cespugli e pavimento non si confondono.
function randomTheme(r) {
  const h = r.range(0, 360);
  const step = r.pick([120, 100, 140]);
  const dark = r() < 0.4;
  return {
    id: 'ayoverse', name: 'beyond the Ayoverse', shift: 0,
    ground: [h, r.range(35, 70), dark ? 28 : 68], ground2: [h, r.range(35, 70), dark ? 24 : 63],
    specks: [r.pick(['flower', 'stone', 'line']), [h + 180, 85, 65]],
    walls: [[r.pick(['block', 'candy', 'barrel']), [h + step, 70, 60]], [r.pick(['crystal', 'rock', 'cactus']), [h + step + 40, 65, 58]]],
    bush: [r.pick(['grass', 'round']), [h - step, 62, dark ? 48 : 38]], water: [h + 180, 85, 48],
    cloud: [h + 60, 65, 62], light: { sun: '#ffffff', sky: '#eef0ff', floor: '#808090', power: 2.4 },
  };
}

export const css = ([h, s, l], dl = 0, ds = 0) => `hsl(${((h % 360) + 360) % 360}, ${Math.max(0, Math.min(100, s + ds))}%, ${Math.max(0, Math.min(100, l + dl))}%)`;

// L'ambiente della partita, coi colori già spostati a caso.
export function pickTheme(r) {
  let theme = r.pick(THEMES);
  if (theme.random) theme = randomTheme(r);
  const by = () => r.range(-theme.shift, theme.shift);
  const move = ([h, s, l], d) => [h + d, s, l];
  const floor = by();
  return {
    ...theme,
    ground: move(theme.ground, floor),
    ground2: move(theme.ground2, floor),
    specks: [theme.specks[0], theme.specks[1] && move(theme.specks[1], by())],
    walls: theme.walls.map(([shape, c]) => [shape, move(c, by())]),
    bush: [theme.bush[0], move(theme.bush[1], by())],
    water: move(theme.water, by()),
    court: theme.court && move(theme.court, by()),
  };
}
