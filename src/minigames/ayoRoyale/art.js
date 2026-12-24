// Icona della card di Ayo Battle nella pagina Minigiochi, in pixel art: un Cubo Potenza infuocato che piomba
// nell'arena, con una cassa e la nube di lacca che si chiude. Senza persone (richiesta dell'autore).
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';

export function createRoyaleTextures(scene) {
  makeSheet(scene, 'royale:icon', 36, 36, 1, (p) => {
    // prato a scacchi, come l'arena
    p.rect(0, 0, 36, 36, '#6cb84e');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#5fa945');
    // nube di lacca che si chiude dai bordi: ombra, colore, luce
    const cloud = [[36, 1, 5], [28, -1, 5], [36, 10, 4], [37, 18, 4], [19, -2, 4], [-1, 14, 4], [-2, 21, 3]];
    for (const [x, y, r] of cloud) p.disc(x, y + 1, r, '#7a35a0');
    for (const [x, y, r] of cloud) p.disc(x, y, r, '#c86ad8');
    for (const [x, y, r] of cloud) p.disc(x, y - 1, r - 2, '#eaa8f4');
    // cassa con la stella
    p.rect(1, 22, 13, 13, OUT).rect(2, 23, 11, 11, '#8a5228').rect(3, 24, 9, 9, '#c98a45').rect(3, 24, 9, 1, '#e8b06a');
    p.rect(7, 25, 1, 2, '#ffd23f').rect(4, 27, 7, 1, '#ffd23f').rect(5, 28, 5, 2, '#ffd23f').rect(5, 30, 2, 1, '#ffd23f').rect(8, 30, 2, 1, '#ffd23f').px(4, 31, '#ffd23f').px(10, 31, '#ffd23f').rect(6, 26, 3, 1, '#ffd23f');
    // ombra del cubo a terra
    p.rect(17, 31, 13, 3, '#3d7a34').rect(15, 32, 17, 1, '#3d7a34');
    // scia di fuoco dall'alto a sinistra
    p.poly([[1, 1], [14, 5], [12, 2], [26, 10], [31, 20], [22, 30], [12, 24], [5, 14], [9, 15]], '#d8301c');
    p.poly([[5, 5], [15, 9], [25, 12], [28, 20], [21, 28], [14, 22], [9, 12], [12, 14]], '#ff7a1a');
    p.poly([[10, 9], [18, 11], [25, 14], [16, 23], [12, 14]], '#ffd23f');
    // Cubo Potenza: la gemma viola a otto facce che si raccoglie nel gioco (buildCubes in arena.js)
    p.polyOutlined([[23, 10], [33, 21], [23, 32], [13, 21]], '#5a1fb0', OUT);
    p.poly([[23, 10], [20, 23], [13, 21]], '#d9a8ff');
    p.poly([[23, 10], [33, 21], [20, 23]], '#b45cff');
    p.poly([[13, 21], [20, 23], [23, 32]], '#8a3fe0');
    p.line(22, 12, 20, 22, '#f4e4ff').line(14, 21, 20, 23, '#f4e4ff').line(20, 23, 32, 21, '#d9a8ff').line(20, 23, 22, 30, '#a86aff');
    p.rect(18, 17, 1, 3, '#ffffff').rect(17, 18, 3, 1, '#ffffff');
    // scintille
    p.px(3, 9, '#ffd23f').px(17, 2, '#ffd23f').px(33, 25, '#ff7a1a').px(31, 28, '#ffd23f').px(15, 32, '#ff7a1a');
  });
}
