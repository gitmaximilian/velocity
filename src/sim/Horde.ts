import type { Rng } from '../core/Rng';
import type { Vec3 } from '../core/types';
import { Actor, HIT_AT, type BossKind, type Doing, type Trait, type ZombieKind } from './Actor';
import { moveBody, turn } from './Body';
import { ZOMBIE_TEAM } from './events';
import type { Match } from './Match';
import type { FlowField, FlowSearch, P3 } from './NavGrid';
import { bossOf, GUARD, SCREAM, Tricks } from './Tricks';

interface Kind {
  hp: number;
  speed: number;
  dmg: number;
  size: number;
  reach: number;
  points: number;
  /** Seconds from the raised arm to the hit. Long enough to see it and to be gone. */
  windup: number;
  /** Seconds after a hit until the next one may start. */
  rest: number;
}
// Speeds in m/s, next to a person: walking 4.8, sprinting 6.7
export const ZOMBIES: Record<ZombieKind, Kind> = {
  walker: { hp: 1, speed: 2, dmg: 34, size: 1, reach: 1.35, points: 60, windup: 0.46, rest: 0.7 },
  runner: { hp: 0.7, speed: 3.9, dmg: 26, size: 0.94, reach: 1.3, points: 70, windup: 0.34, rest: 0.5 },
  brute: { hp: 3.4, speed: 1.95, dmg: 55, size: 1.24, reach: 1.75, points: 160, windup: 0.62, rest: 0.9 },
  // Keeps its distance and spits: hunt it down or stay behind cover
  spitter: { hp: 0.9, speed: 2.2, dmg: 24, size: 1.02, reach: 1.3, points: 110, windup: 0.42, rest: 0.8 },
  // Blows up when it dies: shoot early and use it against the others
  bomber: { hp: 1.1, speed: 3.2, dmg: 70, size: 1.08, reach: 1.7, points: 100, windup: 0.62, rest: 0 },
  // Weak, but it calls others and makes them hurry: silence it first
  screamer: { hp: 0.6, speed: 2.6, dmg: 18, size: 0.98, reach: 1.3, points: 120, windup: 0.42, rest: 0.9 },
  // Junk wired into a riot shield covers its front: go around, slide into it, blow it up or shoot the feet
  shield: { hp: 1.5, speed: 1.9, dmg: 38, size: 1.06, reach: 1.5, points: 150, windup: 0.6, rest: 0.9 },
  // One long jump at a marked spot
  leaper: { hp: 0.8, speed: 3.3, dmg: 24, size: 0.96, reach: 1.3, points: 120, windup: 0.4, rest: 0.7 },
  boss: { hp: 17, speed: 2.5, dmg: 70, size: 1.75, reach: 2.6, points: 1500, windup: 0.7, rest: 0.8 },
};

/** Health and pace of each boss next to the first one. */
const BOSS: Record<BossKind, { hp: number; speed: number }> = {
  0: { hp: 1, speed: 1 },
  1: { hp: 0.95, speed: 0.88 },
  2: { hp: 1.1, speed: 1 },
  3: { hp: 0.8, speed: 0.8 },
};

/** Nothing on foot is faster, in any round: whoever sprints gets away, even with the heaviest gun. */
export const TOP_SPEED = 5;
/** What a straggler makes at least while nobody looks: far behind, or among the last of a round. */
const CATCH_UP = 3.2;
const HURRY = 3.6;
/** Shockwave of the boss: a ring that runs over the floor. Whoever is in the air when it passes is safe. */
export const SLAM = { windup: 1.05, radius: 10, speed: 13, dmg: 62, jump: 0.45 };
/** Health of a plain walker. The first nine rounds go up in even steps, from the tenth on 7 % come on top every time, for good. */
export const healthAt = (round: number): number => (round < 10 ? 90 + round * 38 : 470 * Math.pow(1.07, round - 10));
/** Seconds a zombie needs to climb out of the ground. */
export const RISE = 1.1;

