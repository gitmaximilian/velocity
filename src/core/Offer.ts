import { GOODS, goodPrice, gunPrice, type Good, type GoodId, type Shelf, type WareId, type Wares } from '../modes/goods';
import { computeStats } from '../weapons/Gunsmith';
import { defaultAttachments, WEAPON_ORDER } from '../weapons/WeaponDefs';
import type { WeaponId } from './types';

/** Everything about a player that decides what the market shows. */
export interface Buyer {
  points: number;
  round: number;
  /** Own goods, those of the gun in the hands, and those of the team. */
  wares: Wares;
  gun: Wares;
  team: Wares;
  weapon: WeaponId;
  guns: readonly WeaponId[];
  /** Part of every price that is taken off, from the workshop. */
  rebate: number;
  /** Ammunition left for the gun in the hands, 0..1. */
  ammo: number;
  /** Kits and armour that are still there. */
  kits: number;
  armour: number;
}
/** `ok` can be bought now, `poor` costs too much, `full` has no next level, `own` is carried already, `later` comes with a round. */
export type OfferState = 'ok' | 'poor' | 'full' | 'own' | 'later';
export interface Offer {
  id: WareId;
  shelf: Shelf;
  level: number;
  max?: number;
  /** A level that says nothing, because the thing is used up at once. */
  spent: boolean;
  price: number;
  state: OfferState;
  from: number;
  /** Numbers for the text: what it does now, and with the next level. */
  now: number | null;
  next: number | null;
}

const line =
  (first: number, step: number) =>
  (level: number): number =>
    first + step * (level - 1);
/** What a level is worth, in the unit of its text (`gd_` and the id). Goods without an entry have no number to show. */
export const EFFECT: Partial<Record<GoodId, (level: number) => number>> = {
  overclock: (n) => 1 + 0.85 * n,
  mod_fire: line(20, 20),
  mod_frost: line(20, 10),
  mod_shock: line(1, 1),
  mod_blast: line(10, 5),
  perk_plates: (n) => 100 + 50 * n,
  perk_hands: line(20, 15),
  perk_tempo: line(10, 7),
  perk_run: line(4, 4),
  perk_leech: line(3, 3),
  perk_magnet: line(5, 4),
  perk_scavenger: line(10, 10),
  perk_deadeye: line(20, 20),
  perk_hangtime: line(25, 25),
  perk_shove: line(80, 80),
  perk_luck: line(25, 25),
  perk_grenadier: line(1, 1),
  perk_thorns: line(60, 60),
  power: line(8, 8),
  vital: line(10, 10),
  greed: line(10, 10),
  reflex: line(5, 5),
  armour: () => 100,
  fence: line(40, 40),
  mender: (n) => 12 - 3 * n,
  sentry: line(1, 1),
};

/** A discount keeps prices round. */
export const priced = (price: number, rebate: number): number =>
  rebate > 0 ? Math.max(50, Math.round((price * (1 - rebate)) / 50) * 50) : price;
export const levelIn = (g: Good, b: Pick<Buyer, 'wares' | 'gun' | 'team'>): number =>
  (g.team ? b.team[g.id] : g.gun ? b.gun[g.id] : b.wares[g.id]) ?? 0;

function good(g: Good, b: Buyer): Offer {
  const level = levelIn(g, b);
  const price = priced(goodPrice(g, level), b.rebate);
  const from = g.from ?? 1;
  const e = EFFECT[g.id];
  const full = g.max !== undefined && level >= g.max;
  return {
    id: g.id,
    shelf: g.shelf,
    level,
    max: g.max,
    spent: !!g.spent,
    price,
    from,
    state: full ? 'full' : b.round < from ? 'later' : b.points < price ? 'poor' : 'ok',
    now: e && level > 0 && !g.spent ? e(level) : null,
    next: e ? e(full ? level : level + 1) : null,
  };
}
/** Damage a second with every shot on target. The one number that makes guns comparable. */
export function gunPower(id: WeaponId): number {
  const s = computeStats(id, defaultAttachments(id));
  return Math.round((s.damage * s.base.pellets * s.rpm) / 60);
}
function gun(id: WeaponId, b: Buyer): Offer {
  const price = priced(gunPrice(id), b.rebate);
  return {
    id: `gun_${id}`,
    shelf: 'guns',
    level: 0,
    spent: false,
    price,
    from: 1,
    state: b.guns.includes(id) ? 'own' : b.points < price ? 'poor' : 'ok',
    now: null,
    next: gunPower(id),
  };
}
/** The whole market as one player sees it, in the order of the shelves. */
export const offers = (b: Buyer): Offer[] => [...WEAPON_ORDER.map((id) => gun(id, b)), ...GOODS.map((g) => good(g, b))];

/** How useful one level is, roughly. Goods with endless levels stay useful, everything else fades with each level. */
const WORTH: Partial<Record<GoodId, number>> = {
  overclock: 10,
  perk_plates: 9,
  perk_hands: 5,
  perk_tempo: 7,
  perk_leech: 6,
  perk_deadeye: 5,
  perk_scavenger: 4,
  mod_fire: 5,
  mod_shock: 5,
  mod_blast: 5,
  mod_frost: 3,
  power: 5,
  vital: 4,
  greed: 4,
  phoenix: 8,
  armour: 4,
  gates: 2,
  fence: 2,
  sentry: 3,
};
/**
 * Up to three things that help most right now, never two from one shelf. What is missing comes first: ammunition, a kit
 * to get up, armour. If nothing can be paid, it is what comes within reach next.
 */
export function suggest(list: readonly Offer[], b: Buyer): Offer[] {
  const score = (o: Offer): number => {
    const id = o.id as GoodId;
    if (id === 'refill') return b.ammo < 0.35 ? 20 : 0;
    if (id === 'phoenix' && b.kits > 0) return 0;
    if (id === 'armour' && b.armour > 0) return 0;
    const w = WORTH[id] ?? 0;
    // Levels cost more than they add, so the first ones are the best buy
    return o.max === undefined ? w / (1 + o.level * 0.12) : w / (1 + o.level * 0.5);
  };
  const open = list.filter((o) => (o.state === 'ok' || o.state === 'poor') && score(o) > 0);
  const can = open.filter((o) => o.state === 'ok').sort((x, y) => score(y) - score(x));
  const near = open.filter((o) => o.state === 'poor').sort((x, y) => x.price - y.price);
  const out: Offer[] = [];
  for (const o of [...can, ...near]) if (out.length < 3 && !out.some((x) => x.shelf === o.shelf)) out.push(o);
  return out;
}
