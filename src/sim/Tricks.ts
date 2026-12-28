import type { Vec3 } from '../core/types';
import { HIT_AT, type Actor, type BossKind, type Doing, type Trait, type ZombieKind } from './Actor';
import { moveBody, turn } from './Body';
import type { Sign } from './events';
import type { Brain, Horde } from './Horde';
import { isWonder } from '../weapons/WonderDefs';
import type { Match } from './Match';

/** More of them never walk at the same time, whoever calls. */
export const MAX_ALIVE = 28;
/** The scream: those within `r` hurry for `hurry` seconds, and a few more come out of the ground. */
export const SCREAM = { windup: 1.1, r: 14, hurry: 5, faster: 1.45, calls: 2, cool: 14 };
/** Where a riot shield does not cover: below this share of the height, and beside this much of the front (a cosine). */
export const GUARD = { feet: 0.4, front: 0.42, hp: 1.2, open: 1.8 };
/** One long jump. The spot is marked from the moment it crouches. */
export const LEAP = { windup: 0.7, min: 4.5, max: 11, speed: 11, r: 1.35, dmg: 28, cool: 6 };
/** Rubble of the thrower. In the air for `min` seconds at least, the spot marked all the time. */
export const LOB = { windup: 1.15, r: 3, dmg: 58, min: 0.95, max: 1.5, cool: 4.2 };
/** The charge runs straight along a lane that is drawn before. Its direction is fixed `lock` seconds before it starts. */
export const CHARGE = { windup: 1.15, lock: 0.35, speed: 11, far: 20, wide: 1.25, dmg: 62, stun: 2.6, cool: 5 };
/** Hands out of the ground where somebody stands. Whoever moves on or is in the air is safe. */
export const GRASP = { windup: 0.8, r: 2.1, fuse: 0.95, every: 0.45, n: 3, dmg: 40, hop: 0.45, cool: 3.6 };
export const DOME = { windup: 1.3, r: 3.4, time: 14, through: 0.1, calls: 3, cool: 17 };
export const WARD = { r: 6.5, through: 0.4, boss: 0.6 };
export const HEAL = { r: 7, every: 3, k: 0.1, boss: 0.015 };
export const CHILL = { hit: 2.5, burst: 1.5, r: 3, slow: 0.8 };
/** Patches of fire from the burning ones, counted together. */
const FIRES = 5;
const BLAST: ReadonlySet<string> = new Set(['frag', 'sticky', 'blast', 'airstrike', 'gunship']);
/** Their owner stands somewhere else. */
const MACHINE: ReadonlySet<string> = new Set(['sentry', 'wingman', 'gunship', 'airstrike']);

/** Which boss a round brings, unless somebody asks for another: every fifth round the next of the four. */
export const bossOf = (round: number): BossKind => ((Math.max(1, Math.floor(round / 5)) - 1) % 4) as BossKind;

/** A spot on the floor that goes off when its time is over. */
interface Mark {
  p: Vec3;
  r: number;
  t: number;
  dmg: number;
  by: Actor;
  /** Can be jumped over. */
  hop: boolean;
}

/** What only some zombies can do: the special moves of kinds and bosses, and the traits of elites. */
export class Tricks {
  private marks: Mark[] = [];
  constructor(private horde: Horde) {}

  private sign(m: Match, a: Actor, what: Sign, p: Vec3, r: number, more: { to?: Vec3; s?: number; h?: number; by?: string } = {}): void {
    m.emit({ t: 'sign', id: a.id, what, p: cm(p), r: Math.round(r * 100) / 100, ...more });
  }
  private begin(b: Brain, act: Doing, t: number, prey: Actor | null): void {
    b.act = act as Brain['act'];
    b.actT = t;
    b.prey = prey;
    b.a.doing = act;
    b.a.attackT = t + HIT_AT;
  }
  private stun(b: Brain, t: number): void {
    this.begin(b, 'stun', t, null);
    b.a.attackT = 0;
  }
  room(): number {
    return MAX_ALIVE - this.horde.brains.size;
  }
  /** Lets some more climb out close to a place, never right beside a player. */
  private call(m: Match, at: Actor, n: number, kinds: ZombieKind[], master = ''): void {
    for (let i = Math.min(n, this.room()); i > 0; i--) {
      const z = this.horde.spawn(m, m.rng.pick(kinds), this.horde.round, [], undefined, { x: at.x, y: at.y, z: at.z });
      if (z) this.horde.brains.get(z.id)!.master = master;
    }
  }

