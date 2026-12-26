// A wobbly hand holding a pen. Draws onto a sheet of paper stored as RGB at a fixed number of pixels per mm.

export function rng(seed) {
  let a = (seed * 2654435761) >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  u.normal = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u());
  u.range = (lo, hi) => lo + (hi - lo) * u();
  return u;
}

export class Sheet {
  constructor(mmW = 297, mmH = 210, scale = 4, colour = [246, 245, 240]) {
    Object.assign(this, { mmW, mmH, scale, w: Math.round(mmW * scale), h: Math.round(mmH * scale) });
    this.data = new Uint8ClampedArray(this.w * this.h * 4);
    for (let i = 0; i < this.data.length; i += 4) { this.data[i] = colour[0]; this.data[i + 1] = colour[1]; this.data[i + 2] = colour[2]; this.data[i + 3] = 255; }
  }
  segment(x0, y0, x1, y1, width, ink) {
    const s = this.scale, r = (width * s) / 2, ax = x0 * s, ay = y0 * s, dx = (x1 - x0) * s, dy = (y1 - y0) * s, L = dx * dx + dy * dy || 1e-9;
    const X0 = Math.max(0, Math.floor(Math.min(ax, ax + dx) - r - 1)), X1 = Math.min(this.w - 1, Math.ceil(Math.max(ax, ax + dx) + r + 1)), Y0 = Math.max(0, Math.floor(Math.min(ay, ay + dy) - r - 1)), Y1 = Math.min(this.h - 1, Math.ceil(Math.max(ay, ay + dy) + r + 1));
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)), a = Math.min(1, Math.max(0, r + 0.5 - Math.hypot(x - ax - t * dx, y - ay - t * dy))) * 0.93;
      if (a <= 0) continue;
      const i = (y * this.w + x) * 4;
      for (let k = 0; k < 3; k++) this.data[i + k] = Math.min(this.data[i + k], 245 * (1 - a) + ink[k] * a);
    }
  }
}

