import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { CollisionWorld } from '../physics/CollisionWorld';
import type { Accent } from './accents';
import type { GeoSink, Paint } from './Baker';
import type { GardenPropDef, MapPropDef } from './MapTypes';

const WHITE: Paint = { c: 0xf5f7f8, r: 0.5 };
const BARK: Paint = { c: 0xa98f74, r: 0.95 };
const LEAVES: Paint[] = [0x5c9a3c, 0x4b8a3a, 0x73ad3f, 0x3f7a40].map((c) => ({ c, r: 0.75 }));

type Of<K> = Extract<GardenPropDef, { kind: K }>;
type P = [number, number, number];

/** Triangles that can be seen from both sides. */
function sheet(tris: P[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    pos.push(...a, ...b, ...c, ...a, ...c, ...b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Greenhouses: pitched glass roofs, palms and plants. */
export class GardenKit {
  constructor(
    private s: GeoSink,
    private world: CollisionWorld,
    private accent: Accent
  ) {}

  build(p: MapPropDef): boolean {
    switch (p.kind) {
      case 'palm':
        this.palm(p);
        return true;
      case 'plants':
        this.plants(p);
        return true;
      case 'gable':
        this.gable(p);
        return true;
      default:
        return false;
    }
  }

  /** Feathered leaf along +x that rises, then hangs. */
  private frond(len: number, wide: number, lift: number, droop: number, n = 11): THREE.BufferGeometry {
    const at = (t: number): P => [len * t * (1 - 0.18 * t * droop), len * (lift * t - droop * t * t), 0];
    const out: P[] = [];
    for (let i = 0; i < n; i++) {
      const [a, b] = [at(i / n), at((i + 1) / n)];
      out.push([a[0], a[1], -0.03], [a[0], a[1], 0.03], [b[0], b[1], 0]);
      if (!i) continue;
      const t = i / n;
      const w = wide * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) + 0.05;
      const mid: P = [a[0] + (b[0] - a[0]) * 0.8, a[1] + (b[1] - a[1]) * 0.8, 0];
      for (const e of [-1, 1]) out.push(a, mid, [a[0] + w * 0.75, a[1] - w * 0.32, e * w]);
    }
    return sheet(out);
  }

  private palm(p: Of<'palm'>): void {
    const r = new Rng(p.seed);
    const n = 7;
    const lean = r.range(0.25, 0.5);
    const dir = r.range(0, 6.28);
    const at = (t: number): P => [Math.cos(dir) * lean * t * t, p.height * t, Math.sin(dir) * lean * t * t];
    this.s.at(p.x, p.y, p.z, 0, () => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [at(i / n), at((i + 1) / n)];
        const k = 0.2 - 0.07 * (i / n);
        this.s.geo(
          BARK,
          new THREE.CylinderGeometry(k * 1.05, k * 0.92, p.height / n + 0.03, 9, 1, true),
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2,
          (a[2] + b[2]) / 2,
          { ry: i * 0.7 }
        );
      }
      const [x, y, z] = at(1);
      this.s.geo(LEAVES[2], new THREE.SphereGeometry(0.24, 10, 8), x, y, z);
      const m = 13;
      for (let i = 0; i < m; i++) {
        const low = i % 2;
        const g = this.frond(r.range(2.7, 3.3), 0.62, low ? 0.34 : 0.72, low ? 0.72 : 0.78);
        this.s.geo(LEAVES[i % 3], g, x, y, z, { ry: (i / m) * Math.PI * 2 + r.range(-0.12, 0.12) });
      }
    });
    this.world.addBox({
      minX: p.x - 0.2,
      maxX: p.x + 0.2,
      minY: p.y,
      maxY: p.y + p.height,
      minZ: p.z - 0.2,
      maxZ: p.z + 0.2,
      vaultable: false,
      surface: 'wood',
    });
  }

  private plants(p: Of<'plants'>): void {
    const r = new Rng(p.seed);
    const nx = Math.max(1, Math.round(p.w / 0.85));
    const nz = Math.max(1, Math.round(p.d / 0.85));
    const mark: Paint = { c: this.accent.main, r: 0.7 };
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const x = p.x + ((i + 0.5) / nx - 0.5) * p.w + r.range(-0.12, 0.12);
        const z = p.z + ((k + 0.5) / nz - 0.5) * p.d + r.range(-0.12, 0.12);
        const h = p.h * r.range(0.75, 1.1);
        const broad = r.next() < 0.55;
        const f = r.next() < 0.22 ? mark : r.pick(LEAVES);
        const n = broad ? 6 : 8;
        const turn = r.range(0, 6);
        for (let j = 0; j < n; j++) {
          const up = r.range(0.75, 1.15);
          const g = broad ? this.blade(h * up, h * 0.2) : this.frond(h * up, h * 0.24, 1.25, 0.8, 6);
          this.s.geo(f, g, x, p.y - 0.02, z, { ry: turn + (j / n) * Math.PI * 2, shadow: p.h > 0.6 });
        }
      }
  }
  /** Broad leaf with a fold in the middle. */
  private blade(len: number, w: number): THREE.BufferGeometry {
    const at = (t: number): P => [len * (0.12 + 0.62 * t * t), len * (1.05 * t - 0.42 * t * t), 0];
    const out: P[] = [];
    const n = 4;
    const half = (t: number) => w * Math.sin(Math.PI * Math.min(1, t * 0.94 + 0.06));
    for (let i = 0; i < n; i++) {
      const [t, u] = [i / n, (i + 1) / n];
      const [a, b] = [at(t), at(u)];
      for (const e of [-1, 1]) {
        const c: P = [a[0], a[1] + half(t) * 0.35, e * half(t)];
        const d: P = [b[0], b[1] + (i === n - 1 ? 0 : half(u) * 0.35), i === n - 1 ? 0 : e * half(u)];
        out.push(a, b, c);
        if (i < n - 1) out.push(b, d, c);
      }
    }
    return sheet(out);
  }

  private gable(p: Of<'gable'>): void {
    const { s } = this;
    const x = p.axis === 'x';
    const len = x ? p.maxX - p.minX : p.maxZ - p.minZ;
    const wide = x ? p.maxZ - p.minZ : p.maxX - p.minX;
    const cx = (p.minX + p.maxX) / 2;
    const cz = (p.minZ + p.maxZ) / 2;
    const a = Math.atan2(p.rise, wide / 2);
    const slope = Math.hypot(p.rise, wide / 2);
    // Inside, the ridge runs along the local z and the slopes fall to ±x
    s.at(cx, p.y, cz, x ? Math.PI / 2 : 0, () => {
      for (const e of [-1, 1]) {
        s.box('glass', (e * wide) / 4, p.rise / 2, 0, slope - 0.05, 0.04, len - 0.1, { rz: -e * a, shadow: false });
        for (let i = 0; i <= p.bays; i++) {
          const z = (i / p.bays - 0.5) * (len - 0.2);
          s.box(WHITE, (e * wide) / 4, p.rise / 2, z, slope, i % p.bays ? 0.14 : 0.24, i % p.bays ? 0.1 : 0.2, { rz: -e * a });
        }
        // Purlins half way up
        s.box(WHITE, (e * wide) / 4, p.rise / 2 + 0.01, 0, 0.09, 0.09, len - 0.3, { rz: -e * a });
      }
      s.box({ c: this.accent.main, r: 0.5, night: 0.12 }, 0, p.rise + 0.06, 0, 0.34, 0.26, len + 0.1, { bevel: 0.03 });
      // Glazed ends with uprights
      for (const e of [-1, 1]) {
        const z = e * (len / 2 - 0.1);
        s.box(WHITE, 0, 0.02, z, wide - 0.3, 0.13, 0.17);
        s.geo('glass', new THREE.ShapeGeometry(new THREE.Shape([v(-wide / 2, 0), v(wide / 2, 0), v(0, p.rise)])), 0, 0, z, {
          ry: e < 0 ? Math.PI : 0,
          shadow: false,
        });
        const n = Math.max(2, Math.round(wide / 3.4));
        for (let i = 1; i < n; i++) {
          const o = (i / n - 0.5) * wide;
          const h = p.rise * (1 - Math.abs(o) / (wide / 2));
          s.box(WHITE, o, h / 2, z, 0.1, h, 0.11);
        }
        // Tie across the frame
        s.box(WHITE, 0, p.rise * 0.5, z, wide * 0.5, 0.09, 0.09);
      }
      for (let i = 1; i < p.bays; i++) {
        const z = (i / p.bays - 0.5) * (len - 0.2);
        s.box(WHITE, 0, 0.06, z, wide - 0.3, 0.07, 0.07);
        s.box(WHITE, 0, p.rise / 2, z, 0.05, p.rise, 0.05);
      }
    });
    this.world.addBox({
      minX: p.minX,
      maxX: p.maxX,
      minY: p.y,
      maxY: p.y + p.rise + 8,
      minZ: p.minZ,
      maxZ: p.maxZ,
      vaultable: false,
      surface: 'glass',
      seeThrough: true,
    });
  }
}
const v = (x: number, y: number): THREE.Vector2 => new THREE.Vector2(x, y);
