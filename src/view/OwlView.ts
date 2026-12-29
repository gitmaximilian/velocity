import * as THREE from 'three';
import type { Audio } from '../audio/Audio';
import { clamp, damp, wrapAngle } from '../core/Rng';
import type { Vec3 } from '../core/types';
import { Baker, type Paint } from '../maps/Baker';
import { accentOf } from '../maps/accents';
import { drawBell, yokeOf, type BellProp } from '../maps/KeepKit';
import type { MapDefinition, OwlDef } from '../maps/MapTypes';
import { sharedPaint } from '../maps/Materials';
import { bellRests, FULL, hasBow, lies, ripe, STILL } from '../modes/nightOwls';
import type { Actor } from '../sim/Actor';
import type { OwlEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import { CHIME, complete, PLACES, placeOf, type PartId } from '../weapons/BowDefs';
import { defaultAttachments } from '../weapons/WeaponDefs';
import { Beams } from './Beams';
import type { Cast } from './Cast';
import type { Effects } from './Effects';
import { BOW, drawPart } from './guns/bow';
import { CHALK, Gun } from './guns/Gun';
import { cornered, skin, turned, type V3 } from './guns/Mesher';
import { ease, hump, seg } from './moves';

/** The loud colour of the owls and everything that belongs to them. */
export const OWL_RED = 0xf0244e;
const STONE: Paint = { c: 0xddd8ce, r: 0.78 };
const SHADE: Paint = { c: 0xc4bdb1, r: 0.86 };
const DEEP: Paint = { c: 0x8c847b, r: 0.9 };
const DARK: Paint = { c: 0x241a1f, r: 0.5 };
const CRIMSON: Paint = { c: 0x9e1531, r: 0.45 };
const BRONZE: Paint = { c: 0xb98546, r: 0.3, m: 0.85 };

/** Height of the neck, where the head turns, and where the beak is when it looks straight ahead. */
const NECK = 1.62;
const SIZE = 1.45;
const BEAK = new THREE.Vector3(0, 0.3, 0.62);
/** Seconds of one swallow, one cough, and until a pellet lies there. */
const GULP = 1.15;
const COUGH = 1.5;
const FALL = 0.55;

interface Owl {
  def: OwlDef;
  root: THREE.Group;
  head: THREE.Group;
  jaw: THREE.Group;
  eyes: THREE.ShaderMaterial;
  pellet: THREE.Group;
  /** The part that lies there right now, as a model. */
  part: PartId | null;
  yaw: number;
  look: number;
  next: number;
  /** Seconds since it swallowed and since it coughed. */
  ate: number;
  spat: number;
  /** How many it shows, on its way to how many it had. */
  k: number;
  /** Last place something fell, to look at. */
  at: Vec3 | null;
}

interface Bell {
  body: THREE.Group;
  clapper: THREE.Group;
  rope: THREE.Group;
}

/** Stone owls, the stand of the bow and the big bell. In other modes the owls sleep. */
export class OwlView {
  private group = new THREE.Group();
  private beams = new Beams(this.group);
  private owls: Owl[] = [];
  private stand: THREE.Group | null = null;
  private strung: THREE.Group | null = null;
  private shown = '';
  private bell: Bell | null = null;
  private rung = 99;
  /** The small bells, and seconds since each was hit. */
  private chimes: { o: THREE.Group; p: Vec3; t: number }[] = [];
  private time = 0;
  private parts = new Map<PartId, THREE.Group>();
  private v = new THREE.Vector3();
  private waves: { p: Vec3; r: number; t: number; life: number; k: number }[] = [];

  constructor(
    scene: THREE.Scene,
    private fx: Effects,
    private cast: Cast,
    private audio: Audio
  ) {
    scene.add(this.group);
  }
  /** Everything that stands there from the start. */
  load(def: MapDefinition): void {
    this.clear();
    for (const [i, d] of (def.owls ?? []).entries()) {
      const { root, head, jaw, eyes } = buildOwl();
      root.position.set(...d.perch);
      root.rotation.y = d.yaw;
      root.scale.setScalar(SIZE);
      const pellet = new THREE.Group();
      pellet.visible = false;
      this.group.add(root, pellet);
      const next = 2 + i * 1.7;
      this.owls.push({ def: d, root, head, jaw, eyes, pellet, part: null, yaw: 0, look: 0, next, ate: 99, spat: 99, k: 0, at: null });
    }
    if (def.bowStand) {
      this.stand = buildStand();
      this.stand.position.set(...def.bowStand.p);
      this.stand.rotation.y = def.bowStand.yaw;
      this.stand.visible = false;
      this.strung = new THREE.Group();
      // Upright, its belly to whoever comes, and big enough to read its parts from a few steps away
      this.strung.position.set(0, 1.86, 0.22);
      this.strung.rotation.y = Math.PI / 2;
      this.strung.scale.setScalar(1.7);
      this.stand.add(this.strung);
      this.group.add(this.stand);
    }
    for (const c of def.chimes ?? []) {
      const o = buildChime(c.drop);
      // It swings around the end of its chain
      o.position.set(c.p[0], c.p[1] + c.drop, c.p[2]);
      this.chimes.push({ o, p: c.p, t: 99 });
      this.group.add(o);
    }
    if (def.bell) {
      this.bell = buildBell(def);
      this.group.add(...this.hung());
    }
  }
  private hung(): THREE.Group[] {
    return this.bell ? [this.bell.body, this.bell.clapper, this.bell.rope] : [];
  }
  clear(): void {
    for (const o of [...this.owls.map((x) => x.root), this.stand, ...this.hung(), ...this.chimes.map((x) => x.o)])
      o?.traverse((m) => {
        if (m instanceof THREE.Mesh && !m.userData.kept) m.geometry.dispose();
      });
    for (const x of this.owls) this.group.remove(x.root, x.pellet);
    if (this.stand) this.group.remove(this.stand);
    for (const x of this.hung()) this.group.remove(x);
    for (const x of this.chimes) this.group.remove(x.o);
    this.chimes = [];
    this.owls = [];
    this.stand = this.strung = this.bell = null;
    this.shown = '';
    this.rung = 99;
    this.waves = [];
    this.beams.begin();
    this.beams.end();
  }
  /** Parts lie around only later, so they are built before the match. */
  samples(): THREE.Object3D[] {
    if (!this.owls.length) return [];
    return [this.model('volley'), this.model('flock'), this.model('toll')];
  }
  private model(part: PartId): THREE.Group {
    let g = this.parts.get(part);
    if (!g) {
      this.parts.set(part, (g = buildPart(part)));
      g.traverse((o) => (o.userData.kept = true));
    }
    return g;
  }

  // ---- news ------------------------------------------------------------------------

  /** The mouth of an owl in the world. */
  private mouth(o: Owl): THREE.Vector3 {
    o.head.updateWorldMatrix(true, false);
    return o.head.localToWorld(this.v.copy(BEAK));
  }
  on(e: OwlEvent, m: Match): void {
    const { fx, audio } = this;
    if (e.k === 'string') {
      const p = m.world.def.bowStand?.p;
      if (!p) return;
      audio.owl('string', [p[0], p[1] + 1.4, p[2]]);
      this.wave(p, 3, 0.7, 1.4);
      if (e.full) this.wave(p, 9, 1.4, 1.6);
      fx.flash(p[0], p[1] + 2.2, p[2], 40, 0.4, OWL_RED);
      for (let i = 0; i < 18 * fx.amount; i++) {
        const a = (i / 18) * 6.283;
        fx.sprite('spark', p[0], p[1] + 1.8, p[2], Math.cos(a) * 3, 1.5 + (i % 3), Math.sin(a) * 3, 0.7, 0.026, 0.006, 0xff8aa2, 4, 8);
      }
      return;
    }
    if (e.k === 'feather') {
      const a = m.actors.get(e.by);
      if (!a) return;
      audio.owl('feather', [a.x, a.y + 1.4, a.z]);
      this.wave([a.x, a.y, a.z], 2.4, 0.8, 1.3);
      // Feathers float down around whoever earned it
      for (let i = 0; i < 14 * fx.amount; i++) {
        const w = (i / 14) * 6.283;
        fx.sprite(
          'spark',
          a.x + Math.cos(w),
          a.y + 2.4,
          a.z + Math.sin(w),
          -Math.sin(w),
          -0.7,
          Math.cos(w),
          1.5,
          0.05,
          0.02,
          0xff5a78,
          2,
          1
        );
      }
      return;
    }
    if (e.k === 'chime') {
      const c = this.chimes[e.n];
      if (!c) return;
      c.t = 0;
      const [x, y, z] = c.p;
      // Each has a note of its own
      audio.owl('chime', c.p, [1, 1.122, 1.26, 1.498, 1.682][e.n % 5]);
      fx.flash(x, y, z, 14, 0.3, OWL_RED);
      for (let i = 0; i < 12 * fx.amount; i++) {
        const w = (i / 12) * 6.283;
        fx.sprite('spark', x, y, z, Math.cos(w) * 3, 1, Math.sin(w) * 3, 0.6, 0.026, 0.006, 0xffb0bf, 3, 7);
      }
      return;
    }
    if (e.k === 'thirteen') {
      const { p, from } = m.world.def.bell!;
      this.rung = 0;
      audio.owl('thirteen', p);
      for (let i = 0; i < 5; i++) this.wave([from[0], from[1], from[2]], 60, 1.6 + i * 0.7, 1.2 - i * 0.18);
      return;
    }
    if (e.k === 'bell') {
      const { p } = m.world.def.bell!;
      this.rung = 0;
      audio.owl('bell', p);
      const at = m.world.def.bell!.from;
      for (let i = 0; i < 3; i++) this.wave([at[0], at[1], at[2]], 46, 1.7 + i * 0.5, 1.1 - i * 0.3);
      return;
    }
    const o = this.owls[e.n];
    if (!o) return;
    if (e.k === 'eat') {
      const to = this.mouth(o).clone();
      o.ate = 0;
      o.at = e.p;
      this.cast.swallow(e.z, () => this.mouth(o));
      audio.owl('eat', [to.x, to.y, to.z]);
      // Dust from where it lay runs up to the beak
      for (let i = 0; i < 12 * fx.amount; i++) {
        const t = 0.45 + Math.random() * 0.2;
        const q = [e.p[0] + (Math.random() - 0.5) * 0.7, e.p[1] + 0.3 + Math.random(), e.p[2] + (Math.random() - 0.5) * 0.7];
        fx.sprite('spark', q[0], q[1], q[2], (to.x - q[0]) / t, (to.y - q[1]) / t, (to.z - q[2]) / t, t, 0.03, 0.008, 0xff6a86, 3);
      }
      this.wave(e.p, 1.6, 0.4, 0.9);
    } else if (e.k === 'full') {
      o.spat = 0;
      const p = this.mouth(o);
      audio.owl('full', [p.x, p.y, p.z]);
    } else if (e.k === 'take') {
      const [x, y, z] = o.def.at;
      audio.owl('take', [x, y + 0.6, z]);
      this.wave(o.def.at, 1.8, 0.45, 1.2);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283;
        fx.piece(x, y + 0.3, z, Math.cos(a) * 1.8, 2, Math.sin(a) * 1.8, 0.09, 0.05, 0.07, i % 3 ? 0x8d857b : 0xe9e4da, 1.2);
      }
    }
  }
  private wave(p: Vec3, r: number, life: number, k: number): void {
    if (this.waves.length > 9) this.waves.shift();
    this.waves.push({ p, r, t: 0, life, k });
  }

  // ---- picture ---------------------------------------------------------------------

  /** `me` is null outside of the night shift: nobody wakes them up. */
  update(dt: number, m: Match | null, me: Actor | null): void {
    if (!this.owls.length && !this.stand && !this.bell) return;
    this.time += dt;
    const { beams } = this;
    const s = m?.state;
    const night = !!s?.owls;
    beams.begin();
    for (const [i, o] of this.owls.entries()) {
      const st = night ? s.owls![i] : undefined;
      this.pose(dt, o, night, me);
      const part = me ? lies(st, me.id) : null;
      const waits = !!st?.part && !st.by?.length;
      this.eyes(dt, o, night, st?.k ?? 0, waits);
      if (st) this.circle(o, st.k, waits, !!part);
      this.lie(o, part);
    }
    if (this.stand) this.bench(me, night);
    if (this.bell) this.toll(dt, m, me);
    this.small(dt, s?.chimes, me);
    this.waves = this.waves.filter((w) => (w.t += dt) < w.life);
    for (const w of this.waves) {
      const k = w.t / w.life;
      beams.ring(w.p[0], w.p[1], w.p[2], w.r * (1 - (1 - k) ** 2), w.r > 20 ? 0.025 : 0.09, OWL_RED, w.k * (1 - k));
    }
    beams.end();
  }
  /** The head follows whoever is near, what just fell, or nobody. */
  private pose(dt: number, o: Owl, night: boolean, me: Actor | null): void {
    o.ate += dt;
    o.spat += dt;
    if (!night) return;
    const [x, , z] = o.def.perch;
    const to = (p: ArrayLike<number>): number => clamp(wrapAngle(Math.atan2(p[0] - x, p[2] - z) - o.def.yaw), -1.9, 1.9);
    const busy = o.ate < GULP || o.spat < COUGH;
    if (busy) o.look = to(o.spat < COUGH ? o.def.at : (o.at ?? o.def.at));
    else if (me?.alive && Math.hypot(me.x - o.def.at[0], me.z - o.def.at[2]) < o.def.r + 7) o.look = to([me.x, 0, me.z]);
    else if ((o.next -= dt) < 0) {
      // Now and then, and always all at once, the way owls do
      o.next = 3 + Math.random() * 5;
      o.look = (Math.random() * 2 - 1) * 1.5;
    }
    o.yaw = damp(o.yaw, o.look, busy ? 16 : 6.5, dt);
    const g = o.ate / GULP;
    const c = o.spat / COUGH;
    // Down to the prey with an open beak, then head back and down with it
    const bend = g < 1 ? hump(g, 0, 0.12, 0.34, 0.48) * 0.42 - hump(g, 0.46, 0.58, 0.72, 0.95) * 0.34 : 0;
    const cough = c < 1 ? [0.12, 0.3, 0.52].reduce((n, t, i) => n + hump(c, t, t + 0.05, t + 0.07, t + 0.15) * (0.18 + i * 0.13), 0) : 0;
    const open = Math.max(g < 1 ? hump(g, 0.02, 0.12, 0.42, 0.5) : 0, c < 1 ? hump(c, 0.5, 0.55, 0.62, 0.74) : 0);
    o.head.rotation.set(bend + cough, o.yaw, Math.sin(this.time * 0.7 + o.def.yaw) * 0.02, 'YXZ');
    o.jaw.rotation.x = open * 0.75;
    // What goes down makes the whole bird shake a little
    const gulp = g < 1 ? Math.sin(seg(g, 0.5, 0.85) * Math.PI) : 0;
    o.root.scale.set(1 + gulp * 0.03, 1 - gulp * 0.025, 1 + gulp * 0.03).multiplyScalar(SIZE);
  }
  private eyes(dt: number, o: Owl, night: boolean, k: number, waits: boolean): void {
    // The light comes when it has swallowed, not before
    if (o.ate > GULP * 0.5) o.k = damp(o.k, waits ? FULL : k, 9, dt);
    const u = o.eyes.uniforms;
    u.on.value = damp(u.on.value as number, night ? 1 : 0, 3, dt);
    u.k.value = o.k / FULL;
    u.hot.value = Math.max(
      Math.exp(-Math.max(0, o.ate - GULP * 0.5) * 3) * (o.ate > GULP * 0.5 ? 1 : 0),
      waits ? 0.45 + 0.35 * Math.sin(this.time * 5) : 0
    );
    // Blinks once in a while
    u.lid.value = hump((this.time * 0.21 + o.def.yaw + o.next * 0.001) % 1, 0.96, 0.97, 0.98, 0.995);
  }
  /** Its circle on the floor, with a mark for every one it still wants. */
  private circle(o: Owl, k: number, waits: boolean, mine: boolean): void {
    const [x, y, z] = o.def.at;
    const { r } = o.def;
    const { beams } = this;
    beams.ring(x, y, z, r, 0.012, OWL_RED, waits ? 0.15 : 0.9);
    if (!waits) {
      beams.disc(x, y, z, r, OWL_RED, 0.045 + (k / FULL) * 0.09);
      for (let i = 0; i < FULL; i++) {
        const a = o.def.yaw + ((i + 0.5) / FULL) * Math.PI * 2;
        const on = i < k;
        const beat = on ? 1 : 0.35 + 0.1 * Math.sin(this.time * 2 + i);
        beams.ring(x + Math.sin(a) * (r - 0.42), y, z + Math.cos(a) * (r - 0.42), on ? 0.19 : 0.14, on ? 0.99 : 0.12, OWL_RED, beat);
      }
    }
    if (!mine) return;
    const up = seg(o.spat, FALL + 0.75, FALL + 1.1);
    beams.column(x, y, z, 0.5, 5, OWL_RED, 0.34 * up);
    beams.disc(x, y, z, 1.6, OWL_RED, 0.4 * up);
    const pulse = (this.time * 0.8) % 1;
    beams.ring(x, y, z, 0.5 + pulse * 1.1, 0.06, OWL_RED, (1 - pulse) * 0.9 * up);
  }
  private lie(o: Owl, part: PartId | null): void {
    if (part !== o.part) {
      o.part = part;
      o.pellet.clear();
      if (part) {
        const m = this.model(part);
        m.position.set(0, 0.95, 0);
        o.pellet.add(shell(), m);
      }
    }
    // It leaves the beak with the last cough and falls in a bow onto the middle of the circle
    const t = seg(o.spat, COUGH * 0.52, COUGH * 0.52 + FALL);
    o.pellet.visible = !!part && t > 0;
    if (!o.pellet.visible) return;
    const [x, y, z] = o.def.at;
    const from = this.mouth(o);
    const p = o.pellet.position;
    p.set(from.x + (x - from.x) * t, from.y + (y - from.y) * t * t + Math.sin(t * Math.PI) * 0.5, from.z + (z - from.z) * t);
    o.pellet.rotation.set((1 - t) * 5, 0, (1 - t) * 2);
    const model = o.pellet.children[1];
    const open = ease(seg(o.spat, COUGH * 0.52 + FALL, COUGH * 0.52 + FALL + 0.5));
    model.visible = open > 0;
    model.scale.setScalar(Math.max(0.001, open));
    model.position.y = 0.35 + open * 0.75 + Math.sin(this.time * 1.7) * 0.05;
    model.rotation.y = this.time * 0.9;
  }

  /** What one has so far hangs on the stand, in its place on the bow. */
  private bench(me: Actor | null, night: boolean): void {
    const { stand, strung } = this;
    if (!stand || !strung) return;
    stand.visible = night;
    if (!night) return;
    const have = me ? { ...me.bow, ...me.parts } : {};
    const done = !!me && hasBow(me) && !Object.keys(me.parts).length;
    // An own bow is in the hands. New parts for it lie here before they are put on
    const full = !!me && ripe(me);
    const list = done ? [] : PLACES.map((k) => have[k]).filter((x) => x !== undefined);
    const key = list.join();
    if (key !== this.shown) {
      this.shown = key;
      strung.clear();
      for (const x of list) strung.add(standing(this.model(x), placeOf(x)));
    }
    const { p, yaw } = { p: stand.position, yaw: stand.rotation.y };
    const ready = full || (!done && complete(have));
    const { beams } = this;
    if (ready) {
      const pulse = (this.time * 0.8) % 1;
      beams.column(p.x, p.y + 1, p.z, 0.45, 4.4, OWL_RED, 0.7);
      beams.ring(p.x, p.y, p.z, 0.7 + pulse * 1.3, 0.05, OWL_RED, 1 - pulse);
    }
    beams.disc(p.x + Math.sin(yaw) * 0.5, p.y, p.z + Math.cos(yaw) * 0.5, 1.5, OWL_RED, ready ? 0.5 : 0.16);
    strung.position.y = 1.86 + Math.sin(this.time * 1.4) * 0.015;
  }
  /** The small bells. While one still wants to be heard by somebody with a bow, it glows. */
  private small(dt: number, left: number[] | undefined, me: Actor | null): void {
    const { beams } = this;
    const asks = !!me && !!left && hasBow(me) && !!me.bow && !me.bow.full && !me.trials[0];
    for (const [i, c] of this.chimes.entries()) {
      c.t += dt;
      const s = c.t < 7 ? Math.sin(c.t * 6.4) * 0.7 * Math.exp(-c.t * 0.75) : 0;
      c.o.rotation.set(s * 0.5, 0, s);
      if (!asks) continue;
      const k = (left[i] ?? 0) / CHIME.time;
      const y = c.p[1] - 0.34;
      // Sounding: a ring that runs empty. Silent: a faint one that breathes
      if (k > 0) beams.ring(c.p[0], y, c.p[2], 0.35 + k * 0.75, 0.14, OWL_RED, 1.1);
      else beams.ring(c.p[0], y, c.p[2], 0.42, 0.1, OWL_RED, 0.5 + 0.25 * Math.sin(this.time * 2.4 + i));
    }
  }
  private toll(dt: number, m: Match | null, me: Actor | null): void {
    this.rung += dt;
    const { body, clapper, rope } = this.bell!;
    // One long pull at the rope, then it swings itself to rest. The clapper is always a little late
    const t = this.rung;
    const swing = (x: number) => (x > 0 && x < 16 ? Math.sin(x * 2.3) * 0.5 * Math.exp(-x * 0.24) * Math.min(1, x * 3) : 0);
    body.rotation.z = swing(t);
    clapper.rotation.z = swing(t - 0.24) * 1.35;
    rope.position.y = -swing(t) * 1.1;
    const from = m?.world.def.bell?.from;
    if (!from || !m?.state.bell || !me) return;
    const { beams } = this;
    const on = !bellRests(m) && m.state.phase === 'live';
    const still = m.state.bell.t / STILL;
    beams.ring(from[0], from[1], from[2], 0.85, 0.05, OWL_RED, on ? 0.9 : 0.16);
    beams.disc(from[0], from[1], from[2], 1.2, OWL_RED, on ? 0.35 : 0.06);
    if (on) beams.column(from[0], from[1], from[2], 0.5, 3, OWL_RED, 0.28);
    // As long as everything stands still a circle around oneself runs empty
    if (still > 0) beams.ring(me.x, me.y, me.z, 1.2 + still * 3.4, 0.03, OWL_RED, 0.8);
  }
}

