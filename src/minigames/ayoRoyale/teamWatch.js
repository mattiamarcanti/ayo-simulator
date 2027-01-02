// Battaglia a Squadre: gli schermetti in alto a destra (idea dell'autore). Ogni struttura attaccata mentre Ayo è altrove ha il suo:
// una piccola ripresa dal vivo, col nome e la vita che le resta. Più torri attaccate insieme = più schermetti insieme (richiesta
// dell'autore), al massimo MAX: uno è grande, di più sono più piccoli (`slots`). Valgono per torri, cannoni e Palazzo degli
// avversari (li attaccano i compagni) e della squadra di Ayo (li attaccano gli avversari); se sono troppi, viene prima il Palazzo
// di Ayo, poi le altre strutture sue, poi quelle degli avversari con più compagni attorno.
// - TeamWatch sceglie cosa mostrare (`views`), li apre e li chiude (`open`, da 0 a 1) e li disegna: la stessa scena 3D vista da
//   un'altra telecamera. Cornice, nome e barra li disegna teamHud.js (drawWatch).
// - Per non pesare sul telefono a ogni fotogramma se ne riprende uno solo, a turno (`render`): gli altri tengono l'ultima immagine.
// - Non compare quella accanto a cui c'è già Ayo.
// - Se il telefono fatica (arena.slow) le riprese non si fanno: al loro posto ci sono le facce di chi attacca.
export const MAX = 3; // schermetti insieme: di più coprirebbero i comandi

