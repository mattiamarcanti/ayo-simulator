import { FONT, COLORS, TEXT_SIZE } from '../config.js';

// Testo col font pixel art. `size` deve essere un multiplo di 8 per restare nitido.
// Con `add: false` il testo non viene aggiunto alla scena (utile dentro un Container).
export function pixelText(scene, x, y, text, options = {}) {
  const {
    size = TEXT_SIZE.normal,
    color = COLORS.white,
    align = 'left',
    wrapWidth = null,
    lineSpacing = size / 2,
    add = true,
  } = options;

  const style = {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    align,
  };
  if (wrapWidth) style.wordWrap = { width: wrapWidth, useAdvancedWrap: true };

  const label = add
    ? scene.add.text(x, y, text, style)
    : new Phaser.GameObjects.Text(scene, x, y, text, style);
  label.setLineSpacing(lineSpacing);
  return label;
}
