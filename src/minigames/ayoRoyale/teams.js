// Ayo Battle, Battaglia a Squadre: le regole (senza grafica, come match.js). Cinque contro cinque: squadra 0 = Ayo, in basso;
// squadra 1 = gli avversari, in alto. Vince chi distrugge il Palazzo nel castello degli altri (teamMap.js).
//
// - Torri e cannoni (structures) sono bersagli come i personaggi (Match.targets), ma si possono colpire solo quando sono
//   "aperti" (isOpen): le prime due torri subito, le altre quando ne cade una della coppia davanti, il castello quando
//   sono cadute tutte e sei.
// - Le torri fanno danno di continuo a tutti gli avversari nel loro cerchio (ZAP; richiesta dell'autore, come in League of
//   Legends): più tempo si resta dentro più male fanno (`heat`: da quanti secondi). Uscendo si raffredda in fretta. Il danno è
//   una parte della vita massima, così le torri contano a qualunque livello. I cannoni del castello lanciano invece palle
//   che cadono dov'è il cerchio a terra.
// - Il cerchio di una struttura (`range`) vale nei due sensi: da fuori non ti colpisce e non la colpisci (`far` in
//   shielded). Prima si abbattevano quasi sempre da lontano, senza rischiare niente. Chi ha ancora il lucchetto non spara.
// - Castello attaccato (`raid` di teams): cannoni o Palazzo colpiti da poco, o avversari nella piazza.
//   Già prima, se avversari si avvicinano al castello scoperto (`near`), si avvisa (richiesta dell'autore).
// - Ruoli (LANES): due a nord-ovest, due a sud-est e il jolly che va dove serve (teamBots.js). Il jolly è Ayo.
// - Il vantaggio conta: l'assalto finale è graduale. Prima buttava giù tutto in pochi secondi e vinceva chi capitava.
// - Le barriere fermano solo gli avversari: ogni metà si apre quando cade la torre che ha davanti.
// - Qui la vita non torna da sola, ma tutti i colpi fanno meno male (HIT). Chi è eliminato aspetta nella piazza del suo
//   castello (`waiting`) e poi rientra. I Cubi Potenza restano anche dopo l'eliminazione.
// - Ogni VEHICLE_KILLS eliminazioni si ha diritto a un veicolo (`ticket`), uno di quelli dei boss: si chiama da dove si è
//   (callVehicle), si monta attorno a chi l'ha chiamato in VEHICLE_CALL secondi (`calling`) e dura VEHICLE_TIME. Ad Ayo, solo
//   a lui, chiamandolo la vita torna al massimo, e finché si monta fa danni ma non ne riceve (`shield`; richiesta dell'autore).
//   Gli altri, se vengono eliminati mentre aspettano, lo richiamano quando rientrano. Il veicolo ha la sua vita: se si rompe,
//   chi guida resta in piedi con la vita che aveva. Per Ayo i colpi del veicolo sono più facili da usare (EASY, assist;
//   richiesta dell'autore): quelli dei boss sono lenti apposta, perché là è lui che deve schivarli.
// - Ritorno alla base (richiesta dell'autore, come in League of Legends): startRecall, poi RECALL secondi fermi (`recall`) e si è
//   nella piazza. Muoversi, attaccare o essere colpiti lo interrompe. Nella piazza della propria squadra la vita torna da sola
//   (BASE_HEAL), ma non mentre si combatte (BASE_CALM): se no il castello non cadrebbe mai. Chi riparte corre per SPRINT secondi.
//   Tempi: là 8 secondi per tornare e partite di mezz'ora, qui tra 10 e 16 minuti; e 4 secondi è meno di qualunque eliminazione.
// - Assist: chi ha colpito un avversario negli ultimi ASSIST secondi prima che lo eliminasse un altro della squadra.
// - Livello (levelOf): 1 più i Cubi Potenza presi, fino a MAX_LEVEL. Fino al 9 ogni cubo vale come nella Sopravvivenza, poi la
//   metà (cubesValue). Al livello massimo non servono più: restano a terra per i compagni. Contano anche per la vita e i danni del veicolo.
// - Fase finale (`finale`): quando a una delle due squadre restano al massimo FINALE torri. Una coppia attacca e l'altra
//   difende (teamBots.js).
// - Da ASSAULT in poi torri e castelli si rompono un po' alla volta sempre più in fretta: niente fine a tempo, si vince solo
//   distruggendo il Palazzo, ma prima o poi uno dei due cade (richiesta dell'autore).
//   Da ALL_OUT (`allOut`) i personaggi del computer, di tutte e due le squadre, attaccano tutti e nessuno resta a difendere.
//
// Eventi in più rispetto a Match: finale, maxLevel, shielded, structHit, structDown, open, respawn, ticket, calling, callOff, mount, unmount,
// assault, allOut, raid, approach, recall, recallStop, home.
import { BOSSES } from './bosses.js';
import { T } from './map.js';
import { CUBE_DMG, CUBE_HP, Match, blastR } from './match.js';
import { Coach, TeamBrain } from './teamBots.js';

