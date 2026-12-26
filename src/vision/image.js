// Image primitives. A picture is { w, h, data } with RGBA bytes; a plane is { w, h, data } with one value per pixel.

export const plane = (w, h, T = Float32Array) => ({ w, h, data: new T(w * h) });

export function gray(img, out = plane(img.w, img.h)) {
  const s = img.data, d = out.data;
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = 0.299 * s[j] + 0.587 * s[j + 1] + 0.114 * s[j + 2];
  return out;
}

/** Sample `img` (RGBA) through H, which maps output pixels to input pixels. Outside the picture alpha is 0. */
export function warp(img, H, w, h, out = { w, h, data: new Uint8ClampedArray(w * h * 4) }) {
  const s = img.data, d = out.data, W = img.w, X = W - 1.001, Y = img.h - 1.001;
  let o = 0;
  for (let y = 0; y < h; y++) {
    let a = H[1] * y + H[2], b = H[4] * y + H[5], c = H[7] * y + H[8];
    for (let x = 0; x < w; x++, a += H[0], b += H[3], c += H[6], o += 4) {
      const u = a / c, v = b / c;
      if (!(u >= 0 && v >= 0 && u <= X && v <= Y)) { d[o] = d[o + 1] = d[o + 2] = d[o + 3] = 0; continue; }
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, i = (y0 * W + x0) * 4, j = i + W * 4;
      const p = (1 - fx) * (1 - fy), q = fx * (1 - fy), r = (1 - fx) * fy, t = fx * fy;
      d[o] = s[i] * p + s[i + 4] * q + s[j] * r + s[j + 4] * t;
      d[o + 1] = s[i + 1] * p + s[i + 5] * q + s[j + 1] * r + s[j + 5] * t;
      d[o + 2] = s[i + 2] * p + s[i + 6] * q + s[j + 2] * r + s[j + 6] * t;
      d[o + 3] = 255;
    }
  }
  return out;
}

/** Mean over a (2r+1) square, edges clamped to the picture. */
export function boxBlur(src, r, out = plane(src.w, src.h)) {
  const { w, h, data: s } = src, tmp = new Float32Array(w * h), d = out.data;
  for (let y = 0; y < h; y++) {
    let sum = 0; const o = y * w;
    for (let x = 0; x <= Math.min(r, w - 1); x++) sum += s[o + x];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = sum / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1);
      if (x + r + 1 < w) sum += s[o + x + r + 1];
      if (x - r >= 0) sum -= s[o + x - r];
    }
  }
  const col = new Float64Array(w);
  for (let y = 0; y <= Math.min(r, h - 1); y++) for (let x = 0; x < w; x++) col[x] += tmp[y * w + x];
  for (let y = 0; y < h; y++) {
    const n = Math.min(h - 1, y + r) - Math.max(0, y - r) + 1;
    for (let x = 0; x < w; x++) d[y * w + x] = col[x] / n;
    if (y + r + 1 < h) for (let x = 0; x < w; x++) col[x] += tmp[(y + r + 1) * w + x];
    if (y - r >= 0) for (let x = 0; x < w; x++) col[x] -= tmp[(y - r) * w + x];
  }
  return out;
}

/** Connected regions where mask is nonzero. eight: diagonal neighbours count. */
export function regions(mask, w, h, eight = true) {
  const labels = new Int32Array(w * h), list = [], stack = new Int32Array(w * h);
  for (let i = 0; i < mask.length; i++) {
    if (!mask[i] || labels[i]) continue;
    const id = list.length + 1, r = { id, area: 0, x0: w, y0: h, x1: -1, y1: -1, sx: 0, sy: 0 };
    let n = 0; stack[n++] = i; labels[i] = id;
    while (n) {
      const p = stack[--n], x = p % w, y = (p / w) | 0;
      r.area++; r.sx += x; r.sy += y;
      if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x; if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
      const L = x > 0, R = x < w - 1, U = y > 0, D = y < h - 1;
      const go = (q) => { if (mask[q] && !labels[q]) { labels[q] = id; stack[n++] = q; } };
      if (L) go(p - 1); if (R) go(p + 1); if (U) go(p - w); if (D) go(p + w);
      if (eight) { if (L && U) go(p - w - 1); if (R && U) go(p - w + 1); if (L && D) go(p + w - 1); if (R && D) go(p + w + 1); }
    }
    r.cx = r.sx / r.area; r.cy = r.sy / r.area; r.w = r.x1 - r.x0 + 1; r.h = r.y1 - r.y0 + 1;
    list.push(r);
  }
  return { labels, list };
}

/** Grow (r > 0) or shrink (r < 0) a mask by a square of that radius. */
export function morph(mask, w, h, r) {
  const grow = r > 0, k = Math.abs(r), a = new Uint8Array(w * h), b = new Uint8Array(w * h), hit = grow ? 1 : 0;
  const pass = (src, dst, n, step, lines, stride) => {
    for (let l = 0; l < lines; l++) {
      let last = -1e9; const o = l * stride;
      for (let i = 0; i < n; i++) { if ((src[o + i * step] ? 1 : 0) === hit) last = i; dst[o + i * step] = i - last <= k ? hit : 1 - hit; }
      last = 1e9;
      for (let i = n - 1; i >= 0; i--) { if ((src[o + i * step] ? 1 : 0) === hit) last = i; if (last - i <= k) dst[o + i * step] = hit; }
    }
  };
  pass(mask, a, w, 1, h, w); pass(a, b, h, w, w, 1);
  return b;
}

/** Distance to the nearest zero pixel (chamfer 3-4, in pixels). The outside of the picture does not count as zero. */
export function distance(mask, w, h) {
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? 1e6 : 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!d[i]) continue; let v = d[i];
    if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - w] + 3); if (x > 0) v = Math.min(v, d[i - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 4); }
    d[i] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (!d[i]) continue; let v = d[i];
    if (x < w - 1) v = Math.min(v, d[i + 1] + 3); if (y < h - 1) { v = Math.min(v, d[i + w] + 3); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 4); if (x > 0) v = Math.min(v, d[i + w - 1] + 4); }
    d[i] = v;
  }
  for (let i = 0; i < d.length; i++) d[i] /= 3;
  return d;
}
