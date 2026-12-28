import type { ModeId, WeaponId } from '../core/types';
import type { SpawnPoint } from '../maps/MapTypes';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import type { ModeState } from '../sim/events';
import type { WareId } from './goods';
import type { P3 } from '../sim/NavGrid';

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
  /** Sells something from the market. */
  buy?(m: Match, a: Actor, ware: WareId): void;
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
