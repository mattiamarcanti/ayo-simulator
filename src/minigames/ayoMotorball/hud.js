// Ayo Motorball: comandi e scritte sopra al 3D (tela 2D): risultato e tempo, turbo, pulsanti, nomi sopra le macchine, freccia
// verso il pallone quando non si vede, mappa piccola, avvisi, chi ha segnato.
import { COLORS } from '../../config.js';
import { textWidth } from '../../ui/text.js';
import { Hud } from '../ayoRoyale/hud.js';
import { TEAMS } from './carModel.js';
import { CAMERA_R, JUMP_R, TURBO_R } from './controls.js';
import { GOAL, HX, HZ } from './field.js';
import { CAR } from './physics.js';

const MAP = { w: 62, h: 92 };
const GOLD = COLORS.gold;

export class MotorHud extends Hud {
  constructor(stage) {
    super(stage);
    this.turbo = 0;
    this.pop = [0, 0]; // i numeri del risultato saltano quando cambiano
    this.fresh = 0;
    this.messageY = 74;
    this.banner = null;
  }

  // Chi ha segnato: { title, name, face, color, sub, t }
  scorer(banner) {
    this.banner = { ...banner, t: 0 };
  }

  // s: { match, me, world, views (con pos), faces, playing, replay, countdown, ballCam, clock, hideTop }
  draw(dt, s) {
    const { c, stage } = this;
    const { W, H } = stage;
    this.time += dt;
    c.setTransform(stage.hudScale, 0, 0, stage.hudScale, 0, 0);
    c.clearRect(0, 0, W, H);
    c.imageSmoothingEnabled = false;
    if (s.replay) {
      this.drawReplay(s);
      return;
    }
    if (s.hideTop) return;
    if (!this.banner) this.names(s);
    if (s.playing) {
      this.ballArrow(s);
      this.drawButtons(dt, s);
      this.drawMap(s);
    }
    this.drawSpeed(dt, s);
    this.drawScore(dt, s);
    this.drawMessages(dt);
    if (this.banner) this.drawBanner(dt);
    if (s.countdown > 0) {
      const u = s.countdown % 1;
      c.save();
      c.translate(W / 2, H * 0.44);
      c.scale(1 + u * 0.5, 1 + u * 0.5);
      this.text(String(Math.ceil(s.countdown)), 0, 0, { size: 48, color: GOLD, outline: 8 });
      c.restore();
    }
  }