export interface Brain {
  a: Actor;
  node: number;
  /** Time in the current stretch, where it began, and how many stretches in a row went nowhere. */
  stuck: number;
  lx: number;
  lz: number;
  fails: number;
  /** Seconds far behind or cut off, out of everybody's sight. */
  lost: number;
  spit: number;
  rush: number;
  slam: number;
  board: number;
  climb: number;
  /** What the arm is up to, seconds until it happens, and whom it is meant for. */
  act: Exclude<Doing, 'rise' | 'board'> | 'spit' | null;
  actT: number;
  prey: Actor | null;
  rest: number;
  rise: number;
  floor: number;
  /** Own pace and own side, so that a group spreads out instead of queueing up. */
  pace: number;
  side: number;
  think: number;
  sees: boolean;
  /** Some player could see it hurry. */
  watched: boolean;
  /** Free line to the point it wants to reach. */
  direct: boolean;
  ax: number;
  az: number;
  /** Even floor all the way to the target, however far. */
  clear: boolean;
  /** Seconds until the next special move, and until the next call. */
  cool: number;
  call: number;
  /** Screams left. */
  calls: number;
  /** Seconds left of hurrying after a scream. */
  frenzy: number;
  warded: boolean;
  /** Who called it. */
  master: string;
  /** Where a jump goes, and which way a charge. */
  tx: number;
  ty: number;
  tz: number;
  dx: number;
  dz: number;
  /** This jump or charge has already hit somebody. */
  struck: boolean;
  guardHp: number;
  guardMax: number;
  plateHp: number;
  plateMax: number;
  dome: number;
  heal: number;
  trail: number;
  /** Spots that still open one after the other, and under whom. */
  hands: number;
  handT: number;
  victim: Actor | null;
}
interface Wave {
  x: number;
  y: number;
  z: number;
  r: number;
  by: Actor;
  hit: Set<Actor>;
}

/** Places of the map a step may look at for the ways to the players. Belfry has 14,000, and a picture has 7 ms for everything. */
const FLOW_STEP = 1200;

/** All zombies of a night shift. They share flow fields instead of planning alone. */
export class Horde {
  public brains = new Map<string, Brain>();
  public speedMult = 1;
  public hpMult = 1;
  /** The last few of a round come sooner, as long as nobody sees it. */
  public hurry = false;
  /** Round of the last one that came, for those that call others. */
  public round = 1;
  public readonly tricks = new Tricks(this);
  private flow: FlowField | null = null;
  /** The next one, not done yet. */
  private search: FlowSearch | null = null;
  private flowT = 0;
  private n = 0;
  private unreachable = 0;
  private spitId = 0;
  private waves: Wave[] = [];
  private ground: number[] = [];

  hpFor(kind: ZombieKind, round: number): number {
    return Math.round(healthAt(round) * ZOMBIES[kind].hp * this.hpMult);
  }

  /** Looks for the ways to everybody anew. In pieces, unless there are none yet. */
  private steer(m: Match): void {
    if (!this.search) {
      this.flowT = 0.3;
      const people = m.people().filter((p) => p.mobile);
      this.search = m.nav.search(people.map((p) => m.nav.nearest(p)));
    }
    if (!this.search.run(this.flow ? FLOW_STEP : Infinity)) return;
    this.flow = this.search;
    this.search = null;
  }

