// Viaggi tra la Terra e lo Spazio, al posto del portale (scenari con `orbit: true` in zones.js).
// - Partenza: alla fine dello scenario c'è un razzo sulla rampa. Ayo ci salta dentro (la faccia si vede
//   nell'oblò), conto alla rovescia, decollo; poi il cielo scorre dalle nuvole fino alle stelle (ride)
//   e nello Spazio il razzo lo lascia sulla pista e se ne va.
// - Ritorno: Ayo salta in una capsula che si sgancia, le stelle scorrono al contrario, la capsula prende fuoco
//   nell'atmosfera, si apre il paracadute e atterra nello scenario nuovo. Se si arriva sotto terra, invece del
//   paracadute la capsula entra nella terra e Ayo cade dal soffitto (dropFromCeiling della scena).
import { playSfx } from '../../audio/sfx.js';
import { AYO_ID, faceTexture } from '../../characters.js';
import { PixelCanvas, makeRng, makeSheet, mix } from '../../pixel.js';
import { getEquipped } from '../../save.js';
import { DEPTH, GROUND } from './LevelGenerator.js';
import { BODY_H } from './Rider.js';

const OUT = '#1b1326';
const PAD_H = 9; // altezza della rampa
const SHIP_EYE = 62; // altezza dell'oblò del razzo dalla base
const POD_EYE = 24; // e della capsula
const SKY_H = 2600;
const EARTH_PART = 0.12; // parte del viaggio dentro la terra, partendo da sotto terra (o arrivandoci)
// colori del cielo, dall'alto (spazio) al basso (terra)
const SKY = [[0, '#04020c'], [0.3, '#0c0624'], [0.5, '#1d2a6e'], [0.72, '#3a78d8'], [1, '#bfe4ff']];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mod = (v, n) => ((v % n) + n) % n;

// ---------------------------------------------------------------- disegni

