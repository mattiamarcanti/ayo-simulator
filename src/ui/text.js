import { FONT, COLORS, TEXT_SIZE } from '../config.js';
import { getLanguage, isRtl, tr } from '../i18n.js';

// Il font pixel art non ha l'arabo né il cinese: le scritte che ne contengono usano il font del telefono,
// un po' più grande (a 8 px non si leggerebbero). Numeri e parole in lettere latine restano in pixel art.
const SCRIPTS = {
  ar: {
    test: /[\u0600-\u06ff]/,
    family: '"Geeza Pro", "Segoe UI", "Noto Sans Arabic", "Noto Naskh Arabic", Tahoma, sans-serif',
    sizes: { 8: 13, 16: 19, 24: 27 },
    tall: '|MÉqgyجعيإ', // le lettere più alte e più basse: Phaser misura la riga su queste, sennò le taglia
  },
  zh: {
    test: /[\u2e80-\u9fff\uff00-\uffef]/,
    family: '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif',
    sizes: { 8: 12, 16: 17, 24: 24 },
    tall: '|MÉqgy国',
  },
};
const SCREEN_MARGIN = 6; // una scritta tradotta non esce mai dallo schermo

// Famiglia e grandezza del font per un testo già tradotto.
export function fontFor(text, size) {
  const script = SCRIPTS[getLanguage()];
  if (!script?.test.test(text)) return { family: FONT, size, script: false, tall: '|MÉqgy' };
  return { family: script.family, size: script.sizes[size] ?? size, script: true, tall: script.tall };
}

// Larghezza (px) di un testo del gioco nella lingua scelta, la riga più lunga: per decidere la grandezza prima di scriverlo.
let ruler = null;
export function textWidth(source, size) {
  const lines = tr(source).split('\n');
  return Math.max(...lines.map((line) => {
    const font = fontFor(line, size);
    if (!font.script) return line.length * size;
    ruler ??= document.createElement('canvas').getContext('2d');
    ruler.font = `${font.size}px ${font.family}`;
    return Math.ceil(ruler.measureText(line).width);
  }));
}

// Stile da aggiungere ai pannelli HTML (`scope` = il selettore del pannello): font e grandezza per arabo e cinese.
export const scriptCss = (scope) => Object.entries(SCRIPTS).map(([id, { family, sizes }]) => `
html[lang="${id}"] ${scope}, html[lang="${id}"] ${scope} :is(p, label, button, a, span, div, li) { font-family: ${family}; font-size: ${sizes[8]}px; line-height: 1.6; }
html[lang="${id}"] ${scope} :is(h2, input) { font-family: ${family}; }
${id === 'ar' ? `html[lang="ar"] ${scope} { direction: rtl; } html[lang="ar"] ${scope} label { text-align: right; }` : ''}`).join('');

// Testo col font pixel art, tradotto nella lingua scelta (i18n.js). `size` deve essere un multiplo di 8 per restare
// nitido. Con `add: false` il testo non viene aggiunto alla scena (utile dentro un Container).
// `maxWidth` conta solo nelle altre lingue: oltre, la traduzione si rimpicciolisce e poi va a capo (di base: lo schermo).
// `raw`: un nome da non tradurre mai (es. il titolo SUPER AYO WORLD).
export function pixelText(scene, x, y, text, options = {}) {
  const {
    size = TEXT_SIZE.normal,
    color = COLORS.white,
    align = 'left',
    wrapWidth = null,
    lineSpacing = size / 2,
    add = true,
    maxWidth = null,
    raw = false,
  } = options;

  const translated = !raw && getLanguage() !== 'it';
  const style = {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color,
    align,
  };
  if (wrapWidth) style.wordWrap = { width: wrapWidth, useAdvancedWrap: true };

  const first = translated ? '' : text;
  const label = add
    ? scene.add.text(x, y, first, style)
    : new Phaser.GameObjects.Text(scene, x, y, first, style);
  label.setLineSpacing(lineSpacing);
  if (translated) localize(label, { size, align, lineSpacing, wrapped: Boolean(wrapWidth), maxWidth }).setText(text);
  return label;
}

// Nelle altre lingue setText traduce, sceglie il font e rimpicciolisce (o manda a capo) quello che non sta nello schermo.
function localize(label, { size, align, lineSpacing, wrapped, maxWidth }) {
  const proto = Phaser.GameObjects.Text.prototype;
  let wanted = size;
  let rtl = false;
  let forced = false; // a capo messo da noi
  let extra = 0; // quanto una riga nel font del telefono è più alta della stessa riga in pixel art

  // la riga più alta resta centrata dove starebbe quella in pixel art, qualunque sia l'origine
  label.updateDisplayOrigin = () => {
    proto.updateDisplayOrigin.call(label);
    label._displayOriginY += Math.round(extra * (0.5 - label.originY));
    return label;
  };

  const { syncFont } = label.style;
  label.style.syncFont = function sync(canvas, context) {
    syncFont.call(this, canvas, context);
    context.direction = rtl ? 'rtl' : 'ltr';
    context.textAlign = 'left'; // la x la calcola Phaser da sinistra, anche per l'arabo
  };

  const apply = (text, nominal) => {
    const font = fontFor(text, nominal);
    rtl = font.script && isRtl();
    extra = font.script ? Math.round(font.size * 1.35) - nominal : 0;
    label.lift = Math.round(extra / 2); // per chi mette la scritta (origine in alto) secondo la sua altezza
    const { style } = label;
    style.align = rtl && align === 'left' ? 'right' : align;
    label.lineSpacing = font.script ? Math.min(lineSpacing, 2) : lineSpacing;
    const fontSize = `${font.size}px`;
    if (style.fontFamily !== font.family || style.fontSize !== fontSize) {
      style.fontFamily = font.family;
      style.fontSize = fontSize;
      style.testString = font.tall;
      style.update(true);
    }
    if (label.text === text) label.updateText();
    else proto.setText.call(label, text);
  };

  const show = (text) => {
    if (forced) {
      forced = false;
      label.style.wordWrapWidth = null;
    }
    apply(text, wanted);
    if (wrapped || label.style.wordWrapWidth) return;
    const room = maxWidth ?? label.scene.scale.width - SCREEN_MARGIN * 2;
    for (const smaller of [TEXT_SIZE.normal, TEXT_SIZE.small]) {
      if (label.width <= room) return;
      if (smaller < wanted) apply(text, smaller);
    }
    if (label.width > room) {
      forced = true;
      label.setWordWrapWidth(room, true);
    }
  };

  // una scritta centrata mandata a capo da noi ha anche le righe centrate (l'origine arriva dopo la creazione)
  label.setOrigin = (x, y) => {
    proto.setOrigin.call(label, x, y);
    if (align === 'left' && x === 0.5) {
      align = 'center';
      if (forced) label.setAlign('center');
    }
    return label;
  };
  label.setText = (value) => {
    show(tr(Array.isArray(value) ? value.join('\n') : value));
    return label;
  };
  label.setFontSize = (value) => {
    wanted = parseFloat(value);
    show(label.text);
    return label;
  };
  return label;
}
