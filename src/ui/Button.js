import { COLORS, TEXT_SIZE } from '../config.js';
import { hex, even } from '../utils.js';
import { pixelText } from './text.js';

const DEPTH = 4; // spessore del bordo inferiore "3D"
const RADIUS = 6;
const BORDER = 2;

// Pulsante touch in stile pixel art. Le coordinate locali sono centrate su (0, 0).
// Il contenuto (icona, etichetta o altro aggiunto a `content`) scende insieme alla faccia quando è premuto.
export class PixelButton extends Phaser.GameObjects.Container {
  constructor(scene, x, y, options) {
    super(scene, x, y);
    const {
      width,
      height,
      label = null,
      icon = null,
      iconScale = 2,
      fontSize = TEXT_SIZE.small,
      face = COLORS.slate,
      faceLight = COLORS.slateLight,
      textColor = COLORS.white,
      onClick = null,
    } = options;

    this.w = even(Math.max(44, width));
    this.h = even(Math.max(44, height));
    this.face = hex(face);
    this.faceLight = hex(faceLight);
    this.onClick = onClick;
    this.pressed = false;

    this.graphics = new Phaser.GameObjects.Graphics(scene);
    this.content = new Phaser.GameObjects.Container(scene, 0, 0);
    this.add([this.graphics, this.content]);

    this.buildContent({ label, icon, iconScale, fontSize, textColor });

    this.setSize(this.w, this.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.setPressed(true));
    this.on('pointerout', () => this.setPressed(false));
    this.on('pointerup', () => {
      if (!this.pressed) return;
      this.setPressed(false);
      this.onClick?.();
    });

    this.redraw();
    scene.add.existing(this);
  }

  buildContent({ label, icon, iconScale, fontSize, textColor }) {
    const parts = [];
    if (icon) {
      parts.push(new Phaser.GameObjects.Image(this.scene, 0, 0, icon).setOrigin(0.5, 0).setScale(iconScale));
    }
    if (label) {
      parts.push(pixelText(this.scene, 0, 0, label, { size: fontSize, color: textColor, add: false }).setOrigin(0.5, 0));
    }
    if (!parts.length) return;

    const gap = 6;
    const total = parts.reduce((sum, p) => sum + p.displayHeight, 0) + gap * (parts.length - 1);
    let y = -Math.round(total / 2);
    for (const part of parts) {
      part.y = y;
      y += Math.round(part.displayHeight) + gap;
    }
    this.content.add(parts);
  }

  setPressed(pressed) {
    if (this.pressed === pressed) return;
    this.pressed = pressed;
    this.redraw();
  }

  redraw() {
    const g = this.graphics;
    const { w, h } = this;
    const faceH = h - DEPTH;
    const x0 = -w / 2;
    const y0 = -h / 2 + (this.pressed ? DEPTH : 0);

    g.clear();
    if (!this.pressed) {
      g.fillStyle(hex(COLORS.ink));
      g.fillRoundedRect(x0, -h / 2 + DEPTH, w, faceH, RADIUS);
    }
    g.fillStyle(hex(COLORS.ink));
    g.fillRoundedRect(x0, y0, w, faceH, RADIUS);
    g.fillStyle(this.face);
    g.fillRoundedRect(x0 + BORDER, y0 + BORDER, w - BORDER * 2, faceH - BORDER * 2, RADIUS - BORDER);
    g.fillStyle(this.faceLight);
    g.fillRect(x0 + RADIUS, y0 + BORDER, w - RADIUS * 2, 2);

    // centro della faccia: -DEPTH/2 a riposo, +DEPTH/2 da premuto
    this.content.y = this.pressed ? DEPTH / 2 : -DEPTH / 2;
  }
}
