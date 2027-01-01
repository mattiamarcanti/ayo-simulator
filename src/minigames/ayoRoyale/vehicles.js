// Ayo Battle: i veicoli, cioè le macchine dei boss (bosses.js) guidate da un personaggio. Regole senza grafica, in comune tra
// Battaglia a Squadre e Doppia Sopravvivenza: withVehicles(Match) aggiunge i metodi alla partita.
//
// Chi ha un `ticket` chiama il veicolo da dove si trova (callVehicle): si monta attorno a lui in VEHICLE_CALL secondi
// (`calling`), poi ci sale (mount) per VEHICLE_TIME secondi, con la vita e i colpi del veicolo. Finito il tempo o la vita
// torna com'era (unmount). Chi gioca, chiamandolo, torna alla vita massima e finché si monta fa danni ma non ne riceve
// (`shield`; richiesta dell'autore), e i colpi del veicolo sono più facili da usare (EASY, assist): quelli dei boss sono
// lenti apposta, perché là è lui che deve schivarli. Di ogni tipo ce n'è uno solo in campo.
//
// Eventi: calling, callOff, mount, unmount.
import { BOSSES } from './bosses.js';
import { cubesValue } from './levels.js';
import { CUBE_HP } from './match.js';

export const VEHICLE_CALL = 5; // secondi di attesa dopo averlo chiamato
export const VEHICLE_TIME = 30;
const VEHICLE_HP = 0.3; // vita del veicolo rispetto al boss
const VEHICLE_CHARGE = 14; // secondi per ricaricare la Super del veicolo senza colpire nessuno

// I colpi dei veicoli quando guida chi gioca: cadono prima, sono più larghi, precisi e veloci, e si ricaricano prima.
const EASY = { time: 0.55, area: 1.2, reach: 1.2, range: 1.1, scatter: 0.65, speed: 1.35, r: 1.3, jitter: 0.4 };
const EASY_RELOAD = 0.75;
const SNAP = 0.6; // quanto si può sbagliare la mira (radianti) o il punto (caselle): il colpo va lo stesso sul bersaglio
const SNAP_D = 2.6;
const easier = (spec) => Object.fromEntries(Object.entries(spec).map(([k, v]) => [k, v * (EASY[k] ?? 1) || v]));
const easyKit = (kit) => ({ ...kit, reload: kit.reload * EASY_RELOAD, attack: easier(kit.attack), super: easier(kit.super) });

// Da aggiungere ai personaggi che possono avere un veicolo.
export const NO_VEHICLE = { streak: 0, ticket: false, calling: null, boss: null, vehicle: 0, saved: null, shield: 0 };

export const withVehicles = (Base) => class extends Base {
  freeVehicles() {
    return BOSSES.filter((b) => !this.fighters.some((f) => f.boss === b || f.calling?.boss === b));
  }

  // Chiede il veicolo a cui ha diritto. false: non può, o sono tutti occupati.
  callVehicle(f) {
    if (this.over || !f.alive || !f.ticket || f.boss || f.calling) return false;
    const free = this.freeVehicles();
    if (!free.length) return false;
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
};
