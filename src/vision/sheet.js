// Finds a sheet of paper in a camera picture: try several brightness splits, fit four sides to each bright
// region, then keep the one whose sides sit on real edges and pull its corners onto them precisely.

import { gray, boxBlur, regions, plane } from './image.js';
import { aspectOf } from './geometry.js';

const hull = (pts) => {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && turn(h.at(-2), h.at(-1), p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(pts), ...half([...pts].reverse())];
};
const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const areaOf = (q) => Math.abs(q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;

/** Drop hull corners, always the one that costs least, until four are left. Sides are extended, not cut. */
function toQuad(h) {
  let q = h.slice();
  while (q.length > 4) {
    let best = Infinity, at = -1, repl = null;
    for (let i = 0; i < q.length; i++) { // remove side i -> i+1 by meeting its neighbours outside it
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length], d = q[(i + 2) % q.length], p = meet(a, b, d, c);
      if (!p || turn(b, c, p) > 0) continue;
      const cost = Math.abs(turn(b, c, p)) / 2;
      if (cost < best) { best = cost; at = i; repl = p; }
    }
    if (at < 0) return null;
    q[at] = repl; q.splice((at + 1) % q.length, 1);
  }
  return q.length === 4 ? q : null;
}
const meet = (a, b, c, d) => { const x = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(x) < 1e-9) return null; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / x; return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };

/** Slide each side onto the strongest edge nearby, fit a line through it, and meet the lines. */
function snap(g, q, reach) {
  const { w, h, data } = g, at = (x, y) => { const X = Math.max(0, Math.min(w - 1.01, x)), Y = Math.max(0, Math.min(h - 1.01, y)), i = (Y | 0) * w + (X | 0), a = X % 1, b = Y % 1; return (data[i] * (1 - a) + data[i + 1] * a) * (1 - b) + (data[i + w] * (1 - a) + data[i + w + 1] * a) * b; };
  const lines = [], strength = [];
  for (let s = 0; s < 4; s++) {
    const a = q[s], b = q[(s + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], P = []; let sum = 0; const N = 40;
    for (let k = 0; k < N; k++) {
      const t = 0.04 + (0.92 * k) / (N - 1), x = a[0] + t * (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]);
      if (x < 2 || y < 2 || x > w - 3 || y > h - 3) continue;
      let best = 0, d = 0; const v = [];
      for (let r = -reach - 1; r <= reach + 1; r++) v.push(at(x + n[0] * r, y + n[1] * r));
      for (let r = 1; r < v.length - 1; r++) { const e = v[r + 1] - v[r - 1]; if (e > best) { best = e; d = r; } } // n points inwards: paper is the brighter side
      if (!d) continue;
      const l = d > 1 ? v[d] - v[d - 2] : 0, r = d < v.length - 2 ? v[d + 2] - v[d] : 0, sub = (l - r) / (2 * (l + r - 2 * best) || 1), D = d - reach - 1 + Math.max(-0.5, Math.min(0.5, sub));
      P.push([x + n[0] * D, y + n[1] * D, best]); sum += best;
    }
    if (P.length < 8) return null;
    // Robust line: start from the median offset, then reweight.
    let m = [n[0], n[1], 0]; { const o = P.map((p) => m[0] * p[0] + m[1] * p[1]).sort((x, y) => x - y); m[2] = o[o.length >> 1]; }
    for (let it = 0; it < 8; it++) {
      let W = 0, X = 0, Y = 0, xx = 0, xy = 0, yy = 0; const lim = Math.max(0.8, 5 - it);
      const ws = P.map((p) => { const e = (m[0] * p[0] + m[1] * p[1] - m[2]) / lim; return Math.abs(e) < 1 ? (1 - e * e) ** 2 * Math.min(p[2], 40) : 0; });
      P.forEach((p, i) => { W += ws[i]; X += ws[i] * p[0]; Y += ws[i] * p[1]; }); if (!W) break; X /= W; Y /= W;
      P.forEach((p, i) => { const u = p[0] - X, v = p[1] - Y; xx += ws[i] * u * u; xy += ws[i] * u * v; yy += ws[i] * v * v; });
      const th = 0.5 * Math.atan2(2 * xy, xx - yy); m = [-Math.sin(th), Math.cos(th), 0]; if (m[0] * n[0] + m[1] * n[1] < 0) m = [-m[0], -m[1], 0]; m[2] = m[0] * X + m[1] * Y;
    }
    lines.push(m); strength.push(sum / N);
  }
  const c = lines.map((m, i) => { const k = lines[(i + 3) % 4], D = k[0] * m[1] - k[1] * m[0]; return Math.abs(D) < 1e-6 ? null : [(k[2] * m[1] - k[1] * m[2]) / D, (k[0] * m[2] - k[2] * m[0]) / D]; });
  return c.includes(null) ? null : { corners: c, strength: Math.min(...strength) };
}

