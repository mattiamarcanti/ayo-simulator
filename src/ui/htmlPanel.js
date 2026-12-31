// Pannelli in HTML sopra il gioco, per le cose che Phaser non sa fare: scrivere testo (nome, codice di
// recupero) con la tastiera vera del telefono, e selezionare o copiare un testo.
// Stile come il resto del gioco: font pixel, colori della palette, pulsanti col bordo "3D".
// Un pannello copre tutto lo schermo (i tocchi non arrivano al gioco) e il contenuto si cambia con set().
import { COLORS, FONT } from '../config.js';
import { tr } from '../i18n.js';
import { scriptCss } from './text.js';

const STYLE_ID = 'ayo-panel-style';

// Phaser ascolta i tocchi anche su tutta la finestra (non solo sulla tela del gioco): senza fermarli qui,
// un tocco su un pulsante del pannello arriverebbe anche a quello che c'è sotto (es. "Chiudi" sopra la
// card di Ayo Volley la faceva partire). Si fermano sul pannello: i pulsanti del pannello funzionano uguale.
const BLOCKED_EVENTS = [
  'touchstart', 'touchmove', 'touchend', 'touchcancel',
  'mousedown', 'mousemove', 'mouseup',
  'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
  'wheel',
];

const CSS = `
.ayo-panel-layer {
  position: fixed; inset: 0; z-index: 20;
  display: flex; justify-content: center; align-items: flex-start;
  padding: calc(env(safe-area-inset-top, 0px) + 72px) 16px 16px;
  overflow-y: auto; -webkit-overflow-scrolling: touch;
}
.ayo-panel-layer.dim { background: rgba(26, 28, 44, 0.82); }
.ayo-panel {
  width: 100%; max-width: 360px;
  background: ${COLORS.slate}; color: ${COLORS.white};
  border: 2px solid ${COLORS.ink}; border-radius: 8px; box-shadow: 0 4px 0 ${COLORS.ink};
  padding: 16px; text-align: center;
  font-family: ${FONT}; font-size: 8px; line-height: 2;
}
.ayo-panel h2 { margin: 0 0 12px; font-size: 16px; font-weight: normal; line-height: 1.5; }
.ayo-panel p { margin: 0 0 12px; color: ${COLORS.mist}; }
.ayo-panel label { display: block; margin: 0 0 4px; color: ${COLORS.mist}; text-align: left; }
.ayo-panel input {
  display: block; width: 100%; margin: 0 0 12px; padding: 12px 8px;
  font-family: ${FONT}; font-size: 16px; text-align: center;
  color: ${COLORS.white}; background: ${COLORS.ink};
  border: 2px solid ${COLORS.slateLight}; border-radius: 6px; outline: none;
  -webkit-user-select: text; user-select: text; touch-action: manipulation;
}
.ayo-panel input:focus { border-color: ${COLORS.gold}; }
.ayo-panel .error { margin: 0 0 12px; color: ${COLORS.orange}; }
.ayo-panel .error:empty { display: none; }
.ayo-panel button, .ayo-panel a.btn {
  display: block; width: 100%; min-height: 48px; margin: 0 0 12px; padding: 8px;
  font-family: ${FONT}; font-size: 8px; line-height: 2;
  color: ${COLORS.ink}; background: ${COLORS.grass};
  border: 2px solid ${COLORS.ink}; border-radius: 6px; box-shadow: 0 4px 0 ${COLORS.ink};
  cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;
  text-decoration: none;
}
.ayo-panel button:active, .ayo-panel a.btn:active { transform: translateY(4px); box-shadow: none; }
.ayo-panel button.gold, .ayo-panel a.btn.gold { color: ${COLORS.ink}; background: ${COLORS.gold}; }
.ayo-panel .highlight { color: ${COLORS.gold}; }
.ayo-panel button.secondary { color: ${COLORS.white}; background: ${COLORS.slateLight}; }
.ayo-panel button.danger { color: ${COLORS.white}; background: ${COLORS.red}; }
.ayo-panel button.link {
  min-height: 44px; margin: 0; background: none; border: none; box-shadow: none;
  color: ${COLORS.mist}; text-decoration: underline;
}
.ayo-panel button:disabled { opacity: 0.5; transform: none; box-shadow: 0 4px 0 ${COLORS.ink}; }
.ayo-panel > :last-child { margin-bottom: 0; }
.ayo-panel [hidden] { display: none !important; }
.ayo-panel .rows { max-height: 50vh; margin: 0 0 12px; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; text-align: start; }
.ayo-panel .rows > div { display: flex; align-items: center; gap: 8px; margin: 0 0 6px; padding: 8px; background: ${COLORS.ink}; border: 2px solid ${COLORS.ink}; border-radius: 6px; }
.ayo-panel .rows > div.me { border-color: ${COLORS.gold}; }
.ayo-panel .rows .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ayo-panel .rows .values { flex: none; text-align: end; color: ${COLORS.gold}; }
.ayo-panel .rows .values span { display: block; }
.ayo-panel .rows .values span + span { color: ${COLORS.mist}; }
${scriptCss('.ayo-panel')}
.ayo-panel button.language { font-size: 16px !important; line-height: 1.4; }
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.append(style);
}

// Elemento HTML con testo e attributi.
function el(tag, { className, text, ...attrs } = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = tr(text);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) node.setAttribute(key, value);
  }
  return node;
}

export const isPanelOpen = () => document.querySelector('.ayo-panel-layer') !== null;

// Apre un pannello. `dim` oscura il gioco dietro (nelle Impostazioni); senza, il gioco resta visibile.
export function openPanel({ dim = false } = {}) {
  ensureStyle();
  const layer = el('div', { className: `ayo-panel-layer${dim ? ' dim' : ''}` });
  const box = el('div', { className: 'ayo-panel' });
  layer.append(box);
  for (const type of BLOCKED_EVENTS) layer.addEventListener(type, (event) => event.stopPropagation());
  document.body.append(layer);
  return {
    box,
    // Sostituisce il contenuto (i null si saltano).
    set(...nodes) {
      box.replaceChildren(...nodes.filter(Boolean));
      layer.scrollTop = 0;
    },
    close() {
      layer.remove();
    },
  };
}

export const title = (text) => el('h2', { text });
export const para = (text) => el('p', { text });
export const errorLine = () => el('div', { className: 'error', role: 'alert' });

// Elenco che scorre, una riga per giocatore: [{ name (mai tradotto), values: [testi], me (riga evidenziata) }].
export function playerRows(list) {
  const box = el('div', { className: 'rows' });
  for (const { name, values, me } of list) {
    const line = el('div', { className: me ? 'me' : undefined });
    const label = el('span', { className: 'name', dir: 'auto' });
    label.textContent = name;
    const side = el('div', { className: 'values' });
    side.append(...values.map((text) => el('span', { text })));
    line.append(label, side);
    box.append(line);
  }
  return box;
}

export function button(label, onClick, variant = '') {
  const node = el('button', { className: variant, text: label, type: 'button' });
  node.addEventListener('click', (event) => {
    event.preventDefault();
    if (!node.disabled) onClick?.();
  });
  return node;
}

// Pulsante che apre un sito esterno (es. PayPal): un link vero, così anche dall'app sulla Home di
// iPhone si apre in Safari. onClick facoltativo, chiamato prima di aprire il link.
export function linkButton(label, href, onClick, variant = '') {
  const node = el('a', { className: `btn ${variant}`.trim(), text: label, href, target: '_blank', rel: 'noopener noreferrer' });
  node.addEventListener('click', () => onClick?.());
  return node;
}

// Casella di testo con etichetta: { label, value, placeholder, maxLength, caps ('words' | 'characters') }.
export function field({ label, value = '', placeholder = '', maxLength = 32, caps = 'none' }) {
  const id = `ayo-field-${Math.random().toString(36).slice(2)}`;
  const input = el('input', {
    id,
    type: 'text',
    placeholder: tr(placeholder),
    maxlength: maxLength,
    autocomplete: 'off',
    autocorrect: 'off',
    autocapitalize: caps,
    spellcheck: 'false',
    enterkeyhint: 'done',
  });
  input.value = value;
  // i tasti non arrivano a Phaser, che potrebbe bloccarne qualcuno (es. lo spazio, se un minigioco lo usa)
  for (const type of ['keydown', 'keyup', 'keypress']) input.addEventListener(type, (event) => event.stopPropagation());
  const wrap = document.createDocumentFragment();
  if (label) wrap.append(el('label', { for: id, text: label }));
  wrap.append(input);
  return { node: wrap, input };
}

// Durante una richiesta: pulsanti spenti e il testo di quello premuto diventa "Un attimo…".
export async function busy(panel, pressed, task) {
  const buttons = [...panel.box.querySelectorAll('button')];
  const label = pressed.textContent;
  buttons.forEach((b) => { b.disabled = true; });
  pressed.textContent = tr('Un attimo…');
  try {
    return await task();
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
    pressed.textContent = label;
  }
}

// Invio dalla tastiera = tocco sul pulsante.
export function submitOnEnter(inputs, target) {
  for (const input of inputs) {
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      input.blur();
      target.click();
    });
  }
}