export class Pen {
  /** wobble: mm of tremor. width: mm. ink: rgb. */
  constructor(sheet, { seed = 1, wobble = 0.5, width = 0.9, ink = [30, 32, 40] } = {}) { Object.assign(this, { sheet, wobble, width, ink, u: rng(seed) }); }
  stroke(pts, closed = false) {
    const u = this.u, out = [], phase = [u.range(0, 6), u.range(0, 6), u.range(0, 6), u.range(0, 6)], f = [u.range(0.05, 0.12), u.range(0.18, 0.35)];
    let run = 0;
    const list = closed ? [...pts, pts[0]] : pts;
    for (let i = 0; i + 1 < list.length; i++) {
      const [x0, y0] = list[i], [x1, y1] = list[i + 1], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.2));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n; run += Math.hypot(x1 - x0, y1 - y0) / n;
        const wx = this.wobble * (0.7 * Math.sin(f[0] * run + phase[0]) + 0.4 * Math.sin(f[1] * run + phase[1])), wy = this.wobble * (0.7 * Math.sin(f[0] * run + phase[2]) + 0.4 * Math.sin(f[1] * run + phase[3]));
        out.push([x0 + (x1 - x0) * t + wx, y0 + (y1 - y0) * t + wy]);
      }
    }
    for (let i = 0; i + 1 < out.length; i++) this.sheet.segment(...out[i], ...out[i + 1], this.width * u.range(0.85, 1.15), this.ink);
    return out;
  }
  rect(x, y, w, h, { tilt = 0, gap = 0 } = {}) { // four separate strokes, like most people draw a box
    const c = Math.cos(tilt), s = Math.sin(tilt), cx = x + w / 2, cy = y + h / 2, q = this.wobble * 1.4, u = this.u;
    const P = (a, b) => [cx + (a - w / 2) * c - (b - h / 2) * s + u.range(-q, q), cy + (a - w / 2) * s + (b - h / 2) * c + u.range(-q, q)];
    const g = gap * u.range(0.4, 1);
    this.stroke([P(0, 0), P(w, 0)]); this.stroke([P(w, 0), P(w, h)]); this.stroke([P(w, h), P(g, h)]); this.stroke([P(0, h - g), P(0, 0)]);
  }
  roundRect(x, y, w, h, r) {
    const p = []; const arc = (cx, cy, a) => { for (let k = 0; k <= 6; k++) p.push([cx + r * Math.cos(a + (k * Math.PI) / 12), cy + r * Math.sin(a + (k * Math.PI) / 12)]); };
    arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI);
    this.stroke(p, true);
  }
  circle(cx, cy, r, { squash = 0, gap = 0 } = {}) {
    const a0 = this.u.range(0, 6.28), p = [], end = 2 * Math.PI - gap / r + (gap ? 0 : 0.15), q = this.u.range(-1, 1) * squash;
    for (let k = 0; k <= 40; k++) { const a = a0 + (k / 40) * end; p.push([cx + r * (1 + q) * Math.cos(a), cy + r * (1 - q) * Math.sin(a)]); }
    this.stroke(p);
  }
  line(x0, y0, x1, y1) { this.stroke([[x0, y0], [x1, y1]]); }
  /** Letters `size` mm tall starting at (x, y) top left; returns the width used. */
  text(str, x, y, size, { spacing = 0.28, slant = 0 } = {}) {
    let at = x; const keep = this.wobble; this.wobble = keep * Math.min(1, size / 14);
    for (const ch of str.toUpperCase()) {
      if (ch === ' ') { at += size * 0.45; continue; }
      const g = GLYPHS[ch]; if (!g) continue;
      const j = () => this.u.range(-0.03, 0.03) * size, s = size * this.u.range(0.93, 1.07), dy = j();
      for (const st of glyphStrokes(ch)) this.stroke(st.map(([a, b]) => [at + a * s * g.w + (1 - b) * slant * s + j() * 0.6, y + dy + b * s + j() * 0.6]));
      at += size * (g.w + spacing);
    }
    this.wobble = keep;
    return at - x;
  }
  textCentred(str, cx, cy, size, o) { this.text(str, cx - textWidth(str, size) / 2, cy - size / 2, size, o); }
}
export const textWidth = (str, size, spacing = 0.28) => [...str.toUpperCase()].reduce((s, c) => s + size * (c === ' ' ? 0.45 : (GLYPHS[c]?.w ?? 0) + spacing), -spacing * size);

