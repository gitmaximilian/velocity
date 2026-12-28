import * as THREE from 'three';
import type { Audio } from '../audio/Audio';
import { clamp, wrapAngle } from '../core/Rng';
import type { Vec3 } from '../core/types';
import type { CollisionWorld } from '../physics/CollisionWorld';
import { Actor } from '../sim/Actor';
import type { WonderEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import type { Echo } from '../sim/Wonders';
import { BALL, ECHO } from '../weapons/WonderDefs';
import { Beams } from './Beams';
import { GHOST } from './Cast';
import type { Effects } from './Effects';
import { spellTime } from './spells';
import { Strands } from './Strands';

const TEAL = 0x1fd6c0;
const FOAM = 0xd8fff6;
const SPARK = 0xff6a2a;
const COLD = 0x7fd8ff;
const PINK = 0xff3d9a;
const AMBER = 0xffa62a;
const BALLS = 24;
const POSTS = 28;
const POOLS = 6;
const RINGS = 48;

interface Bolt {
  a: Vec3;
  b: Vec3;
  t: number;
  life: number;
  wide: number;
  wild: number;
  color: number;
}
/** A ring of sound on its way. */
interface Sound {
  o: Vec3;
  d: Vec3;
  far: number;
  r: number;
  t: number;
}
type Muzzle = (id: string) => THREE.Vector3 | null;
const add = (p: Vec3, y: number): Vec3 => [p[0], p[1] + y, p[2]];

/** Everything the wonder guns leave in the world. Reads what the match keeps and hears the news, decides nothing. */
export class WonderView {
  private group = new THREE.Group();
  private beams = new Beams(this.group);
  private strands = new Strands(this.group);
  private balls: THREE.InstancedMesh;
  private posts: THREE.InstancedMesh;
  private pools: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private rings: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private nr = 0;
  private bolts: Bolt[] = [];
  private sounds: Sound[] = [];
  /** Where balls and marbles were in the last pictures, newest first. */
  private trails = new Map<number, Vec3[]>();
  private ghosts = new Map<number, Actor>();
  private feet = new Map<string, number>();
  private time = 0;
  private sprayT = 0;
  private humT = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private fx: Effects,
    private audio: Audio
  ) {
    scene.add(this.group);
    this.balls = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 22, 16),
      new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0.92 }),
      BALLS
    );
    this.balls.setColorAt(0, this.c.setHex(0xffffff));
    this.balls.castShadow = true;
    this.posts = new THREE.InstancedMesh(postGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.3, vertexColors: true }), POSTS);
    this.posts.castShadow = true;
    this.pools = new THREE.InstancedMesh(poolGeometry(), poolMaterial(), POOLS);
    this.pools.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(POOLS * 2), 2));
    this.pools.renderOrder = 3;
    this.rings = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), ringMaterial(), RINGS);
    this.rings.setColorAt(0, this.c.setHex(0));
    this.rings.geometry.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(RINGS), 1));
    this.rings.renderOrder = 6;
    for (const o of [this.balls, this.posts, this.pools, this.rings]) {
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
    if (!n) return;
    o.instanceMatrix.needsUpdate = true;
    if (o.instanceColor) o.instanceColor.needsUpdate = true;
  }
  clear(): void {
    this.bolts = [];
    this.sounds = [];
    this.trails.clear();
    this.ghosts.clear();
    this.feet.clear();
    this.beams.begin();
    this.beams.end();
    this.strands.begin();
    this.strands.end(0);
    for (const o of [this.balls, this.posts, this.pools, this.rings]) this.count(o, 0);
  }

  // ---- news ------------------------------------------------------------------------

  private bolt(a: Vec3, b: Vec3, life: number, wide: number, wild: number, color: number): void {
    if (this.bolts.length > 90) this.bolts.shift();
    this.bolts.push({ a, b, t: 0, life, wide, wild, color });
  }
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
        0.3 + Math.random() * 0.2,
        0.014,
        0.004,
        color,
        5,
        14
      );
  }
  on(e: WonderEvent, m: Match, muzzle: Muzzle, own: boolean): void {
    const { fx, audio } = this;
    switch (e.k) {
      case 'whirl':
        this.beamsWave(e.p, e.r, TEAL);
        audio.wonder('whirl', e.p);
        fx.flash(e.p[0], e.p[1] + 1.2, e.p[2], 60, 0.4, TEAL);
        for (let i = 0; i < 18 * fx.amount; i++) {
          const a = (i / 18) * 6.283;
          fx.sprite('spark', e.p[0], e.p[1] + 0.1, e.p[2], Math.cos(a) * 5, 4.5, Math.sin(a) * 5, 0.7, 0.03, 0.012, FOAM, 2.5, 13);
        }
        break;
      case 'post':
        if (!e.on) {
          if (own) audio.wonder('deny', null);
          break;
        }
        audio.wonder('post', e.p);
        this.sparks(e.p, 10, SPARK, 5);
        break;
      case 'wire':
        audio.wonder('wire', [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (e.a[2] + e.b[2]) / 2]);
        for (const p of [e.a, e.b]) this.sparks(p, 14, SPARK, 7);
        fx.flash(e.b[0], e.b[1] + 0.4, e.b[2], 50, 0.25, SPARK);
        break;
      case 'arc':
        for (let i = 0; i + 1 < e.to.length; i += 2) {
          this.bolt(e.to[i], e.to[i + 1], 0.2, 0.03, 0.24, SPARK);
          this.sparks(e.to[i + 1], 3, 0xffc48a, 4);
        }
        fx.flash(e.to[1][0], e.to[1][1], e.to[1][2], 26, 0.12, SPARK);
        audio.wonder('arc', e.to[1]);
        break;
      case 'beam': {
        const from = muzzle(e.by);
        let last: Vec3 = from ? [from.x, from.y, from.z] : e.to[0];
        for (const [i, p] of e.to.entries()) {
          this.bolt(last, p, 0.13, i ? 0.028 : 0.045, i ? 0.12 : 0.025, COLD);
          fx.sprite('smoke', p[0], p[1], p[2], 0, 0.5, 0, 0.5, 0.12, 0.75, 0xd9f4ff, 0.3);
          this.sparks(p, 2, 0xe6faff, 3);
          last = p;
        }
        break;
      }
      case 'glass': {
        const z = m.actors.get(e.z);
        if (!z) break;
        const p: Vec3 = [z.x, z.y + z.height * 0.5 * z.size, z.z];
        audio.wonder('freeze', p);
        this.ring3(p, 0.4);
        for (let i = 0; i < 5; i++)
          fx.sprite(
            'smoke',
            p[0],
            p[1] + (Math.random() - 0.5),
            p[2],
            (Math.random() - 0.5) * 2,
            0.2,
            (Math.random() - 0.5) * 2,
            0.7,
            0.2,
            0.9,
            0xe2f6ff,
            0.35
          );
        break;
      }
      case 'shatter': {
        audio.wonder('shatter', e.p);
        const r = () => Math.random() - 0.5;
        for (let i = 0; i < 16 * fx.amount; i++) {
          const w = Math.random() * 6.283;
          const v = 4 + Math.random() * 7;
          const s = 0.04 + Math.random() * 0.1;
          fx.piece(
            e.p[0],
            e.p[1] + r(),
            e.p[2],
            Math.cos(w) * v,
            1 + Math.random() * 4,
            Math.sin(w) * v,
            s,
            s * 1.8,
            0.014,
            i % 3 ? 0xa9e4f8 : 0xf2fdff,
            1.1
          );
        }
        for (let i = 0; i < 5; i++) {
          const w = (i / 5) * 6.283 + Math.random();
          this.bolt(e.p, [e.p[0] + Math.cos(w) * e.r * 0.8, e.p[1] + r() * 0.8, e.p[2] + Math.sin(w) * e.r * 0.8], 0.14, 0.018, 0.03, COLD);
        }
        this.beamsWave([e.p[0], e.p[1] - 0.9, e.p[2]], e.r, COLD);
        fx.flash(...e.p, 20, 0.12, COLD);
        break;
      }
      case 'ball':
        break;
      case 'hop':
        if (e.on === 'lies') audio.wonder('lies', e.p);
        else {
          audio.wonder('hop', e.p, Math.min(1.9, 0.9 + e.s * 0.055));
          this.sparks(e.p, 5, e.s > 6 ? 0xffd04a : PINK, 6);
          fx.sprite('flash', e.p[0], e.p[1], e.p[2], 0, 0, 0, 0.09, 0.32, 0.12, PINK, 1.6);
        }
        break;
      case 'catch':
        audio.wonder('catch', own ? null : e.p);
        this.beamsWave([e.p[0], e.p[1] - 0.2, e.p[2]], 1.8, PINK);
        break;
      case 'gone':
        this.sparks(e.p, 6, PINK, 3);
        fx.sprite('smoke', e.p[0], e.p[1], e.p[2], 0, 0.6, 0, 0.6, 0.1, 0.5, 0xffd4e8, 0.4);
        break;
      case 'wave': {
        const from = muzzle(e.by);
        const o: Vec3 = from ? [from.x, from.y, from.z] : e.o;
        const d: Vec3 = [e.p[0] - o[0], e.p[1] - o[1], e.p[2] - o[2]];
        const far = Math.hypot(...d) || 1;
        if (this.sounds.length > 10) this.sounds.shift();
        this.sounds.push({ o, d: [d[0] / far, d[1] / far, d[2] / far], far, r: e.r, t: 0 });
        break;
      }
      case 'echo': {
        const [x, y, z] = e.track[0];
        audio.wonder('echo', [x, y + 1, z]);
        this.beamsWave([x, y, z], 2.4, AMBER);
        fx.flash(x, y + 1.8, z, 7, 0.35, AMBER);
        break;
      }
      case 'ghostshot': {
        const g = this.ghosts.get(e.n);
        if (g) g.sinceShot = 0;
        for (const p of e.to) this.bolt(add(e.o, -0.2), p, 0.12, 0.014, 0, AMBER);
        fx.sprite('flash', e.o[0], e.o[1] - 0.15, e.o[2], 0, 0, 0, 0.06, 0.25, 0.1, AMBER, 2);
        audio.shot(e.w, true, 0, e.o);
        break;
      }
    }
  }
  private waves: { p: Vec3; r: number; t: number; color: number }[] = [];
  private beamsWave(p: Vec3, r: number, color: number): void {
    if (this.waves.length > 9) this.waves.shift();
    this.waves.push({ p, r, t: 0, color });
  }
  private halos: { p: Vec3; t: number; r: number }[] = [];
  private ring3(p: Vec3, r: number): void {
    if (this.halos.length > 11) this.halos.shift();
    this.halos.push({ p, t: 0, r });
  }

  // ---- picture ---------------------------------------------------------------------

  /** Quad facing `d`, or the eye. `w` is the width of the line, 0 a soft disc. */
  private ring(p: ArrayLike<number>, d: Vec3 | null, cam: THREE.Camera, r: number, w: number, color: number, k: number): void {
    if (this.nr >= RINGS || k <= 0.01) return;
    if (d) this.q.setFromUnitVectors(this.v.set(0, 0, 1), this.s.set(...d));
    else this.q.copy(cam.quaternion);
    this.m.compose(this.v.set(p[0], p[1], p[2]), this.q, this.s.set(r, r, r));
    this.rings.setMatrixAt(this.nr, this.m);
    this.rings.setColorAt(this.nr, this.c.setHex(color).multiplyScalar(k));
    (this.rings.geometry.attributes.look as THREE.InstancedBufferAttribute).setX(this.nr++, w);
  }
  update(dt: number, m: Match, cam: THREE.Camera, me: Actor): void {
    const w = m.wonders;
    this.time += dt;
    spellTime(this.time);
    const { strands, beams } = this;
    strands.begin();
    beams.begin();
    this.nr = 0;
    this.sprayT += dt;
    const spray = this.sprayT > 0.03;
    if (spray) this.sprayT = 0;
    this.whirls(w.whirls, spray);
    this.wires(m.world.col, w, dt);
    this.spheres(w, dt, cam, me);

    this.bolts = this.bolts.filter((b) => (b.t += dt) < b.life);
    for (const b of this.bolts) strands.add(b.a, b.b, b.wide, b.wild, b.color, 1 - b.t / b.life, 1.6);
    this.sounds = this.sounds.filter((s) => (s.t += dt) * 62 < s.far + 4);
    for (const s of this.sounds)
      for (let i = 0; i < 3; i++) {
        const t = s.t * 62 - i * 1.3;
        if (t < 0.2 || t > s.far) continue;
        const p: Vec3 = [s.o[0] + s.d[0] * t, s.o[1] + s.d[1] * t, s.o[2] + s.d[2] * t];
        this.ring(
          p,
          s.d,
          cam,
          (0.12 + (ECHO.near + ECHO.wide * t) * Math.min(1, t / 6)) * s.r,
          0.12 - i * 0.02,
          AMBER,
          (1 - i * 0.28) * 1.5 * (1 - (t / s.far) * 0.6)
        );
      }
    this.halos = this.halos.filter((h) => (h.t += dt) < 0.35);
    for (const h of this.halos) this.ring(h.p, null, cam, h.r + h.t * 4, 0.08, COLD, 1.4 * (1 - h.t / 0.35));
    this.waves = this.waves.filter((x) => (x.t += dt) < 0.55);
    for (const x of this.waves) {
      const k = x.t / 0.55;
      beams.ring(x.p[0], x.p[1], x.p[2], x.r * (1 - (1 - k) ** 2), 0.09, x.color, 1.6 * (1 - k));
    }
    beams.end();
    strands.end(this.time);
    this.rings.geometry.attributes.look.needsUpdate = this.nr > 0;
    this.count(this.rings, this.nr);
  }
  private whirls(list: Match['wonders']['whirls'], spray: boolean): void {
    const look = this.pools.geometry.attributes.look as THREE.InstancedBufferAttribute;
    let n = 0;
    for (const w of list.slice(-POOLS)) {
      const life = w.age + w.t;
      const open = clamp(w.age / 0.3, 0, 1) * clamp(w.t / 0.45, 0, 1);
      const r = w.r * (0.35 + 0.65 * open);
      this.m.makeScale(r, 1.1 + open * 0.5, r).setPosition(w.p[0], w.p[1] + 0.03, w.p[2]);
      this.pools.setMatrixAt(n, this.m);
      look.setXY(n++, w.age, open);
      this.beams.column(w.p[0], w.p[1], w.p[2], 0.7 + 0.12 * Math.sin(this.time * 9), 4.6, TEAL, open * 0.5);
      this.beams.disc(w.p[0], w.p[1], w.p[2], r * 1.25, TEAL, open * 0.3);
      if (!spray || w.t < 0.3 || life < 0.1) continue;
      for (let i = 0; i < 3 * this.fx.amount; i++) {
        // Drops run inwards on the arms and are thrown up from the middle
        const a = Math.random() * 6.283;
        const d = w.r * (0.35 + Math.random() * 0.6);
        const [x, z] = [w.p[0] + Math.cos(a) * d, w.p[2] + Math.sin(a) * d];
        const [vx, vz] = [-Math.cos(a) * 6 - Math.sin(a) * 6, -Math.sin(a) * 6 + Math.cos(a) * 6];
        this.fx.sprite('spark', x, w.p[1] + 0.35, z, vx, 1.2, vz, 0.42, 0.022, 0.008, FOAM, 1.5, 3);
      }
      const a = Math.random() * 6.283;
      this.fx.sprite(
        'spark',
        w.p[0],
        w.p[1] + 0.3,
        w.p[2],
        Math.cos(a) * 1.6,
        6 + Math.random() * 3,
        Math.sin(a) * 1.6,
        0.7,
        0.028,
        0.01,
        FOAM,
        1.8,
        14
      );
    }
    this.pools.material.uniforms.uTime.value = this.time % 1000;
    if (n) look.needsUpdate = true;
    this.count(this.pools, n);
  }
  /** Height of the floor under a post, asked once. */
  private foot(col: CollisionWorld, p: Vec3): number {
    const key = p.join();
    let y = this.feet.get(key);
    if (y === undefined) {
      if (this.feet.size > 60) this.feet.clear();
      y = col.floorBelow(p[0], p[1], p[2], 1.6) ?? p[1] - 0.34;
      this.feet.set(key, y);
    }
    return y;
  }
  private wires(col: CollisionWorld, w: Match['wonders'], dt: number): void {
    let n = 0;
    const post = (p: Vec3, k: number): void => {
      if (n >= POSTS) return;
      const y = this.foot(col, p);
      const h = Math.max(0.3, p[1] - y);
      this.m.makeScale(k, (h / 1.15) * k, k).setPosition(p[0], y, p[2]);
      this.posts.setMatrixAt(n++, this.m);
      this.beams.disc(p[0], y, p[2], 0.8, SPARK, 0.7 * k);
    };
    for (const [, p] of w.posts) {
      post(p.p, 1);
      // Waits for the other end: a spark runs up again and again
      const up = (this.time * 1.6) % 1;
      this.strands.add(add(p.p, 0), add(p.p, 0.35 + up * 0.5), 0.02, 0.1, SPARK, 1 - up, 1.5);
    }
    for (const x of w.wires) {
      const on = clamp(x.age / 0.12, 0, 1) * clamp(x.t / 0.5, 0, 1);
      const tired = x.t < 2 ? 0.6 + 0.4 * Math.sin(x.t * 26) : 1;
      for (const p of [x.a, x.b]) post(p, clamp(x.t * 4, 0, 1));
      this.strands.add(x.a, x.b, 0.02, 0, 0xffb27a, on, 1.3);
      for (let i = 0; i < 2; i++) this.strands.add(x.a, x.b, 0.05, 0.1 + i * 0.07, SPARK, on * tired * (0.85 - i * 0.3), 1.5);
      // A light runs along the floor below
      const long = Math.hypot(x.b[0] - x.a[0], x.b[2] - x.a[2]);
      const lamps = Math.min(8, Math.ceil(long / 3));
      const y = this.foot(col, x.a);
      if (Math.abs(this.foot(col, x.b) - y) < 0.4)
        for (let i = 0; i < lamps; i++) {
          const k = (i + 0.5) / lamps;
          this.beams.disc(x.a[0] + (x.b[0] - x.a[0]) * k, y, x.a[2] + (x.b[2] - x.a[2]) * k, 1.9, SPARK, 0.28 * on * tired);
        }
    }
    if (w.wires.length && (this.humT -= dt) < 0) {
      this.humT = 0.62;
      const x = w.wires[w.wires.length - 1];
      this.audio.wonder('hum', [(x.a[0] + x.b[0]) / 2, x.a[1], (x.a[2] + x.b[2]) / 2]);
    }
    this.count(this.posts, n);
  }
  private spheres(w: Match['wonders'], dt: number, cam: THREE.Camera, me: Actor): void {
    let n = 0;
    const live = new Set<number>();
    const put = (id: number, p: Vec3, r: number, color: number, long: number): Vec3[] => {
      live.add(id);
      const t = this.trails.get(id) ?? [];
      const last = t[0] ?? p;
      // The rules move it in steps, the picture runs in between
      const k = 1 - Math.exp(-55 * dt);
      const at: Vec3 = [last[0] + (p[0] - last[0]) * k, last[1] + (p[1] - last[1]) * k, last[2] + (p[2] - last[2]) * k];
      const hop = t[1] ? Math.hypot(at[0] - t[1][0], at[1] - t[1][1], at[2] - t[1][2]) : 9;
      // The newest point moves along until it is far enough away to stay
      if (hop < 0.45 && t.length > 1) t[0] = at;
      else t.unshift(at);
      if (t.length > long) t.length = long;
      this.trails.set(id, t);
      if (n < BALLS) {
        this.m.makeScale(r, r, r).setPosition(...at);
        this.balls.setMatrixAt(n, this.m);
        this.balls.setColorAt(n++, this.c.setHex(color));
      }
      return t;
    };
    for (const b of w.marbles) {
      const t = put(b.n, b.p, 0.17, 0x1aa093, 9);
      for (let i = 0; i + 1 < t.length; i++)
        this.strands.add(t[i], t[i + 1], 0.13 * (1 - i / t.length), 0.05, TEAL, 0.8 * (1 - i / t.length), 1.2);
      this.ring(t[0], null, cam, 0.62, 0, TEAL, 0.9);
      this.ring(t[0], null, cam, 0.3 + 0.05 * Math.sin(this.time * 20), 0.14, FOAM, 0.9);
    }
    for (const b of w.balls) {
      const hot = clamp(b.k / 14, 0, 1);
      const color = hot > 0.55 ? 0xffc93a : PINK;
      const r = 0.12 + hot * 0.07;
      const t = put(b.n, b.p, r, 0xf4f6f8, 14);
      for (let i = 0; i + 1 < t.length; i++)
        this.strands.add(t[i], t[i + 1], r * 0.8 * (1 - i / t.length), 0, color, 0.95 * (1 - i / t.length), 1.4 + hot);
      // Smaller on the ground, or the floor would cut it
      this.ring(t[0], null, cam, r * (b.state === 'lies' ? 1.9 : 3.6), 0, color, 0.8 + hot * 0.6);
      if (b.state !== 'lies' && b.state !== 'back') continue;
      // Whoever fired it has to see where to go
      const mine = b.by === me.id;
      const goal = b.state === 'back' ? b.to : b.p;
      const blink = b.state === 'lies' && b.t < 1.2 ? 0.55 + 0.45 * Math.sin(b.t * 22) : 1;
      const k = (mine ? 1 : 0.3) * blink;
      const pulse = (this.time * 1.4) % 1;
      this.beams.ring(goal[0], goal[1] - 0.22, goal[2], BALL.catch, 0.06, PINK, 1.3 * k);
      this.beams.ring(goal[0], goal[1] - 0.22, goal[2], BALL.catch * (1 - pulse * 0.85), 0.05, 0xffd0e6, pulse * k);
      this.beams.column(goal[0], goal[1] - 0.25, goal[2], 0.26, 2.6, PINK, 0.9 * k);
    }
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
    this.count(this.balls, n);
  }

  // ---- ghosts ----------------------------------------------------------------------

  /** Everybody on the map and the ghosts among them, for the drawing of bodies. */
  among(dt: number, actors: Map<string, Actor>, m: Match): Map<string, Actor> {
    const list = m.wonders.echoes;
    if (!list.length && !this.ghosts.size) return actors;
    const out = new Map(actors);
    for (const n of this.ghosts.keys()) if (!list.some((e) => e.n === n)) this.ghosts.delete(n);
    for (const e of list) {
      const g = this.ghost(dt, e, m);
      if (g) out.set(g.id, g);
    }
    return out;
  }
  private ghost(dt: number, e: Echo, m: Match): Actor | null {
    const by = m.actors.get(e.by);
    if (!by) return null;
    let g = this.ghosts.get(e.n);
    if (!g) {
      g = new Actor(`${e.by}${GHOST}${e.n}`, 'player', '');
      g.team = by.team;
      g.weapon = 'encore';
      this.ghosts.set(e.n, g);
    }
    const i = clamp(e.age * ECHO.hz, 0, e.track.length - 1.001);
    const [a, b] = [e.track[Math.floor(i)], e.track[Math.floor(i) + 1]];
    const k = i - Math.floor(i);
    const at = (j: 0 | 1 | 2) => a[j] + (b[j] - a[j]) * k;
    g.alive = true;
    [g.x, g.y, g.z] = [at(0), at(1), at(2)];
    [g.vx, g.vy, g.vz] = [(b[0] - a[0]) * ECHO.hz, (b[1] - a[1]) * ECHO.hz, (b[2] - a[2]) * ECHO.hz];
    g.yaw = a[3] + wrapAngle(b[3] - a[3]) * k;
    const pace = Math.hypot(g.vx, g.vz);
    g.stance = g.sinceShot < 0.6 ? 'stand' : pace > 6 ? 'sprint' : 'stand';
    g.grounded = Math.abs(g.vy) < 1.5;
    g.sinceShot += dt;
    if (Math.random() < 0.25) {
      const r = () => Math.random() - 0.5;
      this.fx.sprite(
        'spark',
        g.x + r() * 0.7,
        g.y + 0.3 + Math.random() * 1.4,
        g.z + r() * 0.7,
        r(),
        1.4,
        r(),
        0.5,
        0.012,
        0.004,
        AMBER,
        3,
        -1
      );
    }
    return g;
  }
}

