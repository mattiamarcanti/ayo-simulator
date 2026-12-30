// Battaglia a Squadre: lo schermetto in alto a destra (idea dell'autore). Mentre Ayo è altrove, fa vedere dal vivo i compagni
// che stanno attaccando una torre o il castello degli avversari, con la vita che resta a quella struttura. Fa vedere anche torri,
// cannoni e Palazzo della sua squadra quando li colpiscono gli avversari (richiesta dell'autore): il Palazzo viene prima di tutto,
// poi le altre strutture da difendere, poi gli attacchi dei compagni.
// - TeamWatch sceglie cosa mostrare (`s`), lo apre e lo chiude (`open`, da 0 a 1) e lo disegna: la stessa scena 3D, con una
//   seconda telecamera, in un angolo della tela. Cornice, nome e barra li disegna teamHud.js (drawWatch).
// - Non compare se Ayo è già lì, o (ma non per le sue) sotto un'altra struttura avversaria.
// - Se il telefono fatica (arena.slow) la seconda ripresa non si fa: al suo posto ci sono le facce di chi attacca.
export const WATCH = { w: 138, h: 84 }; // misure della ripresa, in pixel della vista

const HERE = 13; // da qui Ayo la vede già da sé, o quasi
const RECENT = 2.5; // secondi dall'ultimo colpo perché conti come attaccata
const LINGER = 1.6; // resta aperto ancora un attimo dopo
const TILES = 9.6; // caselle inquadrate in altezza
const RANK = { core: 20, cannon: 10, tower: 10 }; // le strutture della propria squadra contano più di qualunque attacco dei compagni
const UP = 1; // un po' più in alto: le torri sono alte

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class TeamWatch {
  constructor(arena, match, me) {
    Object.assign(this, { arena, match, me });
    this.s = null;
    this.shown = []; // chi attacca
    this.open = 0;
    this.until = 0; // fino a quando resta aperto
    this.camera = new arena.THREE.PerspectiveCamera(30, WATCH.w / WATCH.h, 1, 120);
    this.look = { x: 0, z: 0 };
  }

  // È della squadra di Ayo?
  mine(s) {
    return s.team === this.me.team;
  }

  rank(s) {
    return this.mine(s) ? RANK[s.kind] : 0;
  }

  // Chi sta sotto una struttura che viene colpita adesso: i compagni, o gli avversari se è della squadra di Ayo.
  attackers(s) {
    const { match, me } = this;
    if (!s.isOpen || !s.alive || match.time - s.lastHit > RECENT) return [];
    return match.fighters.filter((f) => f !== me && f.team !== s.team && f.alive && match.inRing(f, s));
  }

  // Ayo sta già attaccando, o vede già quella struttura?
  busy(s) {
    const { match, me } = this;
    if (this.mine(s)) return dist(me, s) < HERE; // anche da eliminato: aspetta nella piazza, lì accanto
    if (!me.alive) return false;
    return dist(me, s) < HERE || match.structures.some((o) => o.team !== me.team && o.alive && o.isOpen && match.inRing(me, o));
  }

  update(dt, on) {
    const { match } = this;
    let best = null;
    let most = 0;
    if (on) {
      for (const s of match.structures) {
        const n = this.attackers(s).length;
        // si resta sulla stessa, se no salterebbe da una all'altra
        const score = n + (s === this.s ? 2 : 0) + this.rank(s);
        if (n && !this.busy(s) && score > most) [best, most] = [s, score];
      }
    }
    if (best && (best === this.s || match.time > this.until || !this.s || this.rank(best) > this.rank(this.s))) {
      if (best !== this.s) this.aim(best, 1);
      this.s = best;
      this.until = match.time + LINGER;
    }
    const show = on && this.s && match.time < this.until && !this.busy(this.s);
    this.open = Math.max(0, Math.min(1, this.open + (show ? dt * 5 : -dt * 5)));
    if (!this.open) {
      if (!show) this.s = null;
    } else {
      this.shown = this.s.alive ? this.attackers(this.s) : this.shown;
      this.aim(this.s, Math.min(1, dt * 3));
    }
    // personaggi e torri si disegnano anche qui (Arena.near)
    this.arena.also = this.s && !this.arena.slow ? this.look : null;
  }

  // La telecamera guarda tra la struttura e chi la attacca.
  aim(s, k) {
    const from = this.attackers(s);
    const mid = (key) => (from.length ? from.reduce((n, f) => n + f[key], 0) / from.length : s[key]);
    this.look.x += (s.x * 0.55 + mid('x') * 0.45 - this.look.x) * k;
    this.look.z += (s.z * 0.55 + mid('z') * 0.45 - UP - this.look.z) * k;
    this.arena.place(this.camera, this.look.x, this.look.z, TILES);
  }

  // Angolo in alto a sinistra della ripresa, nella vista: entra scorrendo da destra.
  place({ W, safe }) {
    const right = Math.max(safe.right, 12) + 3;
    const u = 1 - (1 - this.open) ** 2;
    return { x: Math.round(W - (WATCH.w + right) * u + (1 - u) * 6), y: Math.max(safe.top, 6) + 37 };
  }

  render(stage) {
    if (!this.open || !this.s || this.arena.slow) return;
    const { x, y } = this.place(stage);
    this.arena.renderInset(this.camera, x, y, WATCH.w, WATCH.h);
  }
}
