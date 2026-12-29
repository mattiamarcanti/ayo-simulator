import { COLORS, TEXT_SIZE } from '../config.js';
import { hex, even } from '../utils.js';
import { pixelText } from './text.js';

const PAD = 10;
const TAIL = 10;
const RADIUS = 6;
const BORDER = 2;

// Fumetto riutilizzabile: say() lo posiziona sopra un punto, lo tiene dentro i limiti e lo nasconde da solo.
export class SpeechBubble extends Phaser.GameObjects.Container {
  constructor(scene) {
    super(scene, 0, 0);
    this.graphics = new Phaser.GameObjects.Graphics(scene);
    this.label = pixelText(scene, PAD, PAD, '', { size: TEXT_SIZE.normal, color: COLORS.ink, add: false });
    this.add([this.graphics, this.label]);
    this.setDepth(900).setVisible(false);
    scene.add.existing(this);
  }

  // anchorX/anchorY: punta della coda. minX/maxX/minY: limiti dello schermo da rispettare.
  say(message, { anchorX, anchorY, minX, maxX, minY, maxWidth = 280 }) {
    this.label.setWordWrapWidth(Math.max(64, maxWidth - PAD * 2), true);
    this.label.setText(message);
    this.label.y = PAD + (this.label.lift ?? 0);

    const w = even(this.label.width) + PAD * 2;
    const h = even(this.label.height) + PAD * 2;
    const left = Math.round(Phaser.Math.Clamp(anchorX - w / 2, minX, Math.max(minX, maxX - w)));
    const top = Math.round(Math.max(minY, anchorY - TAIL - h));
    const tailX = Phaser.Math.Clamp(Math.round(anchorX - left), RADIUS + 8, w - RADIUS - 8);
    this.draw(w, h, tailX);

    this.scene.tweens.killTweensOf(this);
    this.setPosition(left, top + 4).setAlpha(0).setVisible(true);
    this.scene.tweens.add({ targets: this, y: top, alpha: 1, duration: 120, ease: 'Quad.easeOut' });

    this.hideTimer?.remove();
    this.hideTimer = this.scene.time.delayedCall(1800 + message.length * 40, () => this.hide());
    return this;
  }

  hide() {
    this.hideTimer?.remove();
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: 150,
      onComplete: () => this.setVisible(false),
    });
  }

  draw(w, h, tailX) {
    const g = this.graphics;
    g.clear();
    // contorno
    g.fillStyle(hex(COLORS.ink));
    g.fillRoundedRect(0, 0, w, h, RADIUS);
    g.fillTriangle(tailX - 7, h - 3, tailX + 7, h - 3, tailX, h + TAIL + 1);
    // interno (il triangolo bianco "apre" il bordo dove esce la coda)
    g.fillStyle(hex(COLORS.white));
    g.fillRoundedRect(BORDER, BORDER, w - BORDER * 2, h - BORDER * 2, RADIUS - BORDER);
    g.fillTriangle(tailX - 5, h - 3, tailX + 5, h - 3, tailX, h + TAIL - 2);
  }

  destroy(fromScene) {
    this.hideTimer?.remove();
    super.destroy(fromScene);
  }
}
