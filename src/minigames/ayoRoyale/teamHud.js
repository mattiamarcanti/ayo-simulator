// Battaglia a Squadre: le scritte in più rispetto a hud.js. Punteggio delle squadre con le torri rimaste, tempo, vita di
// torri e castello, mappa piccola, freccia verso l'obiettivo, attesa nella piazza, veicolo.
import { COLORS } from '../../config.js';
import { Hud } from './hud.js';
import { SIZE } from './map.js';
import { SurvivalHud } from './survivalHud.js';
import { FIELD } from './teamMap.js';
import { TEAM_COLORS } from './teamView.js';
import { ASSAULT, VEHICLE_TIME } from './teams.js';

const SOFT = ['#8fbcff', '#ff9aa4'];
const PANEL = 'rgba(26, 28, 44, 0.75)';

export class TeamHud extends Hud {
  constructor(stage) {
    super(stage);
    this.bossTop = false;
    this.messageY = 62; // le frecce sul bordo stanno più in basso (edge in survivalHud.js)
  }

  friend(f, me) {
    return f.team === me.team;
  }

  feedColor(k, me) {
    if (k.killer === me) return 'rgba(47, 111, 214, 0.95)';
    if (k.victim === me) return 'rgba(177, 62, 83, 0.95)';
    return k.victim.team ? 'rgba(40, 70, 130, 0.8)' : 'rgba(110, 40, 55, 0.8)';
  }

  draw(dt, s) {
    super.draw(dt, s);
    if (s.hideTop) return;
    this.drawMap(s);
    if (!s.playing) return;
    this.drawGoal(s);
    if (s.me.waiting > 0) this.drawWaiting(s.me);
    if (s.me.boss) this.drawVehicle(s.me);
  }

  // Nella schermata iniziale sono tutti insieme nella piazza: i nomi coprirebbero il titolo.
  drawFighter(f, s) {
    if (!s.hideTop) super.drawFighter(f, s);
  }

  // Le barre delle strutture vanno sotto a comandi e scritte: si disegnano prima dei danni.
  drawNumbers(dt, s) {
    if (!s.hideTop) for (const v of s.world.views) if (v.s.alive && v.group.visible) this.drawStructure(v, s);
    super.drawNumbers(dt, s);
  }

  drawStructure({ s, top }, { arena, me }) {
    const { stage } = this;
    const p = arena.project(s.x, top, s.z);
    if (p.x < -40 || p.x > stage.W + 40 || p.y > stage.H + 20) return;
    const y = Math.max(p.y, Math.max(stage.safe.top, 6) + 44);
    if (p.y < -90) return;
    if (!s.isOpen) {
      if (s.team !== me.team) this.lock(p.x, y);
      return;
    }
    const w = s.kind === 'core' ? 110 : 66;
    this.text(s.name.toUpperCase(), p.x, y - 10, { color: SOFT[s.team === me.team ? 0 : 1] });
    this.bar(Math.round(p.x - w / 2), Math.round(y), w, 7, s.hp / s.maxHp, TEAM_COLORS[s.team]);
  }

  lock(x, y) {
    const { c } = this;
    c.lineWidth = 3;
    c.strokeStyle = COLORS.ink;
    this.circle(x, y, 14, PANEL);
    c.beginPath();
    c.arc(x, y - 2, 4.5, Math.PI, 0);
    c.strokeStyle = COLORS.white;
    c.stroke();
    c.fillStyle = COLORS.gold;
    c.fillRect(x - 6, y - 2, 12, 9);
    c.fillStyle = COLORS.ink;
    c.fillRect(x - 1, y + 1, 2, 4);
  }

  // Eliminazioni e torri rimaste delle due squadre, e il tempo.
  drawTop({ match, me }) {
    const { c, stage } = this;
    const y = Math.max(stage.safe.top, 6) + 14;
    const x = stage.W / 2;
    c.fillStyle = PANEL;
    c.fillRect(x - 142, y - 13, 284, 26);
    for (const team of [0, 1]) {
      const k = team ? 1 : -1;
      c.fillStyle = TEAM_COLORS[team];
      c.fillRect(team ? x + 104 : x - 142, y - 13, 38, 26);
      this.text(String(match.teams[team].kills), x + k * 123, y + 1, { size: 16, outline: 0 });
      const left = match.towersLeft(team);
      for (let i = 0; i < 6; i++) {
        c.fillStyle = i < left ? TEAM_COLORS[team] : 'rgba(255, 255, 255, 0.16)';
        const px = Math.round(x + k * (92 - i * 11) - 4);
        c.fillRect(px, y - 5, 8, 11);
        for (const d of [0, 3, 6]) c.fillRect(px + d, y - 8, 2, 3);
      }
    }
    const t = Math.floor(match.time);
    this.text(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, x, y + 1, { color: match.assault ? '#ff9a3a' : t > ASSAULT - 30 ? COLORS.gold : COLORS.white, outline: 0 });
    if (me.kills || me.deaths) this.text(`TU ${me.kills}/${me.deaths}`, x - 142, y + 22, { color: COLORS.white, align: 'left' });
  }

