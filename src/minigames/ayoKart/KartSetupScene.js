// Schermata iniziale di Ayo Kart: la scelta del circuito (visto dall'alto: Circuito di Ayolandia coi kart,
// Ayolandia Beach con le moto d'acqua, Ayoplanet con le navicelle spaziali, Ayolandia SkyFly coi deltaplani,
// Ayolandia Sotterranea coi carrelli da miniera, Ayo delle Nevi con le motoslitte, Ayo del Sahara coi buggy, Ayo delle
// Amazzoni coi quad: card su due colonne, alte quanto permette lo schermo, minimappa a sinistra e nome e mezzo a
// destra), i 12 piloti (Ayo e 11 personaggi a caso), i comandi e i pulsanti "Poteri" (riquadro con la spiegazione dei
// poteri dei cubi arcobaleno, `showPowers`) e "Gioca!". Intanto che si guarda si scaricano three.js e i piloti 3D.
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
import { MINIGAME_ID, drawRacers, loadKartModels, racerIds } from './AyoKartScene.js';
import { ITEM_FRAME, createKartTextures } from './art.js';
import { HELP_ORDER, ITEMS } from './items.js';
import { CIRCUITS, CIRCUIT_IDS, VEHICLE_NAMES, getCircuit } from './track.js';

const MARGIN = 16;
const HEADER_H = 56;
const CARD_COLS = 2;
const CARD_H = [50, 74]; // altezza delle card, minima e massima (secondo lo schermo: cardHeight)
const CARD_GAP = 8;
const HELP_H = 128; // spazio per i comandi sotto i piloti
const POWERS_W = 104; // pulsante "Poteri" accanto a "Gioca!"
const POWERS_INTRO = 'Passa sui cubi arcobaleno per prendere un potere e usalo col pulsante OGGETTO. Chi è più indietro trova poteri più forti.';

const HELP = [
  ['STERZO', 'la striscia in basso: appoggia il pollice e spostalo a destra o a sinistra'],
  ['OGGETTO', 'il pulsante sopra lo sterzo (o il pollice in su)'],
  ['PARTENZA', 'tocca lo schermo quando compare il 2'],
];

// Sulle rotaie lo sterzo fa un'altra cosa
const RAIL_HELP = ['STERZO', 'sposta il pollice da una parte: salti sulla rotaia accanto o prendi lo scambio'];

