// A handful of oscillator bleeps, made on the spot with WebAudio. No files, no
// network, and nothing plays until the first click unlocks the context.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.2;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  blip(freq, dur = 0.09, type = 'square', gain = 0.4, slide = 0, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t + dur);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env);
    env.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  mine() {
    this.blip(150 + Math.random() * 50, 0.1, 'square', 0.3, -60);
  }

  place() {
    this.blip(300, 0.08, 'triangle', 0.26, 70);
  }

  denied() {
    this.blip(110, 0.09, 'sawtooth', 0.14, -20);
  }

  collect() {
    this.blip(720, 0.1, 'triangle', 0.36, 260);
    this.blip(1080, 0.14, 'triangle', 0.24, 220, 0.08);
  }

  splash() {
    this.blip(190, 0.22, 'sine', 0.2, -110);
  }

  tideWarning() {
    this.blip(240, 0.16, 'sine', 0.22, 90);
    this.blip(200, 0.2, 'sine', 0.18, -40, 0.18);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.16, 'triangle', 0.32, 40, i * 0.13));
  }

  lose() {
    [420, 330, 250, 160].forEach((f, i) => this.blip(f, 0.26, 'sawtooth', 0.2, -40, i * 0.14));
  }
}
