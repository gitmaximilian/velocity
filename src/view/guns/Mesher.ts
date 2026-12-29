import * as THREE from 'three';
import type { Baker, Paint } from '../../maps/Baker';

/** Corner of an outline with an optional rounding. */
export type Pt = [u: number, v: number, round?: number];
type V2 = [number, number];
export type V3 = [number, number, number];

const lighter = new Map<Paint, Paint>();
const tmp = new THREE.Color();
const WHITE = new THREE.Color(0xffffff);
/** Cut edges are a touch lighter and smoother, as if the coating had worn there. */
function edgeOf(p: Paint): Paint {
  let e = lighter.get(p);
  if (!e) {
    tmp.setHex(p.c).lerp(WHITE, 0.07);
    e = { ...p, of: p.of ?? p, c: tmp.getHex(), r: (p.r ?? 0.7) * 0.78 };
    lighter.set(p, e);
  }
  return e;
}

function rounded(pts: readonly Pt[], all: number): V2[] {
  const out: V2[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const [x, y, own] = pts[i];
    const r = own ?? all;
    const a = pts[(i + n - 1) % n];
    const b = pts[(i + 1) % n];
    const la = Math.hypot(a[0] - x, a[1] - y);
    const lb = Math.hypot(b[0] - x, b[1] - y);
    const d = Math.min(r, la * 0.45, lb * 0.45);
    if (d < 0.0004) {
      out.push([x, y]);
      continue;
    }
    const s: V2 = [x + ((a[0] - x) / la) * d, y + ((a[1] - y) / la) * d];
    const e: V2 = [x + ((b[0] - x) / lb) * d, y + ((b[1] - y) / lb) * d];
    const k = d > 0.012 ? 5 : 3;
    for (let j = 0; j <= k; j++) {
      const t = j / k;
      const q = 1 - t;
      out.push([q * q * s[0] + 2 * q * t * x + t * t * e[0], q * q * s[1] + 2 * q * t * y + t * t * e[1]]);
    }
  }
  return out;
}
function area(p: V2[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [a, b] = p[i];
    const [c, d] = p[(i + 1) % p.length];
    s += a * d - c * b;
  }
  return s;
}

