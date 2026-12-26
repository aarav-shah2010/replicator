// Letters the recogniser has never seen: handwriting fonts installed on this Mac. Needs `swift`; skipped elsewhere.
import { execFileSync } from 'node:child_process';
import { features, Letters, CLASSES, classOf } from '../src/vision/letters.js';
import model from '../src/vision/letters.model.js';
export function fontTrial() {
  let raw; try { raw = execFileSync('swift', [new URL('../native/fonts.swift', import.meta.url).pathname.replace(/%20/g, ' '), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+-=×÷'], { maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; }
  const L = new Letters(model), by = {}, miss = {}; let ok = 0, all = 0;
  for (const g of JSON.parse(raw)) { const m = Buffer.from(g.bits, 'base64'), b = { x0: 999, y0: 999, x1: -1, y1: -1 }; m.forEach((v, i) => { if (v) { const x = i % g.w, y = (i / g.w) | 0; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); } }); if (b.x1 < 0) continue;
    const p = L.probabilities(features((i) => m[i], g.w, b)), k = p.indexOf(Math.max(...p)), r = (by[g.font] ??= [0, 0]); all++; r[1]++; if (k === classOf(g.char)) { ok++; r[0]++; } else (miss[g.font] ??= []).push(g.char + '>' + CLASSES[k]); }
  return { right: ok, of: all, byFont: Object.fromEntries(Object.entries(by).map(([f, [a, b]]) => [f, a / b])), miss };
}
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) { const r = fontTrial(); console.log(r ? `${r.right} of ${r.of} right` : 'swift is not available'); if (r) for (const f in r.byFont) console.log(f, (100 * r.byFont[f]).toFixed(0) + '%', r.miss[f]?.join(' ')); }
