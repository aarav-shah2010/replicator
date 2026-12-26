// Turns a straightened picture of the page into a list of controls. Shapes are recognised by plain geometry,
// so every decision can be explained; only the characters go through a (tiny) learned model.

import { warp, gray, boxBlur, regions, morph, distance, plane } from './image.js';
import { multiply } from './geometry.js';

export const RES = 4; // pixels per mm while reading lettering
const S = 2;          // pixels per mm while looking for shapes
const mm2 = RES * RES;

const inset = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const area = (b) => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1);
const overlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 1) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + 1);
const iou = (a, b) => { const o = overlap(a, b); return o / (area(a) + area(b) - o); };

/** Straighten the page. Several pictures of the same still page can be averaged to beat noise. */
export function rectify(img, H, size) { const w = Math.round(size.w * RES), h = Math.round(size.h * RES); return warp(img, multiply(H, Float64Array.of(1 / RES, 0, 0, 0, 1 / RES, 0, 0, 0, 1)), w, h); }

/** 1 where there is ink. Uneven light is divided out first. */
export function inkOf(page) {
  const { w, h } = page, g = gray(page), r = 9 * RES, keep = plane(w, h), num = plane(w, h); let bg = boxBlur(g, r);
  for (let it = 0; it < 2; it++) { for (let i = 0; i < g.data.length; i++) { const k = g.data[i] > bg.data[i] * 0.94 ? 1 : 0; keep.data[i] = k; num.data[i] = k * g.data[i]; } const a = boxBlur(num, r), b = boxBlur(keep, r); for (let i = 0; i < a.data.length; i++) a.data[i] = b.data[i] > 0.02 ? a.data[i] / b.data[i] : bg.data[i]; bg = a; }
  const d = new Float32Array(w * h), m = Math.round(2 * RES); let v = 0, n = 0; const hist = new Uint32Array(1000);
  for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, q = 1 - g.data[i] / (bg.data[i] + 1); d[i] = q; if (keep.data[i]) { v += q * q; n++; } else if (q > 0) hist[Math.min(999, (q * 1000) | 0)]++; }
  const noise = Math.sqrt(v / Math.max(1, n)); let dark = 0, c = 0, all = 0; for (let i = 100; i < 1000; i++) all += hist[i]; for (let i = 999; i >= 100; i--) { c += hist[i]; if (c > 0.15 * all) { dark = i / 1000; break; } }
  const t = Math.max(0.085, 4 * noise, 0.36 * dark), ink = new Uint8Array(w * h); for (let i = 0; i < d.length; i++) ink[i] = d[i] > t ? 1 : 0;
  const { labels, list } = regions(ink, w, h), small = new Uint8Array(list.length + 1); for (const q of list) if (q.area < 0.35 * mm2) small[q.id] = 1; for (let i = 0; i < ink.length; i++) if (small[labels[i]]) ink[i] = 0;
  return ink;
}