/** Collects triangles and hands them to the baker. */
class Tris {
  pos: number[] = [];
  nor: number[] = [];
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * na[0] + (uz * vx - ux * vz) * na[1] + (ux * vy - uy * vx) * na[2];
    if (d >= 0) {
      this.pos.push(...a, ...b, ...c);
      this.nor.push(...na, ...nb, ...nc);
    } else {
      this.pos.push(...a, ...c, ...b);
      this.nor.push(...na, ...nc, ...nb);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, na: V3, nb: V3 = na, nc: V3 = na, nd: V3 = na): void {
    this.tri(a, b, c, na, nb, nc);
    this.tri(a, c, d, na, nc, nd);
  }
  into(b: Baker, p: Paint): void {
    if (!this.pos.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    b.geo(p, g, 0, 0, 0);
  }
}

export interface PlateOptions {
  /** Width of the cut edge and how many steps it is rounded with. */
  bevel?: number;
  steps?: number;
  round?: number;
  holes?: Pt[][];
}

/** Flat part with an outline. `axis` x: the outline is the side view. `axis` f: the outline is the front view. */
export function plate(b: Baker, p: Paint, axis: 'x' | 'f', pts: readonly Pt[], w0: number, w1: number, o: PlateOptions = {}): void {
  const bev = Math.min(o.bevel ?? 0.0025, (w1 - w0) * 0.45);
  const steps = bev > 0 ? (o.steps ?? 1) : 0;
  const at = (q: V2, w: number): V3 => (axis === 'x' ? [w, q[1], -q[0]] : [q[0], q[1], -w]);
  const dir = (u: number, v: number, w: number): V3 => (axis === 'x' ? [w, v, -u] : [u, v, -w]);
  const loops = [rounded(pts, o.round ?? 0), ...(o.holes ?? []).map((h) => rounded(h, o.round ?? 0))];
  loops.forEach((l, i) => {
    if (area(l) > 0 !== (i === 0)) l.reverse();
  });
  const face = new Tris();
  const edge = new Tris();
  const caps: V2[][] = [];
  for (const l of loops) {
    const n = l.length;
    const nrm: V2[] = l.map(([x, y], i) => {
      const [c, d] = l[(i + 1) % n];
      const k = Math.hypot(c - x, d - y) || 1;
      return [(d - y) / k, -(c - x) / k];
    });
    const inset = (i: number, k: number): V2 => {
      const a = nrm[(i + n - 1) % n];
      const c = nrm[i];
      const m = Math.max(0.35, 1 + a[0] * c[0] + a[1] * c[1]);
      return [l[i][0] - ((a[0] + c[0]) / m) * k, l[i][1] - ((a[1] + c[1]) / m) * k];
    };
    const rings: V2[][] = [];
    for (let s = 0; s <= steps; s++) {
      const k = steps ? bev * (1 - Math.cos((s / steps) * (Math.PI / 2))) : 0;
      rings.push(k ? l.map((_, i) => inset(i, k)) : l);
    }
    caps.push(rings[steps]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const e = nrm[i];
      const soft = (q: V2): V2 => {
        if (q[0] * e[0] + q[1] * e[1] < 0.75) return e;
        const x = q[0] + e[0];
        const y = q[1] + e[1];
        const k = Math.hypot(x, y);
        return [x / k, y / k];
      };
      const na = soft(nrm[(i + n - 1) % n]);
      const nb = soft(nrm[j]);
      face.quad(
        at(l[i], w0 + bev),
        at(l[j], w0 + bev),
        at(l[j], w1 - bev),
        at(l[i], w1 - bev),
        dir(na[0], na[1], 0),
        dir(nb[0], nb[1], 0),
        dir(nb[0], nb[1], 0),
        dir(na[0], na[1], 0)
      );
      for (let s = 0; s < steps; s++)
        for (const side of [-1, 1]) {
          const t0 = ((steps === 1 ? 0.5 : s / steps) * Math.PI) / 2;
          const t1 = ((steps === 1 ? 0.5 : (s + 1) / steps) * Math.PI) / 2;
          const w = (k: number) => {
            const d = bev - bev * Math.sin((k / steps) * (Math.PI / 2));
            return side < 0 ? w0 + d : w1 - d;
          };
          const nn = (q: V2, t: number) => dir(q[0] * Math.cos(t), q[1] * Math.cos(t), side * Math.sin(t));
          edge.quad(
            at(rings[s][i], w(s)),
            at(rings[s][j], w(s)),
            at(rings[s + 1][j], w(s + 1)),
            at(rings[s + 1][i], w(s + 1)),
            nn(na, t0),
            nn(nb, t0),
            nn(nb, t1),
            nn(na, t1)
          );
        }
    }
  }
  const vec = caps.map((l) => l.map(([x, y]) => new THREE.Vector2(x, y)));
  const flat = caps.flat();
  for (const t of THREE.ShapeUtils.triangulateShape(vec[0], vec.slice(1)))
    for (const side of [-1, 1]) {
      const w = side < 0 ? w0 : w1;
      const n = dir(0, 0, side);
      face.tri(at(flat[t[0]], w), at(flat[t[1]], w), at(flat[t[2]], w), n, n, n);
    }
  face.into(b, p);
  edge.into(b, edgeOf(p));
}

/** Skin over closed rings of equal length. Smooth for hands and round parts, flat for cut metal. */
export function skin(b: Baker, p: Paint, rings: V3[][], smooth: boolean, caps = true): void {
  const t = new Tris();
  const n = rings[0].length;
  const mid = rings.map((r) => {
    const c: V3 = [0, 0, 0];
    for (const q of r) for (let k = 0; k < 3; k++) c[k] += q[k] / n;
    return c;
  });
  const faces: V3[][] = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const row: V3[] = [];
    for (let j = 0; j < n; j++) {
      const a = rings[i][j];
      const c = rings[i + 1][(j + 1) % n];
      const e = rings[i][(j + 1) % n];
      const f = rings[i + 1][j];
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const v = [f[0] - e[0], f[1] - e[1], f[2] - e[2]];
      const m: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const o = [0, 1, 2].map((k) => (a[k] + c[k] + e[k] + f[k]) / 4 - (mid[i][k] + mid[i + 1][k]) / 2);
      const l = (Math.hypot(...m) || 1) * (m[0] * o[0] + m[1] * o[1] + m[2] * o[2] < 0 ? -1 : 1);
      row.push([m[0] / l, m[1] / l, m[2] / l]);
    }
    faces.push(row);
  }
  const at = (i: number, j: number): V3 => {
    const s: V3 = [0, 0, 0];
    for (const di of [i - 1, i])
      for (const dj of [(j + n - 1) % n, j]) {
        const f = faces[di]?.[dj];
        if (f) for (let k = 0; k < 3; k++) s[k] += f[k];
      }
    const l = Math.hypot(...s) || 1;
    return [s[0] / l, s[1] / l, s[2] / l];
  };
  const nor = smooth ? rings.map((r, i) => r.map((_, j) => at(i, j))) : null;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n;
      const f = faces[i][j];
      if (nor) t.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], nor[i][j], nor[i][k], nor[i + 1][k], nor[i + 1][j]);
      else t.quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], f);
    }
  if (caps)
    for (const [r, i, o] of [
      [rings[0], 0, 1],
      [rings[rings.length - 1], rings.length - 1, rings.length - 2],
    ] as const) {
      const d: V3 = [mid[i][0] - mid[o][0], mid[i][1] - mid[o][1], mid[i][2] - mid[o][2]];
      const l = Math.hypot(...d) || 1;
      const m: V3 = [d[0] / l, d[1] / l, d[2] / l];
      for (let j = 1; j < n - 1; j++) t.tri(r[0], r[j], r[j + 1], m, m, m);
    }
  t.into(b, p);
}

