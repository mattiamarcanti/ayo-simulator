// Classifica di tutti i giocatori per punti aura, aperta dal pulsante col podio della Home.
// Una riga per giocatore: posizione, il suo Ayo vestito com'è adesso, nome, livello, punti aura, felicità
// e ultimo accesso (o "Online").
// Finché la propria card è più in basso di quello che si vede, una copia resta fissa in fondo, sotto una barra.
// I dati arrivano dal database online (auraLeaderboard in cloud.js): serve internet.
import { COLORS, TEXT_SIZE, levelColors } from '../config.js';
import { defaultEquipped } from '../catalog.js';
import { auraLeaderboard, cloudMessage } from '../cloud/cloud.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { HAPPINESS_DAYS, getHappinessLevel, levelInfo } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { iconKey } from '../ui/icons.js';
import { ScrollArea } from '../ui/ScrollArea.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { evenDown, hex } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const INFO_H = 32; // riga "Sei 3° su 12"
const ROW_H = 100; // il minimo perché ci stia Ayo intero (98 pixel)
const GAP = 6;
const PIN_BOTTOM = 8; // spazio sotto la propria card fissa in fondo
const PIN_GAP = 10; // tra la barra e la card fissa
const PLACE_W = 56; // colonna della posizione
const AYO_W = 50;
const ONLINE_S = 90; // online = attività negli ultimi 90 secondi (il gioco aperto si fa vivo ogni 30)
const TICK_W = 4; // barretta della felicità: 10 tacche da 4 pixel
const PLACE_COLORS = { 1: COLORS.gold, 2: COLORS.white, 3: COLORS.orange }; // oro, argento, bronzo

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
    this.pinned = null; // { box, index }: la propria card fissa in fondo
    this.cameras.main.setBackgroundColor(COLORS.ink);

    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') });
    pixelText(this, this.centerX, midY, 'Classifica').setOrigin(0.5);

    this.info = pixelText(this, this.centerX, headerBottom + 2 + INFO_H / 2, '', { size: TEXT_SIZE.small, color: COLORS.gold })
      .setOrigin(0.5);
    const top = headerBottom + 2 + INFO_H;
    this.scroll = new ScrollArea(this, left, top, this.rowW, this.scale.height - top - safe.bottom);

    this.message = pixelText(this, this.centerX, top + 80, '', {
      size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: this.rowW,
    }).setOrigin(0.5);
    this.retry = new PixelButton(this, this.centerX, top + 150, {
      width: 160, height: 48, label: 'Riprova', onClick: () => this.loadPlayers(),
    });

    restartOnResize(this);
    enterScene(this);
    this.loadPlayers();
  }

  async loadPlayers() {
    this.retry.setVisible(false);
    this.message.setText('Carico la classifica...');
    // la scena si può chiudere o ricostruire mentre si aspetta: vale solo l'ultima richiesta
    const request = {};
    this.request = request;
    const result = await auraLeaderboard();
    if (this.request !== request || !this.sys.isActive()) return;
    if (!result.ok) {
      this.message.setText(cloudMessage(result.error));
      this.retry.setVisible(result.error !== 'disabled' && result.error !== 'no_player');
      return;
    }
    this.message.setText(result.rows.length ? '' : 'Ancora nessun giocatore.');
    this.players = result.rows;
    const me = this.players.find((p) => p.is_me);
    if (me) this.info.setText(`Sei ${me.place}° su ${this.players.length}`);
    this.scroll.setContentHeight(this.players.length * (ROW_H + GAP) - GAP + MARGIN);
    if (me) this.createPinned(me);
    this.showRows();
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
      size: player.place < 1000 ? TEXT_SIZE.normal : TEXT_SIZE.small,
      color: PLACE_COLORS[player.place] ?? COLORS.mist,
      add: false,
    }).setOrigin(0.5));

    // i suoi vestiti; chi non ha ancora un salvataggio online ha quelli di partenza
    const ayoX = PLACE_W + AYO_W / 2;
    g.fillStyle(hex(COLORS.ink), 0.35).fillEllipse(ayoX, ROW_H - 5, 36, 6);
    row.add(new AyoSprite(this, ayoX, ROW_H - 1, player.equipped ?? defaultEquipped(), { scale: 1 }));

    const textX = PLACE_W + AYO_W + 10;
    const name = String(player.player_name ?? '?');
    const fits = name.length * TEXT_SIZE.normal <= w - textX - 8;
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
    if (online) g.fillStyle(hex(COLORS.grassLight)).fillCircle(textX + 4, 86, 4);
    row.add(pixelText(this, textX + (online ? 14 : 0), 87, online ? 'Online' : lastSeen(player.seen_seconds), {
      ...small, color: online ? COLORS.grassLight : COLORS.mist,
    }).setOrigin(0, 0.5));
    return row;
  }

  update() {
    if (this.players.length && this.scroll.scrollY !== this.shownAt) this.showRows();
  }
}