/** Every control-like shape in the ink, in half-resolution pixels, however the page is turned. */
export function findShapes(full, W, H) {
  const w = W >> 1, h = H >> 1, ink = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * (y * W + x); ink[y * w + x] = full[i] | full[i + 1] | full[i + W] | full[i + W + 1]; }
  const pen = penWidth(ink, w, h), found = [], take = (s, c, gap) => { if (c && !found.some((f) => iou(f.c.px, c.px) > 0.55)) found.push({ s, c, gap }); };
  // Lettering is left out of the wider searches: it would join up with the outline around it.
  const first = regions(ink, w, h), long = first.list.map((r) => Math.max(r.w, r.h) > 11 * S), strokes = Uint8Array.from(first.labels, (v) => (v && long[v - 1] ? 1 : 0));
  // Look for enclosed areas and knobbed lines, first in the ink as drawn, then allowing ever wider gaps.
  for (const gap of [0, 0.6, 1.15, 2.1, 3]) {
    // Swelling the ink seals open corners; each enclosed area is then grown back by the same amount.
    const src = gap > 0.6 ? strokes : ink, R = gap * S, inv = Uint8Array.from(src, (v) => 1 - v), holes = regions(gap ? Uint8Array.from(distance(inv, w, h), (d) => (d > R ? 1 : 0)) : inv, w, h, false);
    for (const r of holes.list) if (r.x0 > 0 && r.y0 > 0 && r.x1 < w - 1 && r.y1 < h - 1 && Math.min(r.w, r.h) > 6 * S - 2 * R && r.area < 0.5 * w * h) { const s = enclosed(r, holes.labels, w, h, R, pen); if (!gap || s.area > 210 * S * S) { const c = asContainer(s, ink, w, h, pen); if (c && (gap < 2 || rim(s, ink, w, h, pen) > 0.87)) take(s, c, gap); } }
    const marks = regions(bridge(src, w, h, Math.round(R)), w, h); for (const r of marks.list) {
      if (Math.max(r.w, r.h) < 20 * S) continue; const s = silhouette(r, marks.labels, w); take(s, asLineSlider(s), gap);
      if (!gap && Math.min(r.w, r.h) > 9 * S && Math.min(r.w, r.h) < 24 * S) { const c = asTightSlot(s, holes.list, pen); if (c) { for (let i = found.length - 1; i >= 0; i--) if (overlap(found[i].c.px, r) > 0.8 * area(found[i].c.px)) found.splice(i, 1); take(s, c, gap); } }
    }
  }
  // Settle nesting: one shape around several is only a frame; one shape inside another is part of its picture.
  found.sort((p, q) => area(q.c.px) - area(p.c.px));
  const line = (f) => f.c.shape === 'line', within = (a, b) => overlap(a.c.px, b.c.px) > 0.8 * area(a.c.px), kept = [], solid = found.filter((f) => !line(f) && Math.min(f.s.r.w, f.s.r.h) > 9 * S);
  const frame = (f) => solid.filter((k) => k !== f && k.gap <= f.gap && within(k, f) && !found.some((m) => m !== k && m !== f && !line(m) && within(k, m) && area(m.c.px) < area(f.c.px) * 0.98)).length > 1;
  for (const f of found) if (!line(f) && !frame(f) && !kept.some((g) => overlap(g.c.px, f.c.px) > 0.3 * area(f.c.px))) kept.push(f);
  for (const f of [...found].sort((p, q) => p.gap - q.gap)) if (line(f) && !kept.some((g) => overlap(g.c.px, f.c.px) > 0.12 * Math.min(area(g.c.px), area(f.c.px)))) kept.push(f);
  // Two maps at half resolution: which shape covers a place, and where inside a button its label may be.
  const cover = new Uint8Array(w * h), content = new Uint8Array(w * h);
  kept.forEach(({ s, c }, k) => { const skin = pen + 0.9 * S, d = c.kind === 'button' && distance(s.fill, s.bw, s.bh); for (let y = 0; y < s.r.h; y++) for (let x = 0; x < s.r.w; x++) { const i = (y + 1) * s.bw + x + 1, j = (s.r.y0 + y) * w + s.r.x0 + x; if (s.fill[i]) { cover[j] = k + 1; if (d && d[i] > skin) content[j] = k + 1; } } });
  return { shapes: kept.map((f) => f.c), cover, content, w, h };
}

