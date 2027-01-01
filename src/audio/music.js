// Musichette sintetizzate con Web Audio, come gli effetti di sfx.js: nessun file da scaricare.
// Un brano è melodia (onda quadra), basso (triangolo) e batteria (rumore filtrato), scritto in ottavi.
// playMusic(nome) lo suona (in loop se `loop`) e restituisce { stop(fade) }; senza audio (spento nelle
// impostazioni o non ancora sbloccato) restituisce un oggetto che non fa niente.
import { getAudio } from './sfx.js';

const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 'C5', 'F#4', 'Bb3' -> frequenza in Hz
function freq(name) {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) return 0;
  const semi = NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
  return 440 * 2 ** ((semi - 69) / 12);
}

// [nota, ottavi] di fila; null = pausa
const seq = (...parts) => parts.flat();

const SONGS = {
  // Presentazione del circuito di Ayo Kart: fanfara breve (circa 4,4 s, quanto il volo sul circuito).
  kartIntro: {
    bpm: 150,
    melody: seq(
      [['G4', 1], ['C5', 1], ['E5', 1], ['G5', 2], ['E5', 1], ['G5', 2]],
      [['A5', 1], ['G5', 1], ['F5', 1], ['E5', 1], ['D5', 2], ['G5', 2]],
      [['C6', 6]],
    ),
    harmony: seq([[null, 16], ['E5', 6]]),
    bass: seq(
      [['C3', 1], ['C3', 1], ['G2', 1], ['C3', 1], ['C3', 1], ['C3', 1], ['G2', 1], ['C3', 1]],
      [['F2', 1], ['F2', 1], ['F2', 1], ['F2', 1], ['G2', 1], ['G2', 1], ['G2', 1], ['G2', 1]],
      [['C3', 6]],
    ),
    // k = cassa, s = rullante, h = charleston, c = piatto; un carattere per ottavo
    drums: 'khshkhsh' + 'khshkhss' + 'c',
    volume: 1,
  },
  // Classifica di Ayo Kart: motivetto allegro e rilassato, in loop finché si resta sulla classifica.
  kartStandings: {
    bpm: 120,
    loop: true,
    melody: seq(
      [['E5', 1], ['G5', 1], ['C6', 2], ['B5', 1], ['G5', 1], ['E5', 2]],
      [['A5', 2], ['C6', 1], ['B5', 1], ['A5', 2], ['E5', 2]],
      [['F5', 1], ['A5', 1], ['C6', 2], ['A5', 1], ['F5', 1], ['G5', 2]],
      [['B5', 2], ['A5', 1], ['G5', 1], ['D5', 2], ['G5', 1], [null, 1]],
    ),
    harmony: seq(
      [['G4', 4], ['E4', 4]], [['E4', 4], ['C5', 4]], [['A4', 4], ['F4', 4]], [['D5', 4], ['B4', 4]],
    ),
    bass: seq(...['C3', 'A2', 'F2', 'G2'].map((root) => {
      const up = root.replace(/\d$/, (o) => String(Number(o) + 1));
      return [[root, 1], [up, 1], [root, 1], [up, 1], [root, 1], [up, 1], [root, 1], [up, 1]];
    })),
    drums: 'k.s.khs.'.repeat(4),
    volume: 0.8,
  },
  // Partita di Ayo Battle: ritmo teso in minore, in loop, tenuto basso per far sentire i colpi.
  royale: {
    bpm: 132,
    loop: true,
    melody: seq(
      [['A4', 1], [null, 1], ['C5', 1], ['D5', 1], ['E5', 2], ['D5', 1], ['C5', 1]],
      [['A4', 1], [null, 1], ['C5', 1], ['A4', 1], ['G4', 2], [null, 2]],
      [['F4', 1], [null, 1], ['A4', 1], ['C5', 1], ['D5', 2], ['C5', 1], ['A4', 1]],
      [['B4', 2], ['G#4', 2], ['E4', 2], [null, 2]],
    ),
    bass: seq(...['A2', 'C3', 'F2', 'E2'].map((root) => [[root, 1], [root, 1], [null, 1], [root, 1], [root, 1], [null, 1], [root, 1], [root, 1]])),
    drums: 'k.h.s.hhk.k.s.h.'.repeat(2),
    volume: 0.5,
  },
  // Partita di Ayo Motorball: coro da stadio su una base veloce, in loop, tenuto basso.
  motorball: {
    bpm: 148,
    loop: true,
    melody: seq(
      [['E5', 1], ['E5', 1], [null, 1], ['E5', 1], ['G5', 2], ['A5', 2]],
      [['B5', 1], ['A5', 1], ['G5', 2], ['E5', 2], [null, 2]],
      [['C5', 1], ['C5', 1], [null, 1], ['C5', 1], ['E5', 2], ['G5', 2]],
      [['A5', 1], ['G5', 1], ['F#5', 2], ['D5', 2], [null, 2]],
    ),
    bass: seq(...['E2', 'G2', 'C2', 'D2'].map((root) => {
      const up = root.replace(/\d$/, (o) => String(Number(o) + 1));
      return [[root, 1], [root, 1], [up, 1], [root, 1], [root, 1], [up, 1], [root, 1], [up, 1]];
    })),
    drums: 'k.hhs.hkk.hks.hh'.repeat(2),
    volume: 0.45,
  },
};

