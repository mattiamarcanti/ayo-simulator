// Ayodoku: rompicapo su una griglia di caselle colorate. Sotto ogni casella c'è una X o la faccia di Ayo:
// un Ayo per colore, uno per riga, uno per colonna, e due Ayo non si toccano mai, nemmeno in obliquo.
// Un tocco mette (o toglie) la X, trascinando il dito si riempie di X (o si svuota) un pezzo di riga o di colonna, due
// tocchi veloci mettono Ayo. Le X del giocatore sono grigie; trovato un Ayo, tutte le caselle che esclude
// (riga, colonna, colore, attorno) si riempiono da sole di X bianche, che non si tolgono. Un Ayo sbagliato e la partita è persa.
// La modalità (modes.js: normale, grande, Ayo doppio) si sceglie in AyodokuSetupScene e arriva come minigameId.
// La mappa è nuova a ogni partita (generator.js e double.js).
// Online (duel.js) si gioca in due sulla stessa mappa: vince chi la finisce per primo.
import { AYO_ID, faceTexture } from '../../characters.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { playSfx } from '../../audio/sfx.js';
import { shade } from '../../pixel.js';
import { getEquipped } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { confirmDialog } from '../../ui/dialog.js';
import { iconKey } from '../../ui/icons.js';
import { getTextureBounds } from '../../textures.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText, textWidth } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { REGION_COLORS, createAyodokuMarks } from './art.js';
import { currentDuel } from './duel.js';
import { getMode, preparePuzzle, takePuzzle } from './modes.js';

export const MINIGAME_ID = 'ayodoku';

const SEARCH_MS = 24; // tempo per fotogramma per cercare la mappa: lo schermo non si blocca
const facePad = (cell) => (cell < 24 ? 1 : 2); // margine attorno alla faccia di Ayo dentro la casella
const NECK_CUT = 6; // righe di collo che si possono togliere prima di rimpicciolire la faccia
const DOUBLE_TAP_MS = 350; // due tocchi sulla stessa casella entro questo tempo = Ayo

const MARGIN = 8; // stretto: le caselle devono essere più grandi possibile
const HEADER_H = 56;
const rulesFor = (per) => [`${per} Ayo per\ncolore`, `${per} Ayo per riga e colonna`, 'Gli Ayo non\nsi toccano'];
const RULE_H = 40;
const COUNT_H = 40;
const FOOTER_H = 56;

const HINT = '1 tocco: X   Trascina: fila di X\n2 tocchi: Ayo (se sbagli hai perso!)';
const LOSE = '#ff6a75';

// Online: com'è finita, per chi legge ({nome} = l'avversario).
const ENDINGS = {
  won: {
    first: 'Hai battuto {nome}!',
    wrong: '{nome} ha sbagliato: hai vinto!',
    quit: '{nome} è uscito: hai vinto!',
    lost: '{nome} è sparito: hai vinto!',
  },
  lost: {
    first: '{nome} ha finito prima!',
    wrong: 'Lì no! Vince {nome}',
    dropped: 'Connessione persa: hai perso!',
  },
};

