// A simulated webcam. It projects a drawn sheet, a hand and its shadow through a pinhole camera, then adds
// uneven light, colour cast, blur and sensor noise. Because it knows the truth, everything can be scored.
// Paper coordinates are millimetres: x right, y down the page, z up off the page.

import { rng } from './pen.js';
import { fromCorners, invert, multiply, scaling } from '../vision/geometry.js';

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export const VIEWS = {
  overhead: { at: [160, 150, 430], look: [148, 105, 0], up: [0, -1, 0], fov: 62 },
  phone: { at: [270, 300, 380], look: [148, 100, 0], up: [0, -1, 0.3], fov: 62 },
  desk: { at: [148, -150, 300], look: [148, 92, 0], up: [0, 0, 1], fov: 68 }, // laptop lid tipped forward: the page is upside down to it
  upright: { at: [185, 125, 420], look: [148, 105, 0], up: [0, -1, 0], fov: 62 },
};
export const LIGHTS = {
  even: { level: 1, tilt: 0.08, cast: [1, 1, 1], noise: 2.5, shadow: 0.35 },
  dim: { level: 0.42, tilt: 0.15, cast: [1.02, 1, 0.94], noise: 6, shadow: 0.3 },
  warm: { level: 0.85, tilt: 0.25, cast: [1.12, 1, 0.76], noise: 3.5, shadow: 0.5 },
  side: { level: 0.95, tilt: 0.75, cast: [1, 1, 1.04], noise: 3, shadow: 0.6 },
};
export const SKINS = [[236, 196, 172], [205, 154, 118], [150, 102, 72], [92, 62, 46]];
export const DESKS = { wood: [142, 104, 72], dark: [52, 54, 60], grey: [150, 152, 154], pale: [206, 200, 190] };

export class Camera {
  constructor({ w = 640, h = 480, view = 'overhead', light = 'even', desk = 'wood', skin = 1, seed = 1, blur = true } = {}) {
    Object.assign(this, { w, h, light: typeof light === 'string' ? LIGHTS[light] : light, desk: DESKS[desk] ?? desk, skin: SKINS[skin] ?? skin, blur, u: rng(seed) });
    this.noise = Float32Array.from({ length: 65536 }, () => this.u.normal());
    this.base = typeof view === 'string' ? VIEWS[view] : view; this.pose();
  }
  /** Move the paper: shift in mm on the desk and turn in radians about its centre. */
  pose({ dx = 0, dy = 0, turn = 0 } = {}) {
    const c = Math.cos(-turn), s = Math.sin(-turn), rot = (p, move) => { const x = p[0] - (move ? 148 + dx : 0), y = p[1] - (move ? 105 + dy : 0); return [c * x - s * y + (move ? 148 : 0), s * x + c * y + (move ? 105 : 0), p[2]]; };
    const { at, look, up, fov } = this.base, C = rot(at, 1), f = unit(sub(rot(look, 1), C)), r = unit(cross(f, rot(up, 0)).map((v) => -v)), d = cross(f, r).map((v) => -v);
    Object.assign(this, { C, f, r, d, F: this.w / 2 / Math.tan((fov * Math.PI) / 360) });
    const P = (x, y) => { const q = this.project([x, y, 0]); return [q[0], q[1]]; };
    this.H = fromCorners([[0, 0], [297, 0], [297, 210], [0, 210]], [P(0, 0), P(297, 0), P(297, 210), P(0, 210)]); // paper mm -> image px
  }
  project(p) { const v = sub(p, this.C), z = dot(v, this.f); return [this.w / 2 + (this.F * dot(v, this.r)) / z, this.h / 2 + (this.F * dot(v, this.d)) / z, this.F / z]; }