function bridge(ink, w, h, R) {
  if (!R) return ink; const P = R + 3, W = w + 2 * P, H = h + 2 * P, pad = new Uint8Array(W * H); for (let y = 0; y < h; y++) pad.set(ink.subarray(y * w, (y + 1) * w), (y + P) * W + P);
  const shut = morph(morph(pad, W, H, R), W, H, -R), out = new Uint8Array(w * h); for (let y = 0; y < h; y++) out.set(shut.subarray((y + P) * W + P, (y + P) * W + P + w), y * w);
  for (let i = 0; i < out.length; i++) out[i] |= ink[i]; return out;
}
/** Line thickness: a long stroke has two sides, so thickness is twice its area over its edge length. */
function penWidth(ink, w, h) { let n = 0, e = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (ink[i]) { n++; e += 4 - ink[i - 1] - ink[i + 1] - ink[i - w] - ink[i + w]; } } return inset((2.4 * n) / (e || 1), 0.4 * S, 3 * S); }
const shape = (r, bw, bh, fill) => { let n = 0; for (const v of fill) n += v; return { r, bw, bh, fill, area: n, has: (x, y) => { const X = x - r.x0 + 1, Y = y - r.y0 + 1; return X >= 0 && Y >= 0 && X < bw && Y < bh && fill[Y * bw + X] === 1; } }; };
/** A mark with everything it encloses filled in. */
function silhouette(r, labels, w) {
  const bw = r.w + 2, bh = r.h + 2, inv = new Uint8Array(bw * bh).fill(1); for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (labels[(r.y0 + y) * w + r.x0 + x] === r.id) inv[(y + 1) * bw + x + 1] = 0;
  const o = regions(inv, bw, bh, false).labels; return shape(r, bw, bh, Uint8Array.from(o, (v) => (v === o[0] ? 0 : 1)));
}
/** An enclosed area with whatever is drawn inside it, grown to the outer edge of its outline. */
function enclosed(q, labels, w, h, back, pen) {
  const g = Math.ceil(back + pen), x0 = Math.max(0, q.x0 - g), y0 = Math.max(0, q.y0 - g), x1 = Math.min(w - 1, q.x1 + g), y1 = Math.min(h - 1, q.y1 + g), r = { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 }, bw = r.w + 2, bh = r.h + 2, inv = new Uint8Array(bw * bh).fill(1);
  for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++) if (labels[y * w + x] === q.id) inv[(y - y0 + 1) * bw + x - x0 + 1] = 0;
  const o = regions(inv, bw, bh, false).labels, d = distance(Uint8Array.from(o, (v) => (v === o[0] ? 1 : 0)), bw, bh);
  return { ...shape(r, bw, bh, Uint8Array.from(d, (v) => (v <= back + pen ? 1 : 0))), core: Uint8Array.from(d, (v) => (v <= back ? 1 : 0)) };
}

/** A line with a knob on it: thin along most of its length, thick in one place. */
function asLineSlider(s) {
  for (const upright of [false, true]) {
    const L = upright ? s.bh : s.bw, T = upright ? s.bw : s.bh; if (L < 34 * S || L < 2.3 * T) continue;
    const at = (i, j) => s.fill[upright ? i * s.bw + j : j * s.bw + i], thick = new Float32Array(L), mid = new Float32Array(L);
    for (let i = 0; i < L; i++) { let a = -1, b = -1; for (let j = 0; j < T; j++) if (at(i, j)) { if (a < 0) a = j; b = j; } if (a >= 0) { thick[i] = b - a + 1; mid[i] = (a + b) / 2; } }
    const pen = [...thick].filter(Boolean).sort((a, b) => a - b)[Math.floor(L * 0.3)], lim = Math.max(3.4 * S, 1.9 * pen); if (pen > 5 * S) continue;
    let runs = [], k = null; for (let i = 0; i < L; i++) { if (thick[i] > lim) { if (!k) runs.push(k = { a: i, b: i, t: 0 }); k.b = i; k.t = Math.max(k.t, thick[i]); } else if (k && i - k.b > 1.2 * S) k = null; }
    runs = runs.filter((q) => q.b - q.a > 1.2 * S); const tall = runs.sort((a, b) => b.t * (b.b - b.a) - a.t * (a.b - a.a))[0], covered = runs.reduce((a, q) => a + q.b - q.a + 1, 0);
    if (covered > 0.5 * L || (!tall && L < 45 * S)) continue;
    if (runs.length > 2) continue;                                     // joined-up writing, not a slider
    const o = upright ? [s.r.y0 - 1, s.r.x0 - 1] : [s.r.x0 - 1, s.r.y0 - 1], thin = [...mid.keys()].filter((i) => thick[i] && thick[i] <= lim), line = fitLine(thin.map((i) => [i, mid[i]]));
    if (line.rms > 2.2 * S) continue;
    const p = (i) => (upright ? [o[1] + line.a + line.b * i, o[0] + i] : [o[0] + i, o[1] + line.a + line.b * i]), ends = [p(1), p(L - 2)], half = Math.max(5 * S, (tall?.t ?? 0) / 2), side = upright ? 0 : 1, lo = Math.min(ends[0][side], ends[1][side]) - half, hi = Math.max(ends[0][side], ends[1][side]) + half;
    return { kind: 'slider', shape: 'line', px: upright ? { x0: lo, x1: hi, y0: ends[0][1], y1: ends[1][1] } : { x0: ends[0][0], x1: ends[1][0], y0: lo, y1: hi }, ends, knob: tall ? p((tall.a + tall.b) / 2) : null };
  }
  return null;
}
function fitLine(p) { let n = p.length || 1, sx = 0, sy = 0, xx = 0, xy = 0; for (const [x, y] of p) { sx += x; sy += y; } sx /= n; sy /= n; for (const [x, y] of p) { xx += (x - sx) ** 2; xy += (x - sx) * (y - sy); } const b = xx ? xy / xx : 0, a = sy - b * sx; return { a, b, rms: Math.sqrt(p.reduce((s, [x, y]) => s + (y - a - b * x) ** 2, 0) / n) }; }

