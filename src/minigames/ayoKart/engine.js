// Rumore del motore del mezzo di Ayo (sintetizzato con Web Audio, come gli altri suoni del gioco):
// due oscillatori il cui tono sale con la velocità. La moto d'acqua ha un motore più acuto e, sotto, il
// fruscio dell'acqua (rumore filtrato che cresce con la velocità); il kart sull'erba fa un po' di rumore
// di ghiaia. La navicella ronza: due onde morbide un po' stonate tra loro (battimento) e un soffio leggero.
import { getAudio } from '../../audio/sfx.js';

export class EngineSound {
  // vehicle: 'kart', 'jetski' o 'ship'
  constructor(vehicle = 'kart') {
    this.jet = vehicle === 'jetski';
    this.ship = vehicle === 'ship';
    this.nodes = null;
  }

  start() {
    const audio = getAudio();
    if (!audio || this.nodes) return;
    const { ctx, master } = audio;
    try {
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(master);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      filter.connect(out);
      const a = ctx.createOscillator();
      a.type = this.ship ? 'triangle' : 'sawtooth';
      const b = ctx.createOscillator();
      b.type = this.ship ? 'sine' : this.jet ? 'triangle' : 'square';
      const bGain = ctx.createGain();
      bGain.gain.value = 0.4;
      a.connect(filter);
      b.connect(bGain).connect(filter);
      a.start();
      b.start();
      // acqua (moto d'acqua) o ghiaia (kart sull'erba): rumore filtrato
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = this.jet ? 'lowpass' : this.ship ? 'highpass' : 'bandpass';
      band.frequency.value = this.jet ? 900 : this.ship ? 3000 : 1200;
      band.Q.value = this.jet ? 0.7 : 1.5;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(band).connect(noiseGain).connect(master);
      noise.start();
      this.nodes = { ctx, out, filter, a, b, noise, band, noiseGain };
    } catch {
      this.nodes = null;
    }
  }

  // speed in m/s; boosting e offroad dal mezzo del giocatore
  update(speed, { boosting = false, offroad = false, running = true } = {}) {
    if (!this.nodes) this.start();
    const n = this.nodes;
    if (!n) return;
    const t = n.ctx.currentTime;
    const v = Math.min(1, speed / 25);
    const f = (this.ship ? 120 + speed * 9 : this.jet ? 90 + speed * 7 : 55 + speed * 5.2) + (boosting ? 30 : 0);
    n.a.frequency.setTargetAtTime(f, t, 0.06);
    n.b.frequency.setTargetAtTime(f * (this.ship ? 1.506 : this.jet ? 1.5 : 0.5), t, 0.06);
    n.filter.frequency.setTargetAtTime(500 + speed * 45 + (boosting ? 600 : 0), t, 0.08);
    // volume del motore (abbassato di circa un terzo: era 0.05 + v * 0.05)
    n.out.gain.setTargetAtTime(running ? 0.032 + v * 0.032 : 0, t, 0.1);
    let water = 0;
    if (running) water = this.jet ? 0.02 + v * 0.06 + (offroad ? 0.02 : 0) : this.ship ? 0.008 + v * 0.02 : offroad ? v * 0.033 : 0;
    n.noiseGain.gain.setTargetAtTime(water, t, 0.08);
    if (this.jet) n.band.frequency.setTargetAtTime(600 + speed * 60, t, 0.1);
  }

  silence() {
    const n = this.nodes;
    if (!n) return;
    n.out.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
    n.noiseGain.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
  }

  stop() {
    const n = this.nodes;
    if (!n) return;
    try {
      n.a.stop();
      n.b.stop();
      n.noise.stop();
      n.out.disconnect();
      n.noiseGain.disconnect();
    } catch {
      // già fermo
    }
    this.nodes = null;
  }
}
