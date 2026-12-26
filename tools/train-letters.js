// Trains the letter recogniser from scratch on characters drawn by the simulated pen. Takes under a minute.
//   node tools/train-letters.js
import { writeFileSync } from 'node:fs';
import { Sheet, Pen, GLYPHS, rng, glyphStrokes } from '../src/sim/pen.js';
import { CLASSES, INPUTS, features, classOf, encode, Letters } from '../src/vision/letters.js';
import { gray } from '../src/vision/image.js';

// Other ways people write the same character, as extra strokes in the unit box ("~" is a smooth curve).
const ALSO = {
  1: [['.5 0 .5 1'], ['0 .2 .5 0 .5 1', '0 1 1 1'], ['0 0 1 0', '.5 0 .5 1', '0 1 1 1']], 4: [['.1 0 0 .6 1 .6', '.75 .1 .75 1'], ['.75 1 .75 0 0 .7 1 .7']], 7: [['0 0 1 0 .4 1', '.2 .5 .9 .5'], ['~0 .05 .95 0 .5 .6 .4 1']], 9: [['~.95 .25 .5 .55 .05 .3 .45 0 .95 .2', '.95 .1 .9 1'], ['~.95 .25 .5 .5 .05 .25 .5 0 .95 .25 .8 .8 .3 1']],
  6: [['~.7 0 .1 .5 .1 .85 .55 1 .95 .75 .6 .5 .1 .7']], 5: [['.95 0 .1 0 .05 .45', '~.05 .45 .6 .4 1 .7 .6 1 0 .95'], ['~1 0 .2 .02 .15 .42 .7 .45 .95 .75 .5 1 .05 .92']], 2: [['~0 .2 .5 0 .95 .25 .5 .7 0 1 .4 .92 1 1'], ['~0 .25 .5 0 1 .25 .05 .95', '.05 .97 1 .97']], 3: [['0 0 .95 0 .4 .4', '~.4 .4 1 .55 .9 .9 .4 1 0 .85'], ['~0 .1 .6 0 .9 .2 .4 .45 1 .7 .6 1 0 .92']], 8: [['~.9 .15 .5 0 .1 .2 .5 .47 .95 .75 .5 1 .05 .75 .5 .45 .9 .15']],
  A: [['~0 1 .15 .3 .5 0 .85 .3 1 1', '.1 .6 .9 .6'], ['0 1 .5 0', '.5 0 1 1', '.15 .7 .85 .7']], B: [['0 1 0 0', '~0 0 .9 .1 .8 .4 .1 .48', '~.1 .48 1 .6 .95 .95 0 1']], C: [['~.95 .1 .4 .05 0 .5 .4 .97 1 .88'], ['~1 .3 .7 .02 .1 .2 .05 .75 .6 1 1 .75']], D: [['0 1 0 0', '~0 0 1 .15 1 .8 0 1'], ['.1 0 .1 1', '~0 0 .8 .1 1 .5 .8 .9 0 1']],
  E: [['0 0 0 1', '0 0 1 0', '0 .5 .9 .5', '0 1 1 1'], ['~.95 .05 .3 0 .1 .3 .6 .48 .05 .7 .3 1 1 .92']], F: [['.1 0 .1 1', '0 0 1 0', '.1 .45 .75 .45']], G: [['~.95 .12 .4 0 0 .5 .4 1 .95 .8 .95 .5', '.95 .5 .5 .5'], ['~1 .15 .4 0 0 .55 .5 1 .9 .7', '.45 .6 1 .6', '1 .6 1 1']], J: [['.2 0 1 0', '~.7 0 .7 .8 .4 1 0 .8']], K: [['.05 0 .05 1', '~1 0 .5 .4 .1 .5', '~.1 .5 .6 .65 1 1']],
  M: [['0 1 0 0 .5 .6 1 0 1 1'], ['~0 1 .15 0 .5 .65 .85 0 1 1']], N: [['0 1 0 0', '0 0 1 1', '1 1 1 0']], P: [['0 0 0 1', '~0 .03 .9 0 .95 .45 0 .5']], Q: [['~.5 0 0 .5 .5 1 1 .5 .5 0', '.55 .75 .95 1.1']], R: [['0 0 0 1', '~0 .02 .9 0 .9 .42 0 .48', '~0 .48 .5 .6 1 1']], S: [['~1 .1 .4 0 .05 .25 .5 .5 .95 .75 .5 1 0 .9'], ['1 0 .1 .1 .1 .45 .9 .5 .9 .9 0 1']], T: [['.5 0 .5 1', '0 .03 1 0']], U: [['0 0 0 .8 .3 1 .7 1 1 .8 1 0'], ['~0 0 .05 .7 .45 1 .9 .75 .95 0', '.95 0 1 1']],
  V: [['~0 0 .45 1 1 0']], W: [['~0 0 .2 1 .5 .3 .8 1 1 0'], ['0 0 .3 1 .5 0 .7 1 1 0']], X: [['~0 0 .5 .5 1 1', '~1 0 .5 .5 0 1']], Y: [['0 0 .5 .5', '1 0 .2 1'], ['~0 0 .1 .45 .5 .5 .9 .4 1 0', '1 0 .8 1']], Z: [['0 0 1 0 0 1 1 1', '.2 .5 .8 .5'], ['~0 .05 .95 .03 .05 .95 1 .95']], L: [['~.05 0 0 .9 .2 1 1 .95']], H: [['.05 0 0 1', '.95 0 1 1', '0 .55 1 .45']],
  '=': [['0 .4 1 .36', '.05 .62 1 .6']], '÷': [['0 .5 1 .5', '.5 .18 .5 .24', '.5 .78 .5 .84']], '+': [['.5 .15 .5 .85', '0 .5 1 .5']], '▶': [['0 0 0 1 1 .5 0 0'], ['.1 0 .1 1', '.1 0 1 .55 .1 1']], '⏭': [['0 0 .4 .5 0 1 0 0', '.45 0 .85 .5 .45 1 .45 0', '1 0 1 1'], ['0 0 .5 .5 0 1 0 0', '.5 0 1 .5 .5 1 .5 0']], '⏮': [['1 0 .6 .5 1 1 1 0', '.55 0 .15 .5 .55 1 .55 0', '0 0 0 1'], ['1 0 .5 .5 1 1 1 0', '.5 0 0 .5 .5 1 .5 0']], '⏸': [['0 0 .3 0 .3 1 0 1 0 0', '.7 0 1 0 1 1 .7 1 .7 0']],
};
const parse = (st) => { const key = '\u0000'; GLYPHS[key] = { w: 1, strokes: st }; const r = glyphStrokes(key); delete GLYPHS[key]; return r; };
const FORMS = {}; for (const ch of Object.keys(GLYPHS)) { const c = CLASSES[classOf(ch)]; (FORMS[c] ??= []).push({ w: GLYPHS[ch].w, strokes: glyphStrokes(ch) }); for (const st of ALSO[ch] ?? []) FORMS[c].push({ w: ch === '1' ? 0.4 : GLYPHS[ch].w, strokes: parse(st) }); }

