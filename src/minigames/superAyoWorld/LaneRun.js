// Discesa obliqua a corsie: la pista scende in diagonale verso Ayo, che sta fermo in basso
// e cambia corsia con uno swipe (a destra o a sinistra, una corsia per swipe).
// Gli ostacoli occupano una o due corsie: a volte serve swipare due volte di fila.
// Si disegna sopra al mondo (che resta fermo dietro) e sotto all'HUD.
import { AyoSprite } from '../../components/AyoSprite.js';
import { playSfx } from '../../audio/sfx.js';
import { getEquipped } from '../../save.js';
import { hex } from '../../utils.js';
import { BOARDS, variantKey, zoneKey } from './art.js';
import { DEPTH } from './LevelGenerator.js';
import { PixelCanvas, makeRng } from '../../pixel.js';

const ANGLE = 0.32; // inclinazione della pista rispetto alla verticale (~18°)
const LANE_TIME = 0.11; // secondi per passare a una corsia vicina
const BLOCK_SCALE = 2;
const COIN_LIFT = 40; // le monete galleggiano sopra la pista

const rand = (min, max) => min + Math.random() * (max - min);

// Tutto resta fermo rispetto allo schermo, anche dentro ai contenitori.
function fixToScreen(object) {
  object.setScrollFactor?.(0);
  object.list?.forEach(fixToScreen);
}
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Aspetto della pista per zona: sfondo (bg, specks), pista (track, edge) e tratteggio tra le corsie (line).
// decor: sprite ai lati [texture, frame, scala], di base gli ostacoli della zona. flags: paletti da slalom.
const THEMES = {
  pescarola: {
    // una strada bagnata, col tratteggio giallo
    bg: '#3d3a4a',
    specks: ['#4a4658', '#34313f', '#5a566a'],
    track: '#55525f',
    edge: '#d8d4e0',
    line: '#ffd23f',
  },
  space: {
    // una pista luminosa tra le stelle
    bg: '#140726',
    specks: ['#ffffff', '#4ef0ff', '#3a1a5e', '#3a1a5e'],
    track: '#3a2a5e',
    edge: '#4ef0ff',
    line: '#ff4fa0',
  },
  desert: {
    bg: '#d9a45c',
    specks: ['#c98f4a', '#e8bb78', '#b57a3c'],
    track: '#f0cf8e',
    edge: '#c4622d',
    line: '#fff3d6',
  },
  medina: {
    // vicolo bianco e blu
    bg: '#cfc6b4',
    specks: ['#e0d8c8', '#b8ae9a'],
    track: '#f4f1ea',
    edge: '#2f6fd6',
    line: '#2f6fd6',
  },
  sea: {
    // un canale d'acqua bordato di schiuma
    bg: '#2a7fc8',
    specks: ['#4aa0e0', '#7cc4f4', '#ffffff'],
    track: '#3f9ae0',
    edge: '#e6f6ff',
    line: '#bfe6ff',
  },
  sport: {
    // pista di atletica tra il prato
    bg: '#4aa85a',
    specks: ['#5ec06c', '#3d8f4c', '#7ad86a'],
    track: '#c4483a',
    edge: '#f4f4f4',
    line: '#f4f4f4',
  },
  colli: {
    // stradina tra le vigne
    bg: '#7fb84e',
    specks: ['#6aa53e', '#98cc64', '#7a3a8a'],
    track: '#8a8e9a',
    edge: '#f4f0e0',
    line: '#f4f0e0',
  },
  bologna: {
    // strada di sampietrini tra i portici
    bg: '#b8674a',
    specks: ['#a85a3e', '#c87a5a', '#e0b890'],
    track: '#a89a90',
    edge: '#f0dcb0',
    line: '#d8ccc0',
  },
  dolomiti: {
    bg: '#e6eefa',
    specks: ['#ffffff', '#cddcf0', '#d8e4f5'],
    track: '#f8fbff',
    edge: '#9cbde6',
    line: '#c2d6f0',
    decor: [['saw:pine', 0, 1], ['saw:pine', 0, 1], ['saw:dolomiti:obstacle', 1, 2]],
    flags: true,
  },
  roman: {
    // strada romana di basoli tra la terra della grotta
    bg: '#3a2618',
    specks: ['#4a3424', '#2a1c12', '#5a4230'],
    track: '#8f8478',
    edge: '#e6d6b4',
    line: '#b8442e',
  },
  metro: {
    // binari: massicciata grigia, traversine e rotaie
    bg: '#2a2a34',
    specks: ['#3a3a44', '#1e1e26', '#5a5a64'],
    track: '#5a4a3e',
    edge: '#c8ccd4',
    line: '#ffd23f',
  },
  sewer: {
    // canale d'acqua verde tra i mattoni
    bg: '#2a3a28',
    specks: ['#3a4a34', '#1e2a1c'],
    track: '#3f7a2e',
    edge: '#9adf4a',
    line: '#6abf3a',
  },
  production: {
    bg: '#9aa8b8',
    specks: ['#8a96a6', '#b4c2d0'],
    track: '#dfe6ee',
    edge: '#1f7ae0',
    line: '#ffffff',
  },
  testing: {
    bg: '#8aa098',
    specks: ['#7a9088', '#9ab0a8'],
    track: '#3a404c',
    edge: '#2fc46a',
    line: '#9aa3ad',
  },
  lasermelt: {
    bg: '#1e2028',
    specks: ['#2c3038', '#3a3e48', '#ff7a1c'],
    track: '#4a505c',
    edge: '#ffd23f',
    line: '#ff3048',
  },
};

