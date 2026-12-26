// Serves the page and three small local services. Listens on this computer only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { checkSpec } from './src/core/spec.js';
import { Mac } from './src/server/mac.js';
import { findModel, askModel } from './src/server/model.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url)), HELPER = path.join(ROOT, 'native', 'words'), TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'Cache-Control': 'no-store', 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=()', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'" };

export function createApp({ mac = new Mac(), find = findModel, ask = askModel, helper = HELPER } = {}) {
  const key = randomBytes(24).toString('hex'); let asking = false;
  const body = (req, max) => new Promise((ok, no) => { const parts = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { no(Object.assign(new Error('Too large.'), { code: 413 })); req.destroy(); } else parts.push(d); }).on('end', () => ok(Buffer.concat(parts))).on('error', no); });
  const json = async (req) => { try { return JSON.parse((await body(req, 200000)).toString('utf8')); } catch (e) { throw Object.assign(new Error(e.code ? e.message : 'That was not valid JSON.'), { code: e.code ?? 400 }); } };
  const bad = (m) => Object.assign(new Error(m), { code: 400 });
  const api = {
    'GET /api/status': async () => ({ model: await find(), words: existsSync(helper), mac: mac.ok, allowed: [...mac.allowed] }),
    'POST /api/connect': async (req) => {
      const b = await json(req); let spec; try { spec = checkSpec({ version: 1, size: b.size, controls: b.controls }); } catch (e) { throw bad(e.message); } if (typeof b.words !== 'string') throw bad('Words must be text.');
      if (asking) throw Object.assign(new Error('The local model is still busy with the last page.'), { code: 429 }); const model = await find(); if (!model) throw Object.assign(new Error('No local model is running.'), { code: 503 });
      asking = true; try { return { model, ...(await ask(model, spec.controls, b.words.slice(0, 600), { mac: b.mac === true && mac.ok })) }; } catch (e) { throw Object.assign(new Error(e.name === 'TimeoutError' ? 'The local model took too long.' : e.message), { code: 502 }); } finally { asking = false; }
    },
    'POST /api/words': async (req) => { const png = await body(req, 8e6); if (!existsSync(helper)) throw Object.assign(new Error('The word reader has not been built. Run: npm run helper'), { code: 503 }); if (png.length < 60 || png.readUInt32BE(0) !== 0x89504e47 || png.readUInt32BE(16) > 4000 || png.readUInt32BE(20) > 4000) throw bad('Expected a PNG picture.'); return { words: await new Promise((ok, no) => { const p = execFile(helper, { timeout: 15000, maxBuffer: 1e6 }, (e, out) => { if (e) no(new Error('The word reader failed.')); else ok(JSON.parse(out)); }); p.stdin.on('error', () => {}); p.stdin.end(png); }) }; },
    'POST /api/allow': async (req) => { const b = await json(req); try { return { allowed: mac.allow(b.permission, b.on) }; } catch (e) { throw bad(e.message); } },
    'POST /api/mac': async (req) => { const b = await json(req); try { return { done: await mac.run(b.action, b.value) }; } catch (e) { throw Object.assign(e, { code: 403 }); } },
  };
  return createServer(async (req, res) => {
    const send = (code, type, data) => { res.writeHead(code, { ...HEAD, 'Content-Type': type }); res.end(req.method === 'HEAD' ? undefined : data); };
    try {
      if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(403, 'text/plain', 'Open this page at http://127.0.0.1'); // stops other sites from reaching in by renaming themselves
      const url = new URL(req.url, 'http://x'), route = api[`${req.method} ${url.pathname}`];
      if (url.pathname.startsWith('/api/')) {
        const given = Buffer.from(String(req.headers['x-replicator'] ?? '')), real = Buffer.from(key); if (!route) return send(404, 'application/json', '{"error":"No such service."}');
        if (given.length !== real.length || !timingSafeEqual(given, real) || (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return send(403, 'application/json', '{"error":"This request did not come from the Replicator page."}');
        return send(200, 'application/json', JSON.stringify(await route(req)));
      }
      if (!['GET', 'HEAD'].includes(req.method)) return send(405, 'text/plain', 'Not allowed');
      const p = path.posix.normalize(decodeURIComponent(url.pathname)), file = p === '/' ? 'web/index.html' : /^\/(web|src\/(core|vision|sim))\/[\w./-]+\.(js|css|svg|html)$/.test(p) && !p.includes('..') ? p.slice(1) : null; if (!file) return send(404, 'text/plain', 'Not found');
      let data = await readFile(path.join(ROOT, file)); if (file === 'web/index.html') data = data.toString('utf8').replace('%KEY%', key); send(200, TYPES[path.extname(file)], data);
    } catch (e) { if (e.code === 'ENOENT') return send(404, 'text/plain', 'Not found'); const code = Number.isInteger(e.code) ? e.code : e instanceof URIError ? 400 : 500; if (!res.headersSent) send(code, 'application/json', JSON.stringify({ error: code === 500 ? 'Something went wrong on the local server.' : e.message })); }
  });
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const port = Number(process.env.PORT ?? 4181), s = createApp(); s.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Try: PORT=${port + 1} npm start` : e.message); process.exit(1); }); s.listen(port, '127.0.0.1', () => console.log(`Replicator is ready at http://127.0.0.1:${port}`)); }
