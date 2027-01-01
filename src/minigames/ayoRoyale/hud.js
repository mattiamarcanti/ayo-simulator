// Ayo Battle: comandi e scritte sopra al 3D, disegnati su una tela 2D: barre della vita, colpi pronti, danni,
// joystick, Super, quanti sono vivi, chi ha eliminato chi, avvisi. Le misure sono in pixel della vista.
import { COLORS } from '../../config.js';
import { isRtl, tr } from '../../i18n.js';
import { fontFor, textWidth } from '../../ui/text.js';
import { MAX_AMMO } from './kits.js';
import { STICK_R, SUPER_R, SWAP_R } from './stage.js';
import { VEHICLE_CALL, VEHICLE_TIME } from './vehicles.js';

const INK = COLORS.ink;
const FEED_TIME = 4.5;
const GREEN = '#6af08a';

export class Hud {
  constructor(stage) {
    this.stage = stage;
    this.c = stage.hudCanvas.getContext('2d');
    this.numbers = []; // danni che salgono
    this.feed = [];
    this.messages = [];
    this.time = 0;
    this.superPop = 0;
    this.hurt = 0;
    this.alert = 0; // bordo rosso che lampeggia (alarmBorder)
    this.vehiclePop = 0; // lampo quando si ottiene un veicolo
    this.bossTop = true; // la vita di chi è su un veicolo è la barra grande in alto
  }

  // Nome e vita in verde o in rosso. Nella Doppia Sopravvivenza è amico anche il compagno.
  friend(f) {
    return f.isPlayer;
  }

  // Il numero nel rombo viola accanto alla vita: i Cubi Potenza (nella Battaglia a Squadre il livello).
  badge(f) {
    return f.cubes;
  }

  feedColor(k) {
    return k.killer?.isPlayer ? 'rgba(47, 111, 214, 0.85)' : k.victim.isPlayer ? 'rgba(177, 62, 83, 0.9)' : 'rgba(26, 28, 44, 0.75)';
  }

