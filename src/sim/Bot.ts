import { clamp, wrapAngle, type Rng } from '../core/Rng';
import type { Difficulty, ThrowId, Vec3, WeaponId } from '../core/types';
import { computeStats, type WeaponStats } from '../weapons/Gunsmith';
import { LETHALS, PERK_SLOTS, PERKS, STREAK_COST, STREAK_SLOTS, STREAKS, TACTICALS, type Kit } from '../weapons/Kit';
import { defaultAttachments, SECONDARY_IDS } from '../weapons/WeaponDefs';
import type { Actor } from './Actor';
import { moveBody, turn } from './Body';
import { scatter } from './Combat';
import type { Match } from './Match';
import { PathFollower, type P3 } from './NavGrid';

export type Persona = 'rusher' | 'flanker' | 'anchor';
interface Skill {
  /** Seconds between seeing and shooting. */
  react: number;
  /** Aim error in radians: right after spotting somebody, and what is left of it after `calm` seconds. */
  error: number;
  rest: number;
  calm: number;
  turn: number;
  /** Field of view, half angle. */
  fov: number;
  hearing: number;
  burst: number;
  /** Uses cover, slides, grenades and calls out enemies. */
  smart: number;
  /** Share of the damage that reaches people. */
  dmg: number;
  /** So many bots shoot at one person at a time, the others move. */
  crowd: number;
}
export const SKILL: Record<Difficulty, Skill> = {
  recruit: {
    react: 0.95,
    error: 0.16,
    rest: 0.062,
    calm: 3,
    turn: 3.2,
    fov: 0.75,
    hearing: 12,
    burst: 0.4,
    smart: 0.15,
    dmg: 0.475,
    crowd: 1,
  },
  mercenary: {
    react: 0.7,
    error: 0.12,
    rest: 0.04,
    calm: 2.2,
    turn: 5,
    fov: 0.95,
    hearing: 20,
    burst: 0.6,
    smart: 0.5,
    dmg: 0.57,
    crowd: 2,
  },
  veteran: {
    react: 0.42,
    error: 0.08,
    rest: 0.024,
    calm: 1.5,
    turn: 8,
    fov: 1.15,
    hearing: 30,
    burst: 0.9,
    smart: 0.9,
    dmg: 0.76,
    crowd: 2,
  },
};
const WEAPONS: Record<Persona, WeaponId[]> = {
  rusher: ['dart', 'gavel', 'thud', 'racket', 'zip', 'reel'],
  flanker: ['argon', 'trident', 'karst', 'hush'],
  anchor: ['meridian', 'bison', 'monarch', 'tally', 'torrent', 'sparrow'],
};
/** Speeds in m/s, before the weight of the gun. A person walks 4.8 and sprints 6.7. */
const RUN = 6.6;
const CALM = 4.9;
const WARY = 4.35;
const STRAFE = 3.65;
const DODGE = 5.2;
const SLIDE = 9.1;
const SLIDE_START = 10;
const PREFERRED: Record<Persona, [number, number]> = { rusher: [3, 11], flanker: [9, 22], anchor: [17, 45] };

interface Memory {
  p: P3;
  t: number;
  /** Seconds in view without interruption. */
  seen: number;
  visible: boolean;
}

/** Sees, hears and remembers. Every shot is a real one that can miss and hit walls. */
export class Bot {
  public stats: WeaponStats;
  public mag: number;
  /** Sidearm, drawn when the main weapon runs dry up close. */
  private side: WeaponStats;
  private main: WeaponStats | null = null;
  private path = new PathFollower();
  private mem = new Map<string, Memory>();
  private target: Actor | null = null;
  private think = 0;
  private look = 0;
  private cooldown = 0;
  private burstLeft = 0;
  private pause = 0;
  private reloadT = 0;
  /** Clock of the last shot. */
  public firedAt = -9;
  /** Where the hand drifts to, changed a few times a second. */
  private aimX = 0;
  private aimY = 0;
  private aimT = 0;
  private errX = 0;
  private errY = 0;
  private strafe = 1;
  private strafeT = 0;
  private slideT = 0;
  private slideCd = 2;
  private repath = 0;
  private goalNode = -1;
  private state: 'patrol' | 'fight' | 'cover' | 'hunt' = 'patrol';
  private hold = 0;
  private jumpCd = 0;
  private escape = 0;
  private escX = 0;
  private escZ = 0;
  private steerTo = { x: 0, z: 0 };
  /** For the simulation report. */
  public idleTime = 0;
  public aliveTime = 0;
  private lx = 0;
  private lz = 0;
  private lt = 0;
  private wantsMove = false;

