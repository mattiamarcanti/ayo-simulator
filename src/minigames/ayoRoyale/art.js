// Icone delle modalità (makeSheet le disegna una volta sola) e dei potenziamenti della Doppia Sopravvivenza.
// Icona della card di Ayo Battle nella pagina Minigiochi, in pixel art: un Cubo Potenza infuocato che piomba
// nell'arena, con una cassa e la nube di lacca che si chiude. Senza persone (richiesta dell'autore).
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';

export const UPGRADE_FRAME = 16;

// Un disegno per potenziamento, nell'ordine di `icon` in upgrades.js (16 × 16).
const UPGRADE_ART = [
  // pugno di fuoco: danni
  (p) => p.poly([[8, 0], [14, 7], [13, 13], [8, 15], [3, 13], [2, 7]], '#e0401a').poly([[8, 4], [12, 9], [8, 14], [4, 9]], '#ff9a3a').disc(8, 10, 2, '#fff3b0'),
  // cuore: vita
  (p) => p.disc(5, 5, 3, '#ff4a6a').disc(10, 5, 3, '#ff4a6a').poly([[1, 6], [15, 6], [8, 14]], '#ff4a6a').rect(4, 4, 2, 2, '#ffc0cc'),
  // tre colpi: ricarica
  (p) => [2, 7, 12].forEach((x) => p.rect(x, 5, 3, 9, '#ffc425').rect(x, 3, 3, 2, '#ff7a1a').px(x + 1, 2, '#ff7a1a').rect(x, 12, 3, 2, '#a8740c')),
  // stella: Super
  (p) => p.poly([[8, 0], [10.4, 5.6], [16, 6], [11.6, 9.8], [13, 15.4], [8, 12.4], [3, 15.4], [4.4, 9.8], [0, 6], [5.6, 5.6]], '#ffd23f').rect(7, 5, 2, 3, '#fff3b0'),
  // scarpa: velocità
  (p) => p.rect(5, 3, 5, 7, '#5a9aff').rect(5, 8, 10, 4, '#5a9aff').rect(4, 12, 12, 2, '#f4f4f4').rect(10, 8, 2, 1, '#f4f4f4').rect(0, 5, 3, 1, '#f4f4f4').rect(1, 8, 3, 1, '#f4f4f4').rect(0, 11, 3, 1, '#f4f4f4'),
  // mirino: distanza
  (p) => p.ring(8, 8, 5, 6, '#ff6a75').rect(7, 0, 2, 5, '#f4f4f4').rect(7, 11, 2, 5, '#f4f4f4').rect(0, 7, 5, 2, '#f4f4f4').rect(11, 7, 5, 2, '#f4f4f4').rect(7, 7, 2, 2, '#ff6a75'),
  // croce con la freccia in su: recupero
  (p) => p.rect(6, 2, 4, 12, '#4fdf6a').rect(2, 6, 12, 4, '#4fdf6a').rect(7, 3, 1, 4, '#d0ffd8').rect(3, 7, 4, 1, '#d0ffd8'),
  // goccia: ruba vita
  (p) => p.poly([[8, 0], [13, 9], [8, 11], [3, 9]], '#c0203a').disc(8, 10, 5, '#c0203a').rect(5, 9, 2, 3, '#ff8a9a'),
  // cassetta del pronto soccorso: rianimazione
  (p) => p.rect(5, 2, 6, 2, '#94b0c2').rect(1, 4, 14, 10, '#f4f4f4').rect(1, 12, 14, 2, '#c8d4e0').rect(7, 5, 2, 7, '#e0302f').rect(4, 8, 8, 2, '#e0302f'),
  // tartare di salmone
  (p) => p.rect(1, 11, 14, 3, '#dfe6f0').rect(3, 14, 10, 1, '#94b0c2').rect(4, 5, 8, 6, '#ff8a5a').rect(5, 6, 1, 1, '#ffd0b0').rect(8, 8, 1, 1, '#ffd0b0').rect(10, 6, 1, 1, '#ffd0b0').rect(6, 3, 4, 2, '#7ad04a').px(8, 2, '#7ad04a'),
];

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
  // Doppia Sopravvivenza: il Robottone col martello che esce dalla nube, tra due cerchi (Ayo azzurro, compagno verde)
  makeSheet(scene, 'royale:double', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 36, '#6cb84e');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#5fa945');
    const cloud = [[0, 1, 5], [9, -1, 5], [19, 0, 4], [28, -1, 5], [36, 2, 5], [37, 12, 3], [-1, 11, 3]];
    for (const [x, y, r] of cloud) p.disc(x, y + 1, r, '#7a35a0');
    for (const [x, y, r] of cloud) p.disc(x, y, r, '#c86ad8');
    for (const [x, y, r] of cloud) p.disc(x, y - 1, r - 2, '#eaa8f4');
    // robot: gambe, busto, cabina, braccio con la pinza
    p.rect(10, 27, 18, 2, '#3d7a34');
    for (const x of [12, 20]) p.rect(x - 1, 19, 6, 9, OUT).rect(x, 20, 4, 5, '#ffc425').rect(x - 1, 25, 6, 3, '#3a4358');
    p.rect(9, 8, 19, 13, OUT).rect(10, 9, 17, 11, '#2f6fd6').rect(10, 9, 17, 2, '#cfd9e8').rect(10, 9, 3, 11, '#5a9aff');
    for (let i = 0; i < 6; i++) p.rect(12 + i * 2, 12, 2, 2, i % 2 ? OUT : '#ffc425');
    p.rect(13, 16, 3, 3, '#fff3b0').rect(21, 16, 3, 3, '#fff3b0');
    p.rect(5, 10, 5, 10, OUT).rect(6, 11, 3, 5, '#ffc425').rect(6, 16, 3, 3, '#8b98ae');
    // martello elettrico alzato
    p.rect(27, 10, 5, 5, OUT).rect(28, 11, 3, 3, '#ffc425').rect(30, 7, 2, 9, '#9a6232');
    p.rect(24, 1, 12, 8, OUT).rect(25, 2, 10, 6, '#5b687f').rect(25, 2, 2, 6, '#cfd9e8').rect(33, 2, 2, 6, '#cfd9e8').rect(29, 2, 2, 6, '#35d6ff');
    // i due eroi, come i loro cerchi nel gioco
    for (const [x, color, light] of [[8, '#3fc8ff', '#d0f2ff'], [28, '#4fdf6a', '#d8ffe0']]) {
      p.ellipse(x, 33, 6, 2, color).disc(x, 29, 3, OUT).disc(x, 29, 2, color).rect(x - 1, 27, 1, 2, light);
    }
  });
  // Battaglia a Squadre: il castello rosso in alto e quello blu in basso, con le torri e i colpi che si incrociano
  makeSheet(scene, 'royale:teams', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 36, '#6cb84e');
    for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#5fa945');
    // castello: mura coi merli, due torri col tetto e il portone
    const castle = (y, color, dark, light) => {
      p.rect(5, y + 5, 26, 9, OUT).rect(6, y + 6, 24, 7, '#c9ced9').rect(6, y + 11, 24, 2, '#a3aabb');
      for (let i = 0; i < 6; i++) p.rect(6 + i * 4, y + 3, 3, 4, OUT).rect(7 + i * 4, y + 4, 2, 3, '#e4e8f0');
      for (const x of [3, 26]) p.rect(x, y + 3, 7, 11, OUT).rect(x + 1, y + 4, 5, 9, '#dfe3ec').rect(x + 1, y + 4, 1, 9, '#ffffff').rect(x + 3, y + 8, 1, 3, OUT).poly([[x + 3, y - 3], [x + 7, y + 3], [x - 1, y + 3]], OUT).poly([[x + 3, y - 1], [x + 5, y + 2], [x + 1, y + 2]], color).px(x + 2, y + 1, light);
      p.rect(14, y + 1, 8, 13, OUT).rect(15, y + 2, 6, 11, color).rect(15, y + 2, 2, 11, light).rect(16, y + 8, 4, 5, OUT).rect(17, y + 9, 2, 4, dark).rect(16, y + 4, 4, 2, '#ffd23f');
    };
    castle(1, '#ff4a4a', '#a8232c', '#ff9a9a');
    castle(22, '#3f8cff', '#1f4fae', '#a0c8ff');
    // colpi: dal basso azzurri, dall'alto rossi, e lo scontro in mezzo
    for (const [x, y] of [[8, 21], [11, 20]]) p.disc(x, y, 1, '#d0f2ff');
    for (const [x, y] of [[27, 15], [24, 16]]) p.disc(x, y, 1, '#ffd0d0');
    p.poly([[18, 13], [20, 16], [25, 15], [22, 18], [25, 21], [20, 20], [18, 23], [16, 20], [11, 21], [14, 18], [11, 15], [16, 16]], '#ff7a1a').disc(18, 18, 3, '#ffd23f').disc(18, 18, 1, '#ffffff');
  });
  makeSheet(scene, 'royale:upgrades', UPGRADE_FRAME, UPGRADE_FRAME, UPGRADE_ART.length, (p, i) => UPGRADE_ART[i](p));
}
