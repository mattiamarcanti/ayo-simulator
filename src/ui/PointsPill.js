import { COLORS, TEXT_SIZE } from '../config.js';
import { even, hex } from '../utils.js';
import { iconKey } from './icons.js';
import { pixelText, textWidth } from './text.js';

const HEIGHT = 32;
const PAD = 10; // margine a sinistra e a destra
const COIN_W = 20; // icona della moneta (10 px, ingrandita 2×)
const GAP = 8; // tra moneta e numero
const TAP_H = 44; // area toccabile, più alta del disegno

// Saldo monete (icona + numero), allineato a destra in `right` e centrato in verticale su `midY`.
// `width` contiene la larghezza attuale. Con `maxWidth` il numero, se a grandezza normale non ci sta,
// passa al font piccolo: chi sta accanto (titolo e livello nella Home) non deve cambiare.
// Con `onTap` il saldo è un pulsante (nel gioco: apre "Compra monete").
export class PointsPill extends Phaser.GameObjects.Container {
  // larghezza del saldo con `digits` cifre a grandezza normale
  static widthFor(digits) {
    return even(PAD + COIN_W + GAP + digits * TEXT_SIZE.normal + PAD);
  }

  constructor(scene, right, midY, points, { maxWidth = Infinity, onTap = null } = {}) {
    super(scene, right, Math.round(midY));
    this.maxWidth = maxWidth;
    this.bg = new Phaser.GameObjects.Graphics(scene);
    this.coin = new Phaser.GameObjects.Image(scene, 0, 0, iconKey('coin')).setScale(2).setOrigin(0, 0.5);
    this.text = pixelText(scene, 0, 1, '', { size: TEXT_SIZE.normal, color: COLORS.gold, add: false })
      .setOrigin(0, 0.5);
    this.add([this.bg, this.coin, this.text]);
    if (onTap) {
      this.zone = new Phaser.GameObjects.Zone(scene, 0, -TAP_H / 2, 1, TAP_H).setOrigin(0)
        .setInteractive({ useHandCursor: true });
      this.zone.on('pointerdown', () => {
        scene.tweens.killTweensOf(this);
        this.setScale(1);
        scene.tweens.add({ targets: this, scale: 1.08, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
        onTap();
      });
      this.add(this.zone);
    }
    this.setPoints(points);
    scene.add.existing(this);
  }

  setPoints(points) {
    const label = String(points);
    const size = PAD + this.coin.displayWidth + GAP + textWidth(label, TEXT_SIZE.normal) + PAD <= this.maxWidth
      ? TEXT_SIZE.normal : TEXT_SIZE.small;
    this.text.setFontSize(`${size}px`).setText(label);
    const w = even(PAD + this.coin.displayWidth + GAP + this.text.width + PAD);
    this.width = w;
    this.bg.clear();
    this.bg.fillStyle(hex(COLORS.slate));
    this.bg.fillRoundedRect(-w, -HEIGHT / 2, w, HEIGHT, 8);
    this.coin.x = -w + PAD;
    this.text.x = -w + PAD + this.coin.displayWidth + GAP;
    if (this.zone) this.zone.setPosition(-w, -TAP_H / 2).setSize(w, TAP_H);
    return this;
  }
}