  constructor(
    public a: Actor,
    public persona: Persona,
    private skill: Skill,
    private rng: Rng
  ) {
    const id = rng.pick(WEAPONS[persona]);
    this.side = computeStats('pip', defaultAttachments('pip'));
    this.stats = computeStats(id, defaultAttachments(id));
    this.mag = 0;
    a.kit = this.pack(id);
    this.side = computeStats(a.kit.guns[1].id, a.kit.guns[1].att);
    this.arm(id);
  }
  /** Every bot brings a class of its own. */
  private pack(id: WeaponId): Kit {
    const { rng } = this;
    const any = <T>(list: readonly T[], n: number): T[] => {
      const rest = [...list];
      return Array.from({ length: n }, () => rest.splice(rng.int(rest.length), 1)[0]);
    };
    const second = rng.pick(SECONDARY_IDS.filter((x) => x !== 'nightjar'));
    return {
      guns: [id, second].map((w) => ({ id: w, att: defaultAttachments(w) })),
      lethal: rng.pick(LETHALS),
      tactical: rng.pick(TACTICALS),
      perks: any(PERKS, PERK_SLOTS),
      streaks: any(STREAKS, STREAK_SLOTS).sort((x, y) => STREAK_COST[x] - STREAK_COST[y]),
    };
  }
  /** Ammunition from a teammate's resupply. */
  restock(): void {
    this.mag = this.stats.magSize;
    this.reloadT = 0;
  }
  arm(id: WeaponId): void {
    this.main = null;
    this.stats = computeStats(id, defaultAttachments(id));
    this.a.weapon = id;
    this.mag = this.stats.magSize;
    this.reloadT = 0;
    this.burstLeft = 0;
  }
  onSpawn(): void {
    this.mem.clear();
    this.target = null;
    this.path.set(null);
    this.goalNode = -1;
    this.state = 'patrol';
    this.holster();
    this.mag = this.stats.magSize;
    this.reloadT = 0;
    this.lx = this.a.x;
    this.lz = this.a.z;
    this.lt = 0;
    this.hold = 0;
  }
  /** Something loud happened there. */
  hear(p: P3, range: number, by: Actor | undefined, now: number): void {
    const d = Math.hypot(p.x - this.a.x, p.z - this.a.z);
    if (d > Math.min(range, this.skill.hearing)) return;
    if (!by || by.team === this.a.team) return;
    const m = this.mem.get(by.id);
    if (m && now - m.t < 1) return;
    const blur = d * 0.12;
    this.mem.set(by.id, {
      p: { x: p.x + this.rng.range(-blur, blur), y: p.y, z: p.z + this.rng.range(-blur, blur) },
      t: now,
      seen: m?.seen ?? 0,
      visible: false,
    });
  }
  onHurt(by: Actor | undefined, now: number): void {
    if (!by || by.team === this.a.team) return;
    const m = this.mem.get(by.id);
    this.mem.set(by.id, { p: { x: by.x, y: by.y, z: by.z }, t: now, seen: m?.seen ?? 0, visible: m?.visible ?? false });
    this.think = Math.min(this.think, 0.05);
    this.hold = 0;
  }

  update(dt: number, m: Match): void {
    const a = this.a;
    if (!a.mobile) return;
    this.aliveTime += dt;
    this.look -= dt;
    this.think -= dt;
    this.cooldown -= dt;
    this.pause -= dt;
    this.slideCd -= dt;
    this.jumpCd -= dt;
    this.repath -= dt;
    this.hold -= dt;
    if (this.look <= 0) {
      this.look = 0.12 + this.rng.next() * 0.06;
      this.perceive(m);
    }
    if (this.think <= 0) {
      this.think = 0.35 + this.rng.next() * 0.25;
      this.decide(m);
    }
    this.move(dt, m);
    this.fight(dt, m);
    this.watchStuck(dt);
  }