  /** Finds the floor that is good to rise from, once. */
  private survey(m: Match): void {
    if (this.ground.length) return;
    const nav = m.nav;
    // Not on a jump pad, it would throw them through the air
    const pad = (n: P3) => m.world.col.jumpPads.some((p) => Math.hypot(p.x - n.x, p.z - n.z) < p.radius + 0.4 && Math.abs(p.y - n.y) < 1);
    // Nor on the floor under the foot of a ramp, where it would pop up through it
    const under = (n: P3) => (m.world.col.getRampHeightAt(n.x, n.z, n.y) ?? n.y) > n.y + 0.12;
    nav.open.forEach((v, i) => v && !pad(nav.nodes[i]) && !under(nav.nodes[i]) && this.ground.push(i));
  }
  /** Somewhere around a place, for those that are called: not beside a player, and on ground that leads to one. */
  private around(m: Match, at: P3, close: boolean): number {
    if (!this.flow) this.steer(m);
    this.survey(m);
    const f = this.flow!;
    const people = m.people().filter((p) => p.mobile);
    const free = (i: number, room: number): boolean => {
      const n = m.nav.nodes[i];
      if (!Number.isFinite(f.dist[i]) || Math.abs(n.y - at.y) > 1.6) return false;
      if (people.some((p) => Math.hypot(p.x - n.x, p.z - n.z) < room)) return false;
      for (const o of this.brains.values()) if (o.a.alive && Math.hypot(o.a.x - n.x, o.a.z - n.z) < 0.9) return false;
      return true;
    };
    const far = (i: number) => Math.hypot(m.nav.nodes[i].x - at.x, m.nav.nodes[i].z - at.z);
    if (close) {
      // The two halves of one: as near as there is floor
      let best = -1;
      for (const i of this.ground) if (far(i) < 4 && (best < 0 || far(i) < far(best)) && free(i, 0.8)) best = i;
      return best;
    }
    const list = this.ground.filter((i) => far(i) > 1.6 && far(i) < 8 && free(i, 5));
    return list.length ? m.rng.pick(list) : -1;
  }

  /** Open ground on the way to the players: near enough to matter, never beside them, and out of sight if there is a choice. */
  private spot(m: Match, kind: ZombieKind): number {
    if (!this.flow) this.steer(m);
    const nav = m.nav;
    const f = this.flow!;
    this.survey(m);
    const people = m.people().filter((p) => p.mobile);
    if (!people.length || !this.ground.length) return -1;
    const within = (max: number) => this.ground.filter((i) => f.dist[i] > 10 && f.dist[i] < max);
    // They are slow, so they rise close by: that keeps the wait short
    let list = within(26);
    if (list.length < 30) list = within(70);
    if (!list.length) return -1;
    let best = -1;
    let sum = 0;
    for (let k = 0; k < 160 && !(k >= 30 && best >= 0); k++) {
      const i = m.rng.pick(list);
      if (m.dangerCost(i) > 0) continue;
      const n = nav.nodes[i];
      let w = 1;
      let close = Infinity;
      let seen = false;
      for (const p of people) {
        const q = Math.hypot(p.x - n.x, p.z - n.z);
        close = Math.min(close, q);
        if (!seen && q < 40 && m.world.col.canSee(p.x, p.eyeY, p.z, n.x, n.y + 1.4, n.z)) seen = true;
        // Whoever runs meets them ahead instead of leaving them all behind
        if (p.vx * (n.x - p.x) + p.vz * (n.z - p.z) > q * 2) w *= 1.6;
      }
      if (close < 9) continue;
      if (seen) w *= 0.1;
      if (nav.above(i)) w *= 0.3;
      if (kind === 'boss' && !m.world.col.hasHeadroom(n.x, n.y + 0.05, n.z, 0.6, 3)) w *= 0.02;
      for (const o of this.brains.values()) if (Math.hypot(o.a.x - n.x, o.a.z - n.z) < 1.4) w = 0;
      sum += w;
      if (w > 0 && m.rng.next() * sum < w) best = i;
    }
    return best;
  }

  /** Lets one climb out of the ground there. */
  private emerge(m: Match, b: Brain, n: P3): void {
    const a = b.a;
    const p = m.people().find((q) => q.mobile);
    const yaw = p ? Math.atan2(n.x - p.x, n.z - p.z) : 0;
    a.x = n.x;
    a.z = n.z;
    a.y = n.y - 1.9 * a.size;
    a.vx = a.vy = a.vz = 0;
    a.yaw = yaw;
    a.grounded = true;
    a.doing = 'rise';
    a.attackT = 0;
    b.rise = RISE;
    b.floor = n.y;
    b.act = b.prey = null;
    b.node = -1;
    b.fails = b.lost = b.stuck = b.board = 0;
    b.lx = n.x;
    b.lz = n.z;
    m.emit({ t: 'spawn', id: a.id, p: [n.x, n.y, n.z], yaw });
  }

