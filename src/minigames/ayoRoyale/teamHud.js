// Battaglia a Squadre: le scritte in più rispetto a hud.js. Punteggio delle squadre con le torri rimaste, tempo, vita di
// torri e castello, mappa piccola, freccia verso l'obiettivo, attesa nella piazza, veicolo. Sotto al punteggio le facce
// delle due squadre: chi è vivo, chi è eliminato (e tra quanto torna) e il livello. In alto a destra i propri numeri.
import { COLORS } from '../../config.js';
import { textWidth } from '../../ui/text.js';
import { Hud } from './hud.js';
import { SurvivalHud } from './survivalHud.js';
import { FIELD, N } from './teamMap.js';
import { TEAM_COLORS } from './teamView.js';
import { ASSAULT, VEHICLE_KILLS, VEHICLE_TIME, levelOf } from './teams.js';

const SOFT = ['#8fbcff', '#ff9aa4'];
const PANEL = 'rgba(26, 28, 44, 0.75)';
const GREEN = '#6af08a';
const TILE = 28; // una faccia in alto

export class TeamHud extends Hud {
  constructor(stage) {
    super(stage);
    this.bossTop = false;
    this.messageY = 94; // sotto alle facce delle squadre
    this.edgeY = 92; // le frecce sul bordo, anche loro sotto alle facce
    this.feedY = 32; // gli avvisi delle eliminazioni, sotto ai propri numeri
    this.vehiclePop = 0; // lampo quando si ottiene un veicolo
    this.route = []; // strada fino alla piattaforma, per le frecce a terra
    this.routeIn = 0;
  }

  badge(f) {
    return levelOf(f);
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
    this.drawStats(s);
    if (!s.playing) return;
    this.vehiclePop = Math.max(0, this.vehiclePop - dt * 0.8);
    this.drawGoal(s);
    if (s.me.waiting > 0) this.drawWaiting(s.me);
    if (s.me.boss) this.drawVehicle(s.me);
    else if (s.me.ticket) this.drawTicket(dt, s);
  }

