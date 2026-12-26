// Finds the pointing fingertip by asking what is different about the page. The straightened page is compared
// with the original scan. A shadow darkens paper without changing its colour much; a hand or pen changes both
// or blocks the light almost completely. No skin colour is assumed and no trained model is needed.

import { regions, morph, distance } from './image.js';
import { DENSITY, MARGIN } from './track.js';
import { cameraAt, drop } from './geometry.js';

const PAD = 6; // a fingertip's outline floats about this many mm above the point it touches

export class FingerFinder {
  /** frame: { w, h } of the camera picture; focal: lens focal length in its pixels. */
  constructor(tracker, frame, focal = frame.w * 0.8) {
    const { ref, w, h } = tracker; Object.assign(this, { t: tracker, w, h, frame, focal });
    const n = w * h, r = blur3(ref, w, h), m = Math.round(MARGIN * DENSITY); this.ref = r;
    let max = 0; const hist = new Uint32Array(256); for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) hist[r[(y * w + x) * 3 + 1] | 0]++;
    { let c = 0, all = (w - 2 * m) * (h - 2 * m); for (let v = 255; v >= 0; v--) { c += hist[v]; if (c > 0.5 * all) { max = v; break; } } }
    this.paper = new Uint8Array(n); // 1 where the scan shows blank paper, 2 where it shows ink
    for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, g = r[i * 3 + 1]; this.paper[i] = g > 0.58 * max ? 1 : 2; }
    this.mask = new Uint8Array(n);
  }

  /** view: the current straightened page. Returns null or { x, y, width, reach, area } in paper mm. */
  find(view) {
    const { w, h, ref, paper, mask } = this, cur = blur3(view, w, h), n = w * h, V = view.data, gain = this.#light(cur), m = Math.round(MARGIN * DENSITY);
    const [gx, gy] = gain.slope;
    mask.fill(0);
    let on = 0;
    for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) {
      const i = y * w + x, j = i * 3; if (!V[i * 4 + 3]) continue;
      const lit = 1 + gx * (x / w - 0.5) + gy * (y / h - 0.5), a = cur[j] / (ref[j] * gain.c[0] * lit + 1), b = cur[j + 1] / (ref[j + 1] * gain.c[1] * lit + 1), c = cur[j + 2] / (ref[j + 2] * gain.c[2] * lit + 1), k = (a + b + c) / 3;
      let hit;
      if (paper[i] === 1) { const chroma = (Math.max(a, b, c) - Math.min(a, b, c)) / (k + 0.05); hit = chroma > gain.tol || k < 0.36; }
      else hit = k > 1.9 || (k > 0.5 && (Math.max(a, b, c) - Math.min(a, b, c)) / (k + 0.05) > 0.45);
      if (hit) { mask[i] = 1; on++; }
    }
    // Ink under a pen or finger looks the same either way, which would cut a thin pen in pieces wherever it crosses
    // writing. Ink with the hand on both sides of it is under the hand.
    const under = []; for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x; if (paper[i] !== 2 || mask[i]) continue; for (const d of [1, w, w + 1, w - 1]) { let a = 0, b = 0; for (let k = 1; k <= 5 && !(a && b); k++) { a ||= mask[i + d * k]; b ||= mask[i - d * k]; } if (a && b) { under.push(i); break; } } } for (const i of under) mask[i] = 1;
    this.covered = on / ((w - 2 * m) * (h - 2 * m));
    if (on < 40) return null;
    const solid = morph(morph(mask, w, h, 2), w, h, -2), open = morph(solid, w, h, -1), clean = morph(open, w, h, 1);
    for (let i = 0; i < n; i++) clean[i] &= solid[i];
    const { labels, list } = regions(clean, w, h), e = m + 4;
    let best = null; // the largest thing that reaches in from an edge of the page
    for (const r of list) if (r.area > 60 && (r.x0 <= e || r.y0 <= e || r.x1 >= w - 1 - e || r.y1 >= h - 1 - e) && (!best || r.area > best.area)) best = r;
    if (!best) return null;
    const only = new Uint8Array(n); for (let y = best.y0; y <= best.y1; y++) for (let x = best.x0; x <= best.x1; x++) { const i = y * w + x; if (labels[i] === best.id) only[i] = 1; }
    const wide = distance(only, w, h);
    const { tip, far, order, D } = this.#tip(labels, best, e, wide);
    if (tip < 0 || far < 12 * DENSITY) return null;                       // barely over the edge
    // Fingertip shape: how wide is it just behind the end, and which way does it point?
    const mm = DENSITY;
    let bx = 0, by = 0, bn = 0, tx = 0, ty = 0, tn = 0; let half = 0;
    for (const p of order) { const back = far - D[p], x = p % w, y = (p / w) | 0; const off = Math.hypot(x - tip % w, y - ((tip / w) | 0)); if (off > 34 * mm || off > 1.2 * back + 7 * mm) continue; // curled fingers can be just as far from the palm, but not this near the tip
      if (back < 1.8 * mm && off < 12 * mm) { tx += x; ty += y; tn++; } else if (back > 14 * mm && back < 24 * mm) { bx += x; by += y; bn++; } if (back > 3 * mm && back < 13 * mm && wide[p] > half) half = wide[p]; }
    if (!tn || !bn) return null;
    tx /= tn; ty /= tn; bx /= bn; by /= bn;
    const L = Math.hypot(tx - bx, ty - by) || 1, dx = (tx - bx) / L, dy = (ty - by) / L;
    if (half > 15 * mm) return null;                                      // a palm or an object, not a pointing finger
    let ex = tx, ey = ty; // a pen narrows to a point that the clean-up above rubs out: follow it to its end
    if (half < 4.2 * mm) for (let d = 1, miss = 0; d < 16 * mm && miss < 3; d++) { const X = tx + dx * d, Y = ty + dy * d; let on = false; for (let q = -2; q <= 2; q++) { const i = Math.round(Y + dx * q) * w + Math.round(X - dy * q); if (mask[i]) on = true; } if (on) { ex = X; ey = Y; miss = 0; } else miss++; }
    const pen = half < 4.2 * mm; if (pen) { tx = ex; ty = ey; }
    const inset = pen ? 0.8 * mm : Math.min(half, 9 * mm) * 0.92;
    const seen = [(tx - dx * inset) / mm - MARGIN, (ty - dy * inset) / mm - MARGIN], C = cameraAt(this.t.H, this.frame.w, this.frame.h, this.focal), [x, y] = drop(seen, C, pen ? 1 : PAD);
    return { x, y, pen, width: (2 * half) / mm, dx, dy, reach: far / mm, area: best.area / mm / mm };
  }
  /** Overall brightness, colour cast and left-right / top-bottom slope relative to the scan. */
  #light(cur) {
    const { w, h, ref, paper } = this, rs = [[], [], []], cells = [];
    for (let y = 20; y < h - 20; y += 9) for (let x = 20; x < w - 20; x += 9) { const i = y * w + x; if (paper[i] !== 1 || !cur[i * 3 + 1]) continue; const q = [0, 1, 2].map((k) => cur[i * 3 + k] / (ref[i * 3 + k] + 1)); q.forEach((v, k) => rs[k].push(v)); cells.push([x / w - 0.5, y / h - 0.5, (q[0] + q[1] + q[2]) / 3]); }
    if (!cells.length) return { c: [1, 1, 1], slope: [0, 0], tol: 0.16 };
    const pick = (a, f) => a.sort((p, q) => p - q)[Math.floor(f * (a.length - 1))], c = rs.map((a) => pick(a, 0.7)), mean = (c[0] + c[1] + c[2]) / 3;
    let sx = 0, sy = 0; // robust slope from cells that still look like lit paper
    for (let it = 0; it < 4; it++) { let xx = 1e-3, yy = 1e-3, xv = 0, yv = 0; for (const [x, y, v] of cells) { const e = v / mean - 1 - sx * x - sy * y; if (Math.abs(e) > 0.12) continue; xx += x * x; yy += y * y; xv += x * (v / mean - 1 - sy * y); yv += y * (v / mean - 1 - sx * x); } sx = Math.max(-0.6, Math.min(0.6, xv / xx)); sy = Math.max(-0.6, Math.min(0.6, yv / yy)); }
    // Noisy pictures need a wider colour tolerance: measure the scatter on cells judged to be plain paper.
    let s = 0, n = 0; for (let y = 24; y < h - 24; y += 11) for (let x = 24; x < w - 24; x += 11) { const i = y * w + x; if (paper[i] !== 1) continue; const a = cur[i * 3] / (ref[i * 3] * c[0] + 1), b = cur[i * 3 + 2] / (ref[i * 3 + 2] * c[2] + 1); if (Math.abs(a - 1) > 0.2) continue; const d = a - b; if (Math.abs(d) < 0.12) { s += d * d; n++; } }
    const noise = n > 10 ? Math.sqrt(s / n) : 0.03;
    return { c, slope: [sx, sy], tol: Math.max(0.105, Math.min(0.2, 0.07 + 2.6 * noise)) };
  }
  /**
   * Walk outwards through the shape from its thickest place (palm or arm). The pointing tip is the most distant
   * dead end that is not where the arm leaves the page; a thumb or curled finger is a dead end too, but nearer.
   */
  #tip(labels, r, e, wide) {
    const { w, h } = this, D = this.D ??= new Float32Array(w * h), order = []; D.fill(-1);
    let start = 0, thick = -1;
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const p = y * w + x; if (labels[p] === r.id && wide[p] > thick) { thick = wide[p]; start = p; } }
    if (thick < 13 * DENSITY) { // only a finger is over the page, so its thickest place could be anywhere along it: begin where it comes in
      let rim = -1; for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) { const p = y * w + x; if ((x <= e || y <= e || x >= w - 1 - e || y >= h - 1 - e) && labels[p] === r.id && wide[p] > rim) { rim = wide[p]; start = p; } }
    }
    D[start] = 0; const buckets = [[start]]; // distances in thirds of a pixel: straight steps cost 3, diagonal steps 4
    for (let d = 0; d < buckets.length; d++) for (const p of buckets[d] ?? []) {
      if (Math.abs(D[p] - d / 3) > 0.1) continue; // a shorter way was found since
      order.push(p);
      const x = p % w, y = (p / w) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { if (!i && !j) continue; const X = x + i, Y = y + j, q = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || labels[q] !== r.id) continue; const nd = d + (i && j ? 4 : 3); if (D[q] < 0 || nd / 3 < D[q] - 0.1) { D[q] = nd / 3; (buckets[nd] ??= []).push(q); } }
    }
    // How far back from an end the shape stays as thin as a finger. A pointing finger or pen is long; a curled one is not.
    const nb = [1, -1, w, -w, w + 1, w - 1, 1 - w, -1 - w], reach = (p) => { let q = p, n = 0; while (D[q] > 0 && n < 60 * DENSITY) { let next = q; for (const d of nb) if (labels[q + d] === r.id && D[q + d] < D[next]) next = q + d; if (next === q) break; n += D[q] - D[next]; q = next; let c = q; for (let k = 0; k < 16; k++) { let up = c; for (const d of nb) if (wide[c + d] > wide[up]) up = c + d; if (up === c) break; c = up; } if (wide[c] > 10.5 * DENSITY) break; } return n; };
    const R = 7, ends = []; let best = null, top1 = order.length ? D[order[order.length - 1]] : 0;
    for (let k = order.length - 1; k >= 0 && ends.length < 6; k--) {
      const p = order[k], x = p % w, y = (p / w) | 0; if (D[p] < 0.5 * top1) break;
      if (x <= e + 1 || y <= e + 1 || x >= w - 2 - e || y >= h - 2 - e || ends.some((q) => Math.hypot(q % w - x, ((q / w) | 0) - y) < 9 * DENSITY)) continue;
      let top = true;
      for (let j = -R; j <= R && top; j++) for (let i = -R; i <= R; i++) if (labels[p + j * w + i] === r.id && D[p + j * w + i] > D[p] + 0.4) { top = false; break; }
      if (top) { ends.push(p); const v = D[p] + reach(p); if (!best || v > best.v) best = { v, p }; }
    }
    if (best) return { tip: best.p, far: D[best.p], order, D };
    return { tip: -1, far: 0, order, D };
  }
}

function blur3(img, w, h) { // RGB, 3x3 mean, as floats
  const s = img.data, o = new Float32Array(w * h * 3), t = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4, j = (y * w + x) * 3; for (let k = 0; k < 3; k++) t[j + k] = s[i - 4 + k] + s[i + k] + s[i + 4 + k]; }
  for (let y = 1; y < h - 1; y++) for (let i = y * w * 3, e = i + w * 3; i < e; i++) o[i] = (t[i - w * 3] + t[i] + t[i + w * 3]) / 9;
  return o;
}
