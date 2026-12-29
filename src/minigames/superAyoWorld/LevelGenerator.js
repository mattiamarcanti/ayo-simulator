// Costruisce il percorso a pezzi davanti alla telecamera e distrugge quello che resta indietro.
// Si occupa anche del movimento di nemici, proiettili, monete ed effetti.
import { playSfx } from '../../audio/sfx.js';
import { POWERUPS, hasRole, shaftTexture, variantKey, zoneKey } from './art.js';
import { COIN_WORDS, WORD_ROWS, wordCells } from './coinWords.js';
import { placeSpaceGate } from './spaceTravel.js';
import { LOOP_IDS } from './loops.js';

// Il terreno è a y = 0: tutto quello che sta sopra ha y negativa.
export const GROUND = 0;

export const DEPTH = {
  sky: 0,
  layers: 1,
  loop: 4,
  decor: 5,
  platforms: 7,
  enemies: 9,
  coins: 10,
  items: 11,
  rider: 12,
  ground: 14,
  shadow: 15,
  trail: 15,
  bullets: 16,
  fx: 17,
  text: 18,
  weather: 19,
  lanes: 90,
  hud: 100,
  overlay: 200,
};

const TILE = 32; // larghezza di un pezzo di piattaforma
const COIN_HALF = 7;
const RIDER_HALF = 44; // metà dell'altezza di Ayo: le monete del giro stanno sul percorso del suo centro

// Tratti speciali: escono a turno da un mazzo mescolato, così compaiono tutti con la stessa frequenza.
// Ognuno ha il suo pattern più sotto (PATTERNS).
const SPECIALS = ['loop', 'flight', 'lanes', 'smash', 'flip', 'jetpack'];
const FLYING_SPECIALS = ['flight', 'jetpack']; // due tratti in volo non escono uno dopo l'altro
// Poteri dei blocchi arcobaleno, tutti con la stessa probabilità. Per aggiungerne uno: il nome qui,
// l'icona in art.js (POWERUPS) e l'effetto in SuperAyoWorldScene.js (startPower / applyPowerup).
// Mini Ayo ('tiny') e la stella ('star') sono stati tolti: il codice c'è ancora, basta rimetterli qui.
export const BLOCK_POWERS = ['giant', 'magnet', 'heart'];
const SPECIAL_EVERY = 1700; // circa un tratto speciale ogni tanti pixel di zona
const SPECIAL_GAP = 500; // strada normale minima tra due tratti speciali
const FLIP_ROOM = 1800; // zona che deve restare davanti per far uscire il "sottosopra"
const FLIGHT_MAX_SHIFT = 150; // di quanto può spostarsi in altezza il passaggio tra una colonna e la successiva
// tratto col jetpack
const JETPACK_TIME = 9; // secondi di volo (alla velocità di quando il tratto viene costruito)
const WORD_STEP = 15; // distanza tra le monete di una scritta
const ZAP_STEP = 10; // distanza tra i pezzi di collisione lungo una barra elettrica

const rand = (min, max) => min + Math.random() * (max - min);
const randInt = (min, max) => Math.floor(rand(min, max + 1));
const chance = (p) => Math.random() < p;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function weightedPick(weights) {
  const entries = Object.entries(weights).filter(([, w]) => w > 0);
  let r = Math.random() * entries.reduce((sum, [, w]) => sum + w, 0);
  for (const [name, w] of entries) {
    r -= w;
    if (r <= 0) return name;
  }
  return entries[0][0];
}

export class LevelGenerator {
  constructor(scene) {
    this.scene = scene;
    this.grounds = [];
    this.coins = [];
    this.items = [];
    this.loops = [];
    this.decor = [];
    this.fx = [];
    this.triggers = [];
    this.time = 0;
    this.coinFrame = 0;
    this.endX = Infinity;
    this.deck = []; // tratti speciali ancora da giocare, dura per tutta la partita
    this.lastSpecial = null;
    this.wordDeck = []; // scritte di monete ancora da usare (si rimescolano finite tutte)
    this.powerBag = []; // poteri dei blocchi arcobaleno ancora da dare (vedi randomPower)
  }

  get rider() {
    return this.scene.rider;
  }

  // ------------------------------------------------------------------ inizio e fine zona

  start(zone, scenery) {
    this.reset();
    this.zone = zone;
    this.scenery = scenery;
    this.endX = Infinity;
    this.endPlaced = false;
    this.last = null;
    this.lastPowerAt = 0;
    this.specialFrom = 0;
    this.plan = this.planSpecials(zone);
    this.addGround(-900, 760);
    this.coinRow(380, -40, 5);
    this.cursor = 760;
  }

  // Prossimo tratto speciale dal mazzo: il primo che non sia uguale a quello appena giocato.
  // Il "sottosopra" esce solo se resta abbastanza zona per goderselo, se no aspetta in cima al mazzo.
  // Le carte saltate restano lì e usciranno subito dopo: alla lunga ogni tratto esce lo stesso numero di volte.
  drawSpecial() {
    const flipRoom = this.zone.length - this.cursor >= FLIP_ROOM;
    const bothFlying = (name) => FLYING_SPECIALS.includes(name) && FLYING_SPECIALS.includes(this.lastSpecial);
    const ok = (name) => name !== this.lastSpecial && !bothFlying(name) && (name !== 'flip' || flipRoom);
    let i = this.deck.findIndex(ok);
    if (i < 0) {
      this.deck.push(...shuffle(SPECIALS));
      i = this.deck.findIndex(ok);
    }
    this.lastSpecial = this.deck.splice(i, 1)[0];
    return this.lastSpecial;
  }

  // Punti della zona dove arriva un tratto speciale, sparsi lungo il percorso.
  // Quale tratto si decide solo quando ci si arriva (drawSpecial).
  planSpecials(zone) {
    const count = Math.max(2, Math.round(zone.length / SPECIAL_EVERY));
    const first = 900;
    const slot = (zone.length - 700 - first) / count;
    return Array.from({ length: count }, (_, i) => first + slot * i + rand(0, slot * 0.35));
  }

  reset() {
    for (const g of this.grounds) this.destroyGround(g);
    for (const group of [this.scene.solids, this.scene.obstacles, this.scene.enemies, this.scene.hazards]) group.clear(true, true);
    for (const list of [this.coins, this.items, this.decor, this.fx]) list.forEach((o) => o.destroy());
    for (const loop of this.loops) loop.objects.forEach((o) => o.destroy());
    this.grounds = [];
    this.coins = [];
    this.items = [];
    this.decor = [];
    this.fx = [];
    this.loops = [];
    this.triggers = [];
  }