// ---- stone -------------------------------------------------------------------------

/** Rings from bottom to top: height, middle, half width, half depth. The corners stay a little hard, it is cut stone. */
function body(b: Baker, p: Paint, rings: [y: number, z: number, w: number, d: number][], c = 0.5, steps = 4): void {
  skin(
    b,
    p,
    rings.map(([y, z, w, d]) => cornered(w * 2, d * 2, Math.min(w, d) * 2 * c, steps).map(([u, v]): V3 => [u, y, z + v])),
    true
  );
}
/** A feather cut into the stone: a plate that ends in a point, lying against a slope. */
function feather(b: Baker, p: Paint, at: V3, w: number, l: number, yaw: number, lean: number): void {
  const e = new THREE.Euler(lean, yaw, 0, 'YXZ');
  const v = new THREE.Vector3();
  const pt = (x: number, y: number, z: number): V3 => {
    v.set(x, y, z).applyEuler(e);
    return [v.x + at[0], v.y + at[1], v.z + at[2]];
  };
  const out = [
    [-w, 0],
    [w, 0],
    [w * 0.92, -l * 0.55],
    [0, -l],
    [-w * 0.92, -l * 0.55],
  ];
  const t = 0.05;
  skin(b, p, [out.map(([x, y]) => pt(x, y, 0)), out.map(([x, y]) => pt(x * 0.86, y * 0.93, t))], false);
}
function finish(b: Baker): THREE.Group {
  const g = new THREE.Group();
  b.flush(g, false, () => sharedPaint());
  for (const o of g.children) {
    o.castShadow = true;
    o.receiveShadow = true;
    o.matrixAutoUpdate = true;
  }
  return g;
}
const SIDES = [-1, 1] as const;

