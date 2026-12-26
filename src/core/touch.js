// Decides when a fingertip means it. One camera cannot see whether a finger touches the paper or floats just
// above it, so Replicator does not pretend to: you point, hold still for a moment, and the control answers.
// Passing over a control, however slowly, does nothing.

export const DEFAULTS = {
  hold: 330,       // ms of stillness that presses a button
  grab: 230,       // ms of stillness that takes hold of a slider or dial
  still: 3.2,      // mm the tip may wander and still count as holding
  leave: 5.5,       // mm the tip must move away before the same button can be pressed again
  gone: 160,       // ms without a finger that counts as letting go
  offset: [0, 0],  // mm correction learned by calibration
};

/** Smooths jitter when slow, keeps up when fast (the 1-euro filter). */
class Smooth {
  constructor() { this.x = null; }
  reset() { this.x = null; }
  next(v, dt) { if (this.x === null) { this.x = v; this.dx = 0; return v; } const a = (f) => 1 / (1 + 1 / (2 * Math.PI * f * dt)), d = (v - this.x) / dt; this.dx += a(1.2) * (d - this.dx); this.x += a(1.6 + 0.035 * Math.abs(this.dx)) * (v - this.x); return this.x; }
}

const clamp = (v) => Math.max(0, Math.min(1, v));
export function along(c, x, y) { const [a, b] = c.track, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); return { t: ((x - a[0]) * dx + (y - a[1]) * dy) / (L * L), off: Math.abs((x - a[0]) * dy - (y - a[1]) * dx) / L, L }; }
const spin = (c, x, y) => Math.atan2(y - c.box.y - c.box.h / 2, x - c.box.x - c.box.w / 2);

/** How far outside a control the point is, in mm; 0 when on it. */
export function reach(c, x, y) {
  if (c.kind === 'slider') { const { t, off, L } = along(c, x, y), past = Math.max(0, -t, t - 1) * L; return Math.max(0, off - 8, past - 5); }
  return Math.hypot(Math.max(0, c.box.x - x, x - c.box.x - c.box.w), Math.max(0, c.box.y - y, y - c.box.y - c.box.h));
}

export class Touch {
  constructor(options = {}) { this.o = { ...DEFAULTS, ...options }; this.fx = new Smooth(); this.fy = new Smooth(); this.reset(); }
  reset() { this.over = null; this.anchor = null; this.spent = null; this.held = null; this.tip = null; this.last = null; this.fx.reset(); this.fy.reset(); }

