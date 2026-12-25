// Schermata iniziale di Ayo Battle (in verticale come il resto del gioco): cosa si fa, il personaggio con cui
// si gioca, i dieci di questa partita, i comandi e "Gioca!". Intanto si scaricano three.js e i personaggi 3D. La partita poi è in
// orizzontale (stage.js).
import { AYO_ID, changePlayer, faceTexture, modelPath } from '../../characters.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { getEquipped, getPlayer, getScoreMultiplier, setPlayer } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { openCharacterPicker, playerRow } from '../../ui/characterPicker.js';
import { iconKey } from '../../ui/icons.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { loadKartModels } from '../ayoKart/AyoKartScene.js';
import { loadThree, preloadModel } from '../ayoVolley/three.js';
import { MINIGAME_ID, pickRoster } from './AyoRoyaleScene.js';
import { createRoyaleTextures } from './art.js';
import { kitFor } from './kits.js';

const MARGIN = 16;
const HEADER_H = 56;

const HELP = [
  ['MUOVITI', '#5a9aff', 'pollice sinistro'],
  ['ATTACCA', '#ff6a75', 'pollice destro: trascina per mirare e lascia, o tocca per colpire il più vicino'],
  ['SUPER', '#ffcd75', 'il pulsante giallo: si carica colpendo i nemici'],
  ['CESPUGLI', '#a7f070', 'dentro non ti vedono, finché non attacchi o non sono vicini'],
  ['CASSE', '#d9a0ff', 'rompile: i Cubi Potenza danno più vita e colpi più forti'],
  ['NUBE', '#ff9ae0', 'la nube di lacca stringe la mappa: restane fuori'],
];

// Sotto al nome: le sue due mosse.
const playerLines = (id) => [kitFor(id).attack.name, kitFor(id).super.name];

export class RoyaleSetupScene extends Phaser.Scene {
  constructor() {
    super('RoyaleSetup');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
    this.ids = data?.ids ?? pickRoster();
  }

  create() {
    loadThree().catch(() => {});
    for (const id of this.ids) preloadModel(modelPath(id));
    createRoyaleTextures(this);
    this.starting = false;
    this.rosterLayer = null;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const L = { W, H, safe, left: safe.left + MARGIN, right: W - safe.right - MARGIN, headerBottom: safe.top + HEADER_H, playY: H - safe.bottom - 40 };
    this.L = L;
    this.createHeader();
    let y = L.headerBottom + 14;
    y = this.createIntro(y);
    y = this.createRoster(y + 14);
    this.createHelp(y + 14, L.playY - 56);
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
    restartOnResize(this, () => ({ minigameId: this.minigameId, ids: this.ids }));
    enterScene(this);
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Minigames') });
    pixelText(this, L.left + 56, midY, 'Ayo Battle').setOrigin(0, 0.5);
  }

  createIntro(y) {
    const { L } = this;
    const width = L.right - L.left;
    const t = pixelText(this, L.left, y, 'Dieci in una mappa sempre diversa, che si restringe piano piano. Vince l\'ultimo che resta!', { size: TEXT_SIZE.small, color: COLORS.white, wrapWidth: width, lineSpacing: 5 });
    let bottom = y + Math.ceil(t.height);
    const mult = getScoreMultiplier();
    if (mult > 1) {
      pixelText(this, L.left, bottom + 8, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight });
      bottom += 18;
    }
    return bottom;
  }

  openPicker() {
    if (this.starting) return;
    openCharacterPicker(this, {
      current: this.ids[0],
      lines: playerLines,
      onPick: (id) => {
        setPlayer('battle', id);
        this.ids = changePlayer(this.ids, getPlayer('battle'));
        preloadModel(modelPath(this.ids[0]));
        this.createRoster(this.rosterTop);
      },
    });
  }

  // Con chi si gioca (toccando si cambia) e le facce dei dieci, il giocatore per primo. Si ridisegna a ogni scelta.
  createRoster(top) {
    const { L } = this;
    this.rosterTop = top;
    this.rosterLayer?.destroy();
    const layer = this.add.container(0, 0);
    this.rosterLayer = layer;
    const rowH = L.H < 700 ? 52 : 72;
    const [me] = this.ids;
    layer.add(pixelText(this, L.left, top, 'GIOCHI CON', { size: TEXT_SIZE.small, color: COLORS.gold }));
    layer.add(playerRow(this, { x: L.left, y: top + 14, width: L.right - L.left, height: rowH, id: me, lines: playerLines(me), onClick: () => this.openPicker() }));
    top += 14 + rowH + 12;
    layer.add(pixelText(this, L.left, top, 'IN QUESTA PARTITA', { size: TEXT_SIZE.small, color: COLORS.gold }));
    const cols = 5;
    const cell = Math.floor((L.right - L.left) / cols);
    const face = Math.min(L.H < 700 ? 42 : 56, cell - 8);
    this.ids.forEach((id, i) => {
      const cx = L.left + cell * (i % cols) + cell / 2;
      const cy = top + 18 + Math.floor(i / cols) * (face + 8) + face / 2;
      const g = this.add.graphics();
      g.fillStyle(i === 0 ? 0x2f5fae : hex(COLORS.slate), 1).fillRoundedRect(cx - face / 2, cy - face / 2, face, face, 6);
      if (i === 0) g.lineStyle(2, hex(COLORS.gold), 1).strokeRoundedRect(cx - face / 2, cy - face / 2, face, face, 6);
      const key = faceTexture(this, id, id === AYO_ID ? getEquipped() : null);
      const src = this.textures.get(key).getSourceImage();
      const img = this.add.image(cx, cy, key).setScale(Math.max(1, Math.floor((face - 4) / Math.max(src.width, src.height))));
      layer.add([g, img]);
    });
    return top + 18 + Math.ceil(this.ids.length / cols) * (face + 8);
  }

  createHelp(top, bottom) {
    const { L } = this;
    pixelText(this, L.left, top, 'COME SI GIOCA', { size: TEXT_SIZE.small, color: COLORS.gold });
    let y = top + 18;
    for (const [label, color, text] of HELP) {
      const t = pixelText(this, L.left + 80, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: L.right - L.left - 80, lineSpacing: 4 });
      // se non c'è più posto (schermi piccoli) ci si ferma: c'è tutto nella guida
      if (y + t.height > bottom) {
        t.destroy();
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
    loadKartModels(this.ids, (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, 'AyoRoyale', { minigameId: this.minigameId, ids: this.ids, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
      });
  }
}
