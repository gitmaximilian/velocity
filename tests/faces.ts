import * as THREE from 'three';
import { getMap } from '../src/maps';
import { accentOf } from '../src/maps/accents';
import type { Fill, GeoSink, Placement, TextDecal } from '../src/maps/Baker';
import type { MapDefinition } from '../src/maps/MapTypes';
import { sheetOf, surfaceTint } from '../src/maps/Materials';
import { MAX_PLANKS, World } from '../src/maps/World';
import type { MapId } from '../src/core/types';
import { drawGate, drawMover, drawPads, drawPlank, drawPosts } from '../src/view/MapView';
import { drawLid, drawStations, LID } from '../src/view/Stations';

/** Two surfaces closer than this change places from frame to frame when one looks at them from afar. */
export const CLOSE = 0.004;
type P2 = [number, number];
interface Face {
  /** Corners in the plane, seen from the front. */
  p: P2[];
  /** What it looks like: equal looks may share a plane. */
  look: string;
  glass: boolean;
  d: number;
  who: string;
  box: [number, number, number, number];
}
interface Plane {
  n: THREE.Vector3;
  u: THREE.Vector3;
  v: THREE.Vector3;
  faces: Face[];
}
interface Solid {
  inv: THREE.Matrix4;
  h: [number, number, number];
}
export interface Clash {
  at: [number, number, number];
  n: [number, number, number];
  area: number;
  gap: number;
  a: string;
  b: string;
}
export interface Lost {
  text: string;
  at: [number, number, number];
  why: string;
}
const CELL = 4;
const ONE = new THREE.Vector3(1, 1, 1);
const r2 = (x: number) => Math.round(x * 100) / 100;

/** Takes the place of the graphics card: keeps every face of a map, and finds those that share a place. */
export class FaceSink implements GeoSink {
  private planes = new Map<string, Plane>();
  private solids = new Map<string, Solid[]>();
  readonly texts: { t: TextDecal; m: THREE.Matrix4 }[] = [];
  private base = new THREE.Matrix4();
  /** Named in reports. */
  who = '';