function buildOwl(): { root: THREE.Group; head: THREE.Group; jaw: THREE.Group; eyes: THREE.ShaderMaterial } {
  const b = new Baker();
  // The block it was cut from
  b.box(SHADE, 0, 0.1, 0, 1.36, 0.2, 1.24, { bevel: 0.04 });
  b.box(STONE, 0, 0.27, 0, 1.16, 0.16, 1.06, { bevel: 0.035 });
  b.box(CRIMSON, 0, 0.2, 0, 1.2, 0.03, 1.1);
  body(b, STONE, [
    [0.34, -0.02, 0.3, 0.27],
    [0.5, 0, 0.43, 0.38],
    [0.85, 0.03, 0.53, 0.47],
    [1.2, 0.02, 0.54, 0.46],
    [1.48, -0.01, 0.47, 0.4],
    [1.64, -0.02, 0.37, 0.33],
  ]);
  // Rows of feathers on the breast, every second one shifted by half
  for (let row = 0; row < 6; row++) {
    const y = 1.48 - row * 0.185;
    const n = row % 2 ? 4 : 5;
    const r = 0.44 + Math.sin(((row + 1.2) / 6.6) * Math.PI) * 0.075;
    for (let i = 0; i < n; i++) {
      const a = ((i - (n - 1) / 2) / 4.4) * 1.9;
      feather(b, (row + i) % 2 ? STONE : SHADE, [Math.sin(a) * r * 1.02, y, Math.cos(a) * r * 0.9], 0.105, 0.25, a, 0.1 - row * 0.045);
    }
  }
  for (const s of SIDES) {
    // Folded wings: a shoulder and three long quills
    b.at(s * 0.53, 0, -0.04, 0, () => {
      body(
        b,
        STONE,
        [
          [0.6, -0.16, 0.02, 0.06],
          [0.86, -0.06, 0.075, 0.27],
          [1.22, 0, 0.1, 0.33],
          [1.46, -0.01, 0.085, 0.25],
          [1.58, -0.02, 0.03, 0.12],
        ],
        0.7
      );
      for (let i = 0; i < 4; i++)
        b.box(DEEP, s * 0.088, 0.98 + i * 0.012, -0.2 + i * 0.115, 0.022, 0.42 - i * 0.045, 0.018, { rx: 0.16, bevel: 0.004 });
      for (let i = 0; i < 3; i++)
        feather(b, STONE, [s * 0.075, 1.0 - i * 0.03, -0.26 + i * 0.05], 0.08, 0.62 - i * 0.12, s * (Math.PI / 2), -0.05);
    });
    // Feet over the edge of the block, three claws each
    b.geo(SHADE, new THREE.SphereGeometry(0.15, 14, 10), s * 0.24, 0.44, 0.32);
    for (let i = -1; i <= 1; i++) {
      const x = s * 0.24 + i * 0.085;
      b.geo(STONE, new THREE.CapsuleGeometry(0.043, 0.16, 5, 10), x, 0.385, 0.45, { rx: Math.PI / 2 - 0.12 });
      b.geo(DARK, new THREE.ConeGeometry(0.036, 0.14, 8), x, 0.335, 0.575, { rx: Math.PI - 0.5 });
    }
  }
  // Tail behind the block
  for (const [x, l] of [
    [0, 0.62],
    [-0.13, 0.52],
    [0.13, 0.52],
  ])
    feather(b, SHADE, [x, 0.72, -0.38], 0.1, l, Math.PI, 0.12);
  const root = finish(b);

  const h = new Baker();
  body(
    h,
    STONE,
    [
      [-0.06, -0.02, 0.36, 0.32],
      [0.06, 0, 0.5, 0.42],
      [0.3, 0.02, 0.58, 0.47],
      [0.52, 0, 0.55, 0.44],
      [0.68, -0.03, 0.42, 0.34],
      [0.75, -0.04, 0.24, 0.2],
    ],
    0.55,
    5
  );
  const eyes = eyeMaterial();
  const gaze: THREE.Mesh[] = [];
  for (const s of SIDES) {
    // The disc around each eye: rays of stone, deeper towards the middle
    h.at(s * 0.245, 0.36, 0.4, s * 0.27, () => {
      turned(
        h,
        SHADE,
        0,
        0,
        [
          [-0.02, 0],
          [-0.02, 0.165],
          [0.015, 0.2],
          [0.035, 0.27],
          [0.06, 0.285],
          [0.1, 0.27],
        ],
        36
      );
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        h.box(i % 2 ? STONE : DEEP, Math.cos(a) * 0.222, Math.sin(a) * 0.222, 0.03, 0.095, 0.026, 0.045, { rz: a, bevel: 0.006 });
      }
      h.geo(DARK, new THREE.TorusGeometry(0.158, 0.02, 10, 40), 0, 0, 0.022);
    });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.2, 32, 16, 0, Math.PI * 2, 0, 0.84), eyes);
    eye.rotation.set(Math.PI / 2, 0, 0);
    const socket = new THREE.Group();
    socket.position.set(s * 0.245, 0.36, 0.4);
    socket.rotation.y = s * 0.27;
    eye.position.z = -0.105;
    socket.add(eye);
    gaze.push(eye);
    // Ears: two blades that lean outwards, and the brow that runs up into them
    skin(
      h,
      STONE,
      [
        [s * 0.1, 0.56, 0.4, 0.05],
        [s * 0.27, 0.7, 0.33, 0.07],
        [s * 0.42, 0.88, 0.16, 0.07],
        [s * 0.53, 1.12, -0.02, 0.012],
      ].map(([x, y, z, r]): V3[] => [
        [x - r * 0.9, y + r * 0.6, z],
        [x, y, z + r],
        [x + r * 0.9, y - r * 0.6, z],
        [x, y, z - r * 1.6],
      ]),
      false
    );
  }
  // Rows of small feathers over the crown and the neck
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i - 2) * 0.42;
      const r = 0.5 - row * 0.035;
      feather(h, i % 2 ? STONE : SHADE, [Math.sin(a) * r * 1.08, 0.62 - row * 0.2, Math.cos(a) * r * 0.86], 0.12, 0.27, a, -0.04);
    }
  // Upper beak
  skin(
    h,
    BRONZE,
    [
      [0.4, 0.44, 0.03, 0.03],
      [0.33, 0.53, 0.062, 0.055],
      [0.24, 0.605, 0.05, 0.05],
      [0.13, 0.62, 0.006, 0.012],
    ].map(([y, z, w, d]): V3[] => [
      [0, y + d * 0.5, z + d],
      [w, y, z],
      [0, y - d * 0.3, z - d],
      [-w, y, z],
    ]),
    false
  );
  const head = finish(h);
  for (const e of gaze) head.add(e.parent!);
  const j = new Baker();
  skin(
    j,
    BRONZE,
    [
      [0, 0, 0.05, 0.03],
      [-0.05, 0.075, 0.04, 0.028],
      [-0.09, 0.12, 0.006, 0.008],
    ].map(([y, z, w, d]): V3[] => [
      [0, y + d, z],
      [w, y, z],
      [0, y - d, z],
      [-w, y, z],
    ]),
    false
  );
  j.geo(DARK, new THREE.SphereGeometry(0.05, 12, 8), 0, 0.01, -0.02);
  const jaw = finish(j);
  jaw.position.set(0, 0.25, 0.46);
  head.add(jaw);
  head.position.set(0, NECK, 0);
  root.add(head);
  return { root, head, jaw, eyes };
}
/** An eye with a ring of eight marks. Each one swallowed lights the next. */
function eyeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { k: { value: 0 }, on: { value: 0 }, hot: { value: 0 }, lid: { value: 0 } },
    vertexShader: `varying vec2 p; varying vec3 n, e;
void main(){ p = position.xz / .149; n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); e = -normalize(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float k, on, hot, lid; varying vec2 p; varying vec3 n, e;
void main(){
  float r = length(p), w = fwidth(r) + .004;
  // From the top down on both sides, so that both eyes and both halves are the same
  float a = abs(atan(p.x, -p.y)) / 3.14159, cell = floor(a * 4.), in01 = fract(a * 4.);
  float gap = smoothstep(.06, .12, in01) * smoothstep(.06, .12, 1. - in01);
  float ring = smoothstep(.54 - w, .54, r) * smoothstep(.9 + w, .9, r) * gap;
  float fill = clamp(k * 8. - cell * 2., 0., 2.) * .5;
  float pupil = smoothstep(.36 + w, .36, r), rim = smoothstep(.36 - w, .36, r) * smoothstep(.44 + w, .44, r);
  vec3 red = vec3(.95, .035, .13);
  vec3 c = vec3(.035, .012, .018);
  c += red * ring * (.1 + fill * 1.9 + hot * 1.2) * on;
  c += red * pupil * (.12 + k * .9 + hot * 1.6) * on;
  c += red * rim * (.7 + hot) * on;
  c = mix(c, vec3(.62, .59, .55), step(1. - lid * 2.2, abs(p.y)) * step(.01, lid));
  float s = pow(max(0., dot(reflect(-e, n), normalize(vec3(.3, .8, .5)))), 40.);
  gl_FragColor = vec4(c + s * .5, 1.);
}`,
  });
}