  /**
   * `boss` picks one of the four, without it the round decides. Called ones come out around `at`, the halves of a split one
   * right there.
   */
  spawn(m: Match, kind: ZombieKind, round: number, traits: Trait[] = [], boss?: BossKind, at?: P3, close = false): Actor | null {
    const i = at ? this.around(m, at, close) : this.spot(m, kind);
    if (i < 0) return null;
    this.round = round;
    const k = ZOMBIES[kind];
    const a = new Actor(`z${++this.n}`, 'zombie', kind);
    a.team = ZOMBIE_TEAM;
    a.zombie = kind;
    a.size = k.size;
    a.traits = [...new Set(traits)];
    if (kind === 'boss') {
      a.boss = boss ?? bossOf(round);
      // Two at once are never the same
      const there = [...this.brains.values()].filter((b) => b.a.zombie === 'boss' && b.a.alive).map((b) => b.a.boss);
      if (boss === undefined && round >= 30 && there.includes(a.boss)) a.boss = ((a.boss + 1) % 4) as BossKind;
    }
    a.maxHp = Math.round(
      this.hpFor(kind, round) * (kind === 'boss' ? BOSS[a.boss].hp * (0.55 + 0.45 * Math.max(1, m.people().length)) : 1)
    );
    if (kind === 'shield') a.guard = 1;
    if (a.traits.includes('armoured')) a.plate = 1;
    const n = m.nav.nodes[i];
    a.revive(n.x, n.y, n.z, 0);
    m.actors.set(a.id, a);
    this.adopt(a, m.rng);
    this.emerge(m, this.brains.get(a.id)!, n);
    return a;
  }
  adopt(a: Actor, rng: Rng): void {
    this.n = Math.max(this.n, Number(a.id.slice(1)) || 0);
    const guardMax = Math.max(1, a.maxHp * GUARD.hp);
    const plateMax = Math.max(1, a.maxHp * (a.zombie === 'boss' ? 0.25 : 0.7));
    this.brains.set(a.id, {
      a,
      node: -1,
      stuck: 0,
      lx: a.x,
      lz: a.z,
      fails: 0,
      lost: 0,
      spit: rng.range(1, 3),
      rush: 5,
      slam: rng.range(3, 5),
      board: 0,
      climb: 0,
      act: null,
      actT: 0,
      prey: null,
      rest: 0,
      rise: 0,
      floor: a.y,
      pace: a.zombie === 'boss' ? 1 : rng.range(0.88, 1.12),
      side: rng.range(-1, 1),
      think: rng.range(0, 0.12),
      sees: false,
      watched: true,
      direct: false,
      ax: a.x,
      az: a.z,
      clear: false,
      cool: rng.range(0.6, 2),
      call: rng.range(1, 3),
      calls: SCREAM.calls,
      frenzy: 0,
      warded: false,
      master: '',
      tx: a.x,
      ty: a.y,
      tz: a.z,
      dx: 0,
      dz: 0,
      struck: false,
      guardHp: a.guard * guardMax,
      guardMax,
      plateHp: a.plate * plateMax,
      plateMax,
      dome: 0,
      heal: rng.range(1, 3),
      trail: rng.range(0, 2),
      hands: 0,
      handT: 0,
      victim: null,
    });
  }
  /** Throws one back and makes it forget what its arm was up to. */
  shove(a: Actor, x: number, y: number, z: number, rest: number): void {
    const b = this.brains.get(a.id);
    if (!b || b.rise > 0) return;
    a.vx = x;
    a.vy = Math.max(a.vy, y);
    a.vz = z;
    if (y > 0) a.grounded = false;
    b.act = b.prey = null;
    a.attackT = 0;
    a.doing = null;
    b.rest = Math.max(b.rest, rest);
  }
  remove(id: string): void {
    this.brains.delete(id);
  }
  /** Where its feet belong, even while it is still climbing out. */
  floorOf(a: Actor): number {
    const b = this.brains.get(a.id);
    return b && b.rise > 0 ? b.floor : a.y;
  }