/** A ring of water: flat outside, a swell, and down into the middle. */
function poolGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 22; i++) {
    const r = 0.02 + (i / 22) * 0.98;
    pts.push(new THREE.Vector2(r, 0.34 * Math.exp(-(((r - 0.42) / 0.2) ** 2)) + 0.03));
  }
  return new THREE.LatheGeometry(pts, 56);
}
function poolMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `attribute vec2 look; varying vec3 vP; varying vec2 vL; varying float vFar;
void main(){ vP = position; vL = look; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vFar = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vP; varying vec2 vL; varying float vFar;
void main(){
  float r = length(vP.xz), an = atan(vP.z, vP.x) / 6.28318;
  float turn = an * 4. + log(r + .02) * 1.9 + uTime * 1.5;
  float arm = abs(fract(turn) - .5) * 2.;
  float fine = abs(fract(turn * 3. + sin(r * 21. - uTime * 6.) * .16) - .5) * 2.;
  float foam = smoothstep(.72, .98, arm) + smoothstep(.86, 1., fine) * .45;
  float edge = smoothstep(1., .62, r), hole = smoothstep(.03, .2, r);
  vec3 c = mix(vec3(.002, .035, .055), vec3(.008, .24, .24), smoothstep(.1, .9, r) * .55 + arm * .45);
  c = mix(c, vec3(.8, 1., .96), clamp(foam, 0., 1.) * .85) + vec3(.1, .9, .75) * (1. - hole) * 1.6;
  float a = edge * vL.y * mix(.7, .95, clamp(foam, 0., 1.));
  gl_FragColor = vec4(c * a * exp(-vFar / 130.), a);
}`,
  });
}
function ringMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `attribute float look; varying vec2 p; varying float w; varying vec3 c;
void main(){ p = position.xy; w = look; c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec2 p; varying float w; varying vec3 c;
void main(){ float r = length(p), a;
if (w <= 0.) { a = max(0., 1. - r); a *= a; }
else { float e = fwidth(r) + .004; a = smoothstep(1., 1. - e, r) * (smoothstep(1. - w - e, 1. - w * .4, r) + .1 * smoothstep(1. - w * 5., 1. - w, r)); }
gl_FragColor = vec4(c * a, 1.); }`,
  });
}
/** Post of a wire: iron pole, three plates of porcelain, a copper ball on top. One metre and fifteen high. */
function postGeometry(): THREE.BufferGeometry {
  const RED = new THREE.Color(0x9c2417);
  const WHITE = new THREE.Color(0xf4f2ea);
  const COPPER = new THREE.Color(0xd07a3c);
  const prof: [r: number, y: number, c: THREE.Color][] = [
    [0, 0, RED],
    [0.15, 0, RED],
    [0.15, 0.03, RED],
    [0.045, 0.06, RED],
    [0.034, 0.8, RED],
    [0.034, 0.8, WHITE],
    ...[0.82, 0.9, 0.98].flatMap((y): [number, number, THREE.Color][] => [
      [0.05, y, WHITE],
      [0.1, y + 0.025, WHITE],
      [0.1, y + 0.04, WHITE],
      [0.05, y + 0.065, WHITE],
    ]),
    [0.03, 1.06, WHITE],
    [0.03, 1.06, COPPER],
    [0.055, 1.1, COPPER],
    [0.055, 1.14, COPPER],
    [0.025, 1.18, COPPER],
    [0, 1.185, COPPER],
  ];
  const g = new THREE.LatheGeometry(
    prof.map(([r, y]) => new THREE.Vector2(r, y)),
    16
  );
  const n = prof.length;
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < g.attributes.position.count; i++) prof[i % n][2].toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