  // Ultimo tratto della zona: terreno sicuro e portale (o cartello) verso la zona successiva.
  placeEnd() {
    const x = this.cursor;
    const next = this.scene.nextZone();
    this.addGround(x, x + 1800);
    this.coinRow(x + 120, -40, 8);
    const px = x + 600;
    this.endX = px;
    this.endPlaced = true;
    this.cursor = x + 1800;

    this.gate = null; // razzo o capsula che aspetta Ayo (spaceTravel.js)
    if (next.passage === 'launch' || next.passage === 'land') {
      this.gate = placeSpaceGate(this, px, next);
    } else if (next.passage === 'down') {
      // si scende sotto terra: un buco nel terreno con la freccia
      this.passageHole(px);
      this.passageArrow(px, GROUND - 96, false);
      this.label(px, GROUND - 120, next.zone.location);
    } else if (next.passage === 'up') {
      // si torna in superficie: una scala che sale verso la luce
      const top = GROUND - 1200;
      const light = this.scene.add.rectangle(px, GROUND, 84, GROUND - top, 0xfff3b0, 0.16).setOrigin(0.5, 1).setDepth(DEPTH.decor - 1);
      const ladder = this.scene.add.tileSprite(px, GROUND, 28, GROUND - top, 'saw:ladder').setOrigin(0.5, 1).setDepth(DEPTH.decor);
      this.decor.push(light, ladder);
      this.passageArrow(px + 40, GROUND - 120, true);
      this.label(px, GROUND - 150, next.zone.location);
    } else if (next.portal) {
      const portal = this.scene.add.sprite(px, GROUND, 'saw:portal', 0).setOrigin(0.5, 1).setDepth(DEPTH.decor);
      const glow = this.scene.add.image(px, GROUND - 46, 'saw:glow').setScale(5).setDepth(DEPTH.decor - 1)
        .setTint(0xc34dff).setAlpha(0.8);
      portal.animate = (t) => portal.setFrame(Math.floor(t * 10) % 4);
      this.decor.push(portal, glow);
      this.label(px, GROUND - 108, next.zone.location);
    } else {
      const sign = this.scene.add.image(px - 80, GROUND, 'saw:sign').setOrigin(0.5, 1).setDepth(DEPTH.decor);
      this.decor.push(sign);
      this.label(px - 80, GROUND - 66, (next.zone.area ?? next.zone.location).toUpperCase());
    }
  }

  // Buco nel terreno (sopra il terreno, che altrimenti lo coprirebbe) col tombino appoggiato accanto.
  passageHole(x) {
    const key = shaftTexture(this.scene, this.scenery.groundDepth);
    const hole = this.scene.add.image(x, GROUND - 1, key).setOrigin(0.5, 0).setDepth(DEPTH.ground + 0.5);
    const cover = this.scene.add.image(x + 64, GROUND + 1, 'saw:cover').setOrigin(0.5, 1).setDepth(DEPTH.ground + 0.6);
    this.decor.push(hole, cover);
    return { hole, cover };
  }

  // Freccia che saltella (verso il basso, o verso l'alto con up).
  passageArrow(x, y, up) {
    const arrow = this.scene.add.image(x, y, 'saw:arrow').setFlipY(up).setDepth(DEPTH.decor);
    arrow.animate = (t) => arrow.setY(y + Math.round(Math.sin(t * 7) * 4));
    this.decor.push(arrow);
  }

  label(x, y, text, color) {
    const label = this.scene.makeLabel(x, y, text, color);
    label.setDepth(DEPTH.decor);
    this.decor.push(label);
    return label;
  }

  // Scritta lampeggiante (avvisi davanti ai tratti speciali).
  blinkLabel(x, y, text, color = '#ffd23f') {
    const label = this.label(x, y, text, color).setDepth(DEPTH.text);
    const tween = this.scene.tweens.add({ targets: label, alpha: 0.25, duration: 300, yoyo: true, repeat: -1 });
    label.once('destroy', () => tween.remove());
    return label;
  }

  // ------------------------------------------------------------------ generazione

  buildNext() {
    if (this.cursor >= this.zone.length) {
      this.placeEnd();
      return;
    }
    const d = this.scene.difficulty;
    const x = this.cursor;
    const name = this.pickPattern(d);
    const width = PATTERNS[name](this, x, d);
    this.last = name;
    this.cursor += width;
    if (SPECIALS.includes(name)) {
      // finché il mondo è capovolto non arrivano altri tratti speciali
      this.specialFrom = name === 'flip' ? x + this.scene.flipDistance() : this.cursor + SPECIAL_GAP;
    }
  }

  pickPattern(d) {
    const zone = this.zone;
    const noGaps = Boolean(zone.noGaps);
    // un tratto speciale previsto ha la precedenza; i punti già superati (durante il sottosopra) saltano
    if (this.plan.length && this.cursor >= Math.max(this.plan[0], this.specialFrom)) {
      while (this.plan.length && this.plan[0] <= this.cursor) this.plan.shift();
      return this.drawSpecial();
    }
    const weights = {
      flat: Math.max(0.3, 1.6 - d * 1.6),
      gap: noGaps ? 0 : 1 + d,
      obstacles: 1.4,
      walkers: 1.5,
      flyer: 0.6 + d,
      shooter: 0.5 + d * 1.2,
      platforms: 1,
      qblocks: 0.9,
      spring: 0.5,
      explosives: 0.5 + d * 0.6,
      special: zone.special ? 0.5 + d : 0,
      stairs: 0.6,
      gapPlatforms: noGaps ? 0 : 0.3 + d * 0.6,
    };
    if (this.last) weights[this.last] = 0;
    // un blocco con un potere almeno ogni tanto
    if (this.cursor - this.lastPowerAt > 2600) return 'qblocks';
    return weightedPick(weights);
  }

  addGround(x0, x1) {
    const { scene } = this;
    const sprite = scene.add.tileSprite(x0, GROUND, x1 - x0, this.scenery.groundDepth, this.scenery.groundKey)
      .setOrigin(0, 0)
      .setDepth(DEPTH.ground);
    sprite.tilePositionX = x0;
    sprite.baseTileX = x0;
    scene.groundGroup.add(sprite);
    const c = sprite.body.checkCollision;
    c.left = false;
    c.right = false;
    c.down = false;
    const segment = { x0, x1, sprite, edges: [] };
    // bordo scuro sui lati che danno su un buco
    const prev = this.grounds[this.grounds.length - 1];
    if (prev && prev.x1 < x0) {
      this.groundEdge(prev, prev.x1 - 3);
      this.groundEdge(segment, x0);
    }
    this.grounds.push(segment);
  }

  groundEdge(segment, x) {
    const edge = this.scene.add.rectangle(x, GROUND, 3, this.scenery.groundDepth, 0x1b1326, 0.55)
      .setOrigin(0, 0)
      .setDepth(DEPTH.ground);
    segment.edges.push(edge);
  }

