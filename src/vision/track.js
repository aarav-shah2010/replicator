// Keeps hold of the sheet from frame to frame using its own drawing as the marker. Every frame is matched
// against the original scan, never against the previous frame, so errors cannot build up. Features under a
// hand simply stop matching and are ignored.

import { warp, gray, plane } from './image.js';
import { fromCorners, multiply, fitMotion, apply, scaling } from './geometry.js';
import { findSheet } from './sheet.js';

export const DENSITY = 1.5;  // canvas pixels per mm
export const MARGIN = 9;     // mm of desk kept around the page, so its border can be tracked too
const HALF = 5, REACH = 7;   // patch radius and search radius, canvas pixels

/** Maps canvas pixels to paper mm. */
export const toMm = Float64Array.of(1 / DENSITY, 0, -MARGIN, 0, 1 / DENSITY, -MARGIN, 0, 0, 1);

export class Tracker {
  /** img: a clear picture of the sheet. H: paper mm -> picture px. size: { w, h } in mm. */
  constructor(img, H, size) {
    this.size = size; this.w = Math.round((size.w + 2 * MARGIN) * DENSITY); this.h = Math.round((size.h + 2 * MARGIN) * DENSITY);
    this.H = H; this.lost = 0; this.quality = 1; this.lastMove = 0;
    this.ref = warp(img, multiply(H, toMm), this.w, this.h);
    this.refGray = gray(this.ref); this.cur = null; this.curGray = plane(this.w, this.h);
    this.points = this.#features(); this.edges = this.#borders();
  }
  #features() {
    const { w, h } = this, g = this.refGray.data, cand = [], m = Math.round(MARGIN * DENSITY) + 3, cell = 26;
    for (let cy = m; cy < h - m; cy += cell) for (let cx = m; cx < w - m; cx += cell) {
      let best = 0, bx = 0, by = 0;
      for (let y = Math.max(cy, HALF + 2); y < Math.min(cy + cell, h - m); y += 2) for (let x = Math.max(cx, HALF + 2); x < Math.min(cx + cell, w - m); x += 2) {
        let xx = 0, yy = 0, xy = 0;
        for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const p = (y + j) * w + x + i, dx = g[p + 1] - g[p - 1], dy = g[p + w] - g[p - w]; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
        const s = (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2; if (s > best) { best = s; bx = x; by = y; }
      }
      if (best > 900) cand.push({ x: bx, y: by, s: best });
    }
    return cand.sort((a, b) => b.s - a.s).slice(0, 90).map((c) => ({ ...c, patch: this.#patch(g, c.x, c.y) }));
  }
  #patch(g, x, y) {
    const n = 2 * HALF + 1, p = new Float32Array(n * n); let m = 0, k = 0;
    for (let j = -HALF; j <= HALF; j++) for (let i = -HALF; i <= HALF; i++) m += p[k++] = g[(y + j) * this.w + x + i];
    m /= p.length; let s = 0; for (let i = 0; i < p.length; i++) { p[i] -= m; s += p[i] * p[i]; } s = Math.sqrt(s) || 1; for (let i = 0; i < p.length; i++) p[i] /= s;
    return p;
  }
  #profile(g, e, shift, out) { // brightness across the border, averaged a little along it
    let m = 0;
    for (let r = -6; r <= 6; r++) { let s = 0; for (let t = -2; t <= 2; t++) s += g[Math.round(e.y + e.ny * (r + shift) + e.nx * t * 2) * this.w + Math.round(e.x + e.nx * (r + shift) + e.ny * t * 2)] ?? 0; out[r + 6] = s / 5; m += s / 5; }
    m /= 13; let q = 0; for (let i = 0; i < 13; i++) { out[i] -= m; q += out[i] * out[i]; } q = Math.sqrt(q); for (let i = 0; i < 13; i++) out[i] /= q || 1; return q;
  }
  #borders() {
    const { w, h } = this, a = MARGIN * DENSITY, list = [], N = 11;
    for (let k = 0; k < N; k++) { const t = 0.06 + (0.88 * k) / (N - 1), x = a + t * (w - 2 * a), y = a + t * (h - 2 * a); list.push({ x, y: a, nx: 0, ny: 1 }, { x, y: h - a, nx: 0, ny: 1 }, { x: a, y, nx: 1, ny: 0 }, { x: w - a, y, nx: 1, ny: 0 }); }
    return list.filter((e) => { e.ref = new Float32Array(13); return this.#profile(this.refGray.data, e, 0, e.ref) > 25; });
  }

  /** Match one frame. Returns true while the sheet is held. */
  update(img) {
    let H = this.H, ok = false;
    for (let pass = 0; pass < 3; pass++) {
      const r = this.#step(img, H, pass);
      if (!r) break;
      H = r.H; ok = true; this.quality = r.quality;
      if (r.moved < 0.6 && pass) break;
    }
    if (ok) {
      const move = this.#distance(this.H, H); this.lastMove = move;
      if (move < 0.5) { const k = move < 0.2 ? 0.25 : 0.6; H = this.#blend(this.H, H, k); } // hold still when only noise moved
      this.H = H; this.lost = 0; this.fresh = false;
      return true;
    }
    this.lost++; this.quality = 0;
    if (this.lost >= 3 && this.lost % 3 === 0) return this.#recover(img);
    return false;
  }
  #step(img, H, pass) {
    const { w, h } = this;
    this.cur = warp(img, multiply(H, toMm), w, h, this.cur ?? undefined); gray(this.cur, this.curGray);
    const g = this.curGray.data, S = 1 / w, pts = [], edges = [], n = 2 * HALF + 1;
    let seen = 0;
    for (const f of this.points) {
      if (f.x - HALF - REACH < 0 || f.y - HALF - REACH < 0 || f.x + HALF + REACH >= w || f.y + HALF + REACH >= h) continue;
      if (!this.cur.data[(f.y * w + f.x) * 4 + 3]) continue;
      seen++;
      let best = -1, bx = 0, by = 0; const score = this.score ??= new Float32Array((2 * REACH + 1) ** 2), side = 2 * REACH + 1, coarse = pass === 0 ? 2 : 1;
      const at = (dx, dy) => {
        let m = 0, q = 0, d = 0, k = 0;
        for (let j = -HALF; j <= HALF; j++) { let i = (f.y + dy + j) * w + f.x + dx - HALF; for (let e = 0; e < n; e++, i++, k++) { const v = g[i]; m += v; q += v * v; d += v * f.patch[k]; } }
        q -= (m * m) / (n * n); return q > 40 ? d / Math.sqrt(q) : 0;
      };
      const reach = pass === 0 ? REACH : 3;
      for (let dy = -reach; dy <= reach; dy += coarse) for (let dx = -reach; dx <= reach; dx += coarse) { const s = at(dx, dy); if (s > best) { best = s; bx = dx; by = dy; } }
      if (best < 0.55) continue;
      if (coarse > 1) for (const [i, j] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) { const s = at(bx + i, by + j); if (s > best) { best = s; bx += i; by += j; } }
      if (best < 0.78) continue;
      let sx = 0, sy = 0;
      if (Math.abs(bx) < REACH && Math.abs(by) < REACH) { const l = at(bx - 1, by), r = at(bx + 1, by), u = at(bx, by - 1), d = at(bx, by + 1); sx = Math.max(-0.5, Math.min(0.5, (l - r) / (2 * (l + r - 2 * best) || 1))); sy = Math.max(-0.5, Math.min(0.5, (u - d) / (2 * (u + d - 2 * best) || 1))); }
      pts.push({ x: f.x * S, y: f.y * S, u: (f.x + bx + sx) * S, v: (f.y + by + sy) * S, w: best * best });
    }
    const buf = new Float32Array(13);
    for (const e of this.edges) {
      let best = 0, d = 0; const s = [], R = 6;
      for (let r = -R; r <= R; r++) { let c = 0; if (this.#profile(g, e, r, buf) > 15) for (let i = 0; i < 13; i++) c += buf[i] * e.ref[i]; s.push(c); if (c > best) { best = c; d = r; } }
      if (best < 0.85 || Math.abs(d) === R) continue;
      const l = s[d + R - 1], r = s[d + R + 1], sub = Math.max(-0.5, Math.min(0.5, (l - r) / (2 * (l + r - 2 * best) || 1)));
      edges.push({ x: e.x * S, y: e.y * S, nx: e.nx, ny: e.ny, d: (d + sub) * S, w: 0.4 * best });
    }
    if (pts.length + edges.length / 3 < 7) return null;
    const fit = fitMotion(pts, edges, 0.7 * S);
    if (!fit) return null;
    const ok = pts.filter((p) => { const [u, v] = apply(fit.H, p.x, p.y); return Math.hypot(u - p.u, v - p.v) < 2 * S; }).length, okE = edges.filter((e) => { const [u, v] = apply(fit.H, e.x, e.y); return Math.abs((u - e.x) * e.nx + (v - e.y) * e.ny - e.d) < 2 * S; }).length;
    if (ok < 5 && ok + okE < 14) return null;
    if (ok < 0.5 * pts.length && okE < 10) return null;
    const D = multiply(multiply(scaling(w), fit.H), scaling(1 / w)), next = multiply(multiply(H, multiply(toMm, D)), INV);
    return { H: next, moved: this.#distance(H, next), quality: Math.min(1, (ok + okE * 0.3) / Math.max(12, Math.min(40, seen * 0.6))) };
  }
  #corners(H) { const { w, h } = this.size; return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => apply(H, x, y)); }
  get corners() { return this.#corners(this.H); }
  #distance(A, B) { const a = this.#corners(A), b = this.#corners(B); return Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]))); }
  #blend(A, B, k) { const a = this.#corners(A), b = this.#corners(B), { w, h } = this.size; return fromCorners([[0, 0], [w, 0], [w, h], [0, h]], a.map((p, i) => [p[0] + k * (b[i][0] - p[0]), p[1] + k * (b[i][1] - p[1])])); }
  /** Lost it: look for a sheet anywhere, and accept it only if the drawing on it is the right one. */
  #recover(img) {
    const f = findSheet(img); if (!f) return false;
    const { w, h } = this.size; let best = null;
    for (let r = 0; r < 4; r++) {
      const c = [0, 1, 2, 3].map((i) => f.corners[(i + r) % 4]), H = fromCorners([[0, 0], [w, 0], [w, h], [0, h]], c), s = H && this.#step(img, H, 0);
      if (s && (!best || s.quality > best.quality)) best = s;
    }
    if (!best || best.quality < 0.45) return false;
    this.H = best.H; this.quality = best.quality; this.lost = 0; this.lastMove = 99; return true;
  }
  /** The page as it looks now, straightened, on the same canvas as `ref`. */
  view(img) { this.cur = warp(img, multiply(this.H, toMm), this.w, this.h, this.cur ?? undefined); return this.cur; }
}
const INV = Float64Array.of(DENSITY, 0, MARGIN * DENSITY, 0, DENSITY, MARGIN * DENSITY, 0, 0, 1);