  text(source, x, y, { size = 8, color = COLORS.white, align = 'center', outline = 3, alpha = 1 } = {}) {
    const { c } = this;
    c.globalAlpha = alpha;
    const str = tr(source);
    const font = fontFor(str, size);
    c.font = `${font.size}px ${font.family}`;
    c.direction = font.script && isRtl() ? 'rtl' : 'ltr';
    c.textAlign = align;
    c.textBaseline = 'middle';
    if (outline) {
      c.lineWidth = outline;
      c.lineJoin = 'round';
      c.strokeStyle = INK;
      c.strokeText(str, x, y);
    }
    c.fillStyle = color;
    c.fillText(str, x, y);
    c.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ cose che succedono

  damage(f, amount, color) {
    // colpi ravvicinati sullo stesso personaggio: un numero solo che cresce
    const last = this.numbers.find((n) => n.f === f && n.t < 0.25 && n.color === color);
    if (last) {
      last.amount += amount;
      last.t = 0;
      return;
    }
    this.numbers.push({ f, amount, color, t: 0, x: f.x, z: f.z, dx: (Math.random() - 0.5) * 22 });
  }

  // label: cosa l'ha eliminato, se non è stato un personaggio.
  kill(killer, victim, label = 'NUBE') {
    this.feed.push({ killer, victim, label, t: 0 });
    if (this.feed.length > 3) this.feed.shift();
  }

  message(text, color = COLORS.white, time = 1.6, sub = null) {
    this.messages = [{ text, color, sub, t: 0, time }];
  }

  // ------------------------------------------------------------------ disegno

  // s: { match, me, shownFor (chi guarda), arena, faces, playing, countdown }
  draw(dt, s) {
    const { c, stage } = this;
    const { W, H } = stage;
    this.time += dt;
    c.setTransform(stage.hudScale, 0, 0, stage.hudScale, 0, 0);
    c.clearRect(0, 0, W, H);
    c.imageSmoothingEnabled = false;
    this.drawVignette(dt, s);
    for (const f of s.match.fighters) if (f.alive && f !== s.me && s.match.canSee(s.viewer, f)) this.drawFighter(f, s);
    for (const k of s.match.crates) if (k.alive && k.hp < k.maxHp) this.drawCrate(k, s);
    if (s.me.alive) this.drawFighter(s.me, s);
    this.drawNumbers(dt, s);
    if (s.playing) this.drawControls(dt, s);
    if (!s.hideTop) this.drawTop(s);
    this.drawFeed(dt, s);
    this.drawMessages(dt);
    if (s.countdown) {
      const u = s.countdown % 1;
      const n = Math.ceil(s.countdown);
      c.save();
      c.translate(W / 2, H * 0.36);
      c.scale(1 + u * 0.5, 1 + u * 0.5);
      this.text(String(n), 0, 0, { size: 48, color: COLORS.gold, outline: 8 });
      c.restore();
    }
  }

  drawVignette(dt, { me, match }) {
    const { c, stage } = this;
    const { W, H } = stage;
    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    const inCloud = me.alive && !match.inZone(me.x, me.z);
    const low = me.alive && me.hp < me.maxHp * 0.3 ? 0.35 + Math.sin(this.time * 6) * 0.12 : 0;
    const a = Math.max(this.hurt * 0.5, low, inCloud ? 0.5 : 0);
    if (a <= 0.01) return;
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    const rgb = inCloud ? '200, 60, 170' : '210, 30, 50';
    g.addColorStop(0, `rgba(${rgb}, 0)`);
    g.addColorStop(1, `rgba(${rgb}, ${a})`);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  // Bordo rosso di allarme, finché `on`: lampeggia due volte al secondo (di più dà fastidio), o più leggero e lento se non è
  // `strong`.
  alarmBorder(dt, on, strong) {
    if (on) this.alarm = strong ? 1 : 0;
    this.alert = Math.max(0, Math.min(1, this.alert + (on ? dt * 4 : -dt * 2)));
    if (!this.alert) return;
    const { c, stage: { W, H } } = this;
    const wave = 0.5 + Math.sin(this.time * Math.PI * (this.alarm ? 4 : 2)) * 0.5;
    const a = this.alert * (this.alarm ? 0.35 + 0.65 * wave : 0.25 + 0.4 * wave);
    const D = 46;
    for (const [x0, y0, x1, y1, x, y, w, h] of [[0, 0, 0, D, 0, 0, W, D], [0, H, 0, H - D, 0, H - D, W, D], [0, 0, D, 0, 0, 0, D, H], [W, 0, W - D, 0, W - D, 0, D, H]]) {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, `rgba(255, 30, 50, ${a * 0.85})`);
      g.addColorStop(1, 'rgba(255, 30, 50, 0)');
      c.fillStyle = g;
      c.fillRect(x, y, w, h);
    }
    c.lineWidth = 6;
    c.strokeStyle = `rgba(255, 50, 65, ${a})`;
    c.strokeRect(3, 3, W - 6, H - 6);
  }

  bar(x, y, w, h, value, color, back = 'rgba(26, 28, 44, 0.85)') {
    const { c } = this;
    c.fillStyle = back;
    c.fillRect(x - 2, y - 2, w + 4, h + 4);
    c.fillStyle = color;
    c.fillRect(x, y, Math.max(0, w * Math.min(1, value)), h);
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.fillRect(x, y, Math.max(0, w * Math.min(1, value)), 2);
  }

  drawFighter(f, { arena, me }) {
    const { c, stage } = this;
    const p = arena.project(f.x, f.boss?.height ?? 2.75, f.z);
    if (p.x < -60 || p.x > stage.W + 60 || p.y < -20 || p.y > stage.H + 60) return;
    const mine = this.friend(f, me);
    if (f.boss && this.bossTop && !mine) {
      this.text(f.name, p.x, p.y, { color: COLORS.gold });
      if (f.stun > 0) this.text('* ? *', p.x, p.y - 12, { color: COLORS.gold });
      return;
    }
    const w = 58;
    const x = Math.round(p.x - w / 2);
    let y = Math.round(p.y);
    this.text(f.name, p.x, y - 19, { color: mine ? COLORS.grassLight : '#ff9aa4' });
    this.text(String(Math.ceil(f.hp)), p.x, y - 8);
    this.bar(x, y, w, 6, f.hp / f.maxHp, mine ? (f.isPlayer && f.calling ? '#7fe9ff' : '#4fdf6a') : '#ff4a55');
    if (f === me) {
      // i tre colpi: quello che si sta ricaricando è più scuro
      y += 10;
      const seg = (w - 4) / MAX_AMMO;
      for (let i = 0; i < MAX_AMMO; i++) {
        const v = Math.max(0, Math.min(1, f.ammo - i));
        this.bar(x + i * (seg + 2), y, seg, 4, v, v >= 1 ? '#ff9a3a' : '#9a6a4a');
      }
    }
    const badge = this.badge(f);
    if (badge > 0) {
      const label = String(badge);
      const bx = x - 13;
      const by = Math.round(p.y) + 3;
      c.fillStyle = INK;
      c.beginPath();
      c.moveTo(bx, by - 11);
      c.lineTo(bx + 11, by);
      c.lineTo(bx, by + 11);
      c.lineTo(bx - 11, by);
      c.fill();
      c.fillStyle = COLORS.purple;
      c.beginPath();
      c.moveTo(bx, by - 8);
      c.lineTo(bx + 8, by);
      c.lineTo(bx, by + 8);
      c.lineTo(bx - 8, by);
      c.fill();
      this.text(label, bx + 0.5, by + 0.5, { outline: 2 });
    }
    if (f.stun > 0) this.text('* ? *', p.x, Math.round(p.y) - 30 + Math.sin(this.time * 10) * 2, { color: COLORS.gold });
  }

  drawCrate(k, { arena, viewer }) {
    if (Math.hypot(k.x - viewer.x, k.z - viewer.z) > 14) return;
    const p = arena.project(k.x, 1.5, k.z);
    this.bar(Math.round(p.x - 20), Math.round(p.y), 40, 4, k.hp / k.maxHp, '#ffd23f');
  }

  drawNumbers(dt, { arena, match, viewer }) {
    for (const n of this.numbers) {
      n.t += dt;
      if (n.f.alive !== false) {
        n.x = n.f.x;
        n.z = n.f.z;
      }
      if (n.f.alive && n.f.inBush && !match.canSee(viewer, n.f)) continue;
      const p = arena.project(n.x, 2, n.z);
      const pop = n.t < 0.12 ? 1 + (0.12 - n.t) * 5 : 1;
      this.text(String(n.amount), p.x + n.dx + 26, p.y - 8 - n.t * 30, { size: Math.round((n.amount >= 900 ? 16 : 12) * pop), color: n.color, alpha: Math.min(1, (0.9 - n.t) * 3) });
    }
    this.numbers = this.numbers.filter((n) => n.t < 0.9);
  }

  circle(x, y, r, fill, stroke = null, width = 3) {
    const { c } = this;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.lineWidth = width;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }

  stick(home, touch, base, knob, icon) {
    const bx = touch ? touch.x0 : home.x;
    const by = touch ? touch.y0 : home.y;
    let dx = touch ? touch.x - touch.x0 : 0;
    let dy = touch ? touch.y - touch.y0 : 0;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) {
      dx *= STICK_R / d;
      dy *= STICK_R / d;
    }
    this.circle(bx, by, STICK_R, base, 'rgba(255, 255, 255, 0.25)', 2);
    this.circle(bx + dx, by + dy, 25, knob, 'rgba(26, 28, 44, 0.55)', 3);
    icon?.(bx + dx, by + dy);
  }

