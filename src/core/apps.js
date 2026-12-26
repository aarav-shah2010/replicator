// The three things a drawing can operate out of the box. Plain state machines: no DOM, no sound, no eval.

export const TRACKS = [{ name: 'Paper Lanterns', length: 96 }, { name: 'Graphite Rain', length: 112 }, { name: 'Margin Notes', length: 84 }, { name: 'Fold Here', length: 128 }];

export class Media {
  constructor() { Object.assign(this, { track: 0, playing: false, position: 0, volume: 0.6, muted: false, speed: 1, bass: 0.5, brightness: 0.5, loop: false }); }
  tick(s) { if (!this.playing) return; this.position += s * this.speed; if (this.position >= TRACKS[this.track].length) { if (this.loop) this.position = 0; else this.skip(1); } }
  skip(n) { this.track = (this.track + n + TRACKS.length) % TRACKS.length; this.position = 0; }
}

export class Timer {
  constructor() { this.set = 300; this.left = 300; this.running = false; this.done = false; }
  start() { if (this.left <= 0) this.left = this.set; this.done = false; this.running = this.left > 0; }
  pause() { this.running = false; }
  reset() { this.running = false; this.done = false; this.left = this.set; }
  minutes(m) { this.set = Math.max(0, Math.min(180, Math.round(m))) * 60; this.reset(); }
  add(s) { this.left = Math.max(0, Math.min(10800, this.left + s)); if (!this.running) this.set = this.left; this.done = false; }
  /** Returns true at the moment time runs out. */
  tick(s) { if (!this.running) return false; this.left = Math.max(0, this.left - s); if (this.left > 0) return false; this.running = false; this.done = true; return true; }
}

const RANK = { '+': 1, '-': 1, '×': 2, '÷': 2 };
export class Calculator {
  constructor() { this.clear(); }
  clear() { this.parts = []; this.entry = '0'; this.fresh = true; this.error = false; this.shown = ''; }
  key(k) {
    if (this.error && k !== 'C') this.clear();
    if (/^[0-9]$/.test(k)) { if (this.fresh) { this.entry = k; this.fresh = false; } else if (this.entry.replace(/\D/g, '').length < 12) this.entry = this.entry === '0' ? k : this.entry + k; }
    else if (k === '.') { if (this.fresh) { this.entry = '0.'; this.fresh = false; } else if (!this.entry.includes('.')) this.entry += '.'; }
    else if (k === 'C') this.clear();
    else if (k === 'back') { this.entry = this.fresh || this.entry.length < 2 ? '0' : this.entry.slice(0, -1); }
    else if (RANK[k]) { if (this.fresh && this.parts.length) this.parts[this.parts.length - 1] = k; else this.parts.push(Number(this.entry), k); this.fresh = true; }
    else if (k === '=') { if (!this.parts.length) return; const all = [...this.parts, Number(this.entry)], v = solve(all); this.shown = `${all.map((p) => (typeof p === 'number' ? show(p) : p)).join(' ')} =`; this.parts = []; this.fresh = true; if (!Number.isFinite(v)) { this.error = true; this.entry = 'Not a number'; } else this.entry = show(v); }
  }
  get line() { return this.parts.length ? this.parts.map((p) => (typeof p === 'number' ? show(p) : p)).join(' ') : this.shown; }
}
const show = (v) => { const a = Math.abs(v); return a !== 0 && (a >= 1e12 || a < 1e-9) ? v.toExponential(6) : String(Number(v.toPrecision(12))); };
function solve(p) { const a = [...p]; for (const r of [2, 1]) for (let i = 1; i < a.length;) { if (RANK[a[i]] !== r) { i += 2; continue; } const [x, o, y] = a.slice(i - 1, i + 2); a.splice(i - 1, 3, o === '+' ? x + y : o === '-' ? x - y : o === '×' ? x * y : y === 0 ? NaN : x / y); } return a[0]; }
