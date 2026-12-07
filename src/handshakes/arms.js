// Le due braccia degli handshake: pixel art disegnata dall'autore in tre fotogrammi (immagini 1024×1024
// con i pixel da 12,8, cioè una griglia di 80×80), riportati qui pixel per pixel:
// - open:  mani aperte, lontane (riposo);
// - reach: mani aperte, vicine, che stanno per toccarsi (il 5);
// - clasp: la stretta a braccio di ferro, con i raggi di luce intorno.
// Ayo è a sinistra (manica nera, pelle più scura), io a destra (manica verde, pelle più chiara), tutti e
// due col polsino bianco; le braccia salgono in diagonale dagli angoli in basso.
// Nei fotogrammi open e reach le braccia si separano a metà (colonna 40): ognuna è uno sprite che si muove
// da solo. La stretta è un'immagine unica con le due braccia. I raggi sono a parte (RAYS): compaiono col ciocco.
// Fuori dalla griglia le maniche continuano da sole verso l'angolo (extend), così non si vede dove finiscono.
// Le braccia si muovono solo spostandole, mai ruotandole, così i pixel restano nitidi.
import { makeSheet } from '../pixel.js';

export const GRID_SIZE = 80;

const COLORS = {
  O: '#161718', // manica nera in ombra
  k: '#262629', // contorno e manica nera in luce
  W: '#f3f3f2', // polsino
  w: '#d7d7d6', // polsino in ombra
  G: '#82d477', // manica verde in luce
  g: '#58b154', // manica verde in ombra
  A: '#f7ac76', // pelle di Ayo
  a: '#d97055', // ombra della pelle
  M: '#fecaa2', // la mia pelle
  m: '#f39778', // ombra della mia pelle
  h: '#fcbc93', // riflessi
  r: '#adddf1', // raggi di luce
};