  // ---- time ------------------------------------------------------------------

  /** Spots that were announced go off. */
  roll(dt: number, m: Match, goals: Actor[]): void {
    for (const k of [...this.marks]) {
      if ((k.t -= dt) > 0) continue;
      this.marks.splice(this.marks.indexOf(k), 1);
      this.sign(m, k.by, k.hop ? 'burst' : 'crash', k.p, k.r);
      for (const p of goals) {
        const d = Math.hypot(p.x - k.p[0], p.z - k.p[2]);
        const up = p.y - k.p[1];
        if (d > k.r || up < -1.2 || up > (k.hop ? GRASP.hop : 1.8)) continue;
        if (!k.hop && !m.world.col.canSee(k.p[0], k.p[1] + 0.6, k.p[2], p.x, p.y + 0.6, p.z)) continue;
        m.hurt(p, k.by, k.dmg * (1 - 0.4 * (d / k.r)), false, 'zombie', [k.p[0], k.p[1] + 0.5, k.p[2]]);
      }
    }
  }
  /** What traits do by themselves. */
  passive(b: Brain, dt: number, m: Match, flat: number): void {
    const a = b.a;
    b.cool -= dt;
    b.call -= dt;
    b.frenzy -= dt;
    if (a.zombie === 'shield' && a.guard > 0 && (a.crawl || a.armLost)) this.drop(b, m);
    if (a.boss === 3 && a.guard > 0) {
      b.dome -= dt;
      const alone = ![...this.horde.brains.values()].some((o) => o.master === a.id && o.a.alive);
      if (alone || b.dome <= 0) {
        a.guard = 0;
        this.sign(m, a, 'guard', [a.x, a.y + 1.4, a.z], 0);
      }
    }
    for (const t of a.traits) {
      if (t === 'healer' && (b.heal -= dt) <= 0) {
        b.heal = HEAL.every;
        let any = false;
        for (const o of this.horde.brains.values()) {
          const v = o.a;
          if (o === b || !v.alive || v.hp >= v.maxHp || Math.hypot(v.x - a.x, v.z - a.z) > HEAL.r || Math.abs(v.y - a.y) > 3) continue;
          v.hp = Math.min(v.maxHp, v.hp + v.maxHp * (v.zombie === 'boss' ? HEAL.boss : HEAL.k));
          any = true;
        }
        if (any) this.sign(m, a, 'heal', [a.x, a.y, a.z], HEAL.r);
      }
      if (t === 'burning' && (b.trail -= dt) <= 0) {
        b.trail = 2.2;
        if (flat < 10 && a.grounded) this.fire(m, a, 1.1, 3);
      }
    }
  }
  private fire(m: Match, a: Actor, r: number, t: number): void {
    if (m.arsenal.clouds.filter((c) => c.by === 'horde').length >= FIRES) return;
    m.arsenal.cloud({ id: m.nextId(), kind: 'fire', by: 'horde', p: cm([a.x, this.horde.floorOf(a), a.z]), r, t });
  }
  /** Somebody else holds a hand over this one. */
  warded(b: Brain): boolean {
    for (const o of this.horde.brains.values())
      if (o !== b && o.a.alive && o.rise <= 0 && o.a.traits.includes('warden') && Math.hypot(o.a.x - b.a.x, o.a.z - b.a.z) < WARD.r)
        return true;
    return false;
  }

  // ---- special moves -----------------------------------------------------------