/**
 * Is this the edge of a sheet? Along a real edge the inside is steadily brighter than the outside. Beside a drawn
 * line both sides are the same paper, however strong the line itself is. Returns 0..1 for the weakest side.
 */
function sides(g, q, N = 28) {
  const { w, h, data } = g, at = (x, y) => (x < 0 || y < 0 || x > w - 1 || y > h - 1 ? -1 : data[Math.round(y) * w + Math.round(x)]); let worst = 1;
  for (let s = 0; s < 4; s++) {
    const a = q[s], b = q[(s + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 12) return 0; const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], steps = []; let light = 0;
    for (let k = 0; k < N; k++) { const t = 0.04 + (0.92 * k) / (N - 1), x = a[0] + t * (b[0] - a[0]), y = a[1] + t * (b[1] - a[1]); let i = 0, o = 0, c = 0; for (const r of [2, 3, 4, 5]) { const p = at(x + n[0] * r, y + n[1] * r), v = at(x - n[0] * r, y - n[1] * r); if (p < 0 || v < 0) continue; i += p; o += v; c++; } if (c) { steps.push((i - o) / c); light += i / c; } }
    if (steps.length < N * 0.6) return 0; light /= steps.length; steps.sort((x, y) => x - y); const mid = steps[steps.length >> 1], low = steps[Math.floor(steps.length * 0.2)]; // nearly all of the side must agree, not just some of it
    worst = Math.min(worst, Math.max(0, Math.min(1, mid / (0.05 * light + 1))) * Math.max(0, Math.min(1, 0.35 + low / (0.03 * light + 1)))); if (!worst) return 0;
  }
  return worst;
}
/** Long straight edges by voting, each with its bright side known, then every way four of them can frame a page. */
function framesFromLines(s) {
  const { w, h, data } = s, A = 120, step = 2, off = Math.hypot(w, h), R = Math.ceil((2 * off) / step), votes = new Float32Array(A * R), cos = [], sin = []; for (let a = 0; a < A; a++) { cos.push(Math.cos((a * 2 * Math.PI) / A)); sin.push(Math.sin((a * 2 * Math.PI) / A)); }
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x, gx = data[i + 1] - data[i - 1] + data[i + 2] - data[i - 2], gy = data[i + w] - data[i - w] + data[i + 2 * w] - data[i - 2 * w], m = Math.hypot(gx, gy) / (0.02 * data[i] + 1); if (m < 1) continue; const a0 = Math.round((Math.atan2(gy, gx) / (2 * Math.PI)) * A) + A, v = Math.min(m, 4); for (let d = -2; d <= 2; d++) { const a = (a0 + d) % A; votes[a * R + Math.round((x * cos[a] + y * sin[a] + off) / step)] += v; } }
  const lines = []; for (let n = 0; n < 22; n++) { let b = 0, at = -1; for (let i = 0; i < votes.length; i++) if (votes[i] > b) { b = votes[i]; at = i; } if (at < 0 || b < 0.18 * h) break; const a = Math.floor(at / R), r = at % R; lines.push({ a, m: [cos[a], sin[a], r * step - off] }); for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const q = r + j; if (q >= 0 && q < R) votes[((a + i + A) % A) * R + q] = 0; } }
  const turnBy = (p, q) => { const d = (((q.a - p.a) % A) + A) % A; return (d * 360) / A; }, pairs = [], out = []; for (const p of lines) for (const q of lines) { const d = turnBy(p, q); if (d > 140 && d < 220) pairs.push([p, q]); }
  const cut = (p, q) => { const D = p.m[0] * q.m[1] - p.m[1] * q.m[0]; return Math.abs(D) < 0.2 ? null : [(p.m[2] * q.m[1] - p.m[1] * q.m[2]) / D, (p.m[0] * q.m[2] - p.m[2] * q.m[0]) / D]; };
  // Going round clockwise on screen, the bright side of each edge turns by about a quarter each time.
  for (const [a, c] of pairs) for (const [b, d] of pairs) { if (!(turnBy(a, b) > 50 && turnBy(a, b) < 130 && turnBy(c, d) > 50 && turnBy(c, d) < 130) || !(a.a < c.a) ) continue; const q = [cut(d, a), cut(a, b), cut(b, c), cut(c, d)]; if (q.includes(null) || q.some(([x, y]) => x < -0.05 * w || y < -0.05 * h || x > 1.05 * w || y > 1.05 * h)) continue; if ([0, 1, 2, 3].some((i) => turn(q[i], q[(i + 1) % 4], q[(i + 2) % 4]) <= 0)) continue; const area = areaOf(q); if (area < 0.05 * w * h) continue; const v = sides(s, q, 14); if (v > 0.05) out.push({ q, v: v * Math.min(1, Math.sqrt(area / (0.15 * w * h))) }); }
  return out.sort((a, b) => b.v - a.v).slice(0, 8).map((o) => o.q);
}

