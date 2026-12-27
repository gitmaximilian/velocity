import * as THREE from 'three';
import type { WeaponAttachments, WeaponId } from '../core/types';
import { Baker, bevelBox, type Paint } from '../maps/Baker';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';

export interface WeaponModel {
  group: THREE.Group;
  mag: THREE.Group;
  bolt: THREE.Group;
  pump: THREE.Group | null;
  /** Points in weapon space, forward is -z. */
  sightY: number;
  sightZ: number;
  muzzle: THREE.Vector3;
  eject: THREE.Vector3;
  /** Where the left hand holds. */
  fore: THREE.Vector3;
  magAt: THREE.Vector3;
  laser: THREE.Vector3 | null;
}

const BLACK: Paint = { c: 0x1b1e22, r: 0.48, m: 0.35 };
const POLY: Paint = { c: 0x24282d, r: 0.72 };
const STEEL: Paint = { c: 0x6f757c, r: 0.3, m: 0.9 };
const BRIGHT: Paint = { c: 0xb8bec4, r: 0.22, m: 0.95 };
const RUBBER: Paint = { c: 0x121417, r: 0.92 };
const BRASS: Paint = { c: 0xc89a48, r: 0.3, m: 0.9 };
const DOT: Paint = { c: 0xff3a1c, glow: 6 };
const LENS: Paint = { c: 0x1c3a4c, r: 0.04, m: 0.6 };
/** Finishes earned with kills: painted, carbon, signal, gold. */
const CAMO: Paint[] = [
  { c: 0x5a7382, r: 0.6 },
  { c: 0x2a2d31, r: 0.2, m: 0.75 },
  { c: 0xff4b1f, r: 0.5 },
  { c: 0xd9a83a, r: 0.2, m: 1 },
];

type Pt = [f: number, y: number];

class Gun {
  b = new Baker();
  mag = new Baker();
  bolt = new Baker();
  pump = new Baker();
  usesPump = false;
  constructor(public skin: Paint) {}