  /** Returns true when the zombie is busy with something of its own and does not walk on. */
  step(b: Brain, dt: number, m: Match, t: Actor, flat: number, goals: Actor[]): boolean {
    const a = b.a;
    const col = m.world.col;
    const kind = a.zombie!;
    const hold = (face = 0): true => {
      if (face) a.yaw = turn(a.yaw, Math.atan2(a.x - t.x, a.z - t.z), face, dt);
      moveBody(a, 0, 0, 9, dt, col);
      a.stance = 'stand';
      b.stuck = 0;
      return true;
    };
    switch (b.act) {
      case 'stun':
        return hold();
      case 'scream':
      case 'throw':
      case 'call':
      case 'grasp':
        return hold(5);
      case 'crouch':
        a.yaw = turn(a.yaw, Math.atan2(a.x - b.tx, a.z - b.tz), 9, dt);
        return hold();
      case 'aim':
        return hold(b.actT > CHARGE.lock ? 5 : 0);
      case 'leap':
        return this.fly(b, dt, m, goals);
      case 'charge':
        return this.run(b, dt, m, goals);
    }
    if (b.act || a.crawl || !a.grounded) return false;
    // The voice goes on after the breath
    if (a.doing === 'scream' && a.attackT > 0) return hold();
    const ready = b.cool <= 0 && b.rest <= 0 && b.sees;

    if (kind === 'screamer' && ready && b.calls > 0 && flat < 24 && flat > 3) {
      this.begin(b, 'scream', SCREAM.windup, t);
      return hold(5);
    }
    if (kind === 'shield' && a.guard > 0 && flat < 1.35 && t.stance === 'slide' && Math.hypot(t.vx, t.vz) > 4 && this.front(a, t.x, t.z)) {
      this.sign(m, a, 'knock', [a.x, a.y + 0.9, a.z], 1, { by: t.id });
      this.stun(b, GUARD.open);
      return hold();
    }
    if (kind === 'leaper' && ready && flat > LEAP.min && flat < LEAP.max && this.plan(b, m, t)) {
      this.begin(b, 'crouch', LEAP.windup, t);
      const s = LEAP.windup + this.air(b);
      this.sign(m, a, 'mark', [b.tx, b.ty, b.tz], LEAP.r, { s });
      return hold();
    }
    if (kind !== 'boss') return false;
    if (a.boss === 1 && ready && flat > 4.5 && flat < 32) {
      this.begin(b, 'throw', LOB.windup, t);
      return hold(5);
    }
    if (a.boss === 2 && ready && flat > 5 && flat < 24 && Math.abs(t.y - a.y) < 1.2 && b.clear) {
      this.begin(b, 'aim', CHARGE.windup, t);
      return hold(5);
    }
    if (a.boss === 3 && b.sees && flat < 22) {
      if (b.call <= 0 && b.rest <= 0 && a.guard <= 0) {
        this.begin(b, 'call', DOME.windup, t);
        return hold(5);
      }
      if (ready) {
        this.begin(b, 'grasp', GRASP.windup, t);
        return hold(5);
      }
      // It lets others do the walking
      if (flat > 5 && flat < 13) return hold(5);
    }
    return false;
  }

  /** What was announced happens. */
  land(b: Brain, m: Match): void {
    const a = b.a;
    const act = b.act;
    const v = b.prey;
    b.act = b.prey = null;
    b.rest = 0.7;
    switch (act) {
      case 'scream': {
        b.cool = SCREAM.cool;
        b.calls--;
        a.attackT = 0.9;
        for (const o of this.horde.brains.values())
          if (o !== b && o.a.zombie !== 'boss' && Math.hypot(o.a.x - a.x, o.a.z - a.z) < SCREAM.r) o.frenzy = SCREAM.hurry;
        this.sign(m, a, 'scream', [a.x, a.y, a.z], SCREAM.r);
        this.call(m, a, 2 + m.rng.int(2), ['walker', 'runner']);
        return;
      }
      case 'crouch': {
        const s = this.air(b);
        a.vx = (b.tx - a.x) / s;
        a.vz = (b.tz - a.z) / s;
        a.vy = (b.ty - a.y) / s + (24.5 * s) / 2;
        a.grounded = false;
        b.struck = false;
        this.begin(b, 'leap', s + 0.6, v);
        return;
      }
      case 'throw': {
        const n = a.hp < a.maxHp * 0.3 ? 3 : a.hp < a.maxHp * 0.6 ? 2 : 1;
        b.cool = LOB.cool;
        if (v?.mobile) for (let i = 0; i < n; i++) this.lob(b, m, v, i);
        return;
      }
      case 'aim':
        b.dx = -Math.sin(a.yaw);
        b.dz = -Math.cos(a.yaw);
        b.struck = false;
        this.begin(b, 'charge', CHARGE.far / CHARGE.speed, v);
        return;
      case 'charge':
        // Nothing in the way: it runs out of breath
        b.cool = CHARGE.cool;
        b.rest = 1.1;
        a.vx *= 0.3;
        a.vz *= 0.3;
        return;
      case 'call':
        b.call = DOME.cool;
        this.call(m, a, DOME.calls + Math.max(0, m.people().length - 1), ['walker', 'walker', 'runner'], a.id);
        if ([...this.horde.brains.values()].some((o) => o.master === a.id && o.a.alive)) {
          a.guard = 1;
          b.dome = DOME.time;
        }
        this.sign(m, a, 'call', [a.x, a.y, a.z], a.guard > 0 ? DOME.r : 0);
        return;
      case 'grasp':
        b.cool = GRASP.cool + GRASP.n * GRASP.every;
        b.hands = GRASP.n;
        b.handT = 0;
        b.victim = v;
        return;
      case 'leap':
        a.vx = a.vz = 0;
        b.cool = LEAP.cool;
        return;
      case 'stun':
        b.cool = Math.max(b.cool, 1.2);
        a.doing = null;
    }
  }

