// Doppia Sopravvivenza: le scritte in più rispetto a hud.js. Ondata e nemici rimasti, vita del boss, pulsante CAMBIO
// con la faccia del compagno, frecce sul bordo verso i nemici che non si vedono, rianimazione. Come nella Battaglia a Squadre:
// mappa piccola, livello, eliminazioni con quanto manca al prossimo veicolo, pulsante verde del veicolo, bordo rosso.
import { COLORS } from '../../config.js';
import { Hud } from './hud.js';
import { levelOf } from './levels.js';
import { SWAP_R } from './stage.js';
import { ARENA, PAIR_KILLS } from './survival.js';

const EDGE = 26; // pixel dal bordo per le frecce
const MATE = '#6af08a';
const PANEL = 'rgba(26, 28, 44, 0.75)';
export const CALL_R = 25; // pulsante del veicolo

export class SurvivalHud extends Hud {
  constructor(stage) {
    super(stage);
    this.swapPop = 0;
  }

  // Accanto alla vita dei due il livello; i nemici non ne hanno.
  badge(f) {
    return f.hero ? levelOf(f) : 0;
  }

  // Bordo rosso: forte mentre arriva un boss, più leggero finché il compagno è a terra.
  drawVignette(dt, s) {
    super.drawVignette(dt, s);
    const boss = s.match.enemies.some((f) => f.boss && f.incoming > 0);
    this.alarmBorder(dt, s.playing && (boss || s.match.mate.down), boss);
  }

  draw(dt, s) {
    this.messageY = s.match.boss ? 88 : 56; // sotto alla vita del boss
    super.draw(dt, s);
    if (s.hideTop) return;
    this.drawMap(s);
    this.drawStats(s);
    if (!s.playing) return;
    for (const f of s.match.heroes) if (f.down) this.drawDown(f, s);
    this.drawArrows(s);
    this.drawSwap(dt, s);
    this.drawVehicles(dt, s, s.me, this.stage.homeButton, CALL_R);
  }

  // In alto a destra: i nemici eliminati dai due e, nella riga sotto, quanto manca al prossimo veicolo.
  drawStats({ match }) {
    const { c, stage } = this;
    const w = 112;
    const x = Math.round(stage.W - Math.max(stage.safe.right, 12) - w);
    const y = Math.max(stage.safe.top, 6) + 1;
    c.fillStyle = PANEL;
    c.fillRect(x, y, w, 26);
    this.text(`ELIMINATI ${match.kills}`, x + w / 2, y + 12, { outline: 0 });
    c.fillStyle = 'rgba(255, 255, 255, 0.18)';
    c.fillRect(x, y + 23, w, 3);
    const full = match.heroes.some((f) => f.ticket || f.boss);
    c.fillStyle = MATE;
    c.fillRect(x, y + 23, w * (full ? 1 : match.streak / PAIR_KILLS), 3);
  }

  // Mappa piccola in alto a sinistra, accanto alla pausa: l'arena coi nemici, i cubi e i due.
  drawMap({ match, me }) {
    const { c, stage } = this;
    const k = 2.5;
    const x0 = Math.max(stage.safe.left, 12) + 54;
    const y0 = Math.max(stage.safe.top, 8);
    const [w, h] = [(ARENA.x1 - ARENA.x0) * k, (ARENA.z1 - ARENA.z0) * k];
    const at = (f) => [x0 + Math.max(0, Math.min(w, (f.x - ARENA.x0) * k)), y0 + Math.max(0, Math.min(h, (f.z - ARENA.z0) * k))];
    c.fillStyle = PANEL;
    c.fillRect(x0 - 4, y0 - 4, w + 8, h + 8);
    c.fillStyle = 'rgba(120, 200, 140, 0.22)';
    c.fillRect(x0, y0, w, h);
    c.fillStyle = '#c58cff';
    for (const cube of match.cubes) {
      const [x, y] = at(cube);
      c.fillRect(x - 2, y - 2, 4, 4);
    }
    const blink = Math.sin(this.time * 14) > 0;
    for (const f of match.enemies) {
      if (f.alive || (f.incoming > 0 && blink)) this.circle(...at(f), f.boss ? 5 : 3, f.boss ? COLORS.gold : '#ff4d5e', COLORS.white, 1);
    }
    const { mate } = match;
    if (mate.alive || blink) this.circle(...at(mate), 3, mate.alive ? MATE : '#ff6a75', COLORS.ink, 1.5);
    this.circle(...at(me), 3.2, COLORS.white, COLORS.ink, 1.5);
  }

  drawTop({ match }) {
    const { c, stage } = this;
    const y = Math.max(stage.safe.top, 6) + 14;
    const x = stage.W / 2;
    c.fillStyle = 'rgba(26, 28, 44, 0.75)';
    c.fillRect(x - 116, y - 13, 232, 26);
    this.text('ONDATA', x - 82, y + 1, { color: COLORS.mist, outline: 0 });
    this.text(String(Math.max(1, match.wave)), x - 36, y + 1, { size: 16, color: COLORS.gold, outline: 0 });
    this.text('NEMICI', x + 32, y + 1, { color: COLORS.mist, outline: 0 });
    this.text(String(match.left), x + 82, y + 1, { size: 16, color: '#ff9aa4', outline: 0 });
    const { boss } = match;
    if (!boss) return;
    const w = Math.min(320, stage.W * 0.45);
    this.text(`${boss.name} ${boss.boss.title}`, x, y + 25, { color: COLORS.gold });
    this.bar(Math.round(x - w / 2), y + 35, w, 9, boss.hp / boss.maxHp, '#ff4a55');
  }