export const clockText = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export class AyodokuScene extends Phaser.Scene {
  constructor() {
    super('Ayodoku');
  }

  init(data) {
    this.mode = getMode(data?.minigameId);
    this.minigameId = this.mode.id;
    // sfida online (duel.js), altrimenti null; senza più il collegamento non si gioca da soli
    this.duel = data?.online ? currentDuel() : null;
    this.lostDuel = Boolean(data?.online) && !this.duel;
    // stato della partita: resta lo stesso se la scena si ricostruisce (telefono girato)
    this.match = data?.state ?? {
      puzzle: null, // si cerca in update()
      marks: {}, // casella → 'x' (del giocatore), 'auto' (X messa dal gioco, non si toglie) o 'ayo'
      timeMs: 0,
      wrong: null, // la casella dell'Ayo sbagliato
      over: false, // non si tocca più niente
      result: null, // { won, reason } a partita finita (online può arrivare un attimo dopo `over`)
    };
    if (this.duel) this.match.puzzle = this.duel.puzzle;
    this.boardReady = false;
    this.lastTap = { cell: -1, at: -Infinity };
    this.drag = null; // il dito appoggiato sulla griglia (startDrag)
  }

  create() {
    if (this.lostDuel) {
      this.scene.start('AyodokuLobby', { minigameId: this.minigameId });
      return;
    }
    createAyodokuMarks(this);
    this.faceKey = faceTexture(this, AYO_ID, getEquipped());
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.sprites = {};
    this.computeLayout();
    this.createHeader();
    this.createRules();
    this.createCounter();
    if (this.duel) this.joinDuel();
    else if (this.match.puzzle) this.createBoard();
    else this.searching = pixelText(this, this.L.cx, this.L.boardY + this.L.board / 2, 'Preparo la mappa...', { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5);
    this.createFooter();
    if (this.match.result) this.showSolution(false);
    else if (this.match.over) this.showWaiting();
    else if (this.duel?.result) this.finish(this.duel.result);
    else this.showNotice();

    restartOnResize(this, () => ({ minigameId: this.minigameId, state: this.match, online: Boolean(this.duel) }));
    enterScene(this);
  }

  update(time, delta) {
    if (this.match.over || this.leaving || this.lostDuel) return;
    if (!this.match.puzzle) {
      this.searchPuzzle();
      return;
    }
    if (this.duel) {
      const ms = this.duel.elapsed();
      if (ms < 0) {
        this.showCountdown(Math.ceil(-ms / 1000));
        return;
      }
      if (!this.boardReady) {
        playSfx('kartGo');
        this.createBoard();
      }
      this.match.timeMs = ms;
    } else {
      this.match.timeMs += delta;
    }
    const text = clockText(this.match.timeMs);
    if (text !== this.clock.text) this.clock.setText(text);
  }

  // Prova mappe finché ne esce una buona, un po' per fotogramma: per la grande può volerci qualche istante.
  searchPuzzle() {
    if (!preparePuzzle(this.mode, SEARCH_MS)) return;
    this.match.puzzle = takePuzzle(this.mode);
    this.searching.destroy();
    this.createBoard();
  }

  // ------------------------------------------------------------------ sfida online

  // Entra nella sfida (o ci rientra, se la scena si ricostruisce): il conto alla rovescia parte la prima volta.
  joinDuel() {
    const { duel, L } = this;
    duel.start();
    duel.attach((event) => {
      if (event === 'progress') this.updateRival();
      else if (event === 'notice') this.showNotice();
      else if (event === 'result' && !this.match.result) this.finish(duel.result);
    });
    this.events.once('shutdown', () => duel.release());
    if (duel.elapsed() >= 0 || duel.result) {
      this.createBoard();
      return;
    }
    // la mappa resta coperta fino al via, così si parte insieme
    const g = this.add.graphics().fillStyle(hex(COLORS.slate)).fillRoundedRect(L.boardX, L.boardY, L.board, L.board, 8);
    const midY = L.boardY + L.board / 2;
    const rival = pixelText(this, L.cx, midY - 50, `Contro ${duel.name}`, { size: TEXT_SIZE.small, color: '#ff8a7a' }).setOrigin(0.5);
    const number = pixelText(this, L.cx, midY, '', { size: TEXT_SIZE.big * 2, color: COLORS.gold }).setOrigin(0.5);
    const note = pixelText(this, L.cx, midY + 50, 'Stessa mappa per tutti e due:\nvince chi finisce per primo!', {
      size: TEXT_SIZE.small, align: 'center', lineSpacing: 6,
    }).setOrigin(0.5);
    this.countdown = { number, parts: [g, rival, number, note] };
  }

  showCountdown(n) {
    const { number } = this.countdown;
    if (number.text === String(n)) return;
    number.setText(String(n));
    playSfx('kartBeep');
  }

  // Quanti Ayo ha trovato l'avversario.
  updateRival() {
    if (!this.rival) return;
    const text = `${this.duel.theirFound}/${this.total}`;
    if (this.rival.text === text) return;
    this.rival.setText(text);
    this.tweens.add({ targets: this.rival, alpha: 0.3, duration: 120, yoyo: true, repeat: 1 });
  }

  // Avvisi sulla connessione, al posto dei comandi.
  showNotice() {
    if (!this.duel || !this.hint?.active || this.match.over) return;
    const notice = this.duel.notice();
    this.hint.setText(notice ?? HINT).setColor(notice ? COLORS.orange : COLORS.mist);
  }

  // Finita la mappa: si aspetta un attimo la conferma dell'altro telefono (duel.js).
  showWaiting() {
    this.hint.setText('Li hai trovati tutti!\nControllo chi è stato più veloce...').setColor(COLORS.grassLight);
  }

  // Il nome dell'avversario dentro una frase che deve stare nello schermo.
  withRival(text) {
    const room = Math.floor(this.L.width / TEXT_SIZE.small) - (text.length - '{nome}'.length);
    const { name } = this.duel;
    return text.replace('{nome}', () => (name.length > room ? `${name.slice(0, Math.max(3, room - 1))}.` : name));
  }

  // ------------------------------------------------------------------

  computeLayout() {

    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const top = safe.top + HEADER_H + 2;
    const bottom = H - safe.bottom;
    const room = bottom - top;
    const fixed = RULE_H + COUNT_H + FOOTER_H;
    const n = this.mode.size;
    // con più di 12 caselle per lato si usano anche i margini
    const margin = n > 12 ? 3 : MARGIN;
    const cell = Math.floor(Math.min(W - safe.left - safe.right - margin * 2, room - fixed - 24) / n);
    const board = cell * n;
    // lo spazio che avanza si divide tra i blocchi
    const gap = Math.max(4, Math.min(24, Math.floor((room - fixed - board) / 5)));
    const y0 = top + Math.floor((room - fixed - board - gap * 3) / 2);
    const cx = Math.round((safe.left + W - safe.right) / 2);
    const boardY = y0 + RULE_H + gap + COUNT_H + gap;
    this.L = {
      W, H, safe, cx, n, cell, board,
      left: safe.left + 16,
      width: Math.min(420, W - safe.left - safe.right - 16),
      rulesY: y0,
      countY: y0 + RULE_H + gap,
      boardX: cx - Math.floor(board / 2),
      boardY,
      footerY: boardY + board + gap + FOOTER_H / 2,
    };
  }

  createHeader() {
    const { L } = this;
    const y = L.safe.top + HEADER_H / 2;
    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, L.safe.top + HEADER_H, L.W, 2);
    new PixelButton(this, L.left + 22, y, { width: 44, height: 44, icon: iconKey('back'), onClick: () => this.leave() });
    const { title } = this.mode;
    const fits = textWidth(title, TEXT_SIZE.normal) <= (L.cx - L.left - 52) * 2;
    pixelText(this, L.cx, y, title, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small }).setOrigin(0.5);
  }

  createRules() {
    const { L } = this;
    const gap = 6;
    const w = Math.floor((L.width - gap * 2) / 3);
    const g = this.add.graphics().fillStyle(hex(COLORS.slate));
    rulesFor(this.mode.per).forEach((rule, i) => {
      const x = L.cx + (i - 1) * (w + gap);
      g.fillRoundedRect(x - w / 2, L.rulesY, w, RULE_H, 6);
      pixelText(this, x, L.rulesY + RULE_H / 2 + 1, rule, { size: TEXT_SIZE.small, align: 'center', wrapWidth: w - 6 }).setOrigin(0.5);
    });
  }

  // Quanti Ayo hai trovato su quanti ce ne sono, e il tempo.
  createCounter() {
    const { L } = this;
    const y = L.countY + COUNT_H / 2;
    const x = L.cx - L.width / 2;
    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRoundedRect(x, L.countY, L.width, COUNT_H, 8);
    if (this.duel) {
      this.createDuelCounter(x, y);
      return;
    }
    const face = this.add.image(x + 26, y, this.faceKey);
    this.counter = pixelText(this, x + 26 + face.width / 2 + 10, y + 1, '').setOrigin(0, 0.5);
    this.clock = pixelText(this, x + L.width - 14, y + 1, clockText(this.match.timeMs), { color: COLORS.mist }).setOrigin(1, 0.5);
    this.updateCounter();
  }

  // Online: a sinistra i miei Ayo trovati, a destra quelli dell'avversario, in mezzo il tempo.
  createDuelCounter(x, y) {
    const { L, duel } = this;
    let rivalFace;
    try {
      rivalFace = faceTexture(this, AYO_ID, duel.equipped && typeof duel.equipped === 'object' ? duel.equipped : null);
    } catch {
      rivalFace = faceTexture(this, null);
    }
    const side = (faceX, textX, origin, face, name, color) => {
      this.add.image(faceX, y, face);
      const chars = Math.floor((L.width / 2 - 72) / TEXT_SIZE.small);
      const label = name.length > chars ? `${name.slice(0, chars - 1)}.` : name;
      pixelText(this, textX, y - 11, label, { size: TEXT_SIZE.small, color }).setOrigin(origin, 0.5);
      return pixelText(this, textX, y + 7, '').setOrigin(origin, 0.5);
    };
    this.counter = side(x + 24, x + 46, 0, this.faceKey, 'Tu', '#4ec8ff');
    this.rival = side(x + L.width - 24, x + L.width - 46, 1, rivalFace, duel.name, '#ff8a7a');
    this.rival.setText(`${duel.theirFound}/${this.total}`);
    this.clock = pixelText(this, L.cx, y + 1, clockText(this.match.timeMs), { size: TEXT_SIZE.small, color: COLORS.mist }).setOrigin(0.5);
    this.updateCounter();
  }

  found() {

    return Object.values(this.match.marks).filter((mark) => mark === 'ayo').length;
  }

  // Ayo da trovare in tutto.
  get total() {
    return this.mode.size * this.mode.per;
  }

  updateCounter() {
    const { total } = this;
    this.counter.setText(`${this.found()}/${total}`).setColor(this.found() === total ? COLORS.grassLight : COLORS.white);
  }

  cellCenter(cell) {
    const { L } = this;
    return {
      x: L.boardX + (cell % L.n) * L.cell + Math.floor(L.cell / 2),
      y: L.boardY + Math.floor(cell / L.n) * L.cell + Math.floor(L.cell / 2),
    };
  }

  // La faccia di Ayo a misura di casella: solo la parte disegnata (la testa nel suo riquadro non è al centro),
  // intera, con lo stesso margine sopra e sotto e centrata di lato. Se ci sta si ingrandisce per un fattore intero;
  // altrimenti si toglie un po' di collo e, se non basta, si rimpicciolisce una volta sola, smussata.
  // La tela è grande quanto la casella, così il centro cade sempre su un pixel intero.
  cellFace() {
    const { cell } = this.L;
    const key = `ayodoku:face:${this.faceKey}:${cell}`;
    if (this.textures.exists(key)) return key;
    const source = this.textures.get(this.faceKey).getSourceImage();
    const face = getTextureBounds(this, this.faceKey) ?? { x: 0, y: 0, width: source.width, height: source.height };
    const room = cell - 2 - facePad(cell) * 2;
    const neck = Math.min(NECK_CUT, Math.max(0, face.height - room));
    const h = face.height - neck;
    const fit = Math.min(room / face.width, room / h);
    const scale = fit >= 1 ? Math.floor(fit) : fit;
    // la misura più vicina con la stessa parità della casella (e di `room`): margini uguali dai due lati
    const even = (size) => room - 2 * Math.round((room - size) / 2);
    const dw = scale >= 1 ? face.width * scale : even(face.width * scale);
    const dh = scale >= 1 ? h * scale : even(h * scale);
    const texture = this.textures.createCanvas(key, cell, cell);
    const ctx = texture.context;
    ctx.imageSmoothingEnabled = scale < 1;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, face.x, face.y, face.width, h, Math.floor((cell - dw) / 2), Math.floor((cell - dh) / 2), dw, dh);
    texture.refresh();
    return key;
  }

  // Casella sotto il dito (la più vicina, se è fuori dalla griglia).
  cellAt(pointer) {
    const { L } = this;
    const col = Phaser.Math.Clamp(Math.floor((pointer.x - L.boardX) / L.cell), 0, L.n - 1);
    const row = Phaser.Math.Clamp(Math.floor((pointer.y - L.boardY) / L.cell), 0, L.n - 1);
    return row * L.n + col;
  }

  createBoard() {
    this.boardReady = true;
    this.countdown?.parts.forEach((part) => part.destroy());
    this.countdown = null;
    const { L } = this;
    const { regions } = this.match.puzzle;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(L.boardX - 2, L.boardY - 2, L.board + 4, L.board + 4);
    regions.forEach((region, c) => {
      const color = REGION_COLORS[region % REGION_COLORS.length];
      const x = L.boardX + (c % L.n) * L.cell;
      const y = L.boardY + Math.floor(c / L.n) * L.cell;
      const s = L.cell - 2;
      g.fillStyle(hex(color)).fillRoundedRect(x + 1, y + 1, s, s, 4);
      g.fillStyle(hex(shade(color, 0.25))).fillRect(x + 5, y + 1, s - 8, 2);
      g.fillStyle(hex(shade(color, -0.25))).fillRect(x + 5, y + s - 1, s - 8, 2);
    });

    // si risponde appena il dito tocca, così il doppio tocco è pronto
    this.add.zone(L.boardX, L.boardY, L.board, L.board).setOrigin(0).setInteractive()
      .on('pointerdown', (pointer) => {
        this.tapCell(this.cellAt(pointer), pointer.downTime, pointer);
      });
    // il dito può uscire dalla griglia mentre trascina: si ascolta tutto lo schermo
    this.input.on('pointermove', (pointer) => this.moveDrag(pointer));
    this.input.on('pointerup', (pointer) => this.endDrag(pointer));
    this.input.on('pointerupoutside', (pointer) => this.endDrag(pointer));
    for (const [cell, mark] of Object.entries(this.match.marks)) this.drawMark(Number(cell), mark);
  }

  createFooter() {
    const { L } = this;
    this.hint = pixelText(this, L.cx, L.footerY, HINT, {
      size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', lineSpacing: 6,
    }).setOrigin(0.5);
  }

  // Disegna (o toglie, con mark null) quello che c'è su una casella.
  drawMark(cell, mark) {
    this.sprites[cell]?.destroy();
    delete this.sprites[cell];
    if (!mark) return null;
    const { x, y } = this.cellCenter(cell);
    const room = this.L.cell - 4;
    let sprite;
    if (mark === 'ayo') {
      const half = Math.floor(this.L.cell / 2);
      sprite = this.add.image(x - half, y - half, this.cellFace()).setOrigin(0);
    } else {
      sprite = this.add.image(x, y, 'ayodoku:x', { auto: 0, wrong: 1, x: 2 }[mark]);
      sprite.setScale(Math.max(1, Math.floor(room / 11)));
    }
    this.sprites[cell] = sprite;
    return sprite;
  }

  setX(cell, on) {
    if (on) this.match.marks[cell] = 'x';
    else delete this.match.marks[cell];
    this.drawMark(cell, on ? 'x' : null);
  }

  tapCell(cell, at, pointer) {
    const game = this.match;
    this.drag = null;
    if (game.over || this.leaving || game.marks[cell] === 'ayo') return;
    if (game.marks[cell] === 'auto') {
      // una X bianca non cambia, ma da lì si può cominciare a trascinare
      this.lastTap.cell = -1;
      this.startDrag(cell, pointer);
      return;
    }
    const double = this.lastTap.cell === cell && at - this.lastTap.at <= DOUBLE_TAP_MS;
    this.lastTap = { cell, at };
    if (double) {
      this.placeAyo(cell);
      return;
    }
    // una X già messa si toglie alzando il dito, perché da lì si può anche cominciare a trascinare
    this.startDrag(cell, pointer);
    if (!game.marks[cell]) this.setX(cell, true);
    playSfx('tick');
  }

  // `before`: com'era la griglia prima di appoggiare il dito.
  startDrag(cell, pointer) {
    this.drag = { id: pointer.id, x: pointer.x, y: pointer.y, start: cell, end: cell, moved: false, before: { ...this.match.marks }, changed: [] };
  }

  // Trascinando si cambia la riga o la colonna (quella verso cui va il dito) dalla prima casella fino al dito:
  // partendo da una casella vuota si riempie di X, partendo da una X grigia le X grigie si tolgono. Partendo da
  // una X bianca decide la prima casella che si può cambiare. Tornando indietro le caselle lasciate tornano
  // com'erano; Ayo e le X bianche non cambiano mai.
  moveDrag(pointer) {
    const { drag, L } = this;
    if (!drag || drag.id !== pointer.id) return;
    // un tocco che scivola appena sulla casella accanto resta un tocco
    if (!drag.moved && Math.hypot(pointer.x - drag.x, pointer.y - drag.y) < L.cell / 2) return;
    const at = this.cellAt(pointer);
    const dx = (at % L.n) - (drag.start % L.n);
    const dy = Math.floor(at / L.n) - Math.floor(drag.start / L.n);
    const across = Math.abs(dx) >= Math.abs(dy);
    const step = across ? Math.sign(dx) : Math.sign(dy) * L.n;
    const count = across ? Math.abs(dx) : Math.abs(dy);
    const end = drag.start + step * count;
    if (end === drag.end) return;
    drag.moved = true;
    drag.end = end;
    this.lastTap.cell = -1;
    const { before } = drag;
    const line = Array.from({ length: count + 1 }, (_, i) => drag.start + step * i)
      .filter((cell) => !before[cell] || before[cell] === 'x');
    const fill = before[line[0]] !== 'x';
    for (const cell of new Set([...drag.changed, ...line])) {
      const on = line.includes(cell) ? fill : before[cell] === 'x';
      if (on !== Boolean(this.match.marks[cell])) this.setX(cell, on);
    }
    drag.changed = line;
    playSfx('tick');
  }

  endDrag(pointer) {
    const { drag } = this;
    if (!drag || drag.id !== pointer.id) return;
    this.drag = null;
    if (drag.before[drag.start] === 'x' && !drag.moved) this.setX(drag.start, false);
  }

  placeAyo(cell) {
    const game = this.match;
    if (!game.puzzle.ayos.includes(cell)) {
      delete game.marks[cell];
      game.wrong = cell;
      // online il risultato arriva dalla sfida (joinDuel)
      if (this.duel) this.duel.wrong();
      else this.finish({ won: false, reason: 'wrong' });
      return;
    }
    game.marks[cell] = 'ayo';
    const sprite = this.drawMark(cell, 'ayo');
    this.tweens.add({ targets: sprite, y: sprite.y - 6, duration: 110, yoyo: true, ease: 'Quad.easeOut' });
    this.crossOut(cell);
    this.updateCounter();
    if (this.found() < this.total) {
      playSfx('coin');
      this.duel?.found(this.found());
    } else if (this.duel) {
      game.over = true;
      game.timeMs = this.duel.elapsed();
      playSfx('coin');
      this.showWaiting();
      this.duel.done(game.timeMs);
    } else {
      this.finish({ won: true, reason: 'first' });
    }
  }

  // X bianche in tutte le caselle escluse da un Ayo trovato: quelle attorno, anche in obliquo, e la sua riga,
  // la sua colonna e il suo colore quando hanno tutti i loro Ayo (con Ayo doppio, due). Prendono anche il
  // posto delle X grigie.
  crossOut(ayo) {
    const { marks, puzzle: { size: n, regions } } = this.match;
    const rowOf = (cell) => Math.floor(cell / n);
    const colOf = (cell) => cell % n;
    const regionOf = (cell) => regions[cell];
    const ayos = Object.keys(marks).filter((cell) => marks[cell] === 'ayo').map(Number);
    const full = [rowOf, colOf, regionOf].filter((of) => ayos.filter((cell) => of(cell) === of(ayo)).length === this.mode.per);
    regions.forEach((_, cell) => {
      const dy = Math.abs(rowOf(cell) - rowOf(ayo));
      const dx = Math.abs(colOf(cell) - colOf(ayo));
      const excluded = (dx < 2 && dy < 2) || full.some((of) => of(cell) === of(ayo));
      if (!excluded || marks[cell] === 'ayo' || marks[cell] === 'auto') return;
      marks[cell] = 'auto';
      this.drawMark(cell, 'auto');
    });
  }

  finish(result) {
    this.match.over = true;
    this.match.result = result;
    this.drag = null;
    if (!this.boardReady) this.createBoard();
    this.showSolution(true);
  }

  // Fine partita: si vede dov'erano gli Ayo mancanti (sbiaditi) e, se c'è, la casella sbagliata.
  showSolution(animate) {
    const { L } = this;
    const { puzzle, marks, wrong, result: { won, reason } } = this.match;
    this.hint.destroy();
    for (const c of puzzle.ayos) if (marks[c] !== 'ayo') this.drawMark(c, 'ayo').setAlpha(0.6);
    if (wrong !== null) {
      const { x, y } = this.cellCenter(wrong);
      this.add.graphics().lineStyle(3, 0xffffff).strokeRoundedRect(x - L.cell / 2, y - L.cell / 2, L.cell, L.cell, 5);
      this.drawMark(wrong, 'wrong').setDepth(1);
    }
    if (animate) {
      playSfx(won ? 'finalLap' : 'gameover');
      if (won) {
        puzzle.ayos.forEach((c, i) => {
          const s = this.sprites[c];
          this.tweens.add({ targets: s, y: s.y - 8, delay: 150 + i * 60, duration: 140, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
        });
      } else if (wrong !== null) {
        this.cameras.main.shake(220, 0.012);
      }
    }
    const message = this.duel ? this.withRival(ENDINGS[won ? 'won' : 'lost'][reason] ?? '') : won ? 'Li hai trovati tutti!' : 'Lì non c\'era Ayo: hai perso!';
    pixelText(this, L.cx, L.footerY - FOOTER_H / 2 + 2, message, {
      size: TEXT_SIZE.small, color: won ? COLORS.grassLight : LOSE,
    }).setOrigin(0.5);
    new PixelButton(this, L.cx, L.footerY + 8, {
      width: evenDown(Math.min(240, L.width)),
      height: 44,
      label: 'Continua',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.toResults(),
    });
  }

  toResults() {
    const { timeMs, result: { won, reason } } = this.match;
    const { score } = this.mode;
    const found = this.found();
    // online si può vincere anche senza finire la mappa: niente premio della velocità, e il tempo non va in classifica
    const complete = found === this.total;
    const { max, perSecond } = score.fast;
    const fast = won && complete ? Math.max(0, max - Math.floor(timeMs / 1000) * perSecond) : 0;
    const time = Math.round(timeMs);
    const online = this.duel ? {
      online: true, opponent: this.duel.name, opponentFound: this.duel.theirFound, reason, forfeit: ['quit', 'lost', 'dropped'].includes(reason),
    } : {};
    this.duel?.leave();
    goTo(this, 'Results', {
      minigameId: this.minigameId,
      score: found * score.ayo + (won ? score.win + fast : 0),
      stats: { mode: this.mode.id, won, found, total: this.total, ...(won && !complete ? { playedMs: time } : { timeMs: time }), ...online },
    });
  }

  // Indietro: a partita finita si va ai Risultati, a metà si chiede conferma.
  leave() {
    if (this.match.result) this.toResults();
    else if (this.duel) this.leaveDuel();
    else if (!Object.keys(this.match.marks).length) goTo(this, 'AyodokuSetup');
    else confirmDialog(this, { message: 'Vuoi uscire? La partita non conta', confirmLabel: 'Esci', onConfirm: () => goTo(this, 'AyodokuSetup') });
  }

  // Online uscire vuol dire perdere.
  leaveDuel() {
    if (this.match.over) return; // un attimo: sta arrivando il risultato
    confirmDialog(this, {
      message: `Se esci vince ${this.duel.name}`,
      confirmLabel: 'Abbandona',
      onConfirm: () => {
        if (this.match.over) return; // intanto è finita
        this.match.over = true;
        this.match.result = { won: false, reason: 'quit' };
        this.toResults();
      },
    });
  }
}
