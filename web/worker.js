// Everything heavy happens here, off the page's own thread: reading, tracking and the practice camera.
import { Surface } from '../src/core/surface.js';
import { Letters } from '../src/vision/letters.js';
import model from '../src/vision/letters.model.js';
import { Camera } from '../src/sim/camera.js';
import { Sheet, Pen } from '../src/sim/pen.js';
import { design } from '../src/sim/sheets.js';

const clock = () => performance.timeOrigin + performance.now(); // the page and this worker count from different moments, so both use this
const surface = new Surface(new Letters(model)); let canvas = null, ctx = null, sim = null, timer = 0, paused = false;

function work(img, t, extra = {}) {
  const t0 = performance.now(); let r; try { r = surface.frame(img, t); } catch (e) { surface.rescan(); return postMessage({ type: 'error', message: e.message }); }
  const { read, state, corners, tip, seen, over, held, progress, calm, hint, events } = r, move = [];
  if (read) { const { ink } = read, px = new Uint8ClampedArray(ink.w * ink.h * 4); for (let i = 0; i < ink.data.length; i++) if (ink.data[i]) { px[i * 4] = 31; px[i * 4 + 1] = 63; px[i * 4 + 2] = 176; px[i * 4 + 3] = 235; } move.push(px.buffer); postMessage({ type: 'read', controls: read.controls, size: read.size, up: read.up, ink: { w: ink.w, h: ink.h, px } }, move); move.length = 0; }
  if (extra.picture) move.push(extra.picture.data.buffer);
  postMessage({ type: 'result', state: read ? 'live' : state, corners, tip: tip ?? null, raw: seen ? { x: seen.x, y: seen.y } : null, over: paused ? null : over, held: paused ? null : held, progress: paused ? 0 : progress, calm, hint, events: paused ? [] : events, t, ms: performance.now() - t0, frame: { w: img.w, h: img.h }, ...extra }, move);
}

function practise() { // the pretend camera: draw what it would see, then treat that exactly like a real picture
  clearTimeout(timer); if (!sim) return; const t0 = performance.now();
  if (sim.hand) { const h = sim.at ?? { ...sim.hand }; for (const k of ['x', 'y']) h[k] += (sim.hand[k] - h[k]) * 0.6; sim.at = h; } else sim.at = null;
  const seenAt = clock(), w = t0 / 1000, pose = sim.at && surface.state === 'live' && { x: sim.at.x + 0.25 * Math.sin(w * 11), y: sim.at.y + 0.25 * Math.cos(w * 9), z: 1, angle: Math.max(-0.35, Math.min(0.4, (sim.at.x - 120) / 420)), pen: sim.pen }, img = sim.camera.render(sim.sheet, pose || null);
  work(img, seenAt, { picture: { w: img.w, h: img.h, data: img.data } }); timer = setTimeout(practise, Math.max(4, 45 - (performance.now() - t0)));
}
function page(name) { const sheet = name && name !== 'blank' ? design(name, { seed: 7, wobble: 0.45, width: 1 }).sheet : new Sheet(); sheet.version = 0; return sheet; }

onmessage = ({ data: m }) => {
  if (m.type === 'frame') { const { bitmap: b } = m; if (!canvas || canvas.width !== b.width || canvas.height !== b.height) { canvas = new OffscreenCanvas(b.width, b.height); ctx = canvas.getContext('2d', { willReadFrequently: true }); } ctx.drawImage(b, 0, 0); b.close(); const d = ctx.getImageData(0, 0, canvas.width, canvas.height); work({ w: d.width, h: d.height, data: d.data }, m.t); }
  if (m.type === 'practice') { sim = { sheet: m.keep && sim ? sim.sheet : page(m.page), camera: new Camera({ w: 960, h: 720, view: m.view, light: m.light, desk: 'grey', skin: m.skin ?? 1 }), hand: null, at: null, pen: false }; surface.rescan(); practise(); }
  if (m.type === 'stop') { sim = null; clearTimeout(timer); surface.rescan(); }
  if (m.type === 'hand' && sim) sim.hand = m.at;
  if (m.type === 'stroke' && sim) { const p = new Pen(sim.sheet, { wobble: 0, width: 1.1, ink: [31, 52, 150] }); p.stroke(m.points.length > 1 ? m.points : [m.points[0], [m.points[0][0] + 0.3, m.points[0][1]]]); sim.sheet.version++; }
  if (m.type === 'rescan') surface.rescan();
  if (m.type === 'controls') surface.update(m.list);
  if (m.type === 'offset') surface.touch.o.offset = m.offset;
  if (m.type === 'pause') { paused = m.on; surface.touch.reset(); }
};
postMessage({ type: 'ready' });
