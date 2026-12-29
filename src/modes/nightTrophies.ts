import { clamp, Rng } from '../core/Rng';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { TROPHIES, type GoodId, type TrophyId } from './goods';
import type { Weaponry } from './Mode';

/**
 * Every boss leaves everybody a choice of one out of three trophies. They do not make stronger what one does anyway, they
 * reward a way to play: fast, close, far, daring. Nothing takes them away again for the rest of the night.
 */
export const CHOICE = 3;
/** Every eighth kill lets lightning go. */
export const STORM = 8;
const owns = (a: Actor, t: TrophyId): boolean => (a.wares[`trophy_${t}`] ?? 0) > 0;
const owned = (a: Actor): number => TROPHIES.filter((g) => a.wares[g.id]).length;

/** Trophies this player may still choose. Whoever joins later catches up. */
export const picksOf = (m: Match, a: Actor): number => clamp((m.state.fallen ?? 0) - owned(a), 0, TROPHIES.length - owned(a));

/** The three to choose from, the same on every machine until one of them is taken. */
export function choiceOf(m: Match, a: Actor): GoodId[] {
  if (!picksOf(m, a)) return [];
  let seed = m.cfg.seed + owned(a) * 7919;
  for (let i = 0; i < a.id.length; i++) seed = Math.imul(seed ^ a.id.charCodeAt(i), 16777619);
  const rng = new Rng(seed);
  const left = TROPHIES.filter((g) => !a.wares[g.id]).map((g) => g.id);
  const out: GoodId[] = [];
  while (out.length < CHOICE && left.length) out.push(...left.splice(Math.floor(rng.next() * left.length), 1));
  return out;
}

/** How much more a hit of somebody with trophies does. */
export function trophyPower(by: Actor, v: Actor, w: Weaponry): number {
  let k = 1;
  // Walking gives nothing, a good run of jumps nearly everything
  if (owns(by, 'momentum')) k += 0.6 * clamp((Math.hypot(by.vx, by.vz) - 5) / 9, 0, 1);
  if (owns(by, 'brink') && by.hp < by.maxHp / 2) k += 0.6;
  if (owns(by, 'far') && w in WEAPON_DEFS) k += 0.03 * clamp(Math.hypot(v.x - by.x, v.z - by.z) - 8, 0, 25);
  if (owns(by, 'hunter') && (v.zombie === 'boss' || v.zombie === 'brute' || v.zombie === 'shield')) k += 0.6;
  return k * (owns(by, 'razor') && w === 'melee' ? 4 : 1);
}

/** What a kill of somebody with trophies sets off. The blast and the arc are up to the caller. */
export class TrophyKills {
  private count = new Map<string, number>();
  on(k: Actor, head: boolean, w: Weaponry): { blast: boolean; arc: boolean } {
    if (head && owns(k, 'fever')) k.over = Math.max(k.over, 2.5);
    if (w === 'melee' && owns(k, 'razor') && k.mobile) k.hp = Math.min(k.maxHp, k.hp + k.maxHp * 0.2);
    let arc = false;
    if (owns(k, 'storm')) {
      const n = (this.count.get(k.id) ?? 0) + 1;
      arc = n >= STORM;
      this.count.set(k.id, n % STORM);
    }
    return { blast: head && owns(k, 'domino'), arc };
  }
}