export function sample(c, u) {
  const forms = FORMS[c], f = forms[Math.floor(u() * forms.length)], size = u.range(6, 20), sheet = new Sheet(size * 1.9 + 8, size * 1.7 + 8, 4), p = new Pen(sheet, { seed: (u() * 1e9) | 0, wobble: u.range(0.1, 0.045 * size), width: u.range(0.5, Math.min(2, size * 0.14)), ink: [20, 20, 20] });
  const rot = u.range(-0.16, 0.16), slant = u.range(-0.25, 0.35), W = f.w * u.range(0.72, 1.35) * size, bend = u.range(-0.12, 0.12), ca = Math.cos(rot), sa = Math.sin(rot), j = 0.05 * size;
  for (const st of f.strokes) { const ox = u.range(-j, j), oy = u.range(-j, j); p.stroke(st.map(([a, b]) => { let x = (a - 0.5) * W + (0.5 - b) * slant * size + bend * size * Math.sin(b * 3), y = (b - 0.5) * size + bend * size * 0.6 * Math.sin(a * 3); x += u.range(-j, j) * 0.5 + ox; y += u.range(-j, j) * 0.5 + oy; return [sheet.mmW / 2 + x * ca - y * sa, sheet.mmH / 2 + x * sa + y * ca]; })); }
  const g = gray(sheet).data, t = u.range(110, 205); let b = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 }; for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (g[y * sheet.w + x] < t) { b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x); b.y1 = Math.max(b.y1, y); }
  const bh = b.y1 - b.y0 + 1; return b.x1 < 0 ? null : features((i) => g[i] < t, sheet.w, b, u() < 0.5 ? bh : Math.max(bh, size * 4 * u.range(0.95, 1.1)));
}

