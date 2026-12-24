// Disegni in pixel art di Ayo Kart per Phaser (Home e comandi): icona della card, oggetti, moneta.
import { makeSheet } from '../../pixel.js';

const OUT = '#1a1c2c';
export const ITEM_FRAME = 24; // lato dei disegni degli oggetti

export function createKartTextures(scene) {
  drawIcon(scene);
  drawItems(scene);
  makeSheet(scene, 'kart:coin', 12, 12, 1, (p) => {
    p.circle(6, 6, 5, '#e0a000').circle(6, 6, 4, '#ffd23f').rect(5, 3, 2, 6, '#fff3a8').rect(8, 4, 1, 4, '#e0a000');
  }, { outline: OUT });
}

// Icona della card nella pagina Minigiochi: un kart rosso (vuoto) che sfreccia sotto lo striscione a scacchi.
function drawIcon(scene) {
  makeSheet(scene, 'kart:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 16, '#5fb8ff').rect(0, 9, 36, 7, '#a8ddff');
    p.disc(5, 17, 5, '#3a9a35').disc(31, 17, 6, '#3a9a35');
    p.rect(0, 16, 36, 20, '#4fae3e');
    // strada coi cordoli bianchi e rossi
    p.poly([[12, 16], [24, 16], [39, 36], [-3, 36]], '#ffffff');
    for (let y = 16; y < 36; y += 4) p.rect(0, y, 36, 2, '#ff3340');
    p.poly([[-1, 16], [12, 16], [-3, 36], [-9, 36]], '#4fae3e').poly([[24, 16], [37, 16], [45, 36], [39, 36]], '#4fae3e');
    p.poly([[14, 16], [22, 16], [35, 36], [1, 36]], '#5b5e6b');
    // striscione del traguardo
    p.rect(2, 2, 3, 16, OUT).rect(31, 2, 3, 16, OUT).rect(3, 3, 1, 15, '#c8ccd8').rect(32, 3, 1, 15, '#c8ccd8');
    p.rect(1, 1, 34, 8, OUT);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) p.rect(2 + x * 2, 2 + y * 2, 2, 2, (x + y) % 2 ? '#24262f' : '#ffffff');
    // fiamme del turbo
    p.poly([[6, 23], [8, 13], [11, 17], [13, 12], [14, 23]], '#ff7a1a').poly([[22, 23], [23, 12], [25, 17], [28, 13], [30, 23]], '#ff7a1a');
    p.poly([[9, 23], [10, 18], [12, 16], [13, 23]], '#ffd23f').poly([[23, 23], [24, 16], [26, 18], [27, 23]], '#ffd23f');
    // sedile e volante
    p.rect(13, 12, 10, 11, OUT).rect(14, 13, 8, 10, '#3c4152').rect(15, 14, 6, 7, '#565d74');
    p.disc(18, 20, 4, OUT).disc(18, 20, 3, '#8a92a8').disc(18, 20, 2, '#3c4152').rect(15, 20, 7, 1, '#8a92a8');
    // ruote
    for (const x of [1, 27]) p.rect(x, 22, 8, 12, OUT).rect(x + 1, 23, 6, 10, '#2c2f3a').rect(x + 1, 25, 6, 1, '#454a59').rect(x + 1, 28, 6, 1, '#454a59').rect(x + 1, 31, 6, 1, '#454a59');
    // muso
    p.polyOutlined([[13, 21], [23, 21], [27, 27], [26, 32], [10, 32], [9, 27]], '#ff3340', OUT);
    p.poly([[13, 21], [23, 21], [24, 23], [12, 23]], '#ff7a80').rect(10, 30, 16, 2, '#c8201a');
    p.disc(18, 27, 3, '#ffffff').rect(18, 25, 1, 5, OUT).px(17, 26, OUT);
    p.rect(11, 26, 2, 2, '#fff3a8').rect(24, 26, 2, 2, '#fff3a8');
    p.rect(9, 32, 18, 3, OUT).rect(10, 33, 16, 1, '#ffd23f');
  });
}

// Gli oggetti, nell'ordine di ITEMS (items.js).
function drawItems(scene) {
  const S = ITEM_FRAME;
  // un disegno per oggetto, nell'ordine dei `frame` di ITEMS in items.js
  makeSheet(scene, 'kart:items', S, S, 9, (p, i) => {
    switch (i) {
      case 0: turbo(p); break;
      case 1: flame(p, 0, 7, 0.75); flame(p, 15, 7, 0.75); flame(p, 7, 2, 0.8); break;
      case 2: ball(p, false); break;
      case 3: tartare(p); break;
      case 4: ball(p, true); break;
      case 5: aura(p); break;
      case 6: sprayFace(p); break;
      case 7: coins(p); break;
      case 8: bomb(p); break;
      default: break;
    }
  }, { outline: OUT });
}

