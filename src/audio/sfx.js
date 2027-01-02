// Effetti sonori sintetizzati con Web Audio: nessun file da scaricare, funzionano offline.
// Su iOS l'audio parte solo dopo un tocco: unlockAudio() va chiamata al primo tocco (vedi main.js).
import { isSoundOn } from '../save.js';

let ctx = null;
let master = null;
let noiseBuffer = null;

export function unlockAudio() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  try {
    if (!ctx) {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = 0.3;
      master.connect(ctx.destination);
    }
    if (ctx.state !== 'running') {
      ctx.resume?.();
      // un suono muto fa partire davvero l'audio sui vecchi iOS
      const source = ctx.createBufferSource();
      source.buffer = ctx.createBuffer(1, 1, 22050);
      source.connect(ctx.destination);
      source.start(0);
    }
  } catch {
    // niente audio: il gioco funziona lo stesso
  }
}

const ready = () => ctx && ctx.state === 'running' && isSoundOn();

function envelope(t0, duration, volume, attack = 0.005) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  gain.connect(master);
  return gain;
}

function tone(freq, duration, { type = 'square', to = null, volume = 0.3, delay = 0 } = {}) {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + duration);
  osc.connect(envelope(t0, duration, volume));
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noise(duration, { volume = 0.4, delay = 0, from = 3000, to = 200 } = {}) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(to, t0 + duration);
  source.connect(filter).connect(envelope(t0, duration, volume));
  source.start(t0);
  source.stop(t0 + duration + 0.02);
}

const notes = (list, step, options) => list.forEach((f, i) => tone(f, step * 1.4, { ...options, delay: i * step }));