  // Il castello è attaccato: bordo rosso che lampeggia (due volte al secondo) finché dura.
  drawVignette(dt, s) {
    super.drawVignette(dt, s);
    const on = s.playing && s.match.teams[s.me.team].raid;
    this.alert = Math.max(0, Math.min(1, (this.alert ?? 0) + (on ? dt * 4 : -dt * 2)));
    if (!this.alert) return;
    const { c, stage: { W, H } } = this;
    const a = this.alert * (0.35 + 0.65 * (0.5 + Math.sin(this.time * Math.PI * 4) * 0.5));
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

  // Nella schermata iniziale sono tutti insieme nella piazza: i nomi coprirebbero il titolo.
  drawFighter(f, s) {
    if (!s.hideTop) super.drawFighter(f, s);
  }

  // Le barre delle strutture e le frecce a terra vanno sotto a comandi e scritte: si disegnano prima dei danni.
  drawNumbers(dt, s) {
    if (s.playing && s.me.ticket && s.me.alive && !s.me.boss) this.drawRoute(dt, s);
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

  // Eliminazioni e torri rimaste delle due squadre, il tempo, e sotto le facce.
  drawTop({ match, faces }) {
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
    for (const f of match.fighters) this.drawMember(f, faces.get(f), x + (f.team ? 2 + f.slot * TILE : -2 - (f.slot + 1) * TILE), y + 15);
  }

  // Un giocatore in alto: faccia e livello; eliminato è grigio, col conto dei secondi che gli mancano; su un veicolo
  // ha il bordo dorato.
  drawMember(f, img, x, y) {
    const { c } = this;
    const w = TILE - 2;
    c.fillStyle = f.alive ? TEAM_COLORS[f.team] : 'rgba(26, 28, 44, 0.85)';
    c.fillRect(x, y, w, 26);
    if (img) {
      const h = Math.min(26, img.height);
      c.globalAlpha = f.alive ? 1 : 0.3;
      c.drawImage(img, 0, 0, Math.min(w, img.width), h, x + Math.max(0, Math.round((w - img.width) / 2)), y + 26 - h, Math.min(w, img.width), h);
      c.globalAlpha = 1;
    }
    if (!f.alive) this.text(String(Math.ceil(Math.max(0, f.waiting))), x + w / 2, y + 14, { size: 16, color: '#ff9aa4' });
    if (f.boss) {
      c.lineWidth = 2;
      c.strokeStyle = COLORS.gold;
      c.strokeRect(x + 1, y + 1, w - 2, 24);
    }
    c.fillStyle = COLORS.ink;
    c.fillRect(x, y + 26, w, 11);
    this.text(`LV${levelOf(f)}`, x + w / 2 + 0.5, y + 32, { color: f.alive ? COLORS.white : COLORS.mist, outline: 0 });
  }

  // I propri numeri, in alto a destra (gli avvisi delle eliminazioni stanno sotto: feedY): faccia di Ayo ed
  // eliminazioni / assist / morti, queste in rosso. La riga sotto si riempie fino al prossimo veicolo.
  drawStats({ me, faces }) {
    const { c, stage } = this;
    const parts = [[String(me.kills), COLORS.white], ['/', COLORS.mist], [String(me.assists), COLORS.white], ['/', COLORS.mist], [String(me.deaths), '#ff5a66']];
    const size = 8; // il font è largo quanto è alto
    const gap = 5;
    const wide = parts.reduce((n, [t]) => n + t.length * size + gap, -gap);
    const w = 32 + wide + 8;
    const x = Math.round(stage.W - Math.max(stage.safe.right, 12) - w);
    const y = Math.max(stage.safe.top, 6) + 1;
    c.fillStyle = PANEL;
    c.fillRect(x, y, w, 26);
    this.face(faces.get(me), x + 16, y + 12);
    let at = x + 32;
    for (const [t, color] of parts) {
      this.text(t, at, y + 12, { size, align: 'left', color, outline: 0 });
      at += t.length * size + gap;
    }
    const full = me.ticket || me.boss;
    const step = w / VEHICLE_KILLS;
    for (let k = 0; k < VEHICLE_KILLS; k++) {
      c.fillStyle = full || k < me.streak ? GREEN : 'rgba(255, 255, 255, 0.18)';
      c.fillRect(x + k * step + (k ? 1 : 0), y + 23, step - (k ? 1 : 0), 3);
    }
  }

  // Mappa piccola in alto a sinistra, accanto alla pausa.
  drawMap({ match, me }) {
    const { c, stage } = this;
    const k = Math.min(1.85, (stage.H * 0.38) / N);
    const x0 = Math.max(stage.safe.left, 12) + 54 - FIELD.x0 * k;
    const y0 = Math.max(stage.safe.top, 8);
    const w = (FIELD.x1 - FIELD.x0) * k;
    const px = (x) => x0 + x * k;
    const pz = (z) => y0 + z * k;
    c.fillStyle = 'rgba(26, 28, 44, 0.72)';
    c.fillRect(px(FIELD.x0) - 3, y0 - 3, w + 6, N * k + 6);
    for (const team of [0, 1]) {
      c.globalAlpha = 0.22;
      c.fillStyle = TEAM_COLORS[team];
      c.fillRect(px(FIELD.x0), team ? y0 : pz(N / 2), w, (N / 2) * k);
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
    if (me.ticket) {
      const pad = match.map.garages[me.team];
      this.circle(px(pad.x), pz(pad.z), 4.5 + Math.sin(this.time * 8) * 1.8, GREEN, COLORS.ink, 1.5);
    }
    for (const f of match.fighters) {
      if (!f.alive || f === me) continue;
      // gli avversari solo se qualcuno della squadra li vede da vicino
      if (f.team !== me.team && !match.fighters.some((o) => o.alive && o.team === me.team && Math.hypot(o.x - f.x, o.z - f.z) < 11 && match.canSee(o, f))) continue;
      this.circle(px(f.x), pz(f.z), f.boss ? 3.5 : 2.3, SOFT[f.team]);
    }
    this.circle(px(me.x), pz(me.z), 3.2, COLORS.white, COLORS.ink, 1.5);
  }

  // Freccia sul bordo: Ayo è il jolly, e la freccia gli dice dove serve (Coach.call in teamBots.js). Dorata verso la torre da
  // attaccare, azzurra verso una torre della sua squadra da difendere, rossa verso il proprio castello se è attaccato.
  drawGoal({ match, me, arena }) {
    // le scritte grandi hanno la precedenza; con un veicolo da ritirare ci sono il cartello e le frecce a terra
    const { raid } = match.teams[me.team];
    if (!me.alive || (!raid && (me.ticket || this.messages.length))) return;
    const { s: to, defend } = raid ? { s: match.core(me.team), defend: true } : match.coaches[me.team].call(me);
    if (!to) return;
    const { edge, arrow } = SurvivalHud.prototype;
    const at = edge.call(this, arena.project(to.x, 1, to.z));
    if (!at) return;
    const color = raid ? '#ff6a75' : defend ? SOFT[0] : COLORS.gold;
    arrow.call(this, at, color, 13 + Math.sin(this.time * 6) * 1.5);
    const label = raid ? 'DIFENDI!' : defend ? 'SERVE AIUTO' : to.name.toUpperCase();
    const half = textWidth(label, 8) / 2;
    const x = Math.max(half + 12, Math.min(this.stage.W - half - 12, at.x - Math.cos(at.a) * (half + 18)));
    this.text(label, x, at.y - Math.sin(at.a) * 24, { color });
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

  // C'è un veicolo da ritirare: un cartello verde che pulsa in basso, tra i comandi, finché non ci si sale.
  drawTicket(dt, { match, me }) {
    const { c, stage } = this;
    const x = Math.round((stage.moveHome.x + stage.superHome.x) / 2);
    const y = stage.H - Math.max(stage.safe.bottom, 10) - 26;
    const free = match.freeVehicles().length > 0;
    const beat = free ? 0.5 + Math.sin(this.time * 7) * 0.5 : 0;
    const pad = match.map.garages[me.team];
    const steps = Math.ceil(Math.hypot(pad.x - me.x, pad.z - me.z));
    const [title, sub] = !free ? ['VEICOLI OCCUPATI', 'Aspetta il prossimo']
      : me.waiting > 0 ? ['VEICOLO PRONTO', 'Prendilo appena rientri'] : ['VEICOLO PRONTO', `Piattaforma a ${steps} passi`];
    const w = Math.min(286, stage.superHome.x - stage.moveHome.x - 86);
    c.save();
    c.translate(x, y);
    c.scale(1 + beat * 0.03 + this.vehiclePop * 0.35, 1 + beat * 0.03 + this.vehiclePop * 0.35);
    c.fillStyle = COLORS.ink;
    c.fillRect(-w / 2 - 3, -23, w + 6, 46);
    c.fillStyle = free ? (beat > 0.5 ? '#2fae57' : '#23904a') : '#4a5570';
    c.fillRect(-w / 2, -20, w, 40);
    c.lineWidth = 2;
    c.strokeStyle = free ? `rgba(255, 255, 255, ${0.35 + beat * 0.6})` : 'rgba(255, 255, 255, 0.25)';
    c.strokeRect(-w / 2 + 2, -18, w - 4, 36);
    this.gear(-w / 2 + 22, 0, free ? this.time * 2 : 0);
    this.text(title, 18, -6, { size: textWidth(title, 16) < w - 46 ? 16 : 8, outline: 4 });
    this.text(sub, 18, 11, { outline: 0 });
    c.restore();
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

  // Frecce verdi a terra che scorrono da Ayo verso la piattaforma, lungo la strada vera (attorno ai muri).
  drawRoute(dt, { match, me, arena }) {
    if (!match.freeVehicles().length) return;
    this.routeIn -= dt;
    if (this.routeIn <= 0) {
      this.routeIn = 0.25;
      this.route = match.route(me, match.map.garages[me.team]);
    }
    const { c } = this;
    let gap = 1.3 + ((this.time * 2.4) % 1.5); // passo delle frecce, che avanza
    let [x, z] = [me.x, me.z];
    let far = 0;
    for (const p of this.route) {
      const d = Math.hypot(p.x - x, p.z - z);
      while (gap <= far + d && gap < 13) {
        const u = (gap - far) / d;
        const at = arena.project(x + (p.x - x) * u, 0.05, z + (p.z - z) * u);
        const next = arena.project(x + (p.x - x) * u + (p.x - x) / d * 0.3, 0.05, z + (p.z - z) * u + (p.z - z) / d * 0.3);
        c.save();
        c.translate(at.x, at.y);
        c.rotate(Math.atan2(next.y - at.y, next.x - at.x));
        c.globalAlpha = Math.min(1, (13 - gap) / 4);
        c.beginPath();
        c.moveTo(-7, -10);
        c.lineTo(5, 0);
        c.lineTo(-7, 10);
        c.lineCap = c.lineJoin = 'round';
        c.lineWidth = 10;
        c.strokeStyle = COLORS.ink;
        c.stroke();
        c.lineWidth = 6;
        c.strokeStyle = GREEN;
        c.stroke();
        c.restore();
        gap += 1.5;
      }
      far += d;
      [x, z] = [p.x, p.z];
    }
  }
}
