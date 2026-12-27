import * as THREE from 'three';
import type { MaterialTag } from './MapTypes';
import { glassMaterial, sharedPaint, surfaceMaterial, tileSize } from './Materials';

/** Plain painted surface. `glow` always shines, `night` only after dark. */
export interface Paint {
  c: number;
  r?: number;
  m?: number;
  glow?: number;
  night?: number;
}
export type Fill = MaterialTag | Paint;
export interface Placement {
  rx?: number;
  ry?: number;
  rz?: number;
  /** Edge bevel in metres. */
  bevel?: number;
  tint?: number;
  shadow?: boolean;
}

export const FLARE: Paint = { c: 0xff4b1f, r: 0.55, glow: 0.12, night: 0.7 };

/** Receives geometry from the map kits. The null version keeps tests and simulations free of graphics. */
export interface GeoSink {
  box(f: Fill, x: number, y: number, z: number, w: number, h: number, d: number, p?: Placement): void;
  geo(f: Fill, g: THREE.BufferGeometry, x: number, y: number, z: number, p?: Placement): void;
  cards(kind: 'needle' | 'leaf' | 'fence' | 'sign', m: THREE.Matrix4): void;
  text(t: TextDecal): void;
  /** Runs `fn` with every placement relative to a turned origin. */
  at(x: number, y: number, z: number, yaw: number, fn: () => void, roll?: number): void;
}
export interface TextDecal {
  x: number;
  y: number;
  z: number;
  /** Direction the graphic faces. `floor` lays it flat. */
  yaw: number;
  floor?: boolean;
  text: string;
  sub?: string;
  w: number;
  h: number;
  color: string;
  bg?: string;
  /** Lit from behind, like a sign box. */
  lit?: boolean;
}

export const NULL_SINK: GeoSink = {
  box() {},
  geo(_f, g) {
    g.dispose();
  },
  cards() {},
  text() {},
  at(_x, _y, _z, _yaw, fn) {
    fn();
  },
};

