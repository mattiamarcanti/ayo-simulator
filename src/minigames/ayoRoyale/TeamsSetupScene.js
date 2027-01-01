// Schermata iniziale della Battaglia a Squadre: le due squadre, come si gioca e "Gioca!". È quella della Sopravvivenza
// (RoyaleSetupScene) con altri testi e le facce divise in due. Le squadre sono estratte a caso ogni volta che si apre;
// toccando una faccia si sceglie chi gioca lì, con lo stesso elenco degli altri minigiochi a squadre (squadSetup.js e
// teamPicker.js): i compagni tra gli sbloccati, gli avversari tra tutti. Toccando Ayo si sceglie quale Ayo gioca.
import { playSfx } from '../../audio/sfx.js';
import { COLORS, TEXT_SIZE } from '../../config.js';
import { hex } from '../../utils.js';
import { getEquipped } from '../../save.js';
import { pixelText } from '../../ui/text.js';
import { TEAM_METHODS } from '../ayoVolley/teamPicker.js';
import { SquadSetupScene, completeSquads } from '../squadSetup.js';
import { RoyaleSetupScene } from './RoyaleSetupScene.js';
import { TEAM_SIZE } from './teamMap.js';
import { TEAM_COLORS } from './teamView.js';
import { LANES, RECALL, VEHICLE_KILLS } from './teams.js';

// Come stanno in fila le facce: la corsia a sinistra, il jolly in mezzo, la corsia a destra. Così ognuno ha sotto di sé gli
// avversari che incontra. I nomi sono quelli visti dal castello di ogni squadra (richiesta dell'autore): la corsia a sinistra
// è il nord-ovest degli azzurri e il sud-est dei rossi, che guardano il campo dall'altra parte.
const ORDER = LANES.map((lane, i) => i).sort((a, b) => LANES[a] - LANES[b]);
const ROLES = ['NORD-OVEST', 'JOLLY', 'SUD-EST'];

// Scelta dei giocatori: i metodi degli altri minigiochi a squadre, che usano `setup` ({ home, away }), `statGroup` e `changed`.
const { openPicker, choose, preloadTeams } = SquadSetupScene.prototype;
class PickerScene extends RoyaleSetupScene {}
Object.assign(PickerScene.prototype, TEAM_METHODS, { openPicker, choose, preloadTeams });

export class TeamsSetupScene extends PickerScene {
  constructor() {
    super('TeamsSetup');
  }

  get title() {
    return 'Battaglia a Squadre';
  }

  get statGroup() {
    return 'battle';
  }

  get gameKey() {
    return 'AyoTeams';
  }

  get intro() {
    return 'Il tuo castello è in basso, quello rosso in alto. Vince chi distrugge il Palazzo degli altri!';
  }

  get help() {
    return [
      ['RUOLI', '#7fb0ff', 'due a nord-ovest, due a sud-est, Ayo è il jolly: segui la freccia. Alla fine nord-ovest attacca, sud-est difende'],
      ['TORRI', '#ffcd75', 'ne cade una e si apre un altro pezzo del campo. Quando cadono tutte e 6 si apre il castello'],
      ['ATTENTO', '#ff6a75', 'le torri colpiscono tutti quelli nel loro cerchio: più ci resti, più fanno male'],
      ['VITA', '#a7f070', `torna solo nel castello: tocca BASE e resta fermo ${RECALL} secondi`],
      ['VEICOLI', '#ff9a3a', `ogni ${VEHICLE_KILLS} eliminazioni ne chiami uno col pulsante verde, dovunque sei`],
      ['CASSE', '#d9a0ff', 'i Cubi Potenza ti restano anche se vieni eliminato'],
    ];
  }

  // Con `ids` (telefono girato) restano le squadre di prima.
  init(data) {
    const ids = data?.ids;
    this.setup = ids ? { home: ids.slice(0, TEAM_SIZE), away: ids.slice(TEAM_SIZE) } : completeSquads({}, TEAM_SIZE);
  }

  // Prima la squadra di Ayo (lui per primo), poi gli avversari.
  get ids() {
    return [...this.setup.home, ...this.setup.away];
  }

  create() {
    this.picker = null;
    this.equipped = getEquipped();
    super.create();
  }

  createRoster(top) {
    const { L, ids } = this;
    const before = this.children.list.length;
    this.rosterTop = top;
    const cell = Math.floor((L.right - L.left) / TEAM_SIZE);
    const face = Math.min(48, cell - 6);
    let y = top;
    const g = this.add.graphics();
    for (const team of [0, 1]) {
      pixelText(this, L.left, y, team ? 'CONTRO' : 'LA TUA SQUADRA', { size: TEXT_SIZE.small, color: team ? '#ff8a90' : '#7fb0ff' });
      y += 14;
      ORDER.forEach((i, at) => {
        const x = L.left + cell * at;
        if (LANES[i] !== LANES[ORDER[at - 1]]) {
          // un riquadro per ruolo, col nome sotto
          const n = LANES.filter((lane) => lane === LANES[i]).length;
          g.fillStyle(hex(TEAM_COLORS[team]), 0.35).fillRoundedRect(x + 1, y, cell * n - 2, face + 22, 6);
          pixelText(this, x + (cell * n) / 2, y + face + 13, ROLES[(team ? -LANES[i] : LANES[i]) + 1], { size: TEXT_SIZE.small, maxWidth: cell * n - 6 }).setOrigin(0.5);
        }
        this.face(x + cell / 2, y + 4 + face / 2, face, ids[team * TEAM_SIZE + i], { fill: hex(COLORS.slate), border: team || i ? null : COLORS.gold });
        this.add.zone(x + cell / 2, y + 2 + face / 2, cell, face + 8).setInteractive({ useHandCursor: true })
          .on('pointerup', () => {
            if (this.starting || this.picker) return;
            if (team || i) this.openPicker(team ? 'away' : 'home', i);
            else this.pickAyo();
          });
      });
      y += face + 32;
    }
    pixelText(this, L.left, y - 4, 'Tocca un personaggio per cambiarlo', { size: TEXT_SIZE.small, color: COLORS.mist });
    this.roster = this.children.list.slice(before); // da ridisegnare quando cambia una squadra
    return y + 8;
  }

  // Dopo un cambio (choose di squadSetup.js) o un altro Ayo (chooseAyo di teamPicker.js).
  changed(sound) {
    this.preloadTeams();
    playSfx(sound);
    this.refreshCards();
  }

  refreshCards() {
    for (const o of this.roster) o.destroy();
    this.createRoster(this.rosterTop);
  }
}
