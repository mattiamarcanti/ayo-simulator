// Schermata iniziale di Ayo Kart: la scelta del circuito (visto dall'alto: Circuito di Ayolandia coi kart,
// Circuito di Ayolandia Beach con le moto d'acqua, Circuito di Ayoplanet con le navicelle spaziali), il
// personaggio con cui si gioca, i 12 piloti (il giocatore e 11 a caso), i comandi e i pulsanti "Poteri" (riquadro con la spiegazione dei poteri
// dei cubi arcobaleno, `showPowers`) e "Gioca!". Intanto che si guarda si scaricano three.js e i piloti 3D.
import { COLORS, TEXT_SIZE } from '../../config.js';
import { AYO_ID, characterDriving, faceTexture, modelPath } from '../../characters.js';
import { enterScene, goTo, restartOnResize } from '../../scenes/nav.js';
import { getDrivingStyle, getEquipped, getPlayer, getScoreMultiplier, setPlayer } from '../../save.js';
import { PixelButton } from '../../ui/Button.js';
import { openCharacterPicker, playerRow } from '../../ui/characterPicker.js';
import { iconKey } from '../../ui/icons.js';
import { createProgressBar } from '../../ui/progressBar.js';
import { getSafeArea } from '../../ui/safeArea.js';
import { pixelText } from '../../ui/text.js';
import { evenDown, hex } from '../../utils.js';
import { loadThree, preloadModel } from '../ayoVolley/three.js';
import { MINIGAME_ID, drawRacers, loadKartModels, racerIds, setRacer } from './AyoKartScene.js';
import { ITEM_FRAME, createKartTextures } from './art.js';
import { HELP_ORDER, ITEMS } from './items.js';
import { CIRCUITS, CIRCUIT_IDS, VEHICLE_NAMES, getCircuit } from './track.js';

const MARGIN = 16;
const HEADER_H = 56;
const CARD_H = 156;
const PLAYER_H = 52; // riga "GIOCHI CON"
const POWERS_W = 104; // pulsante "Poteri" accanto a "Gioca!"
const POWERS_INTRO = 'Passa sui cubi arcobaleno per prendere un potere e usalo col pulsante OGGETTO. Chi è più indietro trova poteri più forti.';

const HELP = [
  ['STERZO', 'la striscia in basso: appoggia il pollice e spostalo a destra o a sinistra'],
  ['OGGETTO', 'il pulsante sopra lo sterzo (o il pollice in su)'],
  ['PARTENZA', 'tocca quando compare il 2'],
];

// Colori della card di ogni circuito: sfondo, bordo chiaro, fondo della minimappa, acqua, percorso.
const CARD_COLORS = {
  ayolandia: { face: 0x2f6fd6, light: 0x5a92ec, map: 0x3d9a4a, water: 0x3fa8ff, road: 0x9aa0ae },
  ayolandia_beach: { face: 0x1f8f9e, light: 0x4fc4cf, map: 0x2fc3c8, water: 0x2fc3c8, road: 0xe9f7ff },
  // nello spazio il percorso è arcobaleno (rainbow) su un fondo nero con le stelline
  ayoplanet: { face: 0x3b1d8f, light: 0x8a5cff, map: 0x0c0826, water: 0x0c0826, road: 0xd9ccff, rainbow: true },
};

// L'ultimo circuito scelto (resta finché il gioco è aperto, così "Rigioca" riparte dallo stesso).
let chosen = CIRCUIT_IDS[0];

