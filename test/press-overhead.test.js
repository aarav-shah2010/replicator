import test from 'node:test';
import assert from 'node:assert/strict';
import { live, over } from './helpers/camera.js';

test('every button answers once, up to the edge of the page: overhead', () => { { const view = 'overhead'; const { s, go } = live('calculator', view); for (const c of s.controls) { const heard = []; for (let i = 0; i < 14; i++) heard.push(...go(over(c)).events); for (let i = 0; i < 6; i++) heard.push(...go(null).events); assert.deepEqual(heard.filter((e) => e.type === 'press').map((e) => e.id), [c.id], `${view} ${c.label}`); } } });
