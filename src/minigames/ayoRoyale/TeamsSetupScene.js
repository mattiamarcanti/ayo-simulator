// Schermata iniziale della Battaglia a Squadre: le due squadre, scelte come in Ayo Volley con le statistiche di BATTLE
// (../squadSetup.js), come si gioca e "Gioca!". Le card stanno come in campo, una colonna per ruolo.
import { SquadSetupScene } from '../squadSetup.js';
import { TEAM_SIZE } from './teamMap.js';
import { LANES, RECALL, VEHICLE_KILLS } from './teams.js';

// La corsia a sinistra, il jolly in mezzo, la corsia a destra: così ognuno ha sotto di sé gli avversari che incontra. I nomi
// sono quelli visti dal castello di ogni squadra (richiesta dell'autore): la corsia a sinistra è il nord-ovest degli azzurri e
// il sud-est dei rossi, che guardano il campo dall'altra parte.
const ROLES = ['NORD-OVEST', 'JOLLY', 'SUD-EST'];
// posto di ogni card, nell'ordine della squadra: due in ogni corsia, il jolly da solo a mezza altezza
const SPOTS = LANES.map((lane, i) => ({ col: lane + 1, row: lane ? LANES.slice(0, i).filter((l) => l === lane).length : 0.5 }));

export const SQUADS_KEY = 'battle';

export class TeamsSetupScene extends SquadSetupScene {
  constructor() {
    super('TeamsSetup');
  }

  get title() {
    return 'Battaglia a Squadre';
  }

  get teamSize() {
    return TEAM_SIZE;
  }

  get storeKey() {
    return SQUADS_KEY;
  }

  get statGroup() {
    return 'battle';
  }

  get gameKey() {
    return 'AyoTeams';
  }

  get backKey() {
    return 'RoyaleModes';
  }

  get helpInside() {
    return false; // cinque card per squadra: non c'è posto
  }

  spots() {
    return SPOTS;
  }

  labels(team) {
    return team ? [...ROLES].reverse() : ROLES;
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
}
