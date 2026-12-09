// Schermata iniziale di Ayo Kart: la pista (vista dall'alto), i 12 piloti (Ayo e tutti i personaggi),
// i comandi e il pulsante "Gioca!". Intanto che si guarda si scaricano three.js e i piloti 3D.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { faceTexture, modelPath } from '../../characters.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { getEquipped, getScoreMultiplier } from '../../save.js';
import { PixelButton } from '../../ui/Button.js';
import { iconKey } from '../../ui/icons.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { loadThree, preloadModel } from '../ayoVolley/three.js';
import { MINIGAME_ID, loadKartModels, racerIds } from './AyoKartScene.js';
import { createKartTextures } from './art.js';
import { TRACK } from './track.js';

const MARGIN = 16;
const HEADER_H = 56;

const HELP = [
  ['STERZO', 'la striscia in basso: appoggia il pollice e spostalo a destra o a sinistra'],
  ['DERAPA', 'sterza al massimo in curva, poi più sterzi più stringi. Scintille blu, arancioni, viola: togli il pollice = turbo'],
  ['OGGETTO', 'il pulsante sopra lo sterzo (o il pollice in su)'],
  ['PARTENZA', 'tocca lo schermo quando compare il 2'],
  ['SALTI', 'tocca lo schermo appena stacchi = acrobazia e turbo'],
];

// La pista vista dall'alto: punti della curva chiusa (Catmull-Rom semplice) con { x, z, gap }.
function outline(def, steps = 10) {
  const P = def.points;
  const n = P.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [P[(i - 1 + n) % n], P[i], P[(i + 1) % n], P[(i + 2) % n]];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push({ x: f(p0[0], p1[0], p2[0], p3[0]), z: f(p0[1], p1[1], p2[1], p3[1]), gap: def.segments[i] === 'gap' && s > 0 });
    }
  }
  return out;
}

export class KartSetupScene extends Phaser.Scene {
  constructor() {
    super('KartSetup');
  }

  init(data) {
    this.minigameId = data?.minigameId ?? MINIGAME_ID;
  }

  create() {
    loadThree().catch(() => {});
    for (const id of racerIds()) preloadModel(modelPath(id));
    createKartTextures(this);
    this.starting = false;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const L = { W, H, safe, left: safe.left + MARGIN, right: W - safe.right - MARGIN, headerBottom: safe.top + HEADER_H };
    L.playY = H - safe.bottom - 40;
    this.L = L;
    this.createHeader();
    let y = L.headerBottom + 14;
    y = this.createTrackCard(y);
    y = this.createRacers(y + 14);
    this.createHelp(y + 14, L.playY - 44);
    this.playButton = new PixelButton(this, L.W / 2, L.playY, {
      width: evenDown(Math.min(300, L.right - L.left)),
      height: 56,
      label: 'Gioca!',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.play(),
    });
    restartOnResize(this, () => ({ minigameId: this.minigameId }));
    enterScene(this);
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Home') });
    pixelText(this, L.left + 56, midY, 'Ayo Kart').setOrigin(0, 0.5);
  }