export function createSpaceTextures(scene) {
  makeSheet(scene, 'saw:ship', 64, 112, 1, (p) => {
    // alette, corpo, punta
    p.poly([[14, 66], [1, 92], [1, 106], [15, 98]], '#e53b3b').poly([[50, 66], [63, 92], [63, 106], [49, 98]], '#b0242c');
    p.poly([[1, 92], [3, 88], [3, 103], [1, 106]], '#ff7a7a');
    p.rect(20, 102, 24, 6, '#5a6170').rect(20, 102, 24, 1, '#8a93a3').rect(23, 108, 18, 3, '#3a404c');
    for (let y = 24; y < 102; y++) {
      const half = y < 50 ? 12 + (y - 24) * 0.42 : y < 78 ? 23 : 23 - (y - 78) * 0.3;
      p.rect(32 - half, y, half * 2, 1, '#e8edf4').rect(32 - half, y, 4, 1, '#ffffff').rect(32 + half - 6, y, 6, 1, '#b4c0d0');
    }
    for (let y = 1; y < 24; y++) p.rect(32 - y * 0.52, y, y * 1.04, 1, '#e53b3b').rect(32 - y * 0.52, y, 2, 1, '#ff8a8a');
    p.rect(20, 23, 24, 2, '#b0242c').rect(12, 80, 40, 4, '#e53b3b').rect(13, 88, 38, 1, '#b4c0d0');
    for (const x of [14, 48]) p.px(x, 76, '#8a93a3').px(x, 72, '#8a93a3');
    p.disc(32, 50, 18, '#8a93a3').disc(32, 50, 16, '#1a2a4a');
  }, { outline: OUT });

  // vetro dell'oblò, sopra la faccia di Ayo
  makeSheet(scene, 'saw:porthole', 40, 40, 1, (p) => {
    p.ring(20, 20, 16.4, 19, '#c8d0dc').ring(20, 20, 18.4, 19.4, '#5a6170');
    for (let k = 0; k < 8; k++) p.rect(Math.round(20 + Math.cos(k * 0.785) * 17.5), Math.round(20 + Math.sin(k * 0.785) * 17.5), 1, 1, '#5a6170');
    p.line(9, 17, 17, 9, 'rgba(255,255,255,0.55)').line(9, 20, 20, 9, 'rgba(255,255,255,0.35)');
  });

  makeSheet(scene, 'saw:shipflame', 30, 48, 2, (p, i) => {
    const h = i ? 46 : 36;
    p.poly([[4, 0], [26, 0], [30, 9], [15, h], [0, 9]], '#ef5a2a');
    p.poly([[7, 0], [23, 0], [25, 7], [15, h - 10], [5, 7]], '#ffb03b');
    p.poly([[10, 0], [20, 0], [21, 5], [15, h - 22], [9, 5]], '#fff3b0');
  });

  makeSheet(scene, 'saw:pad', 104, PAD_H, 1, (p) => {
    p.rect(0, 0, 104, 9, '#5a6170').rect(0, 0, 104, 1, '#9aa3b4').rect(4, 7, 96, 2, '#3a404c');
    for (let y = 2; y < 6; y++) for (let x = 0; x < 104; x++) p.px(x, y, (x + y) % 12 < 6 ? '#ffd23f' : '#2a2a38');
  }, { outline: OUT });

  // traliccio della rampa, con le lucine che lampeggiano (due fotogrammi)
  makeSheet(scene, 'saw:gantry', 34, 124, 2, (p, i) => {
    p.rect(4, 4, 3, 120, '#c8423a').rect(17, 4, 3, 120, '#9a2e28');
    for (let y = 6; y < 122; y += 14) p.line(6, y, 17, y + 13, '#d8605a').line(17, y, 6, y + 13, '#9a2e28').rect(4, y, 16, 1, '#e87a70');
    p.rect(18, 40, 15, 4, '#8a93a3').rect(18, 40, 15, 1, '#c8d0dc').rect(18, 84, 13, 4, '#8a93a3');
    p.rect(10, 0, 4, 4, i ? '#ff4040' : '#6a1a1a').rect(27, 36, 3, 3, i ? '#5a4a1a' : '#ffd23f');
  }, { outline: OUT });

  // capsula: cono grigio con lo scudo termico sotto
  makeSheet(scene, 'saw:pod', 60, 52, 1, (p) => {
    for (let y = 2; y < 42; y++) {
      const half = 9 + y * 0.46;
      p.rect(30 - half, y, half * 2, 1, '#d7dee8').rect(30 - half, y, 3, 1, '#ffffff').rect(30 + half - 6, y, 6, 1, '#9aa8b8');
    }
    p.rect(21, 1, 18, 3, '#e53b3b').rect(3, 38, 54, 4, '#e53b3b').rect(3, 38, 54, 1, '#ff7a7a');
    p.ellipse(30, 43, 27, 6, '#6a4a3a').rect(4, 42, 52, 2, '#8a6450');
    p.disc(30, 27, 18, '#8a93a3').disc(30, 27, 16, '#1a2a4a');
  }, { outline: OUT });

  makeSheet(scene, 'saw:chute', 108, 92, 1, (p) => {
    for (const x of [6, 30, 54, 78, 102]) p.line(x, 38, 54, 90, '#f4f4f4');
    for (let y = 0; y < 40; y++) {
      const half = Math.round(52 * Math.sqrt(1 - ((39 - y) / 40) ** 2));
      for (let x = -half; x <= half; x++) {
        const gore = Math.floor(((x / Math.max(1, half)) + 1) * 3.5);
        p.px(54 + x, y, gore % 2 ? '#f4f4f4' : x > half * 0.4 ? '#c42e34' : '#e53b3b');
      }
    }
    for (const x of [15, 41, 67, 93]) p.ctx.clearRect(p.ox + x - 7, 36, 14, 4);
  }, { outline: OUT });

  // fuoco del rientro: avvolge lo scudo e scappa verso l'alto
  makeSheet(scene, 'saw:reentry', 92, 120, 2, (p, i) => {
    const rng = makeRng(i + 5);
    for (const [color, half, len] of [['#c8321e', 44, 112], ['#ff7a1c', 38, 92], ['#ffd23f', 32, 66]]) {
      p.ellipse(46, 98, half, Math.round(half * 0.45), color);
      for (let x = -half; x < half; x += 8) {
        const tall = len * (0.55 + Math.abs(x) / half * 0.35) * (0.8 + rng() * 0.3);
        p.poly([[46 + x, 100], [46 + x + 9, 100], [46 + x * 0.8 + 4, 100 - tall]], color);
      }
    }
    p.ellipse(46, 104, 28, 7, '#fff3b0');
  });

  makeSheet(scene, 'saw:puff', 70, 30, 2, (p, i) => {
    if (i) p.disc(16, 19, 9, '#ffffff').disc(32, 12, 11, '#ffffff').disc(50, 18, 10, '#ffffff').rect(10, 18, 48, 10, '#ffffff').rect(12, 25, 44, 3, '#d6e6f7');
    else p.disc(20, 18, 8, '#ffffff').disc(38, 14, 12, '#ffffff').rect(14, 17, 38, 9, '#ffffff').rect(16, 23, 34, 3, '#d6e6f7');
  });

  if (!scene.textures.exists('saw:ascent')) {
    const p = new PixelCanvas(4, SKY_H);
    for (let y = 0; y < SKY_H; y += 10) p.rect(0, y, 4, 10, skyColor(y / SKY_H));
    scene.textures.addCanvas('saw:ascent', p.canvas);
  }

  // la Terra vista dallo spazio: solo la parte alta del globo
  if (!scene.textures.exists('saw:globe')) {
    const R = 190;
    const p = new PixelCanvas(R * 2 + 1, 150);
    p.disc(R, R, R, '#8fd0ff').disc(R, R + 3, R - 3, '#2f7fd8').disc(R, R + 12, R - 12, '#2468c0');
    const rng = makeRng(12);
    const land = (cx, cy, n, color) => {
      for (let k = 0; k < n; k++) p.ellipse(cx + rng.int(-26, 26), cy + rng.int(-12, 14), rng.int(6, 16), rng.int(4, 9), color);
    };
    land(150, 52, 9, '#3f9a58');
    land(246, 80, 10, '#4aa85a');
    land(196, 118, 8, '#c8a860');
    land(100, 112, 7, '#3f9a58');
    for (let k = 0; k < 12; k++) p.ellipse(rng.int(80, 300), rng.int(24, 140), rng.int(10, 26), rng.int(1, 3), 'rgba(255,255,255,0.75)');
    p.ctx.globalCompositeOperation = 'destination-in'; // niente fuori dal globo
    const mask = new PixelCanvas(R * 2 + 1, 150).disc(R, R, R, '#ffffff');
    p.ctx.drawImage(mask.canvas, 0, 0);
    p.ctx.globalCompositeOperation = 'source-over';
    scene.textures.addCanvas('saw:globe', p.canvas);
  }
}