/** How much of the way round a shape there is really a line, judged from the ink as drawn. */
function rim(s, ink, w, h, pen) {
  let n = 0, on = 0; const deep = pen + 0.9 * S, has = (x, y) => { const X = Math.round(x), Y = Math.round(y); return X >= 0 && Y >= 0 && X < w && Y < h && ink[Y * w + X]; }, full = (x, y) => { const X = Math.round(x) - s.r.x0 + 1, Y = Math.round(y) - s.r.y0 + 1; return X >= 0 && Y >= 0 && X < s.bw && Y < s.bh && s.fill[Y * s.bw + X]; };
  const cast = (x, y, dx, dy, most) => { let t = 0; while (t < most && !full(x + dx * t, y + dy * t)) t++; if (t >= most) return; n++; for (let q = -1; q <= deep; q += 0.7) if (has(x + dx * (t + q), y + dy * (t + q))) { on++; return; } };
  const { x0, y0, x1, y1 } = s.r, N = 30; for (let k = 0; k < N; k++) { const f = 0.08 + (0.84 * k) / (N - 1), x = x0 + f * (x1 - x0), y = y0 + f * (y1 - y0); cast(x, y0, 0, 1, (y1 - y0) / 2); cast(x, y1, 0, -1, (y1 - y0) / 2); cast(x0, y, 1, 0, (x1 - x0) / 2); cast(x1, y, -1, 0, (x1 - x0) / 2); }
  return n ? on / n : 0;
}
/** Closed outlines: buttons, dials, toggles and slots with a knob. */
function asContainer(s, ink, w, h, pen) {
  const lo = Math.min(s.r.w, s.r.h) / S, hi = Math.max(s.r.w, s.r.h) / S, aspect = hi / lo;
  if (lo < 8 || s.area < 95 * S * S || s.area > 0.55 * w * h || (lo < 11 && aspect < 2.6)) return null; // a letter, or the whole page
  const boxFill = s.area / (s.r.w * s.r.h), round = roundness(s), isRound = round.spread < 0.085 && aspect < 1.4;
  if (boxFill < 0.66 && !isRound) return null; // triangles and doodles
  const px = { x0: s.r.x0, y0: s.r.y0, x1: s.r.x1, y1: s.r.y1 };
  if (aspect > 1.55 && lo < 24) { // a slot: does it hold just one round knob?
    const m = new Uint8Array(s.bw * s.bh); let any = 0; for (let y = 1; y < s.bh - 1; y++) for (let x = 1; x < s.bw - 1; x++) { const i = y * s.bw + x; if (s.core[i] && ink[(s.r.y0 + y - 1) * w + s.r.x0 + x - 1]) { m[i] = 1; any++; } }
    const b = any && solidKnob(m, s.bw, s.bh);
    if (b && Math.max(b.w, b.h) < 0.62 * hi * S && (s.r.w > s.r.h ? b.h : b.w) > 0.34 * lo * S) { const c = slot(px, [s.r.x0 - 1 + b.cx, s.r.y0 - 1 + b.cy], (s.r.w > s.r.h ? b.w : b.h) / 2 + pen); if (c) return c; }
    if (!any && aspect > 4.5) return slot(px, null, 0);
  }
  if (isRound) { const a = pointer(s, round, ink, w, pen); if (a !== null) return { kind: 'dial', shape: 'round', px, angle: a }; }
  return { kind: 'button', shape: isRound ? 'round' : 'box', px };
}
/** A long slot is a slider, a short one with its knob at one end is a switch. */
function slot(px, knob, reach) {
  const flat = px.x1 - px.x0 > px.y1 - px.y0, lo = Math.min(px.x1 - px.x0, px.y1 - px.y0) + 1, hi = Math.max(px.x1 - px.x0, px.y1 - px.y0) + 1, r = Math.max(reach, lo / 4), mx = (px.x0 + px.x1) / 2, my = (px.y0 + px.y1) / 2;
  const ends = flat ? [[px.x0 + r, my], [px.x1 - r, my]] : [[mx, px.y0 + r], [mx, px.y1 - r]], kind = hi / lo > 2.75 ? 'slider' : 'toggle';
  if (kind === 'toggle' && (!knob || Math.abs((flat ? knob[0] - mx : knob[1] - my) / (hi - 2 * r)) < 0.2)) return null;
  return { kind, shape: 'slot', px, ends, knob };
}
/** A slot whose knob touches its walls: the knob is then an enclosed area of its own, round and beside a larger one. */
function asTightSlot(s, holes, pen) {
  const inside = holes.filter((q) => q.x0 >= s.r.x0 && q.x1 <= s.r.x1 && q.y0 >= s.r.y0 && q.y1 <= s.r.y1 && q.area > 3 * S * S), flat = s.r.w > s.r.h, hi = Math.max(s.r.w, s.r.h), lo = Math.min(s.r.w, s.r.h);
  if (hi < 1.5 * lo || inside.length < 2 || inside.length > 4 || s.area < 0.7 * s.r.w * s.r.h) return null;
  const knobs = inside.filter((q) => { const f = q.area / (q.w * q.h); return f > 0.62 && f < 0.92 && Math.max(q.w, q.h) < 1.5 * Math.min(q.w, q.h) && (flat ? q.h : q.w) + 2 * pen > 0.42 * lo && (flat ? q.w : q.h) + 2 * pen < 0.6 * hi; }), rest = inside.filter((q) => !knobs.includes(q)).reduce((a, q) => a + q.area, 0);
  return knobs.length === 1 && rest > 0.6 * knobs[0].area ? slot({ x0: s.r.x0, y0: s.r.y0, x1: s.r.x1, y1: s.r.y1 }, [knobs[0].cx, knobs[0].cy], lo / 2) : null;
}
/** The one compact blob or ring in this mask, or null when there is anything else. */
function solidKnob(m, w, h) {
  const { list } = regions(bridge(m, w, h, 1), w, h), all = list.filter((q) => q.area > 0.6 * S * S); if (all.length !== 1) return null; const q = all[0]; if (Math.max(q.w, q.h) > 1.9 * Math.min(q.w, q.h)) return null;
  const inv = new Uint8Array((q.w + 2) * (q.h + 2)).fill(1), g = bridge(m, w, h, 2); for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) if (g[(q.y0 + y) * w + q.x0 + x]) inv[(y + 1) * (q.w + 2) + x + 1] = 0;
  const o = regions(inv, q.w + 2, q.h + 2, false), out = o.list.find((k) => k.id === o.labels[0]).area - 2 * (q.w + q.h) - 4;
  return 1 - out / (q.w * q.h) > 0.6 ? { w: q.w, h: q.h, cx: (q.x0 + q.x1) / 2, cy: (q.y0 + q.y1) / 2 } : null;
}
/** How far the outline strays from a circle, as a fraction of its radius, after allowing for squashing. */
function roundness(s) {
  const cx = s.bw / 2 - 0.5, cy = s.bh / 2 - 0.5, rx = s.r.w / 2, ry = s.r.h / 2; let n = 0, m = 0, v = 0;
  for (let k = 0; k < 72; k++) { const a = (k * Math.PI) / 36, c = Math.cos(a), q = Math.sin(a); let t = 1.46; while (t > 0.3) { const X = Math.round(cx + c * rx * t), Y = Math.round(cy + q * ry * t); if (X >= 0 && Y >= 0 && X < s.bw && Y < s.bh && s.fill[Y * s.bw + X]) break; t -= 0.01; } n++; m += t; v += t * t; }
  m /= n; return { spread: Math.sqrt(Math.max(0, v / n - m * m)), cx: cx + s.r.x0 - 1, cy: cy + s.r.y0 - 1, r: ((rx + ry) / 2) * m };
}
/** The angle of a hand drawn from the middle of a dial towards its rim, or null. */
function pointer(s, c, ink, w, pen) {
  const depth = distance(s.fill, s.bw, s.bh), at = (x, y) => { const X = x - s.r.x0 + 1, Y = y - s.r.y0 + 1; return X < 0 || Y < 0 || X >= s.bw || Y >= s.bh ? 0 : depth[Y * s.bw + X]; };
  const pts = [], R = Math.ceil(c.r * 1.1), skin = pen + 1.1 * S;
  for (let y = Math.floor(c.cy) - R; y <= c.cy + R; y++) for (let x = Math.floor(c.cx) - R; x <= c.cx + R; x++) if (ink[y * w + x] && at(x, y) > skin) pts.push([x - c.cx, y - c.cy]);
  if (pts.length < 1.5 * S * S) return null;
  let mx = 0, my = 0, xx = 0, xy = 0, yy = 0; for (const [x, y] of pts) { mx += x; my += y; } mx /= pts.length; my /= pts.length; for (const [x, y] of pts) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); yy += (y - my) ** 2; }
  let a = 0.5 * Math.atan2(2 * xy, xx - yy); if (Math.cos(a) * mx + Math.sin(a) * my < 0) a += Math.PI; const ca = Math.cos(a), sa = Math.sin(a), off = -mx * sa + my * ca, tol = Math.max(1.3 * pen, 0.12 * c.r); let ok = 0, lo = 1e9, hi = -1e9;
  for (const [x, y] of pts) { const t = x * ca + y * sa, n = Math.abs(-x * sa + y * ca - off); if (n < tol) { ok++; lo = Math.min(lo, t); hi = Math.max(hi, t); } }
  // One straight mark that starts near the middle and reaches well towards the rim on one side only.
  return ok > 0.92 * pts.length && Math.abs(off) < 0.3 * c.r && hi > 0.55 * c.r && lo < 0.5 * c.r && lo > -0.42 * c.r && hi - lo > 0.36 * c.r ? Math.atan2(hi * sa + off * ca, hi * ca - off * sa) : null;
}

