import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { Surface } from '../core/types';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { Accent } from './accents';
import type { Fill, GeoSink, Paint } from './Baker';
import { paintOf } from './Dress';
import type { KeepPropDef, MapPropDef } from './MapTypes';

/** Old copper on the roofs, polished copper on everything small. */
const ROOF: Paint = { c: 0x5c897b, r: 0.52, m: 0.25 };
const SEAM: Paint = { c: 0x4b7367, r: 0.5, m: 0.3 };
const COPPER: Paint = { c: 0xb8714a, r: 0.32, m: 0.65 };
const BRONZE: Paint = { c: 0xb47a35, r: 0.3, m: 0.6, night: 0.16 };
const IRON: Paint = { c: 0x2a2f38, r: 0.5, m: 0.45 };
const SNOW: Paint = { c: 0xf6f9ff, r: 0.85 };
const PANE: Paint = { c: 0xf2b25c, r: 0.25, glow: 0.12, night: 1.7 };
const FLAME: Paint = { c: 0xffb661, r: 0.4, glow: 0.7, night: 5 };
const ICE: Paint = { c: 0xd5ecfa, r: 0.12, night: 0.1 };
const FLAT = { shadow: false };
const WHITE: Paint = { c: 0xf5f7f8, r: 0.7, night: 0.1 };
const STRAW: Paint = { c: 0xe9b968, r: 0.95 };
const LEAF: Paint = { c: 0x4c7d5a, r: 1 };

type Of<K> = Extract<KeepPropDef, { kind: K }>;
type P2 = readonly [number, number];
const shape = (p: readonly P2[]) => new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));
/** Every triangle gets its own light. */
function facets(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g;
  if (n !== g) g.dispose();
  n.computeVertexNormals();
  return n;
}
/** Shape pulled to a depth of `d`, centred on its plane. */
const solid = (s: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
/** Outline of an arch from its right foot over the top to its left one. Pointed if it is tall enough, else flat. */
function bow(w: number, rise: number, n = 10): P2[] {
  const h = w / 2;
  const right: P2[] = [];
  const r = (rise * rise + h * h) / w;
  const end = Math.asin(Math.min(1, rise / r));
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * (rise > h ? end : Math.PI / 2);
    right.push(rise > h ? [h - r + r * Math.cos(a), r * Math.sin(a)] : [h * Math.cos(a), rise * Math.sin(a)]);
  }
  right[n] = [0, rise];
  return [
    ...right,
    ...right
      .slice(0, n)
      .map(([x, y]): P2 => [-x, y])
      .reverse(),
  ];
}

/** Walls, roofs and furniture of the mountain keep. */
export class KeepKit {
  constructor(
    private s: GeoSink,
    private world: CollisionWorld,
    private accent: Accent
  ) {}

  build(p: MapPropDef): boolean {
    switch (p.kind) {
      case 'arch':
        this.arch(p);
        return true;
      case 'cloth':
        this.cloth(p);
        return true;
      case 'lancet':
        this.lancet(p);
        return true;
      case 'lantern':
        this.lantern(p);
        return true;
      case 'spire':
        this.spire(p);
        return true;
      case 'saddle':
        this.saddle(p);
        return true;
      case 'merlons':
        this.merlons(p);
        return true;
      case 'flight':
        this.flight(p);
        return true;
      case 'pier':
        this.pier(p);
        return true;
      case 'hay':
        this.hay(p);
        return true;
      case 'barrel':
        this.barrel(p);
        return true;
      case 'cask':
        this.cask(p);
        return true;
      case 'chandelier':
        this.chandelier(p);
        return true;
      case 'topiary':
        this.topiary(p);
        return true;
      case 'bell':
        this.bell(p);
        return true;
      case 'drift':
        this.s.geo('snow', new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(p.w / 2, p.h, p.d / 2), p.x, p.y, p.z);
        return true;
      case 'brazier':
        this.brazier(p);
        return true;
      case 'icicles':
        this.icicles(p);
        return true;
      case 'pew':
        this.pew(p);
        return true;
      case 'organ':
        this.organ(p);
        return true;
      case 'crag':
        this.crag(p);
        return true;
      default:
        return false;
    }
  }

  private block(x: number, z: number, w: number, d: number, y0: number, y1: number, vaultable: boolean, surface: Surface): void {
    this.world.addBox({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y0,
      maxY: y1,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      vaultable,
      surface,
    });
  }

