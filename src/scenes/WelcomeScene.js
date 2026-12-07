// Primo avvio col gioco online: si sceglie il nome (o si recuperano i progressi da un altro telefono)
// e si va alla Home. Il codice di recupero lo crea il database e non si mostra. Ci si arriva dal Boot quando needsName() è vero.
// In alto il pannello HTML col modulo (accountForms.js), in basso Ayo.
import { AYO, COLORS, GAME_TITLE } from '../config.js';
import { AyoSprite } from '../components/AyoSprite.js';
import { getEquipped } from '../save.js';
import { nameStep, recoverStep } from '../ui/accountForms.js';
import { openPanel } from '../ui/htmlPanel.js';
import { getSafeArea } from '../ui/safeArea.js';
import { pixelText } from '../ui/text.js';
import { hex } from '../utils.js';
import { enterScene, goTo } from './nav.js';

export class WelcomeScene extends Phaser.Scene {
  constructor() {
    super('Welcome');
  }

  create() {
    this.cameras.main.setBackgroundColor(COLORS.ink);
    this.draw();
    // il pannello resta aperto anche se cambia la dimensione (es. tastiera): si ridisegna solo il resto
    const onResize = () => this.draw();
    this.scale.on('resize', onResize);

    this.panel = openPanel();
    this.events.once('shutdown', () => {
      this.scale.off('resize', onResize);
      this.panel.close();
    });
    this.askName();
    enterScene(this);
  }

  draw() {
    for (const obj of this.drawn ?? []) obj.destroy();
    const W = this.scale.width;
    const H = this.scale.height;
    const safe = getSafeArea();
    const cx = Math.round(W / 2);
    const s = Phaser.Math.Clamp(Math.floor((H * 0.4) / AYO.height), 1, 4);
    const feetY = H - safe.bottom - 16;
    this.drawn = [
      pixelText(this, cx, safe.top + 36, GAME_TITLE).setOrigin(0.5),
      this.add.ellipse(cx, feetY - 3 * s, 36 * s, 6 * s, hex(COLORS.slate)),
      new AyoSprite(this, cx, feetY, getEquipped(), { scale: s }).startIdle(),
    ];
  }

  askName() {
    nameStep(this.panel, {
      onCreated: () => this.finish(),
      onRecover: () => recoverStep(this.panel, { onRecovered: () => this.finish(), onCancel: () => this.askName() }),
      onSkip: () => this.finish(),
    });
  }

  finish() {
    this.panel.close();
    goTo(this, 'Home');
  }
}
