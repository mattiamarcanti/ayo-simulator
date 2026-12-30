// Icone delle modalità (makeSheet le disegna una volta sola) e dei potenziamenti della Doppia Sopravvivenza.
// Tutto in pixel art e senza persone (richiesta dell'autore).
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

// --- Icone delle modalità (36 × 36). Hanno tutte lo stesso stile: il prato dell'arena, la nube di lacca sui bordi e i Cubi
// Potenza infuocati che piombano a terra. Uno solo nella Sopravvivenza, due insieme nella Doppia Sopravvivenza, uno azzurro
// contro uno rosso nella Battaglia a Squadre (richiesta dell'autore).

// Colori della fiamma, dal bordo al centro.
const FIRE = ['#d8301c', '#ff7a1a', '#ffd23f'];
const BLUE_FIRE = ['#2456d8', '#3fa8ff', '#c4f0ff'];

// Colori delle facce di un cubo: in alto a sinistra (la più chiara), in alto a destra, in basso a sinistra, in basso a destra, spigoli
// (e quello in basso, se diverso).
const GEMS = {
  purple: ['#d9a8ff', '#b45cff', '#8a3fe0', '#5a1fb0', '#f4e4ff', '#a86aff'],
  cyan: ['#b4f0ff', '#3fc0ff', '#2a86e0', '#1b50a4', '#ecfcff'],
  green: ['#ccffb8', '#5fe25a', '#2fae4a', '#17703c', '#f2ffe8'],
  blue: ['#a8d2ff', '#4a94ff', '#2f66e0', '#1f3fa4', '#e8f4ff'],
  red: ['#ffb8b0', '#ff5a50', '#d42f3a', '#8e1830', '#ffece8'],
};

// Prato a scacchi, come l'arena.
function lawn(p) {
  p.rect(0, 0, 36, 36, '#6cb84e');
  for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) p.rect(x * 6, y * 6, 6, 6, '#5fa945');
}

// Nube di lacca che si chiude dai bordi: ombra, colore, luce.
function cloud(p, puffs) {
  for (const [x, y, r] of puffs) p.disc(x, y + 1, r, '#7a35a0');
  for (const [x, y, r] of puffs) p.disc(x, y, r, '#c86ad8');
  for (const [x, y, r] of puffs) p.disc(x, y - 1, r - 2, '#eaa8f4');
}

// Cubo Potenza: la gemma a otto facce che si raccoglie nel gioco (buildCubes in arena.js). Centro, metà larghezza e metà altezza.
function gem(p, cx, cy, w, h, [light, mid, low, dark, edge, glow = mid]) {
  const x = cx - Math.round(w * 0.3); // lo spigolo in mezzo, spostato verso la luce
  const y = cy + Math.round(h * 0.18);
  p.polyOutlined([[cx, cy - h], [cx + w, cy], [cx, cy + h], [cx - w, cy]], dark, OUT);
  p.poly([[cx, cy - h], [x, y], [cx - w, cy]], light);
  p.poly([[cx, cy - h], [cx + w, cy], [x, y]], mid);
  p.poly([[cx - w, cy], [x, y], [cx, cy + h]], low);
  p.line(cx - 1, cy - h + 2, x, y - 1, edge).line(cx - w + 1, cy, x, y, edge).line(x, y, cx + w - 1, cy, light).line(x, y, cx - 1, cy + h - 2, glow);
  p.rect(cx - Math.round(w / 2), cy - 4, 1, 3, '#ffffff').rect(cx - Math.round(w / 2) - 1, cy - 3, 3, 1, '#ffffff');
}

// Fiamma: dal bordo al centro. `flip` la specchia da sinistra a destra.
function fire(p, shapes, { flip = false, colors = FIRE } = {}) {
  shapes.forEach((shape, i) => p.poly(flip ? shape.map(([x, y]) => [36 - x, y]) : shape, colors[i]));
}

