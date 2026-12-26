// Reads single hand-drawn characters and short labels. A tiny network (one hidden layer) looks at stroke
// directions on a coarse grid. It is trained by tools/train-letters.js on letters the simulated pen draws.

import { regions } from './image.js';

export const CLASSES = [...'ABCDEFGHJKLMNOPQRSTUVWXYZ123456789+-=÷.▶⏸⏹⏭⏮']; // O also stands for 0, 1 for I, X for ×
export const GRID = 6, BOX = 24, INPUTS = GRID * GRID * 4 + 3;
export const LEXICON = ['PLAY', 'STOP', 'NEXT', 'BACK', 'PREV', 'PREVIOUS', 'MUTE', 'START', 'RESET', 'PAUSE', 'ADD', 'OK', 'GO', 'VOLUME', 'VOL', 'SPEED', 'LIGHT', 'SEEK', 'BASS', 'TIME', 'MINUTES', 'MIN', 'SECONDS', 'LOOP', 'DARK', 'CLEAR', 'DEL', 'UNDO', 'ON', 'OFF', 'UP', 'DOWN', 'LOUD', 'QUIET', 'TIMER', 'SKIP', 'SONG', 'TRACK', 'TREBLE', 'TEMPO', 'BRIGHT', 'COLOR', 'SEND', 'SAVE', 'OPEN', 'MORE', 'LESS', 'PLUS', 'MINUS', 'EQUALS', 'REPEAT', 'SHUFFLE', 'AC', 'CE', 'CLAUDE'];
const canon = (c) => (c === '0' ? 'O' : c === 'I' ? '1' : c === '×' ? 'X' : c);
export const classOf = (c) => CLASSES.indexOf(canon(c));

/** Features of the ink inside box { x0, y0, x1, y1 } that satisfies `on(index)`. line: reference height in pixels. */
export function features(on, w, box, line = box.y1 - box.y0 + 1) {
  const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1, s = Math.max(bw, bh), N = BOX + 2, g = new Float32Array(N * N), n = new Float32Array(N * N), k = BOX / s, ox = 1 + (BOX - bw * k) / 2, oy = 1 + (BOX - bh * k) / 2, up = Math.max(1, Math.ceil(k));
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const v = on((box.y0 + y) * w + box.x0 + x) ? 1 : 0;
    for (let a = 0; a < up; a++) for (let b = 0; b < up; b++) { const i = Math.min(N - 1, (oy + (y + (a + 0.5) / up) * k) | 0) * N + Math.min(N - 1, (ox + (x + (b + 0.5) / up) * k) | 0); g[i] += v; n[i]++; }
  }
  for (let i = 0; i < g.length; i++) if (n[i]) g[i] /= n[i];
  const f = blur(blur(g, N), N), out = new Float32Array(INPUTS), cell = BOX / GRID;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x, dx = f[i + 1] - f[i - 1], dy = f[i + N] - f[i - N], m = Math.hypot(dx, dy); if (m < 0.02) continue;
    let a = (Math.atan2(dy, dx) / Math.PI) * 4; if (a < 0) a += 4; const a0 = Math.floor(a) % 4, fa = a - Math.floor(a), gx = (x - 0.5) / cell - 0.5, gy = (y - 0.5) / cell - 0.5, x0 = Math.floor(gx), y0 = Math.floor(gy);
    for (let j = 0; j < 2; j++) for (let q = 0; q < 2; q++) { const X = x0 + q, Y = y0 + j; if (X < 0 || Y < 0 || X >= GRID || Y >= GRID) continue; const wt = m * (q ? gx - x0 : 1 - gx + x0) * (j ? gy - y0 : 1 - gy + y0), o = (Y * GRID + X) * 4; out[o + a0] += wt * (1 - fa); out[o + ((a0 + 1) % 4)] += wt * fa; }
  }
  let e = 0; for (const v of out) e += v * v; e = Math.sqrt(e) || 1; for (let i = 0; i < out.length; i++) out[i] = (out[i] / e) * 5;
  out[INPUTS - 3] = Math.log(bw / bh); out[INPUTS - 2] = Math.max(-2, Math.log(bh / line)); out[INPUTS - 1] = 1;
  return out;
}
function blur(g, N) { const o = new Float32Array(N * N); for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; o[i] = (4 * g[i] + 2 * (g[i - 1] + g[i + 1] + g[i - N] + g[i + N]) + g[i - N - 1] + g[i - N + 1] + g[i + N - 1] + g[i + N + 1]) / 16; } return o; }

