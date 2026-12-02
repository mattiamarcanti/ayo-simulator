import { COLORS } from '../config.js';

const FADE_MS = 120;
const fadeColor = () => Phaser.Display.Color.HexStringToColor(COLORS.ink);

// Da chiamare in create(): dissolvenza in entrata e tocchi riattivati.
export function enterScene(scene) {
  scene.leaving = false;
  scene.input.enabled = true;
  const { r, g, b } = fadeColor();
  scene.cameras.main.fadeIn(FADE_MS, r, g, b);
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
export function restartOnResize(scene, getData = () => undefined) {
  let timer = null;
  const onResize = () => {
    timer?.remove();
    timer = scene.time.delayedCall(150, () => scene.scene.restart(getData()));
  };
  scene.scale.on('resize', onResize);
  scene.events.once('shutdown', () => scene.scale.off('resize', onResize));
}
