import { GOODS } from '../modes/goods';
import type { HeadStart } from '../modes/nightMarket';

/**
 * What stays after a night shift: scrap, and the workshop it is spent in. Only plain data and pure functions,
 * so the menu, the rules and the host of a room all work with the same numbers.
 */
export const BRANCHES = ['purse', 'perk', 'gun', 'rebate', 'pause', 'contract', 'luck', 'craft'] as const;
export type Branch = (typeof BRANCHES)[number];
/** Levels a player owns. A branch without an entry has none. */
export type Shop = Partial<Record<Branch, number>>;

interface BranchDef {
  /** Scrap for the first level. */
  cost: number;
  /** Factor from one level to the next. */
  grow: number;
  /** Highest level. Only the last branch has none. */
  max?: number;
  /** What one level adds, in the unit of `NightStart`. */
  step: number;
}
export const BRANCH: Record<Branch, BranchDef> = {
  purse: { cost: 30, grow: 1.25, max: 20, step: 250 },
  perk: { cost: 150, grow: 2.4, max: 3, step: 1 },
  gun: { cost: 200, grow: 2.6, max: 3, step: 1 },
  rebate: { cost: 60, grow: 1.4, max: 10, step: 0.02 },
  pause: { cost: 50, grow: 1.5, max: 5, step: 3 },
  contract: { cost: 400, grow: 1, max: 1, step: 1 },
  luck: { cost: 70, grow: 1.55, max: 4, step: 1 },
  craft: { cost: 80, grow: 1.12, step: 0.02 },
};
/** Nobody gets this far by playing. It keeps numbers from others within reason. */
const TOP = 500;

/** How a run begins. The rules read this and nothing else of the workshop. */
export interface NightStart {
  points: number;
  /** Perks for free, picked by chance. */
  perks: number;
  /** Tier of the first gun. */
  tier: number;
  /** Part of every price that is taken off, 0..0.2. */
  rebate: number;
  /** Seconds added to every break. */
  pause: number;
  /** Contracts in each round. */
  contracts: number;
  /** Levels that make a contract more likely, see `contractFor`. */
  luck: number;
  /** Factor for all points earned. */
  bonus: number;
}
export const START_POINTS = 500;

/** Keeps what is valid, for stored data and for what others bring into a room. */
export function cleanShop(raw: unknown): Shop {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Shop = {};
  for (const b of BRANCHES) {
    const v = r[b];
    const n = typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.floor(v), BRANCH[b].max ?? TOP) : 0;
    if (n > 0) out[b] = n;
  }
  return out;
}
export function startOf(raw: Shop | undefined): NightStart {
  const s = cleanShop(raw);
  const v = (b: Branch) => (s[b] ?? 0) * BRANCH[b].step;
  return {
    points: START_POINTS + v('purse'),
    perks: v('perk'),
    tier: v('gun'),
    rebate: v('rebate'),
    pause: v('pause'),
    contracts: 1 + v('contract'),
    luck: v('luck'),
    bonus: 1 + v('craft'),
  };
}

/** The same in the words of the rules. `pick` chooses one of `n`, so a match can use its own dice. */
export function headOf(raw: Shop | undefined, pick: (n: number) => number): HeadStart {
  const s = startOf(raw);
  // Only perks that anybody can buy from the first round on
  const pool = GOODS.filter((g) => g.shelf === 'perks' && (g.from ?? 1) <= 3).map((g) => g.id);
  const wares: HeadStart['wares'] = {};
  for (let i = 0; i < s.perks; i++) wares[pool.splice(pick(pool.length), 1)[0]] = 1;
  return {
    points: s.points - START_POINTS,
    wares,
    tier: s.tier,
    cheaper: s.rebate,
    rest: s.pause,
    luck: s.luck,
    second: s.contracts > 1,
  };
}

/** Scrap for the next level, or null when the branch is complete. */
export function branchPrice(b: Branch, level: number): number | null {
  const d = BRANCH[b];
  if (level >= (d.max ?? TOP)) return null;
  return Math.round((d.cost * Math.pow(d.grow, level)) / 5) * 5;
}
/** Buys one level, or returns null when that is not possible. */
export function buyBranch(scrap: number, shop: Shop, b: Branch): { scrap: number; shop: Shop } | null {
  const level = shop[b] ?? 0;
  const cost = branchPrice(b, level);
  if (cost === null || scrap < cost) return null;
  return { scrap: scrap - cost, shop: { ...shop, [b]: level + 1 } };
}

/** What a run has achieved so far. Saved with it, so nothing is lost and nothing is paid twice. */
export interface Tally {
  /** Rounds survived. */
  rounds: number;
  bosses: number;
  contracts: number;
  shifts: number;
}
export const noTally = (): Tally => ({ rounds: 0, bosses: 0, contracts: 0, shifts: 0 });
export const PAY = { round: 4, boss: 25, contract: 15, shift: 80 } as const;
export type PayPart = 'rounds' | 'bosses' | 'contracts' | 'shifts';

/** Scrap of a run, split into where it comes from. Later rounds are worth more: round n pays 4 + n. */
export function scrapOf(t: Tally): { total: number; parts: [PayPart, number][] } {
  const { rounds: n } = t;
  const all: [PayPart, number][] = [
    ['rounds', n * PAY.round + (n * (n + 1)) / 2],
    ['bosses', t.bosses * PAY.boss],
    ['contracts', t.contracts * PAY.contract],
    // The second shift pays twice as much as the first, and so on
    ['shifts', (PAY.shift * t.shifts * (t.shifts + 1)) / 2],
  ];
  const parts = all.filter(([, v]) => v > 0);
  return { total: parts.reduce((s, [, v]) => s + v, 0), parts };
}
