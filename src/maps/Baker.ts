import * as THREE from 'three';
import type { MaterialTag } from './MapTypes';
import { glassMaterial, sharedPaint, sheetOf, surfaceMaterial, surfaceTint, tileSize } from './Materials';

/** Plain painted surface. `glow` always shines, `night` only after dark. */
export interface Paint {
  c: number;
  r?: number;
  m?: number;
  glow?: number;
  night?: number;
  /** In the hands only: 1 is cloth, 2 is wood, 3 carries the painting of the gun. */
  kind?: 1 | 2 | 3;
  /** The colour this one was mixed from, for lighter edges. */
  of?: Paint;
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
  align?: 'left' | 'right';
  /** Slanted lettering of the show. Off for quiet signs. */
  slant?: boolean;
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

/** Corner signs, whether each axis is pulled in by the bevel, and the normal: 9 numbers per vertex. */
function boxTemplate(bevel: boolean): Float32Array {
  const out: number[] = [];
  const quad = (p: number[][], n: number[]) => {
    // Keep the winding consistent with the wanted normal
    const pt = (q: number[]) => [q[0] * (1 - q[3] * 0.2), q[1] * (1 - q[4] * 0.2), q[2] * (1 - q[5] * 0.2)];
    const [a, q, c] = p.map(pt);
    const [ux, uy, uz] = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const dot = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    const tri = p[3] ? [p[0], p[1], p[2], p[0], p[2], p[3]] : [p[0], p[1], p[2]];
    if (dot < 0) tri.reverse();
    const l = Math.hypot(n[0], n[1], n[2]);
    for (const t of tri) out.push(...t, n[0] / l, n[1] / l, n[2] / l);
  };
  const i = bevel ? 1 : 0;
  for (const s of [-1, 1]) {
    for (let ax = 0; ax < 3; ax++) {
      const at = (u: number, v: number) => {
        const p = [0, 0, 0, i, i, i];
        p[ax] = s;
        p[ax + 3] = 0;
        p[(ax + 1) % 3] = u;
        p[(ax + 2) % 3] = v;
        return p;
      };
      const n = [0, 0, 0];
      n[ax] = s;
      quad([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], n);
    }
    if (!bevel) continue;
    for (const t of [-1, 1]) {
      quad(
        [
          [s, t, -1, 0, 1, 1],
          [s, t, 1, 0, 1, 1],
          [s, t, 1, 1, 0, 1],
          [s, t, -1, 1, 0, 1],
        ],
        [s, t, 0]
      );
      quad(
        [
          [s, -1, t, 0, 1, 1],
          [s, 1, t, 0, 1, 1],
          [s, 1, t, 1, 1, 0],
          [s, -1, t, 1, 1, 0],
        ],
        [s, 0, t]
      );
      quad(
        [
          [-1, s, t, 1, 0, 1],
          [1, s, t, 1, 0, 1],
          [1, s, t, 1, 1, 0],
          [-1, s, t, 1, 1, 0],
        ],
        [0, s, t]
      );
      for (const q of [-1, 1])
        quad(
          [
            [s, t, q, 0, 1, 1],
            [s, t, q, 1, 0, 1],
            [s, t, q, 1, 1, 0],
          ],
          [s, t, q]
        );
    }
  }
  return new Float32Array(out);
}
const PLAIN = boxTemplate(false);
const CUT = boxTemplate(true);

/** Box with cut edges, so light catches every corner. */
export function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const t = b <= 0 || b * 2.2 > Math.min(w, h, d) ? PLAIN : CUT;
  const n = t.length / 9;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 9;
    pos[i * 3] = t[o] * (w / 2 - t[o + 3] * b);
    pos[i * 3 + 1] = t[o + 1] * (h / 2 - t[o + 4] * b);
    pos[i * 3 + 2] = t[o + 2] * (d / 2 - t[o + 5] * b);
    nor[i * 3] = t[o + 6];
    nor[i * 3 + 1] = t[o + 7];
    nor[i * 3 + 2] = t[o + 8];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return g;
}

/** Vertex data of one mesh, in arrays that grow. */
class Bucket {
  n = 0;
  pos = new Float32Array(3 * 1024);
  nor = new Float32Array(3 * 1024);
  col = new Float32Array(3 * 1024);
  /** Two numbers for surfaces, four for paint. */
  ext: Float32Array;
  constructor(
    public tag: Fill,
    public paint: boolean,
    public shadow: boolean
  ) {
    this.ext = new Float32Array((paint ? 4 : 2) * 1024);
  }
  reserve(more: number): void {
    const cap = this.pos.length / 3;
    if (this.n + more <= cap) return;
    const k = Math.max(2, Math.ceil((this.n + more) / cap));
    const grow = (a: Float32Array) => {
      const b = new Float32Array(a.length * k);
      b.set(a);
      return b;
    };
    this.pos = grow(this.pos);
    this.nor = grow(this.nor);
    this.col = grow(this.col);
    this.ext = grow(this.ext);
  }
}

