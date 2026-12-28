/**
 * Clay for bodies: shapes are distance functions that melt into each other, and a net is laid over the result.
 * Everything is in metres, negative inside.
 */
export type Field = (x: number, y: number, z: number) => number;
export type V3 = [number, number, number];

const { min, max, abs, sqrt, floor } = Math;
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
export const step = (a: number, b: number, x: number): number => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Union with a soft seam of width k. */
export function melt(a: number, b: number, k: number): number {
  const h = max(k - abs(a - b), 0) / k;
  return min(a, b) - h * h * k * 0.25;
}
/** Takes b out of a, with a soft rim. */
export const carve = (a: number, b: number, k: number): number => -melt(-a, b, k);

export function ball(x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx): number {
  const a = (x - cx) / rx;
  const b = (y - cy) / ry;
  const c = (z - cz) / rz;
  const k = sqrt(a * a + b * b + c * c);
  if (k < 1e-4) return -min(rx, ry, rz);
  const u = a / rx;
  const v = b / ry;
  const w = c / rz;
  return (k * (k - 1)) / sqrt(u * u + v * v + w * w);
}
/** Limb from a to b with a radius at each end. */
export function limb(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb: number): number {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const px = x - a[0];
  const py = y - a[1];
  const pz = z - a[2];
  const t = min(1, max(0, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)));
  const qx = px - ux * t;
  const qy = py - uy * t;
  const qz = pz - uz * t;
  return sqrt(qx * qx + qy * qy + qz * qz) - mix(ra, rb, t);
}
export function block(
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  hx: number,
  hy: number,
  hz: number,
  r: number
): number {
  const a = abs(x - cx) - hx + r;
  const b = abs(y - cy) - hy + r;
  const c = abs(z - cz) - hz + r;
  const u = max(a, 0);
  const v = max(b, 0);
  const w = max(c, 0);
  return sqrt(u * u + v * v + w * w) + min(max(a, b, c), 0) - r;
}

const hash = (x: number, y: number, z: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x: number, y: number, z: number): number {
  const i = floor(x);
  const j = floor(y);
  const k = floor(z);
  const u = step(0, 1, x - i);
  const v = step(0, 1, y - j);
  const w = step(0, 1, z - k);
  const a = mix(mix(hash(i, j, k), hash(i + 1, j, k), u), mix(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v);
  const b = mix(mix(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), mix(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v);
  return mix(a, b, w);
}
/** Crests of cloth: soft ridges with wide valleys, from about -0.4 to 1. */
export const crease = (v: number): number => {
  const t = 1 - abs(v * 2 - 1);
  return t * t * 1.4 - 0.4;
};

export interface Net {
  pos: Float32Array;
  nor: Float32Array;
  idx: Uint32Array;
}

/** Lays a net of quads over the zero surface of `f`. Large empty parts of the box are skipped. */
export function cast(f: Field, lo: V3, hi: V3, cell: number): Net {
  const B = 4;
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell / B) * B + 1);
  const [nx, ny, nz] = n;
  const nxy = nx * ny;
  const d = new Float32Array(nxy * nz).fill(9);
  const [x0, y0, z0] = lo;
  // A block whose middle is far from the surface cannot hold a piece of it
  const reach = cell * B * 0.87 * 1.35 + cell;
  const seen = new Uint8Array(nxy * nz);
  for (let k = 0; k < nz - 1; k += B)
    for (let j = 0; j < ny - 1; j += B)
      for (let i = 0; i < nx - 1; i += B) {
        const h = B / 2;
        if (abs(f(x0 + (i + h) * cell, y0 + (j + h) * cell, z0 + (k + h) * cell)) > reach) continue;
        for (let c = k; c <= k + B; c++)
          for (let b = j; b <= j + B; b++)
            for (let a = i; a <= i + B; a++) {
              const o = a + b * nx + c * nxy;
              if (seen[o]) continue;
              seen[o] = 1;
              d[o] = f(x0 + a * cell, y0 + b * cell, z0 + c * cell);
            }
      }
  const at = new Int32Array(nxy * nz).fill(-1);
  const pos: number[] = [];
  const idx: number[] = [];
  const corner = [0, 1, nx, nx + 1, nxy, nxy + 1, nxy + nx, nxy + nx + 1];
  const EDGE = [0, 1, 0, 2, 1, 3, 2, 3, 4, 5, 4, 6, 5, 7, 6, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const o = i + j * nx + k * nxy;
        let mask = 0;
        let all = 1;
        for (let c = 0; c < 8; c++) {
          if (d[o + corner[c]] < 0) mask |= 1 << c;
          all &= seen[o + corner[c]];
        }
        if (!mask || mask === 255 || !all) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let m = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = EDGE[e];
          const b = EDGE[e + 1];
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const da = d[o + corner[a]];
          const t = da / (da - d[o + corner[b]]);
          sx += mix(a & 1, b & 1, t);
          sy += mix((a >> 1) & 1, (b >> 1) & 1, t);
          sz += mix(a >> 2, b >> 2, t);
          m++;
        }
        at[o] = pos.length / 3;
        pos.push(x0 + (i + sx / m) * cell, y0 + (j + sy / m) * cell, z0 + (k + sz / m) * cell);
        // One quad around every edge that leaves this corner through the surface
        const quad = (p: number, q: number, r: number, flip: boolean): void => {
          if (p < 0 || q < 0 || r < 0) return;
          const s = at[o];
          if (flip) idx.push(s, p, q, s, q, r);
          else idx.push(s, r, q, s, q, p);
        };
        const inside = (mask & 1) === 1;
        if (j && k && inside !== ((mask >> 1) & 1) > 0) quad(at[o - nx], at[o - nx - nxy], at[o - nxy], inside);
        if (i && k && inside !== ((mask >> 2) & 1) > 0) quad(at[o - nxy], at[o - 1 - nxy], at[o - 1], inside);
        if (i && j && inside !== ((mask >> 4) & 1) > 0) quad(at[o - 1], at[o - 1 - nx], at[o - nx], inside);
      }
  const P = Float32Array.from(pos);
  const N = new Float32Array(P.length);
  const e = cell * 0.45;
  for (let i = 0; i < P.length; i += 3) {
    // Pull the point onto the surface, then read the slope there
    for (let turn = 0; turn < 2; turn++) {
      const [x, y, z] = [P[i], P[i + 1], P[i + 2]];
      const gx = f(x + e, y, z) - f(x - e, y, z);
      const gy = f(x, y + e, z) - f(x, y - e, z);
      const gz = f(x, y, z + e) - f(x, y, z - e);
      const l = sqrt(gx * gx + gy * gy + gz * gz) || 1;
      if (turn) {
        N[i] = gx / l;
        N[i + 1] = gy / l;
        N[i + 2] = gz / l;
      } else {
        const s = max(-cell * 0.5, min(cell * 0.5, (f(x, y, z) * 2 * e) / l)) / l;
        P[i] -= gx * s;
        P[i + 1] -= gy * s;
        P[i + 2] -= gz * s;
      }
    }
  }
  return { pos: P, nor: N, idx: Uint32Array.from(idx) };
}