export function turnMask(m, w, h, quarter) { // clockwise quarter turns
  if (!quarter) return { m, w, h }; const o = new Uint8Array(m.length), W = quarter % 2 ? h : w, H = quarter % 2 ? w : h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = m[y * w + x]; if (v) o[quarter === 1 ? x * W + h - 1 - y : quarter === 2 ? (h - 1 - y) * W + w - 1 - x : (w - 1 - x) * W + y] = v; }
  return { m: o, w: W, h: H };
}
const turnPoint = ([x, y], w, h, q) => (q === 1 ? [h - 1 - y, x] : q === 2 ? [w - 1 - x, h - 1 - y] : q === 3 ? [y, w - 1 - x] : [x, y]);
const joinBox = (a, b) => (a ? { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) } : { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });

/** Name the shapes with the page turned `up` quarter turns. Everything in the result is in mm. */
function label(ink, W0, H0, found, letters, up) {
  const { m, w, h } = turnMask(ink, W0, H0, up), hw = up % 2 ? found.h : found.w, cover = turnMask(found.cover, found.w, found.h, up).m, content = turnMask(found.content, found.w, found.h, up).m, z = (i, map) => { const x = (i % w) >> 1, y = ((i / w) | 0) >> 1; return x < hw ? map[y * hw + x] ?? 0 : 0; };
  const T = (p) => p && turnPoint(p, found.w, found.h, up).map((v) => v / S), controls = found.shapes.map((c) => {
    const [a, b] = [T([c.px.x0, c.px.y0]), T([c.px.x1, c.px.y1])], box = { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]) + 1 / S, h: Math.abs(a[1] - b[1]) + 1 / S }, out = { kind: c.kind, shape: c.shape, box, label: '', sure: 0 };
    if (c.ends) { let [p, q] = c.ends.map(T); if (Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? q[0] < p[0] : q[1] > p[1]) [p, q] = [q, p]; out.track = [p, q]; const k = T(c.knob), L = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; out.value = k ? inset(((k[0] - p[0]) * (q[0] - p[0]) + (k[1] - p[1]) * (q[1] - p[1])) / L, 0, 1) : 0.5; if (c.kind === 'toggle') out.value = Math.round(out.value); }
    if (c.kind === 'dial') { let d = ((c.angle + (up * Math.PI) / 2) * 180) / Math.PI + 90; d = ((((d + 180) % 360) + 360) % 360) - 180; out.value = inset((d + 135) / 270, 0, 1); } // -135 degrees is off, +135 is full, straight up is half
    return out;
  });
  const marks = regions(m, w, h), size = (r) => ({ x0: r.x0 / RES, y0: r.y0 / RES, x1: (r.x1 + 1) / RES, y1: (r.y1 + 1) / RES }), mm = (b) => ({ x: b.x0 / RES, y: b.y0 / RES, w: (b.x1 - b.x0 + 1) / RES, h: (b.y1 - b.y0 + 1) / RES });
  // What is drawn inside a button is its label.
  controls.forEach((c, k) => {
    if (c.kind !== 'button') return; const b0 = { x0: Math.floor(c.box.x * RES), y0: Math.floor(c.box.y * RES), x1: Math.min(w - 1, Math.ceil((c.box.x + c.box.w) * RES)), y1: Math.min(h - 1, Math.ceil((c.box.y + c.box.h) * RES)) }, bw = b0.x1 - b0.x0 + 1, bm = new Uint8Array(bw * (b0.y1 - b0.y0 + 1));
    for (let y = b0.y0; y <= b0.y1; y++) for (let x = b0.x0; x <= b0.x1; x++) { const i = y * w + x; if (m[i] && z(i, content) === k + 1) bm[(y - b0.y0) * bw + x - b0.x0] = 1; }
    const parts = regions(bm, bw, b0.y1 - b0.y0 + 1), good = new Set(), bits = parts.list.filter((r) => r.area > 0.4 * mm2); let b = null; for (const r of bits) { good.add(r.id); b = joinBox(b, r); } if (!b) return;
    const t = letters.read((i) => good.has(parts.labels[i]), bw, 0, b); if (t) Object.assign(c, { label: t.text, sure: t.sure, labelBox: mm({ x0: b.x0 + b0.x0, x1: b.x1 + b0.x0, y0: b.y0 + b0.y0, y1: b.y1 + b0.y0 }) });
  });
  // Everything outside the shapes is lettering: gather it into words, then give each word to the nearest shape without one.
  const words = []; for (const t of marks.list.filter((r) => r.w < 42 * RES && r.h < 32 * RES && r.area > 0.4 * mm2 && !z(((r.y0 + r.y1) >> 1) * w + ((r.x0 + r.x1) >> 1), cover) && !controls.some((c) => { const q = size(r); return overlap({ x0: c.box.x, y0: c.box.y, x1: c.box.x + c.box.w, y1: c.box.y + c.box.h }, q) > 0.6 * area(q); })).sort((a, b) => b.h - a.h)) {
    const near = (a) => { const H = Math.max(a.y1 - a.y0, t.y1 - t.y0), v = Math.min(a.y1, t.y1) - Math.max(a.y0, t.y0); return v > 0.35 * Math.min(a.y1 - a.y0, t.y1 - t.y0) - 1 && Math.max(a.x0, t.x0) - Math.min(a.x1, t.x1) < 0.75 * H; };
    let g = { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, ids: new Set([t.id]) }; for (const j of words.filter(near)) { j.ids.forEach((i) => g.ids.add(i)); g = { ...joinBox(g, j), ids: g.ids }; words.splice(words.indexOf(j), 1); } words.push(g);
  }
  const offers = [];
  for (const q of words) {
    if (q.y1 - q.y0 < 2.2 * RES && q.x1 - q.x0 < 3 * RES) continue; const t = letters.read((i) => q.ids.has(marks.labels[i]), w, h, q); if (!t) continue; const b = size(q);
    controls.forEach((c, k) => { if (c.label) return; const dx = Math.max(0, c.box.x - b.x1, b.x0 - c.box.x - c.box.w), dy = Math.max(0, c.box.y - b.y1, b.y0 - c.box.y - c.box.h), d = Math.hypot(dx, dy); if (d < 20) offers.push({ q, t, c, d: d + 0.12 * Math.abs(c.box.x + c.box.w / 2 - (b.x0 + b.x1) / 2) + (b.y1 < c.box.y ? 3 : 0) }); });
  }
  const spent = new Set(); for (const o of offers.sort((a, b) => a.d - b.d)) { if (o.c.label || spent.has(o.q)) continue; spent.add(o.q); Object.assign(o.c, { label: o.t.text, sure: o.t.sure, labelBox: mm(o.q) }); }
  controls.sort((a, b) => (Math.abs(a.box.y + a.box.h / 2 - b.box.y - b.box.h / 2) > 0.5 * Math.min(a.box.h, b.box.h) + 3 ? a.box.y - b.box.y : a.box.x - b.box.x));
  return { controls, size: { w: w / RES, h: h / RES }, ink: { data: m, w, h } };
}

/** Read a page, trying it each way up. Returns { controls, up, size } with `up` the clockwise quarter turns applied. */
export function readPage(page, letters, turns = [0, 2, 1, 3]) {
  const ink = inkOf(page), found = findShapes(ink, page.w, page.h); let best = null;
  for (const up of turns) {
    const r = label(ink, page.w, page.h, found, letters, up);
    // Only labels can tell which way up a page is; ties go to the way the camera sees it.
    const score = r.controls.filter((c) => c.label).reduce((a, c) => a + c.sure * (c.label.length > 1 ? 1.5 : 1) - 0.35, 0) + (up === 0 ? 0.3 : up === 2 ? 0.1 : 0);
    if (!best || score > best.score) best = { ...r, up, score };
  }
  settle(best.controls); return best;
}
/** O or 0, X or ×, I or 1? The other keys on the page decide. */
export function settle(controls) {
  const single = controls.filter((c) => c.kind === 'button' && c.label.length === 1), digits = single.filter((c) => /[1-9]/.test(c.label)).length;
  for (const c of single) { if (c.label === 'O' && digits >= 2) c.label = '0'; if (c.label === 'X' && digits >= 1) c.label = '×'; }
  return controls;
}