export const HIT = 0.22; // danni tra personaggi, rispetto alla Sopravvivenza
// Ayo guidato da chi gioca conta un po' di più degli altri: così si vince per merito suo (richiesta dell'autore).
export const PLAYER = { taken: 0.7, dealt: 1.4 };
const HIT_STRUCT = 0.55; // danni dei personaggi a torri e castello
export const MAX_LEVEL = 20;
const MAX_CUBES = MAX_LEVEL - 1;
const FULL_CUBES = 8; // i primi valgono interi, quelli dopo la metà
const cubesValue = (f) => Math.min(f.cubes, FULL_CUBES) + Math.max(0, f.cubes - FULL_CUBES) / 2;
export const FINALE = 2; // torri rimaste a una squadra quando comincia la fase finale
const FINALE_DAMAGE = 1.6; // da lì torri e castelli si rompono più in fretta: se no, con chi li difende, non finirebbe più
const ASSIST = 8;
export const levelOf = (f) => f.cubes + 1;
const STRUCT_CHARGE = 0.35; // quanto caricano la Super i colpi a torri e castello
export const VEHICLE_KILLS = 8;
export const VEHICLE_TIME = 30;
const VEHICLE_HP = 0.3; // vita del veicolo rispetto al boss della Doppia Sopravvivenza
const VEHICLE_DEALT = 0.8; // danni del veicolo ai personaggi e...
const VEHICLE_STRUCT = 0.5; // ...a torri e castello: serve a combattere, non a buttare giù tutto da solo
const VEHICLE_CHARGE = 14; // secondi per ricaricare la Super del veicolo senza colpire nessuno
const VEHICLE_LEVEL = 0.5; // quanto il livello di chi guida conta anche per i danni del veicolo
export const VEHICLE_CALL = 5; // secondi di attesa dopo averlo chiamato
export const RECALL = 4; // secondi fermi per tornare alla base
const RECALL_GRACE = 0.5; // all'inizio il movimento non lo interrompe: il pollice è ancora sul joystick
const BASE_HEAL = 0.2; // vita che torna al secondo nella propria piazza
const BASE_CALM = 2; // secondi senza combattere prima che cominci
const CASTLE_Z = 9; // righe della piazza, mura comprese
const SHIELD = 2.5; // secondi senza danni appena rientrati
const SPRINT = 6; // secondi di corsa veloce appena rientrati: il campo è lungo
const CRATE_BACK = 40; // secondi prima che una cassa rotta torni
export const ASSAULT = 300;
const ALL_OUT = 540;

