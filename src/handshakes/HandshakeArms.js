// Le due braccia sullo schermo, coi disegni dell'autore (arms.js): Ayo dall'angolo in basso a sinistra,
// io da quello in basso a destra. Il disegno sta in basso al centro, con l'ultima riga sul bordo del
// pannello in basso, grande quanto basta perché mani e polsi (MIN_WIDTH) stiano nello schermo; le maniche
// escono dai lati e continuano sotto il pannello.
// Le immagini si rimpiccioliscono una volta sola, alla misura giusta, in texture nuove (smussate bene, non
// a pixel come il resto del gioco): sullo schermo si disegnano 1:1.
// Ogni braccio ha una posa (setPose: 'open' mani lontane, 'reach' mani vicine) e uno spostamento rispetto
// al disegno, in unità (move, moveBoth; 0, 0 = esattamente come nel disegno).
// Con le mani unite (setJoined: un fotogramma senza split, es. 'touch', 'clasp', 'five') si vede
// un'immagine unica con le due braccia, che segue lo spostamento di Ayo.
import { FILE_SCALE, FRAMES, MIN_WIDTH, PAD, POINTS, SIZE, TOP_ROW, UNIT, srcKey } from './arms.js';

const BOB = { ayo: { ms: 1300 }, me: { ms: 1700 } }; // respiro: su e giù di BOB_AMP unità
const BOB_AMP = 0.35;
const FULL_W = SIZE + 2 * PAD; // larghezza delle immagini col margine, in pixel del disegno
const FULL_H = SIZE + PAD;

export class HandshakeArms {
  // area: { W, top (sotto l'intestazione), bottom (bordo del pannello in basso) }
  constructor(scene, area) {
    this.scene = scene;
    // s = pixel dello schermo per pixel del disegno
    const s = Math.min(area.W / MIN_WIDTH, (area.bottom - area.top) / (SIZE - TOP_ROW), FILE_SCALE);
    this.s = s;
    this.S = UNIT * s; // pixel dello schermo per unità
    this.ox = Math.round(area.W / 2 - (SIZE / 2) * s);
    this.oy = Math.round(area.bottom - SIZE * s);
    // dove scrivere gli esiti (CIOCC!, MANCATO!): nello spazio libero sopra al disegno
    this.labelY = Math.max(area.top + 18, Math.round((area.top + this.oy + TOP_ROW * s) / 2));

    // texture alla misura giusta (fatte la prima volta che servono): braccia divise per le pose,
    // immagini intere per mani unite e raggi
    this.left = {}; // colonna del disegno dove comincia ogni texture
    const add = (key, depth) => scene.add.image(0, 0, key).setOrigin(0).setDepth(depth);
    this.pose = { ayo: 'open', me: 'open' };
    this.sprites = { ayo: add(this.texture('open', 'ayo'), 10), me: add(this.texture('open', 'me'), 20) };
    this.joinedSprite = add(this.texture('open', 'ayo'), 22).setVisible(false);
    this.joined = null;
    this.raySprites = {};
    this.off = { ayo: { x: 0, y: 0 }, me: { x: 0, y: 0 } };
    this.phase = { ayo: Math.random() * Math.PI * 2, me: Math.random() * Math.PI * 2 };
    this.bobbing = true;
    this.sync(0);
  }

  key(name, part) {
    return `hs:${name}:${part}`;
  }

  // Chiave della texture (la fa se manca): part = 'ayo', 'me' (braccia divise alla colonna split) o 'all'.
  texture(name, part) {
    const key = this.key(name, part);
    if (this.left[key] === undefined) {
      const split = FRAMES[name].split;
      if (part === 'ayo') this.makeTexture(name, part, -PAD, split);
      else if (part === 'me') this.makeTexture(name, part, split, SIZE + PAD);
      else this.makeTexture(name, part, -PAD, SIZE + PAD);
    }
    return key;
  }