  // Sopra a chi è a terra: il cerchio che si riempie restandogli vicino.
  drawDown(f, { arena }) {
    const { c, stage } = this;
    const p = arena.project(f.x, 1.7, f.z);
    if (p.x < 20 || p.x > stage.W - 20 || p.y < 20 || p.y > stage.H - 20) return;
    this.circle(p.x, p.y, 17, 'rgba(26, 28, 44, 0.8)', 'rgba(255, 106, 117, 0.9)', 3);
    if (f.revive > 0) {
      c.beginPath();
      c.arc(p.x, p.y, 17, -Math.PI / 2, -Math.PI / 2 + f.revive * Math.PI * 2);
      c.lineWidth = 6;
      c.strokeStyle = MATE;
      c.stroke();
    }
    c.fillStyle = COLORS.white;
    c.fillRect(p.x - 2, p.y - 8, 4, 16);
    c.fillRect(p.x - 8, p.y - 2, 16, 4);
    const blink = Math.sin(this.time * 7) > -0.4;
    if (blink || f.revive > 0) this.text(f.revive > 0 ? 'RIANIMO...' : 'A TERRA!', p.x, p.y - 27, { color: f.revive > 0 ? MATE : '#ff6a75' });
  }

  // Punto sul bordo dello schermo nella direzione di p, o null se p si vede.
  edge(p) {
    const { W, H, safe } = this.stage;
    const x0 = Math.max(safe.left, 0) + EDGE;
    const x1 = W - Math.max(safe.right, 0) - EDGE;
    const y0 = Math.max(safe.top, 6) + (this.edgeY ?? (this.messageY > 60 ? 68 : 44)); // sotto alla barra dell'ondata (e del boss)
    const y1 = H - EDGE;
    if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) return null;
    const [cx, cy] = [W / 2, (y0 + y1) / 2];
    const dx = p.x - cx;
    const dy = p.y - cy;
    const k = Math.min(dx ? ((dx > 0 ? x1 : x0) - cx) / dx : Infinity, dy ? ((dy > 0 ? y1 : y0) - cy) / dy : Infinity);
    return { x: cx + dx * k, y: cy + dy * k, a: Math.atan2(dy, dx) };
  }

  arrow({ x, y, a }, color, size) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.moveTo(size, 0);
    c.lineTo(-size * 0.7, -size * 0.8);
    c.lineTo(-size * 0.35, 0);
    c.lineTo(-size * 0.7, size * 0.8);
    c.closePath();
    c.lineWidth = 5;
    c.strokeStyle = COLORS.ink;
    c.stroke();
    c.fillStyle = color;
    c.fill();
    c.restore();
  }

  drawArrows({ match, arena, me, faces }) {
    for (const f of match.enemies) {
      const coming = f.incoming > 0;
      if (!coming && !(f.alive && match.canSee(me, f))) continue;
      const p = arena.project(f.x, 1, f.z);
      const at = this.edge(p);
      const pulse = coming ? 1 + Math.sin(this.time * 14) * 0.18 : 1;
      if (at) this.arrow(at, f.boss ? COLORS.gold : coming ? '#ff6a75' : 'rgba(255, 74, 85, 0.75)', (f.boss ? 17 : coming ? 13 : 9) * pulse);
      else if (coming) this.text('!', p.x, p.y, { size: f.boss ? 32 : 24, color: f.boss ? COLORS.gold : '#ff6a75', outline: 6, alpha: 0.6 + pulse * 0.3 });
    }
    // il compagno fuori dallo schermo: la sua faccia sul bordo
    const { mate } = match;
    const at = this.edge(arena.project(mate.x, 1, mate.z));
    if (!at) return;
    this.arrow(at, mate.down ? '#ff6a75' : MATE, 13);
    const fx = at.x - Math.cos(at.a) * 30;
    const fy = at.y - Math.sin(at.a) * 30;
    this.circle(fx, fy, 17, 'rgba(26, 28, 44, 0.75)');
    this.face(faces.get(mate), fx, fy);
  }

  // CAMBIO: faccia del compagno, la sua vita attorno; dorato se ha la Super pronta.
  drawSwap(dt, { match, faces }) {
    const { c, stage } = this;
    const { mate } = match;
    const { x, y } = stage.swapHome;
    this.swapPop = Math.max(0, this.swapPop - dt * 3);
    const ready = mate.alive && mate.charge >= 1;
    const R = SWAP_R * (1 + this.swapPop * 0.3);
    this.circle(x, y, R, ready ? '#a8740c' : mate.alive ? 'rgba(37, 113, 121, 0.92)' : 'rgba(60, 50, 60, 0.85)', 'rgba(26, 28, 44, 0.85)', 6);
    c.globalAlpha = mate.alive ? 1 : 0.4;
    this.face(faces.get(mate), x, y);
    c.globalAlpha = 1;
    const v = mate.alive ? mate.hp / mate.maxHp : mate.revive;
    c.beginPath();
    c.arc(x, y, R, -Math.PI / 2, -Math.PI / 2 + Math.max(0, Math.min(1, v)) * Math.PI * 2);
    c.lineWidth = 4;
    c.strokeStyle = mate.alive && v < 0.3 ? '#ff4a55' : '#4fdf6a';
    c.stroke();
    if (ready) this.text('SUPER!', x, y - R - 8, { color: COLORS.gold });
    this.text(mate.alive ? 'CAMBIO' : 'A TERRA', x, y + R + 9, { color: mate.alive ? COLORS.white : '#ff6a75' });
  }
}