  /** Side profile: points are distance to the front and height. */
  prof(p: Paint, pts: Pt[], w: number, x = 0, bevel = 0.003, into: Baker = this.b): void {
    const s = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(f, y)));
    const d = Math.max(0.0005, w - bevel * 2);
    const g = new THREE.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 2,
      steps: 1,
      curveSegments: 6,
    });
    g.translate(0, 0, -d / 2);
    g.rotateY(Math.PI / 2);
    into.geo(p, g, x, 0, 0);
  }
  box(
    p: Paint,
    x: number,
    y: number,
    f: number,
    w: number,
    h: number,
    l: number,
    o: { rx?: number; ry?: number; rz?: number; bevel?: number } = {},
    into: Baker = this.b
  ): void {
    into.geo(p, bevelBox(w, h, l, o.bevel ?? Math.min(w, h, l) * 0.16), x, y, -f, o);
  }
  tube(p: Paint, x: number, y: number, f0: number, f1: number, r: number, r1 = r, seg = 16, into: Baker = this.b): void {
    const g = new THREE.CylinderGeometry(r1, r, f1 - f0, seg);
    into.geo(p, g, x, y, -(f0 + f1) / 2, { rx: -Math.PI / 2 });
  }
  rail(f0: number, f1: number, y: number, w = 0.021): void {
    this.box(BLACK, 0, y, (f0 + f1) / 2, w, 0.006, f1 - f0, { bevel: 0 });
    for (let f = f0 + 0.008; f < f1 - 0.004; f += 0.0145) this.box(BLACK, 0, y + 0.0055, f, w, 0.0055, 0.0075, { bevel: 0.001 });
  }
  grip(f: number, y: number, lean = 0.3, p: Paint = POLY): void {
    const s = Math.sin(lean);
    this.prof(
      p,
      [
        [f + 0.026, y],
        [f - 0.03, y],
        [f - 0.034 - s * 0.1, y - 0.094],
        [f - 0.02 - s * 0.1, y - 0.112],
        [f + 0.022 - s * 0.1, y - 0.108],
        [f + 0.014 - s * 0.03, y - 0.04],
      ],
      0.031,
      0,
      0.007
    );
    this.prof(
      BLACK,
      [
        [f + 0.094, y + 0.004],
        [f + 0.094, y - 0.03],
        [f + 0.084, y - 0.04],
        [f + 0.03, y - 0.04],
        [f + 0.02, y - 0.032],
        [f + 0.028, y - 0.032],
        [f + 0.082, y - 0.032],
        [f + 0.087, y - 0.026],
        [f + 0.087, y + 0.004],
      ],
      0.011,
      0,
      0.001
    );
    this.prof(
      STEEL,
      [
        [f + 0.056, y],
        [f + 0.049, y - 0.024],
        [f + 0.054, y - 0.03],
        [f + 0.062, y],
      ],
      0.008,
      0,
      0.001
    );
  }
  boxMag(f: number, y: number, len: number, depth: number, curve: number, w: number, p: Paint = POLY): void {
    const n = 7;
    const a: Pt[] = [];
    const c: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const off = curve * t * t;
      a.push([f + depth / 2 + off, y - t * len]);
      c.unshift([f - depth / 2 + off * 1.15, y - t * len - t * curve * 0.35]);
    }
    this.prof(p, [...a, ...c], w, 0, 0.004, this.mag);
    for (let i = 2; i < n; i++)
      this.box(BLACK, 0, y - (i / n) * len, f + curve * (i / n) ** 2, w + 0.003, 0.004, depth * 0.8, { bevel: 0 }, this.mag);
    const e = curve;
    this.box(BLACK, 0, y - len - curve * 0.18, f + e * 1.06, w + 0.006, 0.013, depth + 0.012, { rx: curve * 2.4 }, this.mag);
    this.tube(BRASS, 0, y + 0.006, f - depth * 0.36, f + depth * 0.36, 0.0055, 0.003, 8, this.mag);
  }
  guard(f0: number, f1: number, y: number, h: number, w: number, p: Paint = this.skin): void {
    this.prof(
      p,
      [
        [f0, y - h / 2],
        [f0, y + h / 2],
        [f1, y + h / 2],
        [f1, y - h * 0.34],
        [f1 - 0.02, y - h / 2],
      ],
      w,
      0,
      0.007
    );
    const n = Math.max(2, Math.floor((f1 - f0) / 0.05));
    for (let i = 0; i < n; i++) {
      const f = f0 + ((i + 0.5) / n) * (f1 - f0);
      for (const s of [-1, 1])
        this.prof(
          RUBBER,
          [
            [f - 0.017, y - 0.008],
            [f - 0.01, y + 0.008],
            [f + 0.017, y + 0.008],
            [f + 0.01, y - 0.008],
          ],
          0.003,
          (s * w) / 2,
          0.0005
        );
    }
  }
  stock(kind: 'tele' | 'solid' | 'skeleton' | 'none', y: number, p: Paint = POLY): void {
    if (kind === 'none') return;
    if (kind === 'tele') {
      this.tube(BLACK, 0, y + 0.012, -0.3, -0.1, 0.0145);
      this.prof(
        p,
        [
          [-0.17, y + 0.034],
          [-0.185, y - 0.018],
          [-0.25, y - 0.052],
          [-0.3, y - 0.078],
          [-0.318, y - 0.074],
          [-0.318, y + 0.034],
        ],
        0.034,
        0,
        0.006
      );
      this.prof(
        RUBBER,
        [
          [-0.318, y + 0.036],
          [-0.318, y - 0.08],
          [-0.332, y - 0.076],
          [-0.334, y + 0.032],
        ],
        0.036,
        0,
        0.004
      );
    } else if (kind === 'solid') {
      this.prof(
        p,
        [
          [-0.1, y + 0.026],
          [-0.1, y - 0.024],
          [-0.15, y - 0.036],
          [-0.32, y - 0.098],
          [-0.335, y - 0.094],
          [-0.335, y + 0.026],
          [-0.2, y + 0.032],
        ],
        0.036,
        0,
        0.007
      );
      this.prof(
        RUBBER,
        [
          [-0.335, y + 0.028],
          [-0.335, y - 0.1],
          [-0.352, y - 0.096],
          [-0.352, y + 0.024],
        ],
        0.037,
        0,
        0.004
      );
    } else {
      this.prof(
        p,
        [
          [-0.1, y + 0.024],
          [-0.32, y + 0.028],
          [-0.32, y + 0.008],
          [-0.1, y + 0.006],
        ],
        0.022,
        0,
        0.004
      );
      this.prof(
        p,
        [
          [-0.12, y - 0.012],
          [-0.32, y - 0.074],
          [-0.32, y - 0.09],
          [-0.12, y - 0.028],
        ],
        0.018,
        0,
        0.004
      );
      this.prof(
        RUBBER,
        [
          [-0.318, y + 0.032],
          [-0.318, y - 0.094],
          [-0.334, y - 0.09],
          [-0.334, y + 0.028],
        ],
        0.03,
        0,
        0.004
      );
    }
  }
}

interface Spec {
  /** Bore height, rail height and rail extent. */
  bore: number;
  top: number;
  rail: [number, number];
  barrel: [number, number, number];
  fore: number;
  foreY: number;
  mag: [number, number];
  sight: number;
}

