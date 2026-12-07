// Handshake "Il Ciocco": una tacca corre avanti e indietro su una barra; toccando lo schermo si ferma.
// - Verde (stretto, non sempre nello stesso punto): 5 perfetto, le mani si battono e si stringono (la
//   stretta coi raggi di luce) e si sente il "ciocco".
// - Giallo (vicino al verde): 5 moscio, le mani si sfiorano e scivolano via, nessun ciocco e niente stretta.
// - Rosso: le mani si mancano.
// L'handshake vale solo col verde: solo allora si salva (felicità +1 e una statistica +1). Col giallo o col
// rosso, finita l'animazione, l'indicatore riparte (con il verde in un altro punto) e si riprova; uscendo
// prima del verde è come non aver fatto l'handshake.
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { pixelText } from '../ui/text.js';
import { hex } from '../utils.js';

// Difficoltà: tempo di una corsa da un capo all'altro della barra, metà larghezza del verde e del giallo
// (in frazioni della barra) e dove può capitare il centro del verde.
export const HIGH_FIVE = { sweepMs: 620, green: 0.032, yellow: 0.14, target: [0.22, 0.78] };

const BAR_H = 18;
const HINT = 'Tocca quando la tacca è sul verde!';
const MISS = { x: -9, y: 14 }; // Rosso: dove va la mia mano (in unità), sotto quella di Ayo
const RETRY = { yellow: 'Quasi! Vale solo il verde, riprova', red: 'Mancato! Vale solo il verde, riprova' };
const ZONES = {
  red: { dark: 0x5a1a24, bright: 0xff4a5a },
  yellow: { dark: 0x6a5410, bright: 0xffd23f },
  green: { dark: 0x1f5a26, bright: 0x7dff6b },
};

export class HighFive {
  static FRAMES = ['open', 'reach', 'touch', 'clasp', 'rays']; // fotogrammi da caricare (arms.js)

  // panel: { x, y, w } zona dei comandi (in basso); arms: HandshakeArms
  constructor(scene, arms, panel) {
    this.scene = scene;
    this.arms = arms;
    this.panel = panel;
    this.target = Phaser.Math.FloatBetween(HIGH_FIVE.target[0], HIGH_FIVE.target[1]);
    this.value = 0;
    this.elapsed = Math.random() * HIGH_FIVE.sweepMs * 2; // non parte sempre dallo stesso capo
    this.running = false;
    this.g = scene.add.graphics().setDepth(40);
  }

  start() {
    const { x, y, w } = this.panel;
    this.barW = Math.round(Math.min(w, 300));
    this.barX = Math.round(x + (w - this.barW) / 2);
    this.barY = y + 34;
    this.hint = pixelText(this.scene, x + w / 2, y + 12, HINT, {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
    }).setOrigin(0.5).setDepth(40);
    this.onTap = (pointer, over) => {
      if (!this.running || over.length) return; // il tocco sul pulsante "indietro" non vale
      this.stop();
    };
    this.go();
  }

  // L'indicatore parte (o riparte dopo un tentativo sbagliato).
  go() {
    this.stopped = null;
    this.running = true;
    this.scene.input.off('pointerdown', this.onTap).on('pointerdown', this.onTap);
    this.draw();
  }

