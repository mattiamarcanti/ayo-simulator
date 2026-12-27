// Piccole icone pixel art disegnate nel codice (nessun file da caricare).
// Ogni carattere è un pixel: '.' è trasparente, gli altri si leggono dalla palette.
// Si possono sostituire in futuro con PNG in assets/ui/.

import { COLORS } from '../config.js';

const ICONS = {
  // lucchetto dei personaggi non ancora sbloccati (sezione Personaggi)
  lock: {
    palette: { 1: COLORS.ink, 2: COLORS.gold, 3: COLORS.orange, 4: COLORS.mist },
    data: [
      '..444..',
      '.4...4.',
      '.4...4.',
      '1111111',
      '1222221',
      '1221221',
      '1221231',
      '1233331',
      '1111111',
    ],
  },
  coin: {
    palette: { 1: COLORS.ink, 2: COLORS.gold, 3: COLORS.orange, 4: COLORS.white },
    data: [
      '..111111..',
      '.12222221.',
      '1224222231',
      '1242222231',
      '1242222231',
      '1242222231',
      '1222222231',
      '1222222331',
      '.13333331.',
      '..111111..',
    ],
  },
  // classifica: il podio con la stella sopra al primo
  podium: {
    palette: { 1: COLORS.ink, 2: COLORS.gold, 3: COLORS.orange, 4: COLORS.mist },
    data: [
      '.......2.......',
      '.....22222.....',
      '......222......',
      '......2.2......',
      '...............',
      '.....11111.....',
      '.....12221.....',
      '.111112221.....',
      '.144412221.....',
      '.1444122211111.',
      '.1444122213331.',
      '.1444122213331.',
      '.1111111111111.',
    ],
  },
  shop: {
    palette: { 1: COLORS.ink, 2: COLORS.orange, 3: COLORS.red, 5: COLORS.gold },
    data: [
      '....5555....',
      '...5....5...',
      '...5....5...',
      '.1111111111.',
      '.1222222231.',
      '.1222222231.',
      '.1222222231.',
      '.1222222231.',
      '.1222222231.',
      '.1222222231.',
      '.1333333331.',
      '.1111111111.',
    ],
  },
  wardrobe: {
    palette: { 1: COLORS.ink, 2: COLORS.white, 3: COLORS.mist },
    data: [
      '..111..111..',
      '.1222112221.',
      '122222222221',
      '122222222221',
      '111222222111',
      '..12222221..',
      '..12222221..',
      '..12222221..',
      '..12222231..',
      '..13333331..',
      '..11111111..',
    ],
  },
  settings: {
    palette: { 2: COLORS.gold, 5: COLORS.mist },
    data: [
      '..222.......',
      '552225555555',
      '..222.......',
      '............',
      '.......222..',
      '555555522255',
      '.......222..',
      '............',
      '....222.....',
      '555522255555',
      '....222.....',
    ],
  },
  pants: {
    palette: { 1: COLORS.ink, 2: COLORS.mist, 3: COLORS.slateLight },
    data: [
      '.1111111111.',
      '.1333333331.',
      '.1222222221.',
      '.1222222221.',
      '.1222112221.',
      '.1222112221.',
      '.1222112221.',
      '.1222112221.',
      '.1222112221.',
      '.1222112221.',
      '.1333113331.',
      '.1111111111.',
    ],
  },
  shoes: {
    palette: { 1: COLORS.ink, 2: COLORS.white, 3: COLORS.red, 4: COLORS.mist },
    data: [
      '.11111......',
      '.13331......',
      '.133311111..',
      '.1222222221.',
      '.12222222221',
      '.11111111111',
      '.14444444441',
      '.11111111111',
    ],
  },
  glasses: {
    palette: { 1: COLORS.ink, 2: COLORS.slateLight, 4: COLORS.white },
    data: [
      '111111111111',
      '142221142221',
      '122221122221',
      '.1111..1111.',
    ],
  },
  phone: {
    palette: { 1: COLORS.ink, 2: '#41a6f6', 3: COLORS.slate },
    data: [
      '..11111111..',
      '..13333331..',
      '..12222221..',
      '..12222221..',
      '..12222221..',
      '..12222221..',
      '..12222221..',
      '..13333331..',
      '..13311331..',
      '..11111111..',
    ],
  },
  hanger: {
    palette: { 1: COLORS.ink, 2: COLORS.gold },
    data: [
      '.....22.....',
      '....2..2....',
      '.......2....',
      '......2.....',
      '.....22.....',
      '....2112....',
      '...211112...',
      '..21111112..',
      '.2111111112.',
      '222222222222',
    ],
  },
  // scheda VARIANTI (Ayo Robot, Baby Ayo)
  robot: {
    palette: { 1: COLORS.ink, 2: COLORS.mist, 3: COLORS.slateLight, 4: '#41a6f6', 5: COLORS.gold },
    data: [
      '.....55.....',
      '.....11.....',
      '.1111111111.',
      '.1222222221.',
      '112442244211',
      '312442244213',
      '112222222211',
      '.1231313231.',
      '.1333333331.',
      '.1111111111.',
    ],
  },
  // scheda SPECIALI (Gatto)
  star: {
    palette: { 1: COLORS.ink, 2: COLORS.gold, 3: COLORS.white, 4: COLORS.orange },
    data: [
      '.....11.....',
      '....1321....',
      '111112211111',
      '132222222241',
      '.1222222241.',
      '..12222241..',
      '..12241241..',
      '.1224..1241.',
      '.141....141.',
      '.11......11.',
    ],
  },
  picture: {
    palette: { 1: COLORS.mist, 2: '#41a6f6', 3: COLORS.white, 4: COLORS.gold, 5: COLORS.grass },
    data: [
      '111111111111',
      '122222222221',
      '122222224421',
      '123322224421',
      '122222222221',
      '122225222221',
      '122255522221',
      '122555552521',
      '155555555551',
      '111111111111',
    ],
  },
  back: {
    palette: { 1: COLORS.ink, 2: COLORS.white },
    data: [
      '....1.....',
      '...121....',
      '..12211111',
      '.122222221',
      '1222222221',
      '.122222221',
      '..12211111',
      '...121....',
      '....1.....',
    ],
  },
  check: {
    palette: { 1: COLORS.ink, 2: COLORS.grass, 3: COLORS.white },
    data: [
      '11111111',
      '12222221',
      '12222231',
      '12222331',
      '13223321',
      '12333221',
      '12232221',
      '11111111',
    ],
  },
  team: {
    palette: { 1: COLORS.ink, 2: COLORS.gold, 4: COLORS.mist },
    data: [
      '..11....11..',
      '.1221..1441.',
      '.1221..1441.',
      '..11....11..',
      '.1111..1111.',
      '122221144441',
      '122221144441',
      '122221144441',
      '122221144441',
      '111111111111',
    ],
  },
  none: {
    palette: { 2: COLORS.slateLight },
    data: [
      '...2222...',
      '.22....22.',
      '.2....222.',
      '2....222.2',
      '2...222..2',
      '2..222...2',
      '2.222....2',
      '.222....2.',
      '.22....22.',
      '...2222...',
    ],
  },
  cloud: {
    palette: { 2: COLORS.white, 3: COLORS.cloudShade },
    data: [
      '......2222..........',
      '....22222222.2222...',
      '..2222222222222222..',
      '.222222222222222222.',
      '22222222222222222222',
      '.333333333333333333.',
    ],
  },
};

export const iconKey = (name) => `icon:${name}`;

export function registerIcons(scene) {
  for (const [name, { palette, data }] of Object.entries(ICONS)) {
    const key = iconKey(name);
    if (!scene.textures.exists(key)) {
      scene.textures.generate(key, { data, palette, pixelWidth: 1 });
    }
  }
}
