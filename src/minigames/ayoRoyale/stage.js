// Ayo Battle: lo schermo in orizzontale. Il resto del gioco è in verticale, quindi la partita sta in un livello
// HTML sopra Phaser, con la tela del 3D, una tela per comandi e scritte (hud.js) e i pannelli (pausa, fine).
//
// Se il telefono è in verticale (l'app di Android è bloccata così, e su iPhone lo è col blocco rotazione)
// tutto il livello è girato di 90°: basta girare il telefono in mano. Se invece lo schermo ruota da solo, il
// livello si raddrizza. In tutti e due i casi si tiene il telefono allo stesso modo.
//
// Qui ci sono anche i comandi: joystick sinistro (movimento), joystick destro (attacco: trascinando si mira,
// un tocco veloce mira da solo), pulsante giallo (Super, stesso modo). Col mouse e la tastiera: WASD o
// frecce per muoversi, clic per sparare verso il puntatore, tasto destro o Spazio per la Super.
import { unlockAudio } from '../../audio/sfx.js';
import { COLORS, FONT } from '../../config.js';
import { tr } from '../../i18n.js';
import { scriptCss } from '../../ui/text.js';
import { getSafeArea } from '../../ui/safeArea.js';

const STYLE_ID = 'ayo-royale-style';
const DEAD = 13; // pixel: sotto non si sta mirando (rilasciando qui dopo aver mirato si annulla)
const SUPER_DEAD = 22; // sul pulsante della Super di più: un tocco un po' mosso resta un tocco
export const STICK_R = 50; // raggio dei joystick
export const SUPER_R = 31;
export const HOME_R = 19; // BASE (Battaglia a Squadre)
export const SWAP_R = 27; // CAMBIO (Doppia Sopravvivenza) e veicolo (Battaglia a Squadre)

