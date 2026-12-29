import * as THREE from 'three';
import type { GeoSink, Paint } from './Baker';
import { span } from './helpers';
import type { MapBlockDef, MapRampDef, MaterialTag } from './MapTypes';

/** Oval with two long and two short straights. The middles of its four bends lie at ±ax, ±az. */
export interface Oval {
  ax: number;
  az: number;
  /** Radius of the bends at the foot and at the upper edge of the slope. */
  r0: number;
  r1: number;
  rise: number;
}
/** Width of the pieces of a bend, and how far they may be from the true slope in between. */
const WIDE = 1.1;
const TRUE = 0.015;
const SIDES = [-1, 1] as const;

/**
 * Banked track around an oval. Ramps lie along x or z, so each bend is a fan of flat pieces: along x beside the short
 * straights, along z beside the long ones, and they meet on the diagonal. Every piece is tilted the way the bend is there.
 */
export function bankedRamps(o: Oval, material: MaterialTag): MapRampDef[] {
  const { ax, az, r0, r1, rise } = o;
  const k = rise / (r1 - r0);
  const out: MapRampDef[] = [];
  /** Rises from `u0` to `u1` along the axis on side `s`, between `v0` and `v1` across. */
  const put = (axis: 'x' | 'z', s: -1 | 1, u: [number, number], v: [number, number], y: [number, number], across: number) => {
    const [from, to] = s < 0 ? [-u[1], -u[0]] : u;
    const [yStart, yEnd] = s < 0 ? [y[1], y[0]] : y;
    const [minX, maxX, minZ, maxZ] = axis === 'x' ? [from, to, ...v] : [...v, from, to];
    out.push({ minX, maxX, minZ, maxZ, yStart, yEnd, axis, material, visible: false, tilt: { across, top: rise } });
  };
  for (const s of SIDES) {
    put('x', s, [ax + r0, ax + r1], [-az, az], [0, rise], 0);
    put('z', s, [az + r0, az + r1], [-ax, ax], [0, rise], 0);
  }
  const end = r1 / Math.SQRT2;
  const strips = Math.ceil(end / WIDE);
  const w = end / strips;
  for (let i = 0; i < strips; i++) {
    const v = i * w;
    const mid = v + w / 2;
    const r = (u: number) => Math.hypot(u, mid);
    // The foot runs under the floor, the upper end into the floor around the track
    const lo = Math.max(v, Math.sqrt(Math.max(0, r0 * r0 - (v + w) ** 2)));
    const hi = Math.sqrt(r1 * r1 - mid * mid);
    const off = (k * (hi - lo) ** 2 * mid * mid) / (8 * r0 ** 3);
    const n = Math.max(1, Math.ceil(Math.sqrt(off / TRUE)));
    for (let j = 0; j < n; j++) {
      const [a, b] = [lo + ((hi - lo) * j) / n, lo + ((hi - lo) * (j + 1)) / n];
      const y: [number, number] = [k * (r(a) - r0), k * (r(b) - r0)];
      const across = (k * mid) / r((a + b) / 2);
      for (const s of SIDES)
        for (const t of SIDES) {
          const side = (m: number): [number, number] => (t < 0 ? [-m - v - w, -m - v] : [m + v, m + v + w]);
          put('x', s, [ax + a, ax + b], side(az), y, t * across);
          put('z', s, [az + a, az + b], side(ax), y, t * across);
        }
    }
  }
  return out;
}

/** Colliders of the floor around the upper edge of an oval, out to ±x and ±z. What one sees is a `surround`. */
export function crownBlocks(o: Oval, x: number, z: number, y0: number, y1: number, material: MaterialTag): MapBlockDef[] {
  const { ax, az, r1 } = o;
  const m = { visible: false, minimap: false };
  const end = r1 / Math.SQRT2;
  const out: MapBlockDef[] = [];
  const put = (x0: number, x1: number, z0: number, z1: number) => out.push(span(x0, x1, y0, y1, z0, z1, material, m));
  for (const s of SIDES) {
    const side = (a: number, b: number): [number, number] => (s < 0 ? [-b, -a] : [a, b]);
    put(...side(ax + r1, x), -az, az);
    put(-ax, ax, ...side(az + r1, z));
    for (const t of SIDES) {
      const over = (a: number, b: number): [number, number] => (t < 0 ? [-b, -a] : [a, b]);
      put(...side(ax + end, x), ...over(az + end, z));
      for (let v = 0; v < end - 1e-6;) {
        const far = v + 0.6;
        const w = Math.min(2, (0.34 * Math.sqrt(r1 * r1 - far * far)) / far, end - v);
        const u = Math.sqrt(r1 * r1 - (v + w / 2) ** 2);
        put(...side(ax + u, x), ...over(az + v, az + v + w));
        put(...side(ax + v, ax + v + w), ...over(az + u, z));
        v += w;
      }
    }
  }
  return out;
}

