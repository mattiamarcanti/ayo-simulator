// Handshake "Barça Sign": si parte dalla posizione di riposo del Il Ciocco (mani aperte lontane).
// - Due tocchi sullo schermo: due 5 a mano aperta (fotogramma five), "UNO!" e "DUE!". Anche toccando
//   veloce, i due 5 si vedono uno dopo l'altro.
// - Poi si scorre il dito verso l'alto: le braccia salgono facendo le pistole con le dita, mani
//   incrociate (guns1, guns2, guns3), fino alla posa finale coi raggi di luce (guns4, gunsRays): "BANG!".
// Non si sbaglia: l'handshake si salva quando si scorre il dito verso l'alto.
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { pixelText } from '../ui/text.js';
import { hex } from '../utils.js';

const TAPS = 2; // quanti 5 prima delle pistole
const SWIPE = 40; // pixel verso l'alto perché valga come "scorri"
const COUNT = ['UNO!', 'DUE!'];
const HINTS = ['Tocca lo schermo: batti il 5!', 'Ancora una volta!', "Ora scorri il dito verso l'alto!"];
const RISE = ['guns1', 'guns2', 'guns3']; // le braccia che salgono, prima della posa finale
const RISE_MS = 95; // durata di ogni fotogramma della salita

export class FiveGuns {
  static FRAMES = ['open', 'five', ...RISE, 'guns4', 'gunsRays'];

  // panel: { x, y, w } zona dei comandi (in basso); arms: HandshakeArms
  constructor(scene, arms, panel) {
    this.scene = scene;
    this.arms = arms;
    this.panel = panel;
    this.taps = 0; // tocchi fatti (al massimo TAPS)
    this.done = 0; // 5 già animati
    this.swiped = false;
    this.finished = false;
    this.busy = false;
    this.swipeFrom = null;
  }

  start() {
    const { scene } = this;
    const { x, y, w } = this.panel;
    this.hint = pixelText(scene, x + w / 2, y + 12, HINTS[0], {
      size: TEXT_SIZE.small,
      color: COLORS.mist,
      align: 'center',
    }).setOrigin(0.5).setDepth(40);
    // freccia verso l'alto, compare quando bisogna scorrere
    this.arrow = scene.add.graphics({ x: x + w / 2, y: y + 44 }).setDepth(40).setVisible(false);
    this.arrow.fillStyle(hex(COLORS.gold));
    this.arrow.fillTriangle(-9, 0, 9, 0, 0, -10);
    this.arrow.fillRect(-3, 0, 6, 10);

    this.onDown = (pointer, over) => {
      if (over.length || this.finished) return; // il tocco sul pulsante "indietro" non vale
      if (this.taps < TAPS) {
        this.taps += 1;
        this.pump();
        return;
      }
      this.swipeFrom = pointer.y;
    };
    this.onMove = (pointer) => {
      if (this.swipeFrom === null || !pointer.isDown) return;
      if (this.swipeFrom - pointer.y >= SWIPE) {
        this.swipeFrom = null;
        this.swiped = true;
        this.pump();
      }
    };
    this.onUp = () => {
      this.swipeFrom = null;
    };
    scene.input.on('pointerdown', this.onDown).on('pointermove', this.onMove).on('pointerup', this.onUp);
  }

  update() {}

  // Esegue, uno dopo l'altro, i 5 dei tocchi fatti e poi (se si è già scorso il dito) il finale.
  async pump() {
    if (this.busy) return;
    this.busy = true;
    while (this.scene.sys.isActive()) {
      if (this.done < this.taps) {
        await this.five(this.done);
        this.done += 1;
        this.showHint(HINTS[this.done]);
      } else if (this.swiped && !this.finished) {
        this.finished = true;
        await this.finale();
      } else break;
    }
    this.busy = false;
  }

  showHint(text) {
    const { scene } = this;
    this.hint.setText(text).setColor(this.done >= TAPS ? COLORS.gold : COLORS.mist);
    scene.tweens.add({ targets: this.hint, scale: { from: 1.15, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    if (this.done >= TAPS && !this.arrow.visible) {
      this.arrow.setVisible(true);
      scene.tweens.add({ targets: this.arrow, y: this.arrow.y - 8, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  // Un 5 a mano aperta: le braccia si caricano un attimo, poi arrivano da sotto e le mani si battono.
  // Dopo l'ultimo restano lì, pronte per le pistole.
  async five(i) {
    const { arms, scene } = this;
    const P = arms.point('five');
    arms.bobbing = false;
    arms.setJoined(null);
    arms.setPoses('open');
    await Promise.all([arms.move('ayo', -2, 2, 110, 'Quad.easeOut'), arms.move('me', 2, 2, 110, 'Quad.easeOut')]);
    Object.assign(arms.off.ayo, { x: 0, y: 3 });
    Object.assign(arms.off.me, { x: 0, y: 3 });
    arms.setJoined('five');
    await arms.moveBoth(0, 0, 80, 'Quad.easeOut');
    playSfx('clap');
    scene.cameras.main.shake(90, 0.005);
    scene.impactBurst(P.x, P.y, false, 0.8);
    this.label(COUNT[i], P.x, P.y - 14 * arms.S); // le mani del 5 sono basse: la scritta poco sopra
    await scene.wait(220);
    if (i === TAPS - 1) return;
    arms.setJoined(null);
    arms.setPoses('open');
    Object.assign(arms.off.ayo, { x: 0, y: 1 });
    Object.assign(arms.off.me, { x: 0, y: 1 });
    await arms.goHome(260);
    arms.bobbing = true;
  }

  // Scritta sopra le mani; quella di prima sparisce subito (con due tocchi veloci non si accavallano).
  label(text, x, y = this.arms.labelY) {
    if (this.lastLabel?.active) {
      this.scene.tweens.killTweensOf(this.lastLabel);
      this.lastLabel.destroy();
    }
    this.lastLabel = this.scene.outcomeLabel(text, COLORS.gold, x, Math.max(this.arms.labelY, y));
  }

  // Scorso il dito: l'handshake conta. Le braccia salgono con le pistole incrociate fino alla posa finale.
  async finale() {
    const { arms, scene } = this;
    scene.commitHandshake();
    scene.tweens.killTweensOf(this.arrow);
    scene.tweens.add({ targets: [this.hint, this.arrow], alpha: 0, duration: 200 });
    playSfx('whoosh');
    for (const name of RISE) {
      arms.setJoined(name);
      arms.off.ayo.y = 1.5; // ogni fotogramma parte un po' più in basso e sale: la salita è continua
      await arms.move('ayo', 0, 0, RISE_MS, 'Quad.easeOut');
    }
    const P = arms.point('guns4');
    arms.setJoined('guns4');
    arms.off.ayo.y = 1;
    await arms.move('ayo', 0, 0, 70, 'Quad.easeOut');
    playSfx('clap');
    scene.cameras.main.shake(140, 0.008);
    scene.impactBurst(P.x, P.y, true, 1, 'gunsRays');
    this.label('BANG!', P.x);
    // una scossa decisa e la posa resta
    await arms.move('ayo', 0, -1.5, 110, 'Quad.easeOut');
    await arms.move('ayo', 0, 0, 130, 'Quad.easeIn');
    await scene.wait(700);
    scene.completeHandshake();
  }

  destroy() {
    this.scene.input.off('pointerdown', this.onDown).off('pointermove', this.onMove).off('pointerup', this.onUp);
  }
}