// prettier-ignore
const FRAMES = {
  clasp: { top: 5, rows: [
    '......................................rrrr......................................',
    '......................................rrrr......................................',
    '......................................rrrr......................................',
    '......................................rrrr......................................',
    '.......................................rrr......................................',
    '..........................rr...........rr...........rr..........................',
    '.........................rrr...........rr...........rrr.........................',
    '.........................rrrr..........rr..........rrrr.........................',
    '..........................rrr..........rr..........rrr..........................',
    '...........................rrr.........rr..........rr...........................',
    '............................rr..........r.........rr............................',
    '.............................r....................r.............................',
    '..............................r..................rr.............................',
    '....................r............................r..............................',
    '...................rrr..............kk....kk...............rr...................',
    '..................rrrrr............kMMkk.kMMk.............rrrr..................',
    '..................rrrrrr.........kkkmmMMkMMMMk...........rrrrr..................',
    '.....................rrrr.......kMMMkmmkMMMAAAkkk.......rrrr....................',
    '.......................rrr.....kMMMMMkkAMMAAAaaAAk.....rrr......................',
    '.........................r.....kmmMMmMkAAAAAaaAAAk....rr........................',
    '..............................kMkkmmMMMkAAAAaAAAAk..............................',
    '.............................kMMMMkkmMmkAAAAAAAAakk.............................',
    '.............................kMMMMMMkkkaAAAAAAMakaAk............................',
    '.............................kkmMMMmMmkAAAAAAMAaAAAk............................',
    '............................kMMkkmmMMMkAAAAAAAAAAAak............................',
    '...........................kMMMMMkkmMmkAAAAAAAAAAAkak...........................',
    '...........................kmMMMMMMkkkaAAAAAAAAAAkaak...........................',
    '............................kkmmmMMMkaAAAAAAAAAAaAAak...........................',
    '...........................kMMkkkmmmaAAAAAAAAAAAAAaak...........................',
    '...........................kMMMMmkkkAAAAAAAAAAAAAAak............................',
    '...........................kmmmMmkaAAAAAAAAAAAAAaakmk...........................',
    '............................kkkkkaAAAAAAAAAAAAAaakmMk...........................',
    '...........................kAAaaaAAAAAAAAAAAAAaakmMMMk..........................',
    '..........................kAAAAAAAAAAAAAAAAAAaakmMMMMMk.........................',
    '.......................kkkAAAAAAAAAAAAAAAAAaaakmmMMMMMMkkk......................',
    '......................kWWWaAAAAAAAAAAAAAAaaaakmmMMMMMMMkWWk.....................',
    '....................OOWWWWkAAAAAAAAAAaaaaaakkmmMmMMMMMkWWWWkk...................',
    '...................OkkOWWWWkAAAAAAAAaaaaakkmmmmMMmMMMkWWWWWkGk..................',
    '..................OkkkkOWWWWkAAAAAAaakkkk.kkmmmmMMmMkWWWWWkGGGk.................',
    '................OOkkkkkkWWWWWkAAAAaak.......kmmmmMMMkWWWWWkGGGGkk...............',
    '...............OkkkkkkkkOWWWWWkAaaak.........kmmmmAkWWWWWkGGGGGGGk..............',
    '.............OOkkkkkkkkkkOWWWwwkaak...........kmmmkWWWWWkGGGGGGGGGk.............',
    '............OkkkkkkkkkkkkkOWwwwwkk.............kmkwwWWWkGGGGGGGGGGGk............',
    '...........OkkkkkkkkkkkkkkOOwwwwwk..............kwwwwWkGGGGGGGGGGGGGk...........',
    '..........OkkkkkkkkkkkkkkOOOOwwwwk.............kwwwwwkggGGGGGGGGGGGGGkk.........',
    '........OOkkkkkkkkkkkkkkOOOOOOwwk...............kwwwkggggGGGGGGGGGGGGGGk........',
    '.......OkkkkkkkkkkkkkkOOOOOOOOwk.................kwkggggggGGGGGGGGGGGGGGk.......',
    '......OkkkkkkkkkkkkkkOOOOOOOOOO..................kkggggggggGGGGGGGGGGGGGGk......',
    '....OOkkkkkkkkkkkkkkOOOOOOOOOOO..................kggggggggggGGGGGGGGGGGGGGkk....',
    '...OkkkkkkkkkkkkkkkOOOOOOOOOOO....................kggggggggggGGGGGGGGGGGGGGGk...',
    '..OkkkkkkkkkkkkkkkOOOOOOOOOOO......................kggggggggggGGGGGGGGGGGGGGGk..',
    'OOkkkkkkkkkkkkkkkOOOOOOOOOOO........................kggggggggggGGGGGGGGGGGGGGGkk',
    'kkkkkkkkkkkkkkkkOOOOOOOOOOO..........................kggggggggggGGGGGGGGGGGGGGGG',
    'kkkkkkkkkkkkkkOOOOOOOOOOOO............................kggggggggggGGGGGGGGGGGGGGG',
    'kkkkkkkkkkkkkOOOOOOOOOOOO..............................kggggggggggGGGGGGGGGGGGGG',
    'kkkkkkkkkkkkOOOOOOOOOOOO................................kggggggggggGGGGGGGGGGGGG',
    'kkkkkkkkkkOOOOOOOOOOOOO..................................kgggggggggggGGGGGGGGGGG',
    'kkkkkkkkkOOOOOOOOOOOOO....................................kgggggggggggGGGGGGGGGG',
    'kkkkkkkkOOOOOOOOOOOOO......................................kgggggggggggGGGGGGGGG',
    'kkkkkkOOOOOOOOOOOOOO........................................kgggggggggggGGGGGGGG',
    'kkkkkOOOOOOOOOOOOOO..........................................kgggggggggggGGGGGGG',
    'kkkOOOOOOOOOOOOOOO............................................kgggggggggggGGGGGG',
    'kkOOOOOOOOOOOOOOO..............................................kggggggggggggGGGG',
    'kOOOOOOOOOOOOOOO................................................kggggggggggggGGG',
    'OOOOOOOOOOOOOOO..................................................kggggggggggggGG',
    'OOOOOOOOOOOOOO....................................................kggggggggggggG',
    'OOOOOOOOOOOOO......................................................kgggggggggggg',
    'OOOOOOOOOOOO........................................................kggggggggggg',
    'OOOOOOOOOOO..........................................................kgggggggggg',
    'OOOOOOOOOO............................................................kggggggggg',
    'OOOOOOOOO..............................................................kgggggggg',
    'OOOOOOO.................................................................kggggggg',
    'OOOOOO...................................................................kgggggg',
    'OOOOO.....................................................................kggggg',
    'OOOO.......................................................................kgggg',
  ] },
  open: { top: 34, rows: [
    '................kk..........kkk..................kkk..........kk................',
    '...............kMAk........kAMMkkk............kkkMMMk........kMMk...............',
    '...............kMAk......kkAAMhkAMk..........kMMkmMMMkk......kMMk...............',
    '...............kAAk.....kAAAAakAMMk..........kMMMkmMmMMk.....kMMk...............',
    '..............kAAAk....kAAAAkkAAAm............mMMMkkMMMMk....kMMMk..............',
    '..............kAAa...kAAAAakAAAAakk..........kkmmMMMkmmMMkk...mMMk..............',
    '.............kAAAk..kAAAAakAAAAakAMk........kMMkmMMMmkmMMMMk..kMMMk.............',
    '.............kAAAk.kAAAAakAAaAkkAhMk........kMMMkkMmMMkmMmMMk.kMMMk.............',
    '............kAAAakAAAAakAAAAakAAAak..........kmMMMkmMMMkmMMMMakmMMMk............',
    '............kAAaAAAAaAAAAAAakAAAak............kmMMMkmMMmMMMMmMamMMMk............',
    '...........kAAAAAAAAAAAAAAkkAaAakk............kkmMmMkmmMMMMmMMmMMMMMk...........',
    '...........kAAAAAAAAAAAAAkAAAAakAMk..........kMMkmMMMkMMMMMmMmMMMMMMk...........',
    '...........kAAAAAAAAAAaAAAAAAkkAaMk..........kMMMkkMMmMMMmMmMaMMMMMMk...........',
    '...........kAAAAAAAAAAAAAAAakaAAak............kmMMMkmMMMMmMMMaMMMMMMk...........',
    '...........kAAAAAAAAAAAAAAAkAAAak..............kmMmMkMMMMmmMMaMMMMMMk...........',
    '...........kAAAAAAAAAAAAAAaAAakk................kkMMmMMMmMmMMaMMMMMMk...........',
    '..........kAAAAAAAAAAAAAAAAAak....................kmMMMMMMmMMmMMMMMMmk..........',
    '........kkAAAAAAAAAAAAAAAAAak......................kmMMmMMMMMMmMMMMmMmkk........',
    '.......kWkAAAAAAAAAAAAAAAAak........................kmMMMMMMMMMMMMMMMMkWk.......',
    '....OOOWWWAAAAAAAAAAAAAAaak..........................kmMMMMMMMMMMMMMMmWWWkkk....',
    '...OkkOWWWkAAAAAAAAAAAAaak............................kmmMMMMMMMmMMMMkWWWkGGk...',
    '..OkkkkOWWWkAAAAAAAAaaak................................kmmMMMMmmMmMkWWWkGGGGk..',
    '.OkkkkkOWWWWkAAAAaaaakk..................................kkmmmmmMMMkWWWWkGGGGGk.',
    'OkkkkkkkOWWWWkAAaakkk......................................kkkmmmMkWWWWkGGGGGGGk',
    'kkkkkkkkkOWWWwkaak............................................kmmkwWWWkGGGGGGGGG',
    'kkkkkkkkkkOWwwwkk..............................................kkwwwWkGGGGGGGGGG',
    'kkkkkkkkkkkOwwwwk..............................................kwwwwkGGGGGGGGGGG',
    'kkkkkkkkkkOOOwwwk..............................................kwwwkggGGGGGGGGGG',
    'kkkkkkkkkOOOOOwk................................................kwkggggGGGGGGGGG',
    'kkkkkkkkOOOOOOO..................................................kggggggGGGGGGGG',
    'kkkkkkkOOOOOOOOO................................................kggggggggGGGGGGG',
    'kkkkkkOOOOOOOOOO................................................kgggggggggGGGGGG',
    'kkkkkOOOOOOOOOO..................................................kgggggggggGGGGG',
    'kkkkOOOOOOOOOO....................................................kgggggggggGGGG',
    'kkkOOOOOOOOOO......................................................kgggggggggGGG',
    'kkOOOOOOOOOO........................................................kgggggggggGG',
    'kOOOOOOOOOO..........................................................kgggggggggG',
    'OOOOOOOOOO............................................................kggggggggg',
    'OOOOOOOOO..............................................................kgggggggg',
    'OOOOOOOO................................................................kggggggg',
    'OOOOOOO..................................................................kgggggg',
    'OOOOOO....................................................................kggggg',
    'OOOOO......................................................................kgggg',
    'OOOO........................................................................kggg',
    'OOO..........................................................................kgg',
    'OO............................................................................kg',
  ] },
  reach: { top: 28, rows: [
    '..............................kkk..............kkk..............................',
    '.............................khMMk.kk......kk.kMMMk.............................',
    '..................kk........khAMakaMMk....kMMkkmMMMk........kk..................',
    '.................kMAk......kMAAakAmMAk....kAMMMkmMAMk......kMMk.................',
    '.................kMAk.....khAAakAAAAkk....kkAMAMkmMMMk.....kMMk.................',
    '.................kAAk....kMAAakAAAAakMk..kMMkmMMMkmMMMk....kMMk.................',
    '................kMAAk...khAaakAAAAakMMk..kMMkmMMMMkmhMMk...kMMMk................',
    '................khAAk..kMAAakAAAAakAAak..kAMMkmMMmMkAMMMk..kmMMk................',
    '................kAAk..khAAAkAAaAakAAAk....kMmMkmmMMMkMMMMk..kAMk................',
    '...............kMAAk.khAAAkAAAAakAAAk......kMMMkmMMMMkmMMMk.kMMMk...............',
    '...............kAAAkkhAAAkAAAAakAAAakk....kkmMMMkmMMMkMMMMMkkMMMk...............',
    '...............kAAaahAAaAAAAAakAaAakAMk..kMMkmMMMkmmmMMMMhMhkhMMk...............',
    '..............khAAhAAAAAAAAAakAAAakAMmk..kmMMkmMMMkmMMMMMMMamMMMMk..............',
    '..............kAAAAAAAAAAAaAaAAAakAAAk....kMmMkmMMmMMMMMmMmMMMMMMk..............',
    '..............kAAAAAAAAAAaAAAAAakAAak......kMMMkmmMMMMmMmMmMMMMMMk..............',
    '..............kAAAAAAAAAAAAAAAakAAak........kMAMkmMMMMmMMmMMMMMMMk..............',
    '..............kAAAAAAAAAAAAaAAkAAak..........khMMkMMMmMmMmMMMMMMMk..............',
    '..............kAAAAAAAAAAAAAAAAAak............kMMMMMMmMmMmMMMMMMMk..............',
    '..............kAAAAAAAAAAAAAAAAak..............khMMMmMMMMmmMMMMMmk..............',
    '.............kMAAAAAAAAAAAAAAAaak...............amMmMMhMMMmMMMMMmk..............',
    '............kMAAAAAAAAAAAAAAAaak................kmmMMMMMMMMmMMMmmMk.............',
    '..........kkMAAAAAAAAAAAAAAAaak..................kmmMMMMMMMMMMMMMMMkkk..........',
    '.........kWWkAAAAAAAAAAAAAAaak....................kmmMMMMMMMMMMMMMMkWWk.........',
    '......OOOWWWWkAAAAAAAAAAAaaak......................kmmMMMMMMMmMMMMkWWWWkkk......',
    '.....OkkOWWWWWkAAAAAAAAaaaak........................kmmmMMMmmMmMMkWWWWWkGGk.....',
    '....OkkkkOWWWWWkAAAAaaaaakk..........................kkmmmmmmMMmkWWWWWkGGGGk....',
    '...OkkkkkkOWWWWWkAAaaakkk..............................kkkmmmmMkWWWWWkGGGGGGk...',
    '..OkkkkkkkkOWWWWWkaaak....................................kmmmkWWWWWkGGGGGGGGk..',
    '.OkkkkkkkkkkOWWWwwkak......................................kmkwWWWWkGGGGGGGGGGk.',
    'OkkkkkkkkkkkkOWwwwwk........................................kwwwWWkGGGGGGGGGGGGk',
    'kkkkkkkkkkkkkOOwwwwwk......................................kwwwwwkGGGGGGGGGGGGGG',
    'kkkkkkkkkkkkOOOOwwwwk......................................kwwwwkggGGGGGGGGGGGGG',
    'kkkkkkkkkkkOOOOOOwwk........................................kwwkggggGGGGGGGGGGGG',
    'kkkkkkkkkkOOOOOOOwO..........................................kkggggggGGGGGGGGGGG',
    'kkkkkkkkkOOOOOOOOOO..........................................kggggggggGGGGGGGGGG',
    'kkkkkkkkOOOOOOOOOOO..........................................kgggggggggGGGGGGGGG',
    'kkkkkkkOOOOOOOOOOO............................................kgggggggggGGGGGGGG',
    'kkkkkkOOOOOOOOOOO..............................................kgggggggggGGGGGGG',
    'kkkkkOOOOOOOOOOO................................................kgggggggggGGGGGG',
    'kkkkOOOOOOOOOOO..................................................kgggggggggGGGGG',
    'kkkOOOOOOOOOOO....................................................kgggggggggGGGG',
    'kkOOOOOOOOOOO......................................................kggggggggggGG',
    'kOOOOOOOOOOO........................................................kggggggggggG',
    'OOOOOOOOOOO..........................................................kgggggggggg',
    'OOOOOOOOOO............................................................gggggggggg',
    'OOOOOOOOO.............................................................kggggggggg',
    'OOOOOOOO...............................................................kgggggggg',
    'OOOOOOOO................................................................kggggggg',
    'OOOOOOO..................................................................kgggggg',
    'OOOOOO....................................................................kggggg',
    'OOOOO......................................................................kgggg',
    'OOOO........................................................................kggg',
  ] },
};