  at(x: number, y: number, z: number, yaw: number, fn: () => void, roll = 0): void {
    const keep = this.base.clone();
    this.base.multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ')),
        ONE
      )
    );
    fn();
    this.base.copy(keep);
  }
  private place(x: number, y: number, z: number, p: Placement): THREE.Matrix4 {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ'));
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, ONE).premultiply(this.base);
  }
  private look(f: Fill, p: Placement): string {
    if (typeof f === 'string') return `${sheetOf(f)} ${(p.tint ?? surfaceTint(f)).toString(16)}`;
    return `${f.c.toString(16)} ${f.glow ?? 0} ${f.night ?? 0}`;
  }
  box(f: Fill, x: number, y: number, z: number, w: number, h: number, d: number, p: Placement = {}): void {
    const m = this.place(x, y, z, p);
    const s: Solid = { inv: m.clone().invert(), h: [w / 2, h / 2, d / 2] };
    if (f !== 'glass') this.keep(s, m);
    const bev = p.bevel ?? 0;
    const b = bev <= 0 || bev * 2.2 > Math.min(w, h, d) ? 0 : bev;
    const look = this.look(f, p);
    for (let ax = 0; ax < 3; ax++)
      for (const e of [-1, 1]) {
        const at = (k: number, l: number) => {
          const q = [0, 0, 0];
          q[ax] = e * s.h[ax];
          q[(ax + 1) % 3] = k * (s.h[(ax + 1) % 3] - b);
          q[(ax + 2) % 3] = l * (s.h[(ax + 2) % 3] - b);
          return new THREE.Vector3(q[0], q[1], q[2]).applyMatrix4(m);
        };
        const n = new THREE.Vector3().setComponent(ax, e).transformDirection(m);
        this.face(n, [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], look, f === 'glass');
      }
  }
  geo(f: Fill, src: THREE.BufferGeometry, x: number, y: number, z: number, p: Placement = {}): void {
    const m = this.place(x, y, z, p);
    const g = src.index ? src.toNonIndexed() : src;
    const pos = g.attributes.position;
    const look = this.look(f, p);
    for (let i = 0; i < pos.count; i += 3) {
      const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(m));
      const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]));
      if (n.length() < 1e-5) continue;
      this.face(n.normalize(), t, look, f === 'glass');
    }
    g.dispose();
    src.dispose();
  }
  cards(): void {}
  text(t: TextDecal): void {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(t.x, t.y, t.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(t.floor ? -Math.PI / 2 : 0, t.yaw, 0, 'YXZ')),
      ONE
    );
    this.texts.push({ t, m: m.premultiply(this.base) });
  }

  private keep(s: Solid, m: THREE.Matrix4): void {
    const e = m.elements;
    const rx = Math.abs(e[0]) * s.h[0] + Math.abs(e[4]) * s.h[1] + Math.abs(e[8]) * s.h[2];
    const rz = Math.abs(e[2]) * s.h[0] + Math.abs(e[6]) * s.h[1] + Math.abs(e[10]) * s.h[2];
    for (let i = Math.floor((e[12] - rx) / CELL); i <= Math.floor((e[12] + rx) / CELL); i++)
      for (let k = Math.floor((e[14] - rz) / CELL); k <= Math.floor((e[14] + rz) / CELL); k++) {
        const key = `${i} ${k}`;
        const l = this.solids.get(key);
        if (l) l.push(s);
        else this.solids.set(key, [s]);
      }
  }
  /** Whether a point lies inside something, `deep` metres below its surface at least. */
  inside(p: THREE.Vector3, deep = 0.0005): boolean {
    const l = this.solids.get(`${Math.floor(p.x / CELL)} ${Math.floor(p.z / CELL)}`);
    const q = new THREE.Vector3();
    return !!l?.some((s) => {
      q.copy(p).applyMatrix4(s.inv);
      return Math.abs(q.x) < s.h[0] - deep && Math.abs(q.y) < s.h[1] - deep && Math.abs(q.z) < s.h[2] - deep;
    });
  }

  private face(n: THREE.Vector3, pts: THREE.Vector3[], look: string, glass: boolean): void {
    const r = (x: number) => Math.round(x * 200) / 200 + 0;
    const key = `${r(n.x)} ${r(n.y)} ${r(n.z)}`;
    let s = this.planes.get(key);
    if (!s) {
      const u = new THREE.Vector3(0, 1, 0);
      if (Math.abs(n.y) > 0.9) u.set(1, 0, 0);
      u.cross(n).normalize();
      this.planes.set(key, (s = { n: n.clone(), u, v: n.clone().cross(u), faces: [] }));
    }
    const { u, v } = s;
    const p = pts.map((q): P2 => [q.dot(u), q.dot(v)]);
    if (area(p) < 0) p.reverse();
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    s.faces.push({
      p,
      look,
      glass,
      d: pts.reduce((a, q) => a + q.dot(s.n), 0) / pts.length,
      who: this.who,
      box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    });
  }

  /** Every pair of different faces in one plane that somebody inside the map can see. */
  clashes(def: MapDefinition, world: World, close = CLOSE): Clash[] {
    const out: Clash[] = [];
    const { bounds: b } = def;
    const seen = (q: THREE.Vector3, n: THREE.Vector3): boolean => {
      const near = q.clone().addScaledVector(n, 0.006);
      if (this.inside(near) || this.inside(q.clone().addScaledVector(n, 0.05))) return false;
      if ((near.x > b.maxX && n.x > 0.5) || (near.x < b.minX && n.x < -0.5)) return false;
      if ((near.z > b.maxZ && n.z > 0.5) || (near.z < b.minZ && n.z < -0.5)) return false;
      // Undersides count only where somebody can stand below
      return n.y > -0.5 || !!world.col.raycast(near.x, near.y, near.z, 0, -1, 0, 40);
    };
    for (const { n, u, v, faces } of this.planes.values()) {
      if (faces.length < 2) continue;
      faces.sort((x, y) => x.d - y.d);
      for (let i = 0; i < faces.length; i++) {
        const A = faces[i];
        for (let k = i + 1; k < faces.length && faces[k].d - A.d < close; k++) {
          const B = faces[k];
          if (A.look === B.look || (A.glass && B.glass)) continue;
          if (A.box[1] <= B.box[0] || B.box[1] <= A.box[0] || A.box[3] <= B.box[2] || B.box[3] <= A.box[2]) continue;
          const c = clip(A.p, B.p);
          const a = area(c);
          if (a < 0.002 || (2 * a) / around(c) < 0.006) continue;
          const q = this.samples(c)
            .map(([x, y]) => new THREE.Vector3().addScaledVector(n, B.d).addScaledVector(u, x).addScaledVector(v, y))
            .find((x) => seen(x, n));
          if (!q) continue;
          out.push({
            at: [r2(q.x), r2(q.y), r2(q.z)],
            n: [r2(n.x), r2(n.y), r2(n.z)],
            area: a,
            gap: B.d - A.d,
            a: `${A.who}: ${A.look}`,
            b: `${B.who}: ${B.look}`,
          });
        }
      }
    }
    return out.sort((x, y) => y.area - x.area);
  }
  private samples(p: P2[]): P2[] {
    const c: P2 = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
    return [0, 0.5, 0.92].flatMap((k) => (k ? p.map((q): P2 => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]) : [c]));
  }

  /** Lettering that is cut off by something, hangs in the air or lies in the same place as another. */
  lostTexts(): Lost[] {
    const out: Lost[] = [];
    this.texts.forEach(({ t, m }, i) => {
      const at = new THREE.Vector3().setFromMatrixPosition(m);
      const say = (why: string) => out.push({ text: t.text, at: [r2(at.x), r2(at.y), r2(at.z)], why });
      const n = new THREE.Vector3(0, 0, 1).transformDirection(m);
      let cut = 0;
      let free = 0;
      let all = 0;
      for (let a = -20; a <= 20; a++)
        for (let b = -3; b <= 3; b++) {
          // Without a ground of its own only the letters count, they keep off the edge
          const k = t.bg ? 0.098 : 0.09;
          const p = new THREE.Vector3((a * t.w * k) / 4, (b * t.h * k) / 0.6, 0).applyMatrix4(m);
          all++;
          if (this.inside(p.clone().addScaledVector(n, 0.004), 0.002)) cut++;
          else if (!this.inside(p.clone().addScaledVector(n, -0.09)) && !this.inside(p.clone().addScaledVector(n, -0.045))) free++;
        }
      if (cut) say(`${Math.round((cut / all) * 100)} % sunk`);
      if (free) say(`${Math.round((free / all) * 100)} % in the air`);
      for (let k = i + 1; k < this.texts.length; k++) {
        const o = this.texts[k];
        const q = new THREE.Vector3().setFromMatrixPosition(o.m);
        const nn = new THREE.Vector3(0, 0, 1).transformDirection(o.m);
        if (nn.dot(n) > 0.99 && Math.abs(q.clone().sub(at).dot(n)) < 0.05 && q.distanceTo(at) < 0.3) say(`same place as ${o.t.text}`);
      }
    });
    return out;
  }
}
const area = (p: P2[]): number => {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length];
    a += p[i][0] * q[1] - q[0] * p[i][1];
  }
  return a / 2;
};
const around = (p: P2[]): number =>
  p.reduce((a, q, i) => a + Math.hypot(q[0] - p[(i + 1) % p.length][0], q[1] - p[(i + 1) % p.length][1]), 0);
