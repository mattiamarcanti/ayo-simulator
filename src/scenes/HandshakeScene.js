// Handshake con Ayo: uno al giorno, alza la felicità di 1 e dà +1 a una statistica (vedi doHandshake in save.js).
// Si vedono solo due braccia (i disegni dell'autore in assets/handshake/, sullo sfondo blu scuro del
// gioco): quella di Ayo dall'angolo in basso a sinistra e la mia da destra (HandshakeArms). A ogni visita
// capita a caso uno dei tipi di handshake di HANDSHAKE_TYPES (src/handshakes/types.js).
// Il tipo chiama commitHandshake() quando il giocatore ha fatto la sua mossa (l'handshake si salva subito)
// e completeHandshake() a fine animazione: compare la statistica che è salita (la barra passa dal valore
// di prima a quello nuovo, l'aumento in viola), poi si torna alla Home con { shook: true }.
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { AYO_ID, STAT_GROUPS, ayoGroupBonus, statGain, statLabel, statValues } from '../characters.js';
import { battleTexts } from '../minigames/ayoRoyale/kits.js';
import { HandshakeArms } from '../handshakes/HandshakeArms.js';
import { loadArmImages } from '../handshakes/arms.js';
import { HANDSHAKE_TYPES, getHandshakeType } from '../handshakes/types.js';
import { canHandshake, doHandshake } from '../save.js';
import { PixelButton } from '../ui/Button.js';
import { iconKey } from '../ui/icons.js';
import { getSafeArea } from '../ui/safeArea.js';
import { STAT_BAR_H, drawStatBar } from '../ui/statBar.js';
import { pixelText, textWidth } from '../ui/text.js';
import { even, hex, pickRandom } from '../utils.js';
import { enterScene, goTo, restartOnResize } from './nav.js';

const MARGIN = 16;
const HEADER_H = 56;
const PANEL_H = 96; // pannello in basso con i comandi (sopra la safe area); copre la fine degli avambracci
const NOTICE_MS = 3200; // quanto resta la statistica prima di tornare alla Home
const GROW_DELAY = 450; // la barra cresce dopo che il riquadro è comparso
const GROW_MS = 800;
const BONUS_ROW = 44; // altezza di una statistica nel riquadro
const VALUE_W = 12 * TEXT_SIZE.small; // posto per il valore: "8,76 (+0,16)"
// Righe che partono da (x, y) a raggiera, da r0 a r1: `rays` righe spesse `width`, la prima all'angolo `turn`.
function drawBurstLines(g, x, y, r0, r1, rays, width, color, turn = 0) {
  g.lineStyle(width, color);
  for (let i = 0; i < rays; i++) {
    const a = turn + (i / rays) * Math.PI * 2;
    g.lineBetween(x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1);
  }
}

export class HandshakeScene extends Phaser.Scene {
  constructor() {
    super('Handshake');
  }

  // { type } tiene lo stesso handshake quando la scena si ricostruisce (rotazione); altrimenti uno a caso
  init(data) {
    this.typeId = getHandshakeType(data?.type)?.id ?? pickRandom(HANDSHAKE_TYPES).id;
  }

  // i disegni delle braccia si caricano la prima volta che si apre la pagina
  preload() {
    loadArmImages(this, getHandshakeType(this.typeId).Game.FRAMES);
  }

  create() {
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const left = safe.left + MARGIN;
    const right = W - safe.right - MARGIN;
    const headerBottom = safe.top + HEADER_H;
    const panelTop = H - safe.bottom - PANEL_H;
    const cx = Math.round(W / 2);
    const type = getHandshakeType(this.typeId);
    this.committed = false;
    this.stats = undefined;
    this.attempts = 1; // tentativi prima di riuscirci (il Ciocco fa riprovare finché non esce il verde)
    this.cameras.main.setBackgroundColor(COLORS.ink);

    this.arms = new HandshakeArms(this, { W, top: headerBottom, bottom: panelTop });

    // pannello in basso e intestazione, sopra alle braccia
    const g = this.add.graphics().setDepth(30);
    g.fillStyle(hex(COLORS.ink)).fillRect(0, panelTop, W, H - panelTop);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, panelTop, W, 2);
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, W, headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') }).setDepth(31);
    pixelText(this, cx, midY - 8, 'HANDSHAKE').setOrigin(0.5).setDepth(31);
    pixelText(this, cx, midY + 12, type.name, { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5).setDepth(31);

    this.panel = { x: left, y: panelTop + 8, w: right - left };
    this.stageTop = headerBottom;
    this.noticeX = cx;
    this.noticeY = Math.round(panelTop + PANEL_H / 2 - 8);
    this.noticeW = even(Math.min(right - left, 280));

    this.handshake = new type.Game(this, this.arms, this.panel);
    if (canHandshake()) {
      this.handshake.start();
    } else {
      pixelText(this, cx, this.noticeY, 'Handshake già fatto oggi.\nTorna domani!', {
        size: TEXT_SIZE.small,
        color: COLORS.mist,
        align: 'center',
      }).setOrigin(0.5).setDepth(31);
    }

    this.events.once('shutdown', () => this.handshake.destroy());
    restartOnResize(this, () => ({ type: this.typeId }));
    enterScene(this);
  }

