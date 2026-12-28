import type { Actor } from '../sim/Actor';
import type { Shown } from '../net/Session';
import type { Match } from '../sim/Match';
import { wrapAngle } from './Rng';

/** Further than this in one step is a new place, not a movement: nothing is drawn in between. */
const LEAP = 1.6;
/** How fast the picture catches up after a stair or a push, per second. */
const CATCH = 16;
/** How fast a figure follows a turn. The rules turn at once and stop at once, a body does not. */
const TURN = 38;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

interface Spot {
  x: number;
  y: number;
  z: number;
}
interface Path {
  from: Spot;
  to: Spot;
}
interface Trail extends Path {
  attack: number;
  height: number;
  alive: boolean;
  doing: Actor['doing'];
  grounded: boolean;
  /** Placed by the line and not by the steps: that is already the right moment. */
  line: boolean;
  /** Gap between the picture and the rules after a sudden move. It fades. */
  off: Spot;
  yaw: number;
  yawV: number;
  pitch: number;
  pitchV: number;
  /** The last picture was a guess. */
  guess: boolean;
  /** True values while the picture shows others. */
  real: { x: number; y: number; z: number; yaw: number; pitch: number; attackT: number; height: number };
  shown: Spot;
  /** Its true place in the last picture. */
  last: Spot;
}
interface Turning {
  yaw: number;
  pitch: number;
  yawTo: number;
  pitchTo: number;
}
const spot = (p: Spot): Spot => ({ x: p.x, y: p.y, z: p.z });
const copy = (to: Spot, p: Spot): void => {
  to.x = p.x;
  to.y = p.y;
  to.z = p.z;
};
const same = (a: Spot, b: Spot): boolean => a.x === b.x && a.y === b.y && a.z === b.z;
const far = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * The rules move in fixed steps, pictures come whenever the screen wants one. Drawn is the moment between the last
 * two steps, for everybody and everything, exactly like the own eye. Without it one picture shows one step more than
 * the next, and everybody else judders against a smooth view.
 *
 * `show` writes these places into the match, `hide` puts the true ones back. Whoever draws, aims or listens in between
 * reads the same places without knowing about it.
 */
export class Between {
  private trails = new Map<Actor, Trail>();
  private things = new Map<Spot, Path>();
  private units = new Map<object, Turning>();
  private swapped: [Spot, Spot, Spot][] = [];
  private turned: [Turning, { yaw: number; pitch: number }][] = [];
  private shown = false;
  private clock = 0;
  private clockShown = 0;
  /** Somebody who is only known by reports: where the picture shows them instead. */
  public elsewhere?: (a: Actor) => Shown | null;
  private own: { a: Actor; real: Spot; shown: Spot } | null = null;

