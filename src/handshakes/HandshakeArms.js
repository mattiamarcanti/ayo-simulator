// Le due braccia sullo schermo, coi fotogrammi disegnati dall'autore (arms.js): Ayo dall'angolo in basso
// a sinistra, io da quello in basso a destra. La griglia 80×80 dei fotogrammi sta in basso al centro, con
// l'ultima riga sul bordo del pannello in basso, ingrandita per il fattore intero S.
// Ogni braccio ha una posa (setPose: 'open' mani lontane, 'reach' mani vicine) e uno spostamento rispetto
// al punto del disegno, in pixel della griglia (move, moveBoth; 0, 0 = esattamente come nel disegno).
// Con le mani strette (setClasp) si vede il fotogramma della stretta, che segue lo spostamento di Ayo.
import { ARM_POSES, GRID_SIZE, POINTS, TEX, createArmTextures } from './arms.js';

const RAYS_TOP = 5; // prima riga disegnata: deve stare sotto l'intestazione
const CROP = 16; // quanto la griglia può uscire dallo schermo ai lati (lì ci sono solo le maniche)
const BOB = { ayo: { ms: 1300 }, me: { ms: 1700 } }; // respiro: su e giù di 1 pixel della griglia

export class HandshakeArms {
  // area: { W, top (sotto l'intestazione), bottom (bordo del pannello in basso) }
  constructor(scene, area) {
    this.scene = scene;
    createArmTextures(scene);
    const S = Phaser.Math.Clamp(
      Math.min(Math.floor((area.W + CROP) / GRID_SIZE), Math.floor((area.bottom - area.top) / (GRID_SIZE - RAYS_TOP))),
      2,
      6,
    );
    this.S = S;
    this.ox = Math.round(area.W / 2 - (GRID_SIZE / 2) * S);
    this.oy = area.bottom - GRID_SIZE * S;
    const add = (t, depth) => scene.add.image(0, 0, t.key, 0).setOrigin(0).setScale(S).setDepth(depth);
    this.sprites = { ayo: add(TEX.ayo, 10), me: add(TEX.me, 20) };
    this.claspSprite = add(TEX.clasp, 22).setVisible(false);
    // raggi di luce: compaiono col ciocco, ingrandendosi dal centro della stretta
    const R = POINTS.rays;
    const rp = this.at(R.x, R.y);
    this.rays = scene.add.image(rp.x, rp.y, TEX.rays.key)
      .setOrigin(R.x / GRID_SIZE, R.y / GRID_SIZE).setScale(S).setDepth(5).setVisible(false);
    this.off = { ayo: { x: 0, y: 0 }, me: { x: 0, y: 0 } };
    this.phase = { ayo: Math.random() * Math.PI * 2, me: Math.random() * Math.PI * 2 };
    this.bobbing = true;
    this.sync(0);
  }

  // Punto della griglia sullo schermo.
  at(gx, gy) {
    return { x: Math.round(this.ox + gx * this.S), y: Math.round(this.oy + gy * this.S) };
  }

  // Punto con nome (POINTS di arms.js) sullo schermo.
  point(name) {
    return this.at(POINTS[name].x, POINTS[name].y);
  }

  setPose(who, pose) {
    this.sprites[who].setFrame(Math.max(0, ARM_POSES.indexOf(pose)));
    return this;
  }

  setPoses(pose) {
    return this.setPose('ayo', pose).setPose('me', pose);
  }

  // Mani strette: al posto delle due braccia il fotogramma della stretta.
  setClasp(on) {
    this.clasp = on;
    this.claspSprite.setVisible(on);
    this.sprites.ayo.setVisible(!on);
    this.sprites.me.setVisible(!on);
    return this;
  }

  // Raggi di luce: con `pop` compaiono con un rimbalzo.
  showRays(on, pop = true) {
    const { rays, scene, S } = this;
    scene.tweens.killTweensOf(rays);
    if (!on) {
      scene.tweens.add({ targets: rays, alpha: 0, duration: 200, onComplete: () => rays.setVisible(false) });
      return;
    }
    rays.setVisible(true).setAlpha(1).setScale(pop ? S * 0.6 : S);
    if (pop) scene.tweens.add({ targets: rays, scale: S, duration: 220, ease: 'Back.easeOut' });
  }

  // Sposta un braccio di (dx, dy) pixel della griglia rispetto al disegno. Promise che finisce col movimento.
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
    const S = this.S;
    const place = (sprite, tex, off, bob) => {
      sprite.setPosition(Math.round(this.ox + (tex.x + off.x) * S), Math.round(this.oy + (tex.y + off.y) * S) + bob * S);
    };
    for (const who of ['ayo', 'me']) {
      const bob = this.bobbing ? Math.round(Math.sin((time / BOB[who].ms) * Math.PI * 2 + this.phase[who])) : 0;
      place(this.sprites[who], TEX[who], this.off[who], bob);
    }
    if (this.clasp) place(this.claspSprite, TEX.clasp, this.off.ayo, 0);
  }
}
