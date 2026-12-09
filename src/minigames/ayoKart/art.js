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

// Icona della card nella Home: un kart rosso in pista col traguardo a scacchi.
function drawIcon(scene) {
  makeSheet(scene, 'kart:icon', 36, 36, 1, (p) => {
    p.rect(0, 0, 36, 14, '#5fb8ff').rect(0, 10, 36, 4, '#a8ddff');
    p.rect(0, 14, 36, 22, '#4fae3e');
    p.poly([[13, 14], [23, 14], [36, 36], [0, 36]], '#5b5e6b');
    p.poly([[13, 14], [14, 14], [2, 36], [0, 36]], '#f4f4f4');
    p.poly([[22, 14], [23, 14], [36, 36], [34, 36]], '#f4f4f4');
    for (let x = 0; x < 6; x++) p.rect(14 + x * 1.5, 16, 1.5, 1, x % 2 ? '#141418' : '#ffffff');
    // kart
    p.rect(10, 24, 16, 6, '#ff3340').rect(12, 21, 12, 4, '#ff3340').rect(13, 22, 10, 2, '#ff7a80');
    p.rect(15, 17, 6, 5, '#f1c9a5').rect(15, 16, 6, 2, '#3a2a1a');
    p.rect(8, 27, 4, 6, '#17171b').rect(24, 27, 4, 6, '#17171b');
    p.rect(9, 28, 2, 3, '#c8ccd8').rect(25, 28, 2, 3, '#c8ccd8');
    p.rect(11, 31, 14, 2, '#24262f');
    p.rect(9, 22, 18, 1, '#ffd23f');
  });
}

// Gli oggetti, nell'ordine di ITEMS (items.js).
function drawItems(scene) {
  const S = ITEM_FRAME;
  makeSheet(scene, 'kart:items', S, S, 8, (p, i) => {
    switch (i) {
      case 0: can(p, 8, 3); break;
      case 1: can(p, 2, 6, 0.8); can(p, 14, 6, 0.8); can(p, 8, 2, 0.8); break;
      case 2: ball(p, false); break;
      case 3: tartare(p); break;
      case 4: ball(p, true); break;
      case 5: aura(p); break;
      case 6: phone(p); break;
      case 7: coins(p); break;
      default: break;
    }
  }, { outline: OUT });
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

function phone(p) {
  p.rect(7, 2, 11, 20, '#2b2f3d').rect(8, 4, 9, 15, '#3fc8ff').rect(9, 5, 4, 3, '#a8e8ff');
  p.rect(11, 20, 3, 1, '#94b0c2');
  // flash
  p.poly([[1, 6], [5, 8], [1, 10]], '#fff6a0').rect(3, 7, 4, 2, '#ffffff');
  p.px(19, 3, '#fff6a0').px(21, 2, '#ffffff').px(20, 6, '#fff6a0');
}

function coins(p) {
  for (const [x, y] of [[4, 12], [12, 14], [9, 6]]) {
    p.circle(x + 4, y + 4, 5, '#e0a000').circle(x + 4, y + 4, 4, '#ffd23f').rect(x + 3, y + 1, 2, 6, '#fff3a8');
  }
}
