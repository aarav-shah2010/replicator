import test from 'node:test';
import assert from 'node:assert/strict';
import { Calculator, Timer, Media, TRACKS } from '../src/core/apps.js';
import { ACTIONS, checkBinding, Runner, describe } from '../src/core/actions.js';
import { checkSpec } from '../src/core/spec.js';
import { connect, accept, question } from '../src/core/interpret.js';
import { settleLabel } from '../src/vision/letters.js';
import { command, describePage } from '../src/core/commands.js';

const C = (id, kind, label, x = 0, y = 0, w = 40, h = 30, more = {}) => ({ id, kind, shape: 'box', label, sure: 1, box: { x, y, w, h }, enabled: true, binding: null, ...(kind === 'slider' && { track: [[x, y], [x + w, y]] }), ...more });
const page = () => { const c = [C('c1', 'button', '⏮', 40, 40), C('c2', 'button', '▶', 130, 40, 50, 50, { shape: 'round' }), C('c3', 'button', '⏭', 220, 40), C('c4', 'slider', 'VOLUME', 60, 130, 170, 12), C('c5', 'dial', 'SEEK', 40, 160), C('c6', 'button', 'MUTE', 180, 160)], { bindings } = connect(c); return c.map((k) => ({ ...k, binding: bindings[k.id] })); };
const by = (r, id) => r.controls.find((c) => c.id === id);

test('calculator follows precedence and refuses to divide by zero', () => {
  const run = (keys) => { const c = new Calculator(); for (const k of keys) c.key(k); return c.entry; };
  assert.equal(run('7+8×2='), '23'); assert.equal(run('9÷4='), '2.25'); assert.equal(run('5-+3='), '8'); assert.equal(run('8÷0='), 'Not a number'); assert.equal(run('8÷0=4+1='), '5'); assert.equal(run(['0', '.', '1', '+', '0', '.', '2', '=']), '0.3'); assert.equal(run(['1', '2', 'back', '=']), '1'); assert.equal(run('C='), '0'); assert.equal(run('2+3=×4='), '20');
});
test('timer counts down, rings once and resets', () => { const t = new Timer(); t.minutes(1); t.start(); assert.equal(t.tick(30), false); assert.equal(t.left, 30); assert.equal(t.tick(31), true); assert.equal(t.tick(1), false); assert.ok(t.done); t.reset(); assert.equal(t.left, 60); t.add(-600); assert.equal(t.left, 0); t.start(); assert.equal(t.running, false); });
test('media moves on at the end of a song, or repeats it', () => { const m = new Media(); m.playing = true; m.tick(TRACKS[0].length + 1); assert.equal(m.track, 1); m.loop = true; m.tick(TRACKS[1].length + 1); assert.equal(m.track, 1); assert.equal(m.position, 0); });

