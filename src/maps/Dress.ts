import * as THREE from 'three';
import type { Accent } from './accents';
import { FLARE, type Fill, type GeoSink, type Paint } from './Baker';
import { bandGeometry, bike, surroundGeometry } from './oval';
import type { DressDef, MapBlockDef, MaterialTag, RouteRamp, Tone } from './MapTypes';

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const GLASS: Paint = { c: 0x5d8aa8, r: 0.07, m: 0.45 };

export function paintOf(t: Tone, a: Accent): Paint {
  switch (t) {
    case 'main':
      return { c: a.main, r: 0.55, night: 0.12 };
    case 'deep':
      return { c: a.deep, r: 0.55 };
    case 'light':
      return { c: a.light, r: 0.6 };
    case 'white':
      return { c: 0xf5f7f8, r: 0.55 };
    case 'grey':
      return { c: 0xb4bfc7, r: 0.6 };
    case 'dark':
      return { c: 0x26313c, r: 0.55 };
    case 'steel':
      return { c: 0xc3cbd1, r: 0.32, m: 0.6 };
    case 'lamp':
      return { c: 0xf2f8ff, glow: 0.7, night: 2.4 };
    case 'route':
      return FLARE;
  }
}
/** Letters that stay readable on a painted ground. */
export const inkOn = (c: number): string => {
  const l = ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
  return l > 150 ? '#14202b' : '#f5f7f8';
};

/** Slanted block, centred, facing +z. */
function slab(w: number, h: number, skew: number): THREE.BufferGeometry {
  const s = (skew * h) / 2;
  return flatShape([
    [-w / 2 - s, -h / 2],
    [w / 2 - s, -h / 2],
    [w / 2 + s, h / 2],
    [-w / 2 + s, h / 2],
  ]);
}
/** Arrow head of height `h`, pointing to +x. */
export const chevron = (h: number): THREE.BufferGeometry =>
  flatShape([
    [-h * 0.36, -h / 2],
    [-h * 0.06, -h / 2],
    [h * 0.32, 0],
    [-h * 0.06, h / 2],
    [-h * 0.36, h / 2],
    [h * 0.02, 0],
  ]);
const flatShape = (p: [number, number][]) => new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y))));
const FLAT = { shadow: false };
const TONES = new Set<string>(['main', 'deep', 'light', 'white', 'grey', 'dark', 'steel', 'route', 'lamp'] satisfies Tone[]);

/** Draws the detail that has no influence on the game. */
export class Dress {
  constructor(
    private s: GeoSink,
    private a: Accent
  ) {}
  private tone(t: Tone): Paint {
    return paintOf(t, this.a);
  }

  /** Foot, coping and orange edges of a block. */
  block(b: MapBlockDef): void {
    const { s } = this;
    const top = b.y + b.h / 2;
    const ring = (f: Fill, y: number, h: number, out: number) => s.box(f, b.x, y, b.z, b.w + out * 2, h, b.d + out * 2, { bevel: 0.012 });
    if (b.trim) {
      // Ends just above the underside: on roofs both would flicker in the same plane
      ring(this.tone('dark'), b.y - b.h / 2 + 0.09, 0.136, 0.012);
      ring(this.tone(b.trim), top - 0.05, 0.13, 0.03);
    }
    if (b.ledge) ring(FLARE, top - 0.06, 0.128, 0.02);
  }

  /** Orange kerbs and arrows make every ramp readable as a way up. */
  ramp(r: RouteRamp): void {
    const x = r.axis === 'x';
    const run = x ? r.maxX - r.minX : r.maxZ - r.minZ;
    const wide = x ? r.maxZ - r.minZ : r.maxX - r.minX;
    const rise = r.yEnd - r.yStart;
    const a = Math.atan2(rise, run);
    const len = Math.hypot(run, rise);
    const turn = x ? { rz: a } : { rx: -a };
    const put = (f: Fill, along: number, side: number, y: number, l: number, h: number, w: number) => {
      const px = (r.minX + r.maxX) / 2 + (x ? along * Math.cos(a) - y * Math.sin(a) : side);
      const pz = (r.minZ + r.maxZ) / 2 + (x ? side : along * Math.cos(a) - y * Math.sin(a));
      const py = (r.yStart + r.yEnd) / 2 + along * Math.sin(a) + y * Math.cos(a);
      this.s.box(f, px, py, pz, x ? l : w, h, x ? w : l, { ...turn, bevel: 0.01 });
    };
    for (const e of [-1, 1]) put(FLARE, 0, e * (wide / 2 - 0.05), -0.02, len - 0.016, 0.16, 0.13);
    const n = Math.max(1, Math.round(len / 2.6));
    const h = Math.min(1.1, wide * 0.36);
    for (let i = 0; i < n; i++) {
      const along = ((i + 0.5) / n - 0.5) * len;
      const g = chevron(h).rotateX(-Math.PI / 2);
      g.rotateY((x ? 0 : -Math.PI / 2) + (rise < 0 ? Math.PI : 0));
      const y = 0.02;
      this.s.geo(
        FLARE,
        g,
        (r.minX + r.maxX) / 2 + (x ? along * Math.cos(a) - y * Math.sin(a) : 0),
        (r.yStart + r.yEnd) / 2 + along * Math.sin(a) + y * Math.cos(a),
        (r.minZ + r.maxZ) / 2 + (x ? 0 : along * Math.cos(a) - y * Math.sin(a)),
        { ...turn, shadow: false }
      );
    }
  }