  /** Right before a step. */
  before(m: Match, me: Actor | null): void {
    for (const a of m.actors.values()) {
      if (a === me) continue;
      let t = this.trails.get(a);
      if (!t) this.trails.set(a, (t = fresh(a)));
      if (!same(a, t.to)) t.line = true;
      copy(t.from, a);
      t.attack = a.attackT;
      t.height = a.height;
      t.alive = a.alive;
      t.doing = a.doing;
      t.grounded = a.grounded;
    }
    for (const list of [m.projectiles, m.world.movers])
      for (const p of list) {
        const t = this.things.get(p);
        if (t) copy(t.from, p);
        else this.things.set(p, { from: spot(p), to: spot(p) });
      }
    for (const u of m.arsenal.units) {
      const t = this.units.get(u);
      if (t) {
        t.yaw = u.yaw;
        t.pitch = u.pitch;
      } else this.units.set(u, { yaw: u.yaw, pitch: u.pitch, yawTo: u.yaw, pitchTo: u.pitch });
    }
  }
  /** Right after it. */
  after(m: Match, dt: number): void {
    for (const [a, t] of this.trails) {
      copy(t.to, a);
      const gone = far(t.from, t.to);
      if (!gone) continue;
      t.line = false;
      if ((a.alive && !t.alive) || (a.doing === 'rise' && t.doing !== 'rise') || gone > LEAP) this.settle(a, t);
      else this.sudden(t, a, t.from, t.to, dt, a.grounded && t.grounded);
    }
    for (const [p, t] of this.things) {
      copy(t.to, p);
      if (far(t.from, t.to) > LEAP) copy(t.from, p);
    }
    for (const u of m.arsenal.units) {
      const t = this.units.get(u);
      if (!t) continue;
      t.yawTo = u.yaw;
      t.pitchTo = u.pitch;
    }
  }
  private settle(a: Actor, t: Trail): void {
    copy(t.from, a);
    copy(t.to, a);
    copy(t.last, a);
    t.off.x = t.off.y = t.off.z = 0;
    t.yaw = a.yaw;
    t.pitch = a.pitch;
    t.yawV = t.pitchV = 0;
    t.height = a.height;
  }
  /** Stairs, a push out of a wall, a correction from the line: the picture takes a moment for what happened at once. */
  private sudden(t: Trail, v: { vx: number; vz: number }, from: Spot, to: Spot, dt: number, floor: boolean): void {
    const x = to.x - from.x;
    const y = to.y - from.y;
    const z = to.z - from.z;
    const flat = Math.hypot(x, z);
    if (flat > Math.hypot(v.vx, v.vz) * dt * 1.5 + 0.05) {
      t.off.x -= x;
      t.off.z -= z;
    }
    // Steeper than any ramp
    if (floor && Math.abs(y) > flat * 1.2 + 0.02) t.off.y -= y;
    const l = Math.hypot(t.off.x, t.off.y, t.off.z);
    if (l > LEAP) t.off.x = t.off.y = t.off.z = 0;
  }

  /** New reports can prove a guess wrong. What the speed does not explain is made good little by little. */
  private corrected(t: Trail, a: Actor, dt: number): void {
    const x = a.x - t.last.x - a.vx * dt;
    const z = a.z - t.last.z - a.vz * dt;
    const y = a.y - t.last.y - (a.grounded ? 0 : a.vy * dt);
    if (Math.hypot(x, y, z) < 0.03 + Math.hypot(a.vx, a.vz) * dt * 0.6) return;
    t.off.x -= x;
    t.off.y -= y;
    t.off.z -= z;
    if (Math.hypot(t.off.x, t.off.y, t.off.z) > LEAP) t.off.x = t.off.y = t.off.z = 0;
  }