// Uno scenario a caso porta il suo tema con sé (zone.lane). Le zone senza un tema proprio usano i colori delle colonne (zones.js).
function laneTheme(zone) {
  const [body, light, dark] = zone.pillar;
  const obstacle = zoneKey(zone.id, 'obstacle');
  return {
    bg: dark,
    specks: [body, light],
    track: light,
    edge: body,
    line: '#ffffff',
    decor: [[obstacle, 0, 2], [obstacle, 1, 2]],
    flags: false,
    ...(zone.lane ?? THEMES[zone.id]),
  };
}

function backgroundTexture(scene, key, theme) {
  if (scene.textures.exists(key)) return key;
  const p = new PixelCanvas(64, 64);
  p.rect(0, 0, 64, 64, theme.bg);
  const rng = makeRng(7);
  for (let i = 0; i < 40; i++) p.rect(rng.int(0, 62), rng.int(0, 63), rng.int(1, 3), 1, rng.pick(theme.specks));
  scene.textures.addCanvas(key, p.canvas);
  return key;
}

export class LaneRun {
  constructor(scene, { zone, difficulty, onFinish }) {
    this.scene = scene;
    this.zone = zone;
    this.onFinish = onFinish;
    this.theme = laneTheme(zone);
    this.lane = 0; // corsia di arrivo: -1, 0, 1
    this.laneX = 0; // posizione animata tra le corsie
    this.speed = 380 + difficulty * 110;
    this.traveled = 0;
    this.time = 0;
    this.items = [];
    this.fx = [];
    this.rowsLeft = 20 + Math.round(difficulty * 6);
    this.rowGap = 270 - difficulty * 30;
    this.nextRowAt = 260;
    this.nextDecorAt = 0;
    this.nextFlagAt = 0;
    this.lastFree = 0;
    this.endAt = Infinity;
    this.finished = false;
    this.hits = 0;

    const bgKey = backgroundTexture(scene, `saw:lanebg:${zone.id}`, this.theme);
    this.root = scene.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.lanes);
    this.bg = scene.add.tileSprite(0, 0, 8, 8, bgKey).setOrigin(0);
    this.track = scene.add.graphics();
    this.front = scene.add.container(0, 0); // tutto quello che va ordinato per profondità
    this.root.add([this.bg, this.track, this.front]);

    this.ayoBox = scene.add.container(0, 0);
    this.shadow = scene.add.ellipse(0, 0, 44, 10, 0x1b1326, 0.18);
    const info = BOARDS[zone.vehicle] ?? BOARDS.skate;
    this.board = scene.add.image(0, 0, info.key).setOrigin(0.5, 1);
    this.ayo = new AyoSprite(scene, 0, -(this.board.height - info.deckTop - 2), getEquipped(), { scale: 1, pet: false });
    this.ayoBox.add([this.shadow, this.board, this.ayo]);
    this.front.add(this.ayoBox);
    fixToScreen(this.root);