// Torri: ogni quanto colpiscono (secondi) e quanta parte della vita massima tolgono al secondo: `first` appena entrati, `grow`
// in più per ogni secondo dentro, al massimo `most`. cool: quanti secondi si recuperano in un secondo fuori; wait: l'attimo
// per accorgersene; vehicle: quanto resistono i veicoli.
const ZAP = { range: 6.5, every: 0.5, first: 0.03, grow: 0.01, most: 0.14, cool: 2.5, wait: 0.35, vehicle: 1 };
const CANNON_SHOT = { type: 'lob', kind: 'cannonball', dmg: 480, range: 8, time: 0.95, area: 1.6, push: 4 };
const CORE_RANGE = 7.5; // da quanto vicino si colpisce il Palazzo: sempre a tiro dei cannoni
const RAID = 2.5; // secondi di allarme dopo l'ultimo colpo al castello
const NEAR = 10; // righe davanti alla piazza in cui un avversario conta come in arrivo
const RAID_AGAIN = 12; // e prima di ripetere la scritta
// Più indietro è la torre, più è robusta (line 0, 1, 2).
const STRUCTS = {
  tower: { name: 'Torre', hp: [10500, 11500, 12500], big: 0.75, armed: true, range: ZAP.range, every: ZAP.every },
  cannon: { name: 'Cannone', hp: 35000, big: 0.7, armed: true, range: CANNON_SHOT.range, shot: CANNON_SHOT, every: 2, muzzle: 1.5 },
  core: { name: 'Palazzo', hp: 300000, big: 1.7, range: CORE_RANGE },
};

// I colpi dei veicoli quando guida chi gioca: cadono prima, sono più larghi, precisi e veloci, e si ricaricano prima.
const EASY = { time: 0.55, area: 1.2, reach: 1.2, range: 1.1, scatter: 0.65, speed: 1.35, r: 1.3, jitter: 0.4 };
const EASY_RELOAD = 0.75;
const SNAP = 0.6; // quanto si può sbagliare la mira (radianti) o il punto (caselle): il colpo va lo stesso sul bersaglio
const SNAP_D = 2.6;
const easier = (spec) => Object.fromEntries(Object.entries(spec).map(([k, v]) => [k, v * (EASY[k] ?? 1) || v]));
const easyKit = (kit) => ({ ...kit, reload: kit.reload * EASY_RELOAD, attack: easier(kit.attack), super: easier(kit.super) });

// Ruoli: -1 la corsia a sinistra (nord-ovest), 1 quella a destra (sud-est), 0 jolly; nei testi i rossi hanno i
// nomi scambiati. Ayo è il primo della sua squadra, quindi il jolly è chi gioca.
export const LANES = [0, -1, -1, 1, 1];

export const respawnTime = (time) => Math.min(16, 5 + time / 30);

export class TeamMatch extends Match {
  // roster: i cinque di Ayo (il primo è Ayo), poi i cinque avversari.
  constructor(options) {
    super(options);
    const half = this.fighters.length / 2;
    this.botVsBot = this.botVsPlayer = 1;
    this.structures = this.map.buildings.map((b, i) => {
      const s = STRUCTS[b.kind];
      const hp = Array.isArray(s.hp) ? s.hp[b.line] : s.hp;
      return {
        ...b, ...s, structure: true, inside: new Map(), heat: new Map(), index: i, hp, maxHp: hp, alive: true, isOpen: false, wait: 0, target: null, lastHit: -99,
        // come i personaggi, per i colpi
        vx: 0, vz: 0, stun: 0, slow: 0, charge: 0, reveal: 0, calm: 0, cooldown: 0, attackTime: 9, inBush: false, kills: 0, damage: 0, dir: b.team ? Math.PI / 2 : -Math.PI / 2,
      };
    });
    this.all = [...this.fighters, ...this.structures];
    this.solid = new Map(); // casella -> struttura che la occupa
    for (const s of this.structures) this.cells(s, (k) => this.solid.set(k, s));
    this.barriers = this.map.barriers.map((b, index) => ({ ...b, index, open: false }));
    this.barrierGrid = new Map();
    for (const b of this.barriers) for (let x = b.x0; x < b.x1; x++) this.barrierGrid.set(b.z * this.size + x, b);
    this.teams = [0, 1].map((id) => ({ id, kills: 0, towers: 0, structures: 0, raid: false, raidTime: -99, near: false, nearTime: -99 }));
    this.assault = this.finale = this.allOut = false;
    this.coaches = [0, 1].map((team) => new Coach(this, team)); // chi sta in quale corsia e dove serve aiuto (teamBots.js)
    this.fighters.forEach((f, i) => {
      const team = i < half ? 0 : 1;
      Object.assign(f, { team, slot: i % half, lane: LANES[i % half], deaths: 0, assists: 0, hitters: new Map(), towers: 0, streak: 0, ticket: false, calling: null, recall: null, rested: false, waiting: 0, shield: 0, boss: null, vehicle: 0, saved: null });
      this.toPiazza(f);
      f.brain = f.isPlayer && !f.auto ? null : new TeamBrain(this, f);
    });
    this.refreshOpen(true);
  }