/** Points of a rectangle with cut or rounded corners, around 0,0. */
export function cornered(w: number, h: number, c: number, steps: number): V2[] {
  const out: V2[] = [];
  const k = Math.min(c, w * 0.499, h * 0.499);
  for (const [sx, sy, a0] of [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ])
    for (let i = 0; i <= steps; i++) {
      const a = (a0 + i / steps) * (Math.PI / 2);
      out.push([sx * (w / 2 - k) + Math.cos(a) * k, sy * (h / 2 - k) + Math.sin(a) * k]);
    }
  return out;
}

/** Turned part around the bore axis. Points are distance and radius; going back inside makes a bore. */
export function turned(b: Baker, p: Paint, x: number, y: number, prof: readonly V2[], seg: number, caps = true): void {
  const t = new Tris();
  const cs = Array.from({ length: seg + 1 }, (_, i) => [Math.cos((i / seg) * Math.PI * 2), Math.sin((i / seg) * Math.PI * 2)]);
  const at = (i: number, f: number, r: number): V3 => [x + cs[i][0] * r, y + cs[i][1] * r, -f];
  for (let k = 0; k < prof.length - 1; k++) {
    const [f0, r0] = prof[k];
    const [f1, r1] = prof[k + 1];
    const l = Math.hypot(f1 - f0, r1 - r0) || 1;
    const nf = -(r1 - r0) / l;
    const nr = (f1 - f0) / l;
    for (let i = 0; i < seg; i++) {
      const a: V3 = [cs[i][0] * nr, cs[i][1] * nr, -nf];
      const c: V3 = [cs[i + 1][0] * nr, cs[i + 1][1] * nr, -nf];
      if (r0 < 1e-5) t.tri(at(i, f0, r0), at(i + 1, f1, r1), at(i, f1, r1), a, c, a);
      else if (r1 < 1e-5) t.tri(at(i, f0, r0), at(i + 1, f0, r0), at(i, f1, r1), a, c, a);
      else t.quad(at(i, f0, r0), at(i + 1, f0, r0), at(i + 1, f1, r1), at(i, f1, r1), a, c, c, a);
    }
  }
  for (const [[f, r], z] of [
    [prof[0], 1],
    [prof[prof.length - 1], -1],
  ] as const)
    if (caps && r > 1e-5)
      for (let i = 1; i < seg - 1; i++) t.tri(at(0, f, r), at(i, f, r), at(i + 1, f, r), [0, 0, z], [0, 0, z], [0, 0, z]);
  t.into(b, p);
}