  // Pista vista dall'alto, nome, giri e piloti.
  createTrackCard(top) {
    const { L } = this;
    const w = L.right - L.left;
    const h = 132;
    const g = this.add.graphics();
    g.fillStyle(0x2f6fd6, 1).fillRoundedRect(L.left, top, w, h, 10);
    g.fillStyle(0x5a92ec, 1).fillRoundedRect(L.left, top, w, 4, 2);
    // minimappa (qui three.js non c'è ancora: la curva si calcola a mano dai punti della pista)
    const samples = outline(TRACK);
    const size = h - 20;
    const mx = L.left + 10;
    const my = top + 10;
    g.fillStyle(0x3d9a4a, 1).fillRoundedRect(mx, my, size, size, 8);
    const xs = samples.map((s) => s.x);
    const zs = samples.map((s) => s.z);
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const k = (size - 16) / Math.max(maxX - minX, maxZ - minZ);
    const ox = mx + (size - (maxX - minX) * k) / 2;
    const oy = my + (size - (maxZ - minZ) * k) / 2;
    const at = (s) => ({ x: ox + (s.x - minX) * k, y: oy + (s.z - minZ) * k });
    // il lago sotto il salto col deltaplano
    const gaps = samples.filter((s) => s.gap);
    if (gaps.length) {
      const p = at(gaps[Math.floor(gaps.length / 2)]);
      g.fillStyle(0x3fa8ff, 0.9).fillEllipse(p.x, p.y, 22, 12);
    }
    for (const [lw, color] of [[7, 0x1a1c2c], [4, 0x9aa0ae]]) {
      g.lineStyle(lw, color, 1);
      g.beginPath();
      samples.forEach((s, i) => {
        const p = at(s);
        if (i === 0 || s.gap) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      });
      g.lineTo(at(samples[0]).x, at(samples[0]).y);
      g.strokePath();
    }
    const start = at(samples[0]);
    g.fillStyle(0xffffff, 1).fillRect(start.x - 4, start.y - 4, 8, 8);
    g.fillStyle(0x1a1c2c, 1).fillRect(start.x - 4, start.y - 4, 4, 4).fillRect(start.x, start.y, 4, 4);
    const tx = mx + size + 14;
    pixelText(this, tx, top + 16, 'PISTA', { size: TEXT_SIZE.small, color: COLORS.gold });
    pixelText(this, tx, top + 34, TRACK.name, { size: TEXT_SIZE.small, wrapWidth: L.right - tx - 8 });
    pixelText(this, tx, top + 70, `${TRACK.laps} giri`, { size: TEXT_SIZE.small, color: COLORS.mist });
    pixelText(this, tx, top + 86, `${racerIds().length} piloti`, { size: TEXT_SIZE.small, color: COLORS.mist });
    const mult = getScoreMultiplier();
    if (mult > 1) pixelText(this, tx, top + 106, `Felicità: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight, wrapWidth: L.right - tx - 8 });
    return top + h;
  }

  // Le facce dei piloti: Ayo per primo.
  createRacers(top) {
    const { L } = this;
    pixelText(this, L.left, top, 'PILOTI', { size: TEXT_SIZE.small, color: COLORS.gold });
    const ids = racerIds();
    const equipped = getEquipped();
    const cols = 6;
    const cell = Math.floor((L.right - L.left) / cols);
    const face = Math.min(48, cell - 6);
    ids.forEach((id, i) => {
      const cx = L.left + cell * (i % cols) + cell / 2;
      const cy = top + 18 + Math.floor(i / cols) * (face + 8) + face / 2;
      const g = this.add.graphics();
      g.fillStyle(i === 0 ? 0x2f5fae : hex(COLORS.slate), 1).fillRoundedRect(cx - face / 2, cy - face / 2, face, face, 6);
      if (i === 0) g.lineStyle(2, hex(COLORS.gold), 1).strokeRoundedRect(cx - face / 2, cy - face / 2, face, face, 6);
      const key = faceTexture(this, id, i === 0 ? equipped : null);
      const img = this.add.image(cx, cy, key);
      const src = this.textures.get(key).getSourceImage();
      img.setScale(Math.max(1, Math.floor((face - 6) / Math.max(src.width, src.height))));
    });
    const rows = Math.ceil(ids.length / cols);
    return top + 18 + rows * (face + 8);
  }

  createHelp(top, bottom) {
    const { L } = this;
    pixelText(this, L.left, top, 'COMANDI', { size: TEXT_SIZE.small, color: COLORS.gold });
    let y = top + 18;
    const wrap = L.right - L.left - 84;
    for (const [label, text] of HELP) {
      if (y > bottom - 10) break;
      pixelText(this, L.left, y, label, { size: TEXT_SIZE.small, color: COLORS.white });
      const t = pixelText(this, L.left + 84, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: wrap, lineSpacing: 4 });
      y += t.height + 8;
    }
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    const L = this.L;
    this.playButton.setVisible(false);
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    loadKartModels(racerIds(), (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, 'AyoKart', { minigameId: this.minigameId, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
        pixelText(this, L.W / 2, L.playY - 40, 'Errore nel caricamento, riprova', { size: TEXT_SIZE.small, color: COLORS.orange }).setOrigin(0.5);
      });
  }
}
