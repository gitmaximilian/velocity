import * as THREE from 'three';
import type { CollisionWorld } from '../physics/CollisionWorld';
import type { Accent } from './accents';
import type { GeoSink, Paint } from './Baker';
import { paintOf } from './Dress';
import type { HydroPropDef, MapPropDef } from './MapTypes';

const WHITE: Paint = { c: 0xf5f7f8, r: 0.5 };
const STEEL: Paint = { c: 0xc3cbd1, r: 0.32, m: 0.6 };
const DARK: Paint = { c: 0x26313c, r: 0.5, m: 0.2 };
const FOAM: Paint = { c: 0xf4fbfb, r: 0.4 };
const LAMP: Paint = { c: 0xf2f8ff, glow: 0.8, night: 2.6 };

type Of<K> = Extract<HydroPropDef, { kind: K }>;

/** Dam and power station: spillways, generators and pipes. */
export class HydroKit {
  constructor(
    private s: GeoSink,
    private world: CollisionWorld,
    private accent: Accent
  ) {}

  build(p: MapPropDef): boolean {
    switch (p.kind) {
      case 'chute':
        this.chute(p);
        return true;
      case 'turbine':
        this.turbine(p);
        return true;
      case 'culvert':
        this.culvert(p);
        return true;
      default:
        return false;
    }
  }
  private solid(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, vaultable = false): void {
    this.world.addBox({ minX: x0, maxX: x1, minY: y0, maxY: y1, minZ: z0, maxZ: z1, vaultable, surface: 'concrete' });
  }

