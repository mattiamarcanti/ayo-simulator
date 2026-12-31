// Battaglia a Squadre: le scritte in più rispetto a hud.js. Punteggio delle squadre con le torri rimaste, tempo, vita di
// torri e castello, mappa piccola, freccia verso l'obiettivo, attesa nella piazza, veicolo. Sotto al punteggio le facce
// delle due squadre: chi è vivo, chi è eliminato (e tra quanto torna) e il livello. In alto a destra i propri numeri.
import { COLORS } from '../../config.js';
import { tr } from '../../i18n.js';
import { textWidth } from '../../ui/text.js';
import { Hud } from './hud.js';
import { SurvivalHud } from './survivalHud.js';
import { FIELD, N } from './teamMap.js';
import { TEAM_COLORS } from './teamView.js';
import { WATCH } from './teamWatch.js';
import { HOME_R, SWAP_R } from './stage.js';
import { ASSAULT, RECALL, VEHICLE_CALL, VEHICLE_KILLS, VEHICLE_TIME, levelOf } from './teams.js';

const SOFT = ['#8fbcff', '#ff9aa4'];
const PANEL = 'rgba(26, 28, 44, 0.75)';
const GREEN = '#6af08a';
const TILE = 28; // una faccia in alto
const OWN = { tower: 'LA TUA TORRE', cannon: 'IL TUO CANNONE', core: 'IL TUO PALAZZO' };
const BLUE = '#7fc4ff';

export class TeamHud extends Hud {
  constructor(stage) {
    super(stage);
    this.bossTop = false;
    this.messageY = 94; // sotto alle facce delle squadre
    this.edgeY = 92; // le frecce sul bordo, anche loro sotto alle facce
    this.feedY = 32; // gli avvisi delle eliminazioni, sotto ai propri numeri
    this.watch = null; // lo schermetto dei compagni che attaccano (teamWatch.js)
    this.vehiclePop = 0; // lampo quando si ottiene un veicolo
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
    // gli avvisi delle eliminazioni fanno posto allo schermetto
    this.feedY = 32 + (this.watch?.open ?? 0) * (WATCH.h + 26);
    if (this.watch?.open && this.feed.length > 2) this.feed.shift(); // sotto lo schermetto c'è posto per due
    super.draw(dt, s);
    if (s.hideTop) return;
    this.drawWatch(s);
    this.drawMap(s);
    this.drawStats(s);
    if (!s.playing) return;
    this.vehiclePop = Math.max(0, this.vehiclePop - dt * 0.8);
    this.drawGoal(s);
    if (s.me.waiting > 0) this.drawWaiting(s.me);
    this.drawHome(s);
    if (s.me.boss) this.drawVehicle(s.me);
    else if (s.me.ticket && s.me.alive) this.drawCall(s);
  }