  update(dt: number, m: Match): void {
    const goals = m.people().filter((p) => p.mobile);
    this.flowT -= dt;
    if (this.flowT <= 0 || this.search) this.steer(m);
    this.roll(dt, m, goals);
    this.tricks.roll(dt, m, goals);
    if (!goals.length || !this.flow) return;
    let anyReach = this.brains.size === 0;
    const list = [...this.brains.values()];
    for (const b of list) if (this.step(b, dt, m, goals, list)) anyReach = true;
    // Nobody can reach the players: the horde breaks the next gate open
    this.unreachable = anyReach ? 0 : this.unreachable + dt;
    if (this.unreachable > 7) {
      this.unreachable = 0;
      const p = goals[0];
      const g = m.world.gates
        .filter((x) => !x.open)
        .sort((x, y) => Math.hypot(x.def.x - p.x, x.def.z - p.z) - Math.hypot(y.def.x - p.x, y.def.z - p.z))[0];
      if (g) m.openGate(g.def.id);
    }
  }

  private roll(dt: number, m: Match, goals: Actor[]): void {
    for (const w of [...this.waves]) {
      const from = w.r;
      w.r += SLAM.speed * dt;
      for (const p of goals) {
        const d = Math.hypot(p.x - w.x, p.z - w.z);
        if (w.hit.has(p) || d > w.r + 0.3 || d < from - 0.3) continue;
        w.hit.add(p);
        const up = p.y - w.y;
        if (up > SLAM.jump || up < -1.2 || !m.world.col.canSee(w.x, w.y + 0.6, w.z, p.x, p.y + 0.6, p.z)) continue;
        m.hurt(p, w.by, SLAM.dmg * (1 - 0.4 * (d / SLAM.radius)), false, 'zombie', [w.x, w.y + 0.5, w.z]);
      }
      if (w.r > SLAM.radius) this.waves.splice(this.waves.indexOf(w), 1);
    }
  }

  /** What the arm was raised for. */
  private land(b: Brain, m: Match): void {
    const a = b.a;
    const k = ZOMBIES[a.zombie!];
    const v = b.prey;
    const act = b.act;
    if (act !== 'swing' && act !== 'spit' && act !== 'slam' && act !== 'fuse') return this.tricks.land(b, m);
    b.act = b.prey = null;
    b.rest = k.rest;
    if (act === 'fuse') return m.kill(a, null, 'blast', false, [0, 1, 0]);
    if (act === 'slam') {
      this.waves.push({ x: a.x, y: a.y, z: a.z, r: 1, by: a, hit: new Set() });
      m.emit({ t: 'boom', id: 0, p: [a.x, a.y, a.z], r: SLAM.radius, kind: 'slam' });
      return;
    }
    if (!v) return;
    const flat = Math.hypot(v.x - a.x, v.z - a.z) || 1;
    if (act === 'spit') {
      const s = Math.sqrt(flat * 12) + 1;
      const o: Vec3 = [a.x, a.eyeY, a.z];
      const dir: Vec3 = [
        ((v.x + v.vx * 0.4 - a.x) / flat) * s * 0.8,
        s * 0.42 + (v.y - a.y) * 0.8,
        ((v.z + v.vz * 0.4 - a.z) / flat) * s * 0.8,
      ];
      m.spit(a, ++this.spitId, o, dir, k.dmg);
      return;
    }
    // Gone, behind it, or behind a wall: missed
    const ahead = ((a.x - v.x) * Math.sin(a.yaw) + (a.z - v.z) * Math.cos(a.yaw)) / flat;
    if (!v.mobile || flat > k.reach + 0.25 || Math.abs(v.y - a.y) > 1.7 || (ahead < 0.2 && flat > 0.5) || !this.free(m, a, v)) return;
    m.hurt(v, a, k.dmg * (a.armLost ? 0.5 : 1), false, 'zombie', [v.x, v.y + 1.2, v.z]);
    this.tricks.touch(b, m, v);
  }
  /** Nothing solid between two chests. */
  private free(m: Match, a: Actor, v: Actor): boolean {
    return m.world.col.canSee(a.x, a.y + 1.1, a.z, v.x, v.y + v.height * 0.6, v.z);
  }
  private begin(b: Brain, m: Match, act: 'swing' | 'spit' | 'slam' | 'fuse', t: number, prey: Actor): void {
    b.act = act;
    b.actT = t;
    b.prey = prey;
    b.a.attackT = t + HIT_AT;
    b.a.doing = act === 'spit' ? 'swing' : act;
    m.emit({ t: 'melee', id: b.a.id, target: prey.id });
  }
  /** Decides where to go, a few times a second: whom it sees, whether the way is free, and from which side to come. */
  private look(b: Brain, m: Match, t: Actor, flat: number, goals: Actor[]): void {
    const a = b.a;
    b.think = 0.12;
    b.sees = flat < 26 && m.world.col.canSee(a.x, a.eyeY, a.z, t.x, t.eyeY, t.z);
    b.watched = b.sees || goals.some((p) => m.world.col.canSee(p.x, p.eyeY, p.z, a.x, a.eyeY, a.z));
    b.direct = false;
    b.warded = this.tricks.warded(b);
    if (a.boss === 2) b.clear = b.sees && flat < 24 && m.nav.straight(a, t);
    const up = t.y - a.y;
    if (!b.sees || flat > 14 || up > 1.4 || up < -0.7) return;
    // Aim at where the target will be, each from its own side
    const lead = Math.min(0.7, flat / 13);
    const wide = flat > 2.4 ? b.side * Math.min(2.4, flat * 0.32) : 0;
    const p = { x: t.x + t.vx * lead - ((t.z - a.z) / flat) * wide, y: a.y, z: t.z + t.vz * lead + ((t.x - a.x) / flat) * wide };
    if (!m.nav.straight(a, p)) {
      p.x = t.x;
      p.z = t.z;
      if (!m.nav.straight(a, p)) return;
    }
    b.direct = true;
    b.ax = p.x;
    b.az = p.z;
  }