  /** Fills the upper corners of an opening. `y` is its top, `t` the thickness of the wall. */
  private arch(p: Of<'arch'>): void {
    const { w, rise, t } = p;
    // A finger into the wall on all sides, in one plane with it
    const s = shape([[-w / 2 - 0.05, 0], [-w / 2 - 0.05, rise], [w / 2 + 0.05, rise], [w / 2 + 0.05, 0], ...bow(w, rise - 0.12, 8)]);
    this.s.at(p.x, p.y - rise, p.z, p.axis === 'x' ? 0 : Math.PI / 2, () => this.s.geo('ashlar', solid(s, t), 0, 0, 0));
    for (const e of [-1, 1]) {
      const o = e * (w / 2 - w * 0.04);
      const [ax, az] = p.axis === 'x' ? [o, 0] : [0, o];
      const [bw, bd] = p.axis === 'x' ? [w * 0.08, t - 0.03] : [t - 0.03, w * 0.08];
      this.block(p.x + ax, p.z + az, bw, bd, p.y - rise * 0.45, p.y, false, 'concrete');
    }
  }

  /** Banner with the sign of the keep: an owl's face. `y` is the rod. */
  private cloth(p: Of<'cloth'>): void {
    const { s } = this;
    const { w, h } = p;
    const red: Paint = { ...paintOf(p.c ?? 'main', this.accent), r: 0.88, night: 0.22 };
    s.at(p.x, p.y, p.z, p.yaw, () => {
      s.geo(COPPER, new THREE.CylinderGeometry(0.045, 0.045, w + 0.4, 6), 0, 0, 0.12, { rz: Math.PI / 2, shadow: false });
      for (const e of [-1, 1]) s.geo(COPPER, new THREE.SphereGeometry(0.085, 7, 5), e * (w / 2 + 0.2), 0, 0.12, FLAT);
      const cut = Math.min(w * 0.42, h * 0.2);
      const c = shape([
        [-w / 2, -h],
        [0, -h + cut],
        [w / 2, -h],
        [w / 2, 0.02],
        [-w / 2, 0.02],
      ]);
      s.geo(red, solid(c, 0.03), 0, 0, 0.12);
      const faces = p.both ? [1, -1] : [1];
      for (const f of faces)
        s.at(0, 0, 0.12, f > 0 ? 0 : Math.PI, () => {
          const r = w * 0.17;
          const y = -Math.min(h * 0.36, w * 0.95);
          for (const e of [-1, 1]) {
            s.geo(WHITE, new THREE.RingGeometry(r * 0.62, r, 18), e * r * 1.06, y, 0.022, { shadow: false });
            s.geo(WHITE, new THREE.CircleGeometry(r * 0.28, 9), e * r * 1.06, y, 0.022, { shadow: false });
            // Brows
            const brow = shape([
              [0, r * 0.72],
              [e * r * 2.25, r * 1.75],
              [e * r * 2.05, r * 1.18],
              [0, r * 0.3],
            ]);
            s.geo(WHITE, new THREE.ShapeGeometry(brow), 0, y + r * 0.34, 0.029, { shadow: false });
          }
          const beak = shape([
            [-r * 0.26, -r * 0.45],
            [0, -r * 1.35],
            [r * 0.26, -r * 0.45],
            [0, -r * 0.1],
          ]);
          s.geo(WHITE, new THREE.ShapeGeometry(beak), 0, y, 0.029, { shadow: false });
        });
    });
  }

  /** Pointed window with warm light behind it. `y` is the sill. */
  private lancet(p: Of<'lancet'>): void {
    const { s } = this;
    const { w, h } = p;
    const rise = Math.min(h * 0.5, w * 0.95);
    const line = (k: number): P2[] => [
      [-w / 2 - k, -k],
      [w / 2 + k, -k],
      ...bow(w + k * 2, rise + k * 1.2, 6).map(([x, y]): P2 => [x, y + h - rise]),
    ];
    s.at(p.x, p.y, p.z, p.yaw, () => {
      s.geo(PANE, new THREE.ShapeGeometry(shape(line(0.02))), 0, 0, 0.02, { shadow: false });
      const frame = shape(line(0.16));
      frame.holes.push(new THREE.Path(line(0).map(([x, y]) => new THREE.Vector2(x, y))));
      s.geo('ashlar', solid(frame, 0.16), 0, 0, 0.06, FLAT);
      s.box(IRON, 0, h / 2 - 0.02, 0.045, 0.06, h - 0.08, 0.05, FLAT);
      for (let y = 0.7; y < h - rise * 0.6; y += 0.7) s.box(IRON, 0, y, 0.04, w - 0.01, 0.045, 0.04, FLAT);
      s.box('ashlar', 0, -0.2, 0.12, w + 0.5, 0.14, 0.26, FLAT);
      s.box(SNOW, 0, -0.105, 0.13, w + 0.4, 0.06, 0.2, FLAT);
    });
  }

