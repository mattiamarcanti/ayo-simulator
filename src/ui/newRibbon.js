// La striscia rossa "NUOVO" in diagonale nell'angolo in alto a destra di una card (oggetti del negozio, personaggi,
// minigiochi e modalità). Quali card ce l'hanno lo decide l'admin (src/cloud/badges.js).
//
// È pixel art vera: le lettere sono un piccolo font 5 righe disegnato direttamente a 45° (ogni punto del font diventa
// due pixel), perché il font del gioco ruotato a questa grandezza non si leggerebbe. L'arabo usa il font del
// telefono, ruotato (in cinese la traduzione è "NEW": un carattere così piccolo e ruotato è una macchia).
import { isNew, onBadges } from '../cloud/badges.js';
import { tr } from '../i18n.js';
import { fontFor } from './text.js';

const RED = '#e3212f';
const EDGE = '#8a0f22';
const WHITE = '#ffffff';
const ROWS = 5;
const HALF = 11; // metà spessore della striscia lungo il bordo della card (bordo scuro compreso)
const ENDS = 14; // quanto la striscia è più lunga della parola

const GLYPHS = {
  A: ['0110', '1001', '1111', '1001', '1001'],
  E: ['111', '100', '110', '100', '111'],
  N: ['10001', '11001', '10101', '10011', '10001'],
  O: ['0110', '1001', '1001', '1001', '0110'],
  U: ['1001', '1001', '1001', '1001', '0110'],
  V: ['10001', '10001', '01010', '01010', '00100'],
  W: ['10001', '10001', '10101', '10101', '01010'],
};

const even = (n) => Math.ceil(n / 2) * 2;

// Le righe della parola nel font piccolo, o null se manca una lettera.
function bitmap(word) {
  const letters = [...word].map((c) => GLYPHS[c]);
  if (!letters.length || letters.includes(undefined)) return null;
  return Array.from({ length: ROWS }, (_, row) => letters.map((g) => g[row]).join('0'));
}

// Texture della striscia nella lingua scelta; `reach` = quanto occupa sui due bordi della card.
function ribbonTexture(scene) {
  const word = tr('NUOVO').toUpperCase();
  const key = `new-ribbon:${word}`;
  if (scene.textures.exists(key)) return key;
  const bits = bitmap(word);
  const font = fontFor(word, 8);
  let length = bits && even(bits[0].length); // pari, se no colonne e righe del font cadono su pixel sfalsati
  if (!bits) { // lunghezza in punti del font piccolo: ognuno è largo √2 pixel
    const ruler = document.createElement('canvas').getContext('2d');
    ruler.font = `bold ${font.size}px ${font.family}`;
    length = ruler.measureText(word).width * Math.SQRT1_2;
  }
  // la linea di mezzo va da (HALF, 0) sul bordo in alto a (size, reach) su quello a destra
  const reach = even(length + ENDS);
  const size = reach + HALF + 1;
  const texture = scene.textures.createCanvas(key, size, size);
  const ctx = texture.getContext();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const across = y - x + size - reach; // distanza dalla linea di mezzo
      if (Math.abs(across) > HALF) continue;
      // il punto del font: lungo la striscia (colonna) e di traverso (riga)
      const col = (x + y - (size - 1) + length) >> 1;
      const row = (across + ROWS) >> 1;
      const lit = bits?.[row]?.[col] === '1';
      ctx.fillStyle = lit ? WHITE : Math.abs(across) > HALF - 2 ? EDGE : RED;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  if (!bits) {
    ctx.translate(size - reach / 2, reach / 2);
    ctx.rotate(Math.PI / 4);
    ctx.font = `bold ${font.size}px ${font.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = WHITE;
    ctx.fillText(word, 0, 1);
  }
  texture.refresh();
  return key;
}

// Mette la striscia su una card (PixelButton) se l'admin l'ha segnata come nuova. Va aggiunta per ultima, sopra al
// resto. Dice se c'è, così la card può spostare quello che sta nell'angolo.
export function addNewRibbon(scene, card, type, id) {
  if (!isNew(type, id)) return false;
  const ribbon = new Phaser.GameObjects.Image(scene, card.w / 2, -card.faceHeight / 2, ribbonTexture(scene)).setOrigin(1, 0);
  card.content.add(ribbon);
  return true;
}

// Se l'admin cambia le novità mentre la schermata è aperta, `rebuild` ridisegna le card.
export function watchBadges(scene, rebuild) {
  const stop = onBadges(() => {
    if (!scene.leaving) rebuild();
  });
  scene.events.once('shutdown', stop);
}