/** What two convex shapes have in common. */
function clip(a: P2[], b: P2[]): P2[] {
  let out = a;
  for (let i = 0; i < b.length && out.length; i++) {
    const [p, q] = [b[i], b[(i + 1) % b.length]];
    const side = (r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const next: P2[] = [];
    for (let k = 0; k < out.length; k++) {
      const [r, s] = [out[k], out[(k + 1) % out.length]];
      const [x, y] = [side(r), side(s)];
      if (x >= 0) next.push(r);
      if (x * y < 0) next.push([r[0] + ((s[0] - r[0]) * x) / (x - y), r[1] + ((s[1] - r[1]) * x) / (x - y)]);
    }
    out = next;
  }
  return out;
}

/** Everything of a map that stands still. With `night` also machines, closed gates and boards. */
export function facesOf(id: MapId, night: boolean): { sink: FaceSink; world: World; def: MapDefinition } {
  const def = getMap(id);
  const accent = accentOf(id).main;
  const sink = new FaceSink();
  const world = new World();
  sink.who = 'map';
  world.load(def, sink);
  sink.who = 'pad';
  drawPads(def, sink);
  for (const b of world.breakables) {
    const o = b.box;
    const gap = b.kind === 'glass' ? 0.02 : 0;
    const [w, h, d] = [o.maxX - o.minX - gap, o.maxY - o.minY - gap, o.maxZ - o.minZ - gap];
    sink.who = b.kind;
    const f = b.kind === 'glass' ? ('glass' as const) : ('wood' as const);
    sink.box(f, (o.minX + o.maxX) / 2, (o.minY + o.maxY) / 2, (o.minZ + o.maxZ) / 2, w, h, d);
  }
  for (const m of world.movers)
    for (const [x, y, z] of [
      [m.def.x, m.def.y, m.def.z],
      [m.def.tx, m.def.ty, m.def.tz],
    ]) {
      sink.who = m.def.kind;
      sink.at(x, y, z, 0, () => drawMover(sink, m.def, accent));
    }
  for (const b of world.barricades) {
    const turn = b.def.axis === 'x' ? 0 : Math.PI / 2;
    sink.who = 'posts';
    sink.at(b.def.x, b.def.y, b.def.z, turn, () => drawPosts(sink, b.def.w));
    if (!night) continue;
    sink.who = 'plank';
    for (let i = 0; i < MAX_PLANKS; i++)
      sink.at(
        b.def.x,
        b.def.y + 0.15 + i * 0.235,
        b.def.z,
        turn,
        () => drawPlank(sink, b.def.w, i),
        (i % 2 ? 1 : -1) * Math.min(0.03, 0.09 / b.def.w)
      );
  }
  if (night) {
    sink.who = 'gate';
    for (const g of world.gates) sink.at(g.def.x, g.def.y, g.def.z, 0, () => drawGate(sink, g.def, accent));
    sink.who = 'station';
    drawStations(sink, def);
    for (const s of def.zombieStations)
      if (s.kind === 'arsenal') sink.at(s.x, s.y, s.z, s.yaw, () => sink.at(0, LID.y, LID.z, 0, () => drawLid(sink)));
  }
  return { sink, world, def };
}