  /** Copper lantern, on an arm out of the wall or on a post. */
  private lantern(p: Of<'lantern'>): void {
    const { s } = this;
    s.at(p.x, p.y, p.z, p.yaw, () => {
      const top = p.post ?? 0;
      const z = p.post ? 0 : 0.42;
      if (p.post) {
        s.geo(IRON, new THREE.CylinderGeometry(0.07, 0.1, top, 10), 0, top / 2, 0);
        s.geo(IRON, new THREE.CylinderGeometry(0.16, 0.22, 0.3, 10), 0, 0.15, 0);
      } else {
        s.box(IRON, 0, 0.5, 0.03, 0.14, 0.4, 0.06, FLAT);
        s.box(IRON, 0, 0.6, z / 2 + 0.03, 0.05, 0.05, z);
        s.box(IRON, 0, 0.555, z, 0.03, 0.12, 0.03, FLAT);
      }
      s.box(COPPER, 0, top + 0.04, z, 0.34, 0.08, 0.34);
      s.box(FLAME, 0, top + 0.25, z, 0.21, 0.34, 0.21, { shadow: false });
      for (const a of [-1, 1]) for (const b of [-1, 1]) s.box(COPPER, a * 0.13, top + 0.25, z + b * 0.13, 0.035, 0.34, 0.035, FLAT);
      s.geo(COPPER, facets(new THREE.CylinderGeometry(0.05, 0.28, 0.16, 4)), 0, top + 0.5, z, { ry: Math.PI / 4 });
    });
    if (p.post) this.block(p.x, p.z, 0.3, 0.3, p.y, p.y + p.post + 0.4, false, 'metal');
  }

