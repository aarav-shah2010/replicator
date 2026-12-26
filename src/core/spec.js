// The inspectable description of a page: which controls were found, where, and what each one does. This is the
// only thing that passes between seeing, understanding and acting, and it is checked in full at every hand-over.

import { checkBinding } from './actions.js';

export const KINDS = ['button', 'toggle', 'slider', 'dial'], SHAPES = ['box', 'round', 'line', 'slot'];
const fail = (m) => { throw new Error(m); };
const only = (o, keys, what) => { if (!o || typeof o !== 'object' || Array.isArray(o)) fail(`${what} must be an object.`); for (const k of Object.keys(o)) if (!keys.includes(k)) fail(`${what} cannot contain "${k.slice(0, 40)}".`); };
const num = (v, lo, hi, what) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 1000) / 1000 : fail(`${what} must be a number from ${lo} to ${hi}.`));
export const cleanLabel = (s) => String(s ?? '').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);

export function checkSpec(s) {
  only(s, ['version', 'size', 'controls'], 'A page'); if (s.version !== 1) fail('Unknown version.'); only(s.size, ['w', 'h'], 'The page size');
  const size = { w: num(s.size.w, 20, 2000, 'Page width'), h: num(s.size.h, 20, 2000, 'Page height') }; if (!Array.isArray(s.controls) || s.controls.length > 60) fail('A page holds up to 60 controls.'); const seen = new Set();
  const controls = s.controls.map((c) => {
    only(c, ['id', 'kind', 'shape', 'label', 'sure', 'box', 'labelBox', 'track', 'value', 'enabled', 'hold', 'binding'], 'A control'); if (!/^c\d{1,3}$/.test(c.id) || seen.has(c.id)) fail('Every control needs its own id, like c1.'); seen.add(c.id); if (!KINDS.includes(c.kind)) fail(`"${String(c.kind).slice(0, 30)}" is not a kind of control.`);
    const box = (b, what) => { only(b, ['x', 'y', 'w', 'h'], what); return { x: num(b.x, -50, 2000, what), y: num(b.y, -50, 2000, what), w: num(b.w, 0, 2000, what), h: num(b.h, 0, 2000, what) }; };
    const out = { id: c.id, kind: c.kind, shape: SHAPES.includes(c.shape) ? c.shape : 'box', label: cleanLabel(c.label), sure: num(c.sure ?? 0, 0, 1, 'Confidence'), box: box(c.box, 'A position'), enabled: c.enabled !== false };
    if (c.labelBox) out.labelBox = box(c.labelBox, 'A label position'); if (c.kind === 'slider') { if (!Array.isArray(c.track) || c.track.length !== 2) fail('A slider needs two ends.'); out.track = c.track.map((p) => [num(p[0], -50, 2000, 'A slider end'), num(p[1], -50, 2000, 'A slider end')]); }
    if (c.value !== undefined) out.value = num(c.value, 0, 1, 'A value'); if (c.hold !== undefined) out.hold = num(c.hold, 150, 3000, 'Hold time'); out.binding = checkBinding(c.binding ?? null, c.kind); return out;
  });
  return { version: 1, size, controls };
}