  // ------------------------------------------------------------------ cosa cambia rispetto alla Sopravvivenza

  brainFor() {
    return null; // si mettono nel costruttore, quando c'è tutto
  }

  foe(a, b) {
    return a.team !== b.team;
  }

  get targets() {
    return this.all;
  }

  get regen() {
    return 0;
  }

  cloudHurts() {
    return false;
  }

  updateZone() {}

  // I veicoli volanti passano sopra i muri, ma non oltre le barriere, le mura e il bordo.
  flies() {
    return false;
  }

  blocked(x, z, f = null) {
    const t = this.tile(x, z);
    if (t === T.KEEP) return true;
    const k = Math.floor(z) * this.size + Math.floor(x);
    const b = this.barrierGrid.get(k);
    if (b && !b.open && f && f.team !== b.team) return true;
    if (f?.flying) return false;
    return super.blocked(x, z) || Boolean(this.solid.get(k)?.alive);
  }

  canSee(a, b) {
    return b.structure ? b.alive && b.isOpen && this.inRing(a, b) : super.canSee(a, b);
  }

  inRing(f, s) {
    return Math.hypot(f.x - s.x, f.z - s.z) <= s.range;
  }

  power(f) {
    if (f.structure) return 1;
    return 1 + cubesValue(f) * CUBE_DMG * (f.boss ? VEHICLE_LEVEL : 1);
  }

  addCharge(f, dmg) {
    // i colpi fanno meno danni: la Super si carica come nelle altre modalità
    if (!f.structure) super.addCharge(f, (dmg / HIT) * (f.boss ? 1 : 0.85));
  }

  gainCube(f) {
    const before = cubesValue(f);
    f.cubes += 1;
    const more = (cubesValue(f) - before) * CUBE_HP;
    const who = f.boss ? f.saved : f; // sul veicolo la vita in più è di chi guida
    who.maxHp += more;
    who.hp += more;
    if (f.cubes === MAX_CUBES) this.on('maxLevel', { f });
  }

  // Al livello massimo un cubo non serve più: non lo si raccoglie, resta per gli altri.
  wantsCube(f) {
    return f.cubes < MAX_CUBES;
  }

  get pickers() {
    return super.pickers.filter((f) => this.wantsCube(f));
  }

  harm(by, f) {
    const dealt = by.isPlayer ? PLAYER.dealt : 1;
    if (f.structure) return HIT_STRUCT * dealt * (by.boss ? VEHICLE_STRUCT : 1);
    const mine = f.isPlayer ? PLAYER.taken : 1;
    return by.structure ? mine : HIT * mine * dealt * (by.boss ? VEHICLE_DEALT : 1);
  }

  push(f, dir, force = 0) {
    if (!f.structure) super.push(f, dir, f.boss ? force * 0.15 : force);
  }

  // ------------------------------------------------------------------ campo

  cells(s, each) {
    for (let z = Math.floor(s.z - s.h / 2 + 0.01); z < s.z + s.h / 2 - 0.01; z++) {
      for (let x = Math.floor(s.x - s.w / 2 + 0.01); x < s.x + s.w / 2 - 0.01; x++) each(z * this.size + x);
    }
  }

  towersLeft(team) {
    return this.structures.filter((s) => s.team === team && s.kind === 'tower' && s.alive).length;
  }

  // Cosa si può attaccare e quali barriere sono aperte, dopo che è caduta una torre.
  refreshOpen(silent = false) {
    for (const s of this.structures) {
      const front = this.structures.filter((o) => o.team === s.team && o.kind === 'tower' && o.line === s.line - 1);
      const open = s.kind === 'tower' ? s.line === 0 || front.some((o) => !o.alive) : this.towersLeft(s.team) === 0;
      if (open && !s.isOpen) {
        s.isOpen = true;
        if (!silent && s.alive) this.on('open', { s });
      }
    }
    for (const b of this.barriers) {
      if (b.open) continue;
      b.open = b.gate ? this.towersLeft(b.team) === 0
        : !this.structures.find((s) => s.team === b.team && s.kind === 'tower' && s.line === b.line && s.side === b.side).alive;
      if (b.open && !silent) this.on('open', { barrier: b });
    }
    if (!this.finale && Math.min(this.towersLeft(0), this.towersLeft(1)) <= FINALE) {
      this.finale = true;
      this.on('finale');
    }
  }