  /**
   * hand: null or { x, y, z, angle, pen }. (x, y) is where the finger pad would touch; z its height in mm;
   * angle 0 reaches straight up the page from the near edge.
   */
  render(sheet, hand = null, out = { w: this.w, h: this.h, data: new Uint8ClampedArray(this.w * this.h * 4) }) {
    const { w, h, light: L, noise } = this, D = out.data, toSheet = multiply(scaling(sheet.scale), invert(this.H)), S = sheet.data, sw = sheet.w;
    const shade = hand ? this.#shadow(hand) : null, seen = this.seen, same = seen && seen.sheet === sheet && seen.version === sheet.version && seen.H === this.H, col = same ? seen.col.slice() : new Float32Array(w * h * 3);
    if (!same) for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 3) {
      const q = toSheet[6] * x + toSheet[7] * y + toSheet[8], u = (toSheet[0] * x + toSheet[1] * y + toSheet[2]) / q, v = (toSheet[3] * x + toSheet[4] * y + toSheet[5]) / q;
      let R, G, B;
      if (q > 0 && u >= 0 && v >= 0 && u < sw - 1 && v < sheet.h - 1) { // average a small patch: the sheet has more detail than the camera
        const step = Math.max(1, Math.min(4, (sheet.scale / this.#density(x, y)) * 0.5)); R = G = B = 0;
        for (let k = 0; k < 4; k++) { const a = Math.min(sw - 1, (u + (k & 1 ? step : 0)) | 0), b = Math.min(sheet.h - 1, (v + (k & 2 ? step : 0)) | 0), i = (b * sw + a) * 4; R += S[i]; G += S[i + 1]; B += S[i + 2]; }
        R /= 4; G /= 4; B /= 4;
      } else { const g = 1 + 0.06 * Math.sin(0.35 * u * 0.02 + 3 * Math.sin(v * 0.004)) + 0.03 * noise[((y >> 2) * 191 + (x >> 2) * 7) & 65535]; R = this.desk[0] * g; G = this.desk[1] * g; B = this.desk[2] * g; }
      col[o] = R; col[o + 1] = G; col[o + 2] = B;
    }
    if (!same) this.seen = { sheet, version: sheet.version, H: this.H, col: col.slice() }; // a page that lies still need not be drawn again
    if (shade) for (let i = 0, o = 0; i < shade.length; i++, o += 3) if (shade[i] < 1) { col[o] *= shade[i]; col[o + 1] *= shade[i]; col[o + 2] *= shade[i]; }
    if (hand) this.#hand(col, hand);
    const expose = Math.min(1, 240 / (246 * L.level * (1 + L.tilt / 2) * Math.max(...L.cast))); // cameras avoid blown-out whites
    const src = this.blur ? soften(col, w, h) : col; let n = (this.u() * 65536) | 0;
    for (let y = 0, o = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j += 4) {
      const g = expose * L.level * (1 + L.tilt * (x / w - 0.5) - 0.12 * (((x - w / 2) / w) ** 2 + ((y - h / 2) / h) ** 2) * 2), a = L.noise;
      for (let k = 0; k < 3; k++, o++) D[j + k] = src[o] * g * L.cast[k] + a * noise[(n = (n + 40503) & 65535)];
      D[j + 3] = 255;
    }
    return out;
  }
  #density(x, y) { return this.F / Math.max(80, this.C[2] / Math.max(0.15, -(this.f[2] + ((x - this.w / 2) * this.r[2] + (y - this.h / 2) * this.d[2]) / this.F))); }

  /** Balls along the hand's bones: [x, y, z, radius]. */
  bones({ x, y, z = 0, angle = 0, pen = false }) {
    const c = Math.cos(angle), s = Math.sin(angle), P = (a, b, k) => [x + a * c - b * s, y + a * s + b * c, z + k], out = [];
    const limb = (p, q, r0, r1) => { const n = Math.ceil(Math.hypot(...sub(q, p)) / 2.5); for (let i = 0; i <= n; i++) { const t = i / n; out.push([...p.map((v, k) => v + (q[k] - v) * t), r0 + (r1 - r0) * t]); } };
    limb(P(8, 215, 72), P(6, 112, 62), 30, 26); limb(P(6, 118, 60), P(4, 92, 52), 36, 33);            // forearm, palm
    for (const [k, l] of [[17, 62], [33, 66], [47, 74]]) { limb(P(k, 88, 50), P(k - 1, l, 42), 10, 9.5); limb(P(k - 1, l, 42), P(k - 3, l + 16, 30), 9.5, 8.5); } // curled fingers
    limb(P(-22, 100, 45), P(-20, 62, 34), 12, 9.5);                                                       // thumb
    if (pen) { limb(P(0, 80, 56), P(0, 38, 27), 9.5, 8.5); limb(P(0, 45, 32), P(0, 1.5, 1.5), 3, 1.5); } else { limb(P(0, 86, 50), P(0, 48, 34), 10, 9); limb(P(0, 48, 34), P(0, 24, 18), 9, 8); limb(P(0, 24, 18), P(0, 0, 7.5), 8, 7.3); }
    return out;
  }
  #shadow(hand) {
    const { w, h } = this, m = new Float32Array(w * h).fill(1), k = this.light.shadow, soft = [0.45, 0.25];
    const stamp = new Uint8Array(w * h);
    for (const [x, y, z, r] of this.bones(hand)) { const [u, v, s] = this.project([x + z * soft[0], y + z * soft[1], 0]); disc(w, h, u, v, r * s, (i) => { stamp[i] = 1; }); }
    let f = Float32Array.from(stamp);
    for (let p = 0; p < 2; p++) f = blurPlane(f, w, h, 4);
    for (let i = 0; i < m.length; i++) m[i] = 1 - k * f[i];
    return m;
  }
  #hand(col, hand) {
    const { w, h } = this, isPen = hand.pen, balls = this.bones(hand).map((b) => ({ b, q: this.project(b) })).sort((a, b) => a.q[2] - b.q[2]);
    for (const { b, q } of balls) {
      const thin = isPen && b[3] <= 3.01, c = thin ? [34, 38, 52] : this.skin, R = b[3] * q[2];
      disc(w, h, q[0], q[1], R, (i, dx, dy) => { const t = 0.72 + 0.34 * Math.sqrt(Math.max(0, 1 - (dx * dx + dy * dy) / (R * R))) - 0.1 * (dx / R); col[i * 3] = c[0] * t; col[i * 3 + 1] = c[1] * t; col[i * 3 + 2] = c[2] * t; });
    }
  }
}