function skyColor(t) {
  for (let i = 1; i < SKY.length; i++) {
    if (t <= SKY[i][0]) return mix(SKY[i - 1][1], SKY[i][1], (t - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]));
  }
  return SKY[SKY.length - 1][1];
}

// ---------------------------------------------------------------- razzo e capsula

// Un veicolo con la base in (x, y): la faccia di Ayo compare nell'oblò quando è a bordo (setAboard).
function vehicle(scene, x, y, kind) {
  const eye = kind === 'ship' ? SHIP_EYE : POD_EYE;
  const box = scene.add.container(Math.round(x), Math.round(y));
  const face = scene.add.image(0, -eye, faceTexture(scene, AYO_ID, getEquipped()));
  face.setScale(Math.min(1, 28 / face.width, 30 / face.height)).setVisible(false);
  const glass = scene.add.image(0, -eye, 'saw:porthole');
  if (kind === 'ship') {
    box.flame = scene.add.image(0, -3, 'saw:shipflame', 0).setOrigin(0.5, 0).setVisible(false);
    box.add([box.flame, scene.add.image(0, 0, 'saw:ship').setOrigin(0.5, 1), face, glass]);
  } else {
    box.fire = scene.add.image(0, 14, 'saw:reentry', 0).setOrigin(0.5, 1).setVisible(false);
    box.chute = scene.add.image(0, -46, 'saw:chute').setOrigin(0.5, 1).setVisible(false);
    box.add([box.fire, box.chute, scene.add.image(0, 0, 'saw:pod').setOrigin(0.5, 1), face, glass]);
  }
  box.eye = eye;
  box.setAboard = (on) => { face.setVisible(on); return box; };
  box.flicker = (t) => {
    const frame = Math.floor(t * 14) % 2;
    box.flame?.setFrame(frame);
    box.fire?.setFrame(frame);
  };
  return box;
}