  drawControls(dt, { me }) {
    const { c, stage } = this;
    const { move, aim } = stage;
    this.stick(stage.moveHome, move, 'rgba(47, 111, 214, 0.18)', move ? 'rgba(63, 140, 255, 0.95)' : 'rgba(47, 111, 214, 0.7)');
    const attack = aim && !aim.isSuper ? aim : null;
    const empty = me.ammo < 1;
    // il mirino sul pomello dell'attacco
    this.stick(stage.aimHome, attack, 'rgba(214, 60, 60, 0.18)', empty ? 'rgba(120, 90, 100, 0.8)' : attack ? 'rgba(255, 80, 80, 0.95)' : 'rgba(225, 65, 75, 0.75)', (x, y) => {
      this.circle(x, y, 9, null, COLORS.white, 2);
      c.fillStyle = COLORS.white;
      for (const [w, h] of [[2, 24], [24, 2]]) c.fillRect(x - w / 2, y - h / 2, w, h);
    });
    // Super: si riempie colpendo i nemici, piena è gialla e pulsa
    const { x, y } = stage.superHome;
    const ready = me.charge >= 1;
    this.superPop = Math.max(0, this.superPop - dt * 2);
    const R = SUPER_R * (1 + this.superPop * 0.35 + (ready ? Math.sin(this.time * 6) * 0.03 : 0));
    const holding = aim?.isSuper ? aim : null;
    if (holding) this.circle(x, y, STICK_R, 'rgba(255, 205, 60, 0.2)', 'rgba(255, 230, 140, 0.5)', 2);
    this.circle(x, y, R, ready ? '#ffc21a' : 'rgba(51, 60, 87, 0.8)', ready ? '#fff3b0' : 'rgba(26, 28, 44, 0.8)', 3);
    if (!ready && me.charge > 0) {
      c.beginPath();
      c.arc(x, y, R + 1, -Math.PI / 2, -Math.PI / 2 + me.charge * Math.PI * 2);
      c.lineWidth = 5;
      c.strokeStyle = '#ffc21a';
      c.stroke();
    }
    let kx = x;
    let ky = y;
    if (holding) {
      const dx = holding.x - holding.x0;
      const dy = holding.y - holding.y0;
      const k = Math.min(1, STICK_R / (Math.hypot(dx, dy) || 1));
      kx += dx * k;
      ky += dy * k;
      this.circle(kx, ky, 22, '#ffc21a', '#fff3b0', 3);
    }
    this.flame(kx, ky, ready ? 1 : 0.55, ready);
    if (ready && !holding) this.text('SUPER', x, y + R + 11, { color: COLORS.gold });
  }

