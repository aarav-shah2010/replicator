// Minimal PNG writer for looking at test pictures. Node only.
import { deflateSync, crc32 } from 'node:zlib';
export function png({ w, h, data }) {
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) raw[y * (w * 3 + 1) + 1 + x * 3 + k] = data[(y * w + x) * 4 + k];
  const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export function sideBySide(...imgs) { const w = imgs.reduce((s, i) => s + i.w, 0), h = Math.max(...imgs.map((i) => i.h)), data = new Uint8ClampedArray(w * h * 4); let x = 0; for (const i of imgs) { for (let y = 0; y < i.h; y++) data.set(i.data.subarray(y * i.w * 4, (y + 1) * i.w * 4), (y * w + x) * 4); x += i.w; } return { w, h, data }; }
