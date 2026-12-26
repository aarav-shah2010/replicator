import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../server.js';
import { Mac } from '../src/server/mac.js';

const ran = [], mac = new Mac({ platform: 'darwin', exec: (args, cb) => { ran.push(args); setTimeout(cb, 5); } }); let s, base, key;
const control = { id: 'c1', kind: 'slider', label: 'VOL', box: { x: 1, y: 1, w: 90, h: 10 }, track: [[1, 6], [91, 6]] };
before(async () => { s = createApp({ mac, find: async () => 'fake', ask: async (m, c, w, o) => ({ bindings: { c1: { action: 'media.volume' } }, refused: [], heard: w, mac: o.mac }), helper: '/nowhere' }); await new Promise((r) => s.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${s.address().port}`; key = /name="key" content="(\w+)"/.exec(await (await fetch(base)).text())[1]; });
after(() => s.close());
const post = (p, b, h = {}) => fetch(base + p, { method: 'POST', headers: { 'x-replicator': key, ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) });

test('only the page itself can use the services', async () => {
  assert.equal((await fetch(`${base}/api/status`)).status, 403); assert.equal((await fetch(`${base}/api/status`, { headers: { 'x-replicator': key } })).status, 200); assert.equal((await post('/api/mac', { action: 'mac.mute' }, { origin: 'http://evil.example' })).status, 403);
  const status = await new Promise((ok) => http.get(base, { headers: { host: 'evil.example' } }, (r) => ok(r.statusCode))); assert.equal(status, 403);
});
test('files outside the page are not served', async () => { for (const p of ['/package.json', '/server.js', '/src/server/mac.js', '/web/../server.js', '/web/%2e%2e/server.js', '/web/%2e%2e%2fserver.js', '/native/words.swift', '/%']) { const r = await fetch(base + p); assert.ok(r.status >= 400, `${p} ${r.status}`); } assert.match((await fetch(base)).headers.get('content-security-policy'), /default-src 'none'/); });
test('Mac actions need permission, a known name and a sane number', async () => {
  assert.equal((await post('/api/mac', { action: 'mac.volume', value: 10 })).status, 403); assert.equal((await post('/api/allow', { permission: 'everything', on: true })).status, 400); await post('/api/allow', { permission: 'mac.sound', on: true });
  for (const b of [{ action: 'mac.volume', value: '10; say hi' }, { action: 'mac.volume', value: 101 }, { action: 'mac.volume', value: 5.5 }, { action: 'mac.music.next' }, { action: 'do shell script' }, { action: 'constructor' }]) assert.equal((await post('/api/mac', b)).status, 403, JSON.stringify(b)); assert.equal(ran.length, 0);
  await Promise.all([10, 20, 30, 40].map((value) => post('/api/mac', { action: 'mac.volume', value }))); await new Promise((r) => setTimeout(r, 40)); assert.ok(ran.length >= 1 && ran.length <= 4); assert.ok(ran.every((a) => /^set volume output volume \d+$/.test(a[1])));
  await post('/api/allow', { permission: 'mac.sound', on: false }); assert.equal((await post('/api/mac', { action: 'mac.mute' })).status, 403);
});
test('the model route checks what goes in', async () => { const ok = await post('/api/connect', { size: { w: 297, h: 210 }, controls: [control], words: 'hi' }); assert.equal(ok.status, 200); assert.equal((await ok.json()).mac, false); for (const b of ['{', { words: 'x' }, { size: { w: 297, h: 210 }, controls: [{ ...control, run: 'x' }], words: '' }, { size: { w: 297, h: 210 }, controls: [control] }]) assert.equal((await post('/api/connect', b)).status, 400); assert.equal((await post('/api/connect', 'x'.repeat(300000)).catch(() => ({ status: 413 }))).status, 413); assert.equal((await post('/api/words', 'x')).status, 503); });