function disc(w, h, u, v, r, put) {
  const y0 = Math.max(0, Math.ceil(v - r)), y1 = Math.min(h - 1, Math.floor(v + r));
  for (let y = y0; y <= y1; y++) { const e = Math.sqrt(r * r - (y - v) ** 2); for (let x = Math.max(0, Math.ceil(u - e)), X = Math.min(w - 1, Math.floor(u + e)); x <= X; x++) put(y * w + x, x - u, y - v); }
}
function blurPlane(s, w, h, r) {
  const t = new Float32Array(w * h), d = new Float32Array(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let a = 0; for (let x = -r; x < w; x++) { if (x + r < w) a += s[y * w + x + r]; if (x - r - 1 >= 0) a -= s[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = a / n; } }
  for (let x = 0; x < w; x++) { let a = 0; for (let y = -r; y < h; y++) { if (y + r < h) a += t[(y + r) * w + x]; if (y - r - 1 >= 0) a -= t[(y - r - 1) * w + x]; if (y >= 0) d[y * w + x] = a / n; } }
  return d;
}
function soften(c, w, h) { // the slight blur of a small lens
  const d = c.slice();
  for (let y = 1; y < h - 1; y++) for (let i = (y * w + 1) * 3, e = (y * w + w - 1) * 3; i < e; i++) d[i] = 0.4 * c[i] + 0.15 * (c[i - 3] + c[i + 3] + c[i - w * 3] + c[i + w * 3]);
  return d;
}
