// Ayo Battle: comandi e scritte sopra al 3D, disegnati su una tela 2D: barre della vita, colpi pronti, danni,
// joystick, Super, quanti sono vivi, chi ha eliminato chi, avvisi. Le misure sono in pixel della vista.
import { COLORS } from '../../config.js';
import { isRtl, tr } from '../../i18n.js';
import { fontFor, textWidth } from '../../ui/text.js';
import { MAX_AMMO } from './kits.js';
import { STICK_R, SUPER_R } from './stage.js';

const INK = COLORS.ink;
const FEED_TIME = 4.5;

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
    if (f.boss && this.bossTop) {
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