  // Il pallone infuocato della Schiacciata, sul pulsante della Super.
  flame(x, y, alpha, ready) {
    const { c } = this;
    c.globalAlpha = alpha;
    c.fillStyle = ready ? '#e0401a' : COLORS.slateLight;
    c.beginPath();
    c.moveTo(x - 11, y + 4);
    c.quadraticCurveTo(x - 13, y - 8, x - 4, y - 17);
    c.quadraticCurveTo(x - 3, y - 9, x + 3, y - 11);
    c.quadraticCurveTo(x + 5, y - 16, x + 4, y - 19);
    c.quadraticCurveTo(x + 14, y - 8, x + 11, y + 4);
    c.fill();
    this.circle(x, y + 4, 11, ready ? '#fff3b0' : COLORS.mist, ready ? '#e0401a' : COLORS.slateLight, 2);
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x - 9, y + 4, 9, -0.9, 0.9);
    c.moveTo(x + 9 - 9 * Math.cos(0.9), y + 4 - 9 * Math.sin(0.9));
    c.arc(x + 9, y + 4, 9, Math.PI + 0.9, Math.PI - 0.9, true);
    c.stroke();
    c.globalAlpha = 1;
  }

  // Veicolo di `me` (Battaglia a Squadre e Doppia Sopravvivenza): quanto dura ancora, o il pulsante in `at` per chiamarlo.
  drawVehicles(dt, s, me, at, r = SWAP_R) {
    this.vehiclePop = Math.max(0, this.vehiclePop - dt * 0.8);
    if (me.boss) this.drawVehicle(me);
    else if (me.ticket && me.alive) this.drawCall(s, at, r);
  }

  drawVehicle(me) {
    const { stage } = this;
    const w = 150;
    const x = stage.W / 2;
    const y = stage.H - Math.max(stage.safe.bottom, 10) - 14;
    this.text(`${me.boss.name.toUpperCase()} ${Math.ceil(me.vehicle)}`, x, y - 11, { color: COLORS.gold });
    this.bar(Math.round(x - w / 2), y, w, 7, me.vehicle / VEHICLE_TIME, COLORS.gold);
  }

  // Pulsante verde per chiamare il veicolo, da dove si è. Mentre si monta: i secondi che mancano, qui e
  // in una barra in basso.
  drawCall({ match, me }, { x, y }, r) {
    const { c, stage } = this;
    const { calling } = me;
    if (calling) {
      const u = calling.time / VEHICLE_CALL;
      const left = String(Math.ceil(VEHICLE_CALL - calling.time));
      this.circle(x, y, r, '#1c5e35', 'rgba(26, 28, 44, 0.85)', 6);
      c.beginPath();
      c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
      c.lineWidth = 5;
      c.strokeStyle = GREEN;
      c.stroke();
      this.text(left, x, y + 1, { size: 24, outline: 5 });
      const w = 150;
      const bx = stage.W / 2;
      const by = stage.H - Math.max(stage.safe.bottom, 10) - 14;
      this.text(`${calling.boss.name.toUpperCase()} ${left}`, bx, by - 11, { color: GREEN });
      this.bar(Math.round(bx - w / 2), by, w, 7, u, GREEN);
      return;
    }
    const free = match.freeVehicles().length > 0;
    const beat = free ? 0.5 + Math.sin(this.time * 7) * 0.5 : 0;
    if (free) {
      // onda che si allarga, per farsi notare
      const wave = (this.time * 0.9) % 1;
      c.globalAlpha = 1 - wave;
      c.beginPath();
      c.arc(x, y, r + 3 + wave * 20, 0, Math.PI * 2);
      c.lineWidth = 4;
      c.strokeStyle = GREEN;
      c.stroke();
      c.globalAlpha = 1;
    }
    const R = r * (1 + beat * 0.06 + this.vehiclePop * 0.4);
    this.circle(x, y, R, free ? (beat > 0.5 ? '#2fae57' : '#23904a') : '#4a5570', 'rgba(26, 28, 44, 0.85)', 6);
    c.beginPath();
    c.arc(x, y, R - 1, 0, Math.PI * 2);
    c.lineWidth = 2;
    c.strokeStyle = free ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.25)';
    c.stroke();
    this.gear(x, y, free ? this.time * 2 : 0);
    this.text(free ? 'VEICOLO' : 'IN USO', x, y + R + 9, { color: free ? GREEN : COLORS.mist });
  }

  gear(x, y, turn) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.fillStyle = COLORS.gold;
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.fillRect(-3, -14, 6, 8);
    }
    c.restore();
    this.circle(x, y, 10, COLORS.gold);
    this.circle(x, y, 4, COLORS.ink);
  }

  drawTop({ match, me }) {
    const { c, stage } = this;
    const y = Math.max(stage.safe.top, 6) + 14;
    const x = stage.W / 2;
    c.fillStyle = 'rgba(26, 28, 44, 0.75)';
    c.beginPath();
    c.rect(x - 58, y - 13, 116, 26);
    c.fill();
    this.text('VIVI', x - 22, y + 1, { color: COLORS.mist, outline: 0 });
    this.text(String(match.aliveCount), x + 26, y + 1, { size: 16, color: COLORS.gold, outline: 0 });
    if (me.kills > 0) {
      c.fillStyle = 'rgba(47, 111, 214, 0.85)';
      c.fillRect(x + 64, y - 13, 108, 26);
      this.text(`ELIMINATI ${me.kills}`, x + 118, y + 1, { outline: 0 });
    }
  }

  drawFeed(dt, { faces, me }) {
    const { c, stage } = this;
    let y = Math.max(stage.safe.top, 6) + 14 + (this.feedY ?? 0);
    const right = stage.W - Math.max(stage.safe.right, 12);
    for (const k of this.feed) {
      k.t += dt;
      const a = Math.min(1, (FEED_TIME - k.t) * 2);
      if (a <= 0) continue;
      const slide = Math.max(0, 0.2 - k.t) * 300;
      c.globalAlpha = a;
      c.fillStyle = this.feedColor(k, me);
      c.fillRect(right - 104 + slide, y - 14, 104, 30);
      this.face(faces.get(k.victim), right - 20 + slide, y + 1);
      if (k.killer) this.face(faces.get(k.killer), right - 84 + slide, y + 1);
      c.globalAlpha = 1;
      this.text(k.killer ? '>' : k.label, right - 52 + slide - (k.killer ? 0 : 14), y + 1, { size: k.killer ? 16 : 8, color: COLORS.gold, alpha: a, outline: 0 });
      y += 34;
    }
    this.feed = this.feed.filter((k) => k.t < FEED_TIME);
  }

  face(img, x, y) {
    if (img) this.c.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2));
  }

  drawMessages(dt) {
    const { c, stage } = this;
    for (const m of this.messages) {
      m.t += dt;
      const a = Math.min(1, (m.time - m.t) * 4);
      if (a <= 0) continue;
      const pop = m.t < 0.15 ? 0.6 + (m.t / 0.15) * 0.4 : 1;
      c.save();
      c.translate(stage.W / 2, Math.max(stage.safe.top, 6) + (this.messageY ?? 56));
      c.scale(pop, pop);
      const size = textWidth(m.text, 24) > stage.W * 0.45 ? 16 : 24;
      this.text(m.text, 0, 0, { size, color: m.color, outline: 6, alpha: a });
      if (m.sub) this.text(m.sub, 0, 22, { alpha: a });
      c.restore();
    }
    this.messages = this.messages.filter((m) => m.t < m.time);
  }
}
