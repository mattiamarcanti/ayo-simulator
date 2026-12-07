// Handshake "Stretta": la stretta a braccio di ferro (fotogramma clasp di arms.js).
// Stesso indicatore del Batti il 5 (HighFive: una tacca corre su una barra, toccando lo schermo si ferma);
// cambiano solo le animazioni:
// - Verde: le mani si stringono di colpo con il "ciocco" e i raggi di luce, braccio di ferro e due scosse.
// - Giallo: le mani si prendono di striscio e non si stringono (come nel Batti il 5).
// - Rosso: le mani si mancano (come nel Batti il 5).
import { COLORS } from '../config.js';
import { playSfx } from '../audio/sfx.js';
import { HighFive } from './HighFive.js';

export class Clasp extends HighFive {
  // Verde: CIOCC! e braccio di ferro.
  async perfect() {
    const { arms, scene } = this;
    const C = arms.point('clasp');
    await this.windUp();
    await this.grab(120, 'Quad.easeIn');
    playSfx('clap');
    scene.cameras.main.shake(140, 0.008);
    scene.impactBurst(C.x, C.y, true);
    scene.outcomeLabel('CIOCC!', COLORS.gold, C.x, this.labelY());
    // braccio di ferro: si spingono un po' di qua e di là
    await arms.moveBoth(-2, 0, 180);
    await arms.moveBoth(2, 0, 260);
    await arms.moveBoth(0, 0, 160);
    // due scosse in su e in giù
    for (let i = 0; i < 2; i++) {
      await arms.moveBoth(0, -3, 110, 'Quad.easeOut');
      playSfx('pat');
      await arms.moveBoth(0, 2, 120, 'Quad.easeIn');
    }
    await arms.moveBoth(0, 0, 100);
    await scene.wait(150);
    await this.release(420);
  }
}