// Il circuito visto dall'alto: punti della curva chiusa (Catmull-Rom semplice) con { x, z, gap }.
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
    if (data?.circuit && CIRCUITS[data.circuit]) chosen = data.circuit;
    // girando il telefono la schermata si ricostruisce coi piloti già estratti (Phaser poi ripassa gli stessi dati)
    if (!data?.sameRacers) drawRacers();
    if (data) data.sameRacers = false;
  }

  create() {
    loadThree().catch(() => {});
    for (const id of racerIds()) preloadModel(modelPath(id));
    createKartTextures(this);
    this.starting = false;
    this.circuitLayer = null;
    this.racersLayer = null;
    this.cameras.main.setBackgroundColor(COLORS.ink);
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const L = { W, H, safe, left: safe.left + MARGIN, right: W - safe.right - MARGIN, headerBottom: safe.top + HEADER_H };
    L.playY = H - safe.bottom - 40;
    this.L = L;
    this.createHeader();
    let y = L.headerBottom + 12;
    y = this.createCircuits(y);
    y = this.createRacers(y + 12);
    this.createHelp(y + 12, L.playY - 34);
    // "Poteri" a sinistra e "Gioca!" nel resto della riga (larga al massimo 300 come prima)
    const rowW = evenDown(Math.min(300 + POWERS_W + 8, L.right - L.left));
    const rowLeft = Math.round(L.W / 2 - rowW / 2);
    const playW = rowW - POWERS_W - 8;
    this.powersButton = new PixelButton(this, rowLeft + POWERS_W / 2, L.playY, {
      width: POWERS_W,
      height: 56,
      label: 'Poteri',
      fontSize: TEXT_SIZE.small,
      onClick: () => this.showPowers(),
    });
    this.playButton = new PixelButton(this, rowLeft + POWERS_W + 8 + playW / 2, L.playY, {
      width: playW,
      height: 56,
      label: 'Gioca!',
      fontSize: TEXT_SIZE.normal,
      face: COLORS.grass,
      faceLight: COLORS.grassLight,
      textColor: COLORS.ink,
      onClick: () => this.play(),
    });
    restartOnResize(this, () => ({ minigameId: this.minigameId, circuit: chosen, sameRacers: true }));
    enterScene(this);
  }

  createHeader() {
    const { L } = this;
    const g = this.add.graphics();
    g.fillStyle(hex(COLORS.ink)).fillRect(0, 0, L.W, L.headerBottom);
    g.fillStyle(hex(COLORS.slate)).fillRect(0, L.headerBottom, L.W, 2);
    const midY = L.safe.top + HEADER_H / 2;
    new PixelButton(this, L.left + 22, midY, { width: 44, height: 44, icon: iconKey('back'), onClick: () => goTo(this, 'Minigames') });
    pixelText(this, L.left + 56, midY, 'Ayo Kart').setOrigin(0, 0.5);
  }

  // Le card dei circuiti, una accanto all'altra (quello scelto col bordo dorato), e sotto giri e piloti.
  // Si ridisegnano (solo loro) a ogni scelta.
  createCircuits(top) {
    const { L } = this;
    this.circuitsTop = top;
    this.circuitLayer?.destroy();
    const layer = this.add.container(0, 0);
    this.circuitLayer = layer;
    layer.add(pixelText(this, L.left, top, 'CIRCUITO', { size: TEXT_SIZE.small, color: COLORS.gold }));
    const cardsTop = top + 16;
    const gap = 10;
    const w = Math.floor((L.right - L.left - gap * (CIRCUIT_IDS.length - 1)) / CIRCUIT_IDS.length);
    CIRCUIT_IDS.forEach((id, i) => this.circuitCard(id, L.left + i * (w + gap), cardsTop, w, CARD_H));
    const def = getCircuit(chosen);
    const infoY = cardsTop + CARD_H + 8;
    layer.add(pixelText(this, L.left, infoY, `${def.laps} giri · ${racerIds().length} piloti`, { size: TEXT_SIZE.small, color: COLORS.mist }));
    let bottom = infoY + 10;
    const mult = getScoreMultiplier();
    if (mult > 1) {
      layer.add(pixelText(this, L.left, infoY + 16, `Felicità di Ayo: punti ×${mult.toFixed(1)}`, { size: TEXT_SIZE.small, color: COLORS.grassLight }));
      bottom += 16;
    }
    return bottom;
  }

  circuitCard(id, x, top, w, h) {
    const def = CIRCUITS[id];
    const col = CARD_COLORS[id] ?? CARD_COLORS.ayolandia;
    const selected = id === chosen;
    const layer = this.circuitLayer;
    const g = this.add.graphics();
    layer.add(g);
    g.fillStyle(col.face, selected ? 1 : 0.5).fillRoundedRect(x, top, w, h, 10);
    g.fillStyle(col.light, selected ? 1 : 0.5).fillRoundedRect(x, top, w, 4, 2);
    if (selected) g.lineStyle(3, hex(COLORS.gold), 1).strokeRoundedRect(x + 1.5, top + 1.5, w - 3, h - 3, 10);
    // minimappa (qui three.js non c'è ancora: la curva si calcola a mano dai punti del circuito)
    const samples = outline(def);
    const size = Math.min(w - 20, 92);
    const mx = Math.round(x + (w - size) / 2);
    const my = top + 10;
    g.fillStyle(col.map, selected ? 1 : 0.7).fillRoundedRect(mx, my, size, size, 8);
    const xs = samples.map((s) => s.x);
    const zs = samples.map((s) => s.z);
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const k = (size - 14) / Math.max(maxX - minX, maxZ - minZ);
    const ox = mx + (size - (maxX - minX) * k) / 2;
    const oy = my + (size - (maxZ - minZ) * k) / 2;
    const at = (s) => ({ x: ox + (s.x - minX) * k, y: oy + (s.z - minZ) * k });
    // stelline sul fondo dello spazio
    if (col.rainbow) {
      for (let i = 0; i < 26; i++) {
        const sx = mx + 4 + ((i * 37) % (size - 8));
        const sy = my + 4 + ((i * 53 + 11) % (size - 8));
        g.fillStyle(0xffffff, i % 3 ? 0.45 : 0.9).fillRect(sx, sy, i % 4 ? 1 : 2, i % 4 ? 1 : 2);
      }
    }
    // il lago sotto il volo col deltaplano (Circuito di Ayolandia)
    const gaps = samples.filter((s) => s.gap);
    if (gaps.length && !def.space) {
      const p = at(gaps[Math.floor(gaps.length / 2)]);
      g.fillStyle(col.water, 0.9).fillEllipse(p.x, p.y, 20, 11);
    }
    // sull'acqua il percorso è una scia chiara tra le boe; sulla terra una strada grigia col bordo scuro
    const lines = def.water ? [[7, 0x1c6f8c], [3, col.road]] : [[7, 0x1a1c2c], [4, col.road]];
    for (const [lw, color] of lines) {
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
    // pista arcobaleno: sopra il bordo chiaro, un tratto per colore
    if (col.rainbow) {
      g.lineStyle(7, 0xd9ccff, 1);
      samples.forEach((s, i) => {
        const a = at(s);
        const b = at(samples[(i + 1) % samples.length]);
        if (!samples[(i + 1) % samples.length].gap) g.lineBetween(a.x, a.y, b.x, b.y);
      });
      samples.forEach((s, i) => {
        const a = at(s);
        const b = at(samples[(i + 1) % samples.length]);
        if (samples[(i + 1) % samples.length].gap) return;
        g.lineStyle(4, Phaser.Display.Color.HSVToRGB((i / samples.length) * 3 % 1, 0.85, 1).color, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
      });
    }
    const start = at(samples[0]);
    g.fillStyle(0xffffff, 1).fillRect(start.x - 4, start.y - 4, 8, 8);
    g.fillStyle(0x1a1c2c, 1).fillRect(start.x - 4, start.y - 4, 4, 4).fillRect(start.x, start.y, 4, 4);
    // sulla card basta il nome senza "Circuito di" (sopra c'è già scritto CIRCUITO)
    const name = pixelText(this, x + w / 2, my + size + 8, def.name.replace(/^Circuito di /, ''), { size: TEXT_SIZE.small, wrapWidth: w - 12, align: 'center', lineSpacing: 3 }).setOrigin(0.5, 0);
    const vehicle = pixelText(this, x + w / 2, top + h - 10, VEHICLE_NAMES[def.vehicle], { size: TEXT_SIZE.small, color: selected ? COLORS.gold : COLORS.mist }).setOrigin(0.5, 1);
    layer.add([name, vehicle]);
    // tutta la card si tocca per scegliere il circuito
    const zone = this.add.zone(x + w / 2, top + h / 2, w, h).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => this.choose(id));
    layer.add(zone);
  }

  choose(id) {
    if (this.starting || id === chosen) return;
    chosen = id;
    this.createCircuits(this.circuitsTop);
  }

  // Sotto al nome: lo stile di guida (quello di Ayo lo sceglie il giocatore nella sezione Personaggi).
  playerLines(id) {
    return [`Guida: ${id === AYO_ID ? getDrivingStyle() : characterDriving(id)}`];
  }

  openPicker() {
    if (this.starting) return;
    openCharacterPicker(this, {
      title: 'Chi guida?',
      current: racerIds()[0],
      lines: (id) => this.playerLines(id),
      onPick: (id) => {
        setPlayer('kart', id);
        setRacer(getPlayer('kart'));
        preloadModel(modelPath(racerIds()[0]));
        this.createRacers(this.racersTop);
      },
    });
  }

  // Con chi si gioca (toccando si cambia) e le facce dei piloti, il giocatore per primo. Si ridisegna a ogni scelta.
  createRacers(top) {
    const { L } = this;
    this.racersTop = top;
    this.racersLayer?.destroy();
    const layer = this.add.container(0, 0);
    this.racersLayer = layer;
    layer.add(pixelText(this, L.left, top, 'GIOCHI CON', { size: TEXT_SIZE.small, color: COLORS.gold }));
    layer.add(playerRow(this, {
      x: L.left, y: top + 14, width: L.right - L.left, height: PLAYER_H, id: racerIds()[0], lines: this.playerLines(racerIds()[0]), onClick: () => this.openPicker(),
    }));
    top += 14 + PLAYER_H + 12;
    layer.add(pixelText(this, L.left, top, 'PILOTI', { size: TEXT_SIZE.small, color: COLORS.gold }));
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
      const key = faceTexture(this, id, id === AYO_ID ? equipped : null);
      const img = this.add.image(cx, cy, key);
      const src = this.textures.get(key).getSourceImage();
      img.setScale(Math.max(1, Math.floor((face - 6) / Math.max(src.width, src.height))));
      layer.add([g, img]);
    });
    const rows = Math.ceil(ids.length / cols);
    return top + 18 + rows * (face + 8);
  }

  createHelp(top, bottom) {
    const { L } = this;
    const title = pixelText(this, L.left, top, 'COMANDI', { size: TEXT_SIZE.small, color: COLORS.gold });
    let y = top + 18;
    const wrap = L.right - L.left - 84;
    for (const [label, text] of HELP) {
      const t = pixelText(this, L.left + 84, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: wrap, lineSpacing: 4 });
      // se non c'è più posto (schermi piccoli) ci si ferma: c'è tutto nella guida
      if (y + t.height > bottom) {
        t.destroy();
        if (y === top + 18) title.destroy(); // nemmeno una riga
        break;
      }
      pixelText(this, L.left, y, label, { size: TEXT_SIZE.small, color: COLORS.white });
      y += t.height + 8;
    }
  }

  // Riquadro POTERI sopra la schermata: per ogni potere icona, nome e spiegazione (ITEMS e HELP_ORDER in
  // items.js). Si chiude toccando ovunque; il velo ferma i tocchi per i pulsanti sotto.
  showPowers() {
    if (this.starting || this.powersLayer) return;
    const { L } = this;
    const layer = this.add.container(0, 0).setDepth(100);
    this.powersLayer = layer;
    const close = () => {
      layer.destroy();
      this.powersLayer = null;
    };
    const veil = this.add.rectangle(0, 0, L.W, L.H, hex(COLORS.ink), 0.85).setOrigin(0).setInteractive();
    veil.on('pointerup', close);
    const panel = this.add.graphics();
    layer.add([veil, panel]);

    const left = L.left;
    const width = L.right - L.left;
    const textX = left + 14 + ITEM_FRAME + 12;
    const wrap = left + width - 12 - textX;
    const top = L.safe.top + 16;
    let y = top + 14;
    const title = pixelText(this, L.W / 2, y, 'POTERI', { size: TEXT_SIZE.normal, color: COLORS.gold }).setOrigin(0.5, 0);
    y += 26;
    const intro = pixelText(this, left + 14, y, POWERS_INTRO, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: width - 28, lineSpacing: 4 });
    layer.add([title, intro]);
    y += Math.ceil(intro.height) + 14;
    for (const id of HELP_ORDER) {
      const item = ITEMS[id];
      const icon = this.add.image(left + 14 + ITEM_FRAME / 2, y + ITEM_FRAME / 2 - 2, 'kart:items', item.frame);
      const name = pixelText(this, textX, y, item.name, { size: TEXT_SIZE.small, color: COLORS.white });
      const help = pixelText(this, textX, y + 13, item.help, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: wrap, lineSpacing: 4 });
      layer.add([icon, name, help]);
      y += Math.max(ITEM_FRAME, 13 + Math.ceil(help.height)) + 10;
    }
    const hint = pixelText(this, L.W / 2, y + 4, 'Tocca per chiudere', { size: TEXT_SIZE.small, color: COLORS.gold }).setOrigin(0.5, 0);
    layer.add(hint);
    this.tweens.add({ targets: hint, alpha: 0.3, duration: 520, yoyo: true, repeat: -1 });
    y += 26;
    panel.fillStyle(hex(COLORS.slate)).fillRoundedRect(left, top, width, y - top, 8);
    panel.lineStyle(2, hex(COLORS.slateLight)).strokeRoundedRect(left, top, width, y - top, 8);
    // sugli schermi bassi il riquadro si rimpicciolisce intorno al centro per stare tutto dentro
    const room = L.H - L.safe.bottom - 16 - top;
    if (y - top > room) {
      const k = room / (y - top);
      layer.setScale(k).setPosition((1 - k) * L.W / 2, (1 - k) * top);
      veil.setScale(1 / k).setPosition(-((1 - k) * L.W / 2) / k, -((1 - k) * top) / k);
    }
  }

  play() {
    if (this.starting) return;
    this.starting = true;
    const L = this.L;
    this.playButton.setVisible(false);
    this.powersButton.setVisible(false);
    this.powersLayer?.destroy();
    const bar = createProgressBar(this, L.W / 2, L.playY, Math.min(300, L.right - L.left));
    loadKartModels(racerIds(), (v) => bar.set(v))
      .then((models) => {
        bar.set(1);
        this.time.delayedCall(180, () => goTo(this, 'AyoKart', { minigameId: this.minigameId, circuit: chosen, models }));
      })
      .catch(() => {
        bar.destroy();
        this.starting = false;
        this.playButton.setVisible(true);
        this.powersButton.setVisible(true);
        pixelText(this, L.W / 2, L.playY - 40, 'Errore nel caricamento, riprova', { size: TEXT_SIZE.small, color: COLORS.orange }).setOrigin(0.5);
      });
  }
}
