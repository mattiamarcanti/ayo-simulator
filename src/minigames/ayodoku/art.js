// Ayodoku: icona della card nella pagina Minigiochi e le X delle caselle, in pixel art disegnata nel codice.
import { makeSheet, shade } from '../../pixel.js';

const OUT = '#1a1c2c';

// Colori delle zone (uno per Ayo): ben diversi tra loro, anche vicini.
export const REGION_COLORS = [
  '#c0392b', // rosso
  '#2e8b3d', // verde scuro
  '#2f6fd6', // blu
  '#f2c230', // giallo
  '#8e35c4', // viola
  '#f0823a', // arancione
  '#4cc9e0', // celeste
  '#f58ac4', // rosa
  '#8fdc4a', // verde chiaro
  '#7a4a2a', // marrone
  '#23307a', // blu notte
  '#b9bfcc', // grigio
];

// X di una casella: frame 0 bianca (messa dal gioco, sicura), 1 rossa (l'errore che fa perdere),
// 2 grigia (messa dal giocatore).
export function createAyodokuMarks(scene) {
  return makeSheet(scene, 'ayodoku:x', 11, 11, 3, (p, i) => {
    const cross = (dx, dy, color) => {
      for (let k = 0; k < 7; k++) p.rect(2 + k + dx, 2 + k + dy, 1, 1, color).rect(8 - k + dx, 2 + k + dy, 1, 1, color);
    };
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.abs(dx) + Math.abs(dy) < 3) cross(dx, dy, OUT);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) cross(dx, dy, ['#f4f4f4', '#ff4a5a', '#8b93a5'][i]);
  });
}

// Icona 36×36: un pezzo di griglia colorata con qualche X e la casella ancora da scoprire. Senza persone.
export function createAyodokuTextures(scene) {
  makeSheet(scene, 'ayodoku:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 36, OUT);
    const [r, g, b, y, v] = REGION_COLORS;
    const cells = [r, r, g, g, r, y, y, g, b, y, v, v, b, b, b, v];
    cells.forEach((color, i) => {
      const x = 1 + (i % 4) * 9;
      const top = 1 + Math.floor(i / 4) * 9;
      p.rect(x, top, 8, 8, color).rect(x, top, 8, 1, shade(color, 0.35)).rect(x, top + 7, 8, 1, shade(color, -0.3));
    });
    for (const i of [1, 4, 7, 8, 14, 15]) {
      const x = 2 + (i % 4) * 9;
      const top = 2 + Math.floor(i / 4) * 9;
      for (let k = 0; k < 6; k++) p.px(x + k, top + k, '#f4f4f4').px(x + 5 - k, top + k, '#f4f4f4');
    }
    // al centro la casella dorata col punto di domanda
    p.rect(9, 9, 18, 18, OUT).rect(10, 10, 16, 16, '#ffcd75').rect(10, 10, 16, 2, '#fff0c0').rect(10, 24, 16, 2, '#c98a2c');
    p.rect(15, 13, 6, 2, OUT).rect(13, 14, 3, 3, OUT).rect(20, 14, 3, 4, OUT).rect(17, 17, 4, 2, OUT).rect(17, 18, 2, 2, OUT).rect(17, 21, 2, 2, OUT);
  });
}