    this.layout();
    // la pista parte già con qualche albero ai lati
    for (let z = this.zMin; z < this.zMax + 60; z += 70) this.addDecor(z);
  }

  // Misure della pista per lo schermo attuale.
  layout() {
    const L = this.scene.layout;
    this.dirX = Math.sin(ANGLE);
    this.dirY = -Math.cos(ANGLE);
    this.laneW = Math.round(Math.min(72, L.W * 0.17));
    this.ay = Math.round(L.H - L.safe.bottom - 150);
    this.zMax = (this.ay - (L.hudBottom + 10)) / Math.cos(ANGLE);
    this.zMin = -(L.H - this.ay + 80) / Math.cos(ANGLE);
    this.ax = Math.round(L.W / 2 - (this.zMax * this.dirX) / 2);
    this.bg.setSize(L.W, L.H);
  }

  // Corsia (anche frazionaria) e distanza davanti ad Ayo → punto sullo schermo.
  project(lane, z) {
    return [this.ax + lane * this.laneW + z * this.dirX, this.ay + z * this.dirY];
  }

  swipe(dir) {
    if (this.finished) return;
    const next = Phaser.Math.Clamp(this.lane + dir, -1, 1);
    if (next === this.lane) return;
    this.lane = next;
    playSfx('swipe');
  }

  // ---------------------------------------------------------------- pezzi di pista

  addItem(kind, lane, z, sprite) {
    const item = { kind, lane, z, sprite, done: false };
    this.front.add(sprite.setScrollFactor(0));
    this.items.push(item);
    return item;
  }

  addBlock(lane, z) {
    const explosive = Math.random() < 0.2;
    const key = variantKey(this.zone.id, explosive ? 'explosive' : 'obstacle');
    const frame = explosive ? 0 : Math.floor(Math.random() * 2);
    const sprite = this.scene.add.image(0, 0, key, frame).setOrigin(0.5, 1).setScale(BLOCK_SCALE);
    this.addItem('block', lane, z, sprite).explosive = explosive;
  }

  addCoins(lane, z, n) {
    for (let k = 0; k < n; k++) {
      const sprite = this.scene.add.image(0, 0, 'saw:coin', 0).setScale(2);
      this.addItem('coin', lane, z + k * 46, sprite);
    }
  }

  addDecor(z) {
    for (const side of [-1, 1]) {
      if (Math.random() < 0.35) continue;
      const [key, frame, scale] = pick(this.theme.decor);
      const sprite = this.scene.add.image(0, 0, key, frame).setOrigin(0.5, 1).setScale(scale);
      this.addItem('decor', side * rand(2.1, 3.4), z + rand(-20, 20), sprite);
    }
  }

  addFlags(z) {
    const frame = Math.floor(z / 10) % 2;
    for (const side of [-1, 1]) {
      const sprite = this.scene.add.image(0, 0, 'saw:flag', frame).setOrigin(0.5, 1);
      this.addItem('decor', side * 1.68, z, sprite);
    }
  }

  // Una fila di ostacoli: almeno una corsia è sempre libera.
  // Ogni tanto la corsia libera è dalla parte opposta a quella di prima: serve un doppio swipe.
  spawnRow() {
    const z = this.zMax + 40;
    const lanes = [-1, 0, 1];
    const r = Math.random();
    let free;
    if (this.lastFree !== 0 && Math.random() < 0.35) free = -this.lastFree;
    else free = pick(lanes);
    let blocked;
    if (r < 0.4) blocked = [pick(lanes.filter((l) => l !== free))];
    else if (r < 0.9) blocked = lanes.filter((l) => l !== free);
    else blocked = [];
    blocked.forEach((l) => this.addBlock(l, z));
    if (Math.random() < 0.6) this.addCoins(free, z - 20, 3);
    this.lastFree = free;
  }

  // ---------------------------------------------------------------- aggiornamento

  update(dt) {
    this.time += dt;
    const step = this.speed * dt;
    this.traveled += step;

    const diff = this.lane - this.laneX;
    this.laneX += Phaser.Math.Clamp(diff, -dt / LANE_TIME, dt / LANE_TIME);

    while (this.rowsLeft > 0 && this.traveled >= this.nextRowAt) {
      this.spawnRow();
      this.rowsLeft -= 1;
      this.nextRowAt += this.rowGap + rand(0, 40);
      if (this.rowsLeft === 0) this.endAt = this.traveled + this.zMax + 220;
    }
    while (this.traveled >= this.nextDecorAt) {
      this.addDecor(this.zMax + 60);
      this.nextDecorAt += 70;
    }
    if (this.theme.flags) {
      while (this.traveled >= this.nextFlagAt) {
        this.addFlags(this.zMax + 50);
        this.nextFlagAt += 230;
      }
    }

    const lane = Math.round(this.laneX);
    const coinFrame = Math.floor(this.time * 9) % 4;
    this.items = this.items.filter((item) => {
      const before = item.z;
      item.z -= step;
      if (!item.done && item.kind === 'block' && before > 0 && item.z <= 0 && item.lane === lane) this.hitBlock(item);
      if (!item.done && item.kind === 'coin' && Math.abs(item.z) < 24 && Math.abs(item.lane - this.laneX) < 0.5) this.takeCoin(item);
      if (item.z < this.zMin) {
        item.sprite.destroy();
        return false;
      }
      if (item.done) return true;
      const [x, y] = this.project(item.lane, item.z);
      item.sprite.setPosition(Math.round(x), Math.round(item.kind === 'coin' ? y - COIN_LIFT : y));
      if (item.kind === 'coin') item.sprite.setFrame(coinFrame);
      return true;
    });

    // Ayo: piega verso la corsia in cui sta andando e ondeggia un po'
    const [ax, ay] = this.project(this.laneX, 0);
    this.ayoBox.setPosition(Math.round(ax), Math.round(ay));
    this.ayoBox.rotation = Phaser.Math.Clamp(diff * 0.5, -0.25, 0.25);
    this.ayo.y = -(this.board.height - 2) + Math.round(Math.sin(this.time * 9) * 1.5);
    this.ayoBox.setAlpha(this.scene.rider.currentAlpha());

    this.fx = this.fx.filter((f) => {
      f.t += dt;
      const frame = Math.floor(f.t / 0.06);
      if (frame > 5) {
        f.destroy();
        return false;
      }
      f.setFrame(frame);
      return true;
    });

    this.front.sort('y');
    this.drawTrack();
    this.bg.tilePositionX = Math.round(this.traveled * this.dirX);
    this.bg.tilePositionY = Math.round(this.traveled * this.dirY);

    if (!this.finished && this.traveled >= this.endAt) {
      this.finished = true;
      this.onFinish?.({ hits: this.hits });
    }
  }

  hitBlock(item) {
    item.done = true;
    const sprite = item.sprite;
    const hurt = this.scene.playerHit();
    if (hurt) this.hits += 1;
    else if (this.scene.powered) this.scene.score += 100;
    if (item.explosive) {
      const fx = this.scene.add.sprite(sprite.x, sprite.y - 20, 'saw:explosion', 0).setScale(2).setScrollFactor(0);
      fx.t = 0;
      this.front.add(fx);
      this.fx.push(fx);
      playSfx('explosion');
      sprite.setVisible(false);
      return;
    }
    playSfx('break');
    // l'ostacolo vola via
    this.scene.tweens.add({
      targets: sprite,
      x: sprite.x + (item.lane <= 0 ? -90 : 90),
      y: sprite.y - 80,
      angle: item.lane <= 0 ? -200 : 200,
      alpha: 0,
      duration: 500,
      ease: 'Quad.easeOut',
    });
  }

  takeCoin(item) {
    item.done = true;
    this.scene.collectCoin(item.sprite.x, item.sprite.y, false);
    this.scene.tweens.add({ targets: item.sprite, y: item.sprite.y - 40, alpha: 0, duration: 250 });
  }

  drawTrack() {
    const g = this.track;
    const t = this.theme;
    g.clear();
    const z0 = this.zMin - 40;
    const z1 = this.zMax + 120;
    const quad = (l0, l1, za, zb, color) => {
      const pts = [this.project(l0, za), this.project(l1, za), this.project(l1, zb), this.project(l0, zb)];
      g.fillStyle(hex(color));
      g.fillPoints(pts.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) })), true);
    };
    quad(-1.62, 1.62, z0, z1, t.edge);
    quad(-1.5, 1.5, z0, z1, t.track);
    // tratteggio tra le corsie, che scorre verso Ayo
    const dash = 34;
    const period = 70;
    const offset = this.traveled % period;
    for (const l of [-0.5, 0.5]) {
      for (let z = z0 - offset; z < z1; z += period) quad(l - 0.035, l + 0.035, z, z + dash, t.line);
    }
  }

  destroy() {
    this.root.destroy();
  }
}