  // Ritaglia dal PNG le colonne del disegno da x0 a x1 e le rimpicciolisce alla misura dello schermo.
  makeTexture(name, part, x0, x1) {
    const { scene, s } = this;
    const key = this.key(name, part);
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const img = scene.textures.get(srcKey(name)).getSourceImage();
    const w = Math.max(1, Math.round((x1 - x0) * s));
    const h = Math.round(FULL_H * s);
    const tex = scene.textures.createCanvas(key, w, h);
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (x0 + PAD) * FILE_SCALE, 0, (x1 - x0) * FILE_SCALE, FULL_H * FILE_SCALE, 0, 0, w, h);
    tex.refresh();
    if (FRAMES[name].rays) tex.setFilter(Phaser.Textures.FilterMode.LINEAR); // si ingrandisce quando compare
    this.left[key] = x0;
  }

  // Punto del disegno (in unità) sullo schermo.
  at(ux, uy) {
    return { x: Math.round(this.ox + ux * this.S), y: Math.round(this.oy + uy * this.S) };
  }

  // Punto con nome (POINTS di arms.js) sullo schermo.
  point(name) {
    return this.at(POINTS[name].x, POINTS[name].y);
  }

  setPose(who, pose) {
    this.pose[who] = pose;
    this.sprites[who].setTexture(this.texture(pose, who));
    return this;
  }

  setPoses(pose) {
    return this.setPose('ayo', pose).setPose('me', pose);
  }

  // Mani unite (un fotogramma senza split: 'touch', 'clasp', 'five', 'guns1'...) al posto delle due
  // braccia; null = braccia divise.
  setJoined(name) {
    this.joined = name;
    if (name) this.joinedSprite.setTexture(this.texture(name, 'all'));
    this.joinedSprite.setVisible(!!name);
    this.sprites.ayo.setVisible(!name);
    this.sprites.me.setVisible(!name);
    return this;
  }

  setClasp(on) {
    return this.setJoined(on ? 'clasp' : null);
  }

  // Raggi di luce (un fotogramma con rays: 'rays' della stretta, 'gunsRays' del doppio 5): con `pop`
  // compaiono con un rimbalzo, ingrandendosi dal loro centro (POINTS).
  showRays(on, pop = true, name = 'rays') {
    const { scene } = this;
    let rays = this.raySprites[name];
    if (!rays) {
      if (!on) return;
      const R = POINTS[name];
      const rp = this.at(R.x, R.y);
      rays = scene.add.image(rp.x, rp.y, this.texture(name, 'all'))
        .setOrigin((PAD + R.x * UNIT) / FULL_W, (R.y * UNIT) / FULL_H).setDepth(5).setVisible(false);
      this.raySprites[name] = rays;
    }
    scene.tweens.killTweensOf(rays);
    if (!on) {
      scene.tweens.add({ targets: rays, alpha: 0, duration: 200, onComplete: () => rays.setVisible(false) });
      return;
    }
    rays.setVisible(true).setAlpha(1).setScale(pop ? 0.6 : 1);
    if (pop) scene.tweens.add({ targets: rays, scale: 1, duration: 220, ease: 'Back.easeOut' });
  }

  // Sposta un braccio di (dx, dy) unità rispetto al disegno. Promise che finisce col movimento.
  move(who, dx, dy, duration, ease = 'Sine.easeInOut', delay = 0) {
    return new Promise((resolve) => {
      this.scene.tweens.add({ targets: this.off[who], x: dx, y: dy, duration, ease, delay, onComplete: () => resolve() });
    });
  }

  moveBoth(dx, dy, duration, ease = 'Sine.easeInOut') {
    return Promise.all([this.move('ayo', dx, dy, duration, ease), this.move('me', dx, dy, duration, ease)]);
  }

  // Tutti e due al loro posto, come nel disegno.
  goHome(duration, ease = 'Back.easeOut') {
    return Promise.all([this.move('ayo', 0, 0, duration, ease), this.move('me', 0, 0, duration, ease)]);
  }

  // Da chiamare in update(): mette gli sprite al loro posto, col respiro quando sono ferme.
  sync(time) {
    const { s, S } = this;
    const place = (sprite, off, bob) => {
      const x0 = this.left[sprite.texture.key];
      sprite.setPosition(Math.round(this.ox + x0 * s + off.x * S), Math.round(this.oy + (off.y + bob) * S));
    };
    for (const who of ['ayo', 'me']) {
      const bob = this.bobbing ? BOB_AMP * Math.sin((time / BOB[who].ms) * Math.PI * 2 + this.phase[who]) : 0;
      place(this.sprites[who], this.off[who], bob);
    }
    if (this.joined) place(this.joinedSprite, this.off.ayo, 0);
  }
}