  // A velocità supersonica: righe che scappano dal centro verso i bordi.
  drawSpeed(dt, { me, playing }) {
    const { c, stage } = this;
    const fast = playing && !(me.out > 0) && Math.hypot(me.vx, me.vy, me.vz) > CAR.supersonic;
    this.rush = Math.max(0, Math.min(1, (this.rush ?? 0) + (fast ? dt * 5 : -dt * 4)));
    if (this.rush < 0.02) return;
    const { W, H } = stage;
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 20; i++) {
      // ogni riga ha il suo posto e il suo ritmo
      const t = (this.time * (1.7 + (i % 5) * 0.3) + i * 0.37) % 1;
      const a = ((i * 2.399) % (Math.PI * 2)) + Math.floor(this.time * 1.7 + i * 0.37) * 0.7;
      const r0 = 0.62 + t * 0.45;
      const [dx, dy] = [Math.cos(a), Math.sin(a)];
      const at = (r, side) => [W / 2 + dx * r * W * 0.55 - dy * side, H / 2 + dy * r * H * 0.62 + dx * side];
      c.globalAlpha = this.rush * 0.34 * Math.sin(t * Math.PI);
      c.beginPath();
      c.moveTo(...at(r0, 0));
      c.lineTo(...at(r0 + 0.2, 1.6));
      c.lineTo(...at(r0 + 0.2, -1.6));
      c.fill();
    }
    c.globalAlpha = 1;
  }

  names({ views, me, world }) {
    for (const v of views) {
      const { car } = v;
      if (car === me || !v.root.visible) continue;
      const p = world.project(v.pos.x, v.pos.y + 2.5, v.pos.z);
      if (p.depth < 3 || p.depth > 75) continue;
      const alpha = Math.min(1, (75 - p.depth) / 20);
      this.text(car.name, p.x, p.y, { color: TEAMS[car.team].css, alpha });
      // turbo dei compagni
      if (car.team === me.team && p.depth < 45) {
        this.c.globalAlpha = alpha;
        this.bar(p.x - 18, p.y + 8, 36, 3, car.boost / 100, '#ffb01f');
        this.c.globalAlpha = 1;
      }
    }
  }

  // Il pallone è fuori dall'inquadratura: una freccia sul bordo dice da che parte è.
  ballArrow({ world, match }) {
    const { c, stage } = this;
    const { W, H } = stage;
    const b = match.ball;
    const p = world.project(b.x, b.y, b.z);
    const m = 46;
    if (p.depth > 0 && p.x > m * 0.4 && p.x < W - m * 0.4 && p.y > 8 && p.y < H - 8) return;
    let dx = p.x - W / 2;
    let dy = p.y - H / 2;
    if (p.depth <= 0) {
      dx = -dx;
      dy = Math.abs(dy) + H * 0.3;
    }
    const k = Math.min((W / 2 - m - 20) / Math.max(1, Math.abs(dx)), (H / 2 - m) / Math.max(1, Math.abs(dy)));
    const x = W / 2 + dx * k;
    let y = H / 2 + dy * k;
    // non sopra ai comandi né alla mappa
    if (x < 190) y = Math.min(H * 0.5, Math.max(y, 180));
    else if (x > W - 200) y = Math.min(y, H * 0.42);
    const a = Math.atan2(dy, dx);
    this.circle(x, y, 15, 'rgba(26, 28, 44, 0.8)', COLORS.white, 2);
    this.ballIcon(x, y, 9);
    c.save();
    c.translate(x + Math.cos(a) * 24, y + Math.sin(a) * 24);
    c.rotate(a);
    c.fillStyle = COLORS.white;
    c.beginPath();
    c.moveTo(7, 0);
    c.lineTo(-4, -7);
    c.lineTo(-4, 7);
    c.fill();
    c.restore();
  }

  ballIcon(x, y, r) {
    const { c } = this;
    this.circle(x, y, r, COLORS.white);
    c.fillStyle = COLORS.ink;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      const d = i < 5 ? r * 0.82 : 0;
      c.beginPath();
      c.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (i < 5 ? 0.24 : 0.34), 0, Math.PI * 2);
      c.fill();
    }
  }

  // ------------------------------------------------------------------ comandi

  drawButtons(dt, { me, ballCam }) {
    const { c, stage } = this;
    const { move, held } = stage;
    // joystick senza scritte
    this.stick(stage.moveHome, move, 'rgba(26, 28, 44, 0.3)', move ? 'rgba(244, 244, 244, 0.95)' : 'rgba(244, 244, 244, 0.55)');
    // salto: pieno se si può ancora saltare
    const can = me.grounded || (me.canFlip && (!me.jumped || me.sinceJump < 1.5));
    const j = stage.jumpHome;
    const jr = JUMP_R * (held.jump ? 0.93 : 1);
    this.circle(j.x, j.y, jr, held.jump ? 'rgba(80, 170, 255, 0.95)' : can ? 'rgba(47, 111, 214, 0.75)' : 'rgba(51, 60, 87, 0.65)', 'rgba(255, 255, 255, 0.4)', 2);
    c.strokeStyle = COLORS.white;
    c.lineWidth = 5;
    c.lineJoin = c.lineCap = 'round';
    for (const k of [-8, 4]) {
      c.beginPath();
      c.moveTo(j.x - 11, j.y + k + 3);
      c.lineTo(j.x, j.y + k - 7);
      c.lineTo(j.x + 11, j.y + k + 3);
      c.stroke();
    }
    c.lineCap = 'butt';
    this.text('SALTO', j.x, j.y + 24, { outline: 3 });
    // turbo: l'anello attorno al pulsante è quanto ne resta
    const t = stage.turboHome;
    this.turbo += (me.boost / 100 - this.turbo) * Math.min(1, dt * 14);
    const low = me.boost < 12;
    this.circle(t.x, t.y, TURBO_R * (held.turbo ? 0.93 : 1), held.turbo && me.boost > 0 ? 'rgba(255, 150, 40, 0.95)' : 'rgba(150, 70, 30, 0.7)');
    c.lineWidth = 7;
    c.strokeStyle = 'rgba(26, 28, 44, 0.75)';
    c.beginPath();
    c.arc(t.x, t.y, TURBO_R + 5, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = low ? '#ff5a5f' : this.turbo > 0.98 ? '#fff3b0' : '#ffb01f';
    c.beginPath();
    c.arc(t.x, t.y, TURBO_R + 5, -Math.PI / 2, -Math.PI / 2 + this.turbo * Math.PI * 2);
    c.stroke();
    this.text(String(Math.round(me.boost)), t.x, t.y - 4, { size: 16, color: low ? '#ff9aa4' : COLORS.white });
    this.text('TURBO', t.x, t.y + 15);
    // telecamera: sul pallone o dietro alla macchina
    const v = stage.cameraHome;
    this.circle(v.x, v.y, CAMERA_R, 'rgba(26, 28, 44, 0.6)', ballCam ? GOLD : 'rgba(255, 255, 255, 0.5)', 2);
    if (ballCam) this.ballIcon(v.x, v.y, 10);
    else {
      c.fillStyle = COLORS.white;
      c.fillRect(v.x - 10, v.y - 1, 20, 7);
      c.fillRect(v.x - 5, v.y - 7, 10, 6);
      for (const k of [-6, 6]) this.circle(v.x + k, v.y + 7, 3.5, COLORS.white, COLORS.ink, 1.5);
    }
  }

  // ------------------------------------------------------------------ in alto

  drawScore(dt, { match, clock }) {
    const { c, stage } = this;
    const y = Math.max(stage.safe.top, 6);
    const x = stage.W / 2;
    c.fillStyle = 'rgba(26, 28, 44, 0.85)';
    c.fillRect(x - 46, y, 92, 32);
    const hurry = !match.overtime && match.clock <= 10 && match.phase === 'play';
    const gold = match.overtime;
    this.text(clock, x + 1, y + (gold ? 12 : 18), { size: 16, outline: 0, color: gold ? GOLD : hurry && this.time % 0.5 < 0.25 ? '#ff5a5f' : COLORS.white });
    if (gold) this.text('GOL D\'ORO', x, y + 25, { outline: 0, color: GOLD });
    for (const t of [0, 1]) {
      const s = t ? 1 : -1;
      this.pop[t] = Math.max(0, this.pop[t] - dt * 1.5);
      c.fillStyle = TEAMS[t].deep;
      c.fillRect(t ? x + 46 : x - 94, y, 48, 32);
      const size = this.pop[t] > 0.5 ? 32 : 24;
      this.text(String(match.score[t]), x + s * 70 + 1, y + 18, { size, outline: this.pop[t] > 0.5 ? 6 : 0 });
    }
  }

  // Campo visto dall'alto, girato come si gioca: la porta avversaria in alto.
  drawMap({ match, me }) {
    const { c, stage } = this;
    const x0 = Math.max(stage.safe.left, 12) + 2;
    const y0 = Math.max(stage.safe.top, 8) + 50;
    const X = (x) => x0 + ((x + HX) / (HX * 2)) * MAP.w;
    const Y = (z) => y0 + ((z + HZ) / (HZ * 2)) * MAP.h;
    c.fillStyle = 'rgba(22, 48, 52, 0.8)';
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect?.(x0, y0, MAP.w, MAP.h, 11);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(x0, Y(0));
    c.lineTo(x0 + MAP.w, Y(0));
    c.stroke();
    for (const [z, t] of [[HZ, 0], [-HZ, 1]]) {
      c.fillStyle = TEAMS[t].css;
      c.fillRect(X(-GOAL.x), Y(z) - (z < 0 ? 4 : 0), X(GOAL.x) - X(-GOAL.x), 4);
    }
    for (const p of match.pads) if (p.big && p.wait <= 0) this.circle(X(p.x), Y(p.z), 2, '#ffb01f');
    for (const car of match.cars) {
      if (car.out > 0) continue;
      const px = X(car.x);
      const py = Y(car.z);
      if (car === me) {
        // dritto su per una parete il muso non ha una direzione in piano: resta l'ultima
        if (Math.hypot(car.f[0], car.f[2]) > 0.3) this.heading = Math.atan2(car.f[2], car.f[0]);
        const a = this.heading ?? 0;
        c.save();
        c.translate(px, py);
        c.rotate(a);
        c.fillStyle = GOLD;
        c.strokeStyle = COLORS.ink;
        c.beginPath();
        c.moveTo(7, 0);
        c.lineTo(-5, -5);
        c.lineTo(-5, 5);
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      } else this.circle(px, py, 3.5, TEAMS[car.team].css, COLORS.ink, 1);
    }
    this.circle(X(match.ball.x), Y(match.ball.z), 3.5, COLORS.white, COLORS.ink, 1.5);
  }

  drawBanner(dt) {
    const { c, stage } = this;
    const b = this.banner;
    b.t += dt;
    const k = Math.min(1, b.t / 0.18);
    const y = stage.H * 0.36;
    c.fillStyle = 'rgba(26, 28, 44, 0.72)';
    c.fillRect(0, y - 44 * k, stage.W, 88 * k);
    c.fillStyle = b.color;
    c.fillRect(0, y - 44 * k, stage.W, 4);
    c.fillRect(0, y + 44 * k - 4, stage.W, 4);
    if (k < 1) return;
    const size = textWidth(b.title, 32) > stage.W * 0.55 ? 24 : 32;
    this.text(b.title, stage.W / 2, y - 16, { size, color: b.color, outline: 6 });
    const w = Math.max(textWidth(b.name, 16), b.sub ? textWidth(b.sub, 8) : 0);
    if (b.face) c.drawImage(b.face, Math.round(stage.W / 2 - w / 2 - 44), Math.round(y - 4), 36, Math.round((36 * b.face.height) / b.face.width));
    this.text(b.name, stage.W / 2 + (b.face ? 4 : 0), y + 13, { size: 16 });
    if (b.sub) this.text(b.sub, stage.W / 2 + (b.face ? 4 : 0), y + 31, { color: COLORS.mist });
  }

  drawReplay({ goal }) {
    const { c, stage } = this;
    const { W, H } = stage;
    c.fillStyle = COLORS.ink;
    const h = Math.round(H * 0.1);
    c.fillRect(0, 0, W, h);
    c.fillRect(0, H - h, W, h);
    const x = Math.max(stage.safe.left, 16);
    if (this.time % 1 < 0.65) this.circle(x + 8, h / 2, 6, '#ff3040');
    this.text('REPLAY', x + 22, h / 2 + 1, { size: 16, align: 'left', outline: 0 });
    this.text('Tocca per saltare', W - Math.max(stage.safe.right, 16), h / 2 + 1, { align: 'right', outline: 0, color: COLORS.mist });
    if (goal?.scorer) this.text(`${goal.scorer.name}, ${Math.round(goal.speed * 3.6)} km/h`, W / 2, H - h / 2 + 1, { outline: 0, color: TEAMS[goal.team].css });
  }
}

