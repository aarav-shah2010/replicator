// Presses, drags and accidents, end to end: simulated camera in, control events out.
import { design } from '../src/sim/sheets.js';
import { Camera, VIEWS, LIGHTS, DESKS } from '../src/sim/camera.js';
import { Hand } from '../src/sim/hand.js';
import { Surface } from '../src/core/surface.js';
import { Letters } from '../src/vision/letters.js';
import { rng } from '../src/sim/pen.js';
import model from '../src/vision/letters.model.js';
const letters = new Letters(model), keys = Object.keys;

export function session(n, { fps = 20, w = 800, h = 600 } = {}) {
  const u = rng(900 + n), name = ['media', 'timer', 'calculator'][n % 3], view = keys(VIEWS)[n % 4], light = keys(LIGHTS)[(n * 3 + (n >> 2)) % 4], desk = keys(DESKS)[(n + (n >> 2)) % 4], cam = new Camera({ w, h, view, light, desk, skin: (n + (n >> 1)) % 4, seed: n + 1 });
  const { sheet, truth } = design(name, { seed: n + 3, wobble: u.range(0.3, 0.8), width: u.range(0.7, 1.4) }), s = new Surface(letters, { steady: 2 }), out = { n, name, view, light, tip: [], ms: [], wants: 0, got: 0, wrong: 0, idle: 0, delay: [], value: [], idleMs: 0 };
  let t = 0, r; for (let i = 0; i < 6; i++, t += 50) { r = s.frame(cam.render(sheet), t); if (r.read) break; }
  if (!r?.read) return { ...out, failed: 'page not read' };
  const find = (label) => { const k = truth.find((q) => q.label === label).box; return s.controls.find((c) => Math.hypot(c.box.x + c.box.w / 2 - k.x - k.w / 2, c.box.y + c.box.h / 2 - k.y - k.h / 2) < 9); };
  const hand = new Hand(n + 50, { pen: n % 5 === 4 }), buttons = truth.filter((k) => k.kind === 'button'), quiet = [];
  for (let i = 0; i < 6; i++) { const b = buttons[Math.floor(u() * buttons.length)].box; hand.press(find(buttons.find((k) => k.box === b).label)?.id, b.x + b.w * u.range(0.3, 0.7), b.y + b.h * u.range(0.35, 0.75)); if (i === 2) hand.away().wait(300); }
  const sl = truth.find((k) => k.kind === 'slider'); if (sl) { const c = find(sl.label), y = sl.box.y + sl.box.h / 2, a = sl.box.x + sl.box.w * 0.35, b = sl.box.x + sl.box.w * 0.75; hand.drag(c?.id, [[a, y], [b, y]], 0.75); }
  // Careless movements: sweeping across the page, brushing past, pausing off the controls, pulling away.
  const from = hand.t; hand.over(u.range(30, 260), u.range(20, 180), 20).over(u.range(30, 260), u.range(20, 180), 9).over(u.range(30, 260), u.range(20, 180), 25).over(u.range(30, 260), u.range(60, 190), 6).away(); quiet.push([from, hand.t]); const T0 = t;
  const heard = []; for (let k = 0; k * (1000 / fps) < hand.t + 200; k++) {
    const at = (k * 1000) / fps, pose = hand.pose(at); cam.pose({ dx: 3 * Math.sin(at / 2600), dy: 2 * Math.sin(at / 1900), turn: 0.012 * Math.sin(at / 3100) }); const img = cam.render(sheet, pose), c0 = performance.now(), f = s.frame(img, T0 + at); out.ms.push(performance.now() - c0);
    if (pose && pose.z < 1 && f.seen) out.tip.push(Math.hypot(f.seen.x - pose.x, f.seen.y - pose.y)); for (const e of f.events) heard.push({ ...e, at }); if (f.state === 'lost') out.lost = (out.lost ?? 0) + 1;
  }
  const used = new Set(); for (const g of hand.wants) { out.wants++; const near = heard.filter((e) => !used.has(e) && e.at >= g.from - 150 && e.at <= g.to); if (g.type === 'press') { const e = near.find((q) => q.type === 'press' && q.id === g.id); if (e) { used.add(e); out.got++; out.delay.push(e.at - g.from); } else { const before = hand.wants[hand.wants.indexOf(g) - 1]; if (before?.id === g.id) out.repeat = (out.repeat ?? 0) + 1; out.missed = (out.missed ?? '') + ` ${g.id}${before?.id === g.id ? ' (same again)' : ''}`; } } else { const e = near.filter((q) => q.type === 'change' && q.id === g.id).at(-1); if (e) { out.got++; out.value.push(Math.abs(e.value - g.value)); } } }
  for (const e of heard) if (e.type === 'press' && !used.has(e)) { out.wrong++; if (quiet.some(([a, b]) => e.at >= a && e.at <= b)) out.idle++; } const drag = hand.wants.find((g) => g.type === 'value'); for (const e of heard) if (e.type === 'grab' && !(drag && e.id === drag.id && e.at > drag.from - 700 && e.at < drag.to)) out.wrong++; out.idleMs = quiet.reduce((a, [p, q]) => a + q - p, 0); out.seconds = hand.t / 1000;
  return out;
}
if (import.meta.url === `file://${encodeURI(process.argv[1])}`) { const from = +process.argv[2], n = +process.argv[3]; for (let i = from; i < from + n; i++) { const r = session(i), m = (a, f = 0.5) => [...a].sort((x, y) => x - y)[Math.floor(f * (a.length - 1))]?.toFixed(1); console.log(i, r.name, r.view, r.light, r.failed ?? `wanted ${r.wants} got ${r.got} wrong ${r.wrong} tip ${m(r.tip)}/${m(r.tip, 0.95)} mm delay ${m(r.delay)} ms value off ${r.value.map((v) => v.toFixed(3))} lost ${r.lost ?? 0} missed${r.missed ?? ' none'} frame ${m(r.ms)}/${m(r.ms, 0.95)} ms`); } }