const CSS = `
body.ayo-royale-on #rotate-msg { display: none !important; }
.royale-stage { position: fixed; inset: 0; z-index: 15; overflow: hidden; background: ${COLORS.ink}; touch-action: none; }
.royale-view { position: absolute; left: 0; top: 0; transform-origin: 0 0; overflow: hidden; touch-action: none; }
.royale-view canvas { position: absolute; left: 0; top: 0; display: block; touch-action: none; }
.royale-ui { position: absolute; inset: 0; pointer-events: none; font-family: ${FONT}; color: ${COLORS.white}; }
.royale-ui button {
  pointer-events: auto; min-width: 44px; min-height: 44px; padding: 8px 16px; cursor: pointer;
  font-family: ${FONT}; font-size: 8px; line-height: 1.5; color: ${COLORS.white}; background: ${COLORS.slateLight};
  border: 2px solid ${COLORS.ink}; border-radius: 6px; box-shadow: 0 4px 0 ${COLORS.ink};
  touch-action: manipulation; -webkit-tap-highlight-color: transparent;
}
.royale-ui button:active { transform: translateY(4px); box-shadow: none; }
.royale-ui button.green { background: ${COLORS.grass}; color: ${COLORS.ink}; }
.royale-ui button.red { background: ${COLORS.red}; }
.royale-ui .corner { position: absolute; opacity: 0.85; padding: 8px; }
.royale-ui .veil {
  position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: auto;
  background: rgba(26, 28, 44, 0.6);
}
.royale-ui .veil.clear { background: linear-gradient(rgba(26, 28, 44, 0.75), rgba(26, 28, 44, 0.15) 45%, rgba(26, 28, 44, 0.75)); }
.royale-ui .box { max-width: 420px; padding: 18px 24px; text-align: center; background: rgba(51, 60, 87, 0.96); border: 2px solid ${COLORS.ink}; border-radius: 8px; box-shadow: 0 4px 0 ${COLORS.ink}; }
.royale-ui .veil.clear .box { max-width: 96%; padding: 18px 0; background: none; border: none; box-shadow: none; text-shadow: 0 2px 0 ${COLORS.ink}; }
.royale-ui .veil.dark { background: rgba(26, 28, 44, 0.84); }
.royale-ui h2 { margin: 0 0 10px; font-size: 24px; font-weight: normal; line-height: 1.4; }
.royale-ui h2.gold { color: ${COLORS.gold}; }
.royale-ui h2.map { margin: 0; text-wrap: balance; font-variant-ligatures: none; }
.royale-ui h2.place { margin-bottom: 14px; }
.royale-ui p { margin: 0 0 12px; font-size: 8px; line-height: 2; color: ${COLORS.mist}; }
.royale-ui p.light { color: ${COLORS.white}; }
.royale-ui .row { display: flex; gap: 12px; justify-content: center; margin-top: 4px; }
.royale-ui .row button { flex: 1; white-space: nowrap; }
.royale-ui .stats { display: flex; gap: 22px; justify-content: center; margin: 4px 0 16px; font-size: 16px; }
.royale-ui .stats span { display: block; margin-top: 8px; font-size: 8px; color: ${COLORS.mist}; }
.royale-ui .standings { width: min(94%, 640px); text-align: center; }
.royale-ui .standings ol { display: grid; grid-template: repeat(5, 34px) / 1fr 1fr; grid-auto-flow: column; gap: 4px 12px; margin: 0 0 12px; padding: 0; list-style: none; }
.royale-ui .standings li { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 10px; font-size: 8px; background: rgba(51, 60, 87, 0.9); border-radius: 6px; }
.royale-ui .standings li.me { background: #2f5fae; }
.royale-ui .standings li.me .kills { color: #fff; }
.royale-ui .standings b { flex: none; width: 32px; font-size: 16px; font-weight: normal; text-align: left; }
.royale-ui .standings canvas { position: static; flex: none; width: 30px; height: 30px; object-fit: contain; image-rendering: pixelated; }
.royale-ui .standings .name { flex: 1; min-width: 0; line-height: 1.5; text-align: left; }
.royale-ui .standings .kills { flex: none; color: ${COLORS.mist}; }
.royale-ui .standings .num { flex: none; text-align: center; }
.royale-ui .standings.teams li { gap: 3px; padding: 0 6px; }
.royale-ui .standings li.head { background: none; color: ${COLORS.mist}; }
.royale-ui .standings li.head .num { white-space: nowrap; }
.royale-ui .standings button { min-width: 200px; }
.royale-ui .cards { display: flex; gap: 12px; justify-content: center; }
.royale-ui .cards button { display: flex; flex-direction: column; align-items: center; gap: 10px; width: 164px; padding: 14px 10px; background: ${COLORS.slate}; border-color: ${COLORS.gold}; }
.royale-ui .cards canvas { position: static; width: 48px; height: 48px; image-rendering: pixelated; }
.royale-ui .cards b { font-weight: normal; color: ${COLORS.gold}; }
.royale-ui .cards span { line-height: 1.8; }
.royale-ui .cards i { margin-top: auto; font-style: normal; color: ${COLORS.mist}; }
.royale-ui .choose { width: 96%; text-align: center; }
.royale-ui .choose h2 { font-size: 16px; }
.royale-ui .blink { animation: royale-blink 1s steps(2) infinite; }
.royale-ui .phone { display: inline-block; width: 22px; height: 40px; margin: 0 0 14px; border: 3px solid ${COLORS.white}; border-radius: 6px; animation: royale-turn 2.2s ease-in-out infinite; }
@keyframes royale-blink { 50% { opacity: 0.25; } }
@keyframes royale-turn { 0%, 25% { transform: rotate(0deg); } 60%, 100% { transform: rotate(-90deg); } }
${scriptCss('.royale-ui')}
`;

const STOPPED = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mousemove', 'mouseup', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'contextmenu'];