export function createRoyaleTextures(scene) {
  // Sopravvivenza (è anche l'icona di Ayo Battle nella pagina Minigiochi): un cubo infuocato, la cassa e la nube
  makeSheet(scene, 'royale:icon', 36, 36, 1, (p) => {
    lawn(p);
    cloud(p, [[36, 1, 5], [28, -1, 5], [36, 10, 4], [37, 18, 4], [19, -2, 4], [-1, 14, 4], [-2, 21, 3]]);
    // cassa con la stella
    p.rect(1, 22, 13, 13, OUT).rect(2, 23, 11, 11, '#8a5228').rect(3, 24, 9, 9, '#c98a45').rect(3, 24, 9, 1, '#e8b06a');
    p.rect(7, 25, 1, 2, '#ffd23f').rect(4, 27, 7, 1, '#ffd23f').rect(5, 28, 5, 2, '#ffd23f').rect(5, 30, 2, 1, '#ffd23f').rect(8, 30, 2, 1, '#ffd23f').px(4, 31, '#ffd23f').px(10, 31, '#ffd23f').rect(6, 26, 3, 1, '#ffd23f');
    // ombra del cubo a terra
    p.rect(17, 31, 13, 3, '#3d7a34').rect(15, 32, 17, 1, '#3d7a34');
    // scia di fuoco dall'alto a sinistra
    fire(p, [
      [[1, 1], [14, 5], [12, 2], [26, 10], [31, 20], [22, 30], [12, 24], [5, 14], [9, 15]],
      [[5, 5], [15, 9], [25, 12], [28, 20], [21, 28], [14, 22], [9, 12], [12, 14]],
      [[10, 9], [18, 11], [25, 14], [16, 23], [12, 14]],
    ]);
    gem(p, 23, 21, 10, 11, GEMS.purple);
    // scintille
    p.px(3, 9, '#ffd23f').px(17, 2, '#ffd23f').px(33, 25, '#ff7a1a').px(31, 28, '#ffd23f').px(15, 32, '#ff7a1a');
  });
  // Doppia Sopravvivenza: due cubi infuocati che cadono fianco a fianco (azzurro Ayo, verde il compagno, come i loro
  // cerchi nel gioco), e gli occhi dei nemici che spuntano dalla nube
  makeSheet(scene, 'royale:double', 36, 36, 1, (p) => {
    lawn(p);
    cloud(p, [[31, 3, 6], [23, -1, 4], [37, 11, 4], [-2, 18, 3], [37, 33, 4], [31, 37, 4]]);
    p.poly([[26, 2], [30, 5], [30, 7], [27, 7], [26, 5]], OUT).rect(27, 5, 2, 1, '#ff5a50').poly([[36, 2], [32, 5], [32, 7], [35, 7], [36, 5]], OUT).rect(33, 5, 2, 1, '#ff5a50');
    p.rect(6, 34, 12, 2, '#3d7a34').rect(20, 29, 12, 2, '#3d7a34').rect(18, 30, 16, 1, '#3d7a34');
    fire(p, [
      [[8, 0], [17, 3], [16, 0], [27, 8], [33, 18], [25, 27], [17, 21], [12, 9], [15, 10]],
      [[12, 2], [19, 6], [27, 11], [31, 17], [24, 24], [18, 18], [14, 8], [17, 9]],
      [[17, 6], [22, 9], [27, 13], [20, 20], [18, 11]],
    ]);
    gem(p, 25, 19, 8, 9, GEMS.green);
    fire(p, [
      [[0, 5], [7, 9], [6, 6], [14, 15], [19, 24], [11, 34], [4, 28], [0, 17], [3, 18]],
      [[2, 9], [8, 12], [14, 18], [17, 24], [10, 31], [5, 25], [2, 14], [5, 16]],
      [[5, 13], [10, 16], [13, 20], [7, 26], [6, 18]],
    ]);
    gem(p, 11, 25, 8, 9, GEMS.cyan);
    // scintille
    p.px(5, 2, FIRE[2]).px(20, 1, FIRE[2]).px(23, 32, FIRE[1]).px(26, 33, FIRE[2]).px(1, 31, FIRE[1]).px(34, 26, FIRE[1]);
  });
  // Battaglia a Squadre: il cubo azzurro e quello rosso, ognuno con la sua fiamma, si scontrano davanti al castello
  makeSheet(scene, 'royale:teams', 36, 36, 1, (p) => {
    lawn(p);
    cloud(p, [[-2, 33, 4], [37, 33, 4]]);
    // torre del castello coi merli e lo stendardo delle due squadre
    p.rect(11, 1, 15, 7, OUT).rect(13, 7, 11, 13, OUT);
    p.rect(12, 5, 13, 2, '#c9ced9').rect(14, 7, 9, 12, '#c9ced9').rect(14, 8, 2, 11, '#f4f6fa').rect(21, 8, 2, 11, '#97a0b4').rect(14, 7, 9, 1, '#97a0b4');
    for (const x of [12, 17, 22]) p.rect(x, 2, 3, 3, '#e4e8f0').rect(x, 2, 1, 5, '#ffffff');
    p.rect(15, 1, 2, 3, '#6cb84e').rect(20, 1, 2, 3, '#5fa945').rect(15, 4, 2, 1, OUT).rect(20, 4, 2, 1, OUT);
    p.rect(16, 9, 5, 7, OUT).rect(16, 9, 3, 7, '#4a94ff').rect(18, 9, 3, 7, '#ff5a50').rect(16, 9, 5, 1, '#ffd23f');
    p.rect(3, 33, 12, 2, '#3d7a34').rect(21, 33, 12, 2, '#3d7a34');
    const trail = [
      [[0, 0], [5, 6], [5, 1], [10, 10], [12, 8], [18, 23], [10, 32], [3, 27], [0, 22], [1, 14], [-1, 12]],
      [[1, 5], [5, 10], [6, 7], [11, 15], [16, 23], [9, 30], [4, 24], [2, 16]],
      [[4, 11], [8, 15], [11, 19], [6, 24], [4, 18]],
    ];
    fire(p, trail, { colors: BLUE_FIRE });
    fire(p, trail, { flip: true });
    gem(p, 9, 24, 8, 9, GEMS.blue);
    gem(p, 27, 24, 8, 9, GEMS.red);
    // lo scontro
    // stella a otto punte: raggio delle punte dritte, di quelle oblique e dell'interno
    const burst = (long, short, inner) => Array.from({ length: 16 }, (_, i) => {
      const r = i % 2 ? inner : i % 4 ? short : long;
      const a = (i * Math.PI) / 8;
      return [18.5 + Math.sin(a) * r, 24.5 - Math.cos(a) * r];
    });
    p.polyOutlined(burst(9, 8, 4), FIRE[1], OUT).poly(burst(6.5, 5.5, 2.8), FIRE[2]);
    p.disc(18, 24, 1, '#ffffff');
    // scintille
    p.px(6, 1, BLUE_FIRE[2]).px(30, 1, FIRE[2]).px(14, 35, FIRE[2]).px(22, 35, FIRE[1]);
  });
  makeSheet(scene, 'royale:upgrades', UPGRADE_FRAME, UPGRADE_FRAME, UPGRADE_ART.length, (p, i) => UPGRADE_ART[i](p));
}
