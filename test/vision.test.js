// The camera is simulated, everything after it is the real thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Camera, VIEWS } from '../src/sim/camera.js';
import { Sheet, Pen } from '../src/sim/pen.js';
import { design } from '../src/sim/sheets.js';
import { findSheet, sheetSize } from '../src/vision/sheet.js';
import { fromCorners } from '../src/vision/geometry.js';
import { rectify, readPage } from '../src/vision/scan.js';
import { letters, worst } from './helpers/camera.js';

test('a page is found from every angle, on a pale desk in poor light too', () => {
  for (const view of Object.keys(VIEWS)) for (const [light, desk] of [['even', 'wood'], ['dim', 'pale'], ['side', 'pale']]) { const cam = new Camera({ w: 800, h: 600, view, light, desk, seed: 3 }), f = findSheet(cam.render(design('timer', { seed: 4 }).sheet)); assert.ok(f, `${view} ${light} ${desk}`); assert.ok(worst(cam, f) < 3, `${view} ${light} ${desk}`); }
});
test('an empty desk is not mistaken for a page', () => { for (const desk of ['wood', 'pale', 'dark']) for (const light of ['even', 'side', 'dim']) { const cam = new Camera({ w: 800, h: 600, view: { at: [2500, 100, 500], look: [2500, 101, 0], up: [0, -1, 0], fov: 60 }, light, desk, seed: 8 }); assert.equal(findSheet(cam.render(new Sheet())), null, `${desk} ${light}`); } });
test('drawings are read with the right kinds and labels, whichever way up', () => {
  for (const view of ['phone', 'desk']) for (const name of ['media', 'timer', 'calculator']) { const { sheet, truth } = design(name, { seed: 6, wobble: 0.4, width: 1 }), cam = new Camera({ w: 1280, h: 960, view, light: 'warm', desk: 'dark' }), f = findSheet(cam.render(sheet)), z = sheetSize(f.corners, 1280, 960), page = readPage(rectify(cam.render(sheet), fromCorners([[0, 0], [z.w, 0], [z.w, z.h], [0, z.h]], f.corners), z), letters); assert.deepEqual(page.controls.map((c) => `${c.kind} ${c.label}`).sort(), truth.map((c) => `${c.kind} ${c.label}`).sort(), `${view} ${name}`); }
});
test('a square is a box and a circle is round', () => { const sheet = new Sheet(), p = new Pen(sheet, { seed: 2, wobble: 0.3, width: 1 }); p.rect(40, 60, 44, 40); p.circle(200, 80, 24); const cam = new Camera({ w: 1280, h: 960, view: 'overhead' }), img = cam.render(sheet), f = findSheet(img), z = sheetSize(f.corners, 1280, 960), { controls } = readPage(rectify(img, fromCorners([[0, 0], [z.w, 0], [z.w, z.h], [0, z.h]], f.corners), z), letters); assert.deepEqual(controls.map((c) => c.shape).sort(), ['box', 'round']); });
