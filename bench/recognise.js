// How well are drawings understood? Random sheets, seen through the simulated camera.
import { randomSheet, design } from '../src/sim/sheets.js';
import { Camera, VIEWS, LIGHTS, DESKS } from '../src/sim/camera.js';
import { findSheet, sheetSize } from '../src/vision/sheet.js';
import { fromCorners } from '../src/vision/geometry.js';
import { rectify, readPage } from '../src/vision/scan.js';
import { Letters } from '../src/vision/letters.js';
import model from '../src/vision/letters.model.js';

const letters = new Letters(model), keys = Object.keys;
export function readThroughCamera(sheet, { view, light, desk, seed, w = 1280, h = 960 }) {
  const cam = new Camera({ w, h, view, light, desk, seed }), img = cam.render(sheet), t0 = performance.now(), f = findSheet(img); if (!f) return null;
  const size = sheetSize(f.corners, w, h), H = fromCorners([[0, 0], [size.w, 0], [size.w, size.h], [0, size.h]], f.corners), r = readPage(rectify(img, H, size), letters);
  return { ...r, ms: performance.now() - t0, given: size };
}
const over = (a, b) => { const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = x * y; return i / (a.w * a.h + b.w * b.h - i); };
const grown = (b) => (b.h < 14 && b.w > 3 * b.h ? { x: b.x, y: b.y - (14 - b.h) / 2, w: b.w, h: 14 } : b.w < 14 && b.h > 3 * b.w ? { x: b.x - (14 - b.w) / 2, y: b.y, w: 14, h: b.h } : b);
export function compare(truth, got) {
  const free = new Set(got), rows = []; for (const t of truth) { let best = null; for (const g of free) { const o = over(grown(t.box), grown(g.box)); if (o > 0.5 && (!best || o > best.o)) best = { g, o }; } if (best) free.delete(best.g); rows.push({ t, g: best?.g ?? null, o: best?.o ?? 0 }); }
  return { rows, extra: [...free] };
}
export function trial(seed) {
  const d = randomSheet(seed), v = keys(VIEWS)[seed % 4], l = keys(LIGHTS)[(seed >> 2) % 4], k = keys(DESKS)[(seed >> 4) % 4], r = readThroughCamera(d.sheet, { view: v, light: l, desk: k, seed });
  return { seed, view: v, light: l, desk: k, style: d.style, found: !!r, ...(r && { up: r.up, ms: r.ms, ...compare(d.truth, r.controls) }), truth: d.truth };
}
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const [from, n, show] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 40), process.argv[4]]; let T = 0, F = 0, K = 0, L = 0, X = 0, U = 0, S = 0; const bad = {};
  for (let s = from; s < from + n; s++) { const r = trial(s); if (!r.found) { console.log(s, 'sheet not found', r.view, r.light, r.desk); T += r.truth.length; continue; } S++; if (r.up !== (r.view === 'desk' ? 2 : 0)) { U++; if (show) console.log(s, r.view, 'wrong way up', r.up, r.truth.map((t) => t.label).join(' ')); }
    X += r.extra.length; if (show && r.extra.length) console.log(s, r.view, 'extra', JSON.stringify(r.extra.map((e) => [e.kind, e.label, e.box])));
    for (const q of r.rows) { T++; if (q.g) F++; if (q.g?.kind === q.t.kind) K++; const same = q.g?.label === q.t.label; if (same) L++; if (show && (!same || q.g?.kind !== q.t.kind)) console.log(s, r.view, r.light, `w${r.style.wobble.toFixed(1)} p${r.style.width.toFixed(1)}`, q.t.kind, q.t.label, 'was read as', q.g?.kind, q.g?.label, q.g?.sure?.toFixed(2)); } }
  console.log(JSON.stringify({ sheets: n, sheetsFound: S, wrongWayUp: U, controls: T, found: F, kind: K, label: L, extra: X }));
}
