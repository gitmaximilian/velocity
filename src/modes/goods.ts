import type { StreakId, WeaponId } from '../core/types';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';

/**
 * Everything the market of the night shift sells. Prices grow with every level, and what has no `max` can be bought forever:
 * the horde grows without end, so the players have to be able to as well.
 */
/** `trophies` is no tab: they cannot be bought, only chosen. */
export type Shelf = 'guns' | 'ammo' | 'perks' | 'training' | 'gear' | 'base' | 'trophies';
export const SHELVES: readonly Exclude<Shelf, 'trophies'>[] = ['guns', 'ammo', 'perks', 'training', 'gear', 'base'];

export type NightPerk =
  | 'plates'
  | 'hands'
  | 'tempo'
  | 'run'
  | 'leech'
  | 'magnet'
  | 'luck'
  | 'deadeye'
  | 'hangtime'
  | 'shove'
  | 'scavenger'
  | 'grenadier'
  | 'wings'
  | 'thorns';
export type TrophyId = 'momentum' | 'fever' | 'domino' | 'razor' | 'brink' | 'far' | 'storm' | 'hunter';
export type AmmoMod = 'fire' | 'frost' | 'shock' | 'blast';
/** A gun over the counter goes by `gun_` and its id. */
export type WareId = GoodId | `gun_${WeaponId}`;
export type Wares = Partial<Record<GoodId, number>>;
export type GoodId =
  | 'overclock'
  | 'refill'
  | `mod_${AmmoMod}`
  | `perk_${NightPerk}`
  | 'power'
  | 'vital'
  | 'greed'
  | 'reflex'
  | 'phoenix'
  | 'armour'
  | 'grenades'
  | 'mines'
  | `call_${StreakId}`
  | 'gates'
  | 'fence'
  | 'mender'
  | 'sentry'
  | `trophy_${TrophyId}`;

export interface Good {
  id: GoodId;
  shelf: Shelf;
  /** Points for the first level. */
  cost: number;
  /** Factor from one level to the next. */
  grow: number;
  /** Highest level. Without one it never ends. */
  max?: number;
  /** Belongs to the gun in the hands, not to the player. */
  gun?: true;
  /** Shared by the whole team: one pays, all have it. */
  team?: true;
  /** Used up at once, the level only counts how often it was bought and drives the price. */
  spent?: true;
  /** First round in which the market has it. */
  from?: number;
}

const perk = (id: NightPerk, cost: number, max: number, from?: number): Good => ({
  id: `perk_${id}`,
  shelf: 'perks',
  cost,
  grow: 1.9,
  max,
  from,
});
const mod = (id: AmmoMod, cost: number, from?: number): Good => ({
  id: `mod_${id}`,
  shelf: 'ammo',
  cost,
  grow: 1.8,
  max: 5,
  gun: true,
  from,
});
const call = (id: StreakId, cost: number, from: number): Good => ({ id: `call_${id}`, shelf: 'gear', cost, grow: 1.25, spent: true, from });

export const GOODS: readonly Good[] = [
  { id: 'overclock', shelf: 'ammo', cost: 3000, grow: 2, gun: true },
  // Its level is the tier of the gun: better guns eat better ammunition
  { id: 'refill', shelf: 'ammo', cost: 500, grow: 1.3, gun: true, spent: true },
  mod('fire', 3500),
  mod('frost', 3500),
  mod('shock', 4500, 5),
  mod('blast', 6000, 8),

  perk('plates', 2500, 5),
  perk('hands', 1500, 3),
  perk('tempo', 2000, 3),
  perk('run', 1500, 3),
  perk('leech', 2500, 3),
  perk('deadeye', 2500, 5),
  perk('magnet', 1500, 3),
  perk('scavenger', 2000, 3),
  perk('hangtime', 2500, 5, 3),
  perk('shove', 2000, 3, 3),
  perk('luck', 3000, 3, 5),
  perk('grenadier', 2500, 3, 5),
  perk('thorns', 3000, 3, 7),
  perk('wings', 5000, 1, 7),

  { id: 'power', shelf: 'training', cost: 2000, grow: 1.2 },
  { id: 'vital', shelf: 'training', cost: 1500, grow: 1.2 },
  { id: 'greed', shelf: 'training', cost: 2000, grow: 1.25 },
  { id: 'reflex', shelf: 'training', cost: 1500, grow: 1.3, max: 10 },

  { id: 'phoenix', shelf: 'gear', cost: 2500, grow: 1.6, spent: true },
  { id: 'armour', shelf: 'gear', cost: 800, grow: 1.05, spent: true },
  { id: 'grenades', shelf: 'gear', cost: 400, grow: 1, spent: true },
  { id: 'mines', shelf: 'gear', cost: 900, grow: 1.05, spent: true, from: 3 },

  call('radar', 1200, 1),
  call('sentry', 2500, 3),
  call('airstrike', 3000, 5),
  call('wingman', 4000, 7),
  call('overdrive', 4000, 7),
  call('gunship', 9000, 10),

  { id: 'gates', shelf: 'base', cost: 3000, grow: 1, max: 1, team: true },
  { id: 'fence', shelf: 'base', cost: 2500, grow: 1.7, max: 5, team: true },
  { id: 'mender', shelf: 'base', cost: 2500, grow: 1.7, max: 3, team: true, from: 4 },
  { id: 'sentry', shelf: 'base', cost: 5000, grow: 1.5, team: true, from: 6 },
];

const trophy = (id: TrophyId): Good => ({ id: `trophy_${id}`, shelf: 'trophies', cost: 0, grow: 1, max: 1 });
/** One of three after every boss, see nightTrophies. */
export const TROPHIES: readonly Good[] = (['momentum', 'fever', 'domino', 'razor', 'brink', 'far', 'storm', 'hunter'] as const).map(trophy);

const BY_ID = new Map([...GOODS, ...TROPHIES].map((g) => [g.id, g]));
export const goodOf = (id: GoodId): Good | undefined => BY_ID.get(id);
/** Price of the next level, rounded to something that reads well. */
export function goodPrice(g: Good, level: number): number {
  const p = g.cost * Math.pow(g.grow, level);
  const step = p < 2000 ? 50 : p < 20_000 ? 100 : Math.pow(10, Math.floor(Math.log10(p)) - 2);
  return Math.round(p / step) * step;
}
/** What a new gun costs over the counter. The box is cheaper, but it chooses. */
export function gunPrice(id: WeaponId): number {
  return id === 'nightjar' ? 25_000 : WEAPON_DEFS[id].slot === 'secondary' ? 900 : 2200;
}
/** Points that no longer fit are shortened: 12.4k, 3.1M, 1.2e15. */
export function shortPoints(n: number): string {
  if (n < 100_000) return String(Math.floor(n));
  if (n >= 1e15) return n.toExponential(1).replace('+', '');
  const u = ['', 'k', 'M', 'B', 'T'];
  const i = Math.min(4, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, i);
  return `${v < 100 ? (Math.floor(v * 10) / 10).toFixed(1) : Math.floor(v)}${u[i]}`;
}
