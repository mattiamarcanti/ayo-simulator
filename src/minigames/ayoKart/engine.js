// Rumore del motore del kart di Ayo (sintetizzato con Web Audio, come gli altri suoni del gioco):
// due oscillatori il cui tono sale con la velocità, più lo stridio delle gomme in derapata.
import { getAudio } from '../../audio/sfx.js';

export class EngineSound {
  constructor() {
    this.nodes = null;
    this.on = false;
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
      a.type = 'sawtooth';
      const b = ctx.createOscillator();
      b.type = 'square';
      const bGain = ctx.createGain();
      bGain.gain.value = 0.4;
      a.connect(filter);
      b.connect(bGain).connect(filter);
      a.start();
      b.start();
      // stridio delle gomme: rumore filtrato
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const skid = ctx.createBufferSource();
      skid.buffer = buffer;
      skid.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 2200;
      band.Q.value = 3;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skid.connect(band).connect(skidGain).connect(master);
      skid.start();
      this.nodes = { ctx, out, filter, a, b, skid, skidGain };
    } catch {
      this.nodes = null;
    }
  }

  // speed in m/s; boosting, drifting e onGround dal kart del giocatore
  update(speed, { boosting = false, drifting = false, running = true } = {}) {
    if (!this.nodes) this.start();
    const n = this.nodes;
    if (!n) return;
    const t = n.ctx.currentTime;
    const f = 55 + speed * 5.2 + (boosting ? 30 : 0);
    n.a.frequency.setTargetAtTime(f, t, 0.06);
    n.b.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    n.filter.frequency.setTargetAtTime(500 + speed * 45 + (boosting ? 600 : 0), t, 0.08);
    n.out.gain.setTargetAtTime(running ? 0.06 + Math.min(1, speed / 25) * 0.05 : 0, t, 0.1);
    n.skidGain.gain.setTargetAtTime(running && drifting ? 0.05 : 0, t, 0.05);
  }

  silence() {
    const n = this.nodes;
    if (!n) return;
    n.out.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
    n.skidGain.gain.setTargetAtTime(0, n.ctx.currentTime, 0.05);
  }

  stop() {
    const n = this.nodes;
    if (!n) return;
    try {
      n.a.stop();
      n.b.stop();
      n.skid.stop();
      n.out.disconnect();
      n.skidGain.disconnect();
    } catch {
      // già fermo
    }
    this.nodes = null;
  }
}