const BIG = { w: 150, h: 84, band: 21 }; // quando è uno solo; `band` = la striscia sotto, col nome e la vita
const BAND = 28; // quando sono di più: il nome va su due righe
const GAP = 8;
const SMALL = [82, 120]; // larghezza quando sono di più, secondo lo schermo
const HERE = 13; // da qui Ayo la vede già da sé, o quasi
const RECENT = 2.5; // secondi dall'ultimo colpo perché conti come attaccata
const LINGER = 1.6; // resta aperto ancora un attimo dopo
const TILES = 9.6; // caselle inquadrate in altezza
const RANK = { core: 20, cannon: 10, tower: 10 }; // le strutture della propria squadra contano più di qualunque attacco dei compagni
const UP = 1; // un po' più in alto: le torri sono alte

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class TeamWatch {
  constructor(arena, match, me, stage) {
    Object.assign(this, { arena, match, me, stage });
    this.views = []; // { s, open, until, show, slot, rect, shown, look, camera, shot }, in ordine di apertura
    this.turn = 0;
  }

  // È della squadra di Ayo?
  mine(s) {
    return s.team === this.me.team;
  }

  rank(s) {
    return (this.mine(s) ? RANK[s.kind] : 0) + this.attackers(s).length;
  }

  // Chi sta sotto una struttura che viene colpita adesso: i compagni, o gli avversari se è della squadra di Ayo.
  attackers(s) {
    const { match, me } = this;
    if (!s.isOpen || !s.alive || match.time - s.lastHit > RECENT) return [];
    return match.fighters.filter((f) => f !== me && f.team !== s.team && f.alive && match.inRing(f, s));
  }

  // Ayo vede già quella struttura? Da eliminato aspetta nella piazza, accanto alle sue.
  busy(s) {
    return (this.me.alive || this.mine(s)) && dist(this.me, s) < HERE;
  }

  update(dt, on) {
    const { match, arena } = this;
    const hit = on ? match.structures.filter((s) => !this.busy(s) && this.attackers(s).length) : [];
    for (const s of hit.sort((a, b) => this.rank(b) - this.rank(a))) {
      let v = this.views.find((o) => o.s === s);
      if (!v?.show) {
        // nuovo, o uno che si stava chiudendo: gli serve un posto
        const used = this.views.filter((o) => o.show);
        if (used.length >= MAX) {
          // tutti occupati: una struttura della propria squadra manda via quella che conta meno
          const last = used.reduce((a, b) => (this.rank(b.s) < this.rank(a.s) ? b : a));
          if (!this.mine(s) || this.rank(last.s) >= RANK[s.kind]) continue;
          last.until = 0;
          last.show = false;
        }
        v ??= this.add(s);
        v.show = true;
      }
      v.until = match.time + LINGER;
    }
    for (const v of this.views) v.show &&= on && match.time < v.until && !this.busy(v.s);
    const shown = this.views.filter((v) => v.show);
    const slots = this.slots(shown.length);
    shown.forEach((v, i) => {
      v.slot = i;
      v.goal = slots[i];
    });
    for (const v of this.views) {
      v.open = clamp(v.open + (v.show ? dt * 5 : -dt * 5), 0, 1);
      // il primo arriva subito al suo posto, poi si sposta e si rimpicciolisce piano
      const k = v.rect ? Math.min(1, dt * 10) : 1;
      v.rect ??= { ...v.goal };
      for (const key of ['x', 'y', 'w', 'h', 'band']) v.rect[key] += (v.goal[key] - v.rect[key]) * k;
      if (v.s.alive) v.shown = this.attackers(v.s);
      this.aim(v, Math.min(1, dt * 3));
    }
    for (const v of this.views) if (!v.open && !v.show) v.shot?.dispose();
    this.views = this.views.filter((v) => v.open || v.show);
    // personaggi e torri si disegnano anche per loro (Arena.near)
    arena.also = arena.slow ? [] : this.views.map((v) => v.look);
  }

  add(s) {
    const camera = new this.arena.THREE.PerspectiveCamera(30, BIG.w / BIG.h, 1, 120);
    const v = { s, open: 0, until: 0, show: true, slot: 0, rect: null, goal: null, shown: [], look: { x: 0, z: 0 }, camera, shot: null };
    this.aim(v, 1);
    this.views.push(v);
    return v;
  }

  // Posti e misure degli schermetti, in pixel della vista, secondo quanti sono: il primo in alto a destra, il secondo accanto, il
  // terzo sotto al secondo. Stanno tra le facce delle squadre e i pulsanti (veicolo e BASE), anche sugli schermi piccoli.
  slots(n) {
    const { W, safe, swapTop } = this.stage;
    const right = W - Math.max(safe.right, 12) - 3;
    const y = Math.max(safe.top, 6) + 37;
    if (n < 2) return [{ x: right - BIG.w, y, ...BIG }];
    const w = clamp(Math.floor((right - (W / 2 + 148) - GAP) / 2), ...SMALL);
    let h = Math.round(w * 0.6);
    if (n > 2) h = clamp(Math.floor((swapTop - y - GAP) / 2) - BAND, 34, h);
    const size = { w, h, band: BAND };
    const x = right - w * 2 - GAP;
    // sotto al primo ci sono gli avvisi delle eliminazioni, larghi 104
    return [{ x: right - w, y, ...size }, { x, y, ...size }, { x: Math.min(x, right - 109 - w), y: y + h + BAND + GAP, ...size }];
  }

  // La telecamera guarda tra la struttura e chi la attacca.
  aim(v, k) {
    const { s, look, camera } = v;
    const from = this.attackers(s);
    const mid = (key) => (from.length ? from.reduce((n, f) => n + f[key], 0) / from.length : s[key]);
    look.x += (s.x * 0.55 + mid('x') * 0.45 - look.x) * k;
    look.z += (s.z * 0.55 + mid('z') * 0.45 - UP - look.z) * k;
    this.arena.place(camera, look.x, look.z, TILES);
  }

  // Dove si disegna adesso: entra scorrendo da destra.
  place({ rect, open }) {
    const u = 1 - (1 - open) ** 2;
    const [x, y, w, h, band] = ['x', 'y', 'w', 'h', 'band'].map((key) => Math.round(rect[key]));
    return { x: Math.round(x + (1 - u) * (this.stage.W + 6 - x)), y, w, h, band };
  }

  // Quanto posto prende quello in alto a destra, sopra agli avvisi delle eliminazioni.
  get room() {
    return Math.max(0, ...this.views.filter((v) => !v.slot).map((v) => v.open * (v.rect.h + v.rect.band + 5)));
  }

  // Prima della ripresa principale: una sola ripresa nuova, di chi non ne ha ancora o a turno.
  shoot() {
    const { views, arena } = this;
    if (!views.length || arena.slow) return;
    const v = views.find((o) => !o.shot) ?? views[this.turn++ % views.length];
    v.shot = arena.shootInset(v.camera, v.goal.w, v.goal.h, BIG, v.shot);
  }

  // A fine partita: le immagini occupano memoria del telefono.
  destroy() {
    for (const v of this.views) v.shot?.dispose();
    this.views = [];
  }

  // Dopo la ripresa principale: le immagini al loro posto.
  render() {
    if (this.arena.slow) return;
    for (const v of this.views) {
      if (!v.shot) continue;
      const { x, y, w, h } = this.place(v);
      this.arena.drawInset(v.shot, x, y, w, h);
    }
  }
}