const isTag = (f: Fill): f is MaterialTag => typeof f === 'string';

/** Merges everything with the same material into one mesh. */
export class Baker implements GeoSink {
  private buckets = new Map<string, Bucket>();
  private cardLists = new Map<string, THREE.Matrix4[]>();
  private texts: { t: TextDecal; m: THREE.Matrix4 }[] = [];
  private base = new THREE.Matrix4();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private c = new THREE.Color();
  /** Everything in one of these colours is covered by the painting of the gun. */
  coat: Paint[] = [];
  private static ONE = new THREE.Vector3(1, 1, 1);

  at(x: number, y: number, z: number, yaw: number, fn: () => void, roll = 0): void {
    const keep = this.base.clone();
    this.base.multiply(
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, roll, 'YXZ')), Baker.ONE)
    );
    fn();
    this.base.copy(keep);
  }

  /** Bucket and placement for the next shape. */
  private begin(f: Fill, x: number, y: number, z: number, p: Placement, count: number): Bucket {
    const tag = isTag(f);
    const shadow = p.shadow !== false;
    const key = (tag ? sheetOf(f) : 'paint') + (shadow ? '' : '~');
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = new Bucket(f, !tag, shadow)));
    b.reserve(count);
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ')), Baker.ONE);
    this.m.premultiply(this.base);
    this.c.setHex(tag ? (p.tint ?? surfaceTint(f)) : f.c);
    return b;
  }

  box(f: Fill, x: number, y: number, z: number, w: number, h: number, d: number, p: Placement = {}): void {
    if (f === 'signal_glut') f = FLARE;
    const bev = p.bevel ?? 0;
    const t = bev <= 0 || bev * 2.2 > Math.min(w, h, d) ? PLAIN : CUT;
    const b = this.begin(f, x, y, z, p, t.length / 9);
    const put = this.writer(b, f, p);
    for (let o = 0; o < t.length; o += 9) {
      put(
        t[o] * (w / 2 - t[o + 3] * bev),
        t[o + 1] * (h / 2 - t[o + 4] * bev),
        t[o + 2] * (d / 2 - t[o + 5] * bev),
        t[o + 6],
        t[o + 7],
        t[o + 8]
      );
    }
  }

  geo(f: Fill, src: THREE.BufferGeometry, x: number, y: number, z: number, p: Placement = {}): void {
    if (f === 'signal_glut') f = FLARE;
    const g = src.index ? src.toNonIndexed() : src;
    if (g !== src) src.dispose();
    const pos = g.attributes.position.array;
    const nor = g.attributes.normal.array;
    const b = this.begin(f, x, y, z, p, pos.length / 3);
    const put = this.writer(b, f, p);
    for (let i = 0; i < pos.length; i += 3) put(pos[i], pos[i + 1], pos[i + 2], nor[i], nor[i + 1], nor[i + 2]);
    g.dispose();
  }

  private writer(b: Bucket, f: Fill, p: Placement): (x: number, y: number, z: number, nx: number, ny: number, nz: number) => void {
    const m = this.m.elements;
    const { r: cr, g: cg, b: cb } = this.c;
    const turned = !!(p.rx || p.rz || p.ry);
    const scale = isTag(f) ? 1 / tileSize(f) : 1;
    const surf = isTag(f)
      ? null
      : [f.r ?? 0.7, f.m ?? 0, f.glow ?? 0, this.coat.includes(f.of ?? f) ? -3 : f.kind ? -f.kind : (f.night ?? 0)];
    return (lx, ly, lz, nx, ny, nz) => {
      const i = b.n++;
      const k = i * 3;
      const px = m[0] * lx + m[4] * ly + m[8] * lz + m[12];
      const py = m[1] * lx + m[5] * ly + m[9] * lz + m[13];
      const pz = m[2] * lx + m[6] * ly + m[10] * lz + m[14];
      const wx = m[0] * nx + m[4] * ny + m[8] * nz;
      const wy = m[1] * nx + m[5] * ny + m[9] * nz;
      const wz = m[2] * nx + m[6] * ny + m[10] * nz;
      b.pos[k] = px;
      b.pos[k + 1] = py;
      b.pos[k + 2] = pz;
      b.nor[k] = wx;
      b.nor[k + 1] = wy;
      b.nor[k + 2] = wz;
      b.col[k] = cr;
      b.col[k + 1] = cg;
      b.col[k + 2] = cb;
      if (surf) {
        b.ext.set(surf, i * 4);
        return;
      }
      // World mapping keeps joints aligned across blocks, turned parts use their own axes
      const ax = Math.abs(turned ? nx : wx);
      const ay = Math.abs(turned ? ny : wy);
      const az = Math.abs(turned ? nz : wz);
      const ux = turned ? lx : px;
      const uy = turned ? ly : py;
      const uz = turned ? lz : pz;
      const top = ay >= ax && ay >= az;
      b.ext[i * 2] = (!top && ax >= az ? uz : ux) * scale;
      b.ext[i * 2 + 1] = (top ? -uz : uy) * scale;
    };
  }

  cards(kind: 'needle' | 'leaf' | 'fence' | 'sign', m: THREE.Matrix4): void {
    const list = this.cardLists.get(kind);
    if (list) list.push(m);
    else this.cardLists.set(kind, [m]);
  }
  text(t: TextDecal): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(t.x, t.y, t.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(t.floor ? -Math.PI / 2 : 0, t.yaw, 0, 'YXZ')),
      Baker.ONE
    );
    this.texts.push({ t, m: m.premultiply(this.base) });
  }

  flush(group: THREE.Group, hiRes: boolean, cardMaterial: (kind: string) => THREE.Material): void {
    for (const b of this.buckets.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(b.pos.slice(0, b.n * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(b.nor.slice(0, b.n * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(b.col.slice(0, b.n * 3), 3));
      const size = b.paint ? 4 : 2;
      g.setAttribute(b.paint ? 'surf' : 'uv', new THREE.BufferAttribute(b.ext.slice(0, b.n * size), size));
      const glass = b.tag === 'glass';
      const mat = b.paint ? sharedPaint() : glass ? glassMaterial() : surfaceMaterial(b.tag as 'concrete', hiRes);
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = b.shadow && !glass;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      if (glass) mesh.renderOrder = 2;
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

  /** Everything painted so far, three points for each triangle. */
  painted(): { pos: Float32Array; col: Float32Array; ext: Float32Array; n: number } {
    return this.buckets.get('paint') ?? { pos: new Float32Array(), col: new Float32Array(), ext: new Float32Array(), n: 0 };
  }

  /** All lettering of a map shares one atlas. */
  private buildTexts(): THREE.Mesh[] {
    const W = 2048;
    const rows: { t: TextDecal; m: THREE.Matrix4; x: number; y: number; w: number; h: number }[] = [];
    let cx = 0;
    let cy = 0;
    let rowH = 0;
    for (const { t, m } of [...this.texts].sort((a, b) => b.t.h / b.t.w - a.t.h / a.t.w)) {
      const px = Math.min(300, 1500 / Math.max(t.w, t.h));
      const w = Math.min(W, Math.ceil(t.w * Math.min(px, 110)));
      const h = Math.min(1024, Math.ceil(t.h * Math.min(px, 110)));
      if (cx + w > W) {
        cx = 0;
        cy += rowH + 4;
        rowH = 0;
      }
      rows.push({ t, m, x: cx, y: cy, w, h });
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
    for (const { t, m, x, y, w, h } of rows) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      if (t.bg) {
        ctx.fillStyle = t.bg;
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = t.color;
      const main = t.sub ? 0.66 : 1;
      const pad = t.bg ? 0.88 : 0.97;
      drawFitted(ctx, t, t.text, x, y + (h * main) / 2 + (t.sub ? h * 0.05 : 0), w, w * pad, h * main * (t.bg ? 0.76 : 0.9));
      if (t.sub) drawFitted(ctx, t, t.sub, x, y + h * 0.8, w, w * pad, h * 0.17);
      ctx.restore();
      const g = parts[t.lit ? 'lit' : 'flat'];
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

function drawFitted(
  ctx: CanvasRenderingContext2D,
  t: TextDecal,
  text: string,
  x: number,
  y: number,
  w: number,
  fit: number,
  h: number
): void {
  const style = t.slant === false ? 'normal' : 'italic';
  // The width axis does the fitting: short words run wide, long ones narrow
  const font = (px: number, wide: string) => `${style} 900 ${wide} ${px}px "Archivo Variable", "Arial Black", sans-serif`;
  let px = h * 1.32;
  let m = 0;
  let wide = '';
  for (wide of ['expanded', 'semi-expanded', 'normal', 'semi-condensed', 'condensed']) {
    ctx.font = font(px, wide);
    m = ctx.measureText(text).width;
    if (m <= fit) break;
  }
  if (m > fit) {
    px *= fit / m;
    ctx.font = font(px, wide);
    m = fit;
  }
  const gap = (w - fit) / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, t.align === 'left' ? x + gap : t.align === 'right' ? x + w - gap - m : x + (w - m) / 2, y + px * 0.345);
}
