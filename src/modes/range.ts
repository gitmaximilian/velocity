import type { Vec3 } from '../core/types';
import { STAND, TARGETS, type TargetPlan } from '../maps/mapRange';
import type { SpawnPoint } from '../maps/MapTypes';
import { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import { freshState, type Mode } from './Mode';

/** What the last hits were worth. The panel at the top shows it. */
export interface RangeSheet {
  /** Damage of the last hit, and how far away it was. */
  dmg: number;
  head: boolean;
  dist: number;
  /** Seconds from the first hit to the last one, of the target that fell last. */
  kill: number | null;
  /** Hits until it fell. */
  hits: number;
  shots: number;
  met: number;
}
const blank = (): RangeSheet => ({ dmg: 0, head: false, dist: 0, kill: null, hits: 0, shots: 0, met: 0 });

/** Triangle between -1 and 1: even pace, sharp turns, like somebody who strafes. */
const swing = (d: number): number => Math.abs((((d % 4) + 4) % 4) - 2) - 1;
/** Where a target stands at a time. The same for everybody, and without a memory. */
export function placeOf(p: TargetPlan, t: number): Vec3 {
  const { move } = p;
  if (!move) return [p.x, 0, p.z];
  const way = (t * move.speed) / move.span;
  // Two waves that never quite meet: it turns when nobody expects it
  const k = move.kind === 'dodge' ? 0.62 * Math.sin(way * 0.9) + 0.38 * Math.sin(way * 2.3 + 1) : swing(way);
  const y = move.kind === 'jump' ? Math.max(0, Math.sin(t * 2.6)) * 1.15 : 0;
  return [p.x, y, p.z + k * move.span];
}

/** Shooting range: real bodies with real health that never shoot back, some of them on the move. */
export class ShootingRange implements Mode {
  readonly id = 'range';
  public sheet = blank();
  private plans = new Map<string, TargetPlan>();
  private runs = new Map<string, { from: number; n: number }>();
  private head = false;
  /** Shots and hits before the last reset. */
  private base = { shots: 0, hits: 0 };

  fill(): number {
    return 0;
  }
  start(m: Match): void {
    m.state = freshState(0, 0);
    m.state.countdown = 0.01;
    TARGETS.forEach((p, i) => {
      const a = new Actor(`t${i}`, 'bot', p.name ?? `${p.x} m`);
      a.team = 1;
      a.maxHp = a.hp = p.hp ?? 100;
      this.plans.set(a.id, p);
      m.actors.set(a.id, a);
    });
  }
  respawn(_m: Match, a: Actor): number {
    return a.kind === 'player' ? 0.6 : 1.1;
  }
  spawn(m: Match, a: Actor): SpawnPoint {
    const p = this.plans.get(a.id);
    if (!p) return m.world.def.playerSpawns[0];
    const [x, y, z] = placeOf(p, m.clock);
    this.runs.delete(a.id);
    // They look at the stand
    return { x, y, z, yaw: Math.PI / 2, team: 1 };
  }
  update(m: Match, dt: number): void {
    for (const [id, p] of this.plans) {
      const a = m.actors.get(id);
      if (!a?.alive) continue;
      const [x, y, z] = placeOf(p, m.clock);
      [a.vx, a.vy, a.vz] = [0, (y - a.y) / dt, (z - a.z) / dt];
      [a.x, a.y, a.z] = [x, y, z];
      a.grounded = y < 0.02;
      a.shield = 0;
      if (p.low) [a.stance, a.height] = ['crouch', STAND.low];
    }
    for (const a of m.people()) {
      a.grenades = Math.max(2, a.grenades);
      a.tacticals = Math.max(2, a.tacticals);
      this.sheet.shots = a.shots - this.base.shots;
      this.sheet.met = a.hits - this.base.hits;
    }
  }
  /** After a pause every target is whole again. */
  mend(): number {
    return 1000;
  }
  hit(_m: Match, _v: Actor, _by: Actor | null, dmg: number, head: boolean): number {
    this.head = head;
    return dmg;
  }
  struck(m: Match, v: Actor, by: Actor, dmg: number): void {
    if (!this.plans.has(v.id)) return;
    const s = this.sheet;
    const old = this.runs.get(v.id);
    // Whoever has healed in between starts over
    const run = old && v.hp + dmg < v.maxHp - 0.5 ? old : { from: m.clock, n: 0 };
    run.n++;
    this.runs.set(v.id, run);
    s.dmg = Math.round(dmg);
    s.head = this.head;
    s.dist = Math.hypot(v.x - by.x, v.y - by.y, v.z - by.z);
    if (v.hp > 0) return;
    s.kill = m.clock - run.from;
    s.hits = run.n;
  }
  /** Starts counting again. */
  reset(m: Match): void {
    const me = m.people()[0];
    this.base = { shots: me?.shots ?? 0, hits: me?.hits ?? 0 };
    this.sheet = blank();
  }
}