  update(time, delta) {
    this.handshake?.update(time, delta);
    this.arms?.sync(time);
  }

  // Il giocatore ha fatto la sua mossa: l'handshake si salva subito (anche se poi si esce prima della fine).
  commitHandshake() {
    if (this.committed) return;
    this.committed = true;
    // valori di prima, per far crescere la barra da lì
    this.before = Object.fromEntries(Object.keys(STAT_GROUPS).map((g) => [g, { values: statValues(AYO_ID, g), bonus: ayoGroupBonus(g) }]));
    this.stats = doHandshake({ type: this.typeId, attempts: this.attempts });
  }

  // Fine dell'animazione: le statistiche che sono salite, poi la Home.
  completeHandshake() {
    if (!this.stats) {
      goTo(this, 'Home');
      return;
    }
    playSfx('powerup');
    this.showBonus(this.stats, this.before);
    this.time.delayedCall(NOTICE_MS, () => goTo(this, 'Home', { shook: true }));
  }

  wait(ms) {
    return new Promise((resolve) => this.time.delayedCall(ms, resolve));
  }

  // Scritta dell'esito sopra le mani ("CIOCC!", "MANCATO!"): compare con un rimbalzo, poi sale e sparisce.
  outcomeLabel(text, color, x, y) {
    const size = textWidth(text, TEXT_SIZE.big) <= this.scale.width - 32 ? TEXT_SIZE.big : TEXT_SIZE.normal;
    const t = pixelText(this, x, Math.max(y, this.stageTop + 28), text, { size, color }).setOrigin(0.5).setDepth(50);
    t.setShadow(3, 3, COLORS.ink, 0, false, true);
    const pop = Math.max(1, Math.min(1.8, (this.scale.width - 16) / t.width)); // senza uscire dallo schermo
    this.tweens.add({ targets: t, scale: { from: pop, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: t, y: t.y - 16, alpha: 0, delay: 900, duration: 500, onComplete: () => t.destroy() });
    return t;
  }

  // Colpo tra le mani. Con `strong` (il ciocco) compaiono i raggi di luce del disegno e volano via delle
  // schegge (`rays`: quali raggi, vedi FRAMES in arms.js); altrimenti solo qualche riga bianca corta.
  // `size` allarga le righe.
  impactBurst(x, y, strong, size = 1, rays = 'rays') {
    const S = this.arms.S * size;
    if (!strong) {
      const lines = this.add.graphics({ x, y }).setDepth(25);
      drawBurstLines(lines, 0, 0, 12 * S, 17 * S, 6, S, 0xffffff, -Math.PI / 3);
      lines.setScale(0.5);
      this.tweens.add({ targets: lines, scale: 1.1, duration: 180, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: lines, alpha: 0, scale: 1.35, delay: 120, duration: 260, onComplete: () => lines.destroy() });
      return;
    }
    this.arms.showRays(true, true, rays);
    // schegge: quadratini di pixel che volano via
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 26 * S * (0.6 + Math.random() * 0.6);
      const bit = this.add.rectangle(x, y, 2 * S, 2 * S, pickRandom([0xffffff, hex(COLORS.gold), 0xffe6cc])).setDepth(26);
      this.tweens.add({
        targets: bit,
        x: x + Math.cos(a) * d,
        y: y + Math.sin(a) * d,
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => bit.destroy(),
      });
    }
  }

  // Riquadro in basso: le due statistiche salite (una di Ayo Volley, una di Ayo Battle), ognuna con
  // la barra che passa dal valore di prima al nuovo, e la felicità che sale.
  showBonus({ stat, battle }, before) {
    const w = this.noticeW;
    const stats = [stat, battle].filter(Boolean);
    const h = 46 + Math.max(1, stats.length) * BONUS_ROW;
    const parts = [];
    const bg = new Phaser.GameObjects.Graphics(this);
    bg.fillStyle(hex(COLORS.purple));
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    bg.fillStyle(hex(COLORS.ink), 0.95);
    bg.fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 6);
    parts.push(bg);

