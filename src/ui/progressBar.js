import { COLORS, TEXT_SIZE } from '../config.js';
import { tr } from '../i18n.js';
import { hex } from '../utils.js';
import { pixelText } from './text.js';

// Barra di caricamento in pixel art centrata in (cx, y), con la scritta e la percentuale sopra.
// set(valore da 0 a 1) sposta l'obiettivo: la barra ci arriva scorrendo, senza scatti.
// fail(testo) mostra un errore al posto della scritta. destroy() la toglie. depth: sopra cosa sta.
export function createProgressBar(scene, cx, y, width, label = 'Caricamento', depth = 50) {
  const w = Math.round(width);
  const h = 14;
  const x = Math.round(cx - w / 2);
  const g = scene.add.graphics().setDepth(depth);
  const text = pixelText(scene, Math.round(cx), y - 8, '', { size: TEXT_SIZE.small, color: COLORS.mist })
    .setOrigin(0.5, 1)
    .setDepth(depth);
  let target = 0;
  let shown = 0;
  let failed = false;
  const draw = () => {
    g.clear();
    g.fillStyle(hex(COLORS.ink));
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(hex(COLORS.slate));
    g.fillRect(x, y, w, h);
    const fill = Math.round((w - 4) * shown);
    if (fill > 0) {
      g.fillStyle(hex(COLORS.grass));
      g.fillRect(x + 2, y + 2, fill, h - 4);
      g.fillStyle(hex(COLORS.grassLight));
      g.fillRect(x + 2, y + 2, fill, 2);
    }
    if (!failed) text.setText(`${tr(label)} ${Math.round(shown * 100)}%`);
  };
  const tick = (_, delta) => {
    if (shown >= target) return;
    // va verso l'obiettivo in fretta ma morbida, e almeno un po' a ogni fotogramma
    shown = Math.min(target, shown + Math.max((target - shown) * Math.min(1, delta / 120), delta / 4000));
    draw();
  };
  scene.events.on('update', tick);
  const destroy = () => {
    scene.events.off('update', tick);
    g.destroy();
    text.destroy();
  };
  scene.events.once('shutdown', destroy);
  draw();
  return {
    set(value) {
      target = Math.max(target, Math.min(1, value));
    },
    fail(message) {
      failed = true;
      text.setText(message).setColor(COLORS.orange);
    },
    destroy() {
      scene.events.off('shutdown', destroy);
      destroy();
    },
  };
}