test('only listed actions with valid settings can be bound', () => {
  assert.deepEqual(checkBinding({ action: 'media.volume' }, 'slider'), { action: 'media.volume', range: [0, 100] });
  for (const [b, k] of [[{ action: 'shell.run', args: { cmd: 'rm -rf ~' } }, 'button'], [{ action: 'constructor' }, 'button'], [{ action: '__proto__' }, 'button'], [{ action: 'media.volume' }, 'button'], [{ action: 'media.toggle' }, 'slider'], [{ action: 'media.volume', range: [0, 900] }, 'slider'], [{ action: 'media.volume', range: [NaN, 5] }, 'slider'], [{ action: 'calculator.key', args: { key: 'alert(1)' } }, 'button'], [{ action: 'timer.add', args: { seconds: 1e9 } }, 'button'], [{ action: 'timer.add', args: { seconds: 60, run: 'x' } }, 'button'], [{ action: 'media.toggle', code: 'x' }, 'button'], ['media.toggle', 'button']]) assert.throws(() => checkBinding(b, k), undefined, JSON.stringify(b));
});
test('Mac actions wait for permission every time', () => {
  const sent = [], allowed = new Set(), r = new Runner({}, { granted: (p) => allowed.has(p), mac: (a, v) => sent.push([a, v]) }), c = { ...C('c1', 'slider', 'VOL'), binding: { action: 'mac.volume', range: [0, 60] } };
  assert.equal(r.fire(c, 0.5).needs, 'mac.sound'); assert.deepEqual(sent, []); allowed.add('mac.sound'); assert.ok(r.fire(c, 0.5).done); assert.deepEqual(sent, [['mac.volume', 30]]); allowed.clear(); assert.ok(!r.fire(c, 1).done);
});
test('a value is limited, reversed and read back consistently', () => { const world = { media: new Media(), tracks: TRACKS }, r = new Runner(world), c = { ...C('c1', 'slider', 'VOL'), binding: { action: 'media.volume', range: [20, 80], flip: true } }; r.fire(c, 0.25); assert.equal(Math.round(world.media.volume * 100), 65); assert.ok(Math.abs(r.level(c) - 0.25) < 1e-9); assert.ok(!r.fire({ ...c, enabled: false }, 1).done); });
test('every in-page action runs against real state', () => { const world = { media: new Media(), timer: new Timer(), calculator: new Calculator(), tracks: TRACKS }, r = new Runner(world); for (const [k, a] of Object.entries(ACTIONS)) { if (a.app === 'mac') continue; const kind = a.takes === 'value' ? 'slider' : 'button', binding = { action: k, ...(k === 'calculator.key' && { args: { key: '7' } }) }; assert.ok(r.fire({ ...C('c1', kind, 'x'), binding }, 0.5).done, k); assert.ok(describe(checkBinding(binding, kind))); } });

test('a page is rejected as a whole if any part is out of bounds', () => {
  const ok = { version: 1, size: { w: 297, h: 210 }, controls: page() }; assert.equal(checkSpec(ok).controls.length, 6);
  const bad = (f) => { const s = structuredClone(ok); f(s); assert.throws(() => checkSpec(s)); }; bad((s) => { s.controls[0].onclick = 'x'; }); bad((s) => { s.controls[1].id = 'c1'; }); bad((s) => { s.controls[0].kind = 'script'; }); bad((s) => { s.controls[0].box.x = '5'; }); bad((s) => { s.controls[3].track = [[0, 0]]; }); bad((s) => { s.html = ''; }); bad((s) => { s.controls[0].binding = { action: 'nope' }; }); bad((s) => { s.size.w = Infinity; });
  assert.equal(checkSpec({ ...ok, controls: [{ ...ok.controls[0], label: 'A\u0000\u202e\n  B'.repeat(1) }] }).controls[0].label, 'A B');
});

test('labels alone connect media, timer and calculator pages', () => {
  const act = (l) => connect(l.map((x, i) => C(`c${i + 1}`, x[0], x[1]))), a = act([['button', '7'], ['button', '8'], ['button', '9'], ['button', '÷'], ['button', 'C'], ['button', '=']]); assert.equal(a.app, 'calculator'); assert.equal(a.bindings.c5.args.key, 'C');
  const t = act([['dial', 'MINUTES'], ['button', 'START'], ['button', 'PAUSE'], ['button', 'RESET']]); assert.deepEqual(Object.values(t.bindings).map((b) => b.action), ['timer.minutes', 'timer.start', 'timer.pause', 'timer.reset']);
  assert.deepEqual(page().map((c) => c.binding.action), ['media.previous', 'media.toggle', 'media.next', 'media.volume', 'media.seek', 'media.mute']); assert.equal(act([['button', ''], ['slider', '']]).bindings.c2.action, 'media.volume');
});
test('a model can only choose from the list', () => {
  const c = page(), r = accept({ controls: [{ id: 'c2', action: 'timer.start' }, { id: 'c3', action: 'os.system("rm")' }, { id: 'c4', action: 'media.speed', min: 50, max: 100 }, { id: 'c5', action: 'media.toggle' }, { id: 'c6', action: 'mac.mute' }, { id: 'zz', action: 'media.mute' }] }, c);
  assert.deepEqual(Object.keys(r.bindings), ['c2', 'c4']); assert.deepEqual(r.bindings.c4.range, [50, 100]); assert.equal(r.refused.length, 3); for (const junk of [null, 'x', { controls: 'x' }, { controls: [null, 5] }]) assert.deepEqual(accept(junk, c).bindings, {}); assert.ok(!question(c, 'x').system.includes('mac.'));
});