  // Bordo rosso: lampeggia due volte al secondo finché il castello è attaccato; più leggero e più lento già quando
  // gli avversari si avvicinano al castello scoperto (richiesta dell'autore).
  drawVignette(dt, s) {
    super.drawVignette(dt, s);
    const { raid, near } = s.match.teams[s.me.team];
    const on = s.playing && (raid || near);
    if (on) this.alarm = raid ? 1 : 0;
    this.alert = Math.max(0, Math.min(1, (this.alert ?? 0) + (on ? dt * 4 : -dt * 2)));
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

  // Nella schermata iniziale sono tutti insieme nella piazza: i nomi coprirebbero il titolo.
  drawFighter(f, s) {
    if (!s.hideTop) super.drawFighter(f, s);
  }

  // Le barre delle strutture vanno sotto a comandi e scritte: si disegnano prima dei danni.
  drawNumbers(dt, s) {
    if (!s.hideTop) for (const v of s.world.views) if (v.s.alive && v.group.visible && Math.abs(v.s.z - s.arena.look.z) < 17) this.drawStructure(v, s);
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

  // Eliminazioni e torri rimaste delle due squadre (o la vita del Palazzo, finite le torri), il tempo, e sotto le facce.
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
      if (!left) {
        this.drawCore(match, team, x, y);
        continue;
      }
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

  // La vita rimasta al Palazzo di una squadra che ha perso tutte le torri, al posto delle loro iconcine (richiesta
  // dell'autore): si svuota verso il tempo, e il bordo lampeggia finché lo colpiscono.
  drawCore(match, team, x, y) {
    const { c } = this;
    const s = match.core(team);
    const w = 76;
    const h = 16;
    const left = Math.round(team ? x + 25 : x - 25 - w);
    const full = Math.round(w * Math.max(0, s.hp / s.maxHp));
    c.fillStyle = match.time - s.lastHit < 1 && Math.sin(this.time * 16) > 0 ? COLORS.white : COLORS.ink;
    c.fillRect(left - 2, y - h / 2 - 2, w + 4, h + 4);
    c.fillStyle = '#33374f';
    c.fillRect(left, y - h / 2, w, h);
    c.fillStyle = TEAM_COLORS[team];
    c.fillRect(team ? left : left + w - full, y - h / 2, full, h);
    // un piccolo castello, dal lato di fuori
    const px = team ? left + w - 14 : left + 3;
    c.fillStyle = COLORS.white;
    c.fillRect(px, y - 2, 11, 7);
    for (const d of [0, 4, 8]) c.fillRect(px + d, y - 5, 3, 3);
    c.fillStyle = COLORS.ink;
    c.fillRect(px + 4, y + 1, 3, 4);
    this.text(Math.ceil(s.hp).toLocaleString('it-IT', { useGrouping: 'always' }), team ? left + 30.5 : left + w - 30.5, y + 1);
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
    const level = tr(`LV${levelOf(f)}`);
    // con due cifre non ci sta: solo il numero
    this.text(textWidth(level, 8) > w ? String(levelOf(f)) : level, x + w / 2 + 0.5, y + 32, { color: f.alive ? COLORS.white : COLORS.mist, outline: 0 });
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
    for (const f of match.fighters) {
      if (!f.alive || f === me) continue;
      // gli avversari nella metà campo di Ayo si vedono sempre, anche nei cespugli (richiesta dell'autore); di là solo se
      // qualcuno della squadra li vede da vicino
      const home = me.team ? f.z < N / 2 : f.z > N / 2;
      if (f.team !== me.team && !home && !match.fighters.some((o) => o.alive && o.team === me.team && Math.hypot(o.x - f.x, o.z - f.z) < 11 && match.canSee(o, f))) continue;
      if (home && f.team !== me.team) this.circle(px(f.x), pz(f.z), f.boss ? 4 : 3, '#ff4d5e', COLORS.white, 1);
      else this.circle(px(f.x), pz(f.z), f.boss ? 3.5 : 2.3, SOFT[f.team]);
    }
    this.circle(px(me.x), pz(me.z), 3.2, COLORS.white, COLORS.ink, 1.5);
  }

  // Freccia sul bordo: Ayo è il jolly, e la freccia gli dice dove serve (Coach.call in teamBots.js). Dorata verso la torre da
  // attaccare, azzurra verso una torre della sua squadra da difendere, rossa verso il proprio castello se è attaccato o se stanno
  // arrivando.
  drawGoal({ match, me, arena }) {
    // le scritte grandi hanno la precedenza
    const { raid, near } = match.teams[me.team];
    const alarm = raid || near;
    if (!me.alive || (!raid && this.messages.length)) return;
    const { s: to, defend } = alarm ? { s: match.core(me.team), defend: true } : match.coaches[me.team].call(me);
    if (!to) return;
    const { edge, arrow } = SurvivalHud.prototype;
    const at = edge.call(this, arena.project(to.x, 1, to.z));
    if (!at) return;
    const color = alarm ? '#ff6a75' : defend ? SOFT[0] : COLORS.gold;
    arrow.call(this, at, color, 13 + Math.sin(this.time * 6) * 1.5);
    const label = raid ? 'DIFENDI!' : near ? 'ARRIVANO!' : defend ? 'SERVE AIUTO' : to.name.toUpperCase();
    const half = textWidth(label, 8) / 2;
    const x = Math.max(half + 12, Math.min(this.stage.W - half - 12, at.x - Math.cos(at.a) * (half + 18)));
    this.text(label, x, at.y - Math.sin(at.a) * 24, { color });
  }

  // Lo schermetto dei compagni che attaccano, o di una struttura della propria squadra attaccata (cornice rossa): cornice, nome della struttura e
  // vita che le resta. L'immagine è sotto, nella tela del 3D; se il telefono fatica ci sono le facce di chi attacca.
  drawWatch({ arena, faces, playing }) {
    const { c, stage, watch } = this;
    if (!playing || !watch?.open || !watch.s) return;
    const { s, shown } = watch;
    const mine = watch.mine(s);
    const { x, y } = watch.place(stage);
    const { w, h } = WATCH;
    if (arena.slow) {
      c.fillStyle = PANEL;
      c.fillRect(x, y, w, h);
      const step = Math.min(32, (w - 8) / shown.length);
      shown.forEach((f, i) => this.face(faces.get(f), x + w / 2 + (i - (shown.length - 1) / 2) * step, y + h / 2));
    }
    c.fillStyle = COLORS.ink;
    c.fillRect(x, y + h, w, 21);
    c.lineWidth = 3;
    c.strokeStyle = COLORS.ink;
    c.strokeRect(x - 2.5, y - 2.5, w + 5, h + 25);
    c.lineWidth = 2;
    c.strokeStyle = TEAM_COLORS[mine ? 1 : 0];
    c.strokeRect(x - 1, y - 1, w + 2, h + 22);
    const name = mine ? OWN[s.kind] : s.name.toUpperCase();
    this.text(s.alive ? name : s.kind === 'tower' ? 'DISTRUTTA!' : 'DISTRUTTO!', x + w / 2, y + h + 6, { color: s.alive || mine ? SOFT[1] : COLORS.gold, outline: 0 });
    this.bar(x + 6, y + h + 13, w - 12, 4, s.hp / s.maxHp, TEAM_COLORS[s.team]);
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

  // Pulsante verde per chiamare il veicolo (swapHome di stage.js), da dove si è. Mentre si monta: i secondi che mancano, qui e
  // in una barra in basso.
  drawCall({ match, me }) {
    const { c, stage } = this;
    const { x, y } = stage.swapHome;
    const { calling } = me;
    if (calling) {
      const u = calling.time / VEHICLE_CALL;
      const left = String(Math.ceil(VEHICLE_CALL - calling.time));
      this.circle(x, y, SWAP_R, '#1c5e35', 'rgba(26, 28, 44, 0.85)', 6);
      c.beginPath();
      c.arc(x, y, SWAP_R, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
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
      c.arc(x, y, SWAP_R + 3 + wave * 20, 0, Math.PI * 2);
      c.lineWidth = 4;
      c.strokeStyle = GREEN;
      c.stroke();
      c.globalAlpha = 1;
    }
    const R = SWAP_R * (1 + beat * 0.06 + this.vehiclePop * 0.4);
    this.circle(x, y, R, free ? (beat > 0.5 ? '#2fae57' : '#23904a') : '#4a5570', 'rgba(26, 28, 44, 0.85)', 6);
    c.beginPath();
    c.arc(x, y, R - 1, 0, Math.PI * 2);
    c.lineWidth = 2;
    c.strokeStyle = free ? 'rgba(255, 255, 255, 0.85)' : 'rgba(255, 255, 255, 0.25)';
    c.stroke();
    this.gear(x, y, free ? this.time * 2 : 0);
    this.text(free ? 'VEICOLO' : 'IN USO', x, y + R + 9, { color: free ? GREEN : COLORS.mist });
  }

  // Pulsantino per tornare alla base (homeButton di stage.js). Con poca vita lampeggia. Mentre si torna: i secondi che mancano, qui
  // e in una barra in basso. Nella piazza, finché la vita sale, lo dice.
  drawHome({ match, me }) {
    const { c, stage } = this;
    const { x, y } = stage.homeButton;
    const mid = stage.W / 2;
    const low = stage.H - Math.max(stage.safe.bottom, 10) - 14;
    if (me.alive && match.inBase(me)) {
      if (!me.boss && !me.calling && me.hp < me.maxHp && me.calm > 1) this.text('RECUPERI VITA...', mid, low, { color: GREEN, alpha: 0.7 + Math.sin(this.time * 6) * 0.3 });
      return;
    }
    if (me.recall) {
      const u = me.recall.time / RECALL;
      const left = String(Math.ceil(RECALL - me.recall.time));
      this.circle(x, y, HOME_R + 2, '#1d3f73', 'rgba(26, 28, 44, 0.85)', 5);
      c.beginPath();
      c.arc(x, y, HOME_R + 2, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2);
      c.lineWidth = 4;
      c.strokeStyle = BLUE;
      c.stroke();
      this.text(left, x, y + 1, { size: 16, outline: 4 });
      this.text(`TORNI ALLA BASE ${left}`, mid, low - 11, { color: BLUE });
      this.bar(Math.round(mid - 75), low, 150, 7, u, BLUE);
      return;
    }
    if (!match.canRecall(me)) return;
    const hurt = me.hp < me.maxHp * 0.4;
    const beat = hurt ? 0.5 + Math.sin(this.time * 7) * 0.5 : 0;
    const R = HOME_R * (1 + beat * 0.08);
    this.circle(x, y, R, hurt ? (beat > 0.5 ? '#3f8cff' : '#2c68c4') : 'rgba(51, 72, 112, 0.85)', 'rgba(26, 28, 44, 0.8)', 4);
    // la casetta
    c.fillStyle = COLORS.white;
    c.beginPath();
    c.moveTo(x - 11, y);
    c.lineTo(x, y - 10);
    c.lineTo(x + 11, y);
    c.closePath();
    c.fill();
    c.fillRect(x - 7, y - 1, 14, 9);
    c.fillStyle = '#2c4a80';
    c.fillRect(x - 2, y + 2, 4, 6);
    this.text('BASE', x, y + R + 8, { color: hurt ? BLUE : COLORS.mist });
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
}
