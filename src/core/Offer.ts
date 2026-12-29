import { goodOf, GOODS, TROPHIES, type Good, type GoodId, type Shelf, type WareId } from '../modes/goods';
import { gunOf, quote } from '../modes/nightMarket';
import { grenadeCap } from '../modes/nightPerks';
import { armourAt } from '../modes/nightWorks';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import { computeStats, tierMult } from '../weapons/Gunsmith';
import { defaultAttachments, WEAPON_ORDER } from '../weapons/WeaponDefs';
import type { WeaponId } from './types';

/** `ok` can be bought now, `poor` costs too much, `full` has no next level, `own` is carried already, `later` comes with a round. */
export type OfferState = 'ok' | 'poor' | 'full' | 'own' | 'later' | 'shut';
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

const each =
  (step: number, base = 0) =>
  (n: number): number =>
    base + step * n;
const grown = (f: number) => (n: number) => Math.round((Math.pow(f, n) - 1) * 100);
/**
 * What a level is worth, in the unit of its text (`gd_` and the id). The rules work with the same numbers, see nightPerks and
 * nightWorks; the tests hold both together. Goods without an entry have no number to show.
 */
export const EFFECT: Partial<Record<GoodId, (level: number, round: number) => number>> = {
  overclock: tierMult,
  mod_fire: each(20),
  mod_frost: each(10, 20),
  mod_shock: each(1, 1),
  mod_blast: each(7, 15),
  perk_plates: each(40, 60),
  perk_hands: each(15, 20),
  perk_tempo: each(10, 15),
  perk_run: each(5, 5),
  perk_leech: each(5),
  perk_magnet: each(2.5, 1.5),
  perk_scavenger: each(20, 30),
  perk_deadeye: each(20),
  perk_hangtime: each(25),
  perk_shove: each(30),
  perk_luck: each(60),
  perk_grenadier: each(2, 4),
  perk_thorns: each(40),
  power: grown(1.08),
  vital: each(10),
  greed: grown(1.06),
  reflex: each(5),
  armour: (_, round) => armourAt(round),
  fence: each(28),
  mender: each(1),
};

/** Damage a second with every shot on target. The one number that makes guns comparable. */
export function gunPower(id: WeaponId): number {
  const s = computeStats(id, defaultAttachments(id));
  return Math.round((s.damage * s.base.pellets * s.rpm) / 60);
}
const POWER = new Map(WEAPON_ORDER.map((id) => [id, gunPower(id)]));

function offer(m: Match, a: Actor, id: WareId): Offer {
  const q = quote(m, a, id);
  const gun = gunOf(id);
  const g: Good | undefined = gun ? undefined : goodOf(id as GoodId);
  const e = EFFECT[id as GoodId];
  const last = g?.max !== undefined && q.level >= g.max;
  const { round } = m.state;
  return {
    id,
    shelf: g?.shelf ?? 'guns',
    level: g?.spent ? 0 : q.level,
    max: g?.max,
    spent: !!g?.spent,
    price: q.price,
    from: g?.from ?? 1,
    state:
      q.why === null
        ? 'ok'
        : q.why === 'points'
          ? 'poor'
          : q.why === 'max'
            ? 'full'
            : q.why === 'owned'
              ? gun
                ? 'own'
                : 'full'
              : q.why === 'early'
                ? 'later'
                : 'shut',
    now: e && q.level > 0 && !g?.spent ? e(q.level, round) : null,
    next: gun ? POWER.get(gun)! : e ? e(last ? q.level : q.level + 1, round) : null,
  };
}
const WARES: WareId[] = [...TROPHIES.map((g) => g.id), ...WEAPON_ORDER.map((id): WareId => `gun_${id}`), ...GOODS.map((g) => g.id)];
/** The whole market as one player sees it, in the order of the shelves. Prices come from the rules themselves. */
export const offers = (m: Match, a: Actor): Offer[] => WARES.map((id) => offer(m, a, id));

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
 * to get up, armour. If nothing can be paid, it is what comes within reach next. `ammo` is what the gun in the hands has
 * left, 0..1.
 */
export function suggest(list: readonly Offer[], a: Actor, ammo: number): Offer[] {
  const score = (o: Offer): number => {
    const id = o.id as GoodId;
    if (id === 'refill') return ammo < 0.35 ? 20 : 0;
    if (id === 'phoenix' && a.phoenix > 0) return 0;
    if (id === 'armour' && a.armour > 0) return 0;
    if (id === 'grenades') return a.grenades < Math.min(2, grenadeCap(a)) ? 3 : 0;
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
