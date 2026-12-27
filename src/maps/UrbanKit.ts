import * as THREE from 'three';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { FacadeSide, MapPropDef, MaterialTag, UrbanPropDef } from './MapTypes';

export const STOREY_H = 2.9;

export const VIENNA_LIGHT = {
  sky: 0x6ea8ec,
  haze: 0xbdd5ee,
  // Midday sun from the south-east, so the shadows fall across the street towards the north wing
  sunPosition: [20, 52, 38] as const,
  shadowExtent: 54,
};

type UrbanMaterialTag = Extract<
  MaterialTag,
  'plaster_white' | 'plaster_beige' | 'raw_block' | 'asphalt' | 'paving' | 'grass' | 'hedge' | 'wood'
>;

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

function canvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, rand: () => number) => void,
  seed = 7
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!, rng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, rand: () => number, count: number, colors: string[], max: number): void {
  const s = ctx.canvas.width;
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(rand() * colors.length)];
    const r = 0.5 + rand() * max;
    ctx.fillRect(rand() * s, rand() * s, r, r);
  }
}

function plaster(base: string, joint: string, seed: number): THREE.CanvasTexture {
  return canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);
    // Broad weathering, then fine grain
    for (let i = 0; i < 26; i++) {
      const x = rand() * 512;
      const g = ctx.createLinearGradient(x, 0, x + 40, 0);
      g.addColorStop(0, 'rgba(90,80,60,0)');
      g.addColorStop(0.5, `rgba(90,80,60,${0.015 + rand() * 0.03})`);
      g.addColorStop(1, 'rgba(90,80,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 40, 512);
    }
    speckle(ctx, rand, 5200, ['rgba(255,255,255,0.10)', 'rgba(70,60,45,0.07)'], 2);
    ctx.fillStyle = joint;
    ctx.fillRect(0, 0, 512, 3);
    ctx.fillRect(0, 0, 3, 512);
  }, seed);
}

