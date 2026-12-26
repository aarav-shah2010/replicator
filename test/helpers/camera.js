// Shared by the camera tests.
import assert from 'node:assert/strict';
import { Camera, VIEWS } from '../../src/sim/camera.js';
import { Sheet, Pen } from '../../src/sim/pen.js';
import { design } from '../../src/sim/sheets.js';
import { findSheet, sheetSize } from '../../src/vision/sheet.js';
import { fromCorners, apply } from '../../src/vision/geometry.js';
import { rectify, readPage } from '../../src/vision/scan.js';
import { Letters } from '../../src/vision/letters.js';
import model from '../../src/vision/letters.model.js';
import { Surface } from '../../src/core/surface.js';

export const letters = new Letters(model), corner = [[0, 0], [297, 0], [297, 210], [0, 210]];
export const worst = (cam, f) => Math.max(...corner.map((p) => { const [x, y] = cam.project([...p, 0]); return Math.min(...f.corners.map((c) => Math.hypot(c[0] - x, c[1] - y))); }));
export function live(name, view, extra = {}) { const { sheet, truth } = design(name, { seed: 5, wobble: 0.4, width: 1 }), cam = new Camera({ w: 800, h: 600, view, light: 'even', desk: 'wood', ...extra }), s = new Surface(letters, { steady: 1 }); let t = 0; const go = (hand) => s.frame(cam.render(sheet, hand), (t += 50)); for (let i = 0; i < 6 && s.state !== 'live'; i++) go(null); assert.equal(s.state, 'live'); return { s, cam, sheet, truth, go, find: (l) => s.controls.find((c) => c.label === l) }; }
export const over = (c, more = {}) => ({ x: c.box.x + c.box.w / 2, y: c.box.y + c.box.h / 2, z: 1, angle: 0.1, pen: false, ...more });

