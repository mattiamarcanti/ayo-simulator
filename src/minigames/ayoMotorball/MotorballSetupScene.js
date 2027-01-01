// Schermata iniziale di Ayo Motorball: la squadra di Ayo (lui e due compagni sbloccati, scelti dal giocatore), gli avversari
// (tre a caso tra tutti gli altri), come si gioca e "Gioca!". Intanto si scaricano three.js e i personaggi 3D; la partita è in
// orizzontale (AyoMotorballScene.js). I compagni scelti restano in memoria finché il gioco è aperto.
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, getCharacters, modelPath } from '../../characters.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { getEquipped, getScoreMultiplier, ownsCharacter } from '../../save.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { loadKartModels } from '../ayoKart/AyoKartScene.js';
import { loadThree, preloadModel } from '../ayoVolley/three.js';
import { TEAM_SIZE } from './rules.js';

const MARGIN = 16;
const HEADER_H = 56;
const COLS = 6;
const BLUE = { fill: 0x2f5fae, border: '#4fa8ff' };
const RED = { fill: 0x8e2a3a, border: '#ff5a5f' };

const HELP = [
  ['STERZO', '#f4f4f4', 'pollice sinistro: la macchina va dove punti, e sale anche sulle pareti'],
  ['TURBO', '#ffb01f', 'tienilo premuto. È lacca per mullet: si ricarica coi cristalli gialli e con le bombolette'],
  ['SALTO', '#5a9aff', 'due volte di fila col pollice in una direzione: capriola, il tiro più forte'],
  ['VOLO', '#6af08a', 'salta e tieni il turbo: il muso si alza verso il pallone'],
  ['SCONTRI', '#ff6a75', 'chi è colpito da un avversario a tutta velocità esplode e torna dopo un attimo'],
  ['PALLONE', '#d9a0ff', 'il pulsantino col pallone cambia la telecamera'],
];

let chosen = null; // i due compagni

// Tre avversari a caso, mai uguali ai compagni.
export function pickOpponents(mates) {
  const list = getCharacters().map((c) => c.id).filter((id) => !mates.includes(id));
  Phaser.Utils.Array.Shuffle(list);
  return list.slice(0, TEAM_SIZE);
}

const available = () => getCharacters().map((c) => c.id).filter(ownsCharacter);

export class MotorballSetupScene extends Phaser.Scene {
  constructor() {
    super('MotorballSetup');
  }

  init(data) {
    this.list = available();
    chosen = (chosen ?? []).filter((id) => this.list.includes(id));
    for (const id of this.list) if (chosen.length < TEAM_SIZE - 1 && !chosen.includes(id)) chosen.push(id);
    this.foes = data?.foes ?? pickOpponents(chosen);
  }

  create() {
    loadThree().catch(() => {});
    for (const id of [AYO_ID, ...chosen, ...this.foes]) preloadModel(modelPath(id));
    this.starting = false;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const L = { W, H, safe, left: safe.left + MARGIN, right: W - safe.right - MARGIN, headerBottom: safe.top + HEADER_H, playY: H - safe.bottom - 40 };
    this.L = L;
    this.add.graphics().fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, W, 2);
    const midY = safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Minigames') });
    pixelText(this, L.left + 56, midY, 'Ayo Motorball', { size: TEXT_SIZE.normal }).setOrigin(0, 0.5);

    let y = this.createTeams(L.headerBottom + 12);
    y = this.createPicker(y + 12);
    this.createHelp(y + 10, L.playY - 56);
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

  // Le due squadre, una sopra all'altra, coi nomi sotto.
  createTeams(top) {
    const { L } = this;
    const size = L.H < 700 ? 46 : 60;
    const cell = Math.min(120, Math.floor((L.right - L.left) / TEAM_SIZE));
    const row = (ids, y, label, color, style) => {
      pixelText(this, L.W / 2, y, label, { size: TEXT_SIZE.small, color }).setOrigin(0.5, 0);
      ids.forEach((id, i) => {
        const cx = L.W / 2 + (i - (TEAM_SIZE - 1) / 2) * cell;
        this.face(cx, y + 14 + size / 2, size, id, id === AYO_ID ? { ...style, border: COLORS.gold } : style);
        pixelText(this, cx, y + 14 + size + 5, characterName(id), { size: TEXT_SIZE.small, maxWidth: cell - 4, wrapWidth: cell - 4, align: 'center' }).setOrigin(0.5, 0);
      });
      return y + 14 + size + 26;
    };
    let y = row([AYO_ID, ...chosen], top, 'LA SQUADRA DI AYO', '#4fa8ff', BLUE);
    y = row(this.foes, y + 4, 'GLI AVVERSARI', '#ff8a90', RED);
    const mult = getScoreMultiplier();
    if (mult > 1) {
      pixelText(this, L.W / 2, y + 2, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight }).setOrigin(0.5, 0);
      y += 12;
    }
    return y;
  }

  createPicker(top) {
    const { L } = this;
    pixelText(this, L.left, top, 'SCEGLI I DUE COMPAGNI', { size: TEXT_SIZE.small, color: COLORS.gold });
    const cell = Math.floor((L.right - L.left) / COLS);
    const size = Math.min(48, cell - 6);
    this.list.forEach((id, i) => {
      const cx = L.left + cell * (i % COLS) + cell / 2;
      const cy = top + 16 + Math.floor(i / COLS) * (size + 6) + size / 2;
      this.face(cx, cy, size, id, chosen.includes(id) ? BLUE : {});
      this.add.zone(cx, cy, cell, size + 6).setInteractive({ useHandCursor: true }).on('pointerup', () => this.pick(id));
    });
    return top + 16 + Math.ceil(this.list.length / COLS) * (size + 6);
  }

  // Il nuovo compagno prende il posto di chi è in squadra da più tempo.
  pick(id) {
    if (this.starting || chosen.includes(id)) return;
    const out = chosen.shift();
    chosen.push(id);
    this.foes = this.foes.map((foe) => (foe === id ? out : foe));
    playSfx('tick');
    this.scene.restart({ foes: this.foes });
  }

  createHelp(top, bottom) {
    const { L } = this;
    pixelText(this, L.left, top, 'COME SI GIOCA', { size: TEXT_SIZE.small, color: COLORS.gold });
    let y = top + 17;
    for (const [label, color, text] of HELP) {
      const t = pixelText(this, L.left + 72, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: L.right - L.left - 72, lineSpacing: 4 });
      if (y + t.height > bottom) {
        t.destroy(); // schermi piccoli: c'è tutto nella guida
        break;
      }
      pixelText(this, L.left, y, label, { size: TEXT_SIZE.small, color });
      y += Math.ceil(t.height) + 8;
    }
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    const { L } = this;
    this.playButton.setVisible(false);
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    const ids = [AYO_ID, ...chosen, ...this.foes];
    loadKartModels(ids, (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, 'AyoMotorball', { ids, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
      });
  }
}