const STAND_IN: Partial<Record<WeaponId, WeaponId>> = {
  lynx: 'kestrel',
  sable: 'vesper',
  swift: 'wasp',
  heron: 'pike',
  anvil: 'mule',
  lance: 'condor',
  fang: 'finch',
  jay: 'finch',
  stub: 'breaker',
};
function build(id: WeaponId, g: Gun, a: WeaponAttachments): Spec {
  const long = a.magazine === 'extended' ? 1.32 : a.magazine === 'fast' || a.magazine === 'velocity' ? 0.86 : 1;
  const S = g.skin;
  switch (STAND_IN[id] ?? id) {
    case 'kestrel': {
      g.prof(
        S,
        [
          [-0.1, 0.044],
          [-0.1, 0.006],
          [-0.03, -0.004],
          [0.06, -0.006],
          [0.065, -0.022],
          [0.135, -0.022],
          [0.14, 0],
          [0.19, 0.004],
          [0.19, 0.044],
          [0.17, 0.056],
          [-0.08, 0.056],
        ],
        0.038,
        0,
        0.005
      );
      g.box(BLACK, 0.02, 0.034, 0.05, 0.004, 0.018, 0.07);
      g.box(BRIGHT, 0.0215, 0.034, 0.05, 0.003, 0.014, 0.062, {}, g.bolt);
      g.guard(0.19, 0.44, 0.03, 0.05, 0.042);
      g.grip(-0.012, -0.002);
      g.stock('tele', 0.03);
      g.boxMag(0.1, -0.02, 0.125 * long, 0.058, 0.03, 0.022);
      return {
        bore: 0.032,
        top: 0.06,
        rail: [-0.09, 0.43],
        barrel: [0.44, 0.56, 0.0085],
        fore: 0.31,
        foreY: 0.002,
        mag: [0.1, -0.08],
        sight: -0.02,
      };
    }
    case 'triton': {
      // Bullpup: magazine behind the grip
      g.prof(
        S,
        [
          [-0.3, 0.046],
          [-0.31, -0.05],
          [-0.28, -0.064],
          [-0.2, -0.05],
          [-0.13, -0.026],
          [0.02, -0.012],
          [0.1, -0.014],
          [0.27, 0],
          [0.3, 0.014],
          [0.3, 0.046],
          [0.26, 0.058],
          [-0.26, 0.058],
        ],
        0.046,
        0,
        0.009
      );
      g.prof(
        RUBBER,
        [
          [-0.31, 0.05],
          [-0.32, -0.054],
          [-0.334, -0.05],
          [-0.33, 0.044],
        ],
        0.044,
        0,
        0.004
      );
      g.prof(
        BLACK,
        [
          [-0.02, 0.05],
          [-0.02, 0.018],
          [0.24, 0.018],
          [0.26, 0.05],
        ],
        0.05,
        0,
        0.004
      );
      g.box(BRIGHT, 0.024, 0.03, -0.12, 0.004, 0.018, 0.06, {}, g.bolt);
      g.grip(0.05, -0.008);
      g.boxMag(-0.16, -0.04, 0.115 * long, 0.056, 0.024, 0.023);
      return {
        bore: 0.034,
        top: 0.062,
        rail: [-0.12, 0.26],
        barrel: [0.3, 0.45, 0.009],
        fore: 0.22,
        foreY: -0.004,
        mag: [-0.16, -0.1],
        sight: 0,
      };
    }
    case 'hammer': {
      const wood: Paint = g.skin === CAMO[0] || CAMO.includes(g.skin) ? g.skin : { c: 0x7b4526, r: 0.5 };
      g.prof(
        BLACK,
        [
          [-0.1, 0.038],
          [-0.1, -0.002],
          [0.16, -0.008],
          [0.18, 0.006],
          [0.18, 0.036],
          [0.16, 0.048],
          [-0.06, 0.052],
        ],
        0.036,
        0,
        0.004
      );
      g.box(BRIGHT, 0.022, 0.03, 0.04, 0.02, 0.01, 0.014, {}, g.bolt);
      g.prof(
        wood,
        [
          [0.18, 0.026],
          [0.18, -0.018],
          [0.36, -0.012],
          [0.38, 0.0],
          [0.38, 0.026],
        ],
        0.044,
        0,
        0.009
      );
      g.prof(
        wood,
        [
          [0.19, 0.056],
          [0.19, 0.032],
          [0.37, 0.032],
          [0.36, 0.054],
        ],
        0.032,
        0,
        0.007
      );
      g.tube(STEEL, 0, 0.046, 0.37, 0.45, 0.008);
      g.grip(-0.02, -0.004, 0.34, wood);
      g.stock('solid', 0.024, wood);
      g.boxMag(0.09, -0.008, 0.155 * long, 0.062, 0.072, 0.024, { c: 0x3a2c22, r: 0.5, m: 0.2 });
      return {
        bore: 0.024,
        top: 0.056,
        rail: [-0.06, 0.15],
        barrel: [0.36, 0.6, 0.0095],
        fore: 0.28,
        foreY: -0.02,
        mag: [0.1, -0.08],
        sight: 0,
      };
    }
    case 'wasp': {
      g.prof(
        S,
        [
          [-0.08, 0.04],
          [-0.08, 0],
          [0.15, -0.004],
          [0.16, 0.01],
          [0.16, 0.042],
          [0.14, 0.05],
          [-0.06, 0.05],
        ],
        0.034,
        0,
        0.007
      );
      g.tube(STEEL, 0, 0.05, 0.02, 0.29, 0.011);
      g.box(BRIGHT, -0.016, 0.052, 0.24, 0.024, 0.008, 0.01, {}, g.bolt);
      g.guard(0.15, 0.3, 0.018, 0.044, 0.042);
      g.grip(-0.012, 0);
      g.stock('skeleton', 0.022, BLACK);
      g.boxMag(0.12, -0.004, 0.15 * long, 0.036, 0.034, 0.02);
      return {
        bore: 0.026,
        top: 0.066,
        rail: [-0.06, 0.12],
        barrel: [0.3, 0.38, 0.0085],
        fore: 0.225,
        foreY: -0.004,
        mag: [0.12, -0.08],
        sight: 0,
      };
    }
    case 'vesper': {
      g.prof(
        S,
        [
          [-0.1, 0.046],
          [-0.1, 0.002],
          [0.05, -0.002],
          [0.2, -0.002],
          [0.25, 0.012],
          [0.25, 0.046],
          [0.23, 0.058],
          [-0.08, 0.058],
        ],
        0.044,
        0,
        0.004
      );
      for (let i = 0; i < 4; i++) g.box(RUBBER, 0, 0.03, 0.14 + i * 0.025, 0.047, 0.026, 0.008);
      g.box(BRIGHT, 0.023, 0.036, 0.04, 0.004, 0.016, 0.06, {}, g.bolt);
      g.grip(0.004, 0, 0.14);
      g.stock('skeleton', 0.03, BLACK);
      g.boxMag(-0.008, -0.092, 0.086 * long, 0.034, 0, 0.024);
      g.prof(
        POLY,
        [
          [0.18, 0],
          [0.18, -0.056],
          [0.205, -0.06],
          [0.215, 0],
        ],
        0.026,
        0,
        0.006
      );
      return {
        bore: 0.03,
        top: 0.062,
        rail: [-0.08, 0.23],
        barrel: [0.25, 0.33, 0.011],
        fore: 0.2,
        foreY: -0.02,
        mag: [-0.008, -0.13],
        sight: 0,
      };
    }
    case 'breaker': {
      const wood: Paint = CAMO.includes(g.skin) ? g.skin : { c: 0x7a4628, r: 0.45 };
      g.prof(
        BLACK,
        [
          [-0.1, 0.04],
          [-0.1, 0.002],
          [0.12, -0.006],
          [0.15, 0.006],
          [0.15, 0.04],
          [0.12, 0.048],
          [-0.06, 0.048],
        ],
        0.038,
        0,
        0.006
      );
      g.box(BRIGHT, 0.02, 0.028, 0.06, 0.003, 0.018, 0.07, {}, g.bolt);
      g.tube(STEEL, 0, 0.034, 0.15, 0.56, 0.0125);
      g.tube(BLACK, 0, 0.006, 0.15, a.magazine === 'extended' ? 0.54 : 0.46, 0.0125);
      g.usesPump = true;
      g.prof(
        wood,
        [
          [0.24, 0.022],
          [0.24, -0.016],
          [0.38, -0.016],
          [0.39, 0.022],
        ],
        0.046,
        0,
        0.01,
        g.pump
      );
      for (let i = 0; i < 7; i++) g.box(RUBBER, 0, -0.002, 0.255 + i * 0.019, 0.049, 0.024, 0.005, {}, g.pump);
      g.grip(-0.03, 0, 0.5, wood);
      g.stock('solid', 0.02, wood);
      for (let i = 0; i < 4; i++) g.tube({ c: 0xb8301c, r: 0.5 }, -0.026, 0.02, -0.04 + i * 0.03, -0.02 + i * 0.03, 0.009, 0.009, 10);
      return {
        bore: 0.034,
        top: 0.052,
        rail: [-0.05, 0.12],
        barrel: [0.54, 0.58, 0.014],
        fore: 0.31,
        foreY: -0.022,
        mag: [0.06, -0.02],
        sight: 0.02,
      };
    }
    case 'rook': {
      g.prof(
        S,
        [
          [-0.1, 0.05],
          [-0.1, 0],
          [0.04, -0.006],
          [0.05, -0.028],
          [0.16, -0.028],
          [0.17, 0],
          [0.22, 0.006],
          [0.22, 0.05],
          [0.2, 0.064],
          [-0.08, 0.064],
        ],
        0.05,
        0,
        0.006
      );
      g.box(BRIGHT, 0.026, 0.036, 0.06, 0.004, 0.022, 0.08, {}, g.bolt);
      g.guard(0.22, 0.42, 0.034, 0.06, 0.056);
      g.grip(-0.012, -0.002);
      g.stock('tele', 0.034);
      g.tube(BLACK, 0, -0.07, 0.066, 0.146, 0.062 * (long > 1 ? 1.12 : long < 1 ? 0.9 : 1), undefined, 20, g.mag);
      g.tube(STEEL, 0, -0.07, 0.06, 0.152, 0.02, undefined, 12, g.mag);
      g.box(BLACK, 0, -0.022, 0.106, 0.034, 0.04, 0.06, {}, g.mag);
      return {
        bore: 0.036,
        top: 0.068,
        rail: [-0.08, 0.41],
        barrel: [0.42, 0.54, 0.014],
        fore: 0.31,
        foreY: 0,
        mag: [0.106, -0.07],
        sight: 0,
      };
    }
    case 'mule': {
      g.prof(
        S,
        [
          [-0.12, 0.05],
          [-0.12, -0.004],
          [0.2, -0.01],
          [0.24, 0.006],
          [0.24, 0.05],
          [0.2, 0.066],
          [-0.1, 0.066],
        ],
        0.056,
        0,
        0.005
      );
      g.box(BRIGHT, 0.029, 0.03, 0.06, 0.02, 0.01, 0.02, {}, g.bolt);
      g.guard(0.24, 0.46, 0.028, 0.056, 0.054);
      for (let i = 0; i < 6; i++) g.box(STEEL, 0, 0.074, 0.27 + i * 0.03, 0.03, 0.008, 0.012);
      g.grip(-0.03, -0.004);
      g.stock('solid', 0.03, POLY);
      g.box(POLY, 0, -0.07, 0.1, 0.1, 0.1 * long, 0.13, { bevel: 0.012 }, g.mag);
      for (let i = 0; i < 6; i++) g.tube(BRASS, -0.05 + i * 0.008, 0.0 + i * 0.006, 0.07, 0.13, 0.0055, 0.0035, 8, g.mag);
      for (const s of [-1, 1]) {
        g.box(BLACK, s * 0.024, -0.03, 0.5, 0.008, 0.11, 0.008, { rx: 1.1, rz: s * 0.12 });
      }
      return {
        bore: 0.034,
        top: 0.07,
        rail: [-0.1, 0.22],
        barrel: [0.46, 0.7, 0.012],
        fore: 0.35,
        foreY: -0.004,
        mag: [0.1, -0.07],
        sight: 0,
      };
    }
    case 'pike': {
      g.prof(
        S,
        [
          [-0.36, 0.028],
          [-0.36, -0.076],
          [-0.34, -0.08],
          [-0.2, -0.034],
          [-0.13, -0.02],
          [-0.1, -0.03],
          [0.02, -0.016],
          [0.4, -0.004],
          [0.42, 0.012],
          [0.4, 0.03],
          [0, 0.03],
        ],
        0.042,
        0,
        0.009
      );
      g.prof(
        BLACK,
        [
          [-0.1, 0.054],
          [-0.1, 0.026],
          [0.18, 0.026],
          [0.18, 0.05],
          [0.16, 0.058],
        ],
        0.034,
        0,
        0.004
      );
      g.prof(
        RUBBER,
        [
          [-0.36, 0.03],
          [-0.36, -0.08],
          [-0.376, -0.076],
          [-0.376, 0.026],
        ],
        0.04,
        0,
        0.004
      );
      g.prof(
        POLY,
        [
          [-0.32, 0.034],
          [-0.2, 0.034],
          [-0.21, 0.05],
          [-0.31, 0.05],
        ],
        0.03,
        0,
        0.006
      );
      g.box(BRIGHT, 0.024, 0.042, 0.05, 0.022, 0.01, 0.014, {}, g.bolt);
      g.grip(-0.05, -0.016, 0.5, POLY);
      g.boxMag(0.09, -0.012, 0.082 * long, 0.07, 0.01, 0.026, BLACK);
      g.tube(STEEL, 0, 0.026, 0.4, 0.52, 0.007);
      return {
        bore: 0.042,
        top: 0.062,
        rail: [-0.09, 0.17],
        barrel: [0.18, 0.72, 0.0095],
        fore: 0.29,
        foreY: -0.012,
        mag: [0.09, -0.06],
        sight: 0,
      };
    }
    case 'condor': {
      g.prof(
        S,
        [
          [-0.36, 0.026],
          [-0.37, -0.09],
          [-0.34, -0.094],
          [-0.24, -0.05],
          [-0.2, -0.018],
          [-0.12, -0.016],
          [0.24, -0.012],
          [0.42, -0.006],
          [0.44, 0.014],
          [0.42, 0.026],
        ],
        0.05,
        0,
        0.009
      );
      g.prof(
        BLACK,
        [
          [-0.12, 0.06],
          [-0.12, 0.024],
          [0.24, 0.024],
          [0.24, 0.056],
          [0.2, 0.066],
          [-0.1, 0.066],
        ],
        0.044,
        0,
        0.005
      );
      g.prof(
        RUBBER,
        [
          [-0.37, 0.03],
          [-0.38, -0.096],
          [-0.4, -0.09],
          [-0.392, 0.026],
        ],
        0.046,
        0,
        0.005
      );
      g.prof(
        POLY,
        [
          [-0.34, 0.03],
          [-0.2, 0.03],
          [-0.2, 0.052],
          [-0.33, 0.056],
        ],
        0.036,
        0,
        0.006
      );
      g.tube(BRIGHT, 0.03, 0.044, -0.1, -0.09, 0.007, undefined, 12, g.bolt);
      g.box(BRIGHT, 0.046, 0.034, -0.094, 0.04, 0.009, 0.009, { rz: -0.5 }, g.bolt);
      g.box(RUBBER, 0.068, 0.022, -0.094, 0.018, 0.018, 0.018, { bevel: 0.006 }, g.bolt);
      g.grip(-0.06, -0.014, 0.42, POLY);
      g.boxMag(0.1, -0.012, 0.07 * long, 0.09, 0, 0.032, BLACK);
      for (const s of [-1, 1]) g.box(BLACK, s * 0.026, -0.03, 0.42, 0.01, 0.13, 0.01, { rx: 1.25, rz: s * 0.1 });
      return {
        bore: 0.042,
        top: 0.07,
        rail: [-0.1, 0.22],
        barrel: [0.24, 0.92, 0.0125],
        fore: 0.3,
        foreY: -0.014,
        mag: [0.1, -0.06],
        sight: 0.02,
      };
    }
    case 'finch': {
      g.prof(
        POLY,
        [
          [-0.05, 0.02],
          [-0.05, 0.004],
          [0.13, 0.004],
          [0.135, 0.02],
        ],
        0.024,
        0,
        0.003
      );
      g.prof(
        S,
        [
          [-0.056, 0.05],
          [-0.056, 0.02],
          [0.14, 0.02],
          [0.142, 0.044],
          [0.134, 0.051],
        ],
        0.026,
        0,
        0.004,
        g.bolt
      );
      for (let i = 0; i < 6; i++) g.box(RUBBER, 0, 0.036, -0.046 + i * 0.007, 0.0275, 0.02, 0.003, {}, g.bolt);
      g.grip(-0.012, 0.006, 0.26);
      g.box(BLACK, 0, -0.11 * (long > 1 ? 1.2 : 1), -0.044, 0.026, 0.014, 0.05, { rx: 0.25 }, g.mag);
      return {
        bore: 0.036,
        top: 0.052,
        rail: [-0.04, 0.02],
        barrel: [0.13, 0.152, 0.007],
        fore: -0.02,
        foreY: -0.05,
        mag: [-0.03, -0.08],
        sight: -0.03,
      };
    }
    default: {
      g.prof(
        S,
        [
          [-0.06, 0.05],
          [-0.06, 0.012],
          [0.0, 0.002],
          [0.09, 0.002],
          [0.09, 0.05],
          [0.07, 0.058],
          [-0.03, 0.058],
        ],
        0.02,
        0,
        0.004
      );
      g.prof(
        S,
        [
          [0.09, 0.056],
          [0.09, 0.016],
          [0.22, 0.02],
          [0.225, 0.052],
          [0.2, 0.06],
        ],
        0.02,
        0,
        0.004
      );
      g.tube(BRIGHT, 0, 0.03, 0.01, 0.075, 0.0255, undefined, 6, g.mag);
      for (let i = 0; i < 6; i++)
        g.tube(BRASS, Math.cos(i * 1.047) * 0.015, 0.03 + Math.sin(i * 1.047) * 0.015, 0.004, 0.012, 0.006, undefined, 8, g.mag);
      g.box(STEEL, 0, 0.058, -0.056, 0.008, 0.02, 0.012, { rx: -0.5 }, g.bolt);
      g.grip(-0.026, 0.008, 0.42, CAMO.includes(g.skin) ? BLACK : { c: 0x6a3d24, r: 0.5 });
      return {
        bore: 0.042,
        top: 0.06,
        rail: [0, 0.08],
        barrel: [0.2, 0.23, 0.0085],
        fore: -0.03,
        foreY: -0.05,
        mag: [0.04, 0.03],
        sight: -0.03,
      };
    }
  }
}