  draw(d: DressDef): void {
    const { s } = this;
    if (d.k === 'box') {
      s.box(this.tone(d.c), d.x, d.y, d.z, d.w, d.h, d.d, { bevel: d.bevel ?? 0.02, shadow: d.c !== 'lamp' });
      return;
    }
    if (d.k === 'pipe') {
      const turn = d.axis === 'x' ? { rz: Math.PI / 2 } : d.axis === 'z' ? { rx: Math.PI / 2 } : {};
      const f = this.tone(d.c);
      s.geo(f, new THREE.CylinderGeometry(d.r, d.r, d.length, 14), d.x, d.y, d.z, turn);
      const n = Math.max(1, Math.round(d.length / 3));
      for (let i = 0; i <= n; i++) {
        const o = (i / n - 0.5) * (d.length - 0.12);
        const [ox, oy, oz] = d.axis === 'x' ? [o, 0, 0] : d.axis === 'y' ? [0, o, 0] : [0, 0, o];
        s.geo(this.tone('steel'), new THREE.CylinderGeometry(d.r * 1.2, d.r * 1.2, 0.1, 14), d.x + ox, d.y + oy, d.z + oz, turn);
      }
      return;
    }
    if (d.k === 'truss') return this.truss(d);
    if (d.k === 'planter') return this.planter(d);
    if (d.k === 'band' || d.k === 'surround') {
      const f = TONES.has(d.fill) ? this.tone(d.fill as Tone) : (d.fill as MaterialTag);
      s.geo(f, d.k === 'band' ? bandGeometry(d) : surroundGeometry(d), d.x, d.y, d.z, { tint: d.tint });
      return;
    }
    s.at(d.x, d.y, d.z, d.yaw, () => {
      switch (d.k) {
        case 'paint':
          this.lay(d.floor, d.c, slab(d.w, d.h, d.skew ?? 0), 0, 0);
          break;
        case 'stripes': {
          const w = d.w / d.n;
          for (let i = 0; i < d.n; i++) this.lay(d.floor, d.c, slab(w * 0.55, d.h, 0.45), (i + 0.5) * w - d.w / 2, 0);
          break;
        }
        case 'chevrons':
          for (let i = 0; i < d.n; i++) {
            const o = (i - (d.n - 1) / 2) * d.h * 0.62;
            const g = chevron(d.h);
            if (d.up) g.rotateZ(Math.PI / 2);
            this.lay(d.floor, d.c, g, d.up ? 0 : o, d.up ? o : 0);
          }
          break;
        case 'wall':
          this.wall(d);
          break;
        case 'screen':
          this.screen(d);
          break;
        case 'windows':
          this.windows(d);
          break;
        case 'bike':
          bike(s, this.tone(d.c), this.tone('dark'), this.tone('steel'));
          break;
        case 'camera':
          s.box(this.tone('steel'), 0, 0.1, 0.1, 0.06, 0.06, 0.3);
          s.box(this.tone('white'), 0, 0, 0.32, 0.16, 0.16, 0.36, { rx: 0.4, bevel: 0.03 });
          s.geo(this.tone('dark'), new THREE.CylinderGeometry(0.06, 0.06, 0.06, 14), 0, -0.075, 0.49, { rx: Math.PI / 2 + 0.4 });
          s.box({ c: 0xff2a3c, glow: 3 }, 0.05, 0.075, 0.44, 0.03, 0.03, 0.03, FLAT);
          break;
      }
    });
  }

  private lay(floor: boolean | undefined, c: Tone, g: THREE.BufferGeometry, x: number, y: number): void {
    if (floor) this.s.geo(this.tone(c), g.rotateX(-Math.PI / 2), x, 0.014, -y, FLAT);
    else this.s.geo(this.tone(c), g, x, y, 0.014, FLAT);
  }

