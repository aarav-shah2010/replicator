// The whole journey of one camera picture: find the page, read it once, then follow page and finger.

import { findSheet, sheetSize } from '../vision/sheet.js';
import { fromCorners, multiply, aspectOf } from '../vision/geometry.js';
import { rectify, readPage } from '../vision/scan.js';
import { Tracker } from '../vision/track.js';
import { FingerFinder } from '../vision/finger.js';
import { Touch } from './touch.js';

const span = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));

export class Surface {
  constructor(letters, options = {}) { this.letters = letters; this.touch = new Touch(options.touch); this.steady = options.steady ?? 6; this.rescan(); }
  /** Forget the page and read the next one that is held still. */
  rescan() { this.state = 'looking'; this.calm = 0; this.corners = null; this.tracker = null; this.controls = []; this.touch.reset(); }

  /** img: RGBA picture. t: ms. Returns { state, corners, controls, tip, events, over, held, progress, read? } */
  frame(img, t) {
    if (this.state === 'looking') return this.#look(img, t);
    const held = this.tracker.update(img), moving = this.tracker.lastMove > 0.012 * img.w;
    if (!held && this.tracker.lost > 45) { this.touch.step(t, null, this.controls, true); return { state: 'lost', corners: null, tip: null, events: [], over: null, progress: 0 }; }
    const seen = held ? this.finder.find(this.tracker.view(img)) : null, covered = held && this.finder.covered > 0.55;
    const r = this.touch.step(t, seen, this.controls, !held || moving || covered);
    return { state: held ? 'live' : 'lost', corners: this.tracker.corners, seen, quality: this.tracker.quality, ...r };
  }
  #look(img, t) {
    const f = findSheet(img), blank = { state: 'looking', tip: null, events: [], over: null, progress: 0 };
    if (!f) { this.calm = 0; this.corners = null; return { ...blank, corners: null }; }
    this.calm = this.corners && span(this.corners, f.corners) < 0.006 * img.w ? this.calm + 1 : 0; this.corners = f.corners;
    if (this.calm < this.steady) return { ...blank, corners: f.corners, calm: this.calm / this.steady };
    const read = this.read(img, f.corners); if (!read) { this.calm = 0; return { ...blank, corners: f.corners, hint: 'nothing' }; }
    return { ...blank, state: 'read', corners: this.tracker.corners, read };
  }
  /** Read the page at these corners. Returns null when there is nothing on it to use. */
  read(img, corners) {
    const size = sheetSize(corners, img.w, img.h), H = fromCorners([[0, 0], [size.w, 0], [size.w, size.h], [0, size.h]], corners), page = readPage(rectify(img, H, size), this.letters); if (!page.controls.length) return null;
    // Paper coordinates follow the way the writing runs, not the way the camera happens to look.
    const { w, h } = size, turn = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 1, 0, -1, 0, h, 0, 0, 1], [-1, 0, w, 0, -1, h, 0, 0, 1], [0, -1, w, 1, 0, 0, 0, 0, 1]][page.up];
    this.use(img, multiply(H, turn), page.size, aspectOf(corners, img.w / 2, img.h / 2).focal);
    this.controls = page.controls.map((c, i) => ({ id: `c${i + 1}`, ...c })); return { controls: this.controls, size: page.size, up: page.up, ink: page.ink };
  }
  /** Take over what the page has decided since: which controls are on, how long to hold, where values stand. */
  update(list) { for (const u of list) { const c = this.controls.find((k) => k.id === u.id); if (c) { c.enabled = u.enabled !== false; c.hold = u.hold; if (Number.isFinite(u.value)) c.value = u.value; } } }
  use(img, H, size, focal) { this.tracker = new Tracker(img, H, size); this.finder = new FingerFinder(this.tracker, img, focal); this.size = size; this.state = 'live'; this.touch.reset(); }
}
