// Ayo Battle: i veicoli nella scena (disegno, scritte e suoni), in comune tra Battaglia a Squadre (TeamsScene.js) e Doppia
// Sopravvivenza (DoubleScene.js). Le regole sono in vehicles.js. La scena dice con friendColor(f) il colore di chi lo chiama.
import { playSfx } from '../../audio/sfx.js';
import { COLORS } from '../../config.js';
import { BOSSES } from './bosses.js';
import { createMachines } from './bossView.js';
import { VehicleBuild } from './vehicleBuild.js';
import { VEHICLE_CALL } from './vehicles.js';

const RED = '#ff6a75';

// In create(), quando c'è l'arena.
export function createVehicles(scene) {
  scene.vehicles = 0; // quanti ne ha guidati il giocatore
  scene.buildBeat = -1;
  scene.machines = createMachines();
  scene.build = new VehicleBuild(scene.arena, scene.machines);
  scene.events.once('shutdown', () => {
    scene.build.dispose();
    scene.machines.forEach((m) => m.dispose());
    scene.machines = scene.build = null;
  });
}

// Le macchine, i loro colpi e il montaggio si disegnano una volta sotto il pavimento durante la schermata iniziale
// (warmEffects). create() finisce prima del primo fotogramma, quindi ci sono già.
export function warmVehicles(scene, x, z, kits = []) {
  const { arena, build, effects, machines, match } = scene;
  const cool = effects.warmUp([...match.fighters.map((f) => f.kit), ...BOSSES.map((b) => b.kit), ...kits], x, z);
  const groups = [...machines.values()].map((m) => m.group);
  for (const g of groups) g.visible = true;
  for (const o of [...groups, ...build.preview]) {
    o.position.set(x, -9, z);
    arena.scene.add(o);
  }
  return () => {
    cool();
    for (const o of [...groups, ...build.preview]) {
      o.removeFromParent();
      o.position.set(0, 0, 0);
    }
    for (const g of groups) g.visible = false;
  };
}

// Dopo ogni passo della partita: il veicolo che si monta, con un colpo di chiave al secondo, sempre più acuto.
export function stepVehicles(scene, dt) {
  const { calling } = scene.me;
  if (calling && Math.floor(calling.time) !== scene.buildBeat) {
    scene.buildBeat = Math.floor(calling.time);
    if (scene.buildBeat < VEHICLE_CALL) playSfx('wrench', scene.buildBeat);
  }
  scene.build.update(dt, (f) => (f.calling?.time ?? 0) / VEHICLE_CALL);
}

// Pulsante verde: il veicolo si monta attorno a chi si sta guidando, dovunque sia.
export function callVehicle(scene) {
  const { me, match, hud } = scene;
  if (scene.state !== 'play' || scene.paused || !me.ticket || me.calling || !me.alive) return;
  if (match.callVehicle(me)) return;
  hud.message('VEICOLI OCCUPATI', COLORS.white, 1.2, 'Aspetta il prossimo');
  playSfx('bump');
}

// Gli eventi dei veicoli. true: se n'è occupata lei. Riceve tutti gli eventi, anche quelli senza dati (es. `finale`).
export function vehicleEvent(scene, type, e = {}) {
  const { arena, build, effects, hud, machines, match, me, views } = scene;
  const mine = e.f === me;
  switch (type) {
    case 'ticket':
      if (!mine) return true;
      hud.message('VEICOLO PRONTO!', COLORS.grassLight, 3, 'Tocca il pulsante verde');
      hud.vehiclePop = 1;
      playSfx('superReady');
      return true;
    case 'calling':
      build.start(views[e.f.index], e.boss.id, mine ? '#4dff7c' : scene.friendColor(e.f));
      if (!mine) return true;
      scene.buildBeat = -1;
      hud.message('VEICOLO IN ARRIVO!', COLORS.grassLight, 2.4, 'Vita al massimo: nessuno può ferirti!');
      effects.heal(e.f);
      playSfx('powerup');
      return true;
    case 'callOff':
      build.stop(e.boss.id);
      effects.debris(e.f.x, e.f.z, '#8b98ae', 10);
      return true;
    case 'mount':
      build.stop(e.boss.id);
      views[e.f.index].ride(machines.get(e.boss.id));
      effects.emerge(e.f.x, e.f.z, e.f.big);
      if (mine) {
        scene.vehicles += 1;
        arena.shake = 0.5;
        hud.message(e.boss.name.toUpperCase(), COLORS.gold, 1.8, 'Più vita e più danni, finché dura');
        playSfx('powerup');
      } else if (match.foe(e.f, me)) {
        hud.message(e.boss.name.toUpperCase(), RED, 2, `${e.f.name} arriva ${e.boss.title}`);
        playSfx('alarm');
      }
      return true;
    case 'unmount':
      views[e.f.index].ride(null);
      effects.debris(e.f.x, e.f.z, '#8b98ae', 22);
      if (e.broken) effects.explode(e.f.x, e.f.z, 'petard', 2.4);
      scene.sfx('explosion', e.f);
      if (mine) hud.message(e.broken ? 'VEICOLO DISTRUTTO' : 'TEMPO FINITO', COLORS.white, 1.4, 'Continui a piedi');
      return true;
    default:
      return false;
  }
}