  /** Four-sided copper roof with a flared foot. `w` is the width at the eaves. */
  private spire(p: Of<'spire'>): void {
    const { s } = this;
    const q = Math.SQRT1_2;
    const foot = p.h * 0.16;
    const mid = p.w * 0.36;
    s.at(p.x, p.y, p.z, 0, () => {
      s.box(SEAM, 0, 0.09, 0, p.w, 0.18, p.w, { bevel: 0.03 });
      const cone = (f: Fill, a: number, b: number, h: number, y: number) =>
        s.geo(f, facets(new THREE.CylinderGeometry(b / q, a / q, h, 4, 1, true)), 0, y + h / 2, 0, { ry: Math.PI / 4 });
      cone(ROOF, p.w / 2 - 0.06, mid, foot, 0.18);
      cone(ROOF, mid, 0.05, p.h - foot, 0.18 + foot);
      // Snow stays where the roof is flat
      cone(SNOW, p.w / 2 - 0.16, mid + 0.12, foot * 0.8, 0.26);
      // Ribs along the four edges
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          const a = new THREE.Vector3(x * mid, 0.18 + foot, z * mid);
          const b = new THREE.Vector3(0, 0.18 + p.h, 0);
          const g = new THREE.CylinderGeometry(0.05, 0.1, a.distanceTo(b), 6);
          g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
          const m = a.add(b).multiplyScalar(0.5);
          s.geo(COPPER, g, m.x, m.y, m.z);
        }
      const k = Math.min(1, p.h / 8);
      s.geo(COPPER, new THREE.SphereGeometry(0.32 * k, 14, 10), 0, p.h + 0.3 * k, 0);
      s.geo(COPPER, new THREE.CylinderGeometry(0.015, 0.07 * k, 1.8 * k, 8), 0, p.h + 1.4 * k, 0);
    });
  }

  /** Pitched copper roof over a rectangle, with stone gables. */
  private saddle(p: Of<'saddle'>): void {
    const { s } = this;
    const x = p.axis === 'x';
    const len = x ? p.maxX - p.minX : p.maxZ - p.minZ;
    const half = (x ? p.maxZ - p.minZ : p.maxX - p.minX) / 2;
    const out = 0.5;
    const a = Math.atan2(p.h, half);
    const run = (half + out) / Math.cos(a);
    s.at((p.minX + p.maxX) / 2, p.y, (p.minZ + p.maxZ) / 2, x ? 0 : Math.PI / 2, () => {
      const g = shape([
        [-half + 0.02, 0],
        [half - 0.02, 0],
        [0, p.h - 0.03],
      ]);
      for (const e of [-1, 1]) s.geo('ashlar', solid(g, 0.6), e * (len / 2 - 0.32), 0, 0, { ry: Math.PI / 2 });
      for (const e of [-1, 1]) {
        const at = (along: number, up: number): [number, number] => [
          e * (along * Math.cos(a) + up * Math.sin(a)),
          p.h - along * Math.sin(a) + up * Math.cos(a),
        ];
        const put = (f: Fill, u: number, along: number, up: number, w: number, l: number, h: number) => {
          const [z, y] = at(along, up);
          s.box(f, u, y, z, w, h, l, { rx: e * a, bevel: 0.02 });
        };
        put(ROOF, 0, run / 2, 0.1, len + 0.7, run, 0.2);
        const n = Math.round(len / 1.5);
        for (let i = 0; i <= n; i++) put(SEAM, (i / n - 0.5) * (len + 0.5), run / 2 + 0.05, 0.22, 0.07, run - 0.2, 0.07);
        put(SNOW, 0, run - 0.62, 0.26, len + 0.56, 0.9, 0.16);
      }
      s.box(COPPER, 0, p.h + 0.24, 0, len + 0.76, 0.2, 0.34, { bevel: 0.05 });
    });
    // Shots end at the roof, and who lands on it slides off
    const { minX, maxX, minZ, maxZ, y } = p;
    const [mx, mz] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
    const side = (e: number) => ({ yStart: e < 0 ? y : y + p.h, yEnd: e < 0 ? y + p.h : y, axis: x ? ('z' as const) : ('x' as const) });
    for (const e of [-1, 1])
      this.world.addRamp({
        minX: x || e < 0 ? minX : mx,
        maxX: x || e > 0 ? maxX : mx,
        minZ: !x || e < 0 ? minZ : mz,
        maxZ: !x || e > 0 ? maxZ : mz,
        ...side(e),
        surface: 'metal',
      });
  }

  /** Teeth on top of a wall, with snow on them. */
  private merlons(p: Of<'merlons'>): void {
    const n = Math.max(1, Math.round((p.length + 1.1) / 2.4));
    const step = (p.length + 1.1) / n;
    const h = p.h ?? 1.05;
    const t = p.t ?? 0.9;
    const x = p.axis === 'x';
    for (let i = 0; i < n; i++) {
      const o = (i + 0.5) * step - (p.length + 1.1) / 2;
      const [px, pz] = x ? [p.x + o, p.z] : [p.x, p.z + o];
      const w = step - 1.1;
      this.s.box('ashlar', px, p.y + h / 2 - 0.03, pz, x ? w : t, h + 0.06, x ? t : w, { bevel: 0.03 });
      this.s.box(SNOW, px, p.y + h + 0.06, pz, x ? w - 0.08 : t - 0.08, 0.15, x ? t - 0.08 : w - 0.08, FLAT);
    }
  }

  /** Masonry below a ramp, so that it does not hang in the air. */
  private flight(p: Of<'flight'>): void {
    const x = p.axis === 'x';
    const run = x ? p.maxX - p.minX : p.maxZ - p.minZ;
    const wide = x ? p.maxZ - p.minZ : p.maxX - p.minX;
    const y0 = p.y ?? 0;
    const up = p.yEnd > p.yStart;
    const top = Math.max(p.yStart, p.yEnd) - y0;
    const k = top / run;
    const cut = 0.09 / k;
    // Drawn along x, rising to the right. Turned for the other ways
    const g = solid(
      shape([
        [-run / 2 + cut, 0],
        [run / 2 - 0.02, 0],
        [run / 2 - 0.02, top - 0.09],
      ]),
      // Its side covers the edge of the ramp up to the kerb
      wide + 0.016
    );
    const yaw = x ? (up ? 0 : Math.PI) : up ? -Math.PI / 2 : Math.PI / 2;
    this.s.at((p.minX + p.maxX) / 2, y0, (p.minZ + p.maxZ) / 2, yaw, () => this.s.geo('ashlar', g, 0, 0, 0));
    const n = 8;
    for (let i = 0; i < n; i++) {
      // Low enough that nobody finds a floor between it and the ramp
      const h = (i / n) * top - 1;
      if (h < 0.3) continue;
      const o = ((i + 0.5) / n - 0.5) * run * (up ? 1 : -1);
      const cx = (p.minX + p.maxX) / 2 + (x ? o : 0);
      const cz = (p.minZ + p.maxZ) / 2 + (x ? 0 : o);
      this.block(cx, cz, x ? run / n : wide, x ? wide : run / n, y0, y0 + h, false, 'concrete');
    }
  }

  /** Eight-sided stone pillar with a copper ring. */
  private pier(p: Of<'pier'>): void {
    const { s } = this;
    const put = (f: Fill, a: number, b: number, h: number, y: number) =>
      s.geo(f, facets(new THREE.CylinderGeometry(a, b, h, 8)), p.x, p.y + y, p.z, { ry: Math.PI / 8 });
    put('ashlar', p.r, p.r, p.h, p.h / 2);
    put('ashlar', p.r * 1.12, p.r * 1.42, 0.34, 0.17);
    put('ashlar', p.r * 1.6, p.r * 1.04, 0.5, p.h - 0.24);
    put(COPPER, p.r * 1.09, p.r * 1.09, 0.1, p.h - 0.62);
    this.block(p.x, p.z, p.r * 1.8, p.r * 1.8, p.y, p.y + p.h, false, 'concrete');
  }

  private hay(p: Of<'hay'>): void {
    const { s } = this;
    const rows = p.rows ?? 2;
    const band = paintOf('main', this.accent);
    s.at(p.x, p.y, p.z, p.axis === 'x' ? 0 : Math.PI / 2, () => {
      for (let r = 0; r < rows; r++) {
        const n = 3 - r;
        for (let i = 0; i < n; i++) {
          const x = (i - (n - 1) / 2) * 1.24;
          s.box(STRAW, x, 0.33 + r * 0.66, 0, 1.2, 0.65, 0.9, { bevel: 0.07 });
          for (const e of [-0.32, 0.32]) s.box(band, x + e, 0.33 + r * 0.66, 0, 0.05, 0.665, 0.915, FLAT);
        }
      }
    });
    for (let r = 0; r < rows; r++) {
      const w = (3 - r) * 1.24;
      this.block(p.x, p.z, p.axis === 'x' ? w : 0.9, p.axis === 'x' ? 0.9 : w, p.y + r * 0.66, p.y + (r + 1) * 0.66, true, 'grass');
    }
  }

  private barrel(p: Of<'barrel'>): void {
    const out = [
      [0, 0],
      [0.33, 0],
      [0.41, 0.3],
      [0.43, 0.52],
      [0.41, 0.75],
      [0.33, 1.05],
      [0, 1.05],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    this.s.geo({ c: 0x9a6a45, r: 0.75 }, new THREE.LatheGeometry(out, 16), p.x, p.y, p.z);
    for (const y of [0.24, 0.81]) this.s.geo(COPPER, new THREE.CylinderGeometry(0.427, 0.427, 0.07, 16), p.x, p.y + y, p.z);
    this.block(p.x, p.z, 0.78, 0.78, p.y, p.y + 1.05, true, 'wood');
  }

  private cask(p: Of<'cask'>): void {
    const { s } = this;
    const { r } = p;
    const l = r * 1.1;
    const out = [
      [0, -l + 0.09],
      [r * 0.8, -l + 0.09],
      [r * 0.82, -l],
      [r * 0.88, -l],
      [r * 0.98, -l * 0.4],
      [r, 0],
      [r * 0.98, l * 0.4],
      [r * 0.88, l],
      [r * 0.82, l],
      [r * 0.8, l - 0.09],
      [0, l - 0.09],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    s.at(p.x, p.y, p.z, p.yaw, () => {
      s.geo({ c: 0xa06c44, r: 0.7 }, new THREE.LatheGeometry(out, 24), 0, r + 0.22, 0, { rx: Math.PI / 2 });
      for (const [z, k] of [
        [-0.72, 0.945],
        [-0.3, 0.995],
        [0.3, 0.995],
        [0.72, 0.945],
      ])
        s.geo(COPPER, new THREE.CylinderGeometry(r * k + 0.015, r * k + 0.015, 0.1, 24), 0, r + 0.22, z * l, { rx: Math.PI / 2 });
      for (const z of [-0.6, 0.6]) s.box('timber', 0, 0.22, z * l, r * 1.7, 0.44, 0.3, { bevel: 0.03 });
      s.geo(COPPER, new THREE.CylinderGeometry(0.05, 0.05, 0.3, 10), 0, 0.62, l - 0.02, { rx: Math.PI / 2 });
    });
    const long = Math.abs(Math.cos(p.yaw)) > 0.5;
    this.block(p.x, p.z, long ? r * 1.8 : l * 2, long ? l * 2 : r * 1.8, p.y, p.y + r * 2 + 0.2, true, 'wood');
  }

  private chandelier(p: Of<'chandelier'>): void {
    const { s } = this;
    const y = p.y - p.drop;
    s.geo(IRON, new THREE.CylinderGeometry(0.025, 0.025, p.drop, 6), p.x, y + p.drop / 2, p.z);
    s.geo(COPPER, new THREE.TorusGeometry(p.r, 0.055, 8, 32), p.x, y, p.z, { rx: Math.PI / 2 });
    for (const a of [0, Math.PI / 2]) s.box(COPPER, p.x, y, p.z, p.r * 2, 0.05, 0.05, { ry: a });
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      const [x, z] = [p.x + Math.cos(a) * p.r, p.z + Math.sin(a) * p.r];
      s.geo(WHITE, new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), x, y + 0.13, z);
      s.geo(FLAME, new THREE.SphereGeometry(0.065, 8, 6).scale(1, 1.7, 1), x, y + 0.33, z, { shadow: false });
    }
  }

  /** Clipped cone of box in a stone tub. */
  private topiary(p: Of<'topiary'>): void {
    const { s } = this;
    s.box('ashlar', p.x, p.y + 0.27, p.z, 1, 0.54, 1, { bevel: 0.04 });
    s.box(COPPER, p.x, p.y + 0.5, p.z, 1.05, 0.07, 1.05, { bevel: 0.01 });
    const r = 0.46;
    s.geo(LEAF, facets(new THREE.CylinderGeometry(0.03, r, p.h, 10, 1)), p.x, p.y + 0.52 + p.h / 2, p.z);
    s.geo(SNOW, facets(new THREE.CylinderGeometry(0.03, r * 0.42, p.h * 0.36, 10, 1, true)), p.x, p.y + 0.6 + p.h * 0.82, p.z);
    this.block(p.x, p.z, 1, 1, p.y, p.y + 0.54 + p.h * 0.7, false, 'grass');
  }

  private brazier(p: Of<'brazier'>): void {
    const { s } = this;
    s.at(p.x, p.y, p.z, 0, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        s.geo(IRON, new THREE.CylinderGeometry(0.03, 0.04, 0.95, 6), Math.cos(a) * 0.24, 0.45, Math.sin(a) * 0.24, {
          rx: Math.sin(a) * -0.22,
          rz: Math.cos(a) * 0.22,
        });
      }
      s.geo(IRON, facets(new THREE.CylinderGeometry(0.44, 0.22, 0.34, 8)), 0, 1, 0);
      s.geo(COPPER, new THREE.TorusGeometry(0.43, 0.035, 6, 8), 0, 1.17, 0, { rx: Math.PI / 2 });
      // Tongues of fire, the middle one the tallest
      for (let i = 0; i < 6; i++) {
        const a = (i / 5) * Math.PI * 2;
        const r = i === 5 ? 0 : 0.2;
        const h = i === 5 ? 0.72 : 0.36 + (i % 2) * 0.14;
        s.geo(FLAME, facets(new THREE.ConeGeometry(i === 5 ? 0.17 : 0.12, h, 5)), Math.cos(a) * r, 1.14 + h / 2, Math.sin(a) * r, FLAT);
      }
    });
    this.block(p.x, p.z, 0.7, 0.7, p.y, p.y + 1.2, true, 'metal');
  }

  private icicles(p: Of<'icicles'>): void {
    const rng = new Rng(p.seed);
    for (let o = 0.1; o < p.length; o += rng.range(0.16, 0.5)) {
      const h = rng.range(0.14, 0.4) * (rng.next() < 0.25 ? 1.9 : 1);
      const u = o - p.length / 2;
      const [x, z] = p.axis === 'x' ? [u, 0] : [0, u];
      this.s.geo(ICE, new THREE.ConeGeometry(0.035 + h * 0.05, h, 5, 1, true), p.x + x, p.y - h / 2, p.z + z, {
        rx: Math.PI,
        shadow: false,
      });
    }
  }

  private pew(p: Of<'pew'>): void {
    const { s } = this;
    s.at(p.x, p.y, p.z, p.yaw, () => {
      s.box('timber', 0, 0.44, 0.04, p.w, 0.07, 0.42, { bevel: 0.015 });
      s.box('timber', 0, 0.74, -0.2, p.w, 0.5, 0.06, { rx: -0.1, bevel: 0.015 });
      for (const e of [-1, 1]) {
        s.box('timber', e * (p.w / 2 - 0.05), 0.48, -0.02, 0.09, 0.96, 0.52, { bevel: 0.02 });
        s.geo(COPPER, new THREE.SphereGeometry(0.06, 8, 6), e * (p.w / 2 - 0.05), 1.01, -0.2, FLAT);
      }
    });
    const x = Math.abs(Math.cos(p.yaw)) > 0.5;
    this.block(p.x, p.z, x ? p.w : 0.56, x ? 0.56 : p.w, p.y, p.y + 0.95, true, 'wood');
  }

  private organ(p: Of<'organ'>): void {
    const { s } = this;
    const { w, h } = p;
    s.at(p.x, p.y, p.z, p.yaw, () => {
      s.box('timber', 0, 0.75, 0, w, 1.5, 0.7, { bevel: 0.03 });
      s.box(paintOf('main', this.accent), 0, 1.54, 0.02, w + 0.12, 0.1, 0.8, { bevel: 0.02 });
      // Desk with two rows of keys
      s.box('timber', 0, 0.95, 0.45, 1.5, 0.12, 0.4, { bevel: 0.02 });
      for (const [i, y] of [1.03, 1.12].entries()) s.box(WHITE, 0, y, 0.5 - i * 0.12, 1.3, 0.03, 0.12, FLAT);
      // Pipes in three towers, both halves the same
      const n = 9;
      const step = w / (2 * n + 1);
      for (let i = -n; i <= n; i++) {
        const k = Math.abs(i);
        const tall = k <= 2 ? 1 - k * 0.07 : k >= 7 ? 0.78 - Math.abs(k - 8) * 0.08 : 0.62 - Math.abs(k - 4.5) * 0.06;
        const l = (h - 1.7) * tall;
        const r = step * 0.42;
        s.geo(COPPER, new THREE.CylinderGeometry(r, r, l, 10), i * step, 1.75 + l / 2, 0.08);
        s.geo(COPPER, new THREE.CylinderGeometry(r, r * 0.4, 0.18, 10), i * step, 1.67, 0.08, FLAT);
        s.box(IRON, i * step, 2.08, 0.08 + r, r * 1.1, 0.1, 0.02, FLAT);
      }
      for (const e of [-1, 1]) s.box('timber', e * (w / 2 + 0.03), h / 2 - 0.1, 0, 0.14, h - 0.2, 0.62, { bevel: 0.03 });
    });
    const x = Math.abs(Math.cos(p.yaw)) > 0.5;
    this.block(p.x, p.z, x ? w : 0.8, x ? 0.8 : w, p.y, p.y + h, false, 'wood');
  }

  /** What holds the bell. The bell itself, its wheel and the rope move, `drawBell` makes them for the view. `y` is the lip. */
  private bell(p: Of<'bell'>): void {
    const { s } = this;
    // The ceiling above it, lit from below after dark
    s.box({ c: 0xf0dcc0, r: 0.9, night: 0.42 }, p.x, p.top - 0.06, p.z, p.beam - 0.9, 0.1, p.beam - 0.9, { shadow: false });
    s.box('timber', p.x, yokeOf(p), p.z, 0.5, 0.52, p.beam, { bevel: 0.05 });
  }

  /** The rock the keep stands on: a ragged slope all the way down, snow where it is flat. */
  private crag(p: Of<'crag'>): void {
    const rng = new Rng(p.seed);
    const around = 120;
    const rows = 7;
    const point: THREE.Vector3[][] = [];
    for (let k = 0; k <= rows; k++) {
      const t = k / rows;
      const row: THREE.Vector3[] = [];
      for (let i = 0; i < around; i++) {
        const a = (i / around) * Math.PI * 2;
        // From a rectangle at the top to something round further down
        const c = Math.cos(a);
        const d = Math.sin(a);
        const m = Math.max(Math.abs(c), Math.abs(d));
        const box = [(c / m) * p.hx, (d / m) * p.hz];
        const wild = k ? rng.range(-1, 1) * (1.2 + k * 0.7) : 0;
        const out = k ? 1.6 + Math.pow(t, 1.5) * p.spread + wild + Math.sin(a * 7 + k) * 1.4 * t : 0;
        const e = [c * (p.hx + p.hz) * 0.62, d * (p.hx + p.hz) * 0.62];
        const mix = t * 0.6;
        row.push(
          new THREE.Vector3(
            box[0] * (1 - mix) + e[0] * mix + c * out,
            -0.3 - (k ? 0.5 + (k - 1 + rng.range(-0.25, 0.25)) * (p.depth / (rows - 1)) : 0),
            box[1] * (1 - mix) + e[1] * mix + d * out
          )
        );
      }
      point.push(row);
    }
    const snow: number[] = [];
    const rock: number[] = [];
    const n = new THREE.Vector3();
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let k = 0; k < rows; k++)
      for (let i = 0; i < around; i++) {
        const j = (i + 1) % around;
        const [a, b, c, d] = [point[k][i], point[k][j], point[k + 1][j], point[k + 1][i]];
        for (const t of [
          [a, b, c],
          [a, c, d],
        ]) {
          n.crossVectors(u.subVectors(t[1], t[0]), v.subVectors(t[2], t[0])).normalize();
          (n.y > 0.6 || k === 0 ? snow : rock).push(...t.flatMap((q) => [q.x, q.y, q.z]));
        }
      }
    for (const [f, list] of [
      ['snow', snow],
      ['rock', rock],
    ] as const) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      g.computeVertexNormals();
      this.s.geo(f, g, 0, 0, 0, { shadow: false });
    }
  }
}

