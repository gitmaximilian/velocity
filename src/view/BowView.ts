import * as THREE from 'three';
import type { Audio } from '../audio/Audio';
import { clamp } from '../core/Rng';
import type { Vec3 } from '../core/types';
import type { BowEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import { TOLL, type Bow } from '../weapons/BowDefs';
import { Beams } from './Beams';
import type { Effects } from './Effects';
import { TIP_COLOR } from './guns/bow';
import { ease } from './moves';
import { Strands } from './Strands';

const ARROWS = 72;
const CROWNS = 40;
const BELLS = 10;
const WHITE = 0xf4f7ff;
const GOLD = TIP_COLOR.toll;
const RED = TIP_COLOR.briar;
/** Seconds an arrow stays in a wall. */
const STUCK = 2.6;

type Muzzle = (id: string) => THREE.Vector3 | null;
interface Trail {
  pts: Vec3[];
  /** From where the arrow really started to where it leaves the bow, and how old it is. */
  off: Vec3;
  t: number;
  bow: Bow;
}
interface Mark {
  p: Vec3;
  t: number;
  life: number;
}
const X = new THREE.Vector3(0, 0, -1);

/** Arrows on their way and everything their heads do. Reads what the match keeps and hears the news, decides nothing. */
export class BowView {
  private group = new THREE.Group();
  private beams = new Beams(this.group);
  private strands = new Strands(this.group);
  private arrows: THREE.InstancedMesh;
  private crowns: THREE.InstancedMesh;
  private bells: THREE.InstancedMesh;
  private trails = new Map<number, Trail>();
  private from = new Map<number, Vec3>();
  private stuck: (Mark & { d: Vec3 })[] = [];
  private gusts: (Mark & { r: number })[] = [];
  private rings: (Mark & { r: number; k: number })[] = [];
  private arcs: (Mark & { to: Vec3; color: number })[] = [];
  /** How far the thorns around somebody have grown. */
  private thorns = new Map<string, number>();
  private time = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    private fx: Effects,
    private audio: Audio
  ) {
    scene.add(this.group);
    const paint = (roughness: number, metalness: number) => new THREE.MeshStandardMaterial({ roughness, metalness, vertexColors: true });
    this.arrows = new THREE.InstancedMesh(arrowGeometry(), paint(0.35, 0.1), ARROWS);
    this.crowns = new THREE.InstancedMesh(crownGeometry(), paint(0.42, 0.15), CROWNS);
    this.bells = new THREE.InstancedMesh(bellGeometry(), paint(0.25, 0.85), BELLS);
    for (const o of [this.arrows, this.crowns, this.bells]) {
      o.frustumCulled = false;
      this.m.makeScale(0, 0, 0);
      o.setMatrixAt(0, this.m);
      this.count(o, 0);
      this.group.add(o);
    }
  }
  /** One of each stays, without any size, so that the look at everything before the match also covers these. */
  private count(o: THREE.InstancedMesh, n: number): void {
    o.visible = n > 0;
    o.count = Math.max(1, n);
    if (n) o.instanceMatrix.needsUpdate = true;
  }
  clear(): void {
    this.trails.clear();
    this.from.clear();
    this.thorns.clear();
    this.stuck = [];
    this.gusts = [];
    this.rings = [];
    this.arcs = [];
    this.beams.begin();
    this.beams.end();
    this.strands.begin();
    this.strands.end(0);
    for (const o of [this.arrows, this.crowns, this.bells]) this.count(o, 0);
  }

  // ---- news ------------------------------------------------------------------------

  private sparks(p: Vec3, n: number, color: number, pace: number, up = 1): void {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n * this.fx.amount; i++)
      this.fx.sprite(
        'spark',
        p[0],
        p[1],
        p[2],
        r() * pace,
        up + r() * pace * 0.7,
        r() * pace,
        0.3 + Math.random() * 0.25,
        0.018,
        0.004,
        color,
        4,
        12
      );
  }
  on(e: BowEvent, muzzle: Muzzle, own: boolean, eye: THREE.Vector3): void {
    const { fx, audio } = this;
    switch (e.k) {
      case 'loose': {
        const at = muzzle(e.by);
        if (this.from.size > 60) this.from.clear();
        if (at) e.v.forEach((_, i) => this.from.set(e.n + i, [at.x - e.p[0], at.y - e.p[1], at.z - e.p[2]]));
        if (!own) audio.shot('nocturne', true, 0, e.p);
        break;
      }
      case 'turn':
        audio.bow('turn', e.p, e.back ? 0.8 : 1);
        this.sparks(e.p, 7, 0xffd9df, 6);
        this.fx.sprite('ring', e.p[0], e.p[1], e.p[2], 0, 0, 0, 0.22, 0.08, 0.5, 0xffd9df, 1.4);
        break;
      case 'split':
        audio.bow('split', e.top);
        this.arcs.push({ p: e.p, to: e.top, t: 0, life: 0.3, color: WHITE });
        for (let i = 0; i < 14 * fx.amount; i++) {
          const a = (i / 14) * 6.283;
          fx.piece(
            e.top[0],
            e.top[1],
            e.top[2],
            Math.cos(a) * 3.4,
            1 + Math.random() * 1.6,
            Math.sin(a) * 3.4,
            0.035,
            0.008,
            0.13,
            i % 3 ? 0xf6f3ee : 0xb3122f,
            0.9
          );
        }
        fx.sprite('flash', e.top[0], e.top[1], e.top[2], 0, 0, 0, 0.12, 0.8, 0.2, WHITE, 1.5);
        break;
      case 'stop':
        audio.bow('stop', e.p);
        if (e.d) {
          if (this.stuck.length > 15) this.stuck.shift();
          this.stuck.push({ p: e.p, d: e.d, t: 0, life: STUCK });
          fx.dust(e.p[0], e.p[1], e.p[2], 2, 0xdfe0dc);
        }
        this.sparks(e.p, 4, 0xffe9ec, 4);
        break;
      case 'caught':
        audio.bow('catch', own ? null : e.p);
        if (!own) this.beamsRing(e.p, 1.2, 1);
        break;
      case 'gust':
        if (this.gusts.length > 5) this.gusts.shift();
        this.gusts.push({ p: e.p, r: e.r, t: 0, life: 0.75 });
        audio.bow('gust', e.p);
        for (let i = 0; i < 16 * fx.amount; i++) {
          const a = (i / 16) * 6.283;
          const d = e.r * (0.35 + Math.random() * 0.5);
          fx.sprite(
            'smoke',
            e.p[0] + Math.cos(a) * d,
            e.p[1] - 0.7,
            e.p[2] + Math.sin(a) * d,
            -Math.sin(a) * 4,
            4.5 + Math.random() * 3,
            Math.cos(a) * 4,
            0.6,
            0.12,
            0.7,
            WHITE,
            0.26
          );
        }
        break;
      case 'toll':
        audio.bow('toll', e.p);
        this.sparks(e.p, 6, GOLD, 4);
        break;
      case 'ring':
        // The more of them stand there the louder, and every ring a little higher
        audio.bow('ring', e.p, 0.86 + e.i * 0.045, 0.45 + 0.055 * Math.min(10, e.c));
        this.beamsRing(e.p, e.r, 0.5 + 0.09 * Math.min(10, e.c));
        // Right in front of the eyes it would only blind
        fx.flash(
          e.p[0],
          e.p[1] + 1.4,
          e.p[2],
          Math.min(30, 10 + e.c * 1.5) * Math.min(1, eye.distanceTo(new THREE.Vector3(...e.p)) / 7),
          0.14,
          GOLD
        );
        break;
      case 'briar':
        break;
      case 'share':
        audio.bow('share', e.p);
        this.sparks(e.p, 4, RED, 4);
        break;
    }
  }
  /** The bow of a Briar has found somebody. Heard once for a bundle, however often it grows on. */
  bind(p: Vec3): void {
    this.audio.bow('briar', p);
    this.fx.dust(p[0], p[1] - 0.8, p[2], 4, 0x7d3a45);
  }
  private beamsRing(p: Vec3, r: number, k: number): void {
    if (this.rings.length > 13) this.rings.shift();
    this.rings.push({ p, r, k, t: 0, life: 0.5 });
  }

  // ---- picture ---------------------------------------------------------------------

  private put(o: THREE.InstancedMesh, n: number, p: ArrayLike<number>, d: THREE.Vector3, k: number): void {
    this.q.setFromUnitVectors(X, d);
    this.m.compose(this.s.set(p[0], p[1], p[2]), this.q, this.v.setScalar(k));
    o.setMatrixAt(n, this.m);
  }
  update(dt: number, m: Match): void {
    const a = m.arrows;
    this.time += dt;
    const { strands, beams } = this;
    strands.begin();
    beams.begin();
    this.fly(dt, a.flying);
    this.wind(dt);
    this.tolls(dt, a.tolls);
    this.briars(dt, a.briars);
    this.arcs = this.arcs.filter((x) => (x.t += dt) < x.life);
    for (const x of this.arcs) strands.add(x.p, x.to, 0.03, 0.02, x.color, 1 - x.t / x.life, 1.3);
    beams.end();
    strands.end(this.time);
  }
  private fly(dt: number, list: Match['arrows']['flying']): void {
    const live = new Set<number>();
    const d = new THREE.Vector3();
    let n = 0;
    for (const a of list) {
      live.add(a.n);
      let t = this.trails.get(a.n);
      if (!t) {
        const off = this.from.get(a.n) ?? [0, 0, 0];
        this.from.delete(a.n);
        t = { pts: [[a.p[0] + off[0], a.p[1] + off[1], a.p[2] + off[2]]], off, t: 0, bow: a.bow };
        this.trails.set(a.n, t);
      }
      t.t += dt;
      // It leaves the bow in the hand and is on its true way a moment later
      const k = Math.exp(-t.t * 9);
      const at: Vec3 = [a.p[0] + t.off[0] * k, a.p[1] + t.off[1] * k, a.p[2] + t.off[2] * k];
      const last = t.pts[1] ?? t.pts[0];
      if (Math.hypot(at[0] - last[0], at[1] - last[1], at[2] - last[2]) < 0.7 && t.pts.length > 1) t.pts[0] = at;
      else t.pts.unshift(at);
      const long = a.small ? 6 : 11;
      if (t.pts.length > long) t.pts.length = long;
      d.set(...a.v).normalize();
      if (n < ARROWS)
        this.put(this.arrows, n++, at, d, (a.small ? 0.72 : 1) * (a.bow.grip === 'longdraw' ? 1.35 : a.bow.grip === 'volley' ? 0.85 : 1));
      this.tail(t.pts, a.bow, a.small, a.k);
    }
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
    this.stuck = this.stuck.filter((x) => (x.t += dt) < x.life);
    for (const x of this.stuck) {
      if (n >= ARROWS) break;
      d.set(...x.d).normalize();
      // It trembles for a moment and is gone in the end
      const hum = Math.sin(x.t * 70) * 0.05 * Math.exp(-x.t * 9);
      d.x += hum;
      d.normalize();
      this.put(this.arrows, n++, [x.p[0] - d.x * 0.3, x.p[1] - d.y * 0.3, x.p[2] - d.z * 0.3], d, clamp((x.life - x.t) * 4, 0, 1));
    }
    this.count(this.arrows, n);
  }
  /** Each head draws its own line: a wide breath, a thin one of light, two that wind around each other. */
  private tail(p: Vec3[], bow: Bow, small: boolean, power: number): void {
    const { strands } = this;
    const n = p.length;
    const w = (small ? 0.6 : 1) * (0.75 + Math.min(1, power) * 0.4);
    const color = TIP_COLOR[bow.tip];
    for (let i = 0; i + 1 < n; i++) {
      const k = 1 - i / n;
      if (bow.tip === 'gust') {
        strands.add(p[i], p[i + 1], 0.07 * w * (0.5 + (i / n) * 1.3), 0.03, WHITE, k * 0.34, 0.9);
        strands.add(p[i], p[i + 1], 0.016 * w, 0, WHITE, k * 0.8, 1.4);
      } else if (bow.tip === 'toll') strands.add(p[i], p[i + 1], 0.036 * w * k, 0, color, k, 1.7);
      else {
        const a = (this.time * 26 - i * 1.3) % 6.283;
        const b = a - 1.3;
        for (const s of [0, Math.PI]) {
          const o = (q: Vec3, r: number, j: number): Vec3 => [
            q[0] + Math.cos(r + s) * 0.05 * w * Math.min(1, j * 0.6),
            q[1] + Math.sin(r + s) * 0.05 * w * Math.min(1, j * 0.6),
            q[2],
          ];
          strands.add(o(p[i], a, i), o(p[i + 1], b, i + 1), 0.022 * w * k, 0, color, k, 1.6);
        }
      }
    }
  }
  /** Three ribbons of air that climb around a middle, and a ring that runs outwards. */
  private wind(dt: number): void {
    const { strands, beams } = this;
    this.gusts = this.gusts.filter((g) => (g.t += dt) < g.life);
    for (const g of this.gusts) {
      const t = g.t / g.life;
      const fade = (1 - t) ** 1.4;
      const y0 = g.p[1] - 0.9;
      beams.ring(g.p[0], y0, g.p[2], g.r * (1 - (1 - t) ** 3), 0.1, WHITE, 0.9 * fade);
      beams.disc(g.p[0], y0, g.p[2], g.r, WHITE, 0.25 * fade);
      const steps = 12;
      for (let j = 0; j < 3; j++) {
        let last: Vec3 | null = null;
        for (let i = 0; i <= steps; i++) {
          const k = i / steps;
          const w = (j / 3) * 6.283 + k * 5.2 + g.t * 9;
          const r = g.r * (0.75 - k * 0.42) * (0.45 + 0.55 * Math.min(1, t * 3.5));
          const q: Vec3 = [g.p[0] + Math.cos(w) * r, y0 + 0.1 + k * 3.6 * Math.min(1, t * 2.6), g.p[2] + Math.sin(w) * r];
          if (last) strands.add(last, q, 0.05 + 0.07 * Math.sin(k * Math.PI), 0, WHITE, Math.sin(k * Math.PI) * fade * 0.75, 0.9);
          last = q;
        }
      }
    }
  }
  private tolls(dt: number, list: Match['arrows']['tolls']): void {
    const { beams } = this;
    let n = 0;
    for (const b of list.slice(-BELLS)) {
      const p: Vec3 = b.z?.alive ? [b.z.x, b.z.y + b.z.height * b.z.size + 0.55, b.z.z] : [b.p[0], b.p[1] + 0.7, b.p[2]];
      // A bell above it swings with every ring
      const since = b.i ? TOLL.every - b.t : 0;
      const swing = b.i ? Math.sin(since * 22) * 0.5 * Math.exp(-since * 5) : 0;
      this.q.setFromAxisAngle(this.v.set(0, 0, 1), swing);
      this.m.compose(this.s.set(...p), this.q, this.v.setScalar(1 + 0.25 * Math.exp(-since * 9)));
      this.bells.setMatrixAt(n++, this.m);
      beams.column(b.p[0], b.p[1] - 1, b.p[2], 0.34, 2.6, GOLD, 0.6);
      beams.ring(b.p[0], b.p[1] - 0.9, b.p[2], b.r, 0.025, GOLD, 0.35);
    }
    this.count(this.bells, n);
    this.rings = this.rings.filter((x) => (x.t += dt) < x.life);
    for (const x of this.rings) {
      const t = x.t / x.life;
      const r = x.r * (1 - (1 - t) ** 2);
      beams.ring(x.p[0], x.p[1] - 0.9, x.p[2], r, 0.09, GOLD, 1.5 * x.k * (1 - t));
      beams.ring(x.p[0], x.p[1] + 0.1, x.p[2], r * 0.82, 0.05, GOLD, 0.8 * x.k * (1 - t));
    }
  }
  private briars(dt: number, list: Match['arrows']['briars']): void {
    const { strands, beams } = this;
    const live = new Set<string>();
    let n = 0;
    for (const b of list) {
      const z = b.list.filter((x) => x.alive);
      if (!z.length) continue;
      const out = clamp(b.t / 0.35, 0, 1);
      for (const [i, x] of z.entries()) {
        live.add(x.id);
        const had = this.thorns.get(x.id);
        if (had === undefined && i === 0 && z.every((y) => !this.thorns.has(y.id))) this.bind([x.x, x.y + 1, x.z]);
        const g = Math.min(1, (had ?? 0) + dt * 4.5);
        this.thorns.set(x.id, g);
        const k = ease(g) * out;
        // Two crowns, one around the knees and one around the chest, turned against each other
        for (const [h, turn, wide] of [
          [0.34, 0.5, 1.12],
          [0.98, -0.7, 1],
        ])
          if (n < CROWNS) {
            this.q.setFromEuler(EUL.set(0.16 * Math.sin(i + h * 9), i * 1.7 + turn * (1 - ease(g)) * 5, 0.14 * Math.cos(i * 2 + h * 7)));
            this.m.compose(
              this.s.set(x.x, x.y + h * x.size * k ** 0.4, x.z),
              this.q,
              this.v.set(wide * x.size * k, x.size * k, wide * x.size * k)
            );
            this.crowns.setMatrixAt(n++, this.m);
          }
        beams.disc(x.x, x.y, x.z, 0.95 * x.size, RED, 0.4 * k);
        // From one to the next, and the last one to the first
        const y = z[(i + 1) % z.length];
        if (z.length < 2 || (z.length === 2 && i)) continue;
        const [p, q]: [Vec3, Vec3] = [
          [x.x, x.y + 0.95 * x.size, x.z],
          [y.x, y.y + 0.95 * y.size, y.z],
        ];
        const mid: Vec3 = [(p[0] + q[0]) / 2, Math.min(p[1], q[1]) - 0.45, (p[2] + q[2]) / 2];
        const beat = 0.8 + 0.2 * Math.sin(this.time * 9 + i);
        let last = p;
        for (let j = 1; j <= 5; j++) {
          const u = (j / 5) * Math.min(1, g * 1.3);
          const c: Vec3 = [0, 1, 2].map((o) => (1 - u) ** 2 * p[o] + 2 * (1 - u) * u * mid[o] + u * u * q[o]) as Vec3;
          strands.add(last, c, 0.034, 0.015, RED, k * beat, 1.5);
          strands.add(last, c, 0.09, 0, RED, k * 0.22, 1);
          last = c;
        }
      }
    }
    for (const id of this.thorns.keys()) if (!live.has(id)) this.thorns.delete(id);
    this.count(this.crowns, n);
  }
}
const EUL = new THREE.Euler();

