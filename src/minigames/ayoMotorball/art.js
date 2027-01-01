// Icona di Ayo Motorball (36 × 36): il pallone che entra in porta e la macchina azzurra che lo ha colpito, col turbo acceso.
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';

export function createMotorballTextures(scene) {
  makeSheet(scene, 'motorball:icon', 36, 36, 1, (p) => {
    // cielo della sera, tribuna piena, prato
    p.rect(0, 0, 36, 36, '#2b3f8e').rect(0, 0, 36, 4, '#22306e');
    p.rect(0, 9, 36, 9, '#3a4468');
    for (let x = 0; x < 36; x++) for (let y = 9; y < 17; y += 2) if ((x * 7 + y * 5) % 4 < 2) p.px(x, y, ['#ff5a5f', '#ffd23f', '#f4f4f4', '#4fa8ff', '#ff9a3a'][(x * 3 + y) % 5]);
    p.rect(0, 17, 36, 2, '#c8202c');
    p.rect(0, 19, 36, 17, '#5fb04a');
    for (let x = 0; x < 36; x += 12) p.rect(x, 19, 6, 17, '#6cc054');
    // porta con la rete
    p.rect(19, 5, 17, 14, '#1f2a55');
    for (let x = 21; x < 36; x += 3) p.rect(x, 6, 1, 13, '#8fa0d8');
    for (let y = 8; y < 19; y += 3) p.rect(19, y, 17, 1, '#8fa0d8');
    p.rect(18, 4, 2, 16, '#ffffff').rect(18, 4, 18, 2, '#ffffff').rect(20, 6, 16, 1, '#ff5a5f');
    // pallone, con la scia
    p.poly([[9, 20], [20, 9], [25, 16]], '#ffb01f').poly([[13, 18], [21, 11], [24, 15]], '#fff3b0');
    p.disc(26, 12, 7, OUT).disc(26, 12, 6, '#f4f6fa').disc(25, 11, 4, '#ffffff');
    p.poly([[26, 9], [29, 11], [28, 14], [24, 14], [23, 11]], OUT);
    p.rect(20, 10, 2, 3, OUT).rect(30, 9, 2, 3, OUT).rect(25, 17, 3, 1, OUT).rect(25, 6, 2, 1, OUT);
    // macchina azzurra di tre quarti
    p.rect(2, 32, 23, 2, '#3d7a34');
    p.poly([[0, 23], [5, 25], [5, 29], [0, 31]], '#ff5a1a').poly([[0, 25], [5, 26], [5, 28], [0, 29]], '#ffd23f');
    p.poly([[4, 23], [8, 21], [17, 21], [24, 25], [25, 30], [4, 30]], OUT);
    p.poly([[5, 24], [8, 22], [17, 22], [23, 26], [24, 29], [5, 29]], '#1c6cf0').rect(6, 24, 15, 1, '#5aa2ff').rect(6, 27, 17, 1, '#ffd23f');
    p.rect(3, 19, 5, 2, OUT).rect(3, 19, 5, 1, '#ffd23f').rect(5, 21, 1, 3, OUT);
    // Ayo al volante: testa coi capelli scuri
    p.rect(10, 15, 7, 7, OUT).rect(11, 18, 5, 4, '#c98a5a').rect(11, 16, 5, 2, '#3a2418').rect(15, 19, 1, 1, OUT);
    p.rect(17, 20, 2, 3, '#bfe6ff').rect(23, 26, 2, 2, '#fff4c8');
    for (const x of [9, 20]) p.disc(x, 30, 3, OUT).disc(x, 30, 1, '#dfe6f0');
  });
}
