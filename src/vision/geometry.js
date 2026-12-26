// Plane geometry. A homography is a row-major Float64Array(9). Points are [x, y].

export const apply = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };

export function multiply(A, B) {
  const C = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  return normalise(C);
}
export function normalise(H) { const s = Math.abs(H[8]) > 1e-12 ? H[8] : 1; return Float64Array.from(H, (v) => v / s); }
export function invert(H) {
  const [a, b, c, d, e, f, g, h, i] = H, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-14) return null;
  return normalise([A / det, (c * h - b * i) / det, (b * f - c * e) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * e - b * d) / det]);
}
export const scaling = (s) => Float64Array.of(s, 0, 0, 0, s, 0, 0, 0, 1);

/** Solve M x = v in place by elimination with pivoting; returns null when singular. */
export function solve(M, v, n) {
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r * n + c]) > Math.abs(M[p * n + c])) p = r;
    if (Math.abs(M[p * n + c]) < 1e-12) return null;
    if (p !== c) { for (let k = 0; k < n; k++) { const t = M[c * n + k]; M[c * n + k] = M[p * n + k]; M[p * n + k] = t; } const t = v[c]; v[c] = v[p]; v[p] = t; }
    for (let r = c + 1; r < n; r++) { const f = M[r * n + c] / M[c * n + c]; if (f) { for (let k = c; k < n; k++) M[r * n + k] -= f * M[c * n + k]; v[r] -= f * v[c]; } }
  }
  for (let r = n - 1; r >= 0; r--) { for (let k = r + 1; k < n; k++) v[r] -= M[r * n + k] * v[k]; v[r] /= M[r * n + r]; }
  return v;
}

export function fromCorners(src, dst) {
  const M = new Float64Array(64), v = new Float64Array(8);
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, w] = dst[i];
    M.set([x, y, 1, 0, 0, 0, -u * x, -u * y], i * 16); v[i * 2] = u;
    M.set([0, 0, 0, x, y, 1, -w * x, -w * y], i * 16 + 8); v[i * 2 + 1] = w;
  }
  const h = solve(M, v, 8);
  return h && Float64Array.of(...h, 1);
}

/**
 * Robustly fit the small homography that explains how things moved, from two kinds of evidence:
 *   points { x, y, u, v, w }          a feature at (x, y) is now at (u, v)
 *   edges  { x, y, nx, ny, d, w }     the border near (x, y) moved by d along its normal; sideways is unknown
 * Coordinates should be of order 1 to keep the system well conditioned.
 */
export function fitMotion(points, edges, sigma, iterations = 12) {
  const h = new Float64Array(8); h[0] = 1; h[4] = 1;
  let weight = 0;
  for (let it = 0; it < iterations; it++) {
    const M = new Float64Array(64), v = new Float64Array(8), J = new Float64Array(8), s = sigma * Math.max(1, 6 - it);
    weight = 0;
    const add = (r, w0) => { // Tukey weights: far outliers (a hand over a feature) count for nothing
      const q = r / (3 * s); if (Math.abs(q) >= 1) return;
      const w = w0 * (1 - q * q) ** 2; weight += w;
      for (let a = 0; a < 8; a++) { v[a] += w * J[a] * r; for (let b = 0; b < 8; b++) M[a * 8 + b] += w * J[a] * J[b]; }
    };
    const jac = (x, y, nx, ny, W, U, V) => { const g = -(nx * U + ny * V) / W; J[0] = (nx * x) / W; J[1] = (nx * y) / W; J[2] = nx / W; J[3] = (ny * x) / W; J[4] = (ny * y) / W; J[5] = ny / W; J[6] = g * x; J[7] = g * y; };
    for (const p of points) {
      const W = h[6] * p.x + h[7] * p.y + 1, U = (h[0] * p.x + h[1] * p.y + h[2]) / W, V = (h[3] * p.x + h[4] * p.y + h[5]) / W;
      jac(p.x, p.y, 1, 0, W, U, V); add(p.u - U, p.w); jac(p.x, p.y, 0, 1, W, U, V); add(p.v - V, p.w);
    }
    for (const e of edges) {
      const W = h[6] * e.x + h[7] * e.y + 1, U = (h[0] * e.x + h[1] * e.y + h[2]) / W, V = (h[3] * e.x + h[4] * e.y + h[5]) / W;
      jac(e.x, e.y, e.nx, e.ny, W, U, V); add(e.d - ((U - e.x) * e.nx + (V - e.y) * e.ny), e.w);
    }
    // Gentle pull towards "nothing moved", stronger on perspective terms, so sparse evidence cannot run wild.
    for (let a = 0; a < 8; a++) { const k = a >= 6 ? 0.2 : 0.002; M[a * 8 + a] += k; v[a] += k * ((a === 0 || a === 4 ? 1 : 0) - h[a]); }
    const d = solve(M, v, 8);
    if (!d) return null;
    let big = 0; for (let a = 0; a < 8; a++) { h[a] += d[a]; big = Math.max(big, Math.abs(d[a])); }
    if (it > 6 && big < 1e-7) break;
  }
  return { H: Float64Array.of(...h, 1), weight };
}

/**
 * Width over height of a flat rectangle seen as `c` (tl, tr, br, bl), assuming the lens points at (cx, cy).
 * The focal length is recovered when the view allows it; otherwise a typical webcam lens is assumed.
 */
export function aspectOf(c, cx, cy) {
  const [m1, m2, m4, m3] = c.map(([x, y]) => [x - cx, y - cy, 1]);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(cross(m1, m4), m3) / dot(cross(m2, m4), m3), k3 = dot(cross(m1, m4), m2) / dot(cross(m3, m4), m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]), usual = cx * 1.6;
  const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
  // Both sides must converge clearly for the focal length to mean anything.
  const clear = Math.min(Math.abs(n2[2]), Math.abs(n3[2])) > 0.08 && f2 > (usual * 0.55) ** 2 && f2 < (usual * 2.2) ** 2, f = clear ? Math.sqrt(f2) : usual;
  const len = (n) => Math.sqrt((n[0] * n[0] + n[1] * n[1]) / (f * f) + n[2] * n[2]);
  return { aspect: len(n2) / len(n3), focal: f, sure: clear };
}

/** Where the camera stands in paper mm (z up off the page), from H (paper mm -> picture px). */
export function cameraAt(H, w, h, focal) {
  const K = (c) => [(H[c] - (w / 2) * H[6 + c]) / focal, (H[3 + c] - (h / 2) * H[6 + c]) / focal, H[6 + c]], a = K(0), b = K(1), t = K(2);
  const s = (Math.hypot(...a) + Math.hypot(...b)) / 2, r1 = a.map((v) => v / s), r2 = b.map((v) => v / s), T = t.map((v) => v / s);
  const r3 = [r1[1] * r2[2] - r1[2] * r2[1], r1[2] * r2[0] - r1[0] * r2[2], r1[0] * r2[1] - r1[1] * r2[0]], d = (r) => -(r[0] * T[0] + r[1] * T[1] + r[2] * T[2]);
  return [d(r1), d(r2), Math.abs(d(r3))];
}
/** A thing seen over paper point p is really at height z: where does it stand? */
export const drop = (p, C, z) => [p[0] - ((p[0] - C[0]) * z) / C[2], p[1] - ((p[1] - C[1]) * z) / C[2]];
