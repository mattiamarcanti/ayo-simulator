// Classifica, aperta dal pulsante col podio della Home. Due schede:
// - GIOCATORI: tutti i giocatori per punti aura;
// - RECORD: i migliori di ogni minigioco (nome e punteggio) e i tempi più bassi di Ayodoku e di Ayo Kart
//   (un circuito o una modalità alla volta: si cambia con le frecce).
//   Sotto ogni punteggio: quello di base e il moltiplicatore della felicità di quella partita.
//
// Giocatori: una riga per giocatore: posizione, il suo Ayo vestito com'è adesso davanti al suo sfondo, nome, livello, punti aura, felicità
// e ultimo accesso (o "Online", col minigioco se sta facendo una partita: "Online su Ayo Kart").
// Finché la propria card è più in basso di quello che si vede, una copia resta fissa in fondo, sotto una barra.
// Record: un riquadro per classifica coi primi TOP e, se si è più in basso, la propria riga staccata sotto.
// I dati arrivano dal database online (auraLeaderboard e gameRecords in cloud.js): serve internet.
import { COLORS, HAPPINESS_SCORE_STEP, TEXT_SIZE, levelColors } from '../config.js';
import { backgroundWindow } from '../backgrounds.js';
import { defaultEquipped, getItem } from '../catalog.js';
import { auraLeaderboard, cloudMessage, gameRecords, getPlayer } from '../cloud/cloud.js';
import { AyoSprite, petRoom } from '../components/AyoSprite.js';
import { playSfx } from '../audio/sfx.js';
import { MINIGAMES, getMinigame } from '../minigames/registry.js';
import { MINIGAME_ID as AYODOKU, clockText } from '../minigames/ayodoku/AyodokuScene.js';
import { MINIGAME_ID as AYO_KART, timeText } from '../minigames/ayoKart/AyoKartScene.js';
import { MODES as AYODOKU_MODES } from '../minigames/ayodoku/modes.js';
import { CIRCUITS, CIRCUIT_IDS } from '../minigames/ayoKart/track.js';
import { HAPPINESS_DAYS, formatMultiplier, getHappinessLevel, levelInfo } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { iconKey } from '../ui/icons.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText, textWidth } from '../ui/text.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const TABS = [['players', 'Giocatori'], ['records', 'Record']];
const TAB_H = 44;
const TAB_GAP = 8;
const INFO_H = 28; // riga "Sei 3° su 12"
const ROW_H = 104; // il minimo perché ci stia Ayo intero (98 pixel) col terreno sotto i piedi
const GAP = 6;
const PIN_BOTTOM = 8; // spazio sotto la propria card fissa in fondo
const PIN_GAP = 10; // tra la barra e la card fissa
const PLACE_W = 40; // colonna della posizione
const AYO_W = 66; // riquadro con lo sfondo e Ayo davanti
const AYO_FEET = 4; // terreno che si vede sotto i piedi
// riquadri dei record
const TOP = 10; // righe per classifica
const KART_TOP = 4; // righe per circuito nei tempi di Ayo Kart
const BOARD_HEAD = 56; // icona (36×36), nome del minigioco e cosa si misura
const LINE_H = 26;
const LINE2_H = 14; // in più per la riga piccola "Base 17.069 ×1.6"
const PICKER_H = 40; // riga con le frecce per scegliere il circuito o la modalità
const BOARD_PAD = 8;
const BOARD_GAP = 12;
const ONLINE_S = 90; // online = attività negli ultimi 90 secondi (il gioco aperto si fa vivo ogni 30)
const TICK_W = 4; // barretta della felicità: 10 tacche da 4 pixel
const PLACE_COLORS = { 1: COLORS.gold, 2: COLORS.white, 3: COLORS.orange }; // oro, argento, bronzo

// 12500 -> "12.500"
const thousands = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+$)/g, '.');