// Colori della card di ogni circuito: sfondo, bordo chiaro, fondo della minimappa, acqua, percorso.
const CARD_COLORS = {
  ayolandia: { face: 0x2f6fd6, light: 0x5a92ec, map: 0x3d9a4a, water: 0x3fa8ff, road: 0x9aa0ae },
  ayolandia_beach: { face: 0x1f8f9e, light: 0x4fc4cf, map: 0x2fc3c8, water: 0x2fc3c8, road: 0xe9f7ff },
  // nello spazio il percorso è arcobaleno (rainbow) su un fondo nero con le stelline
  ayoplanet: { face: 0x3b1d8f, light: 0x8a5cff, map: 0x0c0826, water: 0x0c0826, road: 0xd9ccff, rainbow: true },
  // nel cielo: nuvolette sul fondo azzurro, percorso bianco (la corrente d'aria)
  ayolandia_skyfly: { face: 0x3f93ea, light: 0x9fd4ff, map: 0x7cc4f7, water: 0x7cc4f7, road: 0xffffff },
  // sottoterra: roccia scura, il burrone di lava, rotaia chiara tratteggiata dalle traversine
  ayolandia_sotterranea: { face: 0x8a4a1e, light: 0xd08a3c, map: 0x3a2530, water: 0xff6a1c, road: 0xe6c08a },
  // neve: fondo bianco azzurrino, pista blu
  ayomountain: { face: 0x4a78b8, light: 0xd4e9ff, map: 0xe6f1fc, water: 0x5fb4ea, road: 0x5f9be0 },
  // deserto: giallo sabbia, le sabbie mobili, pista chiara (`picked`: colore del mezzo quando è scelta, il dorato
  // sulla sabbia non si legge)
  ayo_sahara: { face: 0xd49a3a, light: 0xffe08a, map: 0xf0c866, water: 0x8a4f22, road: 0xfff0cc, picked: COLORS.ink },
  // giungla: verde scuro, il fiume, sentiero di terra
  ayo_amazzoni: { face: 0x1f6b34, light: 0x7fd05a, map: 0x2c7d3a, water: 0x3fb8c0, road: 0xd8a868 },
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
    this.helpLayer = null;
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
    this.helpTop = y + 12;
    this.createHelp();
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

  // Altezza delle card: quella che lascia posto a tutto il resto (giri e piloti, facce, comandi, pulsanti).
  cardHeight(cardsTop) {
    const { L } = this;
    const rows = Math.ceil(CIRCUIT_IDS.length / CARD_COLS);
    const face = Math.min(48, Math.floor((L.right - L.left) / 6) - 6);
    const info = 10 + (getScoreMultiplier() > 1 ? 16 : 0);
    const below = info + 12 + 18 + 2 * (face + 8) + 12 + HELP_H + 34;
    return Phaser.Math.Clamp(Math.floor((L.playY - below - cardsTop) / rows) - CARD_GAP, ...CARD_H);
  }

  // Le card dei circuiti, su due colonne (quello scelto col bordo dorato), e sotto giri e piloti.
  // Si ridisegnano (solo loro) a ogni scelta.
  createCircuits(top) {
    const { L } = this;
    this.circuitsTop = top;
    this.circuitLayer?.destroy();
    const layer = this.add.container(0, 0);
    this.circuitLayer = layer;
    layer.add(pixelText(this, L.left, top, 'CIRCUITO', { size: TEXT_SIZE.small, color: COLORS.gold }));
    const cardsTop = top + 16;
    const w = Math.floor((L.right - L.left - CARD_GAP * (CARD_COLS - 1)) / CARD_COLS);
    const h = this.cardHeight(cardsTop);
    CIRCUIT_IDS.forEach((id, i) => {
      this.circuitCard(id, L.left + (i % CARD_COLS) * (w + CARD_GAP), cardsTop + Math.floor(i / CARD_COLS) * (h + CARD_GAP), w, h);
    });
    const def = getCircuit(chosen);
    const infoY = cardsTop + Math.ceil(CIRCUIT_IDS.length / CARD_COLS) * (h + CARD_GAP);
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
    const size = h - 18;
    const mx = x + 8;
    const my = top + 10;
    g.fillStyle(col.map, selected ? 1 : 0.7).fillRoundedRect(mx, my, size, size, 8);
    const xs = samples.map((s) => s.x);
    const zs = samples.map((s) => s.z);
    const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const k = (size - 12) / Math.max(maxX - minX, maxZ - minZ);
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
    // nuvolette sul fondo del cielo
    if (def.sky) {
      g.fillStyle(0xffffff, 0.55);
      for (const [cx, cy] of [[0.24, 0.2], [0.8, 0.86], [0.2, 0.84]]) {
        const [px, py] = [mx + cx * size, my + cy * size];
        g.fillEllipse(px, py, 14, 6).fillCircle(px - 2, py - 3, 4).fillCircle(px + 3, py - 2, 3);
      }
    }
    // il lago sotto il volo col deltaplano (Circuito di Ayolandia)
    const gaps = samples.filter((s) => s.gap);
    if (gaps.length && !def.space) {
      const p = at(gaps[Math.floor(gaps.length / 2)]);
      g.fillStyle(col.water, 0.9).fillEllipse(p.x, p.y, 14, 8);
    }
    // sull'acqua il percorso è una scia chiara tra le boe; sulla terra una strada grigia col bordo scuro
    const lines = def.water ? [[5, 0x1c6f8c], [2, col.road]] : def.sky ? [[5, 0x2f74c0], [3, col.road]]
      : def.snow ? [[5, 0xffffff], [3, col.road]] : [[5, 0x1a1c2c], [3, col.road]];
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
    // rotaie: le traversine scure sul percorso
    if (def.rails) {
      g.fillStyle(0x3a2530, 1);
      samples.forEach((s, i) => {
        if (i % 4 || s.gap) return;
        const p = at(s);
        g.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
      });
    }
    // pista arcobaleno: sopra il bordo chiaro, un tratto per colore
    if (col.rainbow) {
      g.lineStyle(5, 0xd9ccff, 1);
      samples.forEach((s, i) => {
        const a = at(s);
        const b = at(samples[(i + 1) % samples.length]);
        if (!samples[(i + 1) % samples.length].gap) g.lineBetween(a.x, a.y, b.x, b.y);
      });
      samples.forEach((s, i) => {
        const a = at(s);
        const b = at(samples[(i + 1) % samples.length]);
        if (samples[(i + 1) % samples.length].gap) return;
        g.lineStyle(3, Phaser.Display.Color.HSVToRGB((i / samples.length) * 3 % 1, 0.85, 1).color, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
      });
    }
    const start = at(samples[0]);
    g.fillStyle(0xffffff, 1).fillRect(start.x - 3, start.y - 3, 6, 6);
    g.fillStyle(0x1a1c2c, 1).fillRect(start.x - 3, start.y - 3, 3, 3).fillRect(start.x, start.y, 3, 3);
    // sulla card basta il nome senza "Circuito di" (sopra c'è già scritto CIRCUITO)
    const tx = mx + size + 8;
    const wrap = x + w - 4 - tx;
    // (nelle card basse nome e mezzo usano tutta l'altezza, così un nome su due righe non tocca il mezzo)
    const [nameY, vehicleY] = size < 44 ? [top + 8, top + h - 5] : [my + 3, my + size - 2];
    const name = pixelText(this, tx, nameY, def.name.replace(/^Circuito di /, ''), { size: TEXT_SIZE.small, wrapWidth: wrap, lineSpacing: 4 });
    const vehicle = pixelText(this, tx, vehicleY, VEHICLE_NAMES[def.vehicle], { size: TEXT_SIZE.small, color: selected ? CARD_COLORS[id].picked ?? COLORS.gold : COLORS.mist, wrapWidth: wrap, lineSpacing: 4 }).setOrigin(0, 1);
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
    this.createHelp();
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

  // I comandi, sotto i piloti (si riscrivono quando si sceglie un altro circuito).
  createHelp() {
    const { L, helpTop: top } = this;
    const bottom = L.playY - 34;
    this.helpLayer?.destroy();
    const layer = this.add.container(0, 0);
    this.helpLayer = layer;
    layer.add(pixelText(this, L.left, top, 'COMANDI', { size: TEXT_SIZE.small, color: COLORS.gold }));
    let y = top + 18;
    const wrap = L.right - L.left - 84;
    const lines = getCircuit(chosen).rails ? [RAIL_HELP, ...HELP.slice(1)] : HELP;
    for (const [label, text] of lines) {
      const t = pixelText(this, L.left + 84, y, text, { size: TEXT_SIZE.small, color: COLORS.mist, wrapWidth: wrap, lineSpacing: 4 });
      if (y + t.height > bottom) {
        t.destroy(); // non ci sta: niente righe sopra i pulsanti
        break;
      }
      layer.add([pixelText(this, L.left, y, label, { size: TEXT_SIZE.small, color: COLORS.white }), t]);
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