  /** Seconds a planned jump is in the air. */
  private air(b: Brain): number {
    return Math.max(0.45, Math.hypot(b.tx - b.a.x, b.tz - b.a.z) / LEAP.speed);
  }
  /** Looks for a place to land on, ahead of whoever runs, with nothing in the way. */
  private plan(b: Brain, m: Match, t: Actor): boolean {
    const a = b.a;
    const lead = (LEAP.windup + 0.6) * 0.75;
    for (const k of [lead, 0]) {
      const i = m.nav.nearest({ x: t.x + t.vx * k, y: t.y, z: t.z + t.vz * k }, 3);
      if (i < 0) continue;
      const n = m.nav.nodes[i];
      const p = Math.hypot(n.x - t.x, n.z - t.z) < 0.9 && k === 0 ? { x: t.x, y: n.y, z: t.z } : n;
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d < LEAP.min - 1.5 || d > LEAP.max + 1 || Math.abs(p.y - a.y) > 2.5 || Math.abs(p.y - t.y) > 1.4) continue;
      [b.tx, b.ty, b.tz] = [p.x, p.y, p.z];
      const s = this.air(b);
      if (this.arc(m, [a.x, a.y + 0.9, a.z], [p.x, p.y + 0.9, p.z], (24.5 * s * s) / 8, 0.9)) return true;
    }
    return false;
  }
  /** Is the way through the air free, for something this tall? */
  private arc(m: Match, a: Vec3, c: Vec3, h: number, tall: number): boolean {
    let [x, y, z] = a;
    for (let i = 1; i <= 7; i++) {
      const k = i / 7;
      const u = a[0] + (c[0] - a[0]) * k;
      const v = a[1] + (c[1] - a[1]) * k + 4 * h * k * (1 - k);
      const w = a[2] + (c[2] - a[2]) * k;
      if (!m.world.col.canSee(x, y, z, u, v, w)) return false;
      if (tall && !m.world.col.canSee(x, y + tall, z, u, v + tall, w)) return false;
      [x, y, z] = [u, v, w];
    }
    return true;
  }
  private fly(b: Brain, dt: number, m: Match, goals: Actor[]): boolean {
    const a = b.a;
    const [vx, vz] = [a.vx, a.vz];
    moveBody(a, vx, vz, 8, dt, m.world.col, 0.34);
    b.stuck = 0;
    const hit = (p: Actor) => {
      b.struck = true;
      m.hurt(p, a, LEAP.dmg, false, 'zombie', [p.x, p.y + 1.2, p.z]);
      this.touch(b, m, p);
    };
    for (const p of goals) if (!b.struck && Math.hypot(p.x - a.x, p.z - a.z) < 0.85 && p.y < a.y + 1.6 && p.y + p.height > a.y) hit(p);
    if (!a.grounded) return true;
    // Down: whoever still stands there is under it
    for (const p of goals) if (!b.struck && Math.hypot(p.x - a.x, p.z - a.z) < LEAP.r && Math.abs(p.y - a.y) < 0.6) hit(p);
    a.vx = a.vz = 0;
    a.attackT = 0;
    this.land(b, m);
    a.doing = null;
    this.sign(m, a, 'thud', [a.x, a.y, a.z], LEAP.r);
    return true;
  }
  private lob(b: Brain, m: Match, v: Actor, i: number): void {
    const a = b.a;
    const from: Vec3 = [a.x - Math.sin(a.yaw) * 0.6, a.y + 1.95 * a.size, a.z - Math.cos(a.yaw) * 0.6];
    const flat = Math.hypot(v.x - a.x, v.z - a.z);
    const s = Math.min(LOB.max, Math.max(LOB.min, flat / 14)) + i * 0.35;
    const ang = m.rng.range(0, 6.28);
    const off = i ? 2.6 : 0;
    const k = 0.7 * s;
    const x = v.x + v.vx * k + Math.cos(ang) * off;
    const z = v.z + v.vz * k + Math.sin(ang) * off;
    const n = m.nav.nodes[m.nav.nearest({ x, y: v.y, z }, 4)];
    const p: Vec3 = n && Math.abs(n.y - v.y) < 1.6 ? [n.x, n.y, n.z] : [v.x, m.world.col.floorBelow(v.x, v.y + 0.3, v.z, 8) ?? v.y, v.z];
    // Under a roof it throws flat
    const h = [Math.min(5, 1 + flat * 0.22), 1.6, 0.4].find((q) => this.arc(m, from, [p[0], p[1] + 0.7, p[2]], q, 0)) ?? 0.4;
    this.marks.push({ p, r: LOB.r, t: s, dmg: LOB.dmg, by: a, hop: false });
    this.sign(m, a, 'lob', from, LOB.r, { to: cm(p), s: Math.round(s * 100) / 100, h });
  }
  /** One spot after the other opens under whoever stands still. */
  hands(b: Brain, dt: number, m: Match): void {
    if (b.hands <= 0 || (b.handT -= dt) > 0) return;
    b.handT = GRASP.every;
    b.hands--;
    const v = b.victim;
    if (!v?.mobile) return;
    const y = m.world.col.floorBelow(v.x, v.y + 0.4, v.z, 6);
    if (y === null) return;
    const p: Vec3 = [v.x + v.vx * 0.35, y, v.z + v.vz * 0.35];
    this.marks.push({ p, r: GRASP.r, t: GRASP.fuse, dmg: GRASP.dmg, by: b.a, hop: true });
    this.sign(m, b.a, 'mark', p, GRASP.r, { s: GRASP.fuse });
  }
  private run(b: Brain, dt: number, m: Match, goals: Actor[]): boolean {
    const a = b.a;
    const col = m.world.col;
    const x0 = a.x;
    const z0 = a.z;
    a.vx = b.dx * CHARGE.speed;
    a.vz = b.dz * CHARGE.speed;
    a.stance = 'sprint';
    const wall = col.raycast(a.x, a.y + 1.1, a.z, b.dx, 0, b.dz, 1.05);
    if (wall?.box?.breakId !== undefined) m.damageProp(wall.box.breakId, 500, [a.x, a.y + 1.1, a.z]);
    const ahead = col.floorBelow(a.x + b.dx * 1.3, a.y + 0.9, a.z + b.dz * 1.3, 3);
    if (ahead === null && a.grounded) {
      // It does not run off a roof
      a.vx = a.vz = 0;
      this.land(b, m);
      a.doing = null;
      a.attackT = 0;
      return true;
    }
    moveBody(a, a.vx, a.vz, 14, dt, col, 0.36);
    b.stuck = 0;
    for (const p of goals) {
      if (b.struck || Math.hypot(p.x - a.x, p.z - a.z) > CHARGE.wide || p.y > a.y + 2.4 || p.y + p.height < a.y) continue;
      b.struck = true;
      m.hurt(p, a, CHARGE.dmg, false, 'zombie', [p.x, p.y + 1.2, p.z]);
      this.touch(b, m, p);
    }
    const went = (a.x - x0) * b.dx + (a.z - z0) * b.dz;
    const solid = wall && (wall.box?.breakId === undefined || !wall.box.disabled);
    if (solid || went < CHARGE.speed * dt * 0.35) {
      a.vx = a.vz = 0;
      b.cool = CHARGE.cool;
      this.sign(m, a, 'crash', [a.x + b.dx * 0.8, a.y, a.z + b.dz * 0.8], 2);
      this.stun(b, CHARGE.stun);
    }
    return true;
  }

  // ---- hits --------------------------------------------------------------------

  private front(a: Actor, x: number, z: number): boolean {
    const l = Math.hypot(x - a.x, z - a.z) || 1;
    return (-Math.sin(a.yaw) * (x - a.x) - Math.cos(a.yaw) * (z - a.z)) / l > GUARD.front;
  }
  private drop(b: Brain, m: Match): void {
    const a = b.a;
    a.guard = b.guardHp = 0;
    this.sign(m, a, 'guard', [a.x - Math.sin(a.yaw) * 0.45, a.y + 1, a.z - Math.cos(a.yaw) * 0.45], 0);
  }
  /** What is left of a hit after shields and plates. */
  soak(m: Match, v: Actor, by: Actor | null, dmg: number, head: boolean, w: string, at: Vec3, legs: boolean): number {
    const b = this.horde.brains.get(v.id);
    if (!b) return dmg;
    if (w === 'fire' && v.traits.includes('burning')) return 0;
    const more = by ? { by: by.id } : {};
    if (m.state.effects && m.state.effects.instakill > 0 && v.zombie !== 'boss') return dmg;
    const blast = BLAST.has(w) || isWonder(w);
    if (b.act === 'stun' && v.zombie === 'boss') dmg *= 1.6;
    if (v.boss === 3 && v.guard > 0 && !(by && Math.hypot(by.x - v.x, by.z - v.z) < DOME.r)) {
      this.sign(m, v, 'ward', at, 1, more);
      dmg *= DOME.through;
    } else if (b.warded) {
      dmg *= v.zombie === 'boss' ? WARD.boss : WARD.through;
      this.sign(m, v, 'ward', at, 0, more);
    }
    const jar = w === 'nightjar' && head;
    if (v.zombie === 'shield' && v.guard > 0 && b.act !== 'stun' && !legs && at[1] - v.y > GUARD.feet * 1.8 * v.size - 0.01) {
      const from = by && !blast && !MACHINE.has(w) ? [by.x, 0, by.z] : at;
      if (blast || this.front(v, from[0], from[2])) {
        b.guardHp -= blast ? dmg * 3 : jar ? b.guardMax : dmg;
        v.guard = Math.max(0, b.guardHp / b.guardMax);
        this.sign(m, v, 'guard', at, v.guard, more);
        v.sinceHurt = 0;
        if (v.guard > 0) return 0;
        this.stun(b, 0.9);
        return blast ? dmg * 0.5 : 0;
      }
    }
    if (v.plate > 0 && !jar) {
      const k = blast ? 1.6 : 1;
      const eat = Math.min(b.plateHp, dmg * k);
      b.plateHp -= eat;
      v.plate = b.plateHp < 1 ? 0 : b.plateHp / b.plateMax;
      this.sign(m, v, 'plate', at, v.plate, more);
      if (by?.kind === 'player') by.points += 10;
      dmg -= eat / k;
      if (dmg < 1) {
        v.sinceHurt = 0;
        return 0;
      }
    }
    // A good hit takes the breath away, or brings it down in the middle of the jump
    if (dmg > v.maxHp * 0.1) {
      if (b.act === 'scream') {
        b.cool = 5;
        this.stun(b, 0.6);
      } else if (b.act === 'leap') {
        v.vx *= 0.2;
        v.vz *= 0.2;
        b.cool = LEAP.cool;
        this.stun(b, 1.5);
      }
    }
    return dmg;
  }
  /** Its hand reached somebody. */
  touch(b: Brain, m: Match, p: Actor): void {
    if (b.a.traits.includes('frozen')) this.chill(b.a, m, p, CHILL.hit);
  }
  private chill(a: Actor, m: Match, p: Actor, s: number): void {
    if (!p.mobile || p.shield > 0) return;
    p.chill = Math.max(p.chill, s);
    this.sign(m, p, 'chill', [p.x, p.y, p.z], s, { by: a.id });
  }
  /** It is dead. What it carried comes out, unless the whole night was swept away. */
  fell(m: Match, v: Actor, by: Actor | null): void {
    const b = this.horde.brains.get(v.id);
    if (!b || !by) return;
    const y = this.horde.floorOf(v);
    for (const t of v.traits) {
      if (t === 'burning') this.fire(m, v, 2, 4.5);
      if (t === 'frozen') {
        this.sign(m, v, 'ice', [v.x, y, v.z], CHILL.r);
        for (const p of m.people())
          if (Math.hypot(p.x - v.x, p.z - v.z) < CHILL.r && Math.abs(p.y - y) < 1.8) this.chill(v, m, p, CHILL.burst);
      }
      if (t === 'split') {
        const big = v.zombie === 'boss';
        // Its own place is free in a moment
        for (let i = Math.min(2, this.room() + 1); i > 0; i--) {
          const kind: ZombieKind = big ? 'brute' : v.zombie === 'runner' || v.zombie === 'leaper' ? 'runner' : 'walker';
          const z = this.horde.spawn(m, kind, this.horde.round, [], undefined, { x: v.x + (i - 1.5) * 1.1, y, z: v.z }, true);
          if (!z) continue;
          z.size *= big ? 0.9 : 0.74;
          z.maxHp = z.hp = Math.max(1, Math.round(big ? v.maxHp * 0.07 : v.maxHp * 0.3));
        }
        this.sign(m, v, 'split', [v.x, y, v.z], 1.5);
      }
    }
  }
}

const cm = (v: Vec3): Vec3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
export const hasTrait = (a: Actor, t: Trait): boolean => a.traits.includes(t);
