import type { ModeId, Vec3, WeaponId } from '../core/types';
import type { SpawnPoint } from '../maps/MapTypes';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import type { ModeState, SimEvent } from '../sim/events';
import type { WareId } from './goods';
import type { P3 } from '../sim/NavGrid';

export type Weaponry = Extract<SimEvent, { t: 'kill' }>['w'];

/** The rules of one mode. A match owns exactly one and calls it on the deciding machine only. */
export interface Mode {
  id: ModeId;
  /** Bots to fill in, for the given number of people. */
  fill(m: Match, players: number): number;
  start(m: Match): void;
  update(m: Match, dt: number): void;
  /** Continue from `m.state` after the host changed. */
  resume?(m: Match): void;
  onKill?(m: Match, victim: Actor, killer: Actor | null, head: boolean): void;
  /** Pays for a kill and tells how much it was. Without it a kill counts what it always does. */
  reward?(m: Match, victim: Actor, killer: Actor, head: boolean): number;
  /** Seconds until a respawn, or null when there is none. */
  respawn(m: Match, a: Actor): number | null;
  spawn?(m: Match, a: Actor): SpawnPoint | null;
  weapon?(m: Match, a: Actor): WeaponId | null;
  goal?(m: Match, a: Actor): P3 | null;
  use?(m: Match, a: Actor, held: number): void;
  /** Changes a hit before it counts: goods, armour, rules of the round. */
  hit?(m: Match, victim: Actor, by: Actor | null, dmg: number, head: boolean, w: Weaponry): number;
  /** Follows a hit, before the victim falls. `dmg` is all of it, even if less was needed. */
  struck?(m: Match, victim: Actor, by: Actor, dmg: number, w: Weaponry, at: Vec3): void;
  /** Somebody goes down. `bird`: a self-revive was used up for it. */
  downed?(m: Match, a: Actor, bird: boolean): void;
  /** Somebody got up again. */
  raised?(m: Match, a: Actor, by: Actor | null): void;
  /** Health per second that comes back on its own. */
  mend?(m: Match, a: Actor): number;
  /** Metres from which a drop is picked up. */
  reach?(m: Match, a: Actor): number;
  /** What `n` points are worth right now. */
  pay?(m: Match, a: Actor, n: number): number;
  /** The free upgrade a boss leaves behind. */
  forge?(m: Match, a: Actor): void;
  /** Sells something from the market. */
  buy?(m: Match, a: Actor, ware: WareId): void;
  /** An arrow of `by` has met small bell number `n`, or has taken a whole group with one shot. */
  chime?(m: Match, n: number, by: string): void;
  sweep?(m: Match, by: string): void;
  /** Somebody wants the next round now, or no longer does. */
  ready?(m: Match, a: Actor, on: boolean): void;
}

export const freshState = (limit: number, time: number): ModeState => ({
  phase: 'countdown',
  countdown: 3,
  timeLeft: time,
  limit,
  teams: [0, 0],
  round: 1,
});