  // Tentativo sbagliato: il verde si sposta, la tacca riparte da un punto a caso e si riprova.
  retry(grade) {
    this.scene.attempts += 1;
    this.target = Phaser.Math.FloatBetween(HIGH_FIVE.target[0], HIGH_FIVE.target[1]);
    this.elapsed = Math.random() * HIGH_FIVE.sweepMs * 2;
    this.hint.setText(RETRY[grade]).setColor(COLORS.gold);
    this.scene.tweens.add({ targets: this.hint, scale: { from: 1.15, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    this.go();
  }

  update(time, delta) {
    if (!this.running) return;
    this.elapsed += delta;
    const t = (this.elapsed / HIGH_FIVE.sweepMs) % 2;
    this.value = t < 1 ? t : 2 - t;
    this.draw();
  }

  grade() {
    const off = Math.abs(this.value - this.target);
    return off <= HIGH_FIVE.green ? 'green' : off <= HIGH_FIVE.yellow ? 'yellow' : 'red';
  }

  async stop() {
    this.running = false;
    this.scene.input.off('pointerdown', this.onTap);
    const grade = this.grade();
    this.stopped = grade;
    this.draw();
    playSfx(grade === 'green' ? 'coin' : 'tick');
    if (grade === 'green') {
      // perfetto: solo adesso l'handshake conta e si salva
      this.scene.commitHandshake();
      this.scene.tweens.add({ targets: [this.g, this.hint], alpha: 0, delay: 500, duration: 250 });
      await this.perfect();
      this.scene.completeHandshake();
      return;
    }
    if (grade === 'yellow') await this.weak();
    else await this.miss();
    if (this.scene.sys.isActive()) this.retry(grade);
  }

  // Barra stile NBA 2K: rosso, giallo e una striscia verde; la tacca bianca corre avanti e indietro.
  draw() {
    const { g, barX: x, barY: y, barW: w, target: T } = this;
    const at = (v) => Math.round(x + Math.max(0, Math.min(1, v)) * w);
    const { green: gw, yellow: yw } = HIGH_FIVE;
    g.clear();
    g.fillStyle(hex(COLORS.ink)).fillRoundedRect(x - 4, y - 4, w + 8, BAR_H + 8, 4);
    const zones = [
      [0, T - yw, 'red'], [T - yw, T - gw, 'yellow'], [T - gw, T + gw, 'green'],
      [T + gw, T + yw, 'yellow'], [T + yw, 1, 'red'],
    ];
    for (const [a, b, kind] of zones) {
      const x0 = at(a);
      const x1 = at(b);
      if (x1 <= x0) continue;
      // la zona sotto la tacca si accende
      const lit = this.value >= a && this.value <= b;
      g.fillStyle(lit || this.stopped === kind ? ZONES[kind].bright : ZONES[kind].dark).fillRect(x0, y, x1 - x0, BAR_H);
    }
    // tacca
    const cx = at(this.value);
    g.fillStyle(0xffffff).fillRect(cx - 2, y - 6, 4, BAR_H + 12);
    g.fillStyle(hex(COLORS.ink)).fillRect(cx - 1, y - 4, 2, BAR_H + 8);
    if (this.stopped) {
      g.lineStyle(2, ZONES[this.stopped].bright).strokeRoundedRect(x - 5, y - 5, w + 10, BAR_H + 10, 4);
    }
  }

  // Altezza delle scritte dell'esito ("CIOCC!"): nello spazio libero sopra le mani.
  labelY() {
    return this.arms.labelY;
  }

  // Carica: le braccia si allontanano e si abbassano un po' prima di andare una contro l'altra.
  async windUp(ms = 170) {
    const { arms } = this;
    arms.bobbing = false;
    arms.setPoses('open');
    await Promise.all([arms.move('ayo', -2, 2, ms, 'Quad.easeOut'), arms.move('me', 2, 2, ms, 'Quad.easeOut')]);
  }

  // Le braccia vanno una verso l'altra (fotogramma reach), le mani si toccano (touch) e si stringono
  // (clasp): le braccia tornano al punto del disegno, dove i fotogrammi combaciano.
  async grab(ms, ease) {
    const { arms, scene } = this;
    arms.setPoses('reach');
    await Promise.all([arms.move('ayo', 0, 0, ms * 0.6, ease), arms.move('me', 0, 0, ms * 0.6, ease)]);
    arms.setJoined('touch');
    await scene.wait(ms * 0.4);
    arms.setJoined('clasp');
  }

  // Le mani si lasciano e tornano a riposo.
  async release(ms, ease = 'Back.easeOut') {
    const { arms } = this;
    arms.showRays(false);
    arms.setJoined(null);
    arms.setPoses('open');
    await arms.goHome(ms, ease);
    arms.bobbing = true;
  }

  // Verde: le mani si battono e si stringono, CIOCC! (la stretta coi raggi di luce)
  async perfect() {
    const { arms, scene } = this;
    const C = arms.point('clasp');
    await this.windUp();
    await this.grab(150, 'Quad.easeIn');
    playSfx('clap');
    scene.cameras.main.shake(140, 0.008);
    scene.impactBurst(C.x, C.y, true);
    scene.outcomeLabel('CIOCC!', COLORS.gold, C.x, this.labelY());
    // una scossa decisa e la stretta resta un attimo
    await arms.moveBoth(0, -2, 110, 'Quad.easeOut');
    await arms.moveBoth(0, 0, 130, 'Quad.easeIn');
    await scene.wait(450);
    await this.release(380);
    // Ayo contento: il braccio saltella due volte
    arms.bobbing = false;
    await arms.move('ayo', 0, -2, 110, 'Quad.easeOut');
    await arms.move('ayo', 0, 0, 130, 'Quad.easeIn');
    await arms.move('ayo', 0, -1, 100, 'Quad.easeOut');
    await arms.move('ayo', 0, 0, 120, 'Quad.easeIn');
    arms.bobbing = true;
  }

  // Giallo: le mani si sfiorano (si toccano appena, una sull'altra) e scivolano via, senza ciocco e senza
  // stringersi.
  async weak() {
    const { arms, scene } = this;
    const T = arms.point('touch');
    await this.windUp(220);
    arms.setPoses('reach');
    await Promise.all([arms.move('ayo', 0, 0, 260), arms.move('me', 0, 0, 260)]);
    arms.setJoined('touch');
    playSfx('pat');
    scene.impactBurst(T.x, T.y, false, 0.75);
    scene.outcomeLabel('No, non va bene!', '#ffd23f', T.x, this.labelY());
    await arms.move('ayo', 0, 1.5, 260); // la stretta non arriva: le mani scivolano giù
    await scene.wait(120);
    arms.setJoined(null);
    arms.setPoses('reach');
    Object.assign(arms.off.me, arms.off.ayo);
    await scene.wait(120);
    arms.setPoses('open');
    await arms.goHome(520, 'Sine.easeInOut');
    arms.bobbing = true;
  }

  // Rosso: la mia mano passa sotto quella di Ayo, a vuoto.
  async miss() {
    const { arms, scene } = this;
    const T = arms.point('touch');
    await this.windUp();
    playSfx('whoosh');
    arms.setPoses('reach');
    await Promise.all([arms.move('ayo', 0, -2, 160, 'Quad.easeIn'), arms.move('me', MISS.x, MISS.y, 170, 'Quad.easeIn')]);
    scene.outcomeLabel('MANCATO!', '#ff5a6a', T.x, this.labelY());
    // un attimo di imbarazzo, poi tornano a posto
    await scene.wait(240);
    arms.setPose('me', 'open');
    await Promise.all([arms.move('ayo', 0, 3, 500), arms.move('me', 0, 0, 520)]);
    await scene.wait(300);
    arms.setPose('ayo', 'open');
    await arms.move('ayo', 0, 0, 300, 'Sine.easeOut');
    arms.bobbing = true;
  }

  destroy() {
    this.scene.input.off('pointerdown', this.onTap);
  }
}