  private chute(p: Of<'chute'>): void {
    const { s } = this;
    const run = p.maxZ - p.minZ;
    const k = p.y / run;
    const at = (z: number) => (p.maxZ - z) * k;
    // Solid below, in steps that stay under the slope
    const n = Math.ceil((p.maxZ - p.solidFrom) / 1.5);
    for (let i = 0; i < n; i++) {
      const [a, b] = [p.solidFrom + (i / n) * (p.maxZ - p.solidFrom), p.solidFrom + ((i + 1) / n) * (p.maxZ - p.solidFrom)];
      if (at(b) > 0.6) this.solid(p.minX, p.maxX, 0, at(b) - 0.34, a, b);
    }
    // Sides, seen where nothing stands next to it
    for (const e of [-1, 1]) {
      const len = p.maxZ - p.solidFrom;
      const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(len, 0), new THREE.Vector2(0, at(p.solidFrom) - 0.02)]);
      const g = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false });
      // The shape runs along +x and becomes one that runs along +z
      g.rotateY(-Math.PI / 2);
      s.geo('arch_white', g, e < 0 ? p.minX + 0.22 : p.maxX - 0.02, 0, p.solidFrom);
    }
    if (!p.water) return;
    const a = Math.atan2(p.y, run);
    const len = Math.hypot(p.y, run);
    const { main, light } = this.accent;
    const mix = (t: number) => new THREE.Color(light).lerp(new THREE.Color(main), t).getHex();
    const wide = p.maxX - p.minX - 0.5;
    const cx = (p.minX + p.maxX) / 2;
    /** Strip that lies on the slope, `along` from the middle downhill. */
    const strip = (f: Paint, x: number, along: number, w: number, l: number, up: number) =>
      s.box(
        f,
        x,
        p.y / 2 - along * Math.sin(a) + up * Math.cos(a),
        (p.minZ + p.maxZ) / 2 + along * Math.cos(a) + up * Math.sin(a),
        w,
        0.02,
        l,
        { rx: a, shadow: false }
      );
    const m = Math.round(wide / 1.3);
    for (let i = 0; i < m; i++) {
      const x = cx + ((i + 0.5) / m - 0.5) * wide;
      strip({ c: mix(i % 2 ? 0.42 : 0.6), r: 0.12, m: 0.1, night: 0.06 }, x, 0, wide / m, len - 0.1, 0);
      // Streaks of foam, set against each other
      for (let j = 0; j < 3; j++) {
        const l = 1.6 + ((i * 7 + j * 5) % 4) * 0.7;
        strip(FOAM, x + (((i * 3 + j) % 5) - 2) * 0.13, ((j + ((i * 3) % 4) / 4 + 0.15) / 3 - 0.5) * (len - 4), 0.09, l, 0.005);
      }
    }
  }

  private turbine(p: Of<'turbine'>): void {
    const { s } = this;
    const main = paintOf('main', this.accent);
    const deep = paintOf('deep', this.accent);
    const tube = (f: Paint, r: number, y0: number, y1: number, top = r) =>
      s.geo(f, new THREE.CylinderGeometry(top, r, y1 - y0, 40), 0, (y0 + y1) / 2, 0);
    s.at(p.x, p.y, p.z, 0, () => {
      s.box('arch_white', 0, 0.45, 0, 7, 0.9, 7, { bevel: 0.05 });
      s.box(main, 0, 0.8, 0, 7.05, 0.1, 7.05, { bevel: 0.02 });
      s.box(DARK, 0, 0.08, 0, 7.04, 0.14, 7.04, { bevel: 0.02 });
      tube(DARK, 2.5, 0.88, 1.06);
      tube(WHITE, 2.3, 1, 2.5);
      tube(main, 2.36, 1.55, 1.95);
      tube(DARK, 2.42, 2.46, 2.6);
      tube(WHITE, 2.36, 2.58, 2.7);
      // Cooling fins around the drum
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        s.box(STEEL, Math.cos(a) * 2.34, 1.75, Math.sin(a) * 2.34, 0.2, 1.3, 0.07, { ry: -a });
      }
      tube(deep, 0.9, 2.68, 3.1, 0.62);
      tube(STEEL, 0.34, 3, p.top);
      tube(LAMP, 0.4, 4, 4.12);
      tube(LAMP, 0.4, 6.2, 6.32);
      tube(main, 0.62, p.top - 0.3, p.top - 0.02);
    });
    this.solid(p.x - 3.5, p.x + 3.5, p.y, p.y + 0.9, p.z - 3.5, p.z + 3.5, true);
    this.solid(p.x - 2, p.x + 2, p.y + 0.9, p.y + 2.7, p.z - 2, p.z + 2, true);
    this.solid(p.x - 0.4, p.x + 0.4, p.y + 2.7, p.y + p.top, p.z - 0.4, p.z + 0.4);
  }

  private culvert(p: Of<'culvert'>): void {
    const { s } = this;
    const R = 1.95;
    const r = 1.65;
    const y = 1.45;
    const x = p.axis === 'x';
    const n = Math.max(1, Math.round(p.length / 2.4));
    const ring = (out: number, len: number, inner = r) => {
      const g = new THREE.Shape().absarc(0, 0, out, 0, Math.PI * 2, false) as THREE.Shape;
      g.holes.push(new THREE.Path().absarc(0, 0, inner, 0, Math.PI * 2, true) as THREE.Path);
      return new THREE.ExtrudeGeometry(g, { depth: len, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, -len / 2);
    };
    s.at(p.x, p.y, p.z, x ? Math.PI / 2 : 0, () => {
      const l = p.length / n;
      for (let i = 0; i < n; i++) s.geo('arch_white', ring(R, l - 0.24), 0, y, (i + 0.5) * l - p.length / 2);
      for (let i = 0; i <= n; i++) {
        const z = (i / n - 0.5) * (p.length - 0.24);
        s.geo(i % n ? DARK : paintOf('main', this.accent), ring(R + 0.09, 0.26, r - 0.02), 0, y, z);
      }
      // Level floor inside
      s.box('steel', 0, 0.06, 0, 2.3, 0.12, p.length - 0.1);
      s.box(LAMP, 0, y + r - 0.06, 0, 0.12, 0.05, p.length * 0.8, { shadow: false });
    });
    const h = p.length / 2;
    const at = (a0: number, a1: number, y0: number, y1: number) =>
      x
        ? this.solid(p.x - h, p.x + h, p.y + y0, p.y + y1, p.z + a0, p.z + a1)
        : this.solid(p.x + a0, p.x + a1, p.y + y0, p.y + y1, p.z - h, p.z + h);
    for (const e of [-1, 1]) at(Math.min(e * 1.45, e * R), Math.max(e * 1.45, e * R), 0, y * 2 + 0.2);
    at(-1.45, 1.45, 2.75, y + R);
    at(-1.15, 1.15, 0, 0.12);
  }
}
