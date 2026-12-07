// Annuncio di un personaggio appena sbloccato (salendo di livello): finestra al centro dello schermo con
// la faccia del personaggio, il suo nome e "Personaggio sbloccato!". Se ne sono stati sbloccati più di uno,
// compaiono uno dopo l'altro. Tutto lo schermo sotto è coperto, così il tocco non passa alla scena.
import { COLORS, TEXT_SIZE } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { characterName, faceTexture, getCharacter, unlockLevel } from '../characters.js';
import { takeUnlocks } from '../save.js';
import { evenDown, hex } from '../utils.js';
import { PixelButton } from './Button.js';
import { pixelText } from './text.js';

const FACE_SCALE = 4;
const PAD = 16;
const BUTTON_H = 48;
const RAYS = 12;

// Annuncia i personaggi sbloccati dall'ultima volta (addAura in save.js li mette in coda).
export function announceUnlocks(scene, onDone) {
  const ids = takeUnlocks();
  if (ids.length) showCharacterUnlocks(scene, ids, onDone);
  else onDone?.();
}

// `ids` = personaggi da annunciare; `onDone` quando si è chiuso l'ultimo.
export function showCharacterUnlocks(scene, ids, onDone) {
  const queue = ids.filter((id) => getCharacter(id));
  const next = () => {
    const id = queue.shift();
    if (id) showOne(scene, id, next);
    else onDone?.();
  };
  next();
}

function showOne(scene, id, onClose) {
  const { width: W, height: H } = scene.scale;
  const panelW = evenDown(Math.min(W - 32, 300));
  const cx = Math.round(W / 2);
  const c = getCharacter(id);

  const dim = scene.add.rectangle(0, 0, W, H, hex(COLORS.ink), 0.8).setOrigin(0).setInteractive();
  const title = pixelText(scene, 0, 0, 'NUOVO PERSONAGGIO', { size: TEXT_SIZE.small, color: COLORS.gold, add: false })
    .setOrigin(0.5, 0);
  const face = new Phaser.GameObjects.Image(scene, 0, 0, faceTexture(scene, id)).setScale(FACE_SCALE).setOrigin(0.5, 0);
  const name = pixelText(scene, 0, 0, characterName(id), { size: TEXT_SIZE.normal, add: false }).setOrigin(0.5, 0);
  if (name.width > panelW - PAD * 2) name.setFontSize(TEXT_SIZE.small);
  const message = pixelText(scene, 0, 0, 'Personaggio sbloccato!', { size: TEXT_SIZE.small, color: COLORS.grassLight, add: false })
    .setOrigin(0.5, 0);
  const level = unlockLevel(c);
  const reason = pixelText(scene, 0, 0, level ? `Hai raggiunto il livello ${level}` : '', {
    size: TEXT_SIZE.small, color: COLORS.mist, add: false,
  }).setOrigin(0.5, 0);

  // impilati dall'alto: titolo, faccia, nome, messaggio, livello, pulsante
  const faceH = face.displayHeight;
  const heights = [title.height, faceH, name.height, message.height, reason.height];
  const gaps = [12, 12, 8, 6, 16];
  const panelH = PAD + heights.reduce((a, h, i) => a + h + gaps[i], 0) + BUTTON_H + PAD;
  const top = Math.round((H - panelH) / 2);
  let y = top + PAD;
  [title, face, name, message, reason].forEach((obj, i) => {
    obj.setPosition(cx, Math.round(y));
    y += heights[i] + gaps[i];
  });

  const panel = new Phaser.GameObjects.Graphics(scene);
  panel.fillStyle(hex(COLORS.gold)).fillRoundedRect(cx - panelW / 2 - 3, top - 3, panelW + 6, panelH + 6, 11);
  panel.fillStyle(hex(COLORS.slate)).fillRoundedRect(cx - panelW / 2, top, panelW, panelH, 8);

  // raggi di luce che girano dietro la faccia
  const faceCY = face.y + faceH / 2;
  const rays = new Phaser.GameObjects.Graphics(scene).setPosition(cx, faceCY);
  const R = faceH * 0.85;
  for (let i = 0; i < RAYS; i++) {
    const a = (i / RAYS) * Math.PI * 2;
    const b = a + Math.PI / RAYS;
    rays.fillStyle(hex(COLORS.gold), i % 2 ? 0.18 : 0.32);
    rays.fillTriangle(0, 0, Math.cos(a) * R, Math.sin(a) * R, Math.cos(b) * R, Math.sin(b) * R);
  }
  rays.fillStyle(hex(COLORS.ink), 0.55).fillCircle(0, 0, faceH * 0.42);

  const box = scene.add.container(0, 0, [panel, rays, title, face, name, message, reason]);
  const layer = scene.add.container(0, 0, [dim, box]).setDepth(3000);
  scene.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 });

  const button = new PixelButton(scene, cx, top + panelH - PAD - BUTTON_H / 2, {
    width: Math.min(160, panelW - PAD * 2),
    height: BUTTON_H,
    label: 'Evvai!',
    fontSize: TEXT_SIZE.normal,
    face: COLORS.grass,
    faceLight: COLORS.grassLight,
    textColor: COLORS.ink,
    onClick: () => {
      scene.tweens.killTweensOf([rays, box, face]);
      layer.destroy();
      onClose();
    },
  });
  box.add(button);

  // entrata: la finestra si ingrandisce dal centro, la faccia fa un saltello
  box.setScale(0.6).setAlpha(0);
  box.x = cx * 0.4; // con setScale il centro è (0, 0): si compensa per crescere dal centro dello schermo
  box.y = (top + panelH / 2) * 0.4;
  scene.tweens.add({
    targets: box,
    scale: 1,
    alpha: 1,
    x: 0,
    y: 0,
    duration: 260,
    ease: 'Back.easeOut',
    onComplete: () => scene.tweens.add({ targets: face, y: face.y - 6, duration: 160, yoyo: true, ease: 'Quad.easeOut' }),
  });
  playSfx('oneup');
}