export class Letters {
  constructor(model) { this.hidden = model.hidden; this.a = decode(model.a); this.b = decode(model.b); }
  probabilities(f) {
    const H = this.hidden, C = CLASSES.length, h = new Float32Array(H + 1), o = new Float32Array(C); h[H] = 1;
    for (let i = 0; i < H; i++) { let s = 0; for (let j = 0; j < INPUTS; j++) s += this.a[i * INPUTS + j] * f[j]; h[i] = s > 0 ? s : 0; }
    let m = -1e9; for (let c = 0; c < C; c++) { let s = 0; for (let i = 0; i <= H; i++) s += this.b[c * (H + 1) + i] * h[i]; o[c] = s; m = Math.max(m, s); }
    let z = 0; for (let c = 0; c < C; c++) z += o[c] = Math.exp(o[c] - m); for (let c = 0; c < C; c++) o[c] /= z;
    return o;
  }
  /**
   * Read the ink selected by `on` within a box as one label.
   * Returns { text, sure } with sure from 0 to 1, or null when there is nothing to read.
   */
  read(on, w, h, box) {
    const bw = box.x1 - box.x0 + 1, bh = box.y1 - box.y0 + 1; if (bw < 3 && bh < 3) return null;
    const m = new Uint8Array(bw * bh); for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) m[y * bw + x] = on((box.y0 + y) * w + box.x0 + x) ? 1 : 0;
    const { labels, list } = regions(m, bw, bh); if (!list.length) return null;
    // Marks that overlap sideways belong to one character: the bars of =, the dots of ÷.
    const groups = []; for (const r of [...list].sort((a, b) => a.x0 - b.x0)) { const g = groups.at(-1), over = g ? Math.min(g.x1, r.x1) - Math.max(g.x0, r.x0) + 1 : 0; if (g && over > 0.45 * Math.min(g.x1 - g.x0 + 1, r.w)) { g.ids.add(r.id); g.x1 = Math.max(g.x1, r.x1); g.y0 = Math.min(g.y0, r.y0); g.y1 = Math.max(g.y1, r.y1); } else groups.push({ ids: new Set([r.id]), x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }); }
    const read = (gs) => { const line = Math.max(...gs.map((g) => g.y1 - g.y0 + 1)); return gs.map((g) => this.probabilities(features((i) => g.ids.has(labels[i]), bw, g, line))); };
    const single = (g) => { const p = this.probabilities(features((i) => g.ids.has(labels[i]), bw, g)); let k = 0; p.forEach((v, i) => { if (v > p[k]) k = i; }); return { text: CLASSES[k], sure: p[k] }; };
    if (groups.length === 1) { const one = single(groups[0]), g = groups[0], t = g.y1 - g.y0 + 1; return one.sure < 0.85 && g.x1 - g.x0 + 1 > 1.2 * t ? this.#joined(m, bw, bh, t) ?? one : one; }
    const whole = { ids: new Set(list.map((r) => r.id)), x0: 0, y0: 0, x1: bw - 1, y1: bh - 1 };
    if (groups.length === 2) { const s = single(whole); if ('⏸⏭⏮'.includes(s.text) && s.sure > 0.5 && !(this.word(read(groups)).sure > 0.8)) return s; } // pause and skip are drawn as two marks
    // Neighbouring letters often touch. Offer the reader extra cuts where a wide mark is thinnest.
    const tall = Math.max(...groups.map((g) => g.y1 - g.y0 + 1)), wide = groups.filter((g) => g.x1 - g.x0 + 1 > 0.92 * tall).slice(0, 3); let best = null;
    for (let way = 0; way < 3 ** wide.length; way++) { // each wide mark: as it is, cut into the expected number of letters, or one more
      const t = this.word(read(groups.flatMap((g) => { const k = wide.indexOf(g), v = k < 0 ? 0 : Math.floor(way / 3 ** k) % 3; return v ? this.#cut(g, labels, bw, v - 1) : [g]; }))); if (!best || t.sure > best.sure) best = t;
    }
    return best.sure > 0.6 && LEXICON.includes(best.text) ? best : this.#joined(m, bw, bh, tall) ?? best;
  }
  /**
   * Thick pens run letters together. Cut the label at every thin place and look for a known word along any path
   * through the pieces, judging each run of pieces as one letter.
   */
  #joined(m, bw, bh, tall) {
    const col = new Float32Array(bw), top = new Int32Array(bw).fill(bh), low = new Int32Array(bw).fill(-1); for (let x = 0; x < bw; x++) for (let y = 0; y < bh; y++) if (m[y * bw + x]) { col[x]++; if (y < top[x]) top[x] = y; if (y > low[x]) low[x] = y; }
    if (bw < 0.9 * tall) return null; const span = Math.max(2, Math.round(0.16 * tall)), soft = col.map((_, x) => (col[Math.max(0, x - 1)] + 2 * col[x] + col[Math.min(bw - 1, x + 1)]) / 4), cuts = [0]; let order = [];
    for (let x = span; x < bw - span; x++) { let least = true; for (let d = -span; d <= span; d++) if (soft[x + d] < soft[x] || (d < 0 && soft[x + d] === soft[x])) { least = false; break; } if (least) order.push(x); }
    if (order.length > 18) order = order.sort((a, b) => soft[a] - soft[b]).slice(0, 18).sort((a, b) => a - b); cuts.push(...order, bw); const N = cuts.length, seg = new Map();
    const look = (a, b) => { const key = a * 64 + b; if (seg.has(key)) return seg.get(key); let x0 = cuts[a], x1 = cuts[b] - 1, y0 = bh, y1 = -1; while (x0 < x1 && !col[x0]) x0++; while (x1 > x0 && !col[x1]) x1--; for (let x = x0; x <= x1; x++) { y0 = Math.min(y0, top[x]); y1 = Math.max(y1, low[x]); } const wide = x1 - x0 + 1, p = y1 < 0 || wide > 1.45 * tall || (y1 - y0 + 1 < 0.5 * tall) ? null : this.probabilities(features((i) => m[i], bw, { x0, x1, y0, y1 }, tall)); seg.set(key, p); return p; };
    let best = null; for (const word of LEXICON) {
      const L = word.length; if (L < 2 || L > N - 1 || bw / tall < 0.42 * L || bw / tall > 1.75 * L) continue; let D = new Float32Array(N).fill(-1e9); D[0] = 0;
      for (const ch of word) { const E = new Float32Array(N).fill(-1e9), c = classOf(ch); for (let a = 0; a < N - 1; a++) if (D[a] > -1e8) for (let b = a + 1; b < N && cuts[b] - cuts[a] <= 1.7 * tall; b++) { const p = look(a, b); if (p) E[b] = Math.max(E[b], D[a] + Math.log(0.98 * p[c] + 0.02)); } D = E; }
      const v = D[N - 1] / L; if (!best || v > best.v) best = { v, word };
    }
    return best && best.v > Math.log(0.3) ? { text: best.word, sure: Math.min(0.9, Math.exp(best.v)) } : null;
  }
  #cut(g, labels, bw, extra) {
    const n = g.x1 - g.x0 + 1, k = Math.max(2, Math.round(n / (0.95 * (g.y1 - g.y0 + 1)))) + extra, out = []; let from = g.x0;
    for (let c = 1; c <= k; c++) {
      let to = g.x1; if (c < k) { const mid = g.x0 + (n * c) / k, r = (0.32 * n) / k; let low = 1e9; for (let x = Math.ceil(mid - r); x <= mid + r; x++) { let v = 0; for (let y = g.y0; y <= g.y1; y++) if (g.ids.has(labels[y * bw + x])) v++; v += (0.12 * v * Math.abs(x - mid)) / r + (0.4 * Math.abs(x - mid)) / r; if (v < low) { low = v; to = x; } } }
      out.push({ ids: g.ids, x0: from, x1: to, y0: g.y0, y1: g.y1 }); from = to + 1;
    }
    return out;
  }
  /** Best word for a row of character probabilities, tolerating a split, merged or misread letter. */
  word(P) {
    P = P.map((p) => { const q = Float32Array.from(p, (v, i) => (LETTER[i] ? v : 0)), z = q.reduce((a, v) => a + v, 0); return z > 0.02 ? q.map((v) => v / z) : q.map((_, i) => LETTER[i] / 33); }); // symbols do not occur inside words
    const n = P.length, lp = P.map((p) => Float32Array.from(p, (v) => Math.log(0.995 * v + 0.005))); let best = null;
    for (const word of LEXICON) {
      if (Math.abs(word.length - n) > Math.max(1, n >> 2)) continue;
      const L = word.length, D = Array.from({ length: n + 1 }, () => new Float32Array(L + 1).fill(-1e9)); D[0][0] = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= L; j++) {
        if (i && j) D[i][j] = Math.max(D[i][j], D[i - 1][j - 1] + lp[i - 1][classOf(word[j - 1])]);
        if (i) D[i][j] = Math.max(D[i][j], D[i - 1][j] - 4); if (i && j > 1) D[i][j] = Math.max(D[i][j], D[i - 1][j - 2] - 5.5);
      }
      const s = D[n][L] / Math.max(n, L); if (!best || s > best.s) best = { s, word };
    }
    const raw = P.map((p) => { let k = 0; p.forEach((v, i) => { if (v > p[k]) k = i; }); return [CLASSES[k], p[k]]; }), rs = raw.reduce((a, [, v]) => a + Math.log(v + 1e-4), 0) / n;
    if (best && best.s > -2 && best.s > rs - 1.9) return { text: best.word, sure: Math.exp(best.s) };
    return { text: raw.map((r) => r[0]).join('').replace(/(?<=[A-Z])1|1(?=[A-Z])/g, 'I'), sure: Math.exp(rs) * 0.5 };
  }
}
const LETTER = CLASSES.map((c) => (/[A-Z0-9]/.test(c) ? 1 : 0));
export const encode = (a, scale = 256) => { const q = Int16Array.from(a, (v) => Math.max(-32767, Math.min(32767, Math.round(v * scale)))); let s = ''; for (const v of new Uint8Array(q.buffer)) s += String.fromCharCode(v); return btoa(s); };
const decode = (t, scale = 256) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return Float32Array.from(new Int16Array(u.buffer), (v) => v / scale); };

/** Weigh a second reader's answer against ours. Known words win; one slip away from a known word counts as that word. */
export function settleLabel(ours, sure, theirs) {
  const t = String(theirs).trim().toUpperCase(); if (LEXICON.includes(t)) return t; if (LEXICON.includes(ours) && sure > 0.25) return ours;
  const slip = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; let j = 0; while (j < Math.min(a.length, b.length) - i && a.at(-1 - j) === b.at(-1 - j)) j++; return Math.max(a.length, b.length) - i - j <= 1; };
  const near = t.length >= 3 ? LEXICON.filter((w) => w.length >= 4 && slip(w, t)) : []; return near.length === 1 ? near[0] : t;
}