  // Mappa piccola in alto a sinistra, accanto alla pausa.
  drawMap({ match, me }) {
    const { c, stage } = this;
    const k = Math.min(2.5, (stage.H * 0.36) / SIZE);
    const x0 = Math.max(stage.safe.left, 12) + 54 - FIELD.x0 * k;
    const y0 = Math.max(stage.safe.top, 8);
    const w = (FIELD.x1 - FIELD.x0) * k;
    const px = (x) => x0 + x * k;
    const pz = (z) => y0 + z * k;
    c.fillStyle = 'rgba(26, 28, 44, 0.72)';
    c.fillRect(px(FIELD.x0) - 3, y0 - 3, w + 6, SIZE * k + 6);
    for (const team of [0, 1]) {
      c.globalAlpha = 0.22;
      c.fillStyle = TEAM_COLORS[team];
      c.fillRect(px(FIELD.x0), team ? y0 : pz(SIZE / 2), w, (SIZE / 2) * k);
      c.globalAlpha = 1;
    }
    for (const b of match.barriers) {
      if (b.open) continue;
      c.fillStyle = TEAM_COLORS[b.team];
      c.fillRect(px(b.x0), pz(b.z + 0.5) - 1, (b.x1 - b.x0) * k, 2);
    }
    for (const s of match.structures) {
      const r = s.kind === 'core' ? 5 : s.kind === 'tower' ? 3.5 : 2.5;
      c.fillStyle = s.alive ? COLORS.ink : 'rgba(26, 28, 44, 0.5)';
      c.fillRect(px(s.x) - r - 1, pz(s.z) - r - 1, r * 2 + 2, r * 2 + 2);
      if (!s.alive) continue;
      const blink = match.time - s.lastHit < 2 && Math.sin(this.time * 14) > 0;
      c.fillStyle = blink ? COLORS.white : TEAM_COLORS[s.team];
      c.fillRect(px(s.x) - r, pz(s.z) - r, r * 2, r * 2);
    }
    for (const f of match.fighters) {
      if (!f.alive || f === me) continue;
      // gli avversari solo se qualcuno della squadra li vede da vicino
      if (f.team !== me.team && !match.fighters.some((o) => o.alive && o.team === me.team && Math.hypot(o.x - f.x, o.z - f.z) < 11 && match.canSee(o, f))) continue;
      this.circle(px(f.x), pz(f.z), f.boss ? 3.5 : 2.3, SOFT[f.team]);
    }
    this.circle(px(me.x), pz(me.z), 3.2, COLORS.white, COLORS.ink, 1.5);
  }

  // Freccia dorata sul bordo: la prossima torre da attaccare, o la piattaforma se c'è un veicolo da ritirare.
  drawGoal({ match, me, arena }) {
    if (!me.alive || this.messages.length) return; // le scritte grandi hanno la precedenza
    let to = null;
    if (me.ticket) to = match.map.garages[me.team];
    else {
      let low = Infinity;
      for (const s of match.structures) {
        if (s.team === me.team || !s.alive || !s.isOpen) continue;
        const d = Math.hypot(s.x - me.x, s.z - me.z) - (s.kind === 'core' ? 6 : 0);
        if (d < low) [to, low] = [s, d];
      }
    }
    if (!to) return;
    const { edge, arrow } = SurvivalHud.prototype;
    const at = edge.call(this, arena.project(to.x, 1, to.z));
    if (!at) return;
    arrow.call(this, at, me.ticket ? COLORS.grassLight : COLORS.gold, 13 + Math.sin(this.time * 6) * 1.5);
    const x = Math.max(60, Math.min(this.stage.W - 60, at.x - Math.cos(at.a) * 34));
    this.text(me.ticket ? 'VEICOLO' : to.name.toUpperCase(), x, at.y - Math.sin(at.a) * 24, { color: me.ticket ? COLORS.grassLight : COLORS.gold });
  }

  drawWaiting(me) {
    const { stage } = this;
    const x = stage.W / 2;
    const y = stage.H * 0.62;
    this.text('TORNI IN GIOCO TRA', x, y, { color: COLORS.white });
    this.text(String(Math.ceil(me.waiting)), x, y + 30, { size: 32, color: COLORS.gold, outline: 6 });
  }

  drawVehicle(me) {
    const { stage } = this;
    const w = 150;
    const x = stage.W / 2;
    const y = stage.H - Math.max(stage.safe.bottom, 10) - 14;
    this.text(`${me.boss.name.toUpperCase()} ${Math.ceil(me.vehicle)}`, x, y - 11, { color: COLORS.gold });
    this.bar(Math.round(x - w / 2), y, w, 7, me.vehicle / VEHICLE_TIME, COLORS.gold);
  }
}
