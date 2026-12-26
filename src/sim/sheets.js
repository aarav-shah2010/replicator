// Drawings with known contents: three designed sheets for demonstrations and a generator of random ones for measurement.
import { Sheet, Pen, rng } from './pen.js';

const pen = (sheet, o) => new Pen(sheet, o);
const box = (x, y, w, h) => ({ x, y, w, h });

export const DESIGNS = {
  media(p) {
    p.circle(148, 60, 26); p.text('▶', 137, 47, 26);
    p.rect(55, 40, 42, 38); p.text('⏮', 66, 50, 18); p.rect(200, 40, 42, 38); p.text('⏭', 212, 50, 18);
    p.line(60, 130, 235, 130); p.circle(120, 130, 7); p.text('VOLUME', 118, 143, 10);
    p.circle(60, 178, 17); p.line(60, 178, 71, 167); p.text('SEEK', 84, 173, 10);
    p.rect(180, 162, 62, 30); p.text('MUTE', 190, 171, 12);
    return [
      { kind: 'button', label: '▶', box: box(122, 34, 52, 52) }, { kind: 'button', label: '⏮', box: box(55, 40, 42, 38) }, { kind: 'button', label: '⏭', box: box(200, 40, 42, 38) },
      { kind: 'slider', label: 'VOLUME', box: box(60, 123, 175, 14) }, { kind: 'dial', label: 'SEEK', box: box(43, 161, 34, 34) }, { kind: 'button', label: 'MUTE', box: box(180, 162, 62, 30) }];
  },
  timer(p) {
    p.circle(80, 95, 42); p.line(80, 95, 104, 68); p.textCentred('MINUTES', 80, 151, 11);
    p.rect(160, 35, 100, 42); p.textCentred('START', 210, 56, 17); p.rect(160, 95, 100, 42); p.textCentred('PAUSE', 210, 116, 17); p.rect(160, 155, 100, 38); p.textCentred('RESET', 210, 174, 16);
    return [{ kind: 'dial', label: 'MINUTES', box: box(38, 53, 84, 84) }, { kind: 'button', label: 'START', box: box(160, 35, 100, 42) }, { kind: 'button', label: 'PAUSE', box: box(160, 95, 100, 42) }, { kind: 'button', label: 'RESET', box: box(160, 155, 100, 38) }];
  },
  calculator(p) {
    const keys = ['789÷', '456×', '123-', 'C0=+'], out = [];
    keys.forEach((row, r) => [...row].forEach((k, c) => { const x = 42 + c * 55, y = 14 + r * 48; p.rect(x, y, 45, 38); p.textCentred(k, x + 22.5, y + 19, 20); out.push({ kind: 'button', label: k, box: box(x, y, 45, 38) }); }));
    return out;
  },
};
export function design(name, style = {}) { const sheet = new Sheet(), truth = DESIGNS[name](pen(sheet, style)); return { sheet, truth }; }

const WORDS = ['PLAY', 'STOP', 'NEXT', 'BACK', 'MUTE', 'START', 'RESET', 'PAUSE', 'ADD', 'OK', 'GO', '▶', '⏸', '⏭', '⏮', '+', '-', '7', '3'], LONG = ['VOLUME', 'SPEED', 'LIGHT', 'SEEK', 'BASS', 'TIME'];

/** A random layout in a random hand. Spans neat to scruffy, thin to thick, pencil grey to marker black. */
export function randomSheet(seed) {
  const u = rng(seed), pick = (a) => a[Math.floor(u() * a.length)], sheet = new Sheet();
  const style = { seed: seed + 5, wobble: u.range(0.2, 1), width: u.range(0.6, 1.8), ink: pick([[28, 30, 36], [30, 48, 130], [92, 92, 96], [150, 34, 40]]) };
  const p = pen(sheet, style), truth = [], cells = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) cells.push([14 + c * 92, 8 + r * 67]);
  for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  const n = 3 + Math.floor(u() * 5), gap = u() < 0.35 ? 2.2 : 0;
  for (const [X, Y] of cells.slice(0, n)) {
    const kind = pick(['button', 'button', 'round', 'slider', 'dial', 'track', 'toggle']);
    if (kind === 'button') { const w = u.range(34, 74), h = u.range(20, 34), x = X + 2, y = Y + 4, t = pick(WORDS); p.rect(x, y, w, h, { tilt: u.range(-0.06, 0.06), gap }); p.textCentred(t, x + w / 2, y + h / 2, Math.min(h * 0.42, (w * 0.75) / Math.max(1.4, t.length * 0.85))); truth.push({ kind: 'button', label: t, box: box(x, y, w, h) }); }
    if (kind === 'round') { const r = u.range(12, 21), t = pick(['▶', '⏸', '⏭', '⏮', '+', '-', 'GO', '7']), cx = X + 30, cy = Y + 26; p.circle(cx, cy, r, { squash: 0.06, gap: gap * 0.8 }); p.textCentred(t, cx, cy, r * (t.length > 1 ? 0.7 : 0.95)); truth.push({ kind: 'button', label: t, box: box(cx - r, cy - r, 2 * r, 2 * r) }); }
    if (kind === 'slider') { const L = u.range(52, 78), y = Y + 16, k = u.range(0.2, 0.8), r = u.range(3.8, 6.5), t = pick(LONG); p.line(X, y, X + L, y + u.range(-1.5, 1.5)); if (u() < 0.7) p.circle(X + L * k, y, r); else p.rect(X + L * k - 2.5, y - r * 1.2, 5, r * 2.4); p.text(t, X + 8, Y + 32, 9); truth.push({ kind: 'slider', label: t, box: box(X, y - r, L, 2 * r) }); }
    if (kind === 'track') { const L = u.range(56, 78), h = u.range(10, 14), y = Y + 8, k = u.range(0.2, 0.8), t = pick(LONG); p.roundRect(X, y, L, h, h / 2 - 0.5); p.circle(X + h / 2 + (L - h) * k, y + h / 2, h * 0.28); p.text(t, X + 8, y + h + 8, 9); truth.push({ kind: 'slider', label: t, box: box(X, y, L, h) }); }
    if (kind === 'dial') { const r = u.range(13, 20), a = u.range(0, 6.28), cx = X + 28, cy = Y + 22, t = pick(LONG); p.circle(cx, cy, r, { squash: 0.05, gap: gap * 0.8 }); p.line(cx + r * 0.1 * Math.cos(a), cy + r * 0.1 * Math.sin(a), cx + r * 0.86 * Math.cos(a), cy + r * 0.86 * Math.sin(a)); p.text(t, X + 8, cy + r + 4, 8); truth.push({ kind: 'dial', label: t, box: box(cx - r, cy - r, 2 * r, 2 * r) }); }
    if (kind === 'toggle') { const h = u.range(13, 17), w = h * u.range(1.9, 2.2), x = X + 4, y = Y + 10, t = pick(['MUTE', 'LOOP', 'DARK']); p.roundRect(x, y, w, h, h / 2 - 0.4); p.circle(x + h / 2 + (u() < 0.5 ? 0 : w - h), y + h / 2, h * 0.31); p.text(t, x + 2, y + h + 5, 8); truth.push({ kind: 'toggle', label: t, box: box(x, y, w, h) }); }
  }
  return { sheet, truth, style };
}
