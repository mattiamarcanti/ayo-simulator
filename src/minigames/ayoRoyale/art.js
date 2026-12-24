// Icona della card di Ayo Battle nella pagina Minigiochi, in pixel art: il pallone infuocato che piomba
// nell'arena, con una cassa e la nube di lacca che si chiude. Senza persone (richiesta dell'autore).
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';

// Cerchio senza il pixel che sporge in cima e in fondo.
function disc(p, cx, cy, r, color) {
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt((r + 0.4) ** 2 - y * y));
    p.rect(cx - w, cy + y, w * 2 + 1, 1, color);
  }
}

export function createRoyaleTextures(scene) {
  makeSheet(scene, 'royale:icon', 36, 36, 1, (p) => {
    // prato a scacchi, come l'arena
    p.rect(0, 0, 36, 36, '#6cb84e');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#5fa945');
    // nube di lacca che si chiude dai bordi: ombra, colore, luce
    const cloud = [[36, 1, 5], [28, -1, 5], [36, 10, 4], [37, 18, 4], [19, -2, 4], [-1, 14, 4], [-2, 21, 3]];
    for (const [x, y, r] of cloud) disc(p, x, y + 1, r, '#7a35a0');
    for (const [x, y, r] of cloud) disc(p, x, y, r, '#c86ad8');
    for (const [x, y, r] of cloud) disc(p, x, y - 1, r - 2, '#eaa8f4');
    // cassa con la stella
    p.rect(1, 22, 13, 13, OUT).rect(2, 23, 11, 11, '#8a5228').rect(3, 24, 9, 9, '#c98a45').rect(3, 24, 9, 1, '#e8b06a');
    p.rect(7, 25, 1, 2, '#ffd23f').rect(4, 27, 7, 1, '#ffd23f').rect(5, 28, 5, 2, '#ffd23f').rect(5, 30, 2, 1, '#ffd23f').rect(8, 30, 2, 1, '#ffd23f').px(4, 31, '#ffd23f').px(10, 31, '#ffd23f').rect(6, 26, 3, 1, '#ffd23f');
    // ombra del pallone a terra
    p.rect(17, 31, 13, 3, '#3d7a34').rect(15, 32, 17, 1, '#3d7a34');
    // scia di fuoco dall'alto a sinistra
    p.poly([[1, 1], [14, 5], [12, 2], [26, 10], [31, 20], [22, 30], [12, 24], [5, 14], [9, 15]], '#d8301c');
    p.poly([[5, 5], [15, 9], [25, 12], [28, 20], [21, 28], [14, 22], [9, 12], [12, 14]], '#ff7a1a');
    p.poly([[10, 9], [18, 11], [25, 14], [16, 23], [12, 14]], '#ffd23f');
    // pallone da pallavolo giallo e blu
    disc(p, 23, 21, 8, OUT);
    disc(p, 23, 21, 7, '#ffd23f');
    p.poly([[16, 19], [22, 17], [29, 18], [30, 22], [23, 20], [16, 23]], '#2f6fd6');
    p.poly([[18, 26], [23, 24], [28, 26], [24, 28], [21, 28]], '#2f6fd6');
    p.rect(19, 16, 3, 1, '#fff8d0').rect(18, 17, 2, 1, '#fff8d0');
    // scintille
    p.px(3, 9, '#ffd23f').px(17, 2, '#ffd23f').px(33, 25, '#ff7a1a').px(31, 28, '#ffd23f').px(15, 32, '#ff7a1a');
  });
}
