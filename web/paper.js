// The copy of your page: your own drawing in ballpoint blue, answered in highlighter.
import { ACTIONS, describe } from '../src/core/actions.js';
const INK = '#1f3fb0', MARK = '#ffe14d', GLOW = '#ff9ec4';

export function drawPaper(canvas, S, runner, size, reach) {
  const g = canvas.getContext('2d'), k = canvas.width / size.w, now = performance.now(), r = S.result; g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, size.w, size.h); const list = S.page?.controls ?? [];
  for (const c of list) under(g, c, S, runner, r, now);
  if (S.ink) { g.globalCompositeOperation = 'multiply'; g.imageSmoothingQuality = 'high'; g.drawImage(S.ink, 0, 0, size.w, size.h); g.globalCompositeOperation = 'source-over'; }
  g.strokeStyle = INK; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 1.1; for (const s of S.strokes) { g.beginPath(); s.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); if (s.length === 1) g.lineTo(s[0][0] + 0.2, s[0][1]); g.stroke(); }
  for (const c of list) over(g, c, S, runner, r);
  if (!list.length && !S.ink && !S.strokes.length && S.state !== 'live') { g.fillStyle = '#51635c'; g.font = '8px "Avenir Next", system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(S.drawing ? 'Draw here' : 'Your page will appear here', size.w / 2, size.h / 2); g.textAlign = 'left'; }
  if (r?.tip && S.state === 'live' && !S.drawing) { const { x, y } = r.tip; g.beginPath(); g.arc(x, y, 4.2, 0, 7); g.fillStyle = '#1f3fb022'; g.fill(); g.lineWidth = 0.7; g.strokeStyle = INK; g.stroke(); if (r.progress > 0 && r.over) { g.beginPath(); g.arc(x, y, 6.4, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * r.progress); g.lineWidth = 1.8; g.strokeStyle = INK; g.stroke(); } }
}
function outline(g, c, grow = 0) { const b = c.box; g.beginPath(); if (c.shape === 'round') g.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + grow, b.h / 2 + grow, 0, 0, 7); else g.roundRect(b.x - grow, b.y - grow, b.w + 2 * grow, b.h + 2 * grow, c.shape === 'slot' ? Math.min(b.w, b.h) / 2 : 2); }
function under(g, c, S, runner, r, now) {
  const f = S.flash.get(c.id), hot = f ? Math.max(0, 1 - (now - f.t) / 480) : 0, here = r?.over === c.id || r?.held === c.id || S.focus === c.id, level = c.binding && runner.level(c), b = c.box;
  if (!c.enabled) { g.save(); outline(g, c); g.clip(); g.strokeStyle = '#cfdad5'; g.lineWidth = 0.7; g.beginPath(); for (let x = b.x - b.h; x < b.x + b.w; x += 4) { g.moveTo(x, b.y + b.h); g.lineTo(x + b.h, b.y); } g.stroke(); g.restore(); return; }
  if (c.kind === 'slider') { const [p, q] = c.track, v = level ?? c.value ?? 0.5; g.lineCap = 'round'; g.lineWidth = Math.max(8, Math.min(b.w, b.h) * 0.75); g.strokeStyle = here ? '#fff3b0' : '#eef3f1'; g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); if (v > 0.002) { g.strokeStyle = MARK; g.beginPath(); g.moveTo(...p); g.lineTo(p[0] + (q[0] - p[0]) * v, p[1] + (q[1] - p[1]) * v); g.stroke(); } return; }
  if (c.kind === 'dial') { const x = b.x + b.w / 2, y = b.y + b.h / 2, R = Math.min(b.w, b.h) / 2 + 3.5, a0 = Math.PI * 0.75, v = level ?? 0.5; g.lineCap = 'butt'; g.lineWidth = 4.5; g.strokeStyle = here ? '#fff3b0' : '#eef3f1'; g.beginPath(); g.arc(x, y, R, a0, a0 + 1.5 * Math.PI); g.stroke(); g.strokeStyle = MARK; g.beginPath(); g.arc(x, y, R, a0, a0 + 1.5 * Math.PI * v); g.stroke(); return; }
  if (runner.lit(c) || here) { outline(g, c); g.fillStyle = runner.lit(c) ? MARK : '#fffbe0'; g.fill(); }
  if (r?.over === c.id && r.progress > 0 && r.progress < 1) { g.save(); outline(g, c); g.clip(); g.fillStyle = MARK; g.fillRect(b.x - 1, b.y - 1, (b.w + 2) * r.progress, b.h + 2); g.restore(); }
  if (hot) { outline(g, c, (1 - hot) * 3); g.globalAlpha = hot; g.fillStyle = f.ok ? MARK : GLOW; g.fill(); g.globalAlpha = 1; }
}
function over(g, c, S, runner, r) {
  const level = c.binding && runner.level(c), here = r?.over === c.id || r?.held === c.id || S.focus === c.id;
  if (c.kind === 'slider' && c.binding && level !== null) { const [p, q] = c.track; g.beginPath(); g.arc(p[0] + (q[0] - p[0]) * level, p[1] + (q[1] - p[1]) * level, 3.4, 0, 7); g.fillStyle = INK; g.fill(); }
  if (c.kind === 'dial' && c.binding && level !== null) { const a = Math.PI * (0.75 + 1.5 * level), R = Math.min(c.box.w, c.box.h) / 2 + 3.5; g.beginPath(); g.arc(c.box.x + c.box.w / 2 + R * Math.cos(a), c.box.y + c.box.h / 2 + R * Math.sin(a), 3, 0, 7); g.fillStyle = INK; g.fill(); }
  if (S.focus === c.id) { outline(g, c, 2.5); g.lineWidth = 1; g.strokeStyle = INK; g.stroke(); }
  if (here && (!S.aligning)) { let t = describe(c.binding); const a = c.binding && ACTIONS[c.binding.action]; if (a?.get && level !== null) t = `${a.say} ${Math.round(a.get(runner.world))}${a.unit}`; g.font = '600 6px "Avenir Next", system-ui, sans-serif'; const w = g.measureText(t).width + 5, W = g.canvas.width / g.getTransform().a, x = Math.max(2, Math.min(W - w - 2, c.box.x + c.box.w / 2 - w / 2)), y = c.box.y > 14 ? c.box.y - 12 : c.box.y + c.box.h + 3; g.fillStyle = '#17231f'; g.beginPath(); g.roundRect(x, y, w, 8.6, 1.4); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x + 2.5, y + 6.3); }
}