  private step(b: Brain, dt: number, m: Match, goals: Actor[], all: Brain[]): boolean {
    const a = b.a;
    if (!a.alive) return true;
    const kind = a.zombie!;
    const k = ZOMBIES[kind];
    if (b.rise > 0) {
      b.rise -= dt;
      const u = Math.max(0, b.rise / RISE);
      a.y = b.floor - 1.9 * a.size * u * u;
      a.vy = 0;
      if (b.rise > 0) return true;
      a.y = b.floor + 0.02;
      a.doing = null;
    }
    // Glass stands where it is
    if (a.glass > 0) {
      b.act = b.prey = null;
      a.attackT = 0;
      a.doing = null;
      moveBody(a, 0, 0, 12, dt, m.world.col, 0.34);
      return true;
    }
    let t = goals[0];
    let d = Infinity;
    for (const g of goals) {
      const q = Math.hypot(g.x - a.x, g.z - a.z) + Math.abs(g.y - a.y) * 2;
      if (q < d) {
        d = q;
        t = g;
      }
    }
    const flat = Math.hypot(t.x - a.x, t.z - a.z) || 1e-3;
    a.attackT = Math.max(0, a.attackT - dt);
    b.spit -= dt;
    b.rush -= dt;
    b.slam -= dt;
    b.climb -= dt;
    if (b.act) {
      if ((b.actT -= dt) <= 0) {
        this.land(b, m);
        if (!a.alive) return true;
      }
    } else b.rest -= dt;
    // The arm comes down after the hit, only then is it over
    if (!b.act && a.attackT <= 0) a.doing = null;
    if ((b.think -= dt) <= 0) this.look(b, m, t, flat, goals);
    this.tricks.passive(b, dt, m, flat);
    this.tricks.hands(b, dt, m);
    if (this.tricks.step(b, dt, m, t, flat, goals)) {
      if (a.y < m.world.col.killPlaneY) m.kill(a, null, 'fall', false, [0, -1, 0]);
      return true;
    }

    if (kind === 'spitter' && b.sees && flat > 6 && flat < 20) {
      a.yaw = turn(a.yaw, Math.atan2(a.x - t.x, a.z - t.z), 6, dt);
      if (b.spit <= 0 && !b.act) {
        b.spit = 3;
        this.begin(b, m, 'spit', k.windup, t);
      }
      moveBody(a, 0, 0, 8, dt, m.world.col);
      b.stuck = 0;
      return true;
    }

    // Straight at the target when the way is free, otherwise along the shared field
    let tx = b.ax;
    let tz = b.az;
    let reach = true;
    let way = 0;
    if (b.node < 0 || a.grounded) {
      const i = m.nav.nearest(a, 3);
      const f = this.flow!;
      const o = b.node >= 0 ? m.nav.nodes[b.node] : null;
      // Only ever onwards: at the edge of a ramp the nearest node jumps back and forth
      if (i >= 0 && (!o || f.dist[i] < f.dist[b.node] || Math.hypot(o.x - a.x, o.z - a.z) > 1.5 || Math.abs(o.y - a.y) > 1.2)) b.node = i;
    }
    if (b.node >= 0) way = this.flow!.dist[b.node];
    if (!b.direct) {
      const f = this.flow!;
      reach = b.node >= 0 && Number.isFinite(way);
      if (reach) {
        let n = b.node;
        for (let s = 0; s < 2; s++) {
          const q = f.next[n];
          if (q < 0 || q === n) break;
          n = q;
          if (m.nav.edge(b.node, q)?.kind === 1) break;
        }
        const p = m.nav.nodes[n];
        tx = p.x;
        tz = p.z;
        // Where there is room they walk side by side
        if (m.nav.open[n] && m.nav.open[b.node]) {
          const l = Math.hypot(tx - a.x, tz - a.z) || 1;
          const ox = (-(tz - a.z) / l) * b.side * 0.8;
          const oz = ((tx - a.x) / l) * b.side * 0.8;
          tx += ox;
          tz += oz;
        }
      } else {
        tx = a.x;
        tz = a.z;
      }
    }
    let dx = tx - a.x;
    let dz = tz - a.z;
    let l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    // Keep apart from each other
    for (const o of all) {
      if (o === b || !o.a.alive || o.rise > 0) continue;
      const ox = a.x - o.a.x;
      const oz = a.z - o.a.z;
      const q = Math.hypot(ox, oz);
      const min = 0.5 * (a.size + o.a.size);
      if (q < min && q > 0.001 && Math.abs(o.a.y - a.y) < 1) {
        const push = ((min - q) / min) * 1.6;
        dx += (ox / q) * push;
        dz += (oz / q) * push;
      }
    }
    l = Math.hypot(dx, dz) || 1;
    let speed = k.speed * b.pace * this.speedMult * (a.crawl ? 0.42 : 1) * (kind === 'boss' ? BOSS[a.boss].speed : 1);
    if (a.frostT > 0) a.frostT -= dt;
    if (kind !== 'boss' && !b.watched && !a.crawl) {
      if (this.hurry) speed = Math.max(speed, HURRY);
      // Whoever is far behind catches up
      if (way > 26) speed = Math.max(speed * 1.3, CATCH_UP);
    }
    if (b.frenzy > 0) speed *= SCREAM.faster;
    // A hit makes them stumble, not the heavy ones
    if (kind !== 'boss' && kind !== 'brute' && a.sinceHurt < 0.18) speed *= 0.4;
    if (kind === 'boss' && a.boss === 0 && b.rush < 0 && b.sees && flat > 6 && !b.act) {
      speed *= 2;
      if (b.rush < -1.4) b.rush = 6;
    }
    speed = Math.min(speed, TOP_SPEED) * (a.frostT > 0 ? 1 - a.frost : 1);
    if (b.act) speed *= b.act === 'slam' ? 0 : b.act === 'fuse' ? 0.75 : kind === 'runner' ? 0.6 : 0.35;
    else if (b.rest > 0.1) speed *= 0.4;
    // With a wall in between it is not there yet and has to go around
    const near = flat < k.reach * 0.72 && Math.abs(t.y - a.y) < 1.2;
    const at = near && (b.sees || this.free(m, a, t));
    // Too close for the one that spits: it backs off and keeps its distance
    const back = kind === 'spitter' && b.sees && flat > 1.6 && flat < 6 && !b.act;
    if (back && m.nav.straight(a, { x: a.x + ((a.x - t.x) / flat) * 2, y: a.y, z: a.z + ((a.z - t.z) / flat) * 2 })) speed *= -1;
    // Zombies stop at arm's length instead of walking into the camera
    else if (at) speed = flat < k.reach * 0.5 ? -1.2 : 0;
    // A shield is heavy: it keeps its front to whoever it sees, but turns slowly enough to be run around
    const heavy = kind === 'shield' && a.guard > 0;
    const face = flat < 4 || back || (heavy && b.sees && flat < 16);
    a.yaw = turn(a.yaw, face ? Math.atan2(a.x - t.x, a.z - t.z) : Math.atan2(-dx, -dz), heavy ? 1.5 : b.act ? 2.2 : 7, dt);
    a.height = a.crawl ? 0.7 : 1.8;
    a.stance = a.crawl ? 'dive' : speed > 3 ? 'sprint' : 'stand';
    const r = moveBody(a, (dx / l) * speed, (dz / l) * speed, 7, dt, m.world.col, 0.34);
    if (r.vaultY !== null && b.climb <= 0) {
      const board = m.world.barricades.find(
        (q) => q.planks > 0 && Math.hypot(q.def.x - a.x, q.def.z - a.z) < q.def.w / 2 + 1 && Math.abs(q.def.y - a.y) < 1
      );
      if (board) {
        b.board += dt * 6;
        b.stuck = 0;
        if (a.attackT <= 0) a.attackT = 0.7;
        a.doing = 'board';
        if (b.board > 6) {
          b.board = 0;
          m.setPlanks(board.id, board.planks - (kind === 'boss' || kind === 'brute' ? 3 : 1));
        }
      } else {
        a.vy = Math.sqrt(49 * (r.vaultY - a.y + 0.3));
        b.climb = 0.9;
      }
    }
    if (a.y < m.world.col.killPlaneY) {
      m.kill(a, null, 'fall', false, [0, -1, 0]);
      return true;
    }

    if (!b.act && b.rest <= 0 && Math.abs(t.y - a.y) < 1.7) {
      if (kind === 'boss' && a.boss === 0 && b.slam <= 0 && a.grounded && flat > 1.5 && flat < 8.5 && b.sees && Math.abs(t.y - a.y) < 1.3) {
        b.slam = 7;
        this.begin(b, m, 'slam', SLAM.windup, t);
      } else if (flat < k.reach && this.free(m, a, t)) this.begin(b, m, kind === 'bomber' ? 'fuse' : 'swing', k.windup, t);
    }
    this.watch(b, dt, m, goals, (flat > k.reach * 0.7 || (near && !at)) && !b.act && b.rest <= 0, way);
    return reach;
  }