/** Returns { corners: [tl, tr, br, bl] in picture pixels, score } or null. */
export function findSheet(img) {
  const k = Math.max(1, Math.round(img.w / 400)), g = gray(img), w = Math.floor(img.w / k), h = Math.floor(img.h / k), small = plane(w, h);
  const soft = k > 1 ? boxBlur(g, k >> 1) : g;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small.data[y * w + x] = soft.data[(y * k + (k >> 1)) * img.w + x * k + (k >> 1)];
  const s = boxBlur(small, 1), sorted = Float32Array.from(s.data).sort(), tries = [];
  for (const f of [0.35, 0.45, 0.55, 0.65, 0.75, 0.85]) tries.push(sorted[Math.floor(0.03 * w * h)] * (1 - f) + sorted[Math.floor(0.97 * w * h)] * f);
  const wide = boxBlur(small, Math.round(w / 6)); // also a split that follows uneven light
  // Splits by brightness fail when light falls off across a pale desk, so also split along visible edges.
  const slope = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; slope[i] = Math.hypot(s.data[i + 1] - s.data[i - 1], s.data[i + w] - s.data[i - w]) / (0.02 * s.data[i] + 1); }
  const masks = [...tries.map((v) => (i) => s.data[i] > v), (i) => s.data[i] > wide.data[i] + 4, ...[2, 3.2, 5].map((v) => (i) => slope[i] < v)];
  let best = null; const judge = (q, near, fill) => {
    const A = areaOf(q), c = snap(small, q, near); if (!c || areaOf(c.corners) < 0.6 * A || c.corners.some(([x, y]) => x < -w * 0.05 || y < -h * 0.05 || x > w * 1.05 || y > h * 1.05)) return;
    const score = sides(s, c.corners) * fill * Math.min(1, Math.sqrt(A / (0.15 * w * h))); if (score > (best?.score ?? 0)) best = { corners: c.corners, score };
  };
  for (const test of masks) {
    const mask = new Uint8Array(w * h); for (let i = 0; i < mask.length; i++) mask[i] = test(i) ? 1 : 0;
    const { labels, list } = regions(mask, w, h, false);
    for (const r of list.filter((q) => q.area > 0.04 * w * h).sort((a, b) => b.area - a.area).slice(0, 3)) {
      const pts = [];
      for (let y = r.y0; y <= r.y1; y++) { let a = -1, b = -1; for (let x = r.x0; x <= r.x1; x++) if (labels[y * w + x] === r.id) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push([a, y], [b, y]); }
      const q = toQuad(hull(pts)); if (!q) continue;
      const A = areaOf(q), fill = r.area / A; if (fill < 0.72 || A < 0.05 * w * h || A > 0.97 * w * h) continue;
      judge(q, 4, Math.min(1, fill));
    }
  }
  if (!best || best.score < 0.6) for (const q of framesFromLines(s)) judge(q, 3, 1); // faint edges: paper on a pale desk
  if (!best || best.score < 0.12) return null;
  const up = best.corners.map(([x, y]) => [(x + 0.5) * k - 0.5, (y + 0.5) * k - 0.5]), fine = snap(g, up, Math.max(3, k * 2));
  const c = fine ? fine.corners : up, mx = c.reduce((a, p) => a + p[0], 0) / 4, my = c.reduce((a, p) => a + p[1], 0) / 4;
  const round = [...c].sort((a, b) => Math.atan2(a[1] - my, a[0] - mx) - Math.atan2(b[1] - my, b[0] - mx)), first = round.reduce((b, p, i) => (p[0] + p[1] < round[b][0] + round[b][1] ? i : b), 0);
  return { corners: [0, 1, 2, 3].map((i) => round[(first + i) % 4]), score: best.score };
}

/** Sheet size in mm from its picture corners. Snaps to A4 or US Letter when close. */
export function sheetSize(corners, w, h) {
  const { aspect } = aspectOf(corners, w / 2, h / 2), wide = aspect >= 1, a = wide ? aspect : 1 / aspect;
  const [L, S] = Math.abs(a - 1.4143) < Math.abs(a - 1.2941) + 0.03 ? [297, 210] : [279.4, 215.9], r = a > 1.1 && a < 1.75 ? [L, S] : [250, 250 / Math.min(4, a)];
  return wide ? { w: r[0], h: r[1] } : { w: r[1], h: r[0] };
}