const cell = (frame, x, y) => {
  const f = FRAMES[frame];
  const row = f.rows[y - f.top];
  return row && x >= 0 && x < GRID_SIZE ? row[x] : '.';
};

// Colore di un punto anche fuori dalla griglia: le maniche continuano lungo la direzione del braccio
// (4 verso il centro e 3 in su a ogni passo) fino a rientrare nell'immagine.
const SLEEVE = 'OkGg';
function extended(frame, x, y, left) {
  if (x >= 0 && x < GRID_SIZE && y < GRID_SIZE) return cell(frame, x, y);
  while (x < 0 || x >= GRID_SIZE || y >= GRID_SIZE) {
    x += left ? 4 : -4;
    y -= 3;
    if (y < 0) return '.';
  }
  const c = cell(frame, x, y);
  return SLEEVE.includes(c) ? c : '.';
}

// Quanto le texture vanno oltre la griglia verso gli angoli (in pixel della griglia).
const EXT_X = 48;
const EXT_Y = 40;
export const ARM_POSES = ['open', 'reach'];

// Texture: posizione dell'angolo in alto a sinistra rispetto alla griglia, e misure.
export const TEX = {
  ayo: { key: 'hs:arm-ayo', x: -EXT_X, y: 0, w: GRID_SIZE / 2 + EXT_X, h: GRID_SIZE + EXT_Y },
  me: { key: 'hs:arm-me', x: GRID_SIZE / 2, y: 0, w: GRID_SIZE / 2 + EXT_X, h: GRID_SIZE + EXT_Y },
  clasp: { key: 'hs:clasp', x: -EXT_X, y: 0, w: GRID_SIZE + 2 * EXT_X, h: GRID_SIZE + EXT_Y },
  rays: { key: 'hs:rays', x: 0, y: 0, w: GRID_SIZE, h: GRID_SIZE },
};