// Letters as pen strokes in a unit box, y down. "~" means pass smoothly through the points.
const G = (w, ...strokes) => ({ w, strokes });
export const GLYPHS = {
  A: G(0.75, '0 1 .5 0 1 1', '.2 .62 .8 .62'), B: G(0.62, '0 0 0 1', '~0 0 .7 .05 .8 .25 .6 .45 0 .48', '~0 .48 .8 .52 1 .75 .75 .97 0 1'), C: G(0.68, '~1 .18 .6 0 .15 .2 0 .5 .15 .82 .6 1 1 .84'),
  D: G(0.68, '0 0 0 1', '~0 0 .6 .05 1 .4 .95 .7 .6 .96 0 1'), E: G(0.58, '1 0 0 0 0 1 1 1', '0 .5 .8 .5'), F: G(0.56, '1 0 0 0 0 1', '0 .48 .8 .48'), G: G(0.72, '~1 .18 .6 0 .15 .2 0 .5 .15 .82 .6 1 .95 .85', '.95 .85 .95 .55 .6 .55'),
  H: G(0.66, '0 0 0 1', '1 0 1 1', '0 .5 1 .5'), I: G(0.12, '.5 0 .5 1'), J: G(0.5, '~1 0 1 .75 .7 1 .25 .97 0 .75'), K: G(0.62, '0 0 0 1', '1 0 0 .55', '.25 .42 1 1'), L: G(0.54, '0 0 0 1 1 1'),
  M: G(0.85, '0 1 .1 0 .5 .7 .9 0 1 1'), N: G(0.68, '0 1 0 0 1 1 1 0'), O: G(0.76, '~.5 0 .12 .15 0 .5 .12 .85 .5 1 .88 .85 1 .5 .88 .15 .5 0'), P: G(0.6, '0 1 0 0', '~0 0 .75 .04 1 .27 .75 .5 0 .54'),
  Q: G(0.78, '~.5 0 .12 .15 0 .5 .12 .85 .5 1 .88 .85 1 .5 .88 .15 .5 0', '.62 .7 1.05 1.08'), R: G(0.62, '0 1 0 0', '~0 0 .75 .04 1 .26 .75 .48 0 .52', '.45 .52 1 1'), S: G(0.6, '~.95 .15 .55 0 .1 .12 .1 .38 .5 .5 .92 .64 .9 .9 .45 1 0 .85'),
  T: G(0.68, '0 0 1 0', '.5 0 .5 1'), U: G(0.66, '~0 0 0 .65 .2 .95 .5 1 .8 .95 1 .65 1 0'), V: G(0.7, '0 0 .5 1 1 0'), W: G(0.95, '0 0 .25 1 .5 .35 .75 1 1 0'), X: G(0.66, '0 0 1 1', '1 0 0 1'), Y: G(0.66, '0 0 .5 .5', '1 0 .5 .5 .5 1'), Z: G(0.62, '0 0 1 0 0 1 1 1'),
  0: G(0.6, '~.5 0 .1 .2 0 .5 .1 .82 .5 1 .9 .82 1 .5 .9 .2 .5 0'), 1: G(0.3, '0 .25 .7 0 .7 1'), 2: G(0.6, '~.05 .22 .4 0 .9 .15 .85 .45 .4 .75 0 1', '0 1 1 1'), 3: G(0.58, '~.05 .12 .5 0 .92 .2 .75 .43 .4 .48 .8 .55 1 .78 .6 1 0 .9'), 4: G(0.64, '.7 1 .7 0 0 .68 1 .68'),
  5: G(0.58, '.9 0 .15 0 .1 .42', '~.1 .42 .55 .36 .95 .6 .85 .9 .45 1 0 .9'), 6: G(0.58, '~.85 .02 .35 .25 .05 .62 .2 .95 .6 1 .95 .8 .75 .52 .3 .52 .06 .7'), 7: G(0.58, '0 0 1 0 .35 1'), 8: G(0.58, '~.5 .47 .12 .25 .5 0 .88 .25 .5 .47 .05 .75 .5 1 .95 .75 .5 .47'), 9: G(0.58, '~.92 .3 .6 .5 .15 .42 .1 .12 .5 0 .9 .12 .92 .4 .8 1'),
  '+': G(0.6, '0 .5 1 .5', '.5 .2 .5 .8'), '-': G(0.6, '0 .5 1 .5'), '=': G(0.6, '0 .38 1 .38', '0 .64 1 .64'), '×': G(0.5, '0 .25 1 .75', '1 .25 0 .75'), '÷': G(0.6, '0 .5 1 .5', '.47 .22 .53 .24', '.47 .77 .53 .79'), '.': G(0.12, '.3 .95 .6 .98'),
  '▶': G(0.72, '.05 0 1 .5 .05 1 .05 0'), '⏸': G(0.5, '.1 0 .1 1', '.9 0 .9 1'), '⏹': G(0.85, '.05 .08 .95 .08 .95 .95 .05 .95 .05 .08'), '⏭': G(0.95, '0 .05 .72 .5 0 .95 0 .05', '.98 .05 .98 .95'), '⏮': G(0.95, '1 .05 .28 .5 1 .95 1 .05', '.02 .05 .02 .95'),
};
export function glyphStrokes(ch) {
  return GLYPHS[ch].strokes.map((s) => {
    const smooth = s[0] === '~', n = s.replace('~', '').split(' ').map(Number), p = [];
    for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]);
    if (!smooth) return p;
    const out = [];
    for (let i = 0; i + 1 < p.length; i++) { // Catmull-Rom
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
      for (let k = i ? 1 : 0; k <= 5; k++) { const t = k / 5, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); out.push([q(0), q(1)]); }
    }
    return out;
  });
}
