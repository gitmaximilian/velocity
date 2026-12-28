import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { Surface } from '../core/types';
import type { Accent } from './accents';
import type { Fill, GeoSink, Paint } from './Baker';
import type { MapPropDef, UrbanPropDef } from './MapTypes';

export const STOREY_H = 2.9;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type BatchKey =
  | 'frame'
  | 'glass'
  | 'glassLit'
  | 'recess'
  | 'slab'
  | 'parapetWhite'
  | 'parapetGreen'
  | 'parapetBrick'
  | 'cloth'
  | 'steel'
  | 'darkSteel'
  | 'rawBlock'
  | 'wood'
  | 'bark'
  | 'binBody'
  | 'lamp'
  | 'blue'
  | 'red'
  | 'white';

const PAINT: Record<BatchKey, Fill> = {
  frame: { c: 0xf7f8f8, r: 0.5 },
  glass: { c: 0x4f7690, r: 0.07, m: 0.4 },
  glassLit: { c: 0xf6dfb4, r: 0.3, night: 1.5 },
  recess: { c: 0xd9cbb0, r: 0.9 },
  slab: { c: 0xeeebe3, r: 0.8 },
  parapetWhite: { c: 0xb7472f, r: 0.75 },
  parapetGreen: { c: 0xf3dfbd, r: 0.75 },
  parapetBrick: 'brick',
  cloth: { c: 0xffffff, r: 0.95 },
  steel: { c: 0xc3cbd1, r: 0.36, m: 0.55 },
  darkSteel: { c: 0x2c3742, r: 0.5, m: 0.25 },
  rawBlock: 'raw_block',
  wood: 'wood',
  bark: { c: 0x8a6a52, r: 1 },
  binBody: { c: 0xffffff, r: 0.6 },
  lamp: { c: 0xffe6b0, r: 0.5, glow: 0.2, night: 6 },
  blue: { c: 0x1f5fae, r: 0.45 },
  red: { c: 0xb7472f, r: 0.45 },
  white: { c: 0xffffff, r: 0.7 },
};
const [STEEL, DARK, WHITE, RED, BLUE, BARK] = (['steel', 'darkSteel', 'white', 'red', 'blue', 'bark'] as const).map(
  (k) => PAINT[k] as Paint
);
const TIRE: Paint = { c: 0x1c242c, r: 0.85 };
const CAR_GLASS: Paint = { c: 0x24333f, r: 0.05, m: 0.4 };
const NO_SHADOW = new Set<BatchKey>(['glass', 'glassLit', 'recess', 'frame', 'lamp']);