export function createUrbanMaterials(): Record<UrbanMaterialTag, THREE.MeshStandardMaterial> {
  const rawBlock = canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = '#b9b2a2';
    ctx.fillRect(0, 0, 512, 512);
    for (let row = 0; row < 8; row++) {
      for (let col = -1; col < 5; col++) {
        const v = 178 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgb(${v},${v - 5},${v - 20})`;
        ctx.fillRect(col * 112 + (row % 2) * 56 + 2, row * 64 + 2, 108, 60);
      }
    }
    speckle(ctx, rand, 2600, ['rgba(255,255,255,0.12)', 'rgba(60,50,40,0.12)'], 3);
  }, 11);
  const asphalt = canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = '#8d8a84';
    ctx.fillRect(0, 0, 512, 512);
    speckle(ctx, rand, 15000, ['rgba(255,250,235,0.14)', 'rgba(20,20,22,0.18)', 'rgba(120,112,98,0.3)'], 2.2);
    ctx.strokeStyle = 'rgba(40,40,42,0.35)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      let x = rand() * 512;
      let y = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 9; k++) ctx.lineTo((x += (rand() - 0.4) * 46), (y += (rand() - 0.5) * 46));
      ctx.stroke();
    }
  }, 13);
  const paving = canvasTexture(256, (ctx, rand) => {
    ctx.fillStyle = '#b7b2a8';
    ctx.fillRect(0, 0, 256, 256);
    speckle(ctx, rand, 3000, ['rgba(255,255,255,0.14)', 'rgba(50,46,40,0.12)'], 2);
    ctx.strokeStyle = 'rgba(70,66,58,0.3)';
    ctx.strokeRect(0, 0, 256, 256);
  }, 17);
  const grass = canvasTexture(512, (ctx, rand) => {
    ctx.fillStyle = '#5c8238';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      ctx.strokeStyle = ['#6f9a42', '#4c7030', '#7fa650', '#587c35', '#8a9a55'][Math.floor(rand() * 5)];
      ctx.globalAlpha = 0.55;
      const x = rand() * 512;
      const y = rand() * 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 5, y - 3 - rand() * 7);
      ctx.stroke();
    }
  }, 19);
  const hedge = canvasTexture(256, (ctx, rand) => {
    ctx.fillStyle = '#2f4a22';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = ['#3f6329', '#547c34', '#6b9440', '#2a431e', '#48702f'][Math.floor(rand() * 5)];
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, 2 + rand() * 4, 1.4 + rand() * 2, rand() * 3, 0, 7);
      ctx.fill();
    }
  }, 23);
  const wood = canvasTexture(256, (ctx, rand) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = ['#c69a63', '#b98b54', '#d0a670', '#bd9059'][Math.floor(rand() * 4)];
      ctx.fillRect(0, i * 32, 256, 31);
      ctx.fillStyle = 'rgba(80,50,20,0.55)';
      ctx.fillRect(0, i * 32 + 30, 256, 2);
    }
    speckle(ctx, rand, 900, ['rgba(90,60,25,0.25)'], 3);
  }, 29);
  const std = (map: THREE.Texture, roughness: number) => new THREE.MeshStandardMaterial({ map, roughness, metalness: 0 });
  return {
    plaster_white: std(plaster('#eeece4', 'rgba(80,74,60,0.28)', 3), 0.92),
    plaster_beige: std(plaster('#e9ddc2', 'rgba(90,76,50,0.3)', 5), 0.92),
    raw_block: std(rawBlock, 0.95),
    asphalt: std(asphalt, 0.96),
    paving: std(paving, 0.94),
    grass: std(grass, 1),
    hedge: std(hedge, 1),
    wood: std(wood, 0.85),
  };
}

type BatchKey =
  | 'frame' | 'glass' | 'glassLit' | 'recess' | 'slab' | 'parapetWhite' | 'parapetGreen' | 'parapetBrick'
  | 'cloth' | 'steel' | 'darkSteel' | 'rawBlock' | 'wood' | 'bark' | 'binBody' | 'lamp' | 'blue' | 'red' | 'white';

interface BoxInstance {
  matrix: THREE.Matrix4;
  color?: number;
}

/** Collects small unit boxes per material so a whole facade costs a handful of draw calls. */
class BoxBatch {
  private items = new Map<BatchKey, BoxInstance[]>();
  private pos = new THREE.Vector3();
  private scale = new THREE.Vector3();
  private quat = new THREE.Quaternion();
  private euler = new THREE.Euler();

  add(
    key: BatchKey,
    x: number, y: number, z: number,
    w: number, h: number, d: number,
    rot: { x?: number; y?: number; z?: number } = {},
    color?: number
  ): void {
    this.euler.set(rot.x ?? 0, rot.y ?? 0, rot.z ?? 0, 'YXZ');
    const matrix = new THREE.Matrix4().compose(
      this.pos.set(x, y, z),
      this.quat.setFromEuler(this.euler),
      this.scale.set(w, h, d)
    );
    const list = this.items.get(key);
    if (list) list.push({ matrix, color });
    else this.items.set(key, [{ matrix, color }]);
  }

  flush(group: THREE.Group, materials: Record<BatchKey, THREE.Material>, noShadow: Set<BatchKey>): void {
    const tint = new THREE.Color();
    for (const [key, list] of this.items) {
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), materials[key], list.length);
      list.forEach((it, i) => {
        mesh.setMatrixAt(i, it.matrix);
        if (list.some((l) => l.color !== undefined)) mesh.setColorAt(i, tint.setHex(it.color ?? 0xffffff));
      });
      mesh.castShadow = !noShadow.has(key);
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.items.clear();
  }
}

const NO_SHADOW = new Set<BatchKey>(['glass', 'glassLit', 'recess', 'frame', 'lamp', 'white', 'blue', 'red']);

export class UrbanKit {
  private group!: THREE.Group;
  private world!: CollisionWorld;
  private batch = new BoxBatch();
  private mats: Record<BatchKey, THREE.MeshStandardMaterial>;
  private needleMat: THREE.MeshStandardMaterial;
  private leafMat: THREE.MeshStandardMaterial;
  private fenceMat: THREE.MeshStandardMaterial;
  private tireMat = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 });
  private carGlassMat = new THREE.MeshStandardMaterial({ color: 0x1b2229, roughness: 0.12, metalness: 0.5 });
  private paintMats = new Map<number, THREE.MeshStandardMaterial>();
  private signMat: THREE.MeshStandardMaterial;
  private sky: THREE.Mesh | null = null;
  private needles: THREE.Matrix4[] = [];
  private leaves: THREE.Matrix4[] = [];

  constructor(shared: Record<MaterialTag, THREE.MeshStandardMaterial>) {
    const m = (color: number, roughness = 0.8, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });
    this.mats = {
      frame: m(0xf7f7f4, 0.6),
      glass: m(0x35424d, 0.12, 0.35),
      glassLit: m(0x43505a, 0.15, 0.3),
      recess: m(0x9a9588, 0.95),
      slab: m(0xd9d5ca, 0.9),
      parapetWhite: m(0xe9e8e2, 0.85),
      parapetGreen: m(0xb9c4ae, 0.85),
      parapetBrick: m(0x9c5146, 0.85),
      cloth: m(0xffffff, 0.95),
      steel: m(0xb4b8bc, 0.45, 0.7),
      darkSteel: m(0x3b4046, 0.55, 0.5),
      rawBlock: shared.raw_block,
      wood: shared.wood,
      bark: m(0x6a5442, 1),
      binBody: m(0xffffff, 0.7),
      lamp: m(0xf4f1e6, 0.5),
      blue: m(0x1f5fae, 0.45),
      red: m(0xc3261c, 0.45),
      white: m(0xffffff, 0.8),
    };
    this.mats.glassLit.emissive.setHex(0xffb65c);
    this.mats.lamp.emissive.setHex(0xffdf9e);

    const needleTex = canvasTexture(256, (ctx, rand) => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.lineCap = 'round';
      for (let i = 0; i < 620; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 78;
        const x = 128 + Math.cos(a) * r;
        const y = 128 + Math.sin(a) * r;
        const dir = a + (rand() - 0.5) * 1.5;
        const len = 18 + rand() * 26;
        ctx.strokeStyle = ['#2f4a2a', '#3d5c33', '#4d6d3c', '#263e24', '#5f7a45'][Math.floor(rand() * 5)];
        ctx.lineWidth = 1.6 + rand() * 1.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(dir) * len, y + Math.sin(dir) * len);
        ctx.stroke();
      }
    }, 31);
    const leafTex = canvasTexture(256, (ctx, rand) => {
      ctx.clearRect(0, 0, 256, 256);
      for (let i = 0; i < 420; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 112;
        ctx.fillStyle = ['#4f7a31', '#6b9440', '#3d6128', '#83a94f', '#58853a'][Math.floor(rand() * 5)];
        ctx.beginPath();
        ctx.ellipse(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 5 + rand() * 6, 3 + rand() * 3, rand() * 3, 0, 7);
        ctx.fill();
      }
    }, 37);
    const foliage = (map: THREE.Texture) =>
      new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
    this.needleMat = foliage(needleTex);
    this.leafMat = foliage(leafTex);
    this.fenceMat = foliage(canvasTexture(128, (ctx) => {
      ctx.clearRect(0, 0, 128, 128);
      ctx.fillStyle = '#aab0b5';
      for (let i = 0; i < 128; i += 16) ctx.fillRect(i, 0, 3, 128);
      for (let i = 0; i < 128; i += 42) ctx.fillRect(0, i, 128, 3);
    }));
    this.fenceMat.alphaTest = 0.12; // thin wires fade out in the mip chain otherwise
    this.signMat = new THREE.MeshStandardMaterial({
      map: canvasTexture(256, (ctx) => {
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
      }),
      roughness: 0.5,
    });
  }

  begin(group: THREE.Group, world: CollisionWorld): void {
    this.group = group;
    this.world = world;
    this.needles = [];
    this.leaves = [];
    this.sky = null;
  }

  finish(withSky: boolean): void {
    this.batch.flush(this.group, this.mats, NO_SHADOW);
    this.flushCards(this.needles, this.needleMat);
    this.flushCards(this.leaves, this.leafMat);
    if (withSky) this.buildSky();
  }

  setNight(night: boolean): void {
    this.mats.glassLit.emissiveIntensity = night ? 1.5 : 0;
    this.mats.lamp.emissiveIntensity = night ? 3 : 0;
    if (this.sky) this.sky.visible = !night;
  }

  /** Returns false when the prop does not belong to this kit. */
  build(prop: MapPropDef): boolean {
    switch (prop.kind) {
      case 'facade': this.facade(prop); return true;
      case 'car': this.car(prop); return true;
      case 'motorbike': this.motorbike(prop); return true;
      case 'pine': this.pine(prop); return true;
      case 'bush': this.bush(prop); return true;
      case 'scaffold': this.scaffold(prop); return true;
      case 'street_lamp': this.streetLamp(prop); return true;
      case 'no_stopping_sign': this.noStoppingSign(prop); return true;
      case 'hydrant': this.hydrant(prop); return true;
      case 'bench': this.bench(prop); return true;
      case 'bins': this.bins(prop); return true;
      case 'carpet_bar': this.carpetBar(prop); return true;
      case 'skip': this.skip(prop); return true;
      case 'site_fence': this.siteFence(prop); return true;
      case 'swing': this.swing(prop); return true;
      default: return false;
    }
  }

  private collide(x: number, z: number, w: number, d: number, y0: number, y1: number, vaultable = false): void {
    this.world.addBox({
      minX: x - w / 2, maxX: x + w / 2, minY: y0, maxY: y1, minZ: z - d / 2, maxZ: z + d / 2, vaultable,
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
    const parapet: BatchKey =
      p.parapet === 'green' ? 'parapetGreen' : p.parapet === 'brick' ? 'parapetBrick' : 'parapetWhite';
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
            put('cloth', u + (rand() - 0.5) * 1.2, y + 0.75, 0.5, 0.9, 0.72, 0.03,
              [0xe2603a, 0x3f78b8, 0xe8c14a, 0xc9d8e6][Math.floor(rand() * 4)]);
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

  private paint(color: number): THREE.MeshStandardMaterial {
    let mat = this.paintMats.get(color);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.45 });
      this.paintMats.set(color, mat);
    }
    return mat;
  }

  private car(p: Extract<UrbanPropDef, { kind: 'car' }>): void {
    // Side profiles in metres, x = length (front negative), y = height
    const spec = {
      hatch: {
        len: 4.0,
        body: [[-2, 0.34], [-1.98, 0.68], [-1.86, 0.8], [-0.95, 0.96], [1.88, 0.98], [2, 0.8], [2, 0.34]],
        cabin: [[-1.05, 0.94], [-0.32, 1.42], [1.3, 1.46], [1.82, 0.96]],
        roof: [-0.3, 1.3, 1.46],
      },
      estate: {
        len: 4.6,
        body: [[-2.3, 0.32], [-2.28, 0.66], [-2.12, 0.78], [-1.0, 0.94], [2.18, 0.97], [2.3, 0.8], [2.3, 0.32]],
        cabin: [[-1.12, 0.92], [-0.3, 1.41], [1.7, 1.44], [2.14, 0.95]],
        roof: [-0.28, 1.7, 1.44],
      },
      van: {
        len: 5.0,
        body: [[-2.5, 0.36], [-2.48, 0.95], [-2.3, 1.12], [-1.75, 1.2], [2.44, 1.2], [2.5, 0.36]],
        cabin: [[-1.86, 1.16], [-1.16, 1.98], [2.44, 2.06], [2.46, 1.16]],
        roof: [-1.14, 2.44, 2.06],
      },
    }[p.body];
    const g = new THREE.Group();
    g.position.set(p.x, 0.02, p.z);
    g.rotation.y = p.yaw;
    const paint = this.paint(p.color);

    const extrude = (pts: number[][], width: number, bevel: number, mat: THREE.Material) => {
      const shape = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: width - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps: 1,
      });
      geo.translate(0, 0, -(width - bevel * 2) / 2);
      geo.rotateY(-Math.PI / 2); // length axis onto z, front towards -z
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      g.add(mesh);
    };
    const W = p.body === 'van' ? 1.95 : 1.78;
    extrude(spec.body, W, 0.07, paint);
    extrude(spec.cabin, W - 0.24, 0.06, this.carGlassMat);
    const [r0, r1, ry] = spec.roof;
    box(W - 0.34, 0.06, r1 - r0, 0, ry + 0.05, (r0 + r1) / 2, paint);
    if (p.body === 'van') {
      // Closed cargo body behind the cab
      extrude([[-0.45, 1.1], [-0.45, 2.02], [2.42, 2.06], [2.46, 1.1]], W - 0.1, 0.05, paint);
    } else {
      // B and C pillars split the side glass
      for (const z of [0.42, r1 - 0.12]) box(W - 0.13, 0.46, 0.1, 0, 1.2, z, paint);
    }
    const half = spec.len / 2;
    for (const sx of [-1, 1]) {
      box(0.36, 0.13, 0.05, sx * (W / 2 - 0.3), 0.7, -half - 0.05, this.mats.white);
      box(0.3, 0.15, 0.05, sx * (W / 2 - 0.26), 0.82, half + 0.05, this.mats.red);
      box(0.1, 0.1, 0.18, sx * (W / 2 + 0.07), 0.98, -half * 0.36, paint);
      for (const wz of [-half * 0.64, half * 0.62]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18), this.tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.position.set(sx * (W / 2 - 0.09), 0.33, wz);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.235, 10), this.mats.steel);
        rim.rotation.z = Math.PI / 2;
        rim.position.copy(tire.position);
        g.add(tire, rim);
      }
    }
    box(0.5, 0.12, 0.04, 0, 0.5, half + 0.08, this.mats.white);
    box(0.5, 0.12, 0.04, 0, 0.48, -half - 0.08, this.mats.white);
    this.group.add(g);

    const alongX = Math.abs(Math.sin(p.yaw)) > 0.5;
    const L = spec.len + 0.1;
    const low = p.body === 'van' ? 1.25 : 0.98;
    this.collide(p.x, p.z, alongX ? L : W, alongX ? W : L, 0, low, true);
    const c0 = spec.cabin[0][0] + 0.45;
    const c1 = spec.cabin[3][0] - 0.1;
    const mid = (c0 + c1) / 2;
    // Local +z maps to (sin yaw, cos yaw)
    this.collide(
      p.x + Math.sin(p.yaw) * mid, p.z + Math.cos(p.yaw) * mid,
      alongX ? c1 - c0 : W - 0.24, alongX ? W - 0.24 : c1 - c0, 0, ry + 0.08, true
    );
  }

  private motorbike(p: Extract<UrbanPropDef, { kind: 'motorbike' }>): void {
    const g = new THREE.Group();
    g.position.set(p.x, 0.02, p.z);
    g.rotation.set(0, p.yaw, 0.12);
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.rotation.x = rx;
      m.castShadow = true;
      g.add(m);
    };
    for (const z of [-0.62, 0.62]) {
      const wheel = new THREE.TorusGeometry(0.25, 0.07, 8, 18);
      wheel.rotateY(Math.PI / 2);
      add(wheel, this.tireMat, 0, 0.32, z);
    }
    add(new THREE.BoxGeometry(0.26, 0.34, 0.62), this.mats.darkSteel, 0, 0.5, 0);
    add(new THREE.BoxGeometry(0.3, 0.24, 0.5), this.paint(p.color), 0, 0.8, -0.14, 0.12);
    add(new THREE.BoxGeometry(0.26, 0.1, 0.62), this.tireMat, 0, 0.82, 0.42, -0.1);
    add(new THREE.BoxGeometry(0.06, 0.7, 0.06), this.mats.steel, 0, 0.66, -0.56, -0.4);
    add(new THREE.BoxGeometry(0.66, 0.05, 0.05), this.mats.darkSteel, 0, 1.02, -0.42);
    add(new THREE.BoxGeometry(0.2, 0.2, 0.1), this.mats.white, 0, 0.88, -0.58);
    this.group.add(g);
    const alongX = Math.abs(Math.sin(p.yaw)) > 0.7;
    this.collide(p.x, p.z, alongX ? 1.7 : 0.6, alongX ? 0.6 : 1.7, 0, 0.95, true);
  }

  private pine(p: Extract<UrbanPropDef, { kind: 'pine' }>): void {
    const rand = rng(p.seed);
    const lean = (rand() - 0.5) * 0.08;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.36, p.height * 0.94, 10, 6), this.mats.bark);
    trunk.position.set(p.x, p.height * 0.47, p.z);
    trunk.rotation.z = lean;
    trunk.castShadow = true;
    this.group.add(trunk);
    this.collide(p.x, p.z, 0.72, 0.72, 0, p.height);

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
          this.needles.push(this.cardMatrix(
            p.x + Math.cos(a) * r + (rand() - 0.5) * 0.9,
            y + r * rise + (rand() - 0.3) * 0.7,
            p.z + Math.sin(a) * r + (rand() - 0.5) * 0.9,
            s, rand
          ));
        }
      }
    }
    for (let c = 0; c < 6; c++) {
      this.needles.push(this.cardMatrix(p.x, p.height * (0.95 + rand() * 0.07), p.z, p.height * 0.16, rand));
    }
  }

  private bush(p: Extract<UrbanPropDef, { kind: 'bush' }>): void {
    const rand = rng(p.seed);
    const count = Math.round(16 * p.radius + 8);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand()) * p.radius * 0.7;
      this.leaves.push(this.cardMatrix(
        p.x + Math.cos(a) * r, 0.35 + rand() * p.radius * 1.1, p.z + Math.sin(a) * r, p.radius * 1.15, rand
      ));
    }
  }

  private leafCard(x: number, y: number, z: number, size: number, rand: () => number): void {
    this.leaves.push(this.cardMatrix(x, y, z, size, rand));
  }

  private cardMatrix(x: number, y: number, z: number, size: number, rand: () => number): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler((rand() - 0.5) * 2.2, rand() * Math.PI * 2, (rand() - 0.5) * 1.2)
    );
    const s = size * (0.8 + rand() * 0.45);
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s));
  }

  private flushCards(list: THREE.Matrix4[], mat: THREE.Material): void {
    if (list.length === 0) return;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, list.length);
    list.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    this.group.add(mesh);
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
        this.batch.add(
          'steel', p.maxX, (l + 0.5) * STOREY_H, p.minZ + (i + 0.5) * step,
          0.04, 0.04, Math.hypot(step, STOREY_H), { x: dir * Math.atan2(STOREY_H, step) }
        );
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
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), this.signMat);
    disc.position.set(p.x + nx * 0.06, 2.5, p.z + nz * 0.06);
    disc.rotation.y = p.yaw;
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.32, 28), this.mats.steel);
    back.position.set(p.x + nx * 0.045, 2.5, p.z + nz * 0.045);
    back.rotation.y = p.yaw + Math.PI;
    this.group.add(disc, back);
    this.batch.add('white', p.x + nx * 0.05, 2.0, p.z + nz * 0.05, 0.56, 0.26, 0.02, { y: p.yaw });
    this.batch.add('darkSteel', p.x, 0.07, p.z, 0.7, 0.14, 0.4, { y: p.yaw });
  }

  private hydrant(p: Extract<UrbanPropDef, { kind: 'hydrant' }>): void {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.78, 14), this.mats.steel);
    post.position.set(p.x, 0.39, p.z);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.32, 14), this.mats.blue);
    head.position.set(p.x, 0.92, p.z);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), this.mats.blue);
    cap.position.set(p.x, 1.08, p.z);
    const arms = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 12), this.mats.blue);
    arms.rotation.x = Math.PI / 2;
    arms.position.set(p.x, 0.94, p.z);
    for (const m of [post, head, cap, arms]) {
      m.castShadow = true;
      this.group.add(m);
    }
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
    const lids = [0x3a3d40, 0xc2352b, 0xe6b820, 0x7a5a36];
    for (let i = 0; i < p.count; i++) {
      const x = p.x + (i - (p.count - 1) / 2) * 1.5;
      this.batch.add('binBody', x, 0.62, p.z, 1.32, 0.98, 1.0, {}, 0x6b7176);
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
    const shape = new THREE.Shape([[-1.2, 0.1], [-1.9, 1.35], [1.9, 1.35], [1.2, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.7, bevelEnabled: false });
    geo.translate(0, 0, -0.85);
    if (p.axis === 'z') geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, this.paint(0xd88a1c));
    mesh.position.set(p.x, 0, p.z);
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
    const rand = rng(41);
    for (let i = 0; i < 16; i++) {
      const a = (rand() - 0.5) * 3;
      const b = (rand() - 0.5) * 1.2;
      this.batch.add(
        i % 3 ? 'rawBlock' : 'wood', p.x + (p.axis === 'x' ? a : b), 1.38 + rand() * 0.12, p.z + (p.axis === 'x' ? b : a),
        0.5 + rand() * 0.4, 0.2, 0.3, { y: rand() * 3, z: (rand() - 0.5) * 0.6 }
      );
    }
    this.collide(p.x, p.z, p.axis === 'x' ? 3.7 : 1.7, p.axis === 'x' ? 1.7 : 3.7, 0, 1.42, true);
  }

  private siteFence(p: Extract<UrbanPropDef, { kind: 'site_fence' }>): void {
    const alongX = p.axis === 'x';
    const geo = new THREE.PlaneGeometry(p.length, 2);
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * p.length, uv.getY(i) * 2);
    const mesh = new THREE.Mesh(geo, this.fenceMat);
    mesh.position.set(p.x, 1.1, p.z);
    if (!alongX) mesh.rotation.y = Math.PI / 2;
    this.group.add(mesh);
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

  private buildSky(): void {
    const tex = canvasTexture(256, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#2f74d0');
      g.addColorStop(0.32, '#5b9be8');
      g.addColorStop(0.48, '#a9cdf3');
      g.addColorStop(0.52, '#d5e4f2');
      g.addColorStop(1, '#d5e4f2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    });
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(165, 32, 20),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
    );
    this.sky.renderOrder = -1;
    this.group.add(this.sky);
  }
}

export type { FacadeSide };