let noiseBuffer = null;

function voice(ctx, out, t0, f, duration, type, volume) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f, t0);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.01);
  gain.gain.setValueAtTime(volume, t0 + Math.max(0.01, duration - 0.05));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(out);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function drum(ctx, out, t0, kind) {
  if (kind === 'k') {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t0);
    osc.frequency.exponentialRampToValueAtTime(45, t0 + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
    osc.connect(gain).connect(out);
    osc.start(t0);
    osc.stop(t0 + 0.18);
    return;
  }
  if (!noiseBuffer || noiseBuffer.sampleRate !== ctx.sampleRate) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const [type, f, length, volume] = {
    s: ['bandpass', 1800, 0.12, 0.28],
    h: ['highpass', 7000, 0.03, 0.08],
    c: ['highpass', 4000, 1.2, 0.18],
  }[kind] ?? [];
  if (!type) return;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = f;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  source.connect(filter).connect(gain).connect(out);
  source.start(t0);
  source.stop(t0 + length + 0.02);
}

// Mette in coda tutte le note del brano a partire da t0; restituisce la durata in secondi.
function schedule(ctx, out, song, t0) {
  const step = 60 / song.bpm / 2; // un ottavo
  const part = (notes, type, volume) => {
    let t = t0;
    for (const [note, eighths] of notes) {
      if (note) voice(ctx, out, t, freq(note), eighths * step * 0.95, type, volume);
      t += eighths * step;
    }
    return t - t0;
  };
  const length = part(song.melody, 'square', 0.1);
  part(song.harmony ?? [], 'triangle', 0.07);
  part(song.bass, 'triangle', 0.22);
  [...(song.drums ?? '')].forEach((kind, i) => drum(ctx, out, t0 + i * step, kind));
  return length;
}

const SILENT = { stop() {} };

export function playMusic(name) {
  const audio = getAudio();
  const song = SONGS[name];
  if (!audio || !song) return SILENT;
  const { ctx, master } = audio;
  try {
    const out = ctx.createGain();
    out.gain.value = song.volume ?? 1;
    out.connect(master);
    let stopped = false;
    let timer = null;
    let next = ctx.currentTime + 0.05;
    // i loop si mettono in coda un giro alla volta, poco prima che finisca quello che suona
    const queue = () => {
      if (stopped) return;
      next += schedule(ctx, out, song, next);
      if (song.loop) timer = setTimeout(queue, Math.max(0, (next - ctx.currentTime - 0.5) * 1000));
    };
    queue();
    return {
      // fade in secondi; le note già in coda continuano in silenzio e si fermano da sole
      stop(fade = 0.3) {
        if (stopped) return;
        stopped = true;
        clearTimeout(timer);
        const t = ctx.currentTime;
        out.gain.cancelScheduledValues(t);
        out.gain.setValueAtTime(out.gain.value, t);
        out.gain.linearRampToValueAtTime(0, t + fade);
        setTimeout(() => out.disconnect(), (fade + 0.1) * 1000);
      },
    };
  } catch {
    return SILENT;
  }
}
