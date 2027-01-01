// Schermata iniziale di Ayo Motorball: la squadra di Ayo e gli avversari, scelti come in Ayo Volley con le statistiche di
// MOTORBALL (../squadSetup.js), come si gioca e "Gioca!". La partita è in orizzontale (AyoMotorballScene.js).
import { SquadSetupScene } from '../squadSetup.js';
import { TEAM_SIZE } from './rules.js';

const HELP = [
  ['STERZO', '#f4f4f4', 'pollice sinistro: la macchina va dove punti, e sale anche sulle pareti'],
  ['TURBO', '#ffb01f', 'tienilo premuto. È lacca per mullet: si ricarica coi cristalli gialli e con le bombolette'],
  ['SALTO', '#5a9aff', 'due volte di fila col pollice in una direzione: capriola, il tiro più forte'],
  ['VOLO', '#6af08a', 'salta e tieni il turbo: il muso si alza verso il pallone'],
  ['SCONTRI', '#ff6a75', 'chi è colpito da un avversario a tutta velocità esplode e torna dopo un attimo'],
  ['PALLONE', '#d9a0ff', 'il pulsantino col pallone cambia la telecamera'],
];

export const SQUADS_KEY = 'motorball';

export class MotorballSetupScene extends SquadSetupScene {
  constructor() {
    super('MotorballSetup');
  }

  get title() {
    return 'Ayo Motorball';
  }

  get teamSize() {
    return TEAM_SIZE;
  }

  get storeKey() {
    return SQUADS_KEY;
  }

  get statGroup() {
    return 'motorball';
  }

  get gameKey() {
    return 'AyoMotorball';
  }

  get help() {
    return HELP;
  }
}