  /**
   * tip: { x, y } in mm or null. blocked: true while the page is moving or lost.
   * Returns { events, over, progress, held, tip }. Events are press, grab, change and release.
   */
  step(t, tip, controls, blocked = false) {
    const o = this.o, events = [], dt = this.last === null ? 0.033 : Math.max(0.004, Math.min(0.2, (t - this.last) / 1000)); this.last = t;
    if (blocked) { this.anchor = null; if (this.held) this.#release(events, controls, t); return this.#view(events, 0); }
    if (!tip) {
      if (this.seen !== undefined && t - this.seen < o.gone) return this.#view(events, this.progress ?? 0); // a single missed frame is not a lifted finger
      if (this.held) this.#release(events, controls, t); this.over = this.anchor = this.spent = this.tip = null; this.fx.reset(); this.fy.reset(); return this.#view(events, 0);
    }
    this.seen = t; const rx = tip.x + o.offset[0], ry = tip.y + o.offset[1];
    if (this.tip && Math.hypot(rx - this.tip.x, ry - this.tip.y) > 45) { this.fx.reset(); this.fy.reset(); this.anchor = null; } // jumped: a different finger, start again
    const x = this.fx.next(rx, dt), y = this.fy.next(ry, dt); this.tip = { x, y };

    if (this.held) {
      const c = controls.find((k) => k.id === this.held.id); if (!c) { this.held = null; return this.#view(events, 0); }
      const far = c.kind === 'slider' ? along(c, x, y).off > 17 || reach(c, x, y) > 16 : reach(c, x, y) > 0.7 * Math.max(c.box.w, c.box.h) + 8;
      if (far) { this.#release(events, controls, t); return this.#view(events, 0); }
      let v; if (c.kind === 'slider') v = clamp(along(c, x, y).t); else { let d = spin(c, x, y) - this.held.angle; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.hypot(x - c.box.x - c.box.w / 2, y - c.box.y - c.box.h / 2) < 3.5) d = 0; this.held.angle += d; this.held.raw = Math.max(-0.05, Math.min(1.05, this.held.raw + d / (1.5 * Math.PI))); v = clamp(this.held.raw); }
      const h = this.held; if (!h.stop || Math.hypot(x - h.stop.x, y - h.stop.y) > 2.2) { h.stop = { x, y, t }; } else if (t - h.stop.t > 200 && Math.abs(v - h.from) > 0.02) h.rest = { t, v: h.rest && t - h.rest.t < 120 ? h.rest.v : v }; // where the finger last came to a stop after moving
      this.held.trail.push([t, v]); while (this.held.trail.length > 2 && this.held.trail[1][0] < t - 260) this.held.trail.shift();
      if (Math.abs(v - this.held.value) > 0.004) { this.held.value = v; events.push({ type: 'change', id: c.id, value: v }); }
      return this.#view(events, 1);
    }

    // What is under the finger? Prefer to stay on the current control near a shared border.
    let over = null, best = Infinity; for (const c of controls) { if (c.enabled === false) continue; const r = reach(c, x, y), d = r + (c.id === this.over ? -1.5 : 0) + 0.004 * Math.hypot(x - c.box.x - c.box.w / 2, y - c.box.y - c.box.h / 2); if (r <= (c.id === this.over ? 2.5 : 1) && d < best) { best = d; over = c; } }
    if (this.spent && (Math.hypot(x - this.spent.x, y - this.spent.y) > o.leave || over?.id !== this.spent.id)) this.spent = null;
    if ((over?.id ?? null) !== this.over) { this.over = over?.id ?? null; this.anchor = null; }
    if (!over || this.spent) { this.anchor = null; return this.#view(events, 0); }
    // How long has it been near where it is now? Looking back like this forgives a finger that settles as it lands.
    const past = this.anchor?.past ?? []; past.push({ t, x, y }); let k = past.length - 1; while (k > 0 && Math.hypot(past[k - 1].x - x, past[k - 1].y - y) <= o.still) k--; past.splice(0, k); this.anchor = { t: past[0].t, n: past.length, past };
    const need = over.kind === 'slider' || over.kind === 'dial' ? o.grab : over.hold ?? o.hold, progress = Math.min(1, (t - this.anchor.t) / need);
    if (progress >= 1 && this.anchor.n >= 4) { // at least four sightings, so one odd frame can never press anything
      if (over.kind === 'slider' || over.kind === 'dial') {
        const value = over.value ?? 0; this.held = { id: over.id, value, trail: [[t, value]], from: value, angle: spin(over, x, y), raw: value }; events.push({ type: 'grab', id: over.id, value });
      } else { this.spent = { id: over.id, x, y }; events.push({ type: 'press', id: over.id }); }
      this.anchor = null; return this.#view(events, 1);
    }
    return this.#view(events, progress);
  }
  /**
   * Lifting a finger drags its image sideways, and a hand on its way out may pass along the slider. Neither was
   * meant, so the value goes back to where the finger last rested, or failing that to just before it left.
   */
  #release(events, controls, t) {
    const h = this.held, rested = h.rest && t - h.rest.t < 1100, was = rested ? h.rest.v : h.trail.length > 2 ? h.trail[0][1] : h.value; this.held = null;
    if (Math.abs(h.value - was) > 0.012 && (rested || t - h.trail[0][0] < 700)) events.push({ type: 'change', id: h.id, value: was }); events.push({ type: 'release', id: h.id });
  }
  #view(events, progress) { this.progress = progress; return { events, over: this.held?.id ?? this.over, held: this.held?.id ?? null, progress, tip: this.tip }; }
}

/** Learn a personal correction from a few deliberate points. pairs: [{ at: [x, y], seen: [x, y] }] */
export function calibrate(pairs) {
  if (pairs.length < 2) return null; const med = (a) => { a.sort((p, q) => p - q); return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2; };
  const offset = [0, 1].map((k) => med(pairs.map((p) => p.at[k] - p.seen[k]))); const left = Math.max(...pairs.map((p) => Math.hypot(p.seen[0] + offset[0] - p.at[0], p.seen[1] + offset[1] - p.at[1])));
  return Math.hypot(...offset) > 25 || left > 16 ? null : { offset, left }; // points that disagree teach nothing
}