/** Cut-out textures for foliage, wire and the traffic sign. */
export function cardMaterial(kind: string): THREE.Material {
  let m = cardCache.get(kind);
  if (m) return m;
  const draw: Record<string, (ctx: CanvasRenderingContext2D, rand: () => number) => void> = {
    needle: (ctx, rand) => {
      ctx.lineCap = 'round';
      for (let i = 0; i < 620; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 78;
        const x = 128 + Math.cos(a) * r;
        const y = 128 + Math.sin(a) * r;
        const dir = a + (rand() - 0.5) * 1.5;
        const len = 18 + rand() * 26;
        ctx.strokeStyle = ['#4c7a45', '#5d8f50', '#74a562', '#41703f', '#8cb974'][Math.floor(rand() * 5)];
        ctx.lineWidth = 1.6 + rand() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
        ctx.stroke();
      }
    },
    leaf: (ctx, rand) => {
      for (let i = 0; i < 420; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 112;
        ctx.fillStyle = ['#5f9140', '#7bab50', '#4d7d36', '#99c465', '#6a9c48'][Math.floor(rand() * 5)];
        ctx.beginPath();
        ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5 + rand() * 6, 3 + rand() * 3, rand() * 3, 0, 7);
        ctx.fill();
      }
    },
    fence: (ctx) => {
      ctx.fillStyle = '#aab0b5';
      for (let i = 0; i < 256; i += 32) ctx.fillRect(i, 0, 6, 256);
      for (let i = 0; i < 256; i += 85) ctx.fillRect(0, i, 256, 6);
    },
    sign: (ctx) => {
      const disc = (r: number, c: string) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(128, 128, r, 0, 7);
        ctx.fill();
      };
      disc(127, '#c4211b');
      disc(102, '#1c57a5');
      ctx.strokeStyle = '#c4211b';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.moveTo(54, 54);
      ctx.lineTo(202, 202);
      ctx.moveTo(202, 54);
      ctx.lineTo(54, 202);
      ctx.stroke();
    },
  };
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  draw[kind](canvas.getContext('2d')!, rng(31));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // Thin wires fade out in the mip chain with a high threshold
  m = new THREE.MeshStandardMaterial({ map, alphaTest: kind === 'fence' ? 0.12 : 0.4, side: THREE.DoubleSide, roughness: 1 });
  // Leaves right in front of the eyes dissolve, nobody should stand blind in a bush
  if (kind === 'leaf' || kind === 'needle')
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
        float eye = length(vViewPosition);
        if (eye < 2.2 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) > smoothstep(.9, 2.2, eye)) discard;`
      );
    };
  cardCache.set(kind, m);
  return m;
}
const cardCache = new Map<string, THREE.Material>();

export class UrbanKit {
  /** Same call shape as before the merge baker existed. */
  private batch = {
    add: (
      key: BatchKey,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rot: { x?: number; y?: number; z?: number } = {},
      color?: number
    ) => {
      const f = PAINT[key];
      const fill = color !== undefined && typeof f !== 'string' ? { ...f, c: color } : f;
      this.sink.box(fill, x, y, z, w, h, d, { rx: rot.x, ry: rot.y, rz: rot.z, shadow: !NO_SHADOW.has(key) });
    },
  };

  constructor(
    private sink: GeoSink,
    private world: CollisionWorld,
    private accent: Accent
  ) {}

  /** Returns false when the prop does not belong to this kit. */
  build(prop: MapPropDef): boolean {
    switch (prop.kind) {
      case 'facade':
        this.facade(prop);
        return true;
      case 'car':
        this.car(prop);
        return true;
      case 'motorbike':
        this.motorbike(prop);
        return true;
      case 'pine':
        this.pine(prop);
        return true;
      case 'bush':
        this.bush(prop);
        return true;
      case 'scaffold':
        this.scaffold(prop);
        return true;
      case 'street_lamp':
        this.streetLamp(prop);
        return true;
      case 'no_stopping_sign':
        this.noStoppingSign(prop);
        return true;
      case 'hydrant':
        this.hydrant(prop);
        return true;
      case 'bench':
        this.bench(prop);
        return true;
      case 'bins':
        this.bins(prop);
        return true;
      case 'carpet_bar':
        this.carpetBar(prop);
        return true;
      case 'skip':
        this.skip(prop);
        return true;
      case 'site_fence':
        this.siteFence(prop);
        return true;
      case 'swing':
        this.swing(prop);
        return true;
      default:
        return false;
    }
  }

  private collide(x: number, z: number, w: number, d: number, y0: number, y1: number, vaultable = false, surface: Surface = 'metal'): void {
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

  private facade(p: Extract<UrbanPropDef, { kind: 'facade' }>): void {
    const alongZ = p.side === '+x' || p.side === '-x';
    const out = p.side[0] === '+' ? 1 : -1;
    const put = (key: BatchKey, u: number, y: number, o: number, su: number, sy: number, so: number, color?: number) => {
      if (alongZ) this.batch.add(key, p.plane + out * o, y, u, so, sy, su, {}, color);
      else this.batch.add(key, u, y, p.plane + out * o, su, sy, so, {}, color);
    };
    const rand = rng(Math.round(p.plane * 31 + p.from * 7 + p.bays.length));
    const bw = (p.to - p.from) / p.bays.length;
    const parapet: BatchKey = p.parapet === 'green' ? 'parapetGreen' : p.parapet === 'brick' ? 'parapetBrick' : 'parapetWhite';
    const first = p.firstStorey ?? 0;

    [...p.bays].forEach((bay, i) => {
      const u = p.from + (i + 0.5) * bw;
      if (bay === 'S') {
        const h = STOREY_H * 4 + 0.9;
        put('rawBlock', u, h / 2, 0.16, bw * 0.96, h, 0.32);
        for (let s = 1; s < 4; s++) put('wood', u, s * STOREY_H + 1.5, 0.34, 1.2, 1.3, 0.06);
      }
      if (bay === 'S' || bay === 'D') {
        const o = bay === 'S' ? 0.34 : 0.03;
        put('darkSteel', u, 1.12, o, 1.5, 2.24, 0.06);
        put('glass', u, 1.25, o + 0.03, 1.2, 1.8, 0.05);
        put('slab', u, 2.5, o + 0.55, 2.3, 0.14, 1.2);
      }
      for (let s = first; s < 4; s++) {
        const y = s * STOREY_H;
        const lit: BatchKey = rand() < 0.3 ? 'glassLit' : 'glass';
        if (bay === 'W' || (bay === 'D' && s > 0)) {
          put('frame', u, y + 1.62, 0.02, 1.52, 1.46, 0.06);
          put(lit, u - 0.36, y + 1.62, 0.045, 0.62, 1.28, 0.04);
          put(lit, u + 0.36, y + 1.62, 0.045, 0.62, 1.28, 0.04);
          put('slab', u, y + 0.86, 0.07, 1.66, 0.06, 0.18);
          if (rand() < 0.22) put('white', u, y + 2.02, 0.07, 1.36, 0.48, 0.02); // half-closed blind
        } else if (bay === 'L') {
          const w = bw * 0.94;
          put('recess', u, y + STOREY_H / 2, 0.01, w, STOREY_H - 0.1, 0.04);
          put('frame', u - w * 0.2, y + 1.22, 0.03, 1.0, 2.1, 0.05);
          put(lit, u - w * 0.2, y + 1.22, 0.055, 0.82, 1.92, 0.04);
          put('frame', u + w * 0.22, y + 1.62, 0.03, 1.1, 1.3, 0.05);
          put(lit, u + w * 0.22, y + 1.62, 0.055, 0.92, 1.12, 0.04);
          put('slab', u, y + 0.06, 0.24, w + 0.1, 0.2, 0.52);
          put(parapet, u, y + 0.62, 0.44, w, 0.92, 0.08);
          put('steel', u, y + 1.12, 0.44, w, 0.05, 0.05);
          put('slab', u - w / 2, y + STOREY_H / 2, 0.24, 0.12, STOREY_H, 0.48);
          put('slab', u + w / 2, y + STOREY_H / 2, 0.24, 0.12, STOREY_H, 0.48);
          const roll = rand();
          if (roll < 0.16) {
            put(
              'cloth',
              u + (rand() - 0.5) * 1.2,
              y + 0.75,
              0.5,
              0.9,
              0.72,
              0.03,
              [0xb7472f, 0x7fb2d9, 0xf0cf72, 0xe3ecf2][Math.floor(rand() * 4)]
            );
          } else if (roll < 0.32) {
            // Glazed-in loggia
            for (let k = 0; k < 4; k++) put('glass', u + (k - 1.5) * (w / 4), y + 1.9, 0.44, w / 4 - 0.07, 1.42, 0.03);
          } else if (roll < 0.5) {
            put('wood', u + 0.4, y + 1.16, 0.5, 1.1, 0.18, 0.18);
            this.leafCard(alongZ ? p.plane + out * 0.5 : u + 0.4, y + 1.38, alongZ ? u + 0.4 : p.plane + out * 0.5, 0.75, rand);
          }
        }
      }
    });
    // Eaves and slim roof vents, both visible against the sky in the reference photo
    const len = p.to - p.from;
    put('slab', (p.from + p.to) / 2, STOREY_H * 4 + 0.32, 0.02, len, 0.16, 0.4);
    for (let u = p.from + 3; u < p.to; u += 7.2) put('steel', u, STOREY_H * 4 + 1.5, -2.2, 0.16, 2.6, 0.16);
  }

  private paint(color: number): Paint {
    return { c: color, r: 0.22, m: 0.15 };
  }

  private car(p: Extract<UrbanPropDef, { kind: 'car' }>): void {
    // Side profiles in metres, x = length (front negative), y = height
    const spec = {
      hatch: {
        len: 4.0,
        body: [
          [-2, 0.34],
          [-1.98, 0.68],
          [-1.86, 0.8],
          [-0.95, 0.96],
          [1.88, 0.98],
          [2, 0.8],
          [2, 0.34],
        ],
        cabin: [
          [-1.05, 0.94],
          [-0.32, 1.42],
          [1.3, 1.46],
          [1.82, 0.96],
        ],
        roof: [-0.3, 1.3, 1.46],
      },
      estate: {
        len: 4.6,
        body: [
          [-2.3, 0.32],
          [-2.28, 0.66],
          [-2.12, 0.78],
          [-1.0, 0.94],
          [2.18, 0.97],
          [2.3, 0.8],
          [2.3, 0.32],
        ],
        cabin: [
          [-1.12, 0.92],
          [-0.3, 1.41],
          [1.7, 1.44],
          [2.14, 0.95],
        ],
        roof: [-0.28, 1.7, 1.44],
      },
      van: {
        len: 5.0,
        body: [
          [-2.5, 0.36],
          [-2.48, 0.95],
          [-2.3, 1.12],
          [-1.75, 1.2],
          [2.44, 1.2],
          [2.5, 0.36],
        ],
        cabin: [
          [-1.86, 1.16],
          [-1.16, 1.98],
          [2.44, 2.06],
          [2.46, 1.16],
        ],
        roof: [-1.14, 2.44, 2.06],
      },
    }[p.body];
    const parts: (() => void)[] = [];
    const paint = this.paint(p.color);

    const extrude = (pts: number[][], width: number, bevel: number, mat: Paint) => {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width - bevel * 2,
        bevelEnabled: true,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 2,
        steps: 1,
      });
      geo.translate(0, 0, -(width - bevel * 2) / 2);
      geo.rotateY(-Math.PI / 2); // length axis onto z, front towards -z
      parts.push(() => this.sink.geo(mat, geo, 0, 0, 0));
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: Paint) => {
      parts.push(() => this.sink.box(mat, x, y, z, w, h, d, { bevel: 0.02 }));
    };
    const W = p.body === 'van' ? 1.95 : 1.78;
    extrude(spec.body, W, 0.07, paint);
    extrude(spec.cabin, W - 0.24, 0.06, CAR_GLASS);
    const [r0, r1, ry] = spec.roof;
    box(W - 0.34, 0.06, r1 - r0, 0, ry + 0.05, (r0 + r1) / 2, paint);
    if (p.body === 'van') {
      // Closed cargo body behind the cab
      extrude(
        [
          [-0.45, 1.1],
          [-0.45, 2.02],
          [2.42, 2.06],
          [2.46, 1.1],
        ],
        W - 0.1,
        0.05,
        paint
      );
    } else {
      // B and C pillars split the side glass
      for (const z of [0.42, r1 - 0.12]) box(W - 0.13, 0.46, 0.1, 0, 1.2, z, paint);
    }
    const half = spec.len / 2;
    for (const sx of [-1, 1]) {
      box(0.42, 0.07, 0.05, sx * (W / 2 - 0.32), 0.72, -half - 0.05, WHITE);
      box(0.1, 0.1, 0.18, sx * (W / 2 + 0.07), 0.98, -half * 0.36, paint);
      for (const wz of [-half * 0.64, half * 0.62]) {
        const x = sx * (W / 2 - 0.09);
        parts.push(() => this.sink.geo(TIRE, new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18), x, 0.33, wz, { rz: Math.PI / 2 }));
        parts.push(() => this.sink.geo(STEEL, new THREE.CylinderGeometry(0.19, 0.19, 0.235, 10), x, 0.33, wz, { rz: Math.PI / 2 }));
      }
    }
    box(W - 0.24, 0.07, 0.05, 0, 0.84, half + 0.05, RED);
    for (const z of [-1, 1]) box(W - 0.2, 0.16, 0.08, 0, 0.42, z * (half + 0.05), TIRE);
    this.sink.at(p.x, 0.02, p.z, p.yaw, () => parts.forEach((f) => f()));

    const alongX = Math.abs(Math.sin(p.yaw)) > 0.5;
    const L = spec.len + 0.1;
    const low = p.body === 'van' ? 1.25 : 0.98;
    this.collide(p.x, p.z, alongX ? L : W, alongX ? W : L, 0, low, true);
    const c0 = spec.cabin[0][0] + 0.45;
    const c1 = spec.cabin[3][0] - 0.1;
    const mid = (c0 + c1) / 2;
    // Local +z maps to (sin yaw, cos yaw)
    this.collide(
      p.x + Math.sin(p.yaw) * mid,
      p.z + Math.cos(p.yaw) * mid,
      alongX ? c1 - c0 : W - 0.24,
      alongX ? W - 0.24 : c1 - c0,
      0,
      ry + 0.08,
      true
    );
  }

  private motorbike(p: Extract<UrbanPropDef, { kind: 'motorbike' }>): void {
    this.sink.at(p.x, 0.02, p.z, p.yaw, () => this.bikeParts(this.paint(p.color)), 0.12);
    const alongX = Math.abs(Math.sin(p.yaw)) > 0.7;
    this.collide(p.x, p.z, alongX ? 1.7 : 0.6, alongX ? 0.6 : 1.7, 0, 0.95, true);
  }

  private bikeParts(paint: Paint): void {
    const add = (geo: THREE.BufferGeometry, mat: Paint, x: number, y: number, z: number, rx = 0) =>
      this.sink.geo(mat, geo, x, y, z, { rx });
    for (const z of [-0.62, 0.62]) {
      const wheel = new THREE.TorusGeometry(0.25, 0.07, 8, 18);
      wheel.rotateY(Math.PI / 2);
      add(wheel, TIRE, 0, 0.32, z);
    }
    add(new THREE.BoxGeometry(0.26, 0.34, 0.62), DARK, 0, 0.5, 0);
    add(new THREE.BoxGeometry(0.3, 0.24, 0.5), paint, 0, 0.8, -0.14, 0.12);
    add(new THREE.BoxGeometry(0.26, 0.1, 0.62), TIRE, 0, 0.82, 0.42, -0.1);
    add(new THREE.BoxGeometry(0.06, 0.7, 0.06), STEEL, 0, 0.66, -0.56, -0.4);
    add(new THREE.BoxGeometry(0.66, 0.05, 0.05), DARK, 0, 1.02, -0.42);
    add(new THREE.BoxGeometry(0.2, 0.2, 0.1), WHITE, 0, 0.88, -0.58);
  }

  private pine(p: Extract<UrbanPropDef, { kind: 'pine' }>): void {
    const rand = rng(p.seed);
    const lean = (rand() - 0.5) * 0.08;
    this.sink.geo(BARK, new THREE.CylinderGeometry(0.12, 0.36, p.height * 0.94, 10, 6), p.x, p.height * 0.47, p.z, { rz: lean });
    this.collide(p.x, p.z, 0.72, 0.72, 0, p.height, false, 'wood');

    // Whorls of branches, each ending in a fan of needle cards
    const base = p.height * 0.3;
    const whorls = 9;
    for (let w = 0; w < whorls; w++) {
      const t = w / (whorls - 1);
      const y = base + t * (p.height * 0.66);
      const reach = (1 - t * 0.78) * p.height * 0.36;
      const n = 6 - Math.floor(t * 2);
      const offset = rand() * 6;
      for (let b = 0; b < n; b++) {
        const a = offset + (b / n) * Math.PI * 2 + (rand() - 0.5) * 0.5;
        const len = reach * (0.75 + rand() * 0.4);
        const rise = 0.1 + rand() * 0.22;
        const cx = p.x + Math.cos(a) * len * 0.5;
        const cz = p.z + Math.sin(a) * len * 0.5;
        this.batch.add('bark', cx, y + len * rise * 0.5, cz, len, 0.09, 0.09, { y: -a, z: rise });
        for (let c = 0; c < 5; c++) {
          const r = len * (0.42 + c * 0.16);
          const s = p.height * (0.17 + rand() * 0.07);
          this.sink.cards(
            'needle',
            this.cardMatrix(
              p.x + Math.cos(a) * r + (rand() - 0.5) * 0.9,
              y + r * rise + (rand() - 0.3) * 0.7,
              p.z + Math.sin(a) * r + (rand() - 0.5) * 0.9,
              s,
              rand
            )
          );
        }
      }
    }
    for (let c = 0; c < 6; c++) {
      this.sink.cards('needle', this.cardMatrix(p.x, p.height * (0.95 + rand() * 0.07), p.z, p.height * 0.16, rand));
    }
  }

  private bush(p: Extract<UrbanPropDef, { kind: 'bush' }>): void {
    const rand = rng(p.seed);
    const count = Math.round(16 * p.radius + 8);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * p.radius * 0.7;
      this.sink.cards(
        'leaf',
        this.cardMatrix(p.x + Math.cos(a) * r, 0.35 + rand() * p.radius * 1.1, p.z + Math.sin(a) * r, p.radius * 1.15, rand)
      );
    }
  }

  private leafCard(x: number, y: number, z: number, size: number, rand: () => number): void {
    this.sink.cards('leaf', this.cardMatrix(x, y, z, size, rand));
  }

  private cardMatrix(x: number, y: number, z: number, size: number, rand: () => number): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 2.2, rand() * Math.PI * 2, (rand() - 0.5) * 1.2));
    const s = size * (0.8 + rand() * 0.45);
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
  }

  private scaffold(p: Extract<UrbanPropDef, { kind: 'scaffold' }>): void {
    const n = Math.max(1, Math.round((p.maxZ - p.minZ) / 2.6));
    const step = (p.maxZ - p.minZ) / n;
    const depth = p.maxX - p.minX;
    for (let i = 0; i <= n; i++) {
      const z = p.minZ + i * step;
      for (const x of [p.minX, p.maxX]) this.batch.add('steel', x, p.height / 2, z, 0.06, p.height, 0.06);
      for (let y = STOREY_H; y <= p.height; y += STOREY_H) {
        this.batch.add('steel', (p.minX + p.maxX) / 2, y - 0.12, z, depth, 0.05, 0.05);
      }
    }
    for (let y = STOREY_H; y <= p.height; y += STOREY_H) {
      this.batch.add('steel', p.maxX, y - 0.12, (p.minZ + p.maxZ) / 2, 0.05, 0.05, p.maxZ - p.minZ);
      if (y + 1 < p.height) this.batch.add('steel', p.maxX, y + 1.0, (p.minZ + p.maxZ) / 2, 0.05, 0.05, p.maxZ - p.minZ);
    }
    const levels = Math.floor(p.height / STOREY_H);
    for (let i = 0; i < n; i += 2) {
      for (let l = 0; l < levels; l++) {
        const dir = (i / 2 + l) % 2 === 0 ? 1 : -1;
        this.batch.add('steel', p.maxX, (l + 0.5) * STOREY_H, p.minZ + (i + 0.5) * step, 0.04, 0.04, Math.hypot(step, STOREY_H), {
          x: dir * Math.atan2(STOREY_H, step),
        });
      }
    }
  }

  private streetLamp(p: Extract<UrbanPropDef, { kind: 'street_lamp' }>): void {
    const dx = Math.sin(p.yaw);
    const dz = Math.cos(p.yaw);
    this.batch.add('steel', p.x, 3.9, p.z, 0.13, 7.8, 0.13);
    this.batch.add('steel', p.x + dx * 1.1, 7.95, p.z + dz * 1.1, 0.08, 0.08, 2.3, { y: p.yaw, x: -0.12 });
    this.batch.add('darkSteel', p.x + dx * 2.4, 8.06, p.z + dz * 2.4, 0.3, 0.1, 0.8, { y: p.yaw });
    this.batch.add('lamp', p.x + dx * 2.4, 7.99, p.z + dz * 2.4, 0.22, 0.06, 0.66, { y: p.yaw });
    this.collide(p.x, p.z, 0.2, 0.2, 0, 7.8);
  }

  private noStoppingSign(p: Extract<UrbanPropDef, { kind: 'no_stopping_sign' }>): void {
    const nx = Math.sin(p.yaw);
    const nz = Math.cos(p.yaw);
    for (let i = 0; i < 6; i++) {
      this.batch.add(i % 2 ? 'red' : 'white', p.x, 0.25 + i * 0.45, p.z, 0.07, 0.45, 0.07);
    }
    const face = (o: number, yaw: number) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(p.x + nx * o, 2.5, p.z + nz * o),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
        new THREE.Vector3(0.64, 0.64, 0.64)
      );
    this.sink.cards('sign', face(0.06, p.yaw));
    this.sink.geo(STEEL, new THREE.CylinderGeometry(0.32, 0.32, 0.015, 24), p.x + nx * 0.045, 2.5, p.z + nz * 0.045, {
      rx: Math.PI / 2,
      ry: p.yaw,
    });
    this.batch.add('white', p.x + nx * 0.05, 2.0, p.z + nz * 0.05, 0.56, 0.26, 0.02, { y: p.yaw });
    this.batch.add('darkSteel', p.x, 0.07, p.z, 0.7, 0.14, 0.4, { y: p.yaw });
  }

  private hydrant(p: Extract<UrbanPropDef, { kind: 'hydrant' }>): void {
    this.sink.geo(STEEL, new THREE.CylinderGeometry(0.09, 0.1, 0.78, 14), p.x, 0.39, p.z);
    this.sink.geo(BLUE, new THREE.CylinderGeometry(0.13, 0.14, 0.32, 14), p.x, 0.92, p.z);
    this.sink.geo(BLUE, new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), p.x, 1.08, p.z);
    this.sink.geo(BLUE, new THREE.CylinderGeometry(0.07, 0.07, 0.46, 12), p.x, 0.94, p.z, { rx: Math.PI / 2 });
    this.collide(p.x, p.z, 0.3, 0.3, 0, 1.15, true);
  }

  private bench(p: Extract<UrbanPropDef, { kind: 'bench' }>): void {
    const s = Math.sin(p.yaw);
    const c = Math.cos(p.yaw);
    const add = (key: BatchKey, lx: number, y: number, lz: number, w: number, h: number, d: number, rx = 0) =>
      this.batch.add(key, p.x + lx * c + lz * s, y, p.z - lx * s + lz * c, w, h, d, { y: p.yaw, x: rx });
    for (let i = 0; i < 3; i++) add('wood', 0, 0.46, -0.16 + i * 0.16, 1.8, 0.05, 0.13);
    for (let i = 0; i < 2; i++) add('wood', 0, 0.68 + i * 0.2, -0.28 - i * 0.05, 1.8, 0.13, 0.05, -0.2);
    for (const lx of [-0.75, 0.75]) add('darkSteel', lx, 0.23, 0, 0.08, 0.46, 0.4);
    const alongX = Math.abs(c) > 0.7;
    this.collide(p.x, p.z, alongX ? 1.8 : 0.6, alongX ? 0.6 : 1.8, 0, 0.5, true);
  }

  private bins(p: Extract<UrbanPropDef, { kind: 'bins' }>): void {
    // Vienna's lid colours: residual waste, paper, plastics, organic
    const lids = [0x2c3742, 0xb7472f, 0xf0cf72, 0x8a6a52];
    for (let i = 0; i < p.count; i++) {
      const x = p.x + (i - (p.count - 1) / 2) * 1.5;
      this.batch.add('binBody', x, 0.62, p.z, 1.32, 0.98, 1.0, {}, 0xe6ebee);
      this.batch.add('binBody', x, 1.17, p.z, 1.36, 0.14, 1.06, { x: 0.06 }, lids[i % lids.length]);
      for (const wx of [-0.5, 0.5]) this.batch.add('darkSteel', x + wx, 0.09, p.z, 0.1, 0.16, 0.8);
    }
    this.collide(p.x, p.z, p.count * 1.5 - 0.14, 1.06, 0, 1.24, true);
  }

  private carpetBar(p: Extract<UrbanPropDef, { kind: 'carpet_bar' }>): void {
    const alongX = p.axis === 'x';
    const len = 3.2;
    for (const e of [-len / 2, len / 2]) {
      const x = p.x + (alongX ? e : 0);
      const z = p.z + (alongX ? 0 : e);
      this.batch.add('darkSteel', x, 0.95, z, 0.09, 1.9, 0.09);
      this.collide(x, z, 0.14, 0.14, 0, 1.9);
    }
    for (const y of [1.35, 1.88]) {
      this.batch.add('darkSteel', p.x, y, p.z, alongX ? len : 0.08, 0.08, alongX ? 0.08 : len);
    }
    // Slide under it, or vault over it
    this.collide(p.x, p.z, alongX ? len : 0.1, alongX ? 0.1 : len, 1.3, 1.92, true);
  }

  private skip(p: Extract<UrbanPropDef, { kind: 'skip' }>): void {
    const shape = new THREE.Shape(
      [
        [-1.2, 0.1],
        [-1.9, 1.35],
        [1.9, 1.35],
        [1.2, 0.1],
      ].map(([x, y]) => new THREE.Vector2(x, y))
    );
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: false });
    geo.translate(0, 0, -0.85);
    if (p.axis === 'z') geo.rotateY(Math.PI / 2);
    this.sink.geo(this.paint(this.accent.main), geo, p.x, 0, p.z);
    const rand = rng(41);
    for (let i = 0; i < 16; i++) {
      const a = (rand() - 0.5) * 3;
      const b = (rand() - 0.5) * 1.2;
      this.batch.add(
        i % 3 ? 'rawBlock' : 'wood',
        p.x + (p.axis === 'x' ? a : b),
        1.38 + rand() * 0.12,
        p.z + (p.axis === 'x' ? b : a),
        0.5 + rand() * 0.4,
        0.2,
        0.3,
        { y: rand() * 3, z: (rand() - 0.5) * 0.6 }
      );
    }
    this.collide(p.x, p.z, p.axis === 'x' ? 3.7 : 1.7, p.axis === 'x' ? 1.7 : 3.7, 0, 1.42, true);
  }

  private siteFence(p: Extract<UrbanPropDef, { kind: 'site_fence' }>): void {
    const alongX = p.axis === 'x';
    const panels = Math.max(1, Math.round(p.length / 2));
    const step = p.length / panels;
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), alongX ? 0 : Math.PI / 2);
    for (let i = 0; i < panels; i++) {
      const e = -p.length / 2 + (i + 0.5) * step;
      this.sink.cards(
        'fence',
        new THREE.Matrix4().compose(
          new THREE.Vector3(p.x + (alongX ? e : 0), 1.1, p.z + (alongX ? 0 : e)),
          turn,
          new THREE.Vector3(step, 2, 1)
        )
      );
    }
    const n = Math.max(1, Math.round(p.length / 3.5));
    for (let i = 0; i <= n; i++) {
      const e = -p.length / 2 + (i / n) * p.length;
      const x = p.x + (alongX ? e : 0);
      const z = p.z + (alongX ? 0 : e);
      this.batch.add('steel', x, 1.05, z, 0.06, 2.1, 0.06);
      this.batch.add('slab', x, 0.08, z, alongX ? 0.3 : 0.75, 0.16, alongX ? 0.75 : 0.3);
    }
  }

  private swing(p: Extract<UrbanPropDef, { kind: 'swing' }>): void {
    for (const e of [-1.9, 1.9]) {
      for (const s of [-1, 1]) this.batch.add('red', p.x + e, 1.15, p.z + s * 0.5, 0.1, 2.45, 0.1, { x: s * -0.42 });
      this.collide(p.x + e, p.z, 0.2, 1.6, 0, 2.2);
    }
    this.batch.add('red', p.x, 2.25, p.z, 4, 0.1, 0.1);
    for (const sx of [-0.8, 0.8]) {
      for (const c of [-0.22, 0.22]) this.batch.add('darkSteel', p.x + sx + c, 1.38, p.z, 0.02, 1.7, 0.02);
      this.batch.add('darkSteel', p.x + sx, 0.52, p.z, 0.5, 0.05, 0.22);
    }
  }
}