  /** Nobody gets lost: who makes no way is helped along, and who cannot catch up comes out of the ground somewhere closer. */
  private watch(b: Brain, dt: number, m: Match, goals: Actor[], wants: boolean, way: number): void {
    const a = b.a;
    if (way > (this.hurry ? 28 : 44) || !Number.isFinite(way)) b.lost += dt;
    else b.lost = 0;
    if ((b.stuck += dt) > 1.6) {
      const went = Math.hypot(a.x - b.lx, a.z - b.lz);
      b.fails = wants && went < (a.crawl ? 0.35 : 0.8) ? b.fails + 1 : 0;
      b.stuck = 0;
      b.lx = a.x;
      b.lz = a.z;
      const next = b.node >= 0 ? this.flow!.next[b.node] : -1;
      if (b.fails === 2 && next >= 0) {
        const n = m.nav.nodes[next];
        a.x = n.x;
        a.y = n.y + 0.05;
        a.z = n.z;
        a.vy = 0;
      }
    }
    if (b.fails < 4 && b.lost < (this.hurry ? 2.5 : 6)) return;
    const seen = goals.some((p) => m.world.col.canSee(p.x, p.eyeY, p.z, a.x, a.eyeY, a.z) && Math.hypot(p.x - a.x, p.z - a.z) < 45);
    if (seen && b.fails < 6) return;
    const i = this.spot(m, a.zombie!);
    if (i >= 0) this.emerge(m, b, m.nav.nodes[i]);
    else b.fails = b.lost = 0;
  }
}