// fiamma del turbo (12×18 a grandezza 1), con l'angolo in alto a sinistra in x, y
function flame(p, x, y, s = 1) {
  const pts = (list) => list.map(([a, b]) => [x + Math.round(a * s), y + Math.round(b * s)]);
  p.poly(pts([[6, 0], [9, 4], [12, 9], [11, 15], [8, 18], [4, 18], [1, 15], [0, 9], [3, 5], [5, 7]]), '#ff7a1a');
  p.poly(pts([[6, 6], [9, 10], [9, 15], [7, 17], [5, 17], [3, 15], [3, 11]]), '#ffd23f');
  p.poly(pts([[6, 11], [7, 14], [6, 16], [5, 14]]), '#ffffff');
}

// Turbo: una fiamma con le linee della velocità
function turbo(p) {
  flame(p, 9, 3);
  p.rect(1, 9, 5, 2, '#d0f0ff').rect(3, 14, 4, 2, '#d0f0ff').rect(0, 19, 6, 2, '#d0f0ff');
}

// Lacca per mullet in faccia: la bomboletta e la nuvola colorata della spruzzata
function sprayFace(p) {
  can(p, 2, 3);
  // nuvola di lacca colorata (rosa, azzurra, gialla, verde)
  const cloud = [[17, 8, 4, '#ff5fa8', '#ff9ccb'], [20, 13, 3, '#3fc8ff', '#a8e8ff'], [16, 15, 3, '#ffd23f', '#fff3a8'], [21, 5, 2, '#4fdf6a', '#a8f0b4']];
  for (const [x, y, r, c] of cloud) p.circle(x, y, r, c);
  for (const [x, y, r, , light] of cloud) p.circle(x - 1, y - 1, Math.max(1, r - 2), light);
  p.px(13, 19, '#ff5fa8').px(22, 18, '#3fc8ff').px(19, 20, '#ffd23f');
}

// Bomba: palla nera con la miccia accesa
function bomb(p) {
  p.circle(11, 14, 8, '#2b2f3d').circle(9, 12, 5, '#3c4256').circle(8, 10, 2, '#7a849c');
  p.rect(13, 4, 5, 4, '#94b0c2').rect(14, 5, 3, 2, '#c8d4e0');
  p.px(17, 3, '#c8a060').px(18, 2, '#c8a060').px(19, 2, '#c8a060');
  p.px(20, 1, '#ffd23f').px(21, 0, '#ffffff').px(22, 2, '#ff7a1a').px(20, 0, '#ff7a1a').px(21, 3, '#ffd23f');
}

// bomboletta della lacca
function can(p, x, y, s = 1) {
  const w = Math.round(8 * s);
  const h = Math.round(15 * s);
  p.rect(x, y + 4, w, h, '#b45cff').rect(x + 1, y + 5, 2, h - 2, '#d9a0ff').rect(x + w - 2, y + 5, 1, h - 2, '#7a2fc0');
  p.rect(x, y + 4 + Math.round(h * 0.45), w, 2, '#ffd23f');
  p.rect(x + 1, y + 1, w - 2, 3, '#f4f4f4').rect(x + 2, y, 3, 1, '#94b0c2');
  p.px(x + w, y + 1, '#d0f0ff').px(x + w + 1, y, '#d0f0ff').px(x + w + 2, y + 2, '#d0f0ff');
}

function ball(p, fire) {
  if (fire) {
    p.poly([[4, 14], [8, 2], [11, 9], [14, 1], [17, 9], [21, 4], [20, 16]], '#ff7a1a');
    p.poly([[7, 14], [10, 6], [12, 11], [15, 5], [17, 12], [18, 15]], '#ffd23f');
  }
  p.circle(12, 14, 8, fire ? '#ff7a1a' : '#ffd23f');
  p.rect(5, 11, 15, 3, fire ? '#c8201a' : '#2f6fd6').rect(6, 17, 13, 2, fire ? '#c8201a' : '#2f6fd6');
  p.rect(11, 6, 2, 16, '#ffffff');
  p.rect(8, 8, 3, 2, '#fff8d0');
}

function tartare(p) {
  p.ellipse(12, 16, 11, 5, '#d8dde8').ellipse(12, 15, 10, 4, '#ffffff');
  p.ellipse(12, 12, 6, 5, '#ff8a5a').rect(8, 9, 3, 2, '#ffb08a').px(14, 13, '#e0603a').px(10, 14, '#e0603a');
  p.rect(13, 5, 2, 3, '#4fbf45').rect(15, 6, 2, 2, '#3a9a35');
}

function aura(p) {
  p.circle(12, 12, 11, '#5d275d').circle(12, 12, 9, '#b45cff').circle(12, 12, 6, '#e0b0ff');
  p.poly([[12, 4], [17, 19], [14, 19], [13, 16], [11, 16], [10, 19], [7, 19]], '#ffffff');
  p.rect(11, 12, 2, 2, '#b45cff');
  p.px(3, 3, '#ffd23f').px(20, 4, '#ffd23f').px(21, 19, '#ffd23f');
}

function coins(p) {
  for (const [x, y] of [[4, 12], [12, 14], [9, 6]]) {
    p.circle(x + 4, y + 4, 5, '#e0a000').circle(x + 4, y + 4, 4, '#ffd23f').rect(x + 3, y + 1, 2, 6, '#fff3a8');
  }
}