// Punti utili della griglia: dove si toccano le dita nel fotogramma reach, centro della stretta e dei raggi.
export const POINTS = { touch: { x: 40, y: 33 }, clasp: { x: 40, y: 30 }, rays: { x: 40, y: 30 } };

export function createArmTextures(scene) {
  const paint = (t, frames, pick) => {
    makeSheet(scene, t.key, t.w, t.h, frames.length, (p, i) => {
      for (let y = 0; y < t.h; y++) {
        for (let x = 0; x < t.w; x++) {
          const c = pick(frames[i], t.x + x, t.y + y);
          if (c !== '.' && c !== 'r') p.px(x, y, COLORS[c]);
        }
      }
    });
  };
  const half = GRID_SIZE / 2;
  paint(TEX.ayo, ARM_POSES, (f, x, y) => (x < half ? extended(f, x, y, true) : '.'));
  paint(TEX.me, ARM_POSES, (f, x, y) => (x >= half ? extended(f, x, y, false) : '.'));
  paint(TEX.clasp, ['clasp'], (f, x, y) => extended(f, x, y, x < half));
  makeSheet(scene, TEX.rays.key, GRID_SIZE, GRID_SIZE, 1, (p) => {
    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) if (cell('clasp', x, y) === 'r') p.px(x, y, COLORS.r);
    }
  });
}