if (import.meta.url === `file://${encodeURI(process.argv[1])}`) {
  const u = rng(77), PER = Number(process.argv[2] ?? 420), H = 72, C = CLASSES.length, data = []; const t0 = performance.now();
  CLASSES.forEach((c, k) => { for (let i = 0; i < PER; i++) { const f = sample(c, u); if (f) data.push([f, k]); } });
  const N = data.length, a = Float32Array.from({ length: H * INPUTS }, () => u.normal() * 0.08), b = Float32Array.from({ length: C * (H + 1) }, () => u.normal() * 0.08), ma = new Float32Array(a.length), va = new Float32Array(a.length), mb = new Float32Array(b.length), vb = new Float32Array(b.length), ga = new Float32Array(a.length), gb = new Float32Array(b.length), h = new Float32Array(H + 1), o = new Float32Array(C), dh = new Float32Array(H); h[H] = 1;
  const E = 22, B = 48; let step = 0;
  for (let e = 0; e < E; e++) {
    for (let i = N - 1; i > 0; i--) { const j = (u() * (i + 1)) | 0; [data[i], data[j]] = [data[j], data[i]]; } let loss = 0, hit = 0;
    for (let s = 0; s < N; s += B) {
      ga.fill(0); gb.fill(0); const n = Math.min(B, N - s);
      for (let q = s; q < s + n; q++) {
        const [f, y] = data[q]; for (let i = 0; i < H; i++) { let v = 0; for (let j = 0; j < INPUTS; j++) v += a[i * INPUTS + j] * f[j]; h[i] = v > 0 && u() > 0.15 ? v / 0.85 : 0; }
        let m = -1e9, k = 0; for (let c = 0; c < C; c++) { let v = 0; for (let i = 0; i <= H; i++) v += b[c * (H + 1) + i] * h[i]; o[c] = v; if (v > m) { m = v; k = c; } } let z = 0; for (let c = 0; c < C; c++) z += o[c] = Math.exp(o[c] - m); if (k === y) hit++; loss -= Math.log(o[y] / z + 1e-9); dh.fill(0);
        for (let c = 0; c < C; c++) { const d = o[c] / z - (c === y ? 0.95 : 0) - 0.05 / C; for (let i = 0; i <= H; i++) gb[c * (H + 1) + i] += d * h[i]; for (let i = 0; i < H; i++) dh[i] += d * b[c * (H + 1) + i]; }
        for (let i = 0; i < H; i++) if (h[i] > 0) for (let j = 0; j < INPUTS; j++) ga[i * INPUTS + j] += dh[i] * f[j];
      }
      step++; const lr = 0.004 * (1 - 0.9 * (e / E)), c1 = 1 - 0.9 ** step, c2 = 1 - 0.999 ** step;
      for (const [w, g, m, v] of [[a, ga, ma, va], [b, gb, mb, vb]]) for (let i = 0; i < w.length; i++) { const d = g[i] / n + 2e-4 * w[i]; m[i] = 0.9 * m[i] + 0.1 * d; v[i] = 0.999 * v[i] + 0.001 * d * d; w[i] -= (lr * m[i]) / c1 / (Math.sqrt(v[i] / c2) + 1e-7); }
    }
    if (e % 7 === 6 || e === E - 1) console.log(`pass ${e + 1}: loss ${(loss / N).toFixed(3)}, right ${((100 * hit) / N).toFixed(1)}%`);
  }
  const model = { hidden: H, a: encode(a), b: encode(b) }; writeFileSync(new URL('../src/vision/letters.model.js', import.meta.url), `// Written by tools/train-letters.js\nexport default ${JSON.stringify(model)};\n`);
  const L = new Letters(model), v = rng(4242); let ok = 0, all = 0; for (const [k, c] of CLASSES.entries()) for (let i = 0; i < 40; i++) { const f = sample(c, v); if (!f) continue; const p = L.probabilities(f); all++; if (p.indexOf(Math.max(...p)) === k) ok++; }
  console.log(`fresh pen samples: ${((100 * ok) / all).toFixed(1)}% right; ${Math.round((performance.now() - t0) / 1000)} s`);
}
