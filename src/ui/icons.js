// Piccole icone pixel art disegnate nel codice (nessun file da caricare).
// Ogni carattere è un pixel: '.' è trasparente, gli altri si leggono dalla palette.
// Si possono sostituire in futuro con PNG in assets/ui/.

import { COLORS } from '../config.js';

const ICONS = {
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