  destroyGround(segment) {
    segment.sprite.destroy();
    segment.edges.forEach((e) => e.destroy());
  }

  groundAt(x) {
    return this.grounds.some((g) => x >= g.x0 && x <= g.x1);
  }

  platform(x, top, tiles) {
    const sprite = this.scene.add.tileSprite(x, top, tiles * TILE, 14, this.scenery.platformKey)
      .setOrigin(0, 0)
      .setDepth(DEPTH.platforms);
    this.scene.solids.add(sprite);
    const c = sprite.body.checkCollision;
    c.left = false;
    c.right = false;
    c.down = false;
    sprite.isPlatform = true;
    return sprite;
  }

  // Blocco "?": giallo con monete, arcobaleno con un potere (content.type === 'power').
  qblock(x, y, content) {
    const rainbow = content.type === 'power';
    const block = this.scene.solids.create(x, y, rainbow ? 'saw:rbblock' : 'saw:qblock', 0).setDepth(DEPTH.platforms);
    block.body.checkCollision.left = false;
    block.body.checkCollision.right = false;
    block.isBlock = true;
    block.isRainbow = rainbow;
    block.content = content;
    block.baseY = y;
    if (rainbow) this.lastPowerAt = x;
    return block;
  }

  // Potere del blocco arcobaleno, scelto quando lo si prende (vedi scene.receivePower).
  // Tutti hanno la stessa probabilità: escono da un sacchetto mescolato, quindi ogni giro di
  // BLOCK_POWERS.length blocchi arcobaleno li dà tutti una volta (nessuno resta a lungo senza uscire).
  // Il "sottosopra" non esce dai blocchi: è uno dei tratti speciali (vedi SPECIALS).
  randomPower() {
    if (!this.powerBag.length) this.powerBag = shuffle(BLOCK_POWERS);
    return this.powerBag.pop();
  }

