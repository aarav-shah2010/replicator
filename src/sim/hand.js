// Scripts a hand: smooth reaches, small tremor, taps, drags and the careless movements that must do nothing.
import { rng } from './pen.js';

export class Hand {
  constructor(seed = 1, { tremor = 0.5, pen = false, angle = null } = {}) { this.u = rng(seed); this.path = []; this.t = 0; this.at = [150, 260, 40]; this.pen = pen; this.tremor = tremor; this.angle = angle ?? this.u.range(-0.3, 0.45); this.wants = []; }
  #go(to, ms) { this.path.push({ t0: this.t, t1: this.t + ms, a: this.at, b: to }); this.t += ms; this.at = to; return this; }
  wait(ms) { return this.#go(this.at, ms); }
  away(ms = 450) { return this.#go([this.u.range(110, 190), 330, 60], ms); }
  over(x, y, z = 14) { return this.#go([x, y, z], Math.max(220, 3.2 * Math.hypot(x - this.at[0], y - this.at[1]) * this.u.range(0.8, 1.3))); }
  /** A deliberate press: reach, come down, hold, lift. */
  press(id, x, y, hold = 600) { this.over(x, y).#go([x, y, 0], 130); const from = this.t; this.wait(hold); this.wants.push({ type: 'press', id, from, to: this.t + 250 }); return this.#go([x, y, 14], 130); }
  drag(id, points, value) { const [x, y] = points[0]; this.over(x, y).#go([x, y, 0], 130).wait(450); const from = this.t; for (const [a, b] of points.slice(1)) this.#go([a, b, 0], Math.max(350, 9 * Math.hypot(a - this.at[0], b - this.at[1]))); this.wait(250); this.wants.push({ type: 'value', id, value, from, to: this.t + 1200 }); return this.#go([this.at[0], this.at[1], 14], 130); }
  /** Where the hand is at time t, or null when it is off the page. */
  pose(t) {
    const s = this.path.find((p) => t >= p.t0 && t < p.t1) ?? this.path.at(-1), q = Math.min(1, Math.max(0, (t - s.t0) / Math.max(1, s.t1 - s.t0))), e = q * q * q * (10 - 15 * q + 6 * q * q), p = s.a.map((v, i) => v + (s.b[i] - v) * e);
    if (p[1] > 300) return null; const k = this.tremor, w = t / 1000;
    return { x: p[0] + k * (Math.sin(w * 51) * 0.5 + Math.sin(w * 13.7) * 0.7), y: p[1] + k * (Math.cos(w * 47) * 0.5 + Math.sin(w * 9.1) * 0.7), z: Math.max(0, p[2]), angle: this.angle + 0.06 * Math.sin(w * 1.3), pen: this.pen };
  }
}
