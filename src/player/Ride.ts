import type { Vec3 } from '../core/types';
import type { CollisionWorld } from '../physics/CollisionWorld';
import type { PlayerController } from './PlayerController';

/** A wire of a Tramline or a whirl of an Undertow, as far as the feet are concerned. */
interface Line {
  n: number;
  a: Vec3;
  b: Vec3;
  t: number;
}
interface Pool {
  n: number;
  p: Vec3;
  r: number;
}
export const RIDE = { pace: 13, reach: 0.95, low: 0.9, high: 1.4, rest: 0.35, hop: 7.6 };
export const JUMP = { middle: 0.4, high: 3, push: 1.3, least: 13, most: 20, lift: 6.4, rest: 1 };

/**
 * What the wonder guns do to whoever moves well: jump onto a wire and it carries you to its end, jump through a whirl and it
 * throws you on. The normal way to move knows nothing of this, it only pauses while a wire carries.
 */
export class Ride {
  /** The wire under the feet. */
  public on: Line | null = null;
  private way = 1;
  private speed = 0;
  private held = false;
  private rest = 0;
  private thrown = 0;
  public onStart?: () => void;
  public onEnd?: () => void;
  public onThrow?: (p: Vec3) => void;

  /** Before each step. True when the wire moved the player and the normal step has to wait. */
  step(dt: number, p: PlayerController, jump: boolean, world: CollisionWorld, wires: readonly Line[], pools: readonly Pool[]): boolean {
    this.rest = Math.max(0, this.rest - dt);
    this.thrown = Math.max(0, this.thrown - dt);
    const press = jump && !this.held;
    this.held = jump;
    if (this.on) return this.carry(dt, p, press, world, wires);
    if (p.grounded || p.stance === 'downed') return false;
    this.pool(p, pools);
    const pace = Math.hypot(p.velocity.x, p.velocity.z);
    if (this.rest > 0 || pace < 3 || p.velocity.y > 4) return false;
    for (const w of wires) {
      const q = along(w, p.position.x, p.position.z);
      if (q.long < 1.5 || q.t <= 0.02 || q.t >= 0.98) continue;
      const up = q.p[1] - p.position.y;
      if (Math.hypot(q.p[0] - p.position.x, q.p[2] - p.position.z) > RIDE.reach || up < -RIDE.low || up > RIDE.high) continue;
      this.on = w;
      this.way = p.velocity.x * q.d[0] + p.velocity.z * q.d[2] < 0 ? -1 : 1;
      this.speed = Math.max(RIDE.pace, Math.min(pace, JUMP.most));
      this.onStart?.();
      return this.carry(dt, p, false, world, wires);
    }
    return false;
  }
  private carry(dt: number, p: PlayerController, press: boolean, world: CollisionWorld, wires: readonly Line[]): boolean {
    const w = this.on!;
    const q = along(w, p.position.x, p.position.z);
    const [dx, dy, dz] = q.d;
    const s = this.speed * this.way;
    const out = this.way > 0 ? q.t > 0.985 : q.t < 0.015;
    if (press || out || !wires.includes(w)) {
      this.leave(p, press ? RIDE.hop : 2.5, s * dx, s * dz);
      return false;
    }
    // Along the wire, and quickly onto it. The feet stand on top
    const k = 11;
    const ok = p.carried(
      dt,
      s * dx + (q.p[0] - p.position.x) * k,
      s * dy + (q.p[1] + 0.04 - p.position.y) * k,
      s * dz + (q.p[2] - p.position.z) * k,
      world
    );
    if (ok) return true;
    this.leave(p, 3, 0, 0);
    return true;
  }
  private leave(p: PlayerController, up: number, vx: number, vz: number): void {
    this.on = null;
    this.rest = RIDE.rest;
    p.velocity.set(vx, up, vz);
    this.onEnd?.();
  }
  private pool(p: PlayerController, pools: readonly Pool[]): void {
    if (this.thrown > 0) return;
    const { x, y, z } = p.position;
    const v = p.velocity;
    const pace = Math.hypot(v.x, v.z);
    if (pace < 3) return;
    const w = pools.find((q) => Math.hypot(q.p[0] - x, q.p[2] - z) < q.r * JUMP.middle && y > q.p[1] - 0.6 && y < q.p[1] + JUMP.high);
    if (!w) return;
    this.thrown = JUMP.rest;
    // Whoever is faster already keeps what he has
    const to = Math.max(pace, Math.min(JUMP.most, Math.max(JUMP.least, pace * JUMP.push)));
    v.x *= to / pace;
    v.z *= to / pace;
    v.y = Math.max(v.y, JUMP.lift);
    this.onThrow?.(w.p);
  }
  reset(): void {
    this.on = null;
    this.rest = this.thrown = 0;
  }
}

/** The point of a wire next to somebody, how far along it is, and the way it runs. */
function along(w: Line, x: number, z: number): { p: Vec3; t: number; d: Vec3; long: number } {
  const [dx, dy, dz] = [w.b[0] - w.a[0], w.b[1] - w.a[1], w.b[2] - w.a[2]];
  const flat = dx * dx + dz * dz || 1e-6;
  const long = Math.hypot(dx, dy, dz);
  const t = Math.min(1, Math.max(0, ((x - w.a[0]) * dx + (z - w.a[2]) * dz) / flat));
  return { p: [w.a[0] + dx * t, w.a[1] + dy * t, w.a[2] + dz * t], t, d: [dx / long, dy / long, dz / long], long: Math.sqrt(flat) };
}