// Fine dello scenario prima di un viaggio: il razzo sulla rampa, o la capsula pronta a sganciarsi.
// La chiama placeEnd di LevelGenerator; restituisce il veicolo.
export function placeSpaceGate(generator, px, next) {
  const { scene } = generator;
  const up = next.passage === 'launch';
  const pad = scene.add.image(px, GROUND, 'saw:pad').setOrigin(0.5, 1).setDepth(DEPTH.decor);
  generator.decor.push(pad);
  if (up) {
    const gantry = scene.add.sprite(px + 48, GROUND - PAD_H, 'saw:gantry', 0).setOrigin(0.5, 1).setFlipX(true).setDepth(DEPTH.decor - 1);
    gantry.animate = (t) => gantry.setFrame(Math.floor(t * 3) % 2);
    generator.decor.push(gantry);
  }
  const craft = vehicle(scene, px, GROUND - PAD_H + 1, up ? 'ship' : 'pod').setDepth(DEPTH.decor);
  craft.animate = craft.flicker;
  generator.decor.push(craft);
  generator.label(px, GROUND - (up ? 142 : 78), next.zone.location);
  return craft;
}

// ---------------------------------------------------------------- il viaggio

// Ayo salta a bordo e si parte. Alla fine si entra nello scenario nuovo (scene.enterZone).
export function spacePassage(scene, next) {
  const craft = scene.generator.gate;
  const r = scene.rider;
  const up = next.passage === 'launch';
  scene.holdRider();
  playSfx('jump');
  const eyeY = craft.y - craft.eye;
  scene.tweens.add({ targets: r.view, x: craft.x, duration: 460 });
  scene.tweens.add({ targets: r.view, scale: 0.3, duration: 460, ease: 'Quad.easeIn' });
  scene.tweens.chain({
    targets: r.view,
    tweens: [
      { y: Math.min(r.view.y, eyeY) - 60, duration: 230, ease: 'Quad.easeOut' },
      { y: eyeY, duration: 230, ease: 'Quad.easeIn' },
    ],
    onComplete: () => {
      r.view.setVisible(false);
      craft.setAboard(true);
      playSfx('bump');
      if (up) liftOff(scene, craft, next);
      else undock(scene, craft, next);
    },
  });
}

// 3, 2, 1... il razzo trema, si accende e sale fuori dallo schermo.
function liftOff(scene, craft, next) {
  const { x, y } = craft;
  ['3', '2', '1'].forEach((n, k) => scene.time.delayedCall(80 + k * 260, () => {
    playSfx('kartBeep');
    scene.popText(x, y - 150, n, '#ffd23f');
  }));
  scene.time.delayedCall(860, () => {
    playSfx('boost');
    playSfx('explosion');
    craft.setDepth(DEPTH.fx - 1);
    craft.flame.setVisible(true);
    scene.cameras.main.shake(700, 0.006);
    scene.time.addEvent({
      delay: 60,
      repeat: 9,
      callback: () => {
        scene.burst('dust', x - 14, GROUND - 6, 5);
        scene.burst('dust', x + 14, GROUND - 6, 5);
        if (craft.active) scene.burst('fire', craft.x, craft.y + 20, 4);
      },
    });
    scene.tweens.add({ targets: craft, x: { from: x - 1, to: x + 1 }, duration: 40, yoyo: true, repeat: 8 });
    scene.tweens.add({
      targets: craft,
      y: scene.viewRect.top - 60,
      delay: 180,
      duration: 820,
      ease: 'Quad.easeIn',
      onComplete: () => ride(scene, next),
    });
  });
}

// La capsula si sgancia: un saltello di lato e giù, oltre il bordo della pista.
function undock(scene, craft, next) {
  playSfx('crack');
  craft.setDepth(DEPTH.fx - 1); // davanti al terreno
  scene.burst('spark', craft.x, GROUND - 6, 16);
  scene.tweens.add({ targets: craft, angle: 24, delay: 160, duration: 760 });
  scene.tweens.chain({
    targets: craft,
    tweens: [
      { y: craft.y - 34, duration: 260, ease: 'Quad.easeOut' },
      { y: scene.viewRect.bottom + 70, duration: 620, ease: 'Quad.easeIn', onStart: () => playSfx('fall') },
    ],
    onComplete: () => ride(scene, next),
  });
}

function fixToScreen(object) {
  object.setScrollFactor?.(0);
  object.list?.forEach(fixToScreen);
}