/** Joins shapes in one colour each into one with colours at its corners. */
export function painted(list: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [src, hex] of list) {
    const g = src.index ? src.toNonIndexed() : src;
    c.setHex(hex);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
    g.dispose();
    if (g !== src) src.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
/** Points forward, its middle at the origin. A little bigger than the one in the hand, or nobody would see it fly. */
function arrowGeometry(): THREE.BufferGeometry {
  const along = (g: THREE.BufferGeometry, z: number) => g.rotateX(-Math.PI / 2).translate(0, 0, z);
  const list: [THREE.BufferGeometry, number][] = [
    [along(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 8), 0), 0xf1efe9],
    [along(new THREE.CylinderGeometry(0.0135, 0.0135, 0.03, 8), 0.2), 0xe0193f],
    [along(new THREE.ConeGeometry(0.032, 0.13, 8), -0.42), 0xffffff],
  ];
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.BoxGeometry(0.003, 0.055, 0.15).translate(0, 0.032, 0.28);
    list.push([vane.rotateZ((i / 3) * Math.PI * 2), i ? 0xf1efe9 : 0xb3122f]);
  }
  return painted(list);
}
/** A ring of thorns that fits around a body. */
function crownGeometry(): THREE.BufferGeometry {
  const list: [THREE.BufferGeometry, number][] = [];
  class Wave extends THREE.Curve<THREE.Vector3> {
    constructor(private turn: number) {
      super();
    }
    override getPoint(t: number, out = new THREE.Vector3()): THREE.Vector3 {
      const a = t * Math.PI * 2;
      const w = a * 5 + this.turn;
      return out.set(Math.cos(a) * (0.43 + Math.cos(w) * 0.032), Math.sin(w) * 0.045, Math.sin(a) * (0.43 + Math.cos(w) * 0.032));
    }
  }
  for (const [turn, c] of [
    [0, 0x8f1230],
    [Math.PI, 0x4a0f22],
  ])
    list.push([new THREE.TubeGeometry(new Wave(turn), 60, 0.017, 6, true), c]);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const d = new THREE.Vector3(Math.cos(a + 0.35), i % 2 ? 0.55 : -0.55, Math.sin(a + 0.35)).normalize();
    const cone = new THREE.ConeGeometry(0.018, 0.15, 5).translate(0, 0.07, 0).applyQuaternion(q.setFromUnitVectors(up, d));
    list.push([cone.translate(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45), i % 2 ? 0xff5a78 : 0xe0193f]);
  }
  return painted(list);
}
/** The little bell of a Toll, hung at the origin. */
function bellGeometry(): THREE.BufferGeometry {
  const prof = [
    [0, 0],
    [0.05, 0],
    [0.09, -0.03],
    [0.105, -0.12],
    [0.13, -0.2],
    [0.185, -0.26],
    [0.18, -0.275],
    [0.13, -0.235],
    [0, -0.2],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  return painted([
    [new THREE.LatheGeometry(prof.reverse(), 24), 0xffc25c],
    [new THREE.TorusGeometry(0.04, 0.012, 8, 16).translate(0, 0.035, 0), 0xffc25c],
    [new THREE.SphereGeometry(0.038, 12, 8).translate(0, -0.28, 0), 0xb3122f],
  ]);
}
