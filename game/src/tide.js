// The tide clock: low slack, rise, high slack, fall, 72 seconds a cycle.
// Level is continuous, so the sea creeps up over the sand rather than stepping.
import { SEA, TIDE } from './config.js';

const ease = (p) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, p)));

export class Tide {
  constructor(start = 0) {
    this.t = start;
    this.level = SEA.low;
    this.phase = 'low';
    this.next = TIDE.low;
    this.update(0);
  }

  update(dt) {
    this.t = (this.t + dt) % TIDE.period;
    const t = this.t;
    const riseStart = TIDE.low;
    const highStart = riseStart + TIDE.rise;
    const fallStart = highStart + TIDE.high;
    if (t < riseStart) {
      this.level = SEA.low;
      this.phase = 'low';
      this.next = riseStart - t;
      this.progress = 0;
    } else if (t < highStart) {
      const p = (t - riseStart) / TIDE.rise;
      this.level = SEA.low + (SEA.high - SEA.low) * ease(p);
      this.phase = 'rise';
      this.next = highStart - t;
      this.progress = p;
    } else if (t < fallStart) {
      this.level = SEA.high;
      this.phase = 'high';
      this.next = fallStart - t;
      this.progress = 1;
    } else {
      const p = (t - fallStart) / TIDE.fall;
      this.level = SEA.high - (SEA.high - SEA.low) * ease(p);
      this.phase = 'fall';
      this.next = TIDE.period - t;
      this.progress = 1 - p;
    }
    this.height = (this.level - SEA.low) / (SEA.high - SEA.low);
    return this;
  }

  get label() {
    if (this.phase === 'rise') return 'RISING';
    if (this.phase === 'fall') return 'FALLING';
    if (this.phase === 'high') return 'HIGH SLACK';
    return 'LOW SLACK';
  }

  get clock() {
    const s = Math.max(0, Math.ceil(this.next));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // Seconds until the water is over `y` on the way up (Infinity while falling).
  secondsUntil(y) {
    if (this.phase !== 'rise' && this.phase !== 'low') return Infinity;
    if (y >= SEA.high) return Infinity;
    const frac = (y - SEA.low) / (SEA.high - SEA.low);
    for (let s = 0; s < 40; s += 0.5) {
      const t = (this.t + s) % TIDE.period;
      const riseStart = TIDE.low;
      if (t < riseStart) continue;
      const p = (t - riseStart) / TIDE.rise;
      if (p > 1) return Infinity;
      if (ease(p) >= frac) return s;
    }
    return Infinity;
  }
}
