// Icona della card di Ayo Royale nella Home, in pixel art: Ayo col pallone infuocato tra i cespugli e la nube.
import { makeSheet } from '../../pixel.js';

export function createRoyaleTextures(scene) {
  makeSheet(scene, 'royale:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 36, '#7cc45a');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#70b850');
    // nube di lacca ai bordi
    for (const [x, y, r] of [[1, 3, 5], [9, 0, 4], [17, 0, 4], [26, 0, 5], [35, 5, 5], [35, 14, 4], [0, 12, 4]]) p.circle(x, y, r, '#c86ad8');
    for (const [x, y, r] of [[0, 2, 3], [26, 0, 3], [35, 4, 3]]) p.circle(x, y, r, '#eaa8f4');
    // muro azzurro
    for (let i = 0; i < 3; i++) p.rect(24, 9 + i * 7, 8, 7, '#2a7fc0').rect(24, 9 + i * 7, 7, 5, '#5ac8f0').rect(25, 10 + i * 7, 4, 1, '#c8f0ff');
    // Ayo
    p.ellipse(13, 27, 8, 3, '#3fc8ff').ellipse(13, 27, 6, 2, '#4a8a3a');
    p.rect(9, 19, 8, 7, '#f4f4f4').rect(10, 25, 2, 3, '#1a1c2c').rect(14, 25, 2, 3, '#1a1c2c');
    p.rect(9, 11, 8, 8, '#f1c9a5').rect(8, 9, 10, 4, '#3a2a1a').rect(8, 12, 2, 5, '#3a2a1a').px(12, 15, '#1a1c2c').px(15, 15, '#1a1c2c');
    p.rect(17, 20, 3, 2, '#f1c9a5');
    // pallone infuocato
    p.circle(22, 19, 4, '#ff7a1a').circle(22, 19, 2, '#ffd23f').px(18, 17, '#ff7a1a').px(17, 19, '#ffd23f');
    // cespugli
    for (let i = 0; i < 9; i++) p.poly([[i * 4, 36], [i * 4 + 2, 28 + (i % 3)], [i * 4 + 4, 36]], i % 2 ? '#2f8a3a' : '#3fa548');
  });
}
