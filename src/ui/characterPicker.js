// Scelta del personaggio con cui si gioca (Ayo Kart e Ayo Battle): la riga "GIOCHI CON" delle schermate iniziali
// (playerRow) e l'elenco a tutto schermo che si apre toccandola (openCharacterPicker). Si gioca con Ayo o coi
// personaggi sbloccati; quelli bloccati stanno in fondo all'elenco col lucchetto e come si sbloccano.
import { playSfx } from '../audio/sfx.js';
import { AYO_ID, characterName, faceTexture, getCharacter, getCharacters, unlockLevel } from '../characters.js';
import { COLORS, TEXT_SIZE } from '../config.js';
import { canPlayCharacter, getEquipped } from '../save.js';
import { evenDown, hex } from '../utils.js';
import { PixelButton } from './Button.js';
import { ScrollArea } from './ScrollArea.js';
import { iconKey } from './icons.js';
import { getSafeArea } from './safeArea.js';
import { pixelText } from './text.js';
import { showToast } from './toast.js';

const ROW_H = 72;
const GAP = 8;
const DEPTH = 1000;

// Faccia di un personaggio (Ayo coi vestiti del guardaroba), grande `scale`, al centro in (x, y).
const faceImage = (scene, id, x, y, scale) =>
  new Phaser.GameObjects.Image(scene, x, y, faceTexture(scene, id, id === AYO_ID ? getEquipped() : null)).setScale(scale);

// Nome grande, o piccolo se non ci sta in `room` pixel.
function nameText(scene, id, x, y, room) {
  const name = characterName(id);
  const size = name.length * TEXT_SIZE.normal <= room ? TEXT_SIZE.normal : TEXT_SIZE.small;
  return pixelText(scene, x, y, name, { size, add: false }).setOrigin(0, 0.5);
}

const smallText = (scene, x, y, text, color) => pixelText(scene, x, y, text, { size: TEXT_SIZE.small, color, add: false }).setOrigin(0, 0.5);

// La riga col personaggio scelto (faccia, nome, `lines` sotto il nome, "Cambia"): è un pulsante.
export function playerRow(scene, { x, y, width, height, id, lines, onClick }) {
  const w = evenDown(width);
  const row = new PixelButton(scene, x + w / 2, y + height / 2, { width: w, height, face: '#2f5fae', faceLight: '#5a92ec', onClick });
  const big = height >= ROW_H;
  const left = -w / 2 + (big ? 72 : 48);
  const change = pixelText(scene, w / 2 - 12, 0, 'Cambia', { size: TEXT_SIZE.small, color: COLORS.gold, add: false }).setOrigin(1, 0.5);
  const shown = lines.slice(0, big ? 2 : 1);
  const top = -(16 + shown.length * 14) / 2 + 8;
  row.content.add([
    faceImage(scene, id, -w / 2 + (big ? 38 : 26), 0, big ? 2 : 1),
    nameText(scene, id, left, top, w / 2 - 12 - change.width - 8 - left),
    ...shown.map((line, i) => smallText(scene, left, top + 18 + i * 14, line, COLORS.white)),
    change,
  ]);
  return row;
}

function lockText(id) {
  const c = getCharacter(id);
  const level = unlockLevel(c);
  if (level) return `Si sblocca al livello ${level}`;
  return Number.isFinite(c?.price) ? `Costa ${c.price} Ayocoins` : 'Non ancora in vendita';
}

// Elenco a tutto schermo. current: chi è scelto adesso; lines(id): fino a due righe sotto il nome;
// onPick(id): chiamata scegliendo un personaggio diverso. Restituisce la funzione che lo chiude.
export function openCharacterPicker(scene, { title = 'Con chi giochi?', current, lines, onPick }) {
  playSfx('tick');
  const { width: W, height: H } = scene.scale;
  const safe = getSafeArea();
  const left = safe.left + 16;
  const rowW = evenDown(W - safe.right - 16 - left);
  const top = safe.top + 60;
  const bottom = H - safe.bottom - 80;
  const veil = scene.add.rectangle(0, 0, W, H, hex(COLORS.ink)).setOrigin(0).setInteractive().setDepth(DEPTH);
  const heading = pixelText(scene, W / 2, safe.top + 24, title).setOrigin(0.5, 0).setDepth(DEPTH);
  const scroll = new ScrollArea(scene, left, top, rowW, bottom - top);
  scroll.content.setDepth(DEPTH + 1);
  scroll.bar.setDepth(DEPTH + 1);
  // più in alto delle righe: quelle fuori dal riquadro non si vedono ma prenderebbero il tocco
  const cancel = new PixelButton(scene, W / 2, H - safe.bottom - 40, { width: evenDown(Math.min(240, rowW)), height: 48, label: 'Annulla', onClick: () => close() });
  cancel.setDepth(DEPTH + 2);

  let open = true;
  function close() {
    if (!open) return;
    open = false;
    scroll.destroy();
    for (const o of [scroll.content, scroll.bar, veil, heading, cancel]) o.destroy();
  }

  const all = [AYO_ID, ...getCharacters().map((c) => c.id)];
  const ids = [...all.filter((id) => canPlayCharacter(id)), ...all.filter((id) => !canPlayCharacter(id))];
  const textX = -rowW / 2 + 72;
  ids.forEach((id, i) => {
    const locked = !canPlayCharacter(id);
    const row = new PixelButton(scene, rowW / 2, i * (ROW_H + GAP) + ROW_H / 2, {
      width: rowW,
      height: ROW_H,
      onClick: (pointer) => {
        if (!scroll.contains(pointer)) return;
        if (locked) {
          playSfx('bump');
          showToast(scene, `${characterName(id)}: ${lockText(id).toLowerCase().replace('ayocoins', 'Ayocoins')}`, W / 2, bottom - 24, { maxWidth: rowW }).setDepth(DEPTH + 3);
          return;
        }
        playSfx('coin');
        close();
        if (id !== current) onPick(id);
      },
    });
    const face = faceImage(scene, id, -rowW / 2 + 38, 0, 2);
    const parts = [face, nameText(scene, id, textX, -18, rowW / 2 - 8 - textX)];
    if (locked) {
      face.setTint(0x5a6070);
      parts[1].setAlpha(0.6);
      const lock = new Phaser.GameObjects.Image(scene, textX, 12, iconKey('lock')).setOrigin(0, 0.5).setScale(2);
      parts.push(lock, smallText(scene, textX + lock.displayWidth + 8, 13, lockText(id), COLORS.gold));
    } else parts.push(...lines(id).slice(0, 2).map((line, k) => smallText(scene, textX, 4 + k * 15, line, COLORS.mist)));
    row.content.add(parts);
    row.setHighlighted(id === current);
    scroll.add(row);
  });
  scroll.setContentHeight(ids.length * (ROW_H + GAP) - GAP);
  scroll.scrollIntoView(ids.indexOf(current) * (ROW_H + GAP), ROW_H);
  return close;
}