// Quanto tempo fa, corto: "Visto 12 min fa".
function lastSeen(seconds) {
  if (seconds == null) return 'Mai visto';
  const minutes = Math.max(1, Math.floor(seconds / 60));
  if (minutes < 60) return `Visto ${minutes} min fa`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "Visto un'ora fa" : `Visto ${hours} ore fa`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Visto un giorno fa' : `Visto ${days} giorni fa`;
}

export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super('Leaderboard');
  }

  init(data) {
    this.tab = TABS.some(([key]) => key === data?.tab) ? data.tab : 'players';
    this.circuit = CIRCUITS[data?.circuit] ? data.circuit : CIRCUIT_IDS[0]; // circuito dei tempi di Ayo Kart
    // modalità mostrata per ogni minigioco che ne ha più di una (Ayo Battle, Ayodoku): id del minigioco -> modalità
    this.modes = Object.fromEntries(MINIGAMES.filter((game) => game.modes).map((game) => [game.id, game.modes.find(({ id }) => id === data?.modes?.[game.id]) ?? game.modes[0]]));
  }

  create() {
    const W = this.scale.width;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    this.centerX = Math.round(W / 2);
    this.rowW = evenDown(right - left);
    this.players = [];
    this.rows = new Map(); // righe già create: indice -> Container
    this.shownAt = null;
    this.results = {}; // risposte già arrivate, per scheda: cambiando scheda non si riscaricano
    this.pinned = null; // { box, index }: la propria card fissa in fondo
    this.cameras.main.setBackgroundColor(COLORS.ink);

    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') });
    pixelText(this, this.centerX, midY, 'Classifica').setOrigin(0.5);

    const tabsTop = headerBottom + 2 + TAB_GAP;
    const tabW = evenDown((this.rowW - TAB_GAP) / 2);
    const tabFont = Math.max(...TABS.map(([, label]) => label.length)) * TEXT_SIZE.normal <= tabW - 8 ? TEXT_SIZE.normal : TEXT_SIZE.small;
    this.tabButtons = TABS.map(([key, label], i) => new PixelButton(this, left + tabW / 2 + i * (tabW + TAB_GAP), tabsTop + TAB_H / 2, {
      width: tabW, height: TAB_H, label, fontSize: tabFont, onClick: () => this.openTab(key),
    }));

    const infoTop = tabsTop + TAB_H;
    this.info = pixelText(this, this.centerX, infoTop + INFO_H / 2, '', { size: TEXT_SIZE.small, color: COLORS.gold })
      .setOrigin(0.5);
    const top = infoTop + INFO_H;
    this.scroll = new ScrollArea(this, left, top, this.rowW, this.scale.height - top - safe.bottom);

    this.message = pixelText(this, this.centerX, top + 80, '', {
      size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: this.rowW,
    }).setOrigin(0.5);
    this.retry = new PixelButton(this, this.centerX, top + 150, {
      width: 160, height: 48, label: 'Riprova', onClick: () => this.loadTab(),
    });

    restartOnResize(this, () => ({ tab: this.tab, circuit: this.circuit, modes: Object.fromEntries(Object.entries(this.modes).map(([game, { id }]) => [game, id])) }));
    enterScene(this);
    this.loadTab();
  }

  openTab(tab) {
    if (this.tab === tab) return;
    this.tab = tab;
    playSfx('tick');
    this.loadTab();
  }

  // Svuota l'elenco e mostra la scheda scelta (la prima volta scarica i dati).
  async loadTab() {
    const { tab } = this;
    this.tabButtons.forEach((button, i) => button.setHighlighted(TABS[i][0] === tab));
    this.scroll.clear();
    this.rows.clear();
    this.players = [];
    this.shownAt = null;
    this.pinned?.box.destroy();
    this.pinned = null;
    this.info.setText('');
    this.retry.setVisible(false);
    this.message.setText('Carico la classifica...');
    // la scena si può chiudere o ricostruire mentre si aspetta: vale solo l'ultima richiesta
    const request = {};
    this.request = request;
    const result = this.results[tab]
      ?? await (tab === 'records' ? gameRecords(MINIGAMES.flatMap((game) => (game.modes ?? [game]).map(({ id }) => id)), AYODOKU_MODES.map(({ id }) => id)) : auraLeaderboard());
    if (this.request !== request || !this.sys.isActive()) return;
    if (!result.ok) {
      this.message.setText(cloudMessage(result.error));
      this.retry.setVisible(result.error !== 'disabled' && result.error !== 'no_player');
      return;
    }
    this.results[tab] = result;
    if (tab === 'records') this.showRecords(result);
    else this.showPlayers(result);
  }

  showPlayers(result) {
    this.message.setText(result.rows.length ? '' : 'Ancora nessun giocatore.');
    this.players = result.rows;
    const me = this.players.find((p) => p.is_me);
    if (me) this.info.setText(`Sei ${me.place}° su ${this.players.length}`);
    this.scroll.setContentHeight(this.players.length * (ROW_H + GAP) - GAP + MARGIN);
    if (me) this.createPinned(me);
    this.showRows();
  }

  // Scheda RECORD: un riquadro per minigioco, nell'ordine del registro; sotto Ayo Kart e Ayodoku anche i tempi.
  showRecords({ scores, times, kartTimes }) {
    this.message.setText('');
    this.info.setText('I migliori di ogni minigioco');
    let y = 0;
    for (const game of MINIGAMES) {
      game.createIcon?.(this);
      const mode = this.modes[game.id];
      const picker = mode ? { name: mode.name, step: (step) => this.stepMode(game, step) } : null;
      y = this.addBoard(y, game, 'Punteggio più alto', scores[mode?.id ?? game.id], (row) => thousands(row.best_score), { picker });
      if (game.id === AYO_KART) {
        const list = kartTimes?.filter((row) => row.circuit === this.circuit);
        const circuits = { name: CIRCUITS[this.circuit].name.replace(/^Circuito di /, ''), step: (step) => this.stepCircuit(step) };
        y = this.addBoard(y, game, 'Tempo più basso', list, (row) => timeText(row.best_ms / 1000), { picker: circuits, top: KART_TOP });
      }
      if (game.id === AYODOKU) y = this.addBoard(y, game, 'Tempo più basso', times[mode.id], (row) => clockText(row.best_ms), { picker });
    }
    this.scroll.setContentHeight(y - BOARD_GAP + MARGIN);
  }

  // Passa al circuito prima o dopo.
  stepCircuit(step) {
    const n = CIRCUIT_IDS.length;
    this.circuit = CIRCUIT_IDS[(CIRCUIT_IDS.indexOf(this.circuit) + step + n) % n];
    this.redrawRecords();
  }

  // Passa alla modalità prima o dopo di un minigioco (in Ayodoku vale per punteggi e tempi).
  stepMode({ id, modes }, step) {
    const n = modes.length;
    this.modes[id] = modes[(modes.indexOf(this.modes[id]) + step + n) % n];
    this.redrawRecords();
  }

  // L'elenco si rifà e resta allo stesso punto dello scorrimento.
  redrawRecords() {
    playSfx('tick');
    const { scrollY } = this.scroll;
    this.scroll.clear();
    this.showRecords(this.results.records);
    this.scroll.setScroll(scrollY);
  }

  // Il nome del circuito o della modalità tra due frecce (picker: { name, step(±1) }), sulla riga che comincia a y dentro il riquadro `board`.
  addPicker(board, y, picker) {
    const w = this.rowW;
    const cy = y + PICKER_H / 2;
    const { name } = picker;
    const size = textWidth(name, TEXT_SIZE.normal) <= w - 88 ? TEXT_SIZE.normal : TEXT_SIZE.small;
    board.add(pixelText(this, w / 2, cy, name, { size, add: false }).setOrigin(0.5));
    for (const step of [-1, 1]) {
      const ax = step < 0 ? 26 : w - 26;
      const arrow = new Phaser.GameObjects.Graphics(this);
      arrow.fillStyle(hex(COLORS.gold)).fillTriangle(ax - 6 * step, cy - 9, ax - 6 * step, cy + 9, ax + 6 * step, cy);
      const zone = new Phaser.GameObjects.Zone(this, ax, cy, 52, 44).setInteractive({ useHandCursor: true });
      // vale alzando il dito, se non si stava scorrendo
      zone.on('pointerup', () => {
        if (this.scroll.drag && !this.scroll.drag.moved) picker.step(step);
      });
      board.add([arrow, zone]);
    }
  }

  // Un riquadro dei record (picker: con le frecce per cambiare circuito o modalità in alto; top: quante righe). Restituisce dove comincia quello dopo.
  addBoard(y, game, subtitle, list, valueOf, { picker = null, top = TOP } = {}) {
    const w = this.rowW;
    const mine = getPlayer()?.name;
    const shown = (list ?? []).slice(0, top);
    const me = (list ?? []).slice(top).find((row) => row.player_name === mine);
    const small = { size: TEXT_SIZE.small, add: false };
    const board = new Phaser.GameObjects.Container(this, 0, y);
    const g = new Phaser.GameObjects.Graphics(this);
    board.add(g);

    board.add(new Phaser.GameObjects.Image(this, 10, 10, game.icon).setOrigin(0));
    board.add(pixelText(this, 56, 21, game.name, {
      size: textWidth(game.name, TEXT_SIZE.normal) <= w - 56 - 8 ? TEXT_SIZE.normal : TEXT_SIZE.small, add: false,
    }).setOrigin(0, 0.5));
    board.add(pixelText(this, 56, 39, subtitle, { ...small, color: COLORS.mist }).setOrigin(0, 0.5));

    let lineY = BOARD_HEAD;
    if (picker) {
      this.addPicker(board, lineY, picker);
      lineY += PICKER_H;
    }
    const addLine = (row) => {
      const isMe = row.player_name === mine;
      const midY = lineY + LINE_H / 2;
      // col moltiplicatore la riga è più alta: sotto al nome c'è il punteggio prima della felicità
      const mult = Number(row.multiplier) || 0;
      const h = LINE_H + (mult ? LINE2_H : 0);
      lines.push({ y: lineY, h, isMe });
      board.add(pixelText(this, 28, lineY + h / 2, String(row.place), { ...small, color: PLACE_COLORS[row.place] ?? COLORS.mist }).setOrigin(0.5));
      const name = String(row.player_name ?? '?');
      const text = valueOf(row);
      // se non ci stanno, prima diventa piccolo il nome e poi anche il valore
      const roomy = 48 + textWidth(name, TEXT_SIZE.small) + 8 + textWidth(text, TEXT_SIZE.normal) <= w - 12;
      const value = pixelText(this, w - 12, midY, text, {
        size: roomy ? TEXT_SIZE.normal : TEXT_SIZE.small, color: COLORS.gold, add: false,
      }).setOrigin(1, 0.5);
      const fits = textWidth(name, TEXT_SIZE.normal) <= w - 12 - value.width - 8 - 48;
      board.add([value, pixelText(this, 48, midY, name, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small, add: false }).setOrigin(0, 0.5)]);
      if (mult) {
        const base = pixelText(this, 48, midY + 17, `Base ${thousands(row.base_score)}`, { ...small, color: COLORS.mist }).setOrigin(0, 0.5);
        const mood = getHappinessLevel(Math.round((mult - 1) / HAPPINESS_SCORE_STEP));
        board.add([base, pixelText(this, w - 12, midY + 17, `Felicità ${formatMultiplier(mult)}`, { ...small, color: mood.color }).setOrigin(1, 0.5)]);
      }
      lineY += h;
    };
    const lines = [];
    shown.forEach(addLine);
    let barY = null;
    if (me) {
      barY = lineY + 4;
      lineY += 10;
      addLine(me);
    }
    if (!shown.length) {
      board.add(pixelText(this, w / 2, lineY + LINE_H / 2, list ? 'Ancora nessun record' : 'Classifica non disponibile', { ...small, color: COLORS.mist }).setOrigin(0.5));
      lineY += LINE_H;
    }

    const height = lineY + BOARD_PAD;
    g.fillStyle(hex(COLORS.slate)).fillRoundedRect(0, 0, w, height, 6);
    g.fillStyle(hex(COLORS.ink)).fillRect(8, BOARD_HEAD - 4, w - 16, 2);
    if (barY !== null) g.fillStyle(hex(COLORS.slateLight)).fillRect(8, barY, w - 16, 2);
    // la propria riga, coi colori della propria card tra i giocatori
    g.fillStyle(hex(COLORS.teal));
    for (const line of lines) if (line.isMe) g.fillRoundedRect(6, line.y, w - 12, line.h, 4);
    this.scroll.add(board);
    return y + height + BOARD_GAP;
  }

  // La propria card fissa in fondo allo schermo, staccata dalla classifica da una barra.
  createPinned(me) {
    const { x, bottom } = this.scroll.rect;
    const W = this.scale.width;
    const y = bottom - PIN_BOTTOM - ROW_H;
    const barY = y - PIN_GAP;
    const g = new Phaser.GameObjects.Graphics(this);
    g.fillStyle(hex(COLORS.ink)).fillRect(0, barY, W, this.scale.height - barY);
    g.fillStyle(hex(COLORS.slateLight)).fillRect(0, barY, W, 4);
    const row = this.createRow(me, y);
    row.x = x;
    this.pinned = { box: this.add.container(0, 0, [g, row]), index: this.players.indexOf(me) };
  }

  // Crea le righe quando servono e nasconde quelle fuori dal riquadro: i giocatori possono essere tanti.
  showRows() {
    const { scrollY, rect } = this.scroll;
    this.shownAt = scrollY;
    const step = ROW_H + GAP;
    // la card fissa sparisce quando quella vera, salendo, arriva nello stesso punto
    if (this.pinned) this.pinned.box.setVisible(this.pinned.index * step - scrollY > rect.height - PIN_BOTTOM - ROW_H);
    const first = Math.max(0, Math.floor(scrollY / step));
    const last = Math.min(this.players.length - 1, Math.floor((scrollY + rect.height) / step));
    for (const [i, row] of this.rows) row.setVisible(i >= first && i <= last);
    for (let i = first; i <= last; i++) {
      if (this.rows.has(i)) continue;
      const row = this.createRow(this.players[i], i * step);
      this.rows.set(i, row);
      this.scroll.add(row);
    }
  }

  createRow(player, y) {
    const w = this.rowW;
    const aura = Math.max(0, Number(player.aura) || 0);
    const { level } = levelInfo(aura);
    const row = new Phaser.GameObjects.Container(this, 0, y);

    const g = new Phaser.GameObjects.Graphics(this);
    if (player.is_me) g.fillStyle(hex(COLORS.gold)).fillRoundedRect(0, 0, w, ROW_H, 6);
    // la propria card è verde acqua col bordo dorato, le altre grigie
    g.fillStyle(hex(player.is_me ? COLORS.teal : COLORS.slate)).fillRoundedRect(2, 2, w - 4, ROW_H - 4, 5);
    row.add(g);

    const small = { size: TEXT_SIZE.small, add: false };
    const midY = ROW_H / 2;
    row.add(pixelText(this, PLACE_W / 2 + 2, midY, String(player.place), {
      size: player.place < 100 ? TEXT_SIZE.normal : TEXT_SIZE.small,
      color: PLACE_COLORS[player.place] ?? COLORS.mist,
      add: false,
    }).setOrigin(0.5));

    // i suoi vestiti e il suo sfondo; chi non ha ancora un salvataggio online ha quelli di partenza
    const equipped = player.equipped ?? defaultEquipped();
    // al centro del riquadro, un po' più a sinistra se accanto ha il Gatto
    const ayoX = PLACE_W + Math.min(AYO_W / 2, AYO_W - 1 - petRoom(this, equipped));
    const feetY = ROW_H - 2 - AYO_FEET;
    row.add(backgroundWindow(this, getItem(equipped.background), { x: PLACE_W, y: 2, w: AYO_W, h: ROW_H - 4 }, feetY));
    row.add(new AyoSprite(this, ayoX, feetY, equipped, { scale: 1 }));

    const textX = PLACE_W + AYO_W + 8;
    const name = String(player.player_name ?? '?');
    const fits = textWidth(name, TEXT_SIZE.normal) <= w - textX - 8;
    row.add(pixelText(this, textX, 16, name, { size: fits ? TEXT_SIZE.normal : TEXT_SIZE.small, add: false })
      .setOrigin(0, 0.5));

    const colors = levelColors(level);
    const label = pixelText(this, textX + 8, 37, `LIVELLO ${level}`, { ...small, color: colors.text }).setOrigin(0, 0.5);
    g.fillStyle(hex(colors.dark)).fillRoundedRect(textX, 29, label.width + 16, 18, 5);
    g.fillStyle(hex(colors.color)).fillRoundedRect(textX, 27, label.width + 16, 18, 5);
    row.add(label);

    row.add(pixelText(this, textX, 57, `${aura} punti aura`, { ...small, color: COLORS.gold }).setOrigin(0, 0.5));

    // felicità: numero e barretta a tacche, col colore dell'umore
    const happiness = Phaser.Math.Clamp(Number(player.happiness) || 0, 0, HAPPINESS_DAYS);
    row.add(pixelText(this, textX, 72, `Felicità ${happiness}/${HAPPINESS_DAYS}`, small).setOrigin(0, 0.5));
    const barX = textX + 14 * TEXT_SIZE.small + 4; // dopo "Felicità 10/10"
    g.fillStyle(hex(COLORS.ink)).fillRect(barX - 1, 67, HAPPINESS_DAYS * (TICK_W + 1) + 1, 9);
    g.fillStyle(hex(getHappinessLevel(happiness).color));
    for (let i = 0; i < happiness; i++) g.fillRect(barX + i * (TICK_W + 1), 68, TICK_W, 7);

    // chi guarda la classifica è per forza online
    const online = player.is_me || (player.seen_seconds != null && player.seen_seconds < ONLINE_S);
    // con una partita in corso: "Online su Ayo Kart". Se è troppo lungo si toglie il pallino, poi la parola "Online"
    const game = online && !player.is_me ? getMinigame(player.playing)?.name : null;
    const fitsAt = (x, text) => x + textWidth(text, TEXT_SIZE.small) <= w - 6;
    let status = online ? 'Online' : lastSeen(player.seen_seconds);
    let dot = online;
    if (game) {
      status = `Online su ${game}`;
      dot = fitsAt(textX + 14, status);
      if (!dot && !fitsAt(textX, status)) {
        status = `Su ${game}`;
        dot = true;
      }
    }
    if (dot) g.fillStyle(hex(COLORS.grassLight)).fillCircle(textX + 4, 86, 4);
    row.add(pixelText(this, textX + (dot ? 14 : 0), 87, status, { ...small, color: online ? COLORS.grassLight : COLORS.mist }).setOrigin(0, 0.5));
    return row;
  }

  update() {
    if (this.players.length && this.scroll.scrollY !== this.shownAt) this.showRows();
  }
}