  private perceive(m: Match): void {
    const a = this.a;
    for (const e of m.actors.values()) {
      if (e === a || !m.hostile(a, e)) continue;
      const old = this.mem.get(e.id);
      if (!e.mobile) {
        this.mem.delete(e.id);
        continue;
      }
      const dx = e.x - a.x;
      const dz = e.z - a.z;
      const d = Math.hypot(dx, dz);
      const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - a.yaw));
      const close = d < 3.5;
      let see = (off < this.skill.fov || close) && d < 70 && e.shield <= 0;
      if (see) {
        see = a.blind <= 0.4 && m.sees(a, e);
      }
      if (see) {
        this.mem.set(e.id, { p: { x: e.x, y: e.y, z: e.z }, t: m.clock, seen: (old?.seen ?? 0) + 0.15, visible: true });
        // Call it out: team mates learn the place, not a perfect position
        if (!old && this.skill.smart > 0.5) m.callout(a, e);
      } else if (old) {
        old.visible = false;
        old.seen = Math.max(0, old.seen - 0.1);
        if (m.clock - old.t > 6) this.mem.delete(e.id);
      }
    }
    let best: Actor | null = null;
    let score = Infinity;
    for (const [id, k] of this.mem) {
      const e = m.actors.get(id);
      if (!e || !e.mobile) continue;
      const d = Math.hypot(k.p.x - a.x, k.p.z - a.z);
      const s = d + (k.visible ? 0 : 25) + (m.clock - k.t) * 4 + e.hp * 0.06 - (id === this.target?.id ? 6 : 0);
      if (s < score) {
        score = s;
        best = e;
      }
    }
    if (best !== this.target) {
      this.target = best;
      const k = this.skill.error * (1.4 + this.rng.next());
      this.errX = this.rng.range(-k, k);
      this.errY = this.rng.range(-k, k) * 0.6;
      this.pause = Math.max(this.pause, this.skill.react * this.rng.range(0.8, 1.3));
    }
  }

  private decide(m: Match): void {
    const a = this.a;
    const t = this.target;
    const k = t ? this.mem.get(t.id) : undefined;
    this.gadgets(m, k);
    const weak = a.hp < 42 || (this.reloadT > 0 && !!k?.visible);
    if (k && t && weak && this.rng.next() < this.skill.smart && this.state !== 'cover') {
      const c = this.findCover(m, k.p);
      if (c >= 0) {
        this.state = 'cover';
        this.go(m, c);
        this.hold = 1.6;
        return;
      }
    }
    if (this.state === 'cover' && (this.hold > 0 || a.hp < 60) && this.hold > -4) return;
    if (k?.visible) {
      this.state = 'fight';
      const d = Math.hypot(k.p.x - a.x, k.p.z - a.z);
      const [lo, hi] = PREFERRED[this.persona];
      if (d > hi) this.go(m, m.nav.nearest(k.p), this.persona === 'flanker' ? this.flankCost(m, k.p) : undefined);
      else if (d < lo && this.persona !== 'rusher') this.path.set(null);
      else if (this.rng.next() < 0.5) this.path.set(null);
      this.throwGrenade(m, k, d);
      return;
    }
    if (k && this.persona !== 'anchor') {
      this.state = 'hunt';
      this.go(m, m.nav.nearest(k.p), this.persona === 'flanker' ? this.flankCost(m, k.p) : undefined);
      return;
    }
    this.state = 'patrol';
    if (!this.path.done && this.repath > 0) return;
    if (this.hold > 0) return;
    const goal = m.mode.goal?.(m, a) ?? null;
    if (goal && this.rng.next() < 0.85) {
      const d = Math.hypot(goal.x - a.x, goal.z - a.z);
      if (d < 3.4) {
        // Move around inside the zone instead of standing on one spot
        const n = m.nav.nearest({ x: goal.x + this.rng.range(-3, 3), y: goal.y, z: goal.z + this.rng.range(-3, 3) });
        this.go(m, n);
        this.hold = this.rng.range(0.5, 1.3);
      } else this.go(m, m.nav.nearest({ x: goal.x + this.rng.range(-2, 2), y: goal.y, z: goal.z + this.rng.range(-2, 2) }));
    } else this.go(m, m.patrolNode(a, this.persona, this.rng));
    this.repath = 7;
  }

  private go(m: Match, node: number, cost?: (i: number) => number): void {
    if (node < 0) return;
    if (node === this.goalNode && !this.path.done && !this.path.stuck) return;
    this.goalNode = node;
    this.path.set(m.nav.path(m.nav.nearest(this.a), node, (i) => (cost?.(i) ?? 0) + m.dangerCost(i)));
  }
  private flankCost(m: Match, p: P3): (i: number) => number {
    // Direct lines in front of the enemy are expensive, so the route swings wide
    const e = this.target;
    const fx = e ? -Math.sin(e.yaw) : 0;
    const fz = e ? -Math.cos(e.yaw) : 0;
    return (i) => {
      const n = m.nav.nodes[i];
      const dx = n.x - p.x;
      const dz = n.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      const front = (dx * fx + dz * fz) / d;
      return d > 4 && d < 26 && front > 0.5 ? 2.4 * front : 0;
    };
  }
  private findCover(m: Match, from: P3): number {
    const a = this.a;
    let best = -1;
    let score = Infinity;
    const start = m.nav.nearest(a);
    if (start < 0) return -1;
    for (let i = 0; i < 26; i++) {
      const ang = this.rng.range(0, Math.PI * 2);
      const r = this.rng.range(2, 12);
      const n = m.nav.nearest({ x: a.x + Math.cos(ang) * r, y: a.y, z: a.z + Math.sin(ang) * r }, 2);
      if (n < 0) continue;
      const p = m.nav.nodes[n];
      if (m.world.col.canSee(from.x, from.y + 1.6, from.z, p.x, p.y + 1.1, p.z)) continue;
      const s = Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(p.x - from.x, p.z - from.z) * 0.25;
      if (s < score) {
        score = s;
        best = n;
      }
    }
    return best;
  }

  /** Scorestreaks and tactical gear, when they make sense. */
  private gadgets(m: Match, k: Memory | undefined): void {
    const a = this.a;
    const kit = a.kit!;
    const smart = this.skill.smart;
    if (a.tacticals > 0 && kit.tactical === 'stim' && a.hp < 45 && !k?.visible && this.rng.next() < smart) m.arsenal.stim(a);
    // Beginners get nothing dropped on their heads
    if (smart < 0.3) return;
    kit.streaks.forEach((s, i) => {
      if (a.bank[i] <= 0 || this.rng.next() > 0.3) return;
      if (s === 'airstrike' && !k) return;
      if (s === 'sentry' && !k) return;
      const p: Vec3 = k ? [k.p.x, k.p.y + 1, k.p.z] : [a.x, a.y, a.z];
      m.arsenal.call(a, s, p, a.yaw);
    });
  }
  private throwGrenade(m: Match, k: Memory, d: number): void {
    const { lethal, tactical } = this.a.kit!;
    const p = this.rng.next();
    const kind: ThrowId | null =
      this.a.grenades > 0 && p < 0.1 * this.skill.smart
        ? lethal
        : tactical !== 'stim' && this.a.tacticals > 0 && p < 0.16 * this.skill.smart
          ? tactical
          : null;
    if (!kind || d < 9 || d > 24) return;
    const a = this.a;
    const dx = k.p.x - a.x;
    const dz = k.p.z - a.z;
    const len = Math.hypot(dx, dz);
    const v = Math.sqrt(len * 15);
    m.throwItem(a, kind, [a.x, a.eyeY, a.z], [(dx / len) * v * 0.72, v * 0.62, (dz / len) * v * 0.72]);
  }

  private move(dt: number, m: Match): void {
    const a = this.a;
    const k = this.target ? this.mem.get(this.target.id) : undefined;
    let mx = 0;
    let mz = 0;
    let speed = 0;
    this.wantsMove = false;
    const has = this.path.steer(dt, a, m.nav, m.world.col, this.steerTo);
    if (this.escape > 0) {
      this.escape -= dt;
      mx = this.escX;
      mz = this.escZ;
      speed = DODGE;
      this.wantsMove = true;
    } else if (has) {
      const dx = this.steerTo.x - a.x;
      const dz = this.steerTo.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      mx = dx / l;
      mz = dz / l;
      const calm = this.state === 'patrol' && this.persona === 'anchor';
      speed = k?.visible ? WARY : calm ? CALM : RUN;
      this.wantsMove = true;
    }
    if (k?.visible && this.state === 'fight') {
      // Sideways steps while shooting, with a change of direction that is hard to predict
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeT = this.rng.range(0.35, 1.1);
        this.strafe = this.rng.next() < 0.5 ? -1 : 1;
      }
      const dx = k.p.x - a.x;
      const dz = k.p.z - a.z;
      const l = Math.hypot(dx, dz) || 1;
      const side = this.persona === 'anchor' ? 0.5 : 1;
      const sx = (-dz / l) * this.strafe * side;
      const sz = (dx / l) * this.strafe * side;
      if (!has) {
        const back = l < PREFERRED[this.persona][0] && this.persona !== 'rusher' ? -0.7 : this.persona === 'rusher' && l > 4 ? 0.8 : 0;
        mx = sx + (dx / l) * back;
        mz = sz + (dz / l) * back;
        speed = STRAFE;
        // Never step off a ledge while looking at someone else
        if (a.grounded && m.world.col.floorBelow(a.x + mx * 0.9, a.y + 0.4, a.z + mz * 0.9, 1.8) === null) {
          this.strafe *= -1;
          mx = mz = 0;
        }
      } else {
        mx = mx * 0.8 + sx * 0.45;
        mz = mz * 0.8 + sz * 0.45;
      }
      const smart = this.skill.smart;
      if (this.slideCd <= 0 && a.grounded && l < 18 && this.rng.next() < smart * dt * (this.persona === 'rusher' ? 1.1 : 0.35)) {
        this.slideT = 0.6;
        this.slideCd = 3.5;
        a.vx = mx * SLIDE_START;
        a.vz = mz * SLIDE_START;
      }
    } else if (
      this.slideCd <= 0 &&
      has &&
      a.grounded &&
      speed > CALM &&
      this.path.remaining() > 9 &&
      this.rng.next() < dt * 0.35 * this.skill.smart
    ) {
      this.slideT = 0.55;
      this.slideCd = 5;
      a.vx = mx * SLIDE_START;
      a.vz = mz * SLIDE_START;
    }
    speed *= this.stats.moveMult;
    if (this.slideT > 0) {
      this.slideT -= dt;
      a.stance = 'slide';
      a.height = 1.05;
      speed = SLIDE;
    } else {
      const tall = a.height < 1.7 && !m.world.col.hasHeadroom(a.x, a.y, a.z, 0.34, 1.8);
      a.height = tall ? 1.05 : 1.8;
      a.stance = tall ? 'slide' : speed > 5.7 ? 'sprint' : 'stand';
    }
    // Low gates: go down in time
    if (has && a.height > 1.5 && a.grounded) {
      const px = a.x + mx * 1.1;
      const pz = a.z + mz * 1.1;
      if (!m.world.col.hasHeadroom(px, a.y + 0.5, pz, 0.34, 1.3) && m.world.col.hasHeadroom(px, a.y + 0.05, pz, 0.34, 1.05)) {
        this.slideT = 0.7;
      }
    }
    const l = Math.hypot(mx, mz);
    if (l > 1) {
      mx /= l;
      mz /= l;
    }
    const r = moveBody(a, mx * speed, mz * speed, 9, dt, m.world.col);
    if (r.vaultY !== null && has && this.jumpCd <= 0) {
      a.vy = Math.sqrt(2 * 24.5 * (r.vaultY - a.y + 0.35));
      a.grounded = false;
      this.jumpCd = 0.5;
    } else if (r.vaultY !== null && !a.grounded) {
      a.vx = mx * 5;
      a.vz = mz * 5;
    }
    if (a.y < m.world.col.killPlaneY) m.kill(a, null, 'fall', false, [0, -1, 0]);

    if (!k && this.wantsMove) a.yaw = turn(a.yaw, Math.atan2(-mx, -mz) + Math.sin(m.clock * 1.4 + a.x) * 0.35, this.skill.turn * 0.7, dt);
    else if (!k) a.yaw = turn(a.yaw, a.yaw + Math.sin(m.clock * 0.9 + a.z) * 0.8, 1.6, dt);
  }

  private fight(dt: number, m: Match): void {
    const a = this.a;
    a.ads = false;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      a.reloading = true;
      if (this.reloadT <= 0) this.mag = this.stats.magSize;
      else if (!this.target) return;
    } else a.reloading = false;
    const t = this.target;
    const k = t ? this.mem.get(t.id) : undefined;
    if (!t || !k) {
      a.pitch *= 1 - Math.min(1, dt * 4);
      if (this.main) {
        this.holster();
        this.mag = 0;
      }
      if (this.mag < this.stats.magSize * 0.45 && this.reloadT <= 0) this.reloadT = this.stats.reloadSec;
      return;
    }
    const p = k.visible ? t : { ...k.p, height: 1.8 };
    const dx = p.x - a.x;
    const dz = p.z - a.z;
    const d = Math.hypot(dx, dz) || 0.1;
    // The aim wanders around the target. It gets calmer with time, and restless when either of the two moves fast
    this.aimT -= dt;
    if (this.aimT <= 0) {
      this.aimT = this.rng.range(0.22, 0.5);
      const s = this.skill;
      const left = s.rest + (s.error - s.rest) * Math.max(0, 1 - k.seen / s.calm);
      // The share of the own speed grew when bots became slower, so that slower legs do not mean a calmer hand
      const wide = left * (1 + Math.hypot(t.vx, t.vz) * 0.07 + Math.hypot(a.vx, a.vz) * 0.046 + (t.grounded ? 0 : 0.25));
      this.aimX = this.rng.range(-1, 1) * wide;
      this.aimY = this.rng.range(-1, 1) * wide * 0.6;
    }
    const settle = 1 - Math.exp(-7 * dt);
    this.errX += (this.aimX - this.errX) * settle;
    this.errY += (this.aimY - this.errY) * settle;
    const aimY = p.y + (p.height ?? 1.8) * (this.skill.smart > 0.8 ? 0.7 : 0.62) - a.eyeY;
    a.yaw = turn(a.yaw, Math.atan2(-dx, -dz) + this.errX, this.skill.turn, dt);
    a.pitch += (Math.atan2(aimY, d) + this.errY - a.pitch) * Math.min(1, dt * this.skill.turn * 1.4);
    if (!k.visible || this.reloadT > 0) return;
    if (d < 1.9 && a.swingT <= 0 && this.rng.next() < dt * 3 * this.skill.smart) m.arsenal.swing(a);
    a.ads = d > 7;
    if (k.seen < this.skill.react || this.pause > 0 || this.cooldown > 0 || a.shield > 0) return;
    if (Math.abs(wrapAngle(Math.atan2(-dx, -dz) - a.yaw)) > 0.05 + 0.9 / d + this.skill.error) return;
    if (this.mag <= 0) {
      if (!this.main && d < 13 && m.cfg.mode !== 'gunladder' && this.rng.next() < this.skill.smart) this.draw();
      else {
        this.holster();
        this.mag = 0;
        this.reloadT = this.stats.reloadSec;
      }
      return;
    }
    const w = this.stats.base;
    if (this.burstLeft <= 0 && t.kind === 'player') {
      let n = 0;
      for (const b of m.bots.values()) if (b !== this && b.target === t && m.clock - b.firedAt < 0.8) n++;
      if (n >= this.skill.crowd) {
        this.pause = this.rng.range(0.25, 0.6);
        return;
      }
    }
    this.firedAt = m.clock;
    if (this.burstLeft <= 0)
      this.burstLeft =
        w.fireMode === 'auto'
          ? 3 + this.rng.int(Math.max(2, Math.round(14 * this.skill.burst * clamp(18 / d, 0.4, 1.6))))
          : w.fireMode === 'burst'
            ? 3
            : 1;
    this.mag--;
    this.burstLeft--;
    this.cooldown = 60 / w.rpm;
    if (this.burstLeft <= 0)
      this.pause = w.fireMode === 'auto' ? this.rng.range(0.18, 0.5) / this.skill.burst : this.rng.range(0.1, 0.35) / this.skill.burst;
    this.errY += this.stats.recoilV * 0.7;
    this.errX += this.stats.recoilH * this.rng.range(-0.8, 0.8);
    const cp = Math.cos(a.pitch);
    const dir: Vec3 = [-Math.sin(a.yaw) * cp, Math.sin(a.pitch), -Math.cos(a.yaw) * cp];
    const spread = ((a.ads ? this.stats.adsDeg + 0.25 : this.stats.hipDeg * 0.7) * Math.PI) / 180;
    const dirs: Vec3[] = [];
    for (let i = 0; i < w.pellets; i++) dirs.push(scatter(dir, spread, () => this.rng.next()));
    m.fire(a, [a.x, a.eyeY, a.z], dirs, this.stats, null);
  }

  private draw(): void {
    this.main = this.stats;
    this.stats = this.side;
    this.a.weapon = this.side.base.id;
    this.mag = this.side.magSize;
    this.pause = 0.3;
    this.burstLeft = 0;
  }
  private holster(): void {
    if (!this.main) return;
    this.stats = this.main;
    this.a.weapon = this.main.base.id;
    this.main = null;
    this.burstLeft = 0;
  }

  private watchStuck(dt: number): void {
    const a = this.a;
    this.lt += dt;
    if (this.lt < 1) return;
    const moved = Math.hypot(a.x - this.lx, a.z - this.lz);
    if (this.wantsMove && moved < 0.4) {
      this.idleTime += this.lt;
      this.path.set(null);
      this.goalNode = -1;
      this.hold = 0;
      this.think = 0;
      this.escape = 0.5;
      const ang = this.rng.range(0, Math.PI * 2);
      this.escX = Math.cos(ang);
      this.escZ = Math.sin(ang);
    }
    this.lt = 0;
    this.lx = a.x;
    this.lz = a.z;
  }
}