export function buildWeapon(id: WeaponId, a: WeaponAttachments, camo = 0): WeaponModel {
  const def = WEAPON_DEFS[id];
  const g = new Gun(camo > 0 ? CAMO[camo - 1] : { c: def.accent, r: 0.55, m: 0.15 });
  const s = build(id, g, a);
  const pistol = def.slot === 'secondary';
  // Barrel and muzzle
  const len = a.barrel === 'short' ? 0.72 : a.barrel === 'heavy' ? 1.14 : 1;
  const r = s.barrel[2] * (a.barrel === 'heavy' ? 1.35 : 1);
  let end = s.barrel[0] + (s.barrel[1] - s.barrel[0]) * len;
  g.tube(STEEL, 0, s.bore, s.barrel[0] - 0.05, end, r);
  if (a.muzzle === 'suppressor') {
    const k = pistol ? 0.11 : 0.17;
    g.tube(BLACK, 0, s.bore, end - 0.01, end + k, r * 2.1, r * 2.1, 20);
    for (let i = 0; i < 4; i++) g.tube(RUBBER, 0, s.bore, end + 0.02 + i * k * 0.2, end + 0.026 + i * k * 0.2, r * 2.2, r * 2.2, 20);
    end += k;
  } else if (a.muzzle === 'compensator') {
    g.box(BLACK, 0, s.bore, end + 0.018, r * 3.2, r * 3, 0.045);
    for (const x of [-1, 1])
      for (let i = 0; i < 2; i++) g.box(RUBBER, x * r * 1.5, s.bore + 0.002, end + 0.01 + i * 0.016, 0.004, r * 1.6, 0.008);
    end += 0.04;
  } else if (a.muzzle === 'brake') {
    g.prof(
      STEEL,
      [
        [end - 0.005, s.bore - r * 1.5],
        [end - 0.005, s.bore + r * 1.5],
        [end + 0.05, s.bore + r * 1.2],
        [end + 0.05, s.bore - r * 1.2],
      ],
      r * 4.2,
      0,
      0.002
    );
    for (let i = 0; i < 3; i++) g.box(RUBBER, 0, s.bore, end + 0.008 + i * 0.014, r * 4.5, r * 1.6, 0.006);
    end += 0.05;
  } else if (!pistol) {
    g.tube(BLACK, 0, s.bore, end - 0.004, end + 0.026, r * 1.5, r * 1.4, 12);
    end += 0.026;
  }
  if (!pistol || a.optic !== 'iron') g.rail(s.rail[0], s.rail[1], s.top);
  // Optic. The eye looks along `sightY`
  let sightY = s.top + 0.034;
  const f = s.sight;
  const base = s.top + 0.008;
  if (a.optic === 'iron') {
    const front = pistol ? s.barrel[0] + 0.0 : Math.max(s.rail[1] - 0.012, s.barrel[0] + (end - s.barrel[0]) * 0.35);
    sightY = s.top + (pistol ? 0.008 : 0.03);
    g.box(BLACK, 0, (s.bore + sightY) / 2, front, 0.004, sightY - s.bore, 0.01);
    g.box({ ...DOT, glow: 1.4 }, 0, sightY - 0.001, front + -0.006, 0.0032, 0.0036, 0.002, { bevel: 0 });
    const rear = pistol ? -0.046 : s.rail[0] + 0.02;
    for (const x of [-1, 1]) g.box(BLACK, x * 0.0072, sightY - 0.004, rear, 0.005, 0.014, 0.007);
    g.box(BLACK, 0, (s.top + sightY) / 2 - 0.006, rear, 0.02, Math.max(0.004, sightY - s.top - 0.008), 0.012);
  } else if (a.optic === 'reflex') {
    g.box(BLACK, 0, base + 0.004, f, 0.026, 0.01, 0.042);
    // Round window on two short posts
    for (const x of [-1, 1]) g.box(BLACK, x * 0.0165, base + 0.017, f + 0.012, 0.004, 0.02, 0.012);
    g.b.geo(BLACK, new THREE.TorusGeometry(0.0165, 0.0021, 8, 28, Math.PI), 0, base + 0.026, -(f + 0.012));
    sightY = base + 0.026;
  } else if (a.optic === 'holo') {
    g.box(BLACK, 0, base + 0.006, f, 0.034, 0.014, 0.075);
    for (const x of [-1, 1]) g.box(BLACK, x * 0.0205, base + 0.032, f + 0.01, 0.004, 0.04, 0.04);
    g.box(BLACK, 0, base + 0.053, f + 0.01, 0.045, 0.005, 0.044);
    sightY = base + 0.033;
  } else {
    const big = a.optic === 'scope';
    const L = big ? 0.27 : 0.13;
    const R = big ? 0.0165 : 0.015;
    sightY = base + 0.036;
    g.tube(BLACK, 0, sightY, f - L * 0.42, f + L * 0.42, R, undefined, 20);
    g.tube(BLACK, 0, sightY, f + L * 0.42, f + L * 0.62, R, R * 1.55, 20);
    g.tube(BLACK, 0, sightY, f - L * 0.6, f - L * 0.42, R * 1.35, R, 20);
    g.tube(LENS, 0, sightY, f + L * 0.61, f + L * 0.625, R * 1.4, undefined, 20);
    g.tube(LENS, 0, sightY, f - L * 0.605, f - L * 0.59, R * 1.2, undefined, 20);
    g.tube(BLACK, 0, sightY + R + 0.008, f - 0.008, f + 0.008, 0.009, undefined, 12);
    g.box(BLACK, R + 0.008, sightY, f, 0.016, 0.014, 0.016);
    for (const k of [-0.24, 0.24]) g.box(BLACK, 0, (sightY + base) / 2, f + L * k, 0.022, sightY - base, 0.018);
  }
  let laser: THREE.Vector3 | null = null;
  if (a.underbarrel === 'laser') {
    const x = pistol ? 0 : 0.03;
    const y = pistol ? -0.006 : s.bore;
    const lf = pistol ? 0.09 : s.fore + 0.06;
    g.box(BLACK, x, y, lf, 0.018, 0.018, 0.05);
    g.box({ c: 0xff3a1c, glow: 3 }, x, y, lf + 0.026, 0.006, 0.006, 0.002, { bevel: 0 });
    laser = new THREE.Vector3(x, y, -(lf + 0.028));
  } else if (a.underbarrel === 'vertical' && !pistol) {
    g.prof(
      POLY,
      [
        [s.fore + 0.016, s.foreY - 0.006],
        [s.fore - 0.016, s.foreY - 0.006],
        [s.fore - 0.014, s.foreY - 0.08],
        [s.fore + 0.014, s.foreY - 0.08],
      ],
      0.026,
      0,
      0.006
    );
  } else if (a.underbarrel === 'angled' && !pistol) {
    g.prof(
      POLY,
      [
        [s.fore + 0.06, s.foreY - 0.004],
        [s.fore - 0.03, s.foreY - 0.004],
        [s.fore - 0.04, s.foreY - 0.04],
        [s.fore - 0.014, s.foreY - 0.046],
      ],
      0.026,
      0,
      0.006
    );
  }

  const group = new THREE.Group();
  const part = (b: Baker): THREE.Group => {
    const o = new THREE.Group();
    b.flush(o, false, () => new THREE.MeshBasicMaterial());
    o.traverse((m) => (m.matrixAutoUpdate = true));
    group.add(o);
    return o;
  };
  part(g.b);
  const mag = part(g.mag);
  const bolt = part(g.bolt);
  const pump = g.usesPump ? part(g.pump) : null;
  if (a.optic === 'reflex' || a.optic === 'holo') {
    const h = a.optic === 'holo';
    const glass = new THREE.Mesh(
      h ? new THREE.PlaneGeometry(0.037, 0.036) : new THREE.CircleGeometry(0.0155, 28),
      new THREE.MeshBasicMaterial({ color: 0x9fd4e6, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
    );
    glass.position.set(0, sightY, -(f + 0.012));
    const ret = new THREE.Mesh(
      h ? new THREE.RingGeometry(0.0052, 0.006, 32) : new THREE.CircleGeometry(0.0011, 16),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.7, 0.25), transparent: true, depthWrite: false, toneMapped: true })
    );
    ret.position.set(0, sightY, -(f + 0.013));
    group.add(glass, ret);
    if (h) {
      const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0009, 12), ret.material);
      dot.position.copy(ret.position);
      group.add(dot);
    }
  }
  return {
    group,
    mag,
    bolt,
    pump,
    sightY,
    sightZ: -f,
    muzzle: new THREE.Vector3(0, s.bore, -end),
    eject: new THREE.Vector3(0.024, s.bore, -0.05),
    fore: new THREE.Vector3(0, s.foreY, -s.fore),
    magAt: new THREE.Vector3(0, s.mag[1], -s.mag[0]),
    laser,
  };
}

export function disposeModel(o: THREE.Object3D): void {
  o.traverse((m) => {
    if (m instanceof THREE.Mesh) m.geometry.dispose();
  });
}
