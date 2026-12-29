// Schermata iniziale della Doppia Sopravvivenza: il compagno di Ayo (un personaggio sbloccato), come si gioca e
// "Gioca!". Intanto si scaricano three.js e i personaggi 3D; la partita è in orizzontale (DoubleScene.js).
// Il compagno scelto resta in memoria finché il gioco è aperto. Niente `minigameId` (vedi RoyaleModesScene).
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, modelPath } from '../../characters.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { getEquipped, getScoreMultiplier } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { loadKartModels } from '../ayoKart/AyoKartScene.js';
import { loadThree, preloadModel } from '../ayoVolley/three.js';
import { areFriends, mates, pickFoes } from './DoubleScene.js';
import { BOSS_EVERY } from './survival.js';

const MARGIN = 16;
const HEADER_H = 56;
const COLS = 5;

const HELP = [
  ['CAMBIO', '#6af08a', 'passi da uno all\'altro: chi non controlli segue e spara da solo'],
  ['SUPER', '#ffcd75', 'la lancia solo chi stai controllando'],
  ['A TERRA', '#ff6a75', 'resta vicino a chi è caduto e si rialza. Se cadono tutti e due è finita'],
  ['ONDATE', '#5a9aff', 'escono dalla nube, da tutti i lati: le frecce dicono da dove'],
  ['BOSS', '#ff9a3a', `ogni ${BOSS_EVERY} ondate: robot, elicottero o armatura coi cannoni`],
  ['PREMIO', '#d9a0ff', 'dopo ogni ondata scegli un potenziamento per tutti e due'],
];

let chosen = null;

export class DoubleSetupScene extends Phaser.Scene {
  constructor() {
    super('DoubleSetup');
  }

  init(data) {
    this.list = mates();
    if (!this.list.includes(chosen)) [chosen] = this.list;
    this.foes = data?.foes ?? pickFoes(chosen);
  }

  create() {
    loadThree().catch(() => {});
    for (const id of [AYO_ID, chosen, ...this.foes]) preloadModel(modelPath(id));
    this.starting = false;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const L = { W, H, safe, left: safe.left + MARGIN, right: W - safe.right - MARGIN, headerBottom: safe.top + HEADER_H, playY: H - safe.bottom - 40 };
    this.L = L;
    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'RoyaleModes') });
    const title = 'Doppia Sopravvivenza';
    pixelText(this, L.left + 56, midY, title, { size: L.left + 56 + title.length * TEXT_SIZE.normal <= L.right ? TEXT_SIZE.normal : TEXT_SIZE.small }).setOrigin(0, 0.5);

    let y = this.createPair(L.headerBottom + 14);
    y = this.createPicker(y + 14);
    this.createHelp(y + 12, L.playY - 56);
    pixelText(this, W / 2, L.playY - 42, 'Si gioca col telefono in orizzontale', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5);
    this.playButton = new PixelButton(this, W / 2, L.playY, {
      width: evenDown(Math.min(300, L.right - L.left)),
      height: 56,
      label: 'Gioca!',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.play(),
    });
    restartOnResize(this, () => ({ foes: this.foes }));
    enterScene(this);
  }

  face(cx, cy, size, id, { fill = hex(COLORS.slate), border = null } = {}) {
    const g = this.add.graphics();
    g.fillStyle(fill, 1).fillRoundedRect(cx - size / 2, cy - size / 2, size, size, 6);
    if (border) g.lineStyle(2, hex(border), 1).strokeRoundedRect(cx - size / 2, cy - size / 2, size, size, 6);
    const key = faceTexture(this, id, id === AYO_ID ? getEquipped() : null);
    const src = this.textures.get(key).getSourceImage();
    this.add.image(cx, cy, key).setScale(Math.max(1, Math.floor((size - 4) / Math.max(src.width, src.height))));
  }

  // Ayo e il compagno scelto, con l'intesa e la felicità.
  createPair(top) {
    const { L } = this;
    const size = L.H < 700 ? 60 : 80;
    const cy = top + size / 2;
    const cx = L.W / 2;
    this.face(cx - size / 2 - 22, cy, size, AYO_ID, { fill: 0x2f5fae, border: '#3fc8ff' });
    this.face(cx + size / 2 + 22, cy, size, chosen, { fill: 0x2a6a48, border: '#6af08a' });
    pixelText(this, cx, cy, '+', { color: COLORS.gold }).setOrigin(0.5);
    let y = top + size + 12;
    pixelText(this, cx, y, `Ayo e ${characterName(chosen)}`, { size: TEXT_SIZE.small }).setOrigin(0.5);
    y += 15;
    const friends = areFriends(chosen);
    pixelText(this, cx, y, friends ? 'Intesa con Ayo: +10% danni!' : 'Nessuna intesa con Ayo', { size: TEXT_SIZE.small, color: friends ? COLORS.grassLight : COLORS.mist }).setOrigin(0.5);
    const mult = getScoreMultiplier();
    if (mult > 1) {
      y += 15;
      pixelText(this, cx, y, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight }).setOrigin(0.5);
    }
    return y + 6;
  }

  createPicker(top) {
    const { L } = this;
    pixelText(this, L.left, top, 'SCEGLI IL COMPAGNO', { size: TEXT_SIZE.small, color: COLORS.gold });
    const cell = Math.floor((L.right - L.left) / COLS);
    const size = Math.min(L.H < 700 ? 46 : 56, cell - 8);
    this.list.forEach((id, i) => {
      const cx = L.left + cell * (i % COLS) + cell / 2;
      const cy = top + 18 + Math.floor(i / COLS) * (size + 8) + size / 2;
      const mine = id === chosen;
      this.face(cx, cy, size, id, { fill: mine ? 0x2a6a48 : hex(COLORS.slate), border: mine ? '#6af08a' : null });
      // stellina: ha intesa con Ayo
      if (areFriends(id)) this.add.star(cx + size / 2 - 6, cy - size / 2 + 6, 5, 3, 7, hex(COLORS.gold)).setStrokeStyle(1, hex(COLORS.ink));
      this.add.zone(cx, cy, cell, size + 8).setInteractive({ useHandCursor: true }).on('pointerup', () => this.pick(id));
    });
    return top + 18 + Math.ceil(this.list.length / COLS) * (size + 8);
  }

  pick(id) {
    if (this.starting || id === chosen) return;
    // il nuovo compagno non può essere anche un nemico: al suo posto entra quello di prima
    this.foes = this.foes.map((foe) => (foe === id ? chosen : foe));
    chosen = id;
    playSfx('tick');
    this.scene.restart({ foes: this.foes });
  }

  createHelp(top, bottom) {
    const { L } = this;
    pixelText(this, L.left, top, 'COME SI GIOCA', { size: TEXT_SIZE.small, color: COLORS.gold });
    let y = top + 18;
    for (const [label, color, text] of HELP) {
      const t = pixelText(this, L.left + 72, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: L.right - L.left - 72, lineSpacing: 4 });
      if (y + t.height > bottom) {
        t.destroy(); // schermi piccoli: c'è tutto nella guida
        break;
      }
      pixelText(this, L.left, y, label, { size: TEXT_SIZE.small, color });
      y += Math.ceil(t.height) + 9;
    }
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    const { L } = this;
    this.playButton.setVisible(false);
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    const ids = [AYO_ID, chosen, ...this.foes];
    loadKartModels(ids, (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, 'AyoDouble', { ids, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
      });
  }
}