    const rows = stats.map((id, i) => this.bonusRow(id, before, w, -h / 2 + 20 + i * BONUS_ROW));
    for (const row of rows) parts.push(...row.parts);
    if (!rows.length) {
      parts.push(pixelText(this, 0, -12, 'Statistiche al massimo!', { size: TEXT_SIZE.small, color: COLORS.purple, add: false }).setOrigin(0.5));
    }
    parts.push(pixelText(this, 0, h / 2 - 18, 'Felicità +1', { size: TEXT_SIZE.small, color: COLORS.grassLight, add: false }).setOrigin(0.5));

    // il riquadro cresce verso l'alto: il bordo in basso resta sempre allo stesso posto
    const y = Math.round(this.noticeY + 50 - h / 2);
    const box = this.add.container(this.noticeX, y + 16, parts).setDepth(100).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: box, y, scale: 1, alpha: 1, duration: 280, ease: 'Back.easeOut' });
    if (!rows.length) return;

    this.tweens.addCounter({
      from: 0,
      to: 1,
      delay: GROW_DELAY,
      duration: GROW_MS,
      ease: 'Sine.easeInOut',
      onUpdate: (tween) => rows.forEach((row) => row.show(tween.getValue())),
      onComplete: () => {
        playSfx('coin');
        for (const { show, valueText, flash } of rows) {
          show(1);
          this.tweens.add({ targets: valueText, scale: 1.2, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
          this.tweens.add({ targets: flash, alpha: { from: 1, to: 0 }, duration: 220, repeat: 2 });
        }
      },
    });
  }

  // Una statistica del riquadro: "+1 Schiacciata" o "+69 Vita" (l'aumento vero), e sotto la barra (l'aumento in viola, come nella sezione
  // Personaggi). show(p) la disegna a che punto è della crescita, da 0 a 1.
  bonusRow(stat, before, w, y) {
    const [group, key] = stat.split('.');
    const label = `+${statGain(stat)} ${statLabel(stat)}`;
    const size = textWidth(label, TEXT_SIZE.normal) <= w - 24 ? TEXT_SIZE.normal : TEXT_SIZE.small;
    const title = pixelText(this, 0, y, label, { size, color: COLORS.purple, add: false }).setOrigin(0.5);

    // barra: da (valore, bonus) di prima a quelli di adesso
    const from = { value: before[group].values[key], bonus: before[group].bonus[key] ?? 0 };
    const to = { value: statValues(AYO_ID, group)[key], bonus: ayoGroupBonus(group)[key] ?? 0 };
    // il valore scritto prima e dopo: "83 (+2)", o per Ayo Battle quello vero, "5269 (+69)"
    const write = ({ value, bonus }) => {
      if (group !== 'battle') return bonus > 0 ? `${value} (+${bonus})` : String(value);
      const t = battleTexts(AYO_ID, { [key]: bonus })[key];
      return t.extra ? `${t.text} (${t.extra})` : t.text;
    };
    const texts = { from: write(from), to: write(to) };
    const barW = w - 32 - VALUE_W - 8;
    const barX = -w / 2 + 16;
    const barY = y + 14;
    const bar = new Phaser.GameObjects.Graphics(this);
    const valueText = pixelText(this, barX + barW + 8, barY + STAT_BAR_H / 2, '', { size: TEXT_SIZE.small, add: false }).setOrigin(0, 0.5);
    const show = (p) => {
      const at = (k) => from[k] + (to[k] - from[k]) * p;
      bar.clear();
      drawStatBar(bar, barX, barY, barW, at('value'), at('bonus'), from.value);
      valueText.setText(p >= 1 ? texts.to : texts.from);
      valueText.setColor(p >= 1 || from.bonus > 0 ? COLORS.purple : COLORS.white);
    };
    show(0);
    // il pezzo nuovo (+1 su 100 è solo un paio di pixel) lampeggia alla fine della crescita
    const inner = barW - 2;
    const end = barX + 1 + Math.round((inner * to.value) / 100);
    const piece = Math.max(3, Math.round((inner * (to.value - from.value)) / 100));
    const flash = new Phaser.GameObjects.Rectangle(this, end - piece, barY - 2, piece, STAT_BAR_H + 4, hex(COLORS.white))
      .setOrigin(0).setAlpha(0);
    return { parts: [title, bar, flash, valueText], show, valueText, flash };
  }
}