// ---- pellet, stand and bell ----------------------------------------------------------

let husk: THREE.Group | null = null;
/** A lump of felt and stone, open at the top. */
function shell(): THREE.Object3D {
  if (!husk) {
    const b = new Baker();
    const lump: Paint = { c: 0x7e766d, r: 0.95 };
    turned(
      b,
      lump,
      0,
      0,
      [
        [-0.27, 0.0],
        [-0.24, 0.1],
        [-0.12, 0.165],
        [0.04, 0.175],
        [0.17, 0.13],
        [0.24, 0.05],
        [0.25, 0],
      ],
      14
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      b.geo(
        i % 3 ? lump : STONE,
        new THREE.IcosahedronGeometry(0.06 + (i % 3) * 0.012, 0),
        Math.cos(a) * 0.15,
        Math.sin(a) * 0.13,
        -0.16 + i * 0.04
      );
    }
    b.geo({ c: OWL_RED, glow: 1.5 }, new THREE.TorusGeometry(0.168, 0.011, 8, 28), 0, 0, 0.05);
    b.geo({ c: OWL_RED, glow: 1.5 }, new THREE.TorusGeometry(0.168, 0.011, 8, 28), 0, 0, -0.05);
    husk = finish(b);
    for (const o of husk.children) o.position.y = 0.16;
    husk.traverse((o) => (o.userData.kept = true));
  }
  return husk.clone();
}
/** A part of the bow, three times as big as in the hand, around its own middle. */
function buildPart(part: PartId): THREE.Group {
  const g = new Gun(CHALK, CHALK, defaultAttachments('nocturne'), true);
  drawPart(g, part);
  const all = new THREE.Group();
  for (const b of [g.b, g.mag, g.bolt, g.pump, g.swing]) all.add(finish(b));
  // The middle of each lies somewhere else on the bow
  const place = placeOf(part);
  for (const o of all.children) o.position.set(0, 0, place === 'tip' ? 0.3 : BOW.riser);
  const out = new THREE.Group();
  all.scale.setScalar(place === 'grip' ? 4 : place === 'limbs' ? 1.9 : 2.6);
  out.add(all);
  return out;
}
/** The same part in its place on the bow. */
function standing(model: THREE.Group, place: 'grip' | 'limbs' | 'tip'): THREE.Group {
  const g = model.children[0].clone();
  g.scale.setScalar(1);
  g.position.set(0, 0, place === 'tip' ? -0.3 + BOW.riser : 0);
  return g as THREE.Group;
}
function buildStand(): THREE.Group {
  const b = new Baker();
  const drum = (p: Paint, r: number, y0: number, y1: number, r1 = r) => {
    b.geo(p, new THREE.CylinderGeometry(r1, r, y1 - y0, 8), 0, (y0 + y1) / 2, 0, { ry: Math.PI / 8 });
  };
  drum(SHADE, 0.56, 0, 0.12);
  drum(STONE, 0.48, 0.12, 0.2, 0.42);
  drum(STONE, 0.36, 0.2, 0.86, 0.33);
  drum(CRIMSON, 0.345, 0.5, 0.54, 0.345);
  drum(STONE, 0.33, 0.86, 0.94, 0.45);
  drum(SHADE, 0.47, 0.94, 1.05);
  drum({ c: OWL_RED, glow: 1.2 }, 0.4, 1.05, 1.058);
  // Two horns that hold the bow, joined below
  for (const s of SIDES) {
    const line: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      line.push([s * (0.1 + Math.sin(t * Math.PI * 0.72) * 0.5), 1.04 + t * 1.5, -0.1]);
    }
    skin(
      b,
      STONE,
      line.map(([x, y, z], i): V3[] => {
        const w = 0.075 - i * 0.0052;
        return [
          [x - w, y, z],
          [x, y, z + w],
          [x + w, y, z],
          [x, y, z - w],
        ];
      }),
      false
    );
    const [x, y, z] = line[10];
    b.geo(BRONZE, new THREE.SphereGeometry(0.045, 14, 10), x, y + 0.03, z);
    b.box(BRONZE, s * 0.02, 1.86, -0.03, 0.03, 0.05, 0.2, { bevel: 0.008 });
  }
  b.box(STONE, 0, 1.5, -0.12, 0.09, 0.95, 0.07, { bevel: 0.02 });
  return finish(b);
}
/** A small bell on a chain, around the point it hangs from. */
function buildChime(drop: number): THREE.Group {
  const b = new Baker();
  b.geo(DARK, new THREE.CylinderGeometry(0.02, 0.02, drop, 6), 0, -drop / 2, 0);
  b.geo(CRIMSON, new THREE.TorusGeometry(0.07, 0.022, 8, 16), 0, -drop + 0.3, 0);
  const line = [
    [0, 0.27],
    [0.09, 0.26],
    [0.15, 0.2],
    [0.18, 0.05],
    [0.22, -0.12],
    [0.31, -0.25],
    [0.31, -0.28],
    [0.26, -0.26],
    [0.14, 0.02],
    [0, 0.12],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  b.geo(BRONZE, new THREE.LatheGeometry(line.reverse(), 28), 0, -drop, 0);
  b.geo({ c: OWL_RED, glow: 1.1 }, new THREE.TorusGeometry(0.235, 0.014, 8, 28), 0, -drop - 0.13, 0, { rx: Math.PI / 2 });
  b.geo(DARK, new THREE.SphereGeometry(0.06, 12, 8), 0, -drop - 0.27, 0);
  return finish(b);
}
/** The bell the map has hung up, or a plain one where a map only names the place. */
function buildBell(def: MapDefinition): Bell {
  const at = def.bell!.p;
  const prop = (def.props ?? []).find((x): x is BellProp => x.kind === 'bell');
  const p: BellProp = prop ?? {
    kind: 'bell',
    x: at[0],
    y: at[1] - 1,
    z: at[2],
    r: 1,
    beam: 3,
    rope: [at[0], at[1] - 3, at[2] + 1.2],
    top: at[1] + 2,
  };
  const make = (part: 'bell' | 'clapper' | 'rope'): THREE.Group => {
    const b = new Baker();
    drawBell(part, b, p, accentOf(def.id));
    const g = finish(b);
    if (part !== 'rope') g.position.set(p.x, yokeOf(p), p.z);
    return g;
  };
  return { body: make('bell'), clapper: make('clapper'), rope: make('rope') };
}