test('spoken changes do what they say', () => {
  const c = page(), b = (s, id) => by(command(s, c), id)?.binding;
  for (const [s, id, want] of [['make the volume slider change the speed', 'c4', 'media.speed'], ['The mute button should start the timer.', 'c6', 'timer.start'], ['make the dial control the bass', 'c5', 'media.bass'], ['the slider should control the timer length', 'c4', 'timer.minutes'], ['the big circle should skip to the next song', 'c2', 'media.next'], ['make the top left button repeat the song', 'c1', 'media.loop'], ['the slider controls the bass', 'c4', 'media.bass'], ['mute should pause', 'c6', 'media.pause'], ['make the slider control the computer volume', 'c4', 'mac.volume']]) { const r = command(s, c); assert.equal(r.controls && by(r, id).binding.action, want, `${s} -> ${JSON.stringify(r.ask ?? r.say)}`); }
  assert.deepEqual(b('make mute add five minutes', 'c6'), { action: 'timer.add', args: { seconds: 300 } }); assert.deepEqual(b('volume should only go up to forty', 'c4').range, [0, 40]); assert.deepEqual(b('make the slider go from 20 to 65 percent', 'c4').range, [20, 65]); assert.equal(b('reverse the slider', 'c4').flip, true);
  const s = command('swap play and next', c); assert.equal(by(s, 'c2').binding.action, 'media.next'); assert.equal(by(s, 'c3').binding.action, 'media.toggle'); assert.equal(by(command('turn off mute', c), 'c6').enabled, false); assert.equal(by(command('rename mute to hush', c), 'c6').label, 'HUSH'); assert.equal(by(command('make mute harder to press', c), 'c6').hold, 1000); assert.equal(command('undo', c).do, 'undo'); assert.equal(command('read the page again', c).do, 'rescan');
});
test('unclear or impossible requests change nothing', () => { const c = page(), before = JSON.stringify(c); for (const s of ['', 'hello there', 'make the button louder', 'swap play and volume', 'make the slider delete my files', 'reverse play', 'the lamp should play', 'make play run rm -rf']) { const r = command(s, c); assert.ok(!r.controls, `${s} -> ${JSON.stringify(r.say)}`); } assert.equal(JSON.stringify(c), before); });
test('a description sets up the whole page', () => { const c = [C('c1', 'button', '', 40, 40, 50, 50, { shape: 'round' }), C('c2', 'button', '', 140, 40), C('c3', 'slider', '', 40, 140, 150, 12)], r = describePage('This is a kitchen timer. The circle starts it and the box resets it, the slider sets the minutes.', c); assert.equal(r.app, 'timer'); assert.deepEqual(r.controls.map((k) => k.binding.action), ['timer.start', 'timer.reset', 'timer.minutes']); });

test('a hold time can be said in seconds, and "start over" means reset', () => { const cs = [{ id: 'c1', kind: 'button', shape: 'box', label: 'MUTE', box: { x: 0, y: 0, w: 40, h: 30 }, sure: 1, enabled: true, binding: null }]; assert.equal(command('hold mute for two seconds', cs).controls[0].hold, 2000); assert.ok(command('hold mute for 20 seconds', cs).ask); assert.equal(describePage('A box that starts it over', cs.map((c) => ({ ...c, label: 'RESET' }))).controls[0].binding?.action, 'timer.reset'); });
test('a second reading never replaces a known word with an unknown one', () => { assert.equal(settleLabel('TIME', 0.5, 'TME'), 'TIME'); assert.equal(settleLabel('=', 0.3, 'Reset'), 'RESET'); assert.equal(settleLabel('', 0, 'VOLUM'), 'VOLUME'); assert.equal(settleLabel('QX', 0.2, 'Kitchen'), 'KITCHEN'); });