/** Box with cut edges, so light catches every corner. */
export function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  if (b <= 0 || b * 2.2 > Math.min(w, h, d)) return new THREE.BoxGeometry(w, h, d).toNonIndexed();
  const X = w / 2;
  const Y = h / 2;
  const Z = d / 2;
  const x = X - b;
  const y = Y - b;
  const z = Z - b;
  const pos: number[] = [];
  const nor: number[] = [];
  const quad = (p: number[][], n: number[]) => {
    // Keep the winding consistent with the wanted normal
    const [a, q, c, e] = p;
    const ux = q[0] - a[0],
      uy = q[1] - a[1],
      uz = q[2] - a[2];
    const vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const dot = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    const tri = e ? [a, q, c, a, c, e] : [a, q, c];
    if (dot < 0) tri.reverse();
    for (const t of tri) pos.push(t[0], t[1], t[2]);
    const l = Math.hypot(n[0], n[1], n[2]);
    for (let i = 0; i < tri.length; i++) nor.push(n[0] / l, n[1] / l, n[2] / l);
  };
  for (const s of [-1, 1]) {
    quad(
      [
        [s * X, -y, -z],
        [s * X, y, -z],
        [s * X, y, z],
        [s * X, -y, z],
      ],
      [s, 0, 0]
    );
    quad(
      [
        [-x, s * Y, -z],
        [x, s * Y, -z],
        [x, s * Y, z],
        [-x, s * Y, z],
      ],
      [0, s, 0]
    );
    quad(
      [
        [-x, -y, s * Z],
        [x, -y, s * Z],
        [x, y, s * Z],
        [-x, y, s * Z],
      ],
      [0, 0, s]
    );
    for (const t of [-1, 1]) {
      quad(
        [
          [s * X, t * y, -z],
          [s * X, t * y, z],
          [s * x, t * Y, z],
          [s * x, t * Y, -z],
        ],
        [s, t, 0]
      );
      quad(
        [
          [s * X, -y, t * z],
          [s * X, y, t * z],
          [s * x, y, t * Z],
          [s * x, -y, t * Z],
        ],
        [s, 0, t]
      );
      quad(
        [
          [-x, s * Y, t * z],
          [x, s * Y, t * z],
          [x, s * y, t * Z],
          [-x, s * y, t * Z],
        ],
        [0, s, t]
      );
      for (const q of [-1, 1]) {
        quad(
          [
            [s * X, t * y, q * z],
            [s * x, t * Y, q * z],
            [s * x, t * y, q * Z],
          ],
          [s, t, q]
        );
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

interface Bucket {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
  surf: number[];
  shadow: boolean;
}

const isTag = (f: Fill): f is MaterialTag => typeof f === 'string';

/** Merges everything with the same material into one mesh. */
export class Baker implements GeoSink {
  private buckets = new Map<string, Bucket>();
  private cardLists = new Map<string, THREE.Matrix4[]>();
  private texts: TextDecal[] = [];
  private base = new THREE.Matrix4();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  private c = new THREE.Color();
  private static ONE = new THREE.Vector3(1, 1, 1);

  at(x: number, y: number, z: number, yaw: number, fn: () => void, roll = 0): void {
    const keep = this.base.clone();
    this.base.multiply(
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, roll, 'YXZ')), Baker.ONE)
    );
    fn();
    this.base.copy(keep);
  }

  box(f: Fill, x: number, y: number, z: number, w: number, h: number, d: number, p: Placement = {}): void {
    this.geo(f, bevelBox(w, h, d, p.bevel ?? 0), x, y, z, p);
  }

  geo(f: Fill, src: THREE.BufferGeometry, x: number, y: number, z: number, p: Placement = {}): void {
    if (f === 'signal_glut') f = FLARE;
    const g = src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    const shadow = p.shadow !== false;
    const key = (isTag(f) ? f : 'paint') + (shadow ? '' : '~');
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = { pos: [], nor: [], uv: [], col: [], surf: [], shadow }));
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ')), Baker.ONE);
    this.m.premultiply(this.base);
    this.nm.getNormalMatrix(this.m);
    const pos = g.attributes.position;
    const nor = g.attributes.normal;
    const turned = !!(p.rx || p.rz || p.ry);
    this.c.setHex(isTag(f) ? (p.tint ?? 0xffffff) : f.c);
    const scale = isTag(f) ? 1 / tileSize(f) : 1;
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      const nx = nor.getX(i);
      const ny = nor.getY(i);
      const nz = nor.getZ(i);
      this.v.set(lx, ly, lz).applyMatrix4(this.m);
      this.n.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
      b.pos.push(this.v.x, this.v.y, this.v.z);
      b.nor.push(this.n.x, this.n.y, this.n.z);
      b.col.push(this.c.r, this.c.g, this.c.b);
      if (isTag(f)) {
        // World mapping keeps joints aligned across blocks, turned parts use their own axes
        const [px, py, pz, ax, ay] = turned
          ? [lx, ly, lz, Math.abs(nx), Math.abs(ny)]
          : [this.v.x, this.v.y, this.v.z, Math.abs(this.n.x), Math.abs(this.n.y)];
        const az = Math.abs(turned ? nz : this.n.z);
        if (ay >= ax && ay >= az) b.uv.push(px * scale, -pz * scale);
        else if (ax >= az) b.uv.push(pz * scale, py * scale);
        else b.uv.push(px * scale, py * scale);
      } else {
        b.surf.push(f.r ?? 0.7, f.m ?? 0, f.glow ?? 0, f.night ?? 0);
      }
    }
    g.dispose();
  }

  cards(kind: 'needle' | 'leaf' | 'fence' | 'sign', m: THREE.Matrix4): void {
    const list = this.cardLists.get(kind);
    if (list) list.push(m);
    else this.cardLists.set(kind, [m]);
  }
  text(t: TextDecal): void {
    this.texts.push(t);
  }

  flush(group: THREE.Group, hiRes: boolean, cardMaterial: (kind: string) => THREE.Material): void {
    for (const [key, b] of this.buckets) {
      const tag = key.replace('~', '');
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
      let mat: THREE.Material;
      if (tag === 'paint') {
        g.setAttribute('surf', new THREE.Float32BufferAttribute(b.surf, 4));
        mat = sharedPaint();
      } else {
        g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        mat = tag === 'glass' ? glassMaterial() : surfaceMaterial(tag as 'concrete', hiRes);
      }
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = b.shadow && tag !== 'glass';
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (tag === 'glass') mesh.renderOrder = 2;
      group.add(mesh);
    }
    this.buckets.clear();
    for (const [kind, list] of this.cardLists) {
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), cardMaterial(kind), list.length);
      list.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = kind !== 'sign';
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    this.cardLists.clear();
    if (this.texts.length) group.add(...this.buildTexts());
    this.texts = [];
  }

  /** All lettering of a map shares one atlas. */
  private buildTexts(): THREE.Mesh[] {
    const W = 2048;
    const rows: { t: TextDecal; x: number; y: number; w: number; h: number }[] = [];
    let cx = 0;
    let cy = 0;
    let rowH = 0;
    for (const t of [...this.texts].sort((a, b) => b.h / b.w - a.h / a.w)) {
      const px = Math.min(300, 1500 / Math.max(t.w, t.h));
      const w = Math.min(W, Math.ceil(t.w * Math.min(px, 110)));
      const h = Math.min(1024, Math.ceil(t.h * Math.min(px, 110)));
      if (cx + w > W) {
        cx = 0;
        cy += rowH + 4;
        rowH = 0;
      }
      rows.push({ t, x: cx, y: cy, w, h });
      cx += w + 4;
      rowH = Math.max(rowH, h);
    }
    const H = Math.min(4096, THREE.MathUtils.ceilPowerOfTwo(cy + rowH));
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    const parts: Record<'flat' | 'lit', { pos: number[]; nor: number[]; uv: number[] }> = {
      flat: { pos: [], nor: [], uv: [] },
      lit: { pos: [], nor: [], uv: [] },
    };
    for (const { t, x, y, w, h } of rows) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      if (t.bg) {
        ctx.fillStyle = t.bg;
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = t.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const main = t.sub ? 0.66 : 1;
      drawFitted(ctx, t.text, x + w / 2, y + (h * main) / 2 + (t.sub ? h * 0.04 : 0), w * 0.9, h * main * 0.86);
      if (t.sub) drawFitted(ctx, t.sub, x + w / 2, y + h * 0.82, w * 0.86, h * 0.17);
      ctx.restore();
      const g = parts[t.lit ? 'lit' : 'flat'];
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(t.x, t.y, t.z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(t.floor ? -Math.PI / 2 : 0, t.yaw, 0, 'YXZ')),
        Baker.ONE
      );
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m);
      const u0 = x / W,
        u1 = (x + w) / W,
        v1 = 1 - y / H,
        v0 = 1 - (y + h) / H;
      for (const [qx, qy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const p = new THREE.Vector3((qx * t.w) / 2, (qy * t.h) / 2, 0).applyMatrix4(m);
        g.pos.push(p.x, p.y, p.z);
        g.nor.push(n.x, n.y, n.z);
        g.uv.push(qx < 0 ? u0 : u1, qy < 0 ? v0 : v1);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const out: THREE.Mesh[] = [];
    for (const k of ['flat', 'lit'] as const) {
      const p = parts[k];
      if (!p.pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
      const o = { map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
      const mat = k === 'lit' ? new THREE.MeshBasicMaterial(o) : new THREE.MeshStandardMaterial({ ...o, roughness: 0.75 });
      mat.userData.own = true;
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      mesh.renderOrder = 1;
      out.push(mesh);
    }
    return out;
  }
}

function drawFitted(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number): void {
  const font = (px: number, s: string) => `${s} 900 ${px}px "Archivo Variable", "Arial Black", sans-serif`;
  let px = h * 1.18;
  ctx.font = font(px, 'normal');
  const m = ctx.measureText(text).width;
  // Wide letters are the house style: stretch short words, squeeze long ones
  const sx = Math.min(1.5, Math.max(0.6, w / m));
  if (m * sx > w) px *= w / (m * sx);
  ctx.font = font(px, 'normal');
  ctx.save();
  ctx.translate(x, y + px * 0.04);
  ctx.scale(sx, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
