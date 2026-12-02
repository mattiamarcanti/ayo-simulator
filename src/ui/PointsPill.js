import { COLORS, TEXT_SIZE } from '../config.js';
import { even, hex } from '../utils.js';
import { iconKey } from './icons.js';
import { pixelText } from './text.js';

const HEIGHT = 32;

// Saldo punti (moneta + numero), allineato a destra in `right` e centrato in verticale su `midY`.
// `width` contiene la larghezza attuale.
export class PointsPill extends Phaser.GameObjects.Container {
  constructor(scene, right, midY, points) {
    super(scene, right, Math.round(midY));
    this.bg = new Phaser.GameObjects.Graphics(scene);
    this.coin = new Phaser.GameObjects.Image(scene, 0, 0, iconKey('coin')).setScale(2).setOrigin(0, 0.5);
    this.text = pixelText(scene, 0, 1, '', { size: TEXT_SIZE.normal, color: COLORS.gold, add: false })
      .setOrigin(0, 0.5);
    this.add([this.bg, this.coin, this.text]);
    this.setPoints(points);
    scene.add.existing(this);
  }

  setPoints(points) {
    this.text.setText(String(points));
    const w = even(10 + this.coin.displayWidth + 8 + this.text.width + 10);
    this.width = w;
    this.bg.clear();
    this.bg.fillStyle(hex(COLORS.slate));
    this.bg.fillRoundedRect(-w, -HEIGHT / 2, w, HEIGHT, 8);
    this.coin.x = -w + 10;
    this.text.x = -w + 10 + this.coin.displayWidth + 8;
    return this;
  }
}