const SOUNDS = {
  jump: () => tone(330, 0.14, { to: 700, volume: 0.22 }),
  double: () => tone(440, 0.15, { to: 990, volume: 0.22 }),
  triple: () => notes([660, 880, 1320], 0.05, { volume: 0.2 }),
  coin: () => { tone(988, 0.07, { volume: 0.16 }); tone(1319, 0.2, { volume: 0.16, delay: 0.06 }); },
  stomp: () => { tone(380, 0.12, { to: 90, volume: 0.32 }); noise(0.08, { volume: 0.2 }); },
  hurt: () => tone(440, 0.4, { to: 70, type: 'sawtooth', volume: 0.25 }),
  explosion: () => { noise(0.6, { volume: 0.6, from: 2500, to: 60 }); tone(110, 0.4, { to: 35, type: 'triangle', volume: 0.45 }); },
  break: () => noise(0.18, { volume: 0.35, from: 4000, to: 400 }),
  powerup: () => notes([523, 659, 784, 1047, 1319], 0.06, { volume: 0.2 }),
  oneup: () => notes([659, 784, 1319, 1047, 1175, 1568], 0.07, { volume: 0.18 }),
  shrink: () => notes([784, 659, 523, 392], 0.06, { volume: 0.2 }),
  portal: () => {
    tone(180, 0.9, { to: 1400, type: 'sine', volume: 0.35 });
    tone(240, 0.9, { to: 1800, type: 'triangle', volume: 0.18, delay: 0.05 });
  },
  zone: () => notes([523, 659, 784, 1047], 0.12, { volume: 0.2, type: 'triangle' }),
  loop: () => tone(300, 0.7, { to: 1200, type: 'triangle', volume: 0.25 }),
  spring: () => tone(170, 0.32, { to: 900, type: 'sine', volume: 0.4 }),
  bump: () => tone(150, 0.09, { volume: 0.3 }),
  shoot: () => tone(900, 0.12, { to: 240, volume: 0.1 }),
  start: () => notes([392, 523, 659, 784], 0.08, { volume: 0.2 }),
  hit: () => { tone(620, 0.2, { to: 200, volume: 0.2 }); noise(0.06, { volume: 0.15 }); },
  flip: () => {
    tone(220, 0.6, { to: 880, type: 'sine', volume: 0.3 });
    tone(880, 0.6, { to: 220, type: 'triangle', volume: 0.15, delay: 0.06 });
  },
  crack: () => { noise(0.07, { volume: 0.3, from: 5000, to: 700 }); tone(160 + Math.random() * 80, 0.06, { volume: 0.18 }); },
  swipe: () => noise(0.09, { volume: 0.2, from: 1200, to: 6000 }),
  fall: () => tone(520, 0.4, { to: 110, type: 'triangle', volume: 0.3 }),
  gameover: () => notes([523, 392, 330, 262, 196], 0.22, { type: 'triangle', volume: 0.3 }),
  // Ayo Volley
  whistle: () => { tone(2100, 0.18, { type: 'triangle', volume: 0.22 }); tone(2100, 0.3, { type: 'triangle', volume: 0.22, delay: 0.22 }); },
  ball: () => { noise(0.06, { volume: 0.35, from: 2200, to: 300 }); tone(180, 0.08, { to: 90, type: 'triangle', volume: 0.3 }); },
  spike: () => { noise(0.16, { volume: 0.55, from: 5000, to: 200 }); tone(240, 0.16, { to: 60, volume: 0.3 }); },
  floor: () => { noise(0.1, { volume: 0.4, from: 1500, to: 120 }); tone(110, 0.12, { to: 50, type: 'triangle', volume: 0.35 }); },
  crowd: () => noise(1.1, { volume: 0.18, from: 1800, to: 600 }),
  tick: () => tone(1200, 0.03, { volume: 0.08 }),
  // handshake
  // Ayo Motorball: calcio al pallone (k: quanto è forte, 0-1), turbo preso, sirena del gol
  kick: (k = 0.5) => { noise(0.07 + k * 0.08, { volume: 0.18 + k * 0.4, from: 2600 + k * 2600, to: 220 }); tone(170 + k * 60, 0.1 + k * 0.08, { to: 60, type: 'triangle', volume: 0.25 + k * 0.25 }); },
  pad: () => tone(740, 0.09, { to: 1110, type: 'triangle', volume: 0.16 }),
  padBig: () => { noise(0.25, { volume: 0.2, from: 1500, to: 7000 }); notes([523, 784, 1047], 0.05, { volume: 0.15 }); },
  goal: () => {
    noise(1, { volume: 0.55, from: 3000, to: 60 });
    for (const f of [233, 294, 349]) tone(f, 1.3, { type: 'sawtooth', volume: 0.12, delay: 0.1 });
    noise(2.6, { volume: 0.2, from: 1900, to: 700, delay: 0.2 });
  },
  endWhistle: () => [0, 0.28, 0.56].forEach((d, i) => tone(2150, i < 2 ? 0.2 : 0.75, { type: 'triangle', volume: 0.22, delay: d })),
  clap: () => { // il "ciocco" del 5 perfetto: schiocco secco e brillante
    noise(0.05, { volume: 0.9, from: 9000, to: 2500 });
    noise(0.12, { volume: 0.35, from: 3500, to: 600, delay: 0.01 });
    tone(1500, 0.03, { to: 700, type: 'triangle', volume: 0.12 });
  },
  pat: () => noise(0.1, { volume: 0.12, from: 700, to: 160 }), // 5 moscio: un tocco sordo, niente ciocco
  whoosh: () => noise(0.22, { volume: 0.22, from: 600, to: 3500 }), // mano a vuoto
  bumpFist: () => { tone(240, 0.07, { to: 120, type: 'triangle', volume: 0.35 }); noise(0.05, { volume: 0.2, from: 1800, to: 300 }); },
  // Ayo Kart
  kartBeep: () => tone(587, 0.22, { type: 'square', volume: 0.18 }),
  kartGo: () => { tone(1175, 0.6, { type: 'square', volume: 0.18 }); tone(587, 0.6, { type: 'triangle', volume: 0.2 }); },
  railSwitch: () => { noise(0.05, { volume: 0.35, from: 5200, to: 900 }); tone(1500, 0.09, { to: 900, type: 'square', volume: 0.1 }); tone(1900, 0.16, { to: 1300, type: 'triangle', volume: 0.16, delay: 0.07 }); }, // scambio preso al volo
  boost: () => { noise(0.4, { volume: 0.32, from: 500, to: 5000 }); tone(160, 0.35, { to: 520, type: 'sawtooth', volume: 0.12 }); },
  lap: () => notes([784, 1047], 0.09, { volume: 0.18 }),
  finalLap: () => notes([523, 659, 784, 1047, 784, 1047, 1319], 0.09, { volume: 0.18 }),
  glide: () => tone(330, 0.5, { to: 990, type: 'sine', volume: 0.2 }),
  flash: () => { noise(0.12, { volume: 0.4, from: 9000, to: 3000 }); tone(2400, 0.3, { to: 600, type: 'sine', volume: 0.15 }); },
  spray: () => { noise(0.6, { volume: 0.4, from: 7500, to: 2500 }); noise(0.25, { volume: 0.25, from: 3000, to: 900, delay: 0.05 }); }, // lacca in faccia
  splash: () => { noise(0.6, { volume: 0.45, from: 2400, to: 150 }); tone(300, 0.3, { to: 80, type: 'sine', volume: 0.2 }); },
  // Ayo Battle
  throwBall: () => { noise(0.09, { volume: 0.16, from: 1400, to: 4200 }); tone(420, 0.09, { to: 220, type: 'triangle', volume: 0.16 }); },
  hitEnemy: () => { noise(0.05, { volume: 0.22, from: 4200, to: 900 }); tone(720, 0.07, { to: 420, volume: 0.13 }); },
  slash: () => { noise(0.12, { volume: 0.3, from: 9000, to: 1800 }); tone(2600, 0.14, { to: 1500, type: 'triangle', volume: 0.12 }); }, // colpo di katana
  superReady: () => notes([784, 988, 1175, 1568], 0.06, { volume: 0.18 }),
  alarm: () => notes([196, 147, 196, 147, 196, 147], 0.16, { type: 'sawtooth', volume: 0.2 }), // arriva un boss
  recall: (n = 0) => tone(392 * 1.189 ** n, 0.5, { type: 'sine', volume: 0.16 }), // si torna alla base (n: il secondo)
  zap: (n = 0) => { noise(0.07, { volume: 0.16 + n * 0.012, from: 5000 + n * 250, to: 900 }); tone(180 + n * 26, 0.1, { to: 90, type: 'sawtooth', volume: 0.09 }); }, // il fulmine di una torre (n: da quanti secondi)
  ray: () => { tone(1500, 0.28, { to: 130, type: 'sawtooth', volume: 0.16 }); tone(90, 0.3, { to: 45, type: 'square', volume: 0.14 }); noise(0.2, { volume: 0.3, from: 7000, to: 500 }); }, // il raggio del Palazzo
  wrench: (n = 0) => { noise(0.04, { volume: 0.3, from: 6000, to: 1500 }); tone(520 * 1.122 ** (n * 2), 0.14, { type: 'triangle', volume: 0.25 }); }, // un pezzo del veicolo montato (n: quale)
  cube: () => { tone(660, 0.08, { type: 'triangle', volume: 0.28 }); tone(990, 0.16, { type: 'triangle', volume: 0.28, delay: 0.07 }); },
  elimination: () => notes([523, 784, 1047], 0.08, { volume: 0.2 }),
};

// Contesto audio e volume generale, per chi fa suoni continui (es. il motore di Ayo Kart).
// null se l'audio non è ancora sbloccato o è spento nelle impostazioni.
export function getAudio() {
  return ready() ? { ctx, master } : null;
}

export function playSfx(name, ...args) {
  if (!ready()) return;
  try {
    SOUNDS[name]?.(...args);
  } catch {
    // un suono perso non deve fermare il gioco
  }
}
