import { COLORS, TEXT_SIZE } from '../config.js';
import { hex, even } from '../utils.js';
import { pixelText } from './text.js';

const toasts = new WeakMap();

// Messaggio breve centrato in (x, y) che sparisce da solo. Uno solo per scena.
export function showToast(scene, message, x, y) {
  const previous = toasts.get(scene);
  if (previous) {
    scene.tweens.killTweensOf(previous);
    previous.destroy();
  }

  const text = pixelText(scene, 0, 0, message, { size: TEXT_SIZE.small, add: false }).setOrigin(0.5);
  const w = even(text.width) + 24;
  const h = even(text.height) + 16;
  const bg = new Phaser.GameObjects.Graphics(scene);
  bg.fillStyle(hex(COLORS.ink), 0.92);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);

  const toast = scene.add.container(Math.round(x), Math.round(y), [bg, text]).setDepth(1000).setAlpha(0);
  toasts.set(scene, toast);

  scene.tweens.add({ targets: toast, alpha: 1, duration: 120 });
  scene.tweens.add({
    targets: toast,
    alpha: 0,
    delay: 1600,
    duration: 250,
    onComplete: () => toast.destroy(),
  });
  return toast;
}