  obstacle(x, kind = 'obstacle') {
    const frame = kind === 'obstacle' ? randInt(0, 1) : 0;
    const o = this.scene.obstacles.create(x, GROUND, variantKey(this.zone.id, kind), frame)
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.enemies);
    o.refreshBody();
    o.body.checkCollision.left = false;
    o.body.checkCollision.right = false;
    o.body.checkCollision.down = false;
    o.explosive = kind === 'explosive';
    return o;
  }

  spring(x) {
    const s = this.scene.obstacles.create(x, GROUND, 'saw:spring', 0).setOrigin(0.5, 1).setDepth(DEPTH.enemies);
    s.refreshBody();
    s.spring = true;
    return s;
  }

  coin(x, y) {
    const c = this.scene.add.image(Math.round(x), Math.round(y), 'saw:coin', this.coinFrame).setDepth(DEPTH.coins);
    this.coins.push(c);
    return c;
  }

  coinRow(x, y, n, step = 26) {
    for (let i = 0; i < n; i++) this.coin(x + i * step, y);
  }

  // Arco di monete da (x0, y0) a (x1, y0) con il punto più alto a y0 + peak (peak negativo = in alto).
  coinArc(x0, x1, y0, peak, n) {
    for (let i = 0; i < n; i++) {
      const u = n === 1 ? 0.5 : i / (n - 1);
      this.coin(x0 + (x1 - x0) * u, y0 + peak * 4 * u * (1 - u));
    }
  }

  // Colonne del tratto in volo: una dal soffitto e una da terra, con lo spazio in mezzo.
  pillarPair(x, ceil, gapTop, gapBottom) {
    const scene = this.scene;
    const id = this.zone.id;
    const make = (y0, y1, capY) => {
      if (y1 - y0 < 8) return;
      const pillar = scene.add.tileSprite(x, y0, 28, y1 - y0, `saw:pillar:${id}`).setOrigin(0.5, 0).setDepth(DEPTH.platforms);
      scene.hazards.add(pillar);
      pillar.body.setSize(20, y1 - y0 - 6);
      const cap = scene.add.image(x, capY, `saw:pillarcap:${id}`).setDepth(DEPTH.platforms);
      this.decor.push(cap);
    };
    make(ceil - 500, gapTop, gapTop - 6);
    make(gapBottom, GROUND, gapBottom + 6);
  }

  enemy(role, x, y, setup, key = variantKey(this.zone.id, role)) {
    const e = this.scene.enemies.create(x, y, key, 0).setDepth(DEPTH.enemies);
    e.role = role;
    e.t = Math.random() * 10;
    e.stompable = true;
    e.body.setSize(Math.round(e.width * 0.72), Math.round(e.height * 0.78), true);
    setup?.(e);
    return e;
  }

  walker(x, minX, maxX) {
    const speed = rand(45, 70) + this.scene.difficulty * 30;
    return this.enemy('walker', x, GROUND, (e) => {
      e.setOrigin(0.5, 1);
      e.kind = 'walker';
      e.vx = -speed;
      e.minX = minX;
      e.maxX = maxX;
    });
  }

  flyer(x, baseY) {
    return this.enemy('flyer', x, baseY, (e) => {
      e.kind = 'flyer';
      e.baseY = baseY;
      e.vx = -rand(20, 45);
      e.amp = rand(16, 28);
    });
  }

  shooter(x) {
    const key = variantKey(this.zone.id, 'shooter');
    const type = this.zone.shooterTypes?.[key] ?? this.zone.shooter;
    const flying = type === 'drone';
    const y = flying ? GROUND - rand(160, 200) : GROUND;
    return this.enemy('shooter', x, y, (e) => {
      if (!flying) e.setOrigin(0.5, 1);
      e.kind = 'shooter';
      e.type = type;
      e.baseY = y;
      e.cool = 0.6;
      e.flash = 0;
      e.bulletKey = key.replace('shooter', 'bullet'); // il colpo è quello del suo disegno
    }, key);
  }

  // ------------------------------------------------------------------ aggiornamento

  update(dt, view) {
    this.time += dt;
    while (!this.endPlaced && this.cursor < view.right + 500) this.buildNext();

    const frame = Math.floor(this.time * 9) % 4;
    if (frame !== this.coinFrame) {
      this.coinFrame = frame;
      for (const c of this.coins) c.setFrame(frame);
    }

    // le fasce dei blocchi arcobaleno scorrono
    const rainbowFrame = Math.floor(this.time * 10) % 6;
    for (const s of this.scene.solids.getChildren()) {
      if (s.isRainbow && !s.used) s.setFrame(rainbowFrame);
    }

    if (this.zone.waves) {
      const wave = Math.round(this.time * 24);
      for (const g of this.grounds) g.sprite.tilePositionX = g.sprite.baseTileX + wave;
    }

    for (const d of this.decor) d.animate?.(this.time);
    this.updateTriggers();
    for (const e of [...this.scene.enemies.getChildren()]) if (e.active) this.updateEnemy(e, dt, view);
    this.updateItems(dt);
    this.updateFx(dt);
    this.cull(view.left - 320, view);
  }

  updateTriggers() {
    const x = this.rider.centerX;
    this.triggers = this.triggers.filter((t) => {
      if (x < t.x) return true;
      t.fire();
      return false;
    });
  }

  updateEnemy(e, dt, view) {
    e.t += dt;
    if (e.dead) {
      if (e.kind === 'squashed') {
        if (e.t > 0.25) e.destroy();
        return;
      }
      e.vy += 1500 * dt;
      e.y += e.vy * dt;
      e.x += 50 * dt;
      e.angle += 360 * dt;
      if (e.y > view.bottom + 100) e.destroy();
      return;
    }

    const rider = this.rider;
    switch (e.kind) {
      case 'walker':
        e.x += e.vx * dt;
        if (e.x < e.minX) { e.vx = Math.abs(e.vx); e.setFlipX(true); }
        if (e.x > e.maxX) { e.vx = -Math.abs(e.vx); e.setFlipX(false); }
        e.setFrame(Math.floor(e.t * 7) % 2);
        break;
      case 'flyer':
        e.x += e.vx * dt;
        e.y = e.baseY + Math.sin(e.t * 3) * e.amp;
        e.setFrame(Math.floor(e.t * 6) % 2);
        break;
      case 'shooter':
        this.updateShooter(e, dt, rider);
        break;
      case 'bullet':
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.life -= dt;
        if (e.rocket) {
          e.setFrame(Math.floor(e.t * 16) % 2);
          if (Math.random() < 0.7) this.scene.burst('fire', e.x + 18, e.y, 1);
        }
        if (e.life <= 0 || e.x < view.left - 60) e.destroy();
        break;
      case 'shell':
        e.vy += 900 * dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.rotation = Math.atan2(e.vy, e.vx) - Math.PI;
        if (e.y >= GROUND - 4) {
          this.explode(e.x, GROUND - 6, { radius: 40, harmful: true });
          e.destroy();
        }
        break;
      case 'meteor':
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.angle -= 200 * dt;
        if (Math.random() < 0.6) this.scene.burst('fire', e.x + 8, e.y - 8, 1);
        if (e.y >= GROUND - 10) {
          e.warning?.destroy();
          this.explode(e.x, GROUND - 10, { radius: 46, harmful: true, big: true });
          e.destroy();
        }
        break;
      case 'shark':
        if (e.state === 'wait') {
          if (rider.centerX > e.x - 330) {
            e.state = 'jump';
            e.vx = -150;
            e.vy = -820;
            this.scene.burst('water', e.x, GROUND, 14);
          }
        } else {
          e.vy += 1500 * dt;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.rotation = Math.atan2(e.vy, e.vx) - Math.PI;
          if (e.vy > 0 && e.y > GROUND + 90) e.destroy();
        }
        break;
      case 'roller':
        e.x += e.vx * dt;
        e.rotation += (e.vx * dt) / 15;
        if (Math.random() < 0.3) this.scene.burst(this.zone.weather === 'snow' ? 'snow' : 'dust', e.x + 10, GROUND - 2, 1);
        if (!this.groundAt(e.x)) { e.kind = 'fall'; e.vy = 0; }
        break;
      case 'fall':
        e.vy += 1500 * dt;
        e.y += e.vy * dt;
        if (e.y > view.bottom + 100) e.destroy();
        break;
      default:
        break;
    }
  }

  updateShooter(e, dt, rider) {
    if (e.type === 'drone') {
      e.y = e.baseY + Math.sin(e.t * 2) * 6;
      e.setFrame(Math.floor(e.t * 12) % 2);
    } else {
      e.flash -= dt;
      e.setFrame(e.flash > 0 ? 1 : 0);
    }
    e.cool -= dt;
    const dx = e.x - rider.centerX;
    if (e.cool > 0 || dx < 90 || dx > 430 || this.scene.state !== 'run') return;
    e.cool = 1.8 - this.scene.difficulty * 0.5;
    e.flash = 0.15;
    playSfx('shoot');

    const key = e.bulletKey;
    const b = this.scene.enemies.create(e.x - e.width * 0.4, e.y - (e.type === 'drone' ? 0 : e.height * 0.55), key, 0)
      .setDepth(DEPTH.bullets);
    b.stompable = false;
    b.body.setSize(Math.max(6, b.width - 4), Math.max(6, b.height - 2), true);
    if (e.type === 'drone') {
      // mira verso Ayo
      const tx = rider.centerX + 60;
      const ty = rider.body.center.y;
      const a = Math.atan2(ty - b.y, tx - b.x);
      const speed = 230 + this.scene.difficulty * 60;
      b.kind = 'bullet';
      b.vx = Math.cos(a) * speed;
      b.vy = Math.sin(a) * speed;
      b.rotation = a - Math.PI;
      b.life = 4;
    } else if (e.type === 'turret') {
      b.kind = 'bullet';
      b.vx = -(250 + this.scene.difficulty * 70);
      b.vy = 0;
      b.life = 4;
    } else {
      // mortaio: un razzo ad arco che cade dove arriverà Ayo
      const T = 1.15;
      const tx = rider.centerX + this.scene.speed * T;
      b.kind = 'shell';
      b.vx = (tx - b.x) / T;
      b.vy = (GROUND - b.y - 0.5 * 900 * T * T) / T;
    }
  }

  updateItems(dt) {
    const rider = this.rider;
    const tx = rider.centerX;
    const ty = rider.body.center.y;
    this.items = this.items.filter((item) => {
      item.t += dt;
      if (item.t < 0.3) {
        item.y = item.startY - 30 * Math.sin((item.t / 0.3) * (Math.PI / 2));
        return true;
      }
      // poi vola da Ayo
      const k = Math.min(1, (item.t - 0.3) * 4);
      const dx = tx - item.x;
      const dy = ty - item.y;
      const dist = Math.hypot(dx, dy);
      const step = (300 + 900 * k) * dt;
      if (dist <= step + 10) {
        if (item.isCoin) this.scene.collectCoin(item.x, item.y);
        else if (item.kind === 'mystery') this.scene.receivePower();
        else this.scene.applyPowerup(item.kind);
        item.destroy();
        return false;
      }
      item.x += (dx / dist) * step;
      item.y += (dy / dist) * step;
      return true;
    });
  }

  // Monete toccate da Ayo. magnet = { radius, speed }: le monete vicine arrivano da sole.
  collectCoins(dt, magnet) {
    const b = this.rider.body;
    const left = b.left - 4;
    const right = b.right + 4;
    const top = b.top - 6;
    const bottom = b.bottom + 2;
    const cx = b.center.x;
    const cy = b.center.y;
    this.coins = this.coins.filter((c) => {
      if (magnet) {
        const dx = cx - c.x;
        const dy = cy - c.y;
        const dist = Math.hypot(dx, dy);
        if (dist < magnet.radius) {
          const step = Math.min(dist, magnet.speed * dt);
          c.x += (dx / dist) * step;
          c.y += (dy / dist) * step;
        }
      }
      if (c.x + COIN_HALF < left || c.x - COIN_HALF > right || c.y + COIN_HALF < top || c.y - COIN_HALF > bottom) return true;
      this.takeCoin(c);
      return false;
    });
  }

  // Moneta presa. Se era l'ultima di una scritta, arriva il bonus.
  takeCoin(c) {
    this.scene.collectCoin(c.x, c.y);
    const word = c.word;
    if (word && --word.left === 0) this.scene.completeWord(word.text, c.x, c.y);
    c.destroy();
  }

  // Monete nel giro della morte (lì il corpo fisico è spento).
  collectCoinsNear(x, y, radius) {
    this.coins = this.coins.filter((c) => {
      if (Math.hypot(c.x - x, c.y - y) > radius) return true;
      this.takeCoin(c);
      return false;
    });
  }

  updateFx(dt) {
    this.fx = this.fx.filter((f) => {
      if (!f.active) return false;
      f.t += dt;
      if (f.tick(f, dt)) return true;
      f.destroy();
      return false;
    });
  }

  cull(limit, view) {
    const gone = (o) => o.x + (o.displayWidth ?? 0) < limit;
    this.grounds = this.grounds.filter((g) => {
      if (g.x1 >= limit) return true;
      this.destroyGround(g);
      return false;
    });
    for (const group of [this.scene.solids, this.scene.obstacles, this.scene.enemies, this.scene.hazards]) {
      for (const o of [...group.getChildren()]) {
        if (gone(o) || o.y > view.bottom + 400) o.destroy();
      }
    }
    this.coins = this.coins.filter((c) => (gone(c) ? (c.destroy(), false) : true));
    this.decor = this.decor.filter((d) => (gone(d) ? (d.destroy(), false) : true));
    this.loops = this.loops.filter((l) => (l.right < limit ? (l.objects.forEach((o) => o.destroy()), false) : true));
  }

  // ------------------------------------------------------------------ eventi

  bumpBlock(block) {
    if (block.used) {
      playSfx('bump');
      return;
    }
    this.scene.tweens.add({ targets: block, y: block.baseY - 6, duration: 70, yoyo: true, onComplete: () => block.setY(block.baseY) });
    const c = block.content;
    if (c.type === 'power') {
      this.spawnItem('mystery', block.x, block.baseY - 16);
      playSfx('bump');
      this.useBlock(block);
    } else {
      this.popCoin(block.x, block.baseY - 16);
      if (c.type === 'multi' && --c.left > 0) return;
      this.useBlock(block);
    }
  }

  useBlock(block) {
    block.used = true;
    block.setTexture('saw:qblock', 1);
  }

  // Ayo gigante distrugge il blocco, ma il contenuto esce lo stesso.
  smashBlock(block) {
    if (!block.used) {
      const c = block.content;
      if (c.type === 'power') this.spawnItem('mystery', block.x, block.baseY);
      else for (let i = 0; i < (c.type === 'multi' ? c.left : 1); i++) this.popCoin(block.x + i * 6, block.baseY);
    }
    this.scene.burst('brick', block.x, block.y, 14);
    playSfx('break');
    block.destroy();
  }

  spawnItem(kind, x, y) {
    const item = this.scene.add.image(x, y, 'saw:powerups', POWERUPS.indexOf(kind)).setDepth(DEPTH.items);
    item.kind = kind;
    item.t = 0;
    item.startY = y;
    this.items.push(item);
  }

  popCoin(x, y) {
    const item = this.scene.add.image(x, y, 'saw:coin', 0).setDepth(DEPTH.items);
    item.isCoin = true;
    item.t = 0;
    item.startY = y;
    this.items.push(item);
  }

  breakObstacle(o) {
    this.scene.burst('brick', o.x, o.y - o.displayHeight / 2, 12);
    playSfx('break');
    o.destroy();
  }

  killEnemy(e, how) {
    if (e.dead) return;
    e.dead = true;
    e.body.enable = false;
    if (how === 'stomp' && e.kind !== 'bullet') {
      // schiacciato: si appiattisce e sparisce
      if (e.originY < 1) e.y += e.displayHeight / 2;
      e.setOrigin(0.5, 1).setScale(1, 0.5).setRotation(0);
      e.kind = 'squashed';
      e.t = 0;
      this.scene.burst('dust', e.x, e.y - 4, 8);
      return;
    }
    if (e.rocket) {
      const { x, y } = e;
      e.destroy();
      this.explode(x, y, { radius: 30 });
      return;
    }
    if (e.kind === 'bullet' || e.kind === 'shell' || e.kind === 'meteor') {
      e.warning?.destroy();
      this.scene.burst('spark', e.x, e.y, 8);
      e.destroy();
      return;
    }
    e.vy = -380;
    e.setFlipY(true);
  }

  explode(x, y, { radius = 60, harmful = false, big = false } = {}) {
    const scene = this.scene;
    const fx = scene.add.sprite(x, y, 'saw:explosion', 0).setDepth(DEPTH.fx).setScale(big ? 2 : 1);
    fx.t = 0;
    fx.tick = (f) => {
      const frame = Math.floor(f.t / 0.06);
      if (frame > 5) return false;
      f.setFrame(frame);
      return true;
    };
    this.fx.push(fx);
    scene.burst('fire', x, y, big ? 26 : 18);
    scene.burst('dust', x, y, 10);
    scene.cameras.main.shake(160, 0.008);
    playSfx('explosion');

    for (const e of [...scene.enemies.getChildren()]) {
      if (!e.active || e.dead) continue;
      if (Math.hypot(e.x - x, e.y - e.displayHeight / 2 - y) < radius + 20) scene.killEnemyByBlast(e);
    }
    for (const o of [...scene.obstacles.getChildren()]) {
      if (!o.spring && Math.hypot(o.x - x, o.y - o.displayHeight / 2 - y) < radius) {
        if (o.explosive) scene.time.delayedCall(120, () => o.active && this.chainExplode(o));
        else this.breakObstacle(o);
      }
    }
    if (harmful && Math.hypot(this.rider.centerX - x, this.rider.body.center.y - y) < radius + 30) scene.playerHit();
  }

  chainExplode(o) {
    const x = o.x;
    const y = o.y - o.displayHeight / 2;
    o.destroy();
    this.explode(x, y, { radius: 60 });
  }

  // ------------------------------------------------------------------ tratto col jetpack

  // Barra elettrica tra due sfere, centrata in (cx, cy) e inclinata di "angle".
  // La collisione è fatta di quadratini lungo la barra (i corpi della fisica non ruotano).
  zapper(cx, cy, length, angle) {
    const scene = this.scene;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const beam = scene.add.tileSprite(Math.round(cx), Math.round(cy), Math.round(length), 12, 'saw:zapbeam')
      .setRotation(angle)
      .setDepth(DEPTH.enemies);
    beam.animate = (t) => {
      beam.tilePositionX = Math.floor(t * 90) % 16;
      beam.setAlpha(Math.floor(t * 20) % 5 === 0 ? 0.55 : 1);
    };
    const ends = [-1, 1].map((k) => scene.add.image(
      Math.round(cx + (cos * length * k) / 2),
      Math.round(cy + (sin * length * k) / 2),
      'saw:zapnode',
    ).setDepth(DEPTH.enemies));
    const zap = { objects: [beam, ...ends], zones: [] };
    this.decor.push(beam, ...ends);
    const n = Math.max(1, Math.round(length / ZAP_STEP));
    for (let i = 0; i <= n; i++) {
      const s = -length / 2 + (length * i) / n;
      const zone = scene.add.zone(cx + cos * s, cy + sin * s, 12, 12);
      scene.hazards.add(zone);
      zone.zapper = zap;
      zap.zones.push(zone);
    }
    return zap;
  }

  // Ayo gigante o invincibile spacca la barra.
  breakZapper(zap) {
    if (zap.broken) return;
    zap.broken = true;
    const [beam] = zap.objects;
    if (beam.active) this.scene.burst('spark', beam.x, beam.y, 18);
    playSfx('break');
    zap.objects.forEach((o) => o.destroy());
    zap.zones.forEach((z) => z.destroy());
  }

  // Scritta di monete con l'angolo in alto a sinistra in (x, top). Restituisce la larghezza.
  coinWord(x, top, text) {
    const { cells, width } = wordCells(text);
    const word = { text: text.toUpperCase(), left: cells.length };
    for (const [col, row] of cells) this.coin(x + col * WORD_STEP, top + row * WORD_STEP).word = word;
    return width * WORD_STEP;
  }

  nextWord() {
    if (!COIN_WORDS.length) return null;
    if (!this.wordDeck.length) this.wordDeck = shuffle(COIN_WORDS);
    return this.wordDeck.pop();
  }

  // Un pezzo del tratto col jetpack a partire da x, tra le altezze top e bottom. Restituisce la larghezza.
  jetpackChunk(x, top, bottom, d, type) {
    const band = bottom - top;
    const mid = (top + bottom) / 2;
    switch (type) {
      case 'word': {
        const text = this.nextWord();
        if (!text) return this.jetpackChunk(x, top, bottom, d, 'wave');
        const h = (WORD_ROWS - 1) * WORD_STEP;
        const y = Math.round(rand(top + 20, bottom - h - 20));
        return this.coinWord(x, y, text) + 260;
      }
      case 'wave': {
        const y = rand(top + 70, bottom - 70);
        for (let i = 0; i < 14; i++) this.coin(x + i * 26, y + Math.sin(i * 0.6) * 55);
        return 14 * 26 + 200;
      }
      case 'block': {
        const y = rand(top + 20, bottom - 60);
        for (let row = 0; row < 3; row++) this.coinRow(x, y + row * 20, 8, 20);
        return 8 * 20 + 220;
      }
      case 'gate': {
        // due barre verticali, una dall'alto e una dal basso, con il passaggio (e le monete) in mezzo
        const gap = Math.round(Math.max(190, 230 - d * 40));
        const gapTop = Math.round(rand(top + 40, bottom - 40 - gap));
        if (gapTop - top > 40) this.zapper(x, (top + gapTop) / 2, gapTop - top - 10, Math.PI / 2);
        if (bottom - gapTop - gap > 40) this.zapper(x, (gapTop + gap + bottom) / 2, bottom - gapTop - gap - 10, Math.PI / 2);
        for (let k = -1; k <= 1; k++) this.coin(x, gapTop + gap / 2 + k * 26);
        return Math.round(rand(320, 380) - d * 30);
      }
      default: {
        // una barra sola, dritta o storta, con le monete dall'altra parte
        const angle = pick([0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]);
        const length = Math.round(angle === 0 ? rand(120, 200) : Math.min(band * 0.45, rand(100, 150 + d * 40)));
        const half = (Math.abs(Math.sin(angle)) * length) / 2;
        const cy = rand(top + half + 10, bottom - half - 10);
        this.zapper(x, cy, length, angle);
        const coinsY = cy < mid ? Math.min(bottom - 20, cy + half + 70) : Math.max(top + 20, cy - half - 70);
        this.coinRow(x - 60, coinsY, 5, 26);
        return Math.round(rand(300, 360) - d * 30);
      }
    }
  }

  // Giro della morte con l'entrata in x0. def viene da scene.loopDef (forma, percorso, texture).
  addLoop(x0, def, chained = false) {
    const scene = this.scene;
    const ring = scene.add.image(x0 - def.ox, GROUND - def.oy, def.key).setOrigin(0).setDepth(DEPTH.loop);
    const loop = { x0, def, ring, used: false, chained, right: x0 + def.path.maxX + 16, objects: [ring] };
    // monete lungo il percorso del centro di Ayo
    const pts = def.path.pts;
    for (let k = 1; k <= 16; k++) {
      const q = pts[Math.floor((k / 17) * (pts.length - 1))];
      this.coin(x0 + q.x + q.nx * RIDER_HALF, GROUND + q.y + q.ny * RIDER_HALF);
    }
    if (!chained) {
      const hint = this.blinkLabel(x0 - 150, GROUND - 120, 'TIENI PREMUTO!');
      this.decor.splice(this.decor.indexOf(hint), 1);
      loop.objects.push(hint);
    }
    this.loops.push(loop);
  }
}

