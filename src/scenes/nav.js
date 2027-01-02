import { COLORS } from '../config.js';
import { refreshBadges } from '../cloud/badges.js';
import { sceneOpened } from '../cloud/cloud.js';
import { isPanelOpen } from '../ui/htmlPanel.js';

const FADE_MS = 120;
const fadeColor = () => Phaser.Display.Color.HexStringToColor(COLORS.ink);

// Da chiamare in create(): dissolvenza in entrata e tocchi riattivati.
// Registra anche la scena aperta (database online: scene visitate e durata delle partite) e ogni tanto
// richiede le card da segnare come nuove.
export function enterScene(scene) {
  scene.leaving = false;
  scene.input.enabled = true;
  const { r, g, b } = fadeColor();
  scene.cameras.main.fadeIn(FADE_MS, r, g, b);
  sceneOpened(scene);
  refreshBadges();
}

// Passa a un'altra scena con una breve dissolvenza. I tocchi vengono ignorati durante il cambio.
export function goTo(scene, key, data) {
  if (scene.leaving) return;
  scene.leaving = true;
  scene.input.enabled = false;
  const { r, g, b } = fadeColor();
  scene.cameras.main.once('camerafadeoutcomplete', () => scene.scene.start(key, data));
  scene.cameras.main.fadeOut(FADE_MS, r, g, b);
}

// Al cambio di dimensioni (rotazione, finestra del desktop) la scena si ricostruisce.
// `getData` restituisce lo stato da conservare, passato a init() della scena.
// Non mentre è aperto un pannello HTML (es. si sta scrivendo il nome: la tastiera può cambiare le misure).
export function restartOnResize(scene, getData = () => undefined) {
  let timer = null;
  const onResize = () => {
    if (isPanelOpen()) return;
    timer?.remove();
    timer = scene.time.delayedCall(150, () => scene.scene.restart(getData()));
  };
  scene.scale.on('resize', onResize);
  scene.events.once('shutdown', () => scene.scale.off('resize', onResize));
}