/** Strokes on a 2 x 4 grid, enough for a model number. */
const GLYPHS: Record<string, V2[][]> = {
  C: [
    [
      [2, 3.5],
      [1.5, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 0.5],
      [0.5, 0],
      [1.5, 0],
      [2, 0.5],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 4],
      [1.4, 4],
      [2, 3.4],
      [2, 0.6],
      [1.4, 0],
      [0, 0],
    ],
  ],
  E: [
    [
      [2, 4],
      [0, 4],
      [0, 0],
      [2, 0],
    ],
    [
      [0, 2],
      [1.6, 2],
    ],
  ],
  I: [
    [
      [1, 0],
      [1, 4],
    ],
  ],
  O: [
    [
      [0, 0.5],
      [0, 3.5],
      [0.5, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 0.5],
      [1.5, 0],
      [0.5, 0],
      [0, 0.5],
    ],
  ],
  U: [
    [
      [0, 4],
      [0, 0.5],
      [0.5, 0],
      [1.5, 0],
      [2, 0.5],
      [2, 4],
    ],
  ],
  Y: [
    [
      [0, 4],
      [1, 2],
      [2, 4],
    ],
    [
      [1, 2],
      [1, 0],
    ],
  ],
  Z: [
    [
      [0, 4],
      [2, 4],
      [0, 0],
      [2, 0],
    ],
  ],
  '-': [
    [
      [0.3, 2],
      [1.7, 2],
    ],
  ],
  '0': [
    [
      [0, 0.5],
      [0, 3.5],
      [0.5, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 0.5],
      [1.5, 0],
      [0.5, 0],
      [0, 0.5],
    ],
  ],
  '1': [
    [
      [0.4, 3.3],
      [1.1, 4],
      [1.1, 0],
    ],
  ],
  '2': [
    [
      [0, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 2.5],
      [0, 0.6],
      [0, 0],
      [2, 0],
    ],
  ],
  '3': [
    [
      [0, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 2.5],
      [1.5, 2.1],
      [2, 1.6],
      [2, 0.5],
      [1.5, 0],
      [0, 0],
    ],
    [
      [0.6, 2.1],
      [1.5, 2.1],
    ],
  ],
  '4': [
    [
      [1.6, 0],
      [1.6, 4],
      [0, 1.2],
      [2.1, 1.2],
    ],
  ],
  '5': [
    [
      [2, 4],
      [0, 4],
      [0, 2.3],
      [1.5, 2.3],
      [2, 1.8],
      [2, 0.5],
      [1.5, 0],
      [0, 0],
    ],
  ],
  '6': [
    [
      [1.8, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 0.5],
      [0.5, 0],
      [1.5, 0],
      [2, 0.5],
      [2, 1.7],
      [1.5, 2.2],
      [0, 2.2],
    ],
  ],
  '7': [
    [
      [0, 4],
      [2, 4],
      [0.8, 0],
    ],
  ],
  '8': [
    [
      [0.5, 2.1],
      [0, 1.6],
      [0, 0.5],
      [0.5, 0],
      [1.5, 0],
      [2, 0.5],
      [2, 1.6],
      [1.5, 2.1],
      [2, 2.6],
      [2, 3.5],
      [1.5, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 2.6],
      [0.5, 2.1],
      [1.5, 2.1],
    ],
  ],
  '9': [
    [
      [0.2, 0],
      [1.5, 0],
      [2, 0.5],
      [2, 3.5],
      [1.5, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 2.3],
      [0.5, 1.8],
      [2, 1.8],
    ],
  ],
  A: [
    [
      [0, 0],
      [0, 3.2],
      [0.6, 4],
      [1.4, 4],
      [2, 3.2],
      [2, 0],
    ],
    [
      [0, 1.5],
      [2, 1.5],
    ],
  ],
  B: [
    [
      [0, 0],
      [0, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 2.6],
      [1.5, 2.1],
      [2, 1.6],
      [2, 0.5],
      [1.5, 0],
      [0, 0],
    ],
    [
      [0, 2.1],
      [1.5, 2.1],
    ],
  ],
  F: [
    [
      [0, 0],
      [0, 4],
      [2, 4],
    ],
    [
      [0, 2.1],
      [1.6, 2.1],
    ],
  ],
  G: [
    [
      [2, 3.4],
      [1.5, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 0.5],
      [0.5, 0],
      [1.5, 0],
      [2, 0.5],
      [2, 1.9],
      [1.1, 1.9],
    ],
  ],
  H: [
    [
      [0, 0],
      [0, 4],
    ],
    [
      [2, 0],
      [2, 4],
    ],
    [
      [0, 2.1],
      [2, 2.1],
    ],
  ],
  J: [
    [
      [1.8, 4],
      [1.8, 0.5],
      [1.3, 0],
      [0.4, 0],
      [0, 0.5],
      [0, 1.1],
    ],
  ],
  K: [
    [
      [0, 0],
      [0, 4],
    ],
    [
      [2, 4],
      [0, 1.8],
    ],
    [
      [0.7, 2.5],
      [2, 0],
    ],
  ],
  L: [
    [
      [0, 4],
      [0, 0],
      [1.8, 0],
    ],
  ],
  M: [
    [
      [0, 0],
      [0, 4],
      [1.1, 1.9],
      [2.2, 4],
      [2.2, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 4],
      [2, 0],
      [2, 4],
    ],
  ],
  P: [
    [
      [0, 0],
      [0, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 2.2],
      [1.5, 1.7],
      [0, 1.7],
    ],
  ],
  Q: [
    [
      [0, 0.5],
      [0, 3.5],
      [0.5, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 0.5],
      [1.5, 0],
      [0.5, 0],
      [0, 0.5],
    ],
    [
      [1.2, 1],
      [2.1, -0.2],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 4],
      [1.5, 4],
      [2, 3.5],
      [2, 2.4],
      [1.5, 1.9],
      [0, 1.9],
    ],
    [
      [1, 1.9],
      [2, 0],
    ],
  ],
  S: [
    [
      [2, 4],
      [0.5, 4],
      [0, 3.5],
      [0, 2.6],
      [0.5, 2.1],
      [1.5, 2.1],
      [2, 1.6],
      [2, 0.5],
      [1.5, 0],
      [0, 0],
    ],
  ],
  T: [
    [
      [0, 4],
      [2, 4],
    ],
    [
      [1, 4],
      [1, 0],
    ],
  ],
  V: [
    [
      [0, 4],
      [1, 0],
      [2, 4],
    ],
  ],
  W: [
    [
      [0, 4],
      [0.5, 0],
      [1.2, 2.6],
      [1.9, 0],
      [2.4, 4],
    ],
  ],
  X: [
    [
      [0, 0],
      [2, 4],
    ],
    [
      [0, 4],
      [2, 0],
    ],
  ],
};
/** Printed type on a side face. `side` 1 is the right side of the gun. */
export function print(b: Baker, p: Paint, text: string, side: 1 | -1, x: number, f: number, y: number, h: number): void {
  const t = new Tris();
  const u = h / 4;
  const w = u * 0.34;
  const width = text.length * 2.9 - 0.9;
  let cx = -width / 2;
  for (const ch of text) {
    for (const line of GLYPHS[ch] ?? [])
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, ay] = line[i];
        const [bx, by] = line[i + 1];
        const l = Math.hypot(bx - ax, by - ay);
        const dx = ((bx - ax) / l) * w;
        const dy = ((by - ay) / l) * w;
        const at = (px: number, py: number, k: number, s: number): V3 => [
          x * side,
          y + (py - 2) * u + dy * k + dx * s,
          -(f + side * ((px + cx) * u + dx * k - dy * s)),
        ];
        t.quad(at(ax, ay, -1, -1), at(bx, by, 1, -1), at(bx, by, 1, 1), at(ax, ay, -1, 1), [side, 0, 0]);
      }
    cx += 2.9;
  }
  t.into(b, p);
}