// ------------------------------------------------------------------ pezzi di percorso
// Ogni funzione costruisce un tratto a partire da x e restituisce la sua larghezza.

const PATTERNS = {
  flat(g, x) {
    const w = randInt(360, 520);
    g.addGround(x, x + w);
    if (chance(0.7)) g.coinRow(x + 80, -40, randInt(4, 7));
    return w;
  },

  gap(g, x, d) {
    const gap = Math.round(70 + d * 70 + rand(0, 30));
    const a = 170;
    g.addGround(x, x + a);
    g.addGround(x + a + gap, x + a + gap + 200);
    g.coinArc(x + a - 20, x + a + gap + 20, -50, -110, 5);
    return a + gap + 200;
  },

  obstacles(g, x, d) {
    const w = 540;
    g.addGround(x, x + w);
    const n = d > 0.35 && chance(0.6) ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const ox = x + 170 + k * 230 + randInt(0, 40);
      g.obstacle(ox);
      if (chance(0.6)) g.coinArc(ox - 60, ox + 60, -50, -90, 4);
    }
    return w;
  },

  walkers(g, x, d) {
    const w = 560;
    g.addGround(x, x + w);
    const n = 1 + (d > 0.3 ? 1 : 0) + (d > 0.7 && chance(0.5) ? 1 : 0);
    for (let k = 0; k < n; k++) g.walker(x + 220 + k * 110, x + 20, x + w - 20);
    if (chance(0.5)) g.coinRow(x + 200, -130, 5);
    return w;
  },

  flyer(g, x) {
    const w = 520;
    g.addGround(x, x + w);
    g.flyer(x + 320, GROUND - rand(70, 90));
    g.coinArc(x + 230, x + 420, -60, -140, 5);
    return w;
  },

  shooter(g, x) {
    const w = 620;
    g.addGround(x, x + w);
    g.shooter(x + 470);
    g.coinRow(x + 140, -40, 5);
    return w;
  },

  platforms(g, x, d) {
    const w = 660;
    const withGap = !g.zone.noGaps && chance(0.35 + d * 0.3);
    if (withGap) {
      g.addGround(x, x + 180);
      g.addGround(x + 470, x + w);
    } else {
      g.addGround(x, x + w);
    }
    g.platform(x + 200, -118, 5);
    g.coinRow(x + 220, -146, 5);
    g.qblock(x + 280, -262, chance(0.45) ? { type: 'power' } : { type: 'multi', left: 5 });
    if (!withGap && chance(0.5)) g.walker(x + 560, x + 400, x + w - 20);
    return w;
  },

  qblocks(g, x) {
    const w = 520;
    g.addGround(x, x + w);
    const bx = x + 250;
    g.qblock(bx, -150, { type: 'coin' });
    g.qblock(bx + 22, -150, { type: 'power' });
    g.qblock(bx + 44, -150, { type: 'coin' });
    g.coinRow(bx - 4, -190, 3, 26);
    return w;
  },

  // Giro della morte di una forma a caso; a volte due di fila.
  loop(g, x) {
    const first = g.scene.loopDef(pick(LOOP_IDS));
    const x0 = Math.round(x + 300 - first.path.minX);
    let right = x0 + first.path.maxX;
    let second = null;
    let x1 = 0;
    if (chance(0.25)) {
      second = g.scene.loopDef(pick(LOOP_IDS));
      x1 = Math.round(right + 70 - second.path.minX);
      right = x1 + second.path.maxX;
    }
    const w = Math.round(right - x + 320);
    g.addGround(x, x + w);
    g.addLoop(x0, first);
    if (second) g.addLoop(x1, second, true);
    return w;
  },

  // Tratto in volo: una pedana fa partire il razzo, poi colonne da evitare tenendo premuto.
  flight(g, x, d) {
    const scene = g.scene;
    const start = x + 260;
    const len = Math.round(1900 + d * 500);
    const end = start + len;
    const w = end - x + 340;
    g.addGround(x, x + w);
    const pad = scene.add.sprite(start, GROUND, 'saw:booster', 0).setOrigin(0.5, 1).setDepth(DEPTH.decor);
    pad.animate = (t) => pad.setFrame(Math.floor(t * 8) % 2);
    g.decor.push(pad);
    g.blinkLabel(start, GROUND - 60, 'VOLA!');
    const ceil = scene.flightCeiling();
    g.triggers.push({ x: start, fire: () => scene.startFlight(ceil) });
    const gapH = Math.round(250 - d * 30);
    const top = ceil + 20;
    const bottom = Math.max(top, GROUND - 24 - gapH);
    let px = start + 480;
    let prev = null;
    while (px < end - 200) {
      // il passaggio non salta da un capo all'altro dello schermo tra due colonne vicine
      let gapTop = rand(top, bottom);
      if (prev !== null) gapTop = Math.min(prev + FLIGHT_MAX_SHIFT, Math.max(prev - FLIGHT_MAX_SHIFT, gapTop));
      gapTop = Math.round(gapTop);
      prev = gapTop;
      g.pillarPair(px, ceil, gapTop, gapTop + gapH);
      for (let k = -1; k <= 1; k++) g.coin(px, gapTop + gapH / 2 + k * 26);
      g.triggers.push({ x: px + 24, fire: () => scene.passPillar() });
      px += Math.round(rand(340, 400) - d * 30);
    }
    g.triggers.push({ x: end, fire: () => scene.endFlight() });
    g.coinRow(end + 80, -40, 5);
    return w;
  },

  // Tratto col jetpack: si raccoglie lo zaino e per un po' si vola tenendo premuto,
  // tra barre elettriche, missili da destra (li lancia la scena) e monete, anche a forma di scritta.
  jetpack(g, x, d) {
    const scene = g.scene;
    const start = x + 300;
    const len = Math.round(JETPACK_TIME * (scene.speed + 20));
    const end = start + len;
    const w = end - x + 360;
    g.addGround(x, x + w);

    const py = GROUND - 56;
    const glow = scene.add.image(start, py, 'saw:glow').setScale(3).setTint(0xff9a3c).setAlpha(0.7).setDepth(DEPTH.items);
    const icon = scene.add.image(start, py, 'saw:jetpackicon').setScale(2).setDepth(DEPTH.items);
    icon.animate = (t) => icon.setY(py + Math.round(Math.sin(t * 5) * 4));
    g.decor.push(glow, icon);
    g.blinkLabel(start, GROUND - 130, 'JETPACK!');
    const ceil = scene.flightCeiling();
    g.triggers.push({
      x: start - 10,
      fire: () => {
        icon.setVisible(false);
        glow.setVisible(false);
        scene.startFlight(ceil, 'jetpack', end);
      },
    });

    const top = ceil + 24;
    const bottom = GROUND - 24;
    let cx = start + 460;
    let words = 0;
    let index = 0;
    while (cx < end - 300) {
      // la prima scritta arriva presto; poi barre, monete e al massimo un'altra scritta
      let type;
      if (index === 1 || (words < 2 && index > 3 && chance(0.25))) type = 'word';
      else type = weightedPick({ zapper: 3, gate: 1 + d * 1.5, wave: 1.1, block: 0.7 });
      if (type === 'word') words += 1;
      cx += g.jetpackChunk(cx, top, bottom, d, type);
      index += 1;
    }
    g.triggers.push({ x: end, fire: () => scene.endFlight() });
    g.coinRow(end + 80, -40, 5);
    return w;
  },

  // Ingresso della discesa obliqua a corsie (la discesa vera è in LaneRun.js).
  lanes(g, x) {
    const scene = g.scene;
    const w = 760;
    g.addGround(x, x + w);
    const sx = x + 320;
    for (const [dx, frame] of [[-28, 0], [28, 1]]) {
      g.decor.push(scene.add.image(sx + dx, GROUND, 'saw:flag', frame).setOrigin(0.5, 1).setDepth(DEPTH.decor));
    }
    g.blinkLabel(sx, GROUND - 70, 'DISCESA!');
    g.triggers.push({ x: sx, fire: () => scene.startLanes() });
    g.coinRow(x + 100, -40, 4);
    return w;
  },

  // Un muro sbarra la strada: si sfonda toccando veloce.
  smash(g, x) {
    const scene = g.scene;
    const w = 760;
    g.addGround(x, x + w);
    const wx = x + 460;
    const wall = scene.add.sprite(wx, GROUND, `saw:wall:${g.zone.id}`, 0).setOrigin(0.5, 1).setDepth(DEPTH.enemies);
    g.decor.push(wall);
    g.blinkLabel(wx, GROUND - 146, 'SFONDA!');
    g.triggers.push({ x: wx - 104, fire: () => scene.startSmash(wall) });
    g.coinRow(x + 120, -40, 4);
    return w;
  },

  // Il potere "sottosopra" galleggia sul percorso: passandoci attraverso il mondo si capovolge.
  flip(g, x) {
    const scene = g.scene;
    const w = 640;
    g.addGround(x, x + w);
    const px = x + 380;
    const py = GROUND - RIDER_HALF;
    const glow = scene.add.image(px, py, 'saw:glow').setScale(3).setTint(0xc34dff).setAlpha(0.75).setDepth(DEPTH.items);
    const icon = scene.add.image(px, py, 'saw:powerups', POWERUPS.indexOf('flip')).setScale(2).setDepth(DEPTH.items);
    icon.animate = (t) => icon.setY(py + Math.round(Math.sin(t * 5) * 4));
    g.decor.push(glow, icon);
    g.blinkLabel(px, GROUND - 120, 'SOTTOSOPRA!');
    g.triggers.push({
      x: px - 12,
      fire: () => {
        if (!icon.visible) return;
        icon.setVisible(false);
        glow.setVisible(false);
        scene.applyPowerup('flip');
      },
    });
    g.coinRow(x + 100, -40, 4);
    return w;
  },

  // La molla lancia Ayo sopra un buco: anche alla velocità minima atterra oltre.
  spring(g, x) {
    const withGap = !g.zone.noGaps && chance(0.6);
    const w = 640;
    if (withGap) {
      g.addGround(x, x + 290);
      g.addGround(x + 420, x + w);
    } else {
      g.addGround(x, x + w);
    }
    g.spring(x + 250);
    g.coinArc(x + 270, x + 600, -60, -230, 8);
    return w;
  },

  explosives(g, x, d) {
    const w = 560;
    g.addGround(x, x + w);
    g.obstacle(x + 230, 'explosive');
    g.walker(x + 300, x + 250, x + w - 20);
    if (d > 0.4) g.walker(x + 360, x + 250, x + w - 20);
    g.coinRow(x + 200, -110, 4);
    return w;
  },

  special(g, x, d) {
    const w = 640;
    g.addGround(x, x + w);
    const type = g.zone.special;
    const key = zoneKey(g.zone.id, 'special');
    if (!hasRole(g.zone.id, 'special')) return w;

    if (type === 'shark') {
      const e = g.enemy('special', x + 480, GROUND + 60, (s) => {
        s.kind = 'shark';
        s.state = 'wait';
      });
      e.body.setSize(Math.round(e.width * 0.7), Math.round(e.height * 0.6), true);
      g.coinArc(x + 200, x + 400, -50, -100, 5);
    } else if (type === 'roller') {
      g.triggers.push({
        x: x - 120,
        fire: () => {
          const view = g.scene.viewRect;
          const e = g.enemy('special', view.right + 40, GROUND - 15, (s) => { s.kind = 'roller'; s.vx = -(170 + d * 60); });
          e.body.setSize(22, 22, true);
        },
      });
      g.coinRow(x + 150, -40, 6);
    } else if (type === 'meteor') {
      const n = 2 + (d > 0.5 ? 1 : 0);
      g.triggers.push({
        x: x - 80,
        fire: () => {
          for (let k = 0; k < n; k++) {
            g.scene.time.delayedCall(k * 450, () => g.meteor(key));
          }
        },
      });
      g.coinRow(x + 150, -40, 6);
    }
    return w;
  },

  stairs(g, x, d) {
    const w = 780;
    const gaps = !g.zone.noGaps && d > 0.3 && chance(0.5);
    if (gaps) {
      g.addGround(x, x + 200);
      g.addGround(x + 640, x + w);
    } else {
      g.addGround(x, x + w);
    }
    g.platform(x + 180, -104, 3);
    g.platform(x + 350, -200, 3);
    g.platform(x + 520, -296, 3);
    g.coinRow(x + 196, -132, 3);
    g.coinRow(x + 366, -228, 3);
    g.coinRow(x + 536, -324, 3);
    g.coinArc(x + 640, x + 760, -330, -60, 4);
    return w;
  },

  gapPlatforms(g, x) {
    g.addGround(x, x + 160);
    g.platform(x + 210, -86, 2);
    g.platform(x + 370, -150, 2);
    g.addGround(x + 520, x + 760);
    g.coinRow(x + 220, -114, 2);
    g.coinRow(x + 380, -178, 2);
    return 760;
  },
};

// Meteora che cade davanti ad Ayo, con un avviso sul terreno.
LevelGenerator.prototype.meteor = function meteor(key) {
  const scene = this.scene;
  if (scene.state !== 'run') return;
  const view = scene.viewRect;
  const tx = this.rider.centerX + scene.speed * 1.4 + rand(-40, 120);
  const T = 1.4;
  const startY = view.top - 40;
  const e = this.enemy('special', tx + 240, startY, (m) => {
    m.kind = 'meteor';
    m.stompable = false;
    m.vx = -240 / T;
    m.vy = (GROUND - 10 - startY) / T;
  });
  e.setDepth(DEPTH.bullets);
  const warning = scene.makeLabel(tx, GROUND - 14, '!', '#ff4040');
  warning.setDepth(DEPTH.text);
  scene.tweens.add({ targets: warning, alpha: 0.2, duration: 160, yoyo: true, repeat: -1 });
  e.warning = warning;
  e.once('destroy', () => warning.destroy());
};