// Il cielo scorre davanti allo schermo col veicolo in mezzo. Tutto dipende dalla quota: 0 = terra, 1 = spazio.
function ride(scene, next) {
  const up = next.passage === 'launch';
  const under = up ? scene.zone.underground : next.zone.underground;
  const { W, H } = scene.layout;
  const rng = makeRng(31);
  const root = scene.add.container(0, 0).setDepth(DEPTH.hud - 5).setAlpha(0);
  const put = (key, frame) => {
    const image = scene.add.image(0, 0, key, frame);
    root.add(image);
    return image;
  };

  const sky = put('saw:ascent').setOrigin(0).setDisplaySize(W, SKY_H);
  const stars = Array.from({ length: 70 }, (_, k) => ({
    image: put(k % 9 ? 'saw:dot' : 'saw:spark').setTint(rng.pick([0xffffff, 0xbcd4ff, 0xffe9b0])), x: rng.int(0, W), y: rng.int(0, H), speed: 0.4 + rng() * 0.8,
  }));
  const globe = put('saw:globe').setOrigin(0.5, 0).setScale(2);
  const puffs = Array.from({ length: 11 }, (_, k) => ({
    image: put('saw:puff', k % 2).setScale(rng.pick([1, 2, 2, 3])).setAlpha(0.92), x: rng.int(0, W), at: 0.04 + k * 0.035,
  }));
  const streaks = Array.from({ length: 12 }, () => ({
    image: put('saw:streak').setScale(1, rng.int(4, 9)).setAlpha(0.35), x: rng.int(0, W), y: rng.int(0, H),
  }));
  const heat = scene.add.rectangle(0, 0, W, H, 0xff5a1c, 1).setOrigin(0);
  const craft = vehicle(scene, W / 2, 0, up ? 'ship' : 'pod').setScale(2).setAboard(true);
  craft.flame?.setVisible(true);
  root.add([heat, craft]);
  const earth = under ? scene.add.tileSprite(0, 0, W, H, 'saw:earth').setOrigin(0).setTileScale(2) : null;
  if (earth) root.addAt(earth, root.getIndex(heat));
  fixToScreen(root);

  let chuteOpen = false;
  const place = (a) => {
    sky.y = Math.round(-(SKY_H - H) * (1 - a));
    for (const s of stars) s.image.setPosition(s.x, mod(s.y + a * 700 * s.speed, H)).setAlpha(clamp01((a - 0.5) / 0.2));
    globe.setPosition(Math.round(W / 2), Math.round(H * (0.62 + clamp01((a - 0.5) / 0.5) * 0.2))).setAlpha(clamp01((a - 0.5) / 0.12));
    for (const c of puffs) c.image.setPosition(c.x, Math.round(H * 0.5 + (a - c.at) * 2400 * (c.image.scaleX * 0.4 + 0.6)));
    for (const s of streaks) s.image.setPosition(s.x, mod(s.y + a * 9000, H + 60) - 30);
    if (earth) {
      earth.y = Math.round(Math.min(1, a / EARTH_PART) * H);
      earth.tilePositionY = Math.round(-a * 1600);
    }
    // solo al ritorno: il fuoco nell'atmosfera, poi il paracadute
    const burn = up ? 0 : clamp01(1 - Math.abs(a - 0.56) / 0.17);
    heat.setAlpha(burn * 0.28);
    craft.fire?.setVisible(burn > 0).setAlpha(Math.min(1, burn * 2));
    if (!up && !under && a < 0.3 && !chuteOpen) {
      chuteOpen = true;
      craft.chute.setVisible(true).setScale(0.2, 0.4);
      scene.tweens.add({ targets: craft.chute, scaleX: 1, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
      playSfx('whoosh');
    }
    const jolt = up ? 1 : burn * 3;
    craft.x = Math.round(W / 2 + (Math.random() * 2 - 1) * jolt);
    craft.setAngle(up ? 0 : chuteOpen ? Math.sin(a * 40) * 7 : Math.sin(a * 22) * 5);
    craft.flicker(scene.time.now / 1000);
  };

  // il veicolo entra, resta in mezzo ed esce dalla parte opposta
  const time = up ? 2300 : 3000;
  const middle = Math.round(H * 0.5) + (up ? 100 : 60);
  craft.y = up ? H + 260 : -40;
  scene.tweens.chain({
    targets: craft,
    tweens: [
      { y: middle, duration: 520, ease: 'Quad.easeOut' },
      { y: middle + (up ? -16 : 16), duration: time - 520 - 420, ease: 'Sine.easeInOut' },
      { y: up ? -120 : H + 300, duration: 420, ease: 'Quad.easeIn' },
    ],
  });
  playSfx(up ? 'glide' : 'fall');
  if (!up) scene.time.delayedCall(1050, () => playSfx('boost'));
  scene.tweens.add({ targets: root, alpha: 1, duration: 160 });
  place(up ? 0 : 1);
  scene.tweens.addCounter({
    from: up ? 0 : 1,
    to: up ? 1 : 0,
    duration: time,
    ease: 'Sine.easeInOut',
    onUpdate: (tw) => place(tw.getValue()),
    onComplete: () => {
      scene.enterZone(next);
      if (up) dropOff(scene);
      else if (under) scene.dropFromCeiling();
      else touchDown(scene);
      scene.tweens.add({ targets: root, alpha: 0, duration: 260, onComplete: () => root.destroy() });
    },
  });
}

// ---------------------------------------------------------------- arrivi

// Nello Spazio: il razzo arriva da sinistra, Ayo salta giù e il razzo riparte.
function dropOff(scene) {
  const r = scene.rider;
  const x = r.centerX;
  const view = scene.viewRect;
  const hover = GROUND - 170;
  scene.state = 'transition';
  scene.holdRider();
  r.view.setVisible(false);
  const ship = vehicle(scene, view.left - 60, hover + 90, 'ship').setAboard(true).setDepth(DEPTH.rider - 1).setAngle(24);
  ship.animate = ship.flicker;
  ship.flame.setVisible(true);
  scene.generator.decor.push(ship);
  scene.tweens.add({ targets: ship, y: hover, angle: 0, duration: 620, ease: 'Quad.easeOut' });
  scene.tweens.add({
    targets: ship,
    x,
    duration: 620,
    ease: 'Sine.easeOut',
    onComplete: () => {
      ship.setAboard(false);
      hopOut(scene, x, hover - SHIP_EYE);
      playSfx('boost');
      scene.tweens.add({ targets: ship, y: view.top - 160, x: x + 60, angle: 12, delay: 160, duration: 800, ease: 'Quad.easeIn' });
    },
  });
}

// Sulla Terra: la capsula scende col paracadute, tocca terra e Ayo salta fuori.
function touchDown(scene) {
  const r = scene.rider;
  const x = r.centerX;
  scene.state = 'transition';
  scene.holdRider();
  r.view.setVisible(false);
  const pod = vehicle(scene, x, scene.viewRect.top + 20, 'pod').setAboard(true).setDepth(DEPTH.decor).setAngle(-6);
  pod.chute.setVisible(true);
  scene.generator.decor.push(pod);
  scene.tweens.add({ targets: pod, angle: 6, duration: 420, yoyo: true, ease: 'Sine.easeInOut' });
  scene.tweens.add({
    targets: pod,
    y: GROUND + 2,
    duration: 1050,
    ease: 'Sine.easeOut',
    onComplete: () => {
      scene.tweens.killTweensOf(pod);
      pod.setAngle(0).setAboard(false);
      playSfx('stomp');
      scene.burst('dust', x - 20, GROUND - 3, 9);
      scene.burst('dust', x + 20, GROUND - 3, 9);
      // il paracadute si affloscia di lato
      scene.tweens.add({ targets: pod.chute, scaleY: 0.15, angle: -70, alpha: 0, duration: 600, ease: 'Quad.easeIn' });
      hopOut(scene, x, GROUND - POD_EYE);
    },
  });
}

// Ayo esce dall'oblò (x, y) con un saltello, atterra e riprende a correre.
function hopOut(scene, x, y) {
  const r = scene.rider;
  r.view.setPosition(x, y).setScale(0.3).setVisible(true);
  playSfx('spring');
  scene.tweens.add({ targets: r.view, scale: r.scale, duration: 300 });
  scene.tweens.chain({
    targets: r.view,
    tweens: [
      { y: Math.min(y - 50, GROUND - BODY_H * r.scale), duration: 260, ease: 'Quad.easeOut' },
      { y: GROUND - (BODY_H / 2) * r.scale, duration: 320, ease: 'Quad.easeIn' },
    ],
    onComplete: () => scene.resumeRider(x),
  });
}