  core(team) {
    return this.structures.find((s) => s.team === team && s.kind === 'core');
  }

  freeSpot(x, z, f = null) {
    for (let r = 0; r < 9; r += 0.5) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const px = Math.floor(x + Math.cos(a) * r) + 0.5;
        const pz = Math.floor(z + Math.sin(a) * r) + 0.5;
        if (!isNaN(px) && !this.blocked(px, pz, f)) return [px, pz];
      }
    }
    return [x, z];
  }

  // Nel posto che gli spetta nella piazza del suo castello, girato verso il campo.
  toPiazza(f) {
    const p = this.map.waits[f.team][f.slot];
    Object.assign(f, { x: p.x, z: p.z, vx: 0, vz: 0, moveX: 0, moveZ: 0, pushX: 0, pushZ: 0, dash: null, slash: null, dir: f.team ? Math.PI / 2 : -Math.PI / 2 });
  }

  // ------------------------------------------------------------------ ciclo

  step(dt) {
    for (const s of this.structures) {
      if (s.alive && s.isOpen) for (const f of this.fighters) if (f.team !== s.team && f.alive && this.inRing(f, s)) s.inside.set(f, this.time);
    }
    super.step(dt);
    if (this.over) return;
    for (const t of this.teams) this.updateRaid(t);
    for (const f of this.fighters) {
      f.shield = Math.max(0, f.shield - dt);
      if (f.waiting > 0) {
        f.waiting -= dt;
        if (f.waiting <= 0) this.respawn(f);
      } else if (f.alive) {
        this.updateVehicle(f, dt);
        this.updateBase(f, dt);
      }
    }
    for (const s of this.structures) {
      if (!s.alive || !s.isOpen || !s.armed) continue;
      if (s.shot) this.updateCannon(s, dt);
      else this.updateTower(s, dt);
    }
    for (const c of this.crates) {
      if (c.alive || (c.back -= dt) > 0) continue;
      if (this.fighters.some((f) => f.alive && Math.hypot(f.x - c.x, f.z - c.z) < 1.5)) continue;
      c.alive = true;
      c.hp = c.maxHp;
      this.on('crateBack', { crate: c });
    }
    if (!this.assault && this.time > ASSAULT) {
      this.assault = true;
      this.on('assault', {});
    }
    if (!this.allOut && this.time > ALL_OUT) {
      this.allOut = true;
      this.on('allOut', {});
    }
  }

  // Il castello di una squadra è attaccato?
  updateRaid(t) {
    const mine = this.structures.filter((s) => s.team === t.id && s.kind !== 'tower');
    const core = this.core(t.id);
    const within = (rows) => this.fighters.some((f) => f.alive && f.team !== t.id && (t.id ? f.z < rows : f.z > this.size - rows));
    const was = t.raid;
    t.raid = core.isOpen && (mine.some((s) => this.time - s.lastHit < RAID) || within(CASTLE_Z));
    if (t.raid && !was && this.time - t.raidTime > RAID_AGAIN) this.on('raid', { team: t.id });
    if (t.raid) t.raidTime = this.time;
    // castello scoperto e avversari in arrivo; resta un attimo in più, così non va e viene
    const coming = core.isOpen && within(CASTLE_Z + NEAR);
    if (coming && this.time - Math.max(t.nearTime, t.raidTime) > RAID_AGAIN) this.on('approach', { team: t.id });
    if (coming) t.nearTime = this.time;
    t.near = !t.raid && this.time - t.nearTime < 1;
  }

  end(team) {
    this.over = true;
    this.winner = team;
    this.on('end', { winner: team });
  }

  // Il danno continuo delle torri. `target`: chi è dentro da più tempo (per il disegno e per il computer).
  updateTower(s, dt) {
    s.attackTime += dt;
    s.wait -= dt;
    s.target = null;
    for (const f of this.fighters) {
      if (f.team === s.team) continue;
      const was = s.heat.get(f) ?? 0;
      const inside = f.alive && f.shield <= 0 && this.inRing(f, s);
      const heat = inside ? was + dt : f.alive ? was - dt * ZAP.cool : 0;
      if (heat > 0) s.heat.set(f, heat);
      else s.heat.delete(f);
      if (inside && heat > (s.heat.get(s.target) ?? 0)) s.target = f;
    }
    if (s.wait > 0) return;
    s.wait += s.every;
    for (const [f, heat] of [...s.heat]) {
      if (heat < ZAP.wait || !f.alive || f.shield > 0 || !this.inRing(f, s)) continue;
      s.attackTime = 0;
      const part = Math.min(ZAP.most, ZAP.first + ZAP.grow * heat);
      this.hurt(f, f.maxHp * part * s.every * (f.boss ? ZAP.vehicle : 1), s);
    }
  }

  updateCannon(s, dt) {
    s.attackTime += dt;
    s.wait -= dt;
    const inside = (e) => e && e.alive && e.shield <= 0 && this.inRing(e, s);
    if (!inside(s.target)) {
      s.target = null;
      let low = Infinity;
      for (const e of this.fighters) {
        if (e.team === s.team || !inside(e)) continue;
        const d = Math.hypot(e.x - s.x, e.z - s.z);
        if (d < low) [s.target, low] = [e, d];
      }
      if (s.target) s.wait = Math.max(s.wait, 0.35); // un attimo per accorgersene
    }
    if (!s.target || s.wait > 0) return;
    s.wait = s.every;
    const a = this.lead(s, s.target, s.shot, 0.7);
    // cade sempre abbastanza vicino da non colpire nessuno fuori dal cerchio
    this.use(s, s.shot, a.dir, Math.min(a.dist, s.range - blastR(s.shot.area)), true);
  }

  // ------------------------------------------------------------------ veicoli

  freeVehicles() {
    return BOSSES.filter((b) => !this.fighters.some((f) => f.boss === b || f.calling?.boss === b));
  }

  // Chiede il veicolo a cui ha diritto. false: non può, o sono tutti occupati.
  callVehicle(f) {
    if (this.over || !f.alive || !f.ticket || f.boss || f.calling) return false;
    const free = this.freeVehicles();
    if (!free.length) return false;
    this.stopRecall(f, 'vehicle');
    f.calling = { boss: free[Math.floor(this.rng() * free.length)], time: 0 };
    if (f.isPlayer) {
      f.hp = f.maxHp;
      f.shield = VEHICLE_CALL + 0.1; // un attimo in più: fino a quando è salito
    }
    this.on('calling', { f, boss: f.calling.boss });
    return true;
  }

  callOff(f) {
    if (!f.calling) return;
    const { boss } = f.calling;
    f.calling = null;
    this.on('callOff', { f, boss });
  }

  updateVehicle(f, dt) {
    if (f.boss) {
      f.vehicle -= dt;
      f.charge = Math.min(1, f.charge + dt / VEHICLE_CHARGE);
      if (f.boss.crush && Math.hypot(f.vx, f.vz) > 0.3) {
        this.breakAround(f.x, f.z, f.boss.crush);
        for (const c of this.crates) if (c.alive && Math.hypot(c.x - f.x, c.z - f.z) < f.boss.crush + 0.6) this.hurtCrate(c, 9999, f);
      }
      if (f.vehicle <= 0) this.unmount(f, false);
      return;
    }
    if (f.calling && (f.calling.time += dt) >= VEHICLE_CALL) this.mount(f);
  }

  // Mira aiutata di chi gioca su un veicolo: il bersaglio più vicino a dove sta mirando (`at`: { dir, dist }; senza, il più
  // vicino a lui, prima i personaggi delle strutture), con la mira già dove sarà. null: nessuno a tiro da quella parte.
  assist(f, spec, at = null) {
    if (!(spec.range > 0)) return null;
    const over = spec.type === 'lob' || spec.type === 'rain';
    let best = null;
    let low = Infinity;
    for (const e of this.targets) {
      if (!this.foe(f, e) || !this.canSee(f, e) || e.shield > 0) continue;
      const d = Math.hypot(e.x - f.x, e.z - f.z);
      if (d - e.big > spec.range + (over ? spec.area * 0.7 : 0) || (!over && !this.clearShot(f.x, f.z, e.x, e.z))) continue;
      let score = d - e.big + (e.structure ? 2 : 0);
      if (at) {
        const a = Math.atan2(e.z - f.z, e.x - f.x) - at.dir;
        const off = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
        const gap = over ? Math.max(0, Math.hypot(f.x + Math.cos(at.dir) * at.dist - e.x, f.z + Math.sin(at.dir) * at.dist - e.z) - e.big) : off * d;
        if (off > SNAP && gap > SNAP_D) continue;
        score = off * 4 + gap * 0.5;
      }
      if (score < low) [best, low] = [e, score];
    }
    return best && this.lead(f, best, spec);
  }

  autoAim(f, spec) {
    return (f.boss && f.isPlayer && this.assist(f, spec)) || super.autoAim(f, spec);
  }

  mount(f) {
    const { boss } = f.calling;
    const hp = Math.round(boss.kit.hp * VEHICLE_HP) + cubesValue(f) * CUBE_HP;
    f.saved = { kit: f.kit, hp: f.hp, maxHp: f.maxHp };
    Object.assign(f, { ticket: false, calling: null, boss, kit: f.isPlayer ? easyKit(boss.kit) : boss.kit, big: boss.big, flying: Boolean(boss.flying), hp, maxHp: hp, vehicle: VEHICLE_TIME, charge: 0.5, ammo: 3, dash: null, slash: null });
    this.on('mount', { f, boss });
  }

  // Fine del tempo o veicolo distrutto: torna com'era quando è salito.
  unmount(f, broken) {
    const { boss } = f;
    Object.assign(f, { boss: null, ...f.saved, saved: null, big: 0, flying: false, vehicle: 0, charge: 0, shield: 1 });
    if (this.blocked(f.x, f.z, f)) [f.x, f.z] = this.freeSpot(f.x, f.z, f);
    this.on('unmount', { f, boss, broken });
  }

  // ------------------------------------------------------------------ ritorno alla base

  // È nella piazza della sua squadra?
  inBase(f) {
    return f.team ? f.z < CASTLE_Z - 1 : f.z > this.size - CASTLE_Z + 1;
  }

  canRecall(f) {
    return !this.over && f.alive && !f.boss && !f.calling && !f.recall && !(f.stun > 0) && !f.slash && !f.dash && !this.inBase(f);
  }

  startRecall(f) {
    if (!this.canRecall(f)) return false;
    f.recall = { time: 0 };
    this.on('recall', { f });
    return true;
  }

  // why: 'move', 'attack', 'hit', 'vehicle' o 'cancel'.
  stopRecall(f, why) {
    if (!f.recall) return;
    f.recall = null;
    this.on('recallStop', { f, why });
  }

  use(f, ...rest) {
    this.stopRecall(f, 'attack');
    super.use(f, ...rest);
  }

  updateFighter(f, dt) {
    super.updateFighter(f, dt);
    // un pezzo della vita ogni passo, senza scritte: la barra sale
    if (!f.boss && f.hp < f.maxHp && f.calm > BASE_CALM && this.inBase(f)) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * BASE_HEAL * dt);
  }

  // Il movimento si ferma mentre si torna alla base.
  move(f, dt) {
    if (f.recall) {
      if (f.recall.time > RECALL_GRACE && Math.hypot(f.moveX, f.moveZ) > 0.2) this.stopRecall(f, 'move');
      else f.moveX = f.moveZ = 0;
    }
    super.move(f, dt);
  }

  updateBase(f, dt) {
    if (f.recall && (f.recall.time += dt) >= RECALL) {
      const from = { x: f.x, z: f.z };
      f.recall = null;
      this.toPiazza(f);
      f.rested = true;
      f.brain?.reset?.();
      this.on('home', { f, from });
    }
    // la corsa per tornare in campo comincia quando si esce dalla piazza
    if (!f.rested) return;
    if (f.calm < BASE_CALM && f.attackTime < 1) f.rested = false;
    else f.haste = Math.max(f.haste, SPRINT);
    if (!this.inBase(f)) f.rested = false;
  }

  // ------------------------------------------------------------------ danni

  hurt(f, amount, by, options = {}) {
    if (f.structure) {
      this.hurtStructure(f, amount, by, options);
      return;
    }
    if (f.shield > 0) return;
    const { stun, slow } = f;
    if (by && !by.structure) f.hitters.set(by, this.time);
    super.hurt(f, amount * (by ? this.harm(by, f) : 1), by, options);
    if (f.alive) this.stopRecall(f, 'hit');
    else f.recall = null;
    if (f.boss) {
      f.stun = Math.max(stun, Math.min(f.stun, (options.spec?.stun ?? 0) * 0.3));
      f.slow = Math.max(slow, Math.min(f.slow, (options.spec?.slow ?? 0) * 0.5));
    }
  }

  hurtStructure(s, amount, by, { isSuper = false } = {}) {
    if (!s.alive || this.over) return;
    // un colpo partito da dentro vale anche se nel frattempo chi l'ha tirato è uscito
    const far = s.isOpen && this.time - (s.inside.get(by) ?? -9) > 1;
    if (!s.isOpen || far) {
      if (this.time - (s.told ?? -9) > 0.6) {
        s.told = this.time;
        this.on('shielded', { s, by, far });
      }
      return;
    }
    const late = this.assault ? 1.15 + (this.time - ASSAULT) / 120 : 1;
    const dmg = Math.min(s.hp, Math.round(amount * this.harm(by, s) * (this.finale ? FINALE_DAMAGE : 1) * late));
    s.hp -= dmg;
    s.lastHit = this.time;
    by.damage += dmg;
    // i colpi della Super non la ricaricano: se no, contro una struttura, se ne lanciava una dietro l'altra
    if (!isSuper) super.addCharge(by, amount * STRUCT_CHARGE);
    this.on('structHit', { s, by, dmg });
    if (s.hp > 0) return;
    s.alive = false;
    s.hp = 0;
    by.towers = (by.towers ?? 0) + 1;
    const team = this.teams[by.team];
    team.structures += 1;
    if (s.kind === 'tower') team.towers += 1;
    this.on('structDown', { s, by });
    if (s.kind === 'core') this.end(by.team);
    else this.refreshOpen();
  }

  hurtCrate(c, amount, by) {
    super.hurtCrate(c, amount, by);
    if (!c.alive && !(c.back > 0)) c.back = CRATE_BACK;
  }

  kill(f, by) {
    if (f.boss) {
      this.unmount(f, true);
      return;
    }
    // finito da una torre: l'eliminazione è dell'ultimo che l'ha colpito, se è stato poco prima
    const recent = [...f.hitters].filter(([, t]) => this.time - t < ASSIST).sort((a, b) => b[1] - a[1]);
    const killer = by && !by.structure ? by : recent[0] && this.time - recent[0][1] < 5 ? recent[0][0] : null;
    const helpers = recent.map(([e]) => e).filter((e) => e !== killer);
    for (const e of helpers) e.assists += 1;
    f.hitters.clear();
    this.callOff(f);
    f.alive = false;
    f.hp = 0;
    f.deaths += 1;
    f.deathTime = this.time;
    f.waiting = respawnTime(this.time);
    this.teams[1 - f.team].kills += 1;
    if (killer) {
      killer.kills += 1;
      killer.streak += 1;
      if (killer.streak >= VEHICLE_KILLS && !killer.boss && !killer.ticket) {
        killer.streak = 0;
        killer.ticket = true;
        this.on('ticket', { f: killer });
      }
    }
    this.dropCube(f.x, f.z);
    this.on('death', { f, by: killer ?? by, helpers });
    this.toPiazza(f);
  }

  respawn(f) {
    Object.assign(f, {
      waiting: 0, alive: true, hp: f.maxHp, ammo: 3, cooldown: 0, calm: 9, reveal: 0, slow: 0, stun: 0, haste: SPRINT, attackTime: 9, lastHitBy: null, shield: SHIELD,
    });
    this.toPiazza(f);
    f.brain?.reset?.();
    this.on('respawn', { f });
  }
}