  /** `alpha` is how far the time has got from the last step to the next, `dt` the length of this picture. */
  show(m: Match, alpha: number, step: number, dt: number, me: Actor | null): void {
    this.hide(m);
    this.shown = true;
    const fade = Math.exp(-CATCH * dt);
    for (const a of this.trails.keys()) if (m.actors.get(a.id) !== a) this.trails.delete(a);
    for (const a of m.actors.values()) {
      if (a === me) continue;
      if (!a.alive) {
        this.trails.delete(a);
        continue;
      }
      let t = this.trails.get(a);
      if (!t) this.trails.set(a, (t = fresh(a)));
      const r = t.real;
      copy(r, a);
      r.yaw = a.yaw;
      r.pitch = a.pitch;
      r.attackT = a.attackT;
      r.height = a.height;
      const { off } = t;
      off.x *= fade;
      off.y *= fade;
      off.z *= fade;
      const e = this.elsewhere?.(a);
      if (e) {
        [a.x, a.y, a.z] = e.p;
        a.yaw = e.yaw;
        a.pitch = e.pitch;
        t.line = true;
      }
      if (!t.line && same(a, t.to)) {
        a.x = lerp(t.from.x, a.x, alpha);
        a.y = lerp(t.from.y, a.y, alpha);
        a.z = lerp(t.from.z, a.z, alpha);
        // Counts down in steps; upwards means that a new blow began
        if (t.attack > a.attackT) a.attackT = lerp(t.attack, a.attackT, alpha);
        a.height = lerp(t.height, a.height, alpha);
      } else {
        t.line = true;
        if (far(t.last, a) > LEAP) this.settle(a, t);
        else if (e?.guess || t.guess) this.corrected(t, a, dt);
        copy(t.last, a);
        t.guess = !!e?.guess;
      }
      a.x += off.x;
      a.y += off.y;
      a.z += off.z;
      this.turn(a, t, dt);
      copy(t.shown, a);
    }
    for (const list of [m.projectiles, m.world.movers])
      for (const p of list) {
        const t = this.things.get(p);
        if (!t || !same(p, t.to)) continue;
        const real = spot(p);
        p.x = lerp(t.from.x, p.x, alpha);
        p.y = lerp(t.from.y, p.y, alpha);
        p.z = lerp(t.from.z, p.z, alpha);
        this.swapped.push([p, real, spot(p)]);
      }
    if (this.things.size > m.projectiles.length + m.world.movers.length + 8)
      for (const p of this.things.keys())
        if (!(m.projectiles as Spot[]).includes(p) && !(m.world.movers as Spot[]).includes(p)) this.things.delete(p);
    for (const u of m.arsenal.units) {
      const t = this.units.get(u);
      if (!t || t.yawTo !== u.yaw || t.pitchTo !== u.pitch) continue;
      this.turned.push([{ yaw: u.yaw, pitch: u.pitch, yawTo: 0, pitchTo: 0 }, u]);
      u.yaw = t.yaw + wrapAngle(u.yaw - t.yaw) * alpha;
      u.pitch = lerp(t.pitch, u.pitch, alpha);
    }
    if (this.units.size > m.arsenal.units.length + 8) this.units.clear();
    this.clock = m.clock;
    if (m.authority) m.clock = Math.max(0, m.clock - (1 - alpha) * step);
    this.clockShown = m.clock;
  }
  /** The own body, for everything that circles around it. */
  self(a: Actor, p: Spot): void {
    this.own = { a, real: spot(a), shown: spot(p) };
    copy(a, p);
  }
  private turn(a: Actor, t: Trail, dt: number): void {
    // A spring without overshoot, solved exactly, so that uneven pictures do not matter
    const e = Math.exp(-TURN * dt);
    const y = wrapAngle(t.yaw - a.yaw);
    const p = t.pitch - a.pitch;
    const ky = (t.yawV + TURN * y) * dt;
    const kp = (t.pitchV + TURN * p) * dt;
    t.yawV = (t.yawV - TURN * ky) * e;
    t.pitchV = (t.pitchV - TURN * kp) * e;
    t.yaw = wrapAngle(a.yaw + (y + ky) * e);
    t.pitch = a.pitch + (p + kp) * e;
    a.yaw = t.yaw;
    a.pitch = t.pitch;
  }

  /** The true places again. What the rules have moved in the meantime stays where it is. */
  hide(m: Match): void {
    if (!this.shown) return;
    this.shown = false;
    for (const [a, t] of this.trails) {
      if (!same(a, t.shown) || !a.alive) continue;
      const r = t.real;
      copy(a, r);
      a.yaw = r.yaw;
      a.pitch = r.pitch;
      a.height = r.height;
      a.attackT = r.attackT;
      t.shown.x = NaN;
    }
    for (const [p, real, shown] of this.swapped) if (same(p, shown)) copy(p, real);
    this.swapped.length = 0;
    for (const [real, u] of this.turned) {
      u.yaw = real.yaw;
      u.pitch = real.pitch;
    }
    this.turned.length = 0;
    if (this.own && same(this.own.a, this.own.shown)) copy(this.own.a, this.own.real);
    this.own = null;
    if (m.clock === this.clockShown) m.clock = this.clock;
  }
}

function fresh(a: Actor): Trail {
  return {
    from: spot(a),
    to: spot(a),
    attack: a.attackT,
    height: a.height,
    alive: a.alive,
    doing: a.doing,
    grounded: a.grounded,
    line: false,
    guess: false,
    off: { x: 0, y: 0, z: 0 },
    yaw: a.yaw,
    yawV: 0,
    pitch: a.pitch,
    pitchV: 0,
    real: { x: a.x, y: a.y, z: a.z, yaw: a.yaw, pitch: a.pitch, attackT: a.attackT, height: a.height },
    shown: { x: NaN, y: 0, z: 0 },
    last: spot(a),
  };
}
