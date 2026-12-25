// Rumore del motore del mezzo di Ayo (sintetizzato con Web Audio, come gli altri suoni del gioco):
// due oscillatori il cui tono sale con la velocità. La moto d'acqua ha un motore più acuto e, sotto, il
// fruscio dell'acqua (rumore filtrato che cresce con la velocità); il kart sull'erba fa un po' di rumore
// di ghiaia. La navicella ronza: due onde morbide un po' stonate tra loro (battimento) e un soffio leggero.
// Il deltaplano non ha motore: si sente solo il vento, più forte e più acuto con la velocità. Nemmeno il carrello da
// miniera: rotola sulle rotaie (rumore basso) col "tu-tum" delle giunture, più fitto con la velocità. La
// motoslitta ha un motore a due tempi, tra quello del kart e quello della moto d'acqua. Il buggy ha un motore
// grosso e basso, il quad uno più nervoso e, nel fango, il rumore delle ruote.
import { getAudio } from '../../audio/sfx.js';

export class EngineSound {
  // vehicle: 'kart', 'jetski', 'ship', 'hangglider', 'minecart', 'snowmobile', 'buggy' o 'quad'
  constructor(vehicle = 'kart') {
    this.jet = vehicle === 'jetski';
    this.ship = vehicle === 'ship';
    this.wind = vehicle === 'hangglider';
    this.cart = vehicle === 'minecart';
    this.sled = vehicle === 'snowmobile';
    this.buggy = vehicle === 'buggy';
    this.quad = vehicle === 'quad';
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
      band.type = this.jet || this.cart ? 'lowpass' : this.ship ? 'highpass' : 'bandpass';
      band.frequency.value = this.jet ? 900 : this.ship ? 3000 : this.wind ? 400 : 1200;
      band.Q.value = this.jet || this.wind ? 0.7 : 1.5;
      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;
      noise.connect(band).connect(noiseGain).connect(master);
      noise.start();
      this.nodes = { ctx, out, filter, a, b, noise, band, noiseGain };
      // giunture delle rotaie: il volume del rotolio pulsa
      if (this.cart) {
        const beat = ctx.createOscillator();
        beat.type = 'sawtooth';
        beat.frequency.value = 1;
        const beatGain = ctx.createGain();
        beatGain.gain.value = 0;
        beat.connect(beatGain).connect(noiseGain.gain);
        beat.start();
        Object.assign(this.nodes, { beat, beatGain });
      }
    } catch {
      this.nodes = null;
    }
  }

  // speed in m/s; boosting e offroad dal mezzo del giocatore
  // grounded: false mentre il mezzo è in aria (il carrello non fa rumore)
  update(speed, { boosting = false, offroad = false, running = true, grounded = true } = {}) {
    if (!this.nodes) this.start();
    const n = this.nodes;
    if (!n) return;
    const t = n.ctx.currentTime;
    const v = Math.min(1, speed / 25);
    const f = (this.ship ? 120 + speed * 9 : this.jet ? 90 + speed * 7 : this.sled ? 74 + speed * 6.4 : this.buggy ? 42 + speed * 4.1 : this.quad ? 64 + speed * 5.8 : 55 + speed * 5.2) + (boosting ? 30 : 0);
    n.a.frequency.setTargetAtTime(f, t, 0.06);
    n.b.frequency.setTargetAtTime(f * (this.ship ? 1.506 : this.jet ? 1.5 : 0.5), t, 0.06);
    n.filter.frequency.setTargetAtTime(500 + speed * 45 + (boosting ? 600 : 0), t, 0.08);
    // volume del motore (abbassato di circa un terzo: era 0.05 + v * 0.05)
    n.out.gain.setTargetAtTime(running && !this.wind && !this.cart ? 0.032 + v * 0.032 : 0, t, 0.1);
    let water = 0;
    if (running) water = this.jet ? 0.02 + v * 0.06 + (offroad ? 0.02 : 0) : this.ship ? 0.008 + v * 0.02 : offroad ? v * 0.033 : 0;
    if (this.wind && running) water = 0.012 + v * 0.075 + (boosting ? 0.03 : 0);
    if ((this.buggy || this.quad) && running) water = v * (offroad ? 0.045 : 0.012);
    if (this.sled && running) water = v * (offroad ? 0.04 : 0.014);
    if (this.cart) {
      const roll = running && grounded ? v * 0.11 : 0;
      water = roll;
      n.beatGain.gain.setTargetAtTime(roll * 0.8, t, 0.04);
      n.beat.frequency.setTargetAtTime(Math.max(0.5, speed / 2.8), t, 0.08);
      n.band.frequency.setTargetAtTime(260 + speed * 22 + (boosting ? 300 : 0), t, 0.1);
    }
    n.noiseGain.gain.setTargetAtTime(water, t, 0.08);
    if (this.wind) n.band.frequency.setTargetAtTime(280 + speed * 28 + (boosting ? 350 : 0), t, 0.15);
    if (this.jet) n.band.frequency.setTargetAtTime(600 + speed * 60, t, 0.1);
  }

  silence() {
    const n = this.nodes;
    if (!n) return;
    n.out.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
    n.noiseGain.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
    n.beatGain?.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
  }

  stop() {
    const n = this.nodes;
    if (!n) return;
    try {
      n.a.stop();
      n.b.stop();
      n.noise.stop();
      n.beat?.stop();
      n.out.disconnect();
      n.noiseGain.disconnect();
    } catch {
      // già fermo
    }
    this.nodes = null;
  }
}
