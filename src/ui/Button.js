import { COLORS, TEXT_SIZE } from '../config.js';
import { hex, even } from '../utils.js';
import { pixelText } from './text.js';

export const BUTTON_DEPTH = 4; // spessore del bordo inferiore "3D"
const RADIUS = 6;
const BORDER = 2;

// Pulsante touch in stile pixel art. Le coordinate locali sono centrate su (0, 0).
// Il contenuto (icona, etichetta o altro aggiunto a `content`) scende insieme alla faccia quando è premuto.
// In `content` la faccia va da -faceHeight/2 a +faceHeight/2.
export class PixelButton extends Phaser.GameObjects.Container {
  constructor(scene, x, y, options) {
    super(scene, x, y);
    const {
      width,
      height,
      minWidth = 44, // solo le 9 schede di negozio e guardaroba sono più strette
      label = null,
      icon = null,
      iconScale = 2,
      fontSize = TEXT_SIZE.small,
      face = COLORS.slate,
      faceLight = COLORS.slateLight,
      textColor = COLORS.white,
      onClick = null,
      onDisabledClick = null,
    } = options;

    this.w = even(Math.max(minWidth, width));
    this.h = even(Math.max(44, height));
    this.faceHeight = this.h - BUTTON_DEPTH;
    this.face = hex(face);
    this.faceLight = hex(faceLight);
    this.onClick = onClick;
    this.onDisabledClick = onDisabledClick;
    this.pressed = false;
    this.enabled = true;
    this.highlighted = false;

    this.graphics = new Phaser.GameObjects.Graphics(scene);
    this.content = new Phaser.GameObjects.Container(scene, 0, 0);
    this.add([this.graphics, this.content]);

    this.buildContent({ label, icon, iconScale, fontSize, textColor });

    this.setSize(this.w, this.h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.setPressed(true));
    this.on('pointerout', () => this.setPressed(false));
    this.on('pointerup', (pointer) => {
      if (!this.pressed) return;
      this.setPressed(false);
      if (this.enabled) this.onClick?.(pointer);
      else this.onDisabledClick?.(pointer);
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
      this.labelText = pixelText(this.scene, 0, 0, label, { size: fontSize, color: textColor, align: 'center', add: false, maxWidth: this.w })
        .setOrigin(0.5, 0);
      parts.push(this.labelText);
    }
    if (!parts.length) return;

    const gap = 6;
    const total = parts.reduce((sum, p) => sum + p.displayHeight, 0) + gap * (parts.length - 1);
    let y = -Math.round(total / 2);
    for (const part of parts) {
      part.y = y + (part.lift ?? 0);
      y += Math.round(part.displayHeight) + gap;
    }
    this.content.add(parts);
  }

  setLabel(text) {
    this.labelText?.setText(text);
    return this;
  }

  // Un pulsante disattivato resta toccabile, ma chiama onDisabledClick (es. per spiegare il perché).
  setEnabled(enabled) {
    this.enabled = enabled;
    this.content.setAlpha(enabled ? 1 : 0.45);
    this.redraw();
    return this;
  }

  // Bordo dorato: scheda attiva, oggetto selezionato.
  setHighlighted(highlighted) {
    if (this.highlighted === highlighted) return this;
    this.highlighted = highlighted;
    this.redraw();
    return this;
  }

  setPressed(pressed) {
    if (this.pressed === pressed) return;
    this.pressed = pressed;
    this.redraw();
  }

  redraw() {
    const g = this.graphics;
    const { w, h, faceHeight } = this;
    const x0 = -w / 2;
    const y0 = -h / 2 + (this.pressed ? BUTTON_DEPTH : 0);
    const outline = hex(this.highlighted ? COLORS.gold : COLORS.ink);
    const face = this.enabled ? this.face : hex(COLORS.slate);
    const faceLight = this.enabled ? this.faceLight : hex(COLORS.slate);

    g.clear();
    if (!this.pressed) {
      g.fillStyle(hex(COLORS.ink));
      g.fillRoundedRect(x0, -h / 2 + BUTTON_DEPTH, w, faceHeight, RADIUS);
    }
    g.fillStyle(outline);
    g.fillRoundedRect(x0, y0, w, faceHeight, RADIUS);
    g.fillStyle(face);
    g.fillRoundedRect(x0 + BORDER, y0 + BORDER, w - BORDER * 2, faceHeight - BORDER * 2, RADIUS - BORDER);
    g.fillStyle(faceLight);
    g.fillRect(x0 + RADIUS, y0 + BORDER, w - RADIUS * 2, 2);

    // centro della faccia: -DEPTH/2 a riposo, +DEPTH/2 da premuto
    this.content.y = this.pressed ? BUTTON_DEPTH / 2 : -BUTTON_DEPTH / 2;
  }
}
