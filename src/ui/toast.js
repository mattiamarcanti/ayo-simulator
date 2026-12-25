import { COLORS, TEXT_SIZE } from '../config.js';
import { hex, even } from '../utils.js';
import { pixelText } from './text.js';

const toasts = new WeakMap();

// Messaggio breve centrato in (x, y) che sparisce da solo. Uno solo per scena.
// Con `maxWidth` il testo va a capo per non superare quella larghezza (riquadro compreso).
// `below` = y è il bordo di sopra del messaggio, non il centro; `opaque` = non si vede quello che c'è sotto;
// `hold` = quanto resta (ms).
export function showToast(scene, message, x, y, { maxWidth = null, below = false, opaque = false, hold = 1600 } = {}) {
  const previous = toasts.get(scene);
  if (previous) {
    scene.tweens.killTweensOf(previous);
    previous.destroy();
  }

  const wrapWidth = maxWidth ? maxWidth - 24 : null;
  const text = pixelText(scene, 0, 0, message, { size: TEXT_SIZE.small, align: 'center', wrapWidth, add: false })
    .setOrigin(0.5);
  const w = even(text.width) + 24;
  const h = even(text.height) + 16;
  const bg = new Phaser.GameObjects.Graphics(scene);
  bg.fillStyle(hex(COLORS.ink), opaque ? 1 : 0.92);
  bg.fillRoundedRect(-w / 2, -h / 2, w, h, 6);

  const toast = scene.add.container(Math.round(x), Math.round(below ? y + h / 2 : y), [bg, text]).setDepth(1000).setAlpha(0);
  toasts.set(scene, toast);

  scene.tweens.add({ targets: toast, alpha: 1, duration: 120 });
  scene.tweens.add({
    targets: toast,
    alpha: 0,
    delay: hold,
    duration: 250,
    onComplete: () => toast.destroy(),
  });
  return toast;
}