/** Smooth band around an oval, seen from above and inside. */
export function bandGeometry(o: Oval): THREE.BufferGeometry {
  const N = 24;
  const k = o.rise / (o.r1 - o.r0);
  const inv = 1 / Math.hypot(1, k);
  const ring: { cx: number; cz: number; c: number; s: number }[] = [];
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= N; i++) {
      const a = ((q + i / N) * Math.PI) / 2;
      ring.push({ cx: q === 0 || q === 3 ? o.ax : -o.ax, cz: q < 2 ? o.az : -o.az, c: Math.cos(a), s: Math.sin(a) });
    }
  const pos: number[] = [];
  const nor: number[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const put = (p: typeof a, r: number, y: number) => {
      pos.push(p.cx + p.c * r, y, p.cz + p.s * r);
      nor.push(-k * p.c * inv, inv, -k * p.s * inv);
    };
    for (const [p, up] of [
      [a, 0],
      [b, 0],
      [b, 1],
      [a, 0],
      [b, 1],
      [a, 1],
    ] as const)
      put(p, up ? o.r1 : o.r0, up ? o.rise : 0);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** Flat floor with an oval opening. */
export function surroundGeometry(o: { ax: number; az: number; r: number; w: number; d: number }): THREE.BufferGeometry {
  const [w, d] = [o.w / 2, o.d / 2];
  const shape = new THREE.Shape([new THREE.Vector2(-w, -d), new THREE.Vector2(w, -d), new THREE.Vector2(w, d), new THREE.Vector2(-w, d)]);
  const hole: THREE.Vector2[] = [];
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= 24; i++) {
      const a = ((q + i / 24) * Math.PI) / 2;
      hole.push(new THREE.Vector2((q === 0 || q === 3 ? o.ax : -o.ax) + Math.cos(a) * o.r, (q < 2 ? o.az : -o.az) + Math.sin(a) * o.r));
    }
  shape.holes.push(new THREE.Path(hole));
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** Track bike in the plane of the wall behind it: disc wheel, one gear, no brakes. */
export function bike(s: GeoSink, frame: Paint, dark: Paint, steel: Paint): void {
  const R = 0.34;
  const tube = (f: Paint, x0: number, y0: number, x1: number, y1: number, r: number, z = 0) =>
    s.geo(f, new THREE.CylinderGeometry(r, r, Math.hypot(x1 - x0, y1 - y0), 7), (x0 + x1) / 2, (y0 + y1) / 2, z, {
      rz: Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2,
    });
  for (const x of [-0.5, 0.5]) s.geo(dark, new THREE.TorusGeometry(R - 0.02, 0.02, 7, 26), x, R, 0);
  s.geo(frame, new THREE.CylinderGeometry(R - 0.03, R - 0.03, 0.026, 26), -0.5, R, 0, { rx: Math.PI / 2 });
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + (i * Math.PI * 2) / 3;
    tube(dark, 0.5, R, 0.5 + Math.cos(a) * (R - 0.03), R + Math.sin(a) * (R - 0.03), 0.018);
  }
  tube(frame, -0.08, 0.3, -0.22, 0.86, 0.02);
  tube(frame, -0.2, 0.8, 0.34, 0.84, 0.018);
  tube(frame, -0.08, 0.3, 0.36, 0.78, 0.024);
  for (const z of [-0.03, 0.03]) {
    tube(frame, -0.5, R, -0.08, 0.3, 0.011, z);
    tube(frame, -0.5, R, -0.2, 0.78, 0.01, z);
    tube(dark, 0.5, R, 0.36, 0.78, 0.013, z);
  }
  tube(dark, 0.36, 0.76, 0.33, 0.92, 0.02);
  s.box(dark, -0.24, 0.89, 0, 0.27, 0.04, 0.12, { bevel: 0.015 });
  s.box(dark, 0.37, 0.92, 0, 0.05, 0.035, 0.4, { bevel: 0.01 });
  for (const z of [-0.2, 0.2]) tube(dark, 0.37, 0.92, 0.5, 0.86, 0.015, z);
  s.geo(steel, new THREE.CylinderGeometry(0.09, 0.09, 0.012, 20), -0.08, 0.3, 0.05, { rx: Math.PI / 2 });
}
