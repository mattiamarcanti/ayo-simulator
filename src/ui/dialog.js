import { COLORS, TEXT_SIZE } from '../config.js';
import { evenDown, hex } from '../utils.js';
import { PixelButton } from './Button.js';
import { pixelText } from './text.js';

// Finestra di conferma modale: oscura lo schermo e blocca i tocchi finché non si sceglie.
// `note` (facoltativa): spiegazione in piccolo sotto al messaggio. `bonus` (facoltativo, con `note`): un premio,
// in oro sotto la spiegazione.
export function confirmDialog(scene, { message, note = null, bonus = null, confirmLabel = 'Sì', cancelLabel = 'Annulla', onConfirm, onCancel }) {
  const { width: W, height: H } = scene.scale;
  const panelW = evenDown(Math.min(W - 32, 320));
  const pad = 16;

  const dim = scene.add.rectangle(0, 0, W, H, hex(COLORS.ink), 0.75).setOrigin(0).setInteractive();
  const text = pixelText(scene, 0, 0, message, {
    size: TEXT_SIZE.normal,
    align: 'center',
    wrapWidth: panelW - pad * 2,
    add: false,
  }).setOrigin(0.5, 0);

  const small = note ? pixelText(scene, 0, 0, note, {
    size: TEXT_SIZE.small, color: COLORS.mist, align: 'center', wrapWidth: panelW - pad * 2, add: false,
  }).setOrigin(0.5, 0) : null;

  const gold = bonus ? pixelText(scene, 0, 0, bonus, {
    size: TEXT_SIZE.small, color: COLORS.gold, align: 'center', wrapWidth: panelW - pad * 2, add: false,
  }).setOrigin(0.5, 0) : null;

  const buttonH = 48;
  const noteTop = pad + Math.ceil(text.height) + 12;
  const bonusTop = noteTop + (small ? Math.ceil(small.height) + 12 : 0);
  const bottom = gold ? bonusTop + Math.ceil(gold.height) : small ? noteTop + Math.ceil(small.height) : pad + Math.ceil(text.height);
  const panelH = bottom + pad + buttonH + pad;
  const cx = Math.round(W / 2);
  const top = Math.round((H - panelH) / 2);
  text.setPosition(cx, top + pad);
  small?.setPosition(cx, top + noteTop);
  gold?.setPosition(cx, top + bonusTop);

  const panel = new Phaser.GameObjects.Graphics(scene);
  panel.fillStyle(hex(COLORS.ink));
  panel.fillRoundedRect(cx - panelW / 2 - 2, top - 2, panelW + 4, panelH + 4, 10);
  panel.fillStyle(hex(COLORS.slate));
  panel.fillRoundedRect(cx - panelW / 2, top, panelW, panelH, 8);

  const layer = scene.add.container(0, 0, [dim, panel, text, ...[small, gold].filter(Boolean)]).setDepth(2000);
  const close = () => layer.destroy();

  const buttonW = evenDown((panelW - pad * 3) / 2);
  const buttonY = top + panelH - pad - buttonH / 2;
  const cancel = new PixelButton(scene, cx - pad / 2 - buttonW / 2, buttonY, {
    width: buttonW,
    height: buttonH,
    label: cancelLabel,
    face: COLORS.slateLight,
    faceLight: COLORS.mist,
    onClick: () => {
      close();
      onCancel?.();
    },
  });
  const confirm = new PixelButton(scene, cx + pad / 2 + buttonW / 2, buttonY, {
    width: buttonW,
    height: buttonH,
    label: confirmLabel,
    face: COLORS.grass,
    faceLight: COLORS.grassLight,
    textColor: COLORS.ink,
    onClick: () => {
      close();
      onConfirm?.();
    },
  });
  layer.add([cancel, confirm]);
  return layer;
}
