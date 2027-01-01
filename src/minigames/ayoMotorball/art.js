// Icona di Ayo Motorball (36 × 36): il pallone infuocato appena colpito dalla macchina azzurra, sul campo dello stadio.
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';

export function createMotorballTextures(scene) {
  makeSheet(scene, 'motorball:icon', 36, 36, 1, (p) => {
    // cielo, tribuna appena accennata, prato a fasce
    p.rect(0, 0, 36, 36, '#3f86e0').rect(0, 5, 36, 6, '#5fa8f0').rect(0, 11, 36, 4, '#90caf9');
    p.rect(0, 14, 36, 6, '#3b3f86').rect(0, 14, 36, 1, '#e8ecff');
    for (let x = 1; x < 36; x += 3) p.px(x, 16, ['#ffd23f', '#ff5a5f', '#ffffff'][x % 9 % 4 % 3]).px(x + 1, 18, ['#ffffff', '#7fc4ff', '#ff5a5f'][(x * 2) % 9 % 4 % 3]);
    p.rect(0, 20, 36, 1, '#ffffff');
    p.rect(0, 21, 36, 15, '#3f9a3e');
    for (let x = -4; x < 36; x += 12) p.poly([[x + 3, 21], [x + 9, 21], [x + 6, 36], [x - 2, 36]], '#52b34a');

    // scia di fuoco del pallone
    p.poly([[1, 17], [15, 1], [27, 6], [20, 22], [10, 20]], '#d8381e');
    p.poly([[5, 15], [16, 3], [26, 7], [19, 20], [12, 18]], '#ff7a1a');
    p.poly([[9, 14], [17, 5], [24, 9], [18, 18]], '#ffd23f');
    p.px(3, 11, '#ff7a1a').px(7, 6, '#ffd23f').px(10, 3, '#ff7a1a').px(1, 14, '#ffd23f');

    // pallone: contorno, tre toni, pezze scure
    p.disc(24, 11, 10, OUT).disc(24, 11, 9, '#9aa9cc').disc(24, 10, 8, '#d5deef').disc(23, 9, 6, '#ffffff');
    p.line(24, 3, 24, 8, '#7d8bb0').line(27, 10, 32, 8, '#7d8bb0').line(26, 14, 29, 18, '#7d8bb0').line(22, 14, 19, 18, '#7d8bb0').line(21, 10, 16, 8, '#7d8bb0');
    p.rect(23, 7, 3, 1, OUT).rect(22, 8, 5, 1, OUT).rect(21, 9, 7, 3, OUT).rect(22, 12, 5, 2, OUT).rect(23, 9, 3, 2, '#454c70');
    p.rect(22, 2, 5, 2, OUT).rect(23, 4, 3, 1, OUT).rect(31, 6, 2, 5, OUT).rect(30, 7, 1, 3, OUT).rect(15, 6, 2, 5, OUT).rect(17, 7, 1, 3, OUT);
    p.rect(28, 17, 3, 2, OUT).rect(18, 17, 3, 2, OUT);

    // fiamma del turbo
    p.poly([[0, 24], [6, 25], [6, 31], [0, 31], [2, 28]], '#2f9dff').poly([[2, 26], [6, 26], [6, 30], [2, 30]], '#bff0ff');

    // macchina di lato: contorno, carrozzeria a tre toni, alettone, vetro
    p.rect(3, 34, 31, 1, '#2c7030');
    p.poly([[5, 24], [10, 23], [13, 19], [21, 19], [25, 24], [32, 26], [34, 29], [34, 33], [5, 33]], OUT);
    p.poly([[6, 25], [24, 25], [31, 27], [33, 29], [33, 32], [6, 32]], '#1f7bff');
    p.rect(6, 25, 18, 1, '#7cc4ff').rect(24, 26, 5, 1, '#7cc4ff').rect(6, 30, 27, 2, '#1450b8').rect(12, 28, 13, 1, '#ffd23f');
    p.poly([[14, 20], [20, 20], [24, 25], [11, 25]], '#bfe6ff').rect(17, 20, 1, 5, OUT).rect(14, 21, 2, 2, '#ffffff');
    p.rect(5, 21, 4, 5, OUT).rect(6, 21, 2, 4, '#1450b8').rect(2, 18, 9, 4, OUT).rect(3, 19, 7, 2, '#ffd23f').rect(3, 19, 7, 1, '#ffe98a').rect(31, 28, 2, 2, '#fff4c8');
    for (const x of [11, 27]) p.disc(x, 31, 4, OUT).disc(x, 31, 2, '#c9d3e6').px(x, 31, '#ffd23f').px(x - 1, 30, '#ffffff');
  });
}
