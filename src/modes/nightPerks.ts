import type { Actor } from '../sim/Actor';
import type { GoodId, NightPerk, Wares } from './goods';

/**
 * What the goods of the night shift are worth. Pure numbers out of what somebody bought: rules, net and the player's own
 * hands all ask here. Outside the night shift nobody owns wares, so everything is 1 or nothing there.
 */
const level = (w: Wares | undefined, id: GoodId): number => w?.[id] ?? 0;
export const perkLevel = (a: Actor, p: NightPerk): number => level(a.wares, `perk_${p}`);
/** Tier of a gun this player carries or has carried. */
export const tierOf = (a: Actor, gun = a.weapon): number => level(a.gunWares.get(gun), 'overclock');

/** Health: plates in big steps, training in small ones without end. */
export function maxHpOf(a: Actor): number {
  const p = perkLevel(a, 'plates');
  return 100 + (p ? 60 + 40 * p : 0) + 10 * level(a.wares, 'vital');
}
/** Reloading, drawing and aiming. */
export function handSpeed(a: Actor): number {
  const l = perkLevel(a, 'hands');
  return (l ? 1.2 + 0.15 * l : 1) * (1 + 0.05 * level(a.wares, 'reflex'));
}
/** Rate of fire. Overdrive works on whoever has no quicker trigger yet. */
export function fireRate(a: Actor): number {
  const l = perkLevel(a, 'tempo');
  return Math.max(l || a.perks.has('tempo') ? 1.15 + 0.1 * Math.max(1, l) : 1, a.over > 0 ? 1.25 : 1);
}
/** On top of what endurance gives anyway. */
export const paceOf = (a: Actor): number => 1 + 0.05 * Math.max(0, perkLevel(a, 'run') - 1);
export const airJumps = (a: Actor): number => perkLevel(a, 'wings');
/** Metres from which a drop comes along. */
export const reachOf = (a: Actor): number => 1.5 + 2.5 * perkLevel(a, 'magnet');
/** Damage of everything this player does. */
export const powerOf = (a: Actor): number => Math.pow(1.08, level(a.wares, 'power'));
/** Points for everything this player does. */
export const greedOf = (a: Actor): number => Math.pow(1.08, level(a.wares, 'greed'));
/** Share of a magazine that a kill leaves behind. */
export const loot = (a: Actor): number => 0.3 + 0.2 * perkLevel(a, 'scavenger');
export const grenadeCap = (a: Actor): number => 4 + 2 * perkLevel(a, 'grenadier');
export const blastPower = (a: Actor): number => 1 + 0.5 * perkLevel(a, 'grenadier');