export type BellProp = Of<'bell'>;
/** Height of the axis a bell swings around. */
export const yokeOf = (p: Pick<BellProp, 'y' | 'r'>): number => p.y + 1.72 * p.r + 0.2;
/** The parts of the bell that move: with its wheel around the yoke, the clapper around the same line, and the rope up and down. */
export function drawBell(part: 'bell' | 'clapper' | 'rope', s: GeoSink, p: BellProp, accent: Accent): void {
  const { r } = p;
  const yoke = yokeOf(p);
  const [rx, ry, rz] = p.rope;
  if (part === 'rope') {
    // Longer than it looks, its upper end stays behind the wheel when somebody pulls
    const len = yoke - ry;
    s.geo({ c: 0xe8dcc4, r: 0.95 }, new THREE.CylinderGeometry(0.035, 0.035, len, 8), rx, ry + len / 2, rz);
    s.geo(paintOf('main', accent), new THREE.CylinderGeometry(0.075, 0.09, 0.62, 12), rx, ry + 0.3, rz);
    s.geo(COPPER, new THREE.SphereGeometry(0.1, 12, 8), rx, ry - 0.03, rz);
    return;
  }
  // From here on around the yoke
  const y = p.y - yoke;
  if (part === 'clapper') {
    s.geo(IRON, new THREE.CylinderGeometry(0.05 * r, 0.07 * r, 1.2 * r, 10), 0, y + 0.65 * r, 0);
    s.geo(IRON, new THREE.SphereGeometry(0.17 * r, 16, 12), 0, y + 0.06 * r, 0);
    return;
  }
  const line = [
    [0.98, 0.02],
    [1, 0],
    [1.02, 0.08],
    [0.9, 0.3],
    [0.74, 0.62],
    [0.62, 1.05],
    [0.56, 1.42],
    [0.44, 1.6],
    [0.2, 1.7],
    [0, 1.72],
  ].map(([a, b]) => new THREE.Vector2(a * r, b * r));
  s.geo(BRONZE, new THREE.LatheGeometry(line, 36), 0, y, 0);
  // Seen from below: the inside
  const inner = line.slice(0, 8).map((v) => new THREE.Vector2(v.x * 0.9, v.y));
  s.geo({ ...BRONZE, c: 0x6d4a26 }, new THREE.LatheGeometry(inner.reverse(), 36), 0, y + 0.01, 0);
  for (const [h, k] of [
    [0.34, 0.9],
    [1.36, 0.585],
  ])
    s.geo(COPPER, new THREE.TorusGeometry(k * r, 0.035 * r, 8, 36), 0, y + h * r, 0, { rx: Math.PI / 2 });
  for (const e of [-1, 1]) s.box(IRON, 0, 0, e * r * 0.4, 0.56, 0.58, 0.12, { bevel: 0.02 });
  // Wheel at the end of the yoke, the rope runs over it
  const wheel = 0.75;
  s.geo(COPPER, new THREE.TorusGeometry(wheel, 0.06, 8, 32), 0, 0, rz - p.z);
  for (const a of [0, Math.PI / 2]) s.box(COPPER, 0, 0, rz - p.z, wheel * 2, 0.07, 0.07, { rz: a });
}