  private wall(d: Extract<DressDef, { k: 'wall' }>): void {
    const { s } = this;
    // Both end a little before the wall does: flush ends would flicker
    s.box(this.tone('dark'), 0, 0.094, 0.02, d.w - 0.016, 0.172, 0.06, { bevel: 0.01 });
    s.box(this.tone(d.c), 0, d.h - 0.02, 0, d.w - 0.016, 0.16, 0.14, { bevel: 0.03 });
    const n = Math.max(1, Math.round(d.w / (d.every ?? 6)));
    for (let i = 0; i <= n; i++) {
      const x = (i / n - 0.5) * (d.w - 0.3);
      s.box('arch_white', x, d.h / 2, 0.05, 0.3, d.h, 0.14, { bevel: 0.03 });
      if (d.lamp && i < n) s.box(this.tone('lamp'), x + d.w / n / 2, d.h - 0.13, 0.05, d.w / n - 1.4, 0.05, 0.05, FLAT);
    }
  }

  private screen(d: Extract<DressDef, { k: 'screen' }>): void {
    const { s } = this;
    const dark = this.tone('dark');
    s.box(dark, 0, 0, -0.1, d.w + 0.24, d.h + 0.24, 0.2, { bevel: 0.04 });
    s.box(this.tone('white'), 0, -d.h / 2 - 0.2, -0.1, d.w + 0.24, 0.1, 0.24, { bevel: 0.02 });
    const bg = paintOf(d.c ?? 'main', this.a).c;
    s.text({ x: 0, y: 0, z: 0.012, yaw: 0, w: d.w, h: d.h, text: d.text, sub: d.sub, color: inkOn(bg), bg: hex(bg), lit: true });
    if (!d.legs) return;
    for (const x of [-1, 1]) {
      const px = x * d.w * 0.36;
      s.box(this.tone('white'), px, -d.h / 2 - d.legs / 2, -0.35, 0.34, d.legs, 0.34, { bevel: 0.05 });
      s.box(this.tone('white'), px, 0, -0.3, 0.2, d.h, 0.22, { bevel: 0.03 });
    }
    s.box(this.tone('steel'), 0, -d.h / 2 - 0.5, -0.35, d.w * 0.72, 0.12, 0.12);
  }

  private windows(d: Extract<DressDef, { k: 'windows' }>): void {
    const { s } = this;
    const w = d.w / d.n;
    const f = this.tone('white');
    for (let i = 0; i < d.n; i++) {
      const x = (i + 0.5) * w - d.w / 2;
      const gw = w - 0.36;
      s.box(GLASS, x, 0, 0.01, gw, d.h, 0.02, FLAT);
      for (const e of [-1, 1]) {
        s.box(f, x + (e * gw) / 2, 0, 0.06, 0.08, d.h + 0.16, 0.14, { bevel: 0.015 });
        s.box(f, x, (e * d.h) / 2, 0.06, gw, 0.08, 0.14, { bevel: 0.015 });
      }
      s.box(this.tone('steel'), x, -d.h / 2 - 0.06, 0.1, gw + 0.2, 0.04, 0.22, { bevel: 0.01 });
      s.box(f, x, 0, 0.04, 0.05, d.h, 0.06);
    }
  }

  private truss(d: Extract<DressDef, { k: 'truss' }>): void {
    const { s } = this;
    s.at(d.x, d.y, d.z, d.axis === 'x' ? 0 : Math.PI / 2, () => {
      const steel = this.tone('white');
      const r = 0.2;
      for (const [y, z] of [
        [r, -r],
        [r, r],
        [-r, 0],
      ])
        s.box(steel, 0, y, z, d.length, 0.05, 0.05);
      const n = Math.round(d.length / 0.8);
      const step = d.length / n;
      const a = Math.atan2(r * 2, step);
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * step - d.length / 2;
        for (const z of [-0.5, 0.5]) s.box(steel, x, 0, z * r, Math.hypot(step, r * 2), 0.028, 0.028, { rz: i % 2 ? a : -a });
      }
      const m = d.spots ?? 0;
      for (let i = 0; i < m; i++) {
        const x = ((i + 0.5) / m - 0.5) * d.length;
        s.geo(this.tone('dark'), new THREE.CylinderGeometry(0.13, 0.17, 0.34, 14), x, -0.52, 0.06, { rx: -0.3 });
        s.geo(this.tone('lamp'), new THREE.CylinderGeometry(0.14, 0.14, 0.02, 14), x, -0.69, 0.11, { rx: -0.3, shadow: false });
      }
    });
  }

  private planter(d: Extract<DressDef, { k: 'planter' }>): void {
    const { s } = this;
    const x = d.axis === 'x';
    s.box(this.tone('white'), d.x, d.y + 0.2, d.z, x ? d.length : 0.44, 0.4, x ? 0.44 : d.length, { bevel: 0.03 });
    s.box('hedge', d.x, d.y + 0.5, d.z, x ? d.length - 0.12 : 0.34, 0.4, x ? 0.34 : d.length - 0.12, { bevel: 0.07 });
  }
}