export class Stage {
  // on: { attack(aim), super(aim), resize(), key(code), swap() (facoltativo: pulsante CAMBIO o del veicolo),
  // home() (facoltativo: pulsante BASE, nella Doppia Sopravvivenza quello del veicolo) }; aim = { dir, power (0-1) }, { auto: true } o
  // { point: { x, y } } (mouse).
  constructor({ canvas, on }) {
    this.on = on;
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.append(style);
    }
    document.body.classList.add('ayo-royale-on');
    this.root = document.createElement('div');
    this.root.className = 'royale-stage';
    this.view = document.createElement('div');
    this.view.className = 'royale-view';
    this.canvas = canvas;
    this.hudCanvas = document.createElement('canvas');
    this.ui = document.createElement('div');
    this.ui.className = 'royale-ui';
    this.view.append(canvas, this.hudCanvas, this.ui);
    this.root.append(this.view);
    document.body.append(this.root);
    Object.assign(canvas.style, { visibility: 'visible' });
    this.enabled = false;
    this.move = null; // { id, x0, y0, x, y }
    this.aim = null; // { id, x0, y0, x, y, aiming, isSuper }
    this.mouse = null; // { x, y, down, isSuper }
    this.keys = new Set();
    this.superReady = () => false;
    this.swapReady = () => true; // il pulsante on.swap c'è? (quello del veicolo solo quando è pronto)
    this.homeReady = () => true;
    this.homeR = HOME_R; // grandezza del pulsante on.home
    this.listen();
    this.layout();
  }

  // ------------------------------------------------------------------ misure

  layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const s = getSafeArea();
    this.rotated = h > w;
    this.W = this.rotated ? h : w;
    this.H = this.rotated ? w : h;
    this.portraitW = w;
    // girato: l'alto del gioco è il lato destro del telefono
    this.safe = this.rotated ? { top: s.right, right: s.bottom, bottom: s.left, left: s.top } : s;
    Object.assign(this.view.style, {
      width: `${this.W}px`, height: `${this.H}px`,
      transform: this.rotated ? `translateX(${w}px) rotate(90deg)` : 'none',
    });
    const pr = Math.min(3, window.devicePixelRatio || 1);
    this.hudCanvas.width = Math.round(this.W * pr);
    this.hudCanvas.height = Math.round(this.H * pr);
    Object.assign(this.hudCanvas.style, { width: `${this.W}px`, height: `${this.H}px` });
    this.hudScale = pr;
    // comandi: centri dei joystick e della Super
    const small = this.H < 340 ? 0.9 : 1;
    this.moveHome = { x: Math.max(this.safe.left, 14) + 88 * small, y: this.H - Math.max(this.safe.bottom, 12) - 80 * small };
    this.aimHome = { x: this.W - Math.max(this.safe.right, 14) - 84 * small, y: this.H - Math.max(this.safe.bottom, 12) - 84 * small };
    this.superHome = { x: this.aimHome.x - 104 * small, y: this.aimHome.y + 32 * small };
    this.swapHome = { x: this.aimHome.x - 86 * small, y: this.aimHome.y - 58 * small };
    this.swapTop = this.swapHome.y - SWAP_R - 4; // fin qui arrivano gli schermetti della Battaglia a Squadre (teamWatch.js)
    this.homeButton = { x: this.aimHome.x + 26 * small, y: this.aimHome.y - 92 * small };
  }

  // Dal punto dello schermo a quello della vista.
  local(event) {
    return this.rotated ? { x: event.clientY, y: this.portraitW - event.clientX } : { x: event.clientX, y: event.clientY };
  }

  // ------------------------------------------------------------------ tocchi, mouse e tastiera

  listen() {
    const el = this.root;
    // niente arriva a Phaser, che ascolta su tutta la finestra
    for (const type of STOPPED) {
      el.addEventListener(type, (event) => {
        event.stopPropagation();
        if (type === 'contextmenu' || type === 'touchmove' || type === 'wheel') event.preventDefault();
      }, { passive: false });
    }
    this.hudCanvas.addEventListener('pointerdown', (e) => this.down(e));
    this.hudCanvas.addEventListener('pointermove', (e) => this.moved(e));
    this.hudCanvas.addEventListener('pointerup', (e) => this.up(e));
    this.hudCanvas.addEventListener('pointercancel', (e) => this.cancel(e));
    el.addEventListener('pointerdown', unlockAudio);
    this.onKey = (e) => {
      const isDown = e.type === 'keydown';
      if (/^(Arrow|Space|Key[WASD])/.test(e.code)) e.preventDefault();
      if (isDown && !e.repeat) this.on.key?.(e.code);
      if (isDown) this.keys.add(e.code);
      else this.keys.delete(e.code);
    };
    this.onResize = () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        this.release();
        this.layout();
        this.on.resize?.();
      }, 120);
    };
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKey);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
  }

  // Lascia tutti i comandi (pausa, telefono girato, fine partita).
  release() {
    this.move = this.aim = null;
    if (this.mouse) this.mouse.down = false;
    this.keys.clear();
  }

  // Lascia solo la mira: chi sta muovendo il joystick continua.
  dropAim() {
    this.aim = null;
    if (this.mouse) this.mouse.down = false;
  }

  down(e) {
    if (!this.enabled) return;
    e.preventDefault();
    const p = this.local(e);
    if (this.on.swap && this.swapReady() && Math.hypot(p.x - this.swapHome.x, p.y - this.swapHome.y) < SWAP_R + 6) {
      this.on.swap();
      return;
    }
    if (this.on.home && this.homeReady() && Math.hypot(p.x - this.homeButton.x, p.y - this.homeButton.y) < this.homeR + 6) {
      this.on.home();
      return;
    }
    if (e.pointerType === 'mouse') {
      this.mouse = { ...p, down: true, isSuper: e.button === 2 };
      if (this.onSuperButton(p)) Object.assign(this.mouse, { isSuper: true, auto: true });
      return;
    }
    try {
      this.hudCanvas.setPointerCapture(e.pointerId);
    } catch {
      // puntatore già sparito
    }
    const onSuper = Math.hypot(p.x - this.superHome.x, p.y - this.superHome.y) < SUPER_R + 12;
    if (p.x < this.W * 0.45) {
      if (this.move) return;
      // il joystick nasce sotto il dito, ma non troppo vicino ai bordi
      const x0 = Math.max(this.safe.left + STICK_R * 0.8, p.x);
      const y0 = Math.min(this.H - this.safe.bottom - STICK_R * 0.8, Math.max(STICK_R, p.y));
      this.move = { id: e.pointerId, x0, y0, x: p.x, y: p.y };
    } else if (!this.aim) {
      if (onSuper && !this.superReady()) return;
      // si conta da dove si è appoggiato il dito, non dal centro del pulsante: se no un tocco un po' di lato
      // sembrava una mira da quella parte
      this.aim = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, dead: onSuper ? SUPER_DEAD : DEAD, aiming: false, isSuper: onSuper };
    }
  }

  moved(e) {
    const p = this.local(e);
    if (e.pointerType === 'mouse') {
      this.mouse = { ...(this.mouse ?? { down: false }), ...p };
      return;
    }
    const m = this.move;
    if (m && m.id === e.pointerId) {
      m.x = p.x;
      m.y = p.y;
      // la base segue il dito se va troppo lontano: si cambia direzione in fretta
      const d = Math.hypot(m.x - m.x0, m.y - m.y0);
      const max = STICK_R * 1.25;
      if (d > max) {
        m.x0 += ((m.x - m.x0) / d) * (d - max);
        m.y0 += ((m.y - m.y0) / d) * (d - max);
      }
    }
    const a = this.aim;
    if (a && a.id === e.pointerId) {
      a.x = p.x;
      a.y = p.y;
      if (Math.hypot(a.x - a.x0, a.y - a.y0) > a.dead) a.aiming = true;
    }
  }

  up(e) {
    if (e.pointerType === 'mouse') {
      const m = this.mouse;
      if (m?.down && this.enabled) this.on[m.isSuper ? 'super' : 'attack'](m.auto && this.onSuperButton(m) ? { auto: true } : { point: this.local(e) });
      if (m) m.down = false;
      return;
    }
    if (this.move?.id === e.pointerId) this.move = null;
    const a = this.aim;
    if (a?.id !== e.pointerId) return;
    this.aim = null;
    if (!this.enabled) return;
    const send = this.on[a.isSuper ? 'super' : 'attack'];
    const v = this.vector(a);
    if (!a.aiming) send({ auto: true });
    else if (v) send(v);
    // trascinato e riportato al centro: annullato
  }

  cancel(e) {
    if (this.move?.id === e.pointerId) this.move = null;
    if (this.aim?.id === e.pointerId) this.aim = null;
    if (e.pointerType === 'mouse' && this.mouse) this.mouse.down = false;
  }

  vector(a) {
    const dx = a.x - a.x0;
    const dy = a.y - a.y0;
    const d = Math.hypot(dx, dy);
    return d <= a.dead ? null : { dir: Math.atan2(dy, dx), power: Math.min(1, (d - a.dead) / (STICK_R - a.dead)) };
  }

  onSuperButton(p) {
    return Math.hypot(p.x - this.superHome.x, p.y - this.superHome.y) < SUPER_R;
  }

  // Movimento voluto { x, z }, lungo al massimo 1.
  readMove() {
    if (this.move) {
      const dx = this.move.x - this.move.x0;
      const dy = this.move.y - this.move.y0;
      const d = Math.hypot(dx, dy);
      if (d < 7) return { x: 0, z: 0 };
      // basta spostare poco il pollice per andare alla velocità piena
      const k = Math.min(1, d / (STICK_R * 0.55)) / d;
      return { x: dx * k, z: dy * k };
    }
    const k = this.keys;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const z = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
    const d = Math.hypot(x, z) || 1;
    return { x: x / d, z: z / d };
  }

  // La mira in corso: { dir, power, isSuper } o { point, isSuper } (mouse), { auto, isSuper } tenendo premuta la Super
  // senza trascinare, o null.
  readAim() {
    if (this.aim?.aiming) {
      const v = this.vector(this.aim);
      return v && { ...v, isSuper: this.aim.isSuper };
    }
    if (this.aim?.isSuper || (this.mouse?.down && this.mouse.auto && this.onSuperButton(this.mouse))) return { auto: true, isSuper: true };
    if (this.mouse?.down) return { point: this.mouse, isSuper: this.mouse.isSuper };
    return null;
  }

  // ------------------------------------------------------------------ pannelli

  // Elemento HTML nella vista: nodi { tag, className, text, onClick, children, style }; image (con
  // tag 'canvas') è l'immagine da copiarci dentro.
  add(node) {
    const build = ({ tag = 'div', className = '', text, onClick, children = [], style, image }) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (text !== undefined) el.textContent = tr(text);
      if (style) Object.assign(el.style, style);
      if (image) {
        el.width = image.width;
        el.height = image.height;
        el.getContext('2d').drawImage(image, 0, 0);
      }
      if (tag === 'button') el.type = 'button';
      if (onClick) {
        el.addEventListener('click', (event) => {
          event.stopPropagation();
          onClick();
        });
      }
      el.append(...children.filter(Boolean).map(build));
      return el;
    };
    const el = build(node);
    this.ui.append(el);
    return el;
  }

  destroy() {
    clearTimeout(this.resizeTimer);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKey);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    document.body.classList.remove('ayo-royale-on');
    this.canvas.remove();
    this.root.remove();
  }
}
