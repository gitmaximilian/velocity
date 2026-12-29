import { clamp, Rng } from '../core/Rng';
import type { WeaponId, WonderId } from '../core/types';
import type { ZombieStationKind } from '../maps/MapTypes';
import type { BossKind, Trait, ZombieKind } from '../sim/Actor';
import type { ContractKey, ContractState, QuestState } from '../sim/events';
import { healthAt } from '../sim/Horde';
import { PRIMARY_IDS } from '../weapons/WeaponDefs';
import { isWonder, WONDER_IDS } from '../weapons/WonderDefs';
import { goodOf, goodPrice, type WareId } from './goods';

/** The numbers of the night shift: nothing in here knows a match, so everything can be asked for any round. */

// ---- machines and the box --------------------------------------------------------

/** What a machine sells. The box is no shelf good: it is cheaper, but it chooses. */
export const wareAt = (kind: ZombieStationKind): WareId | null =>
  kind === 'arsenal' ? null : kind === 'ammo' ? 'refill' : (kind as WareId);
export const BOX_COST = 950;
/** What a machine asks for, given how often one has it already: the tier of the gun, or the level of the perk. */
export function priceOf(kind: ZombieStationKind, level: number): number {
  const g = goodOf(wareAt(kind) as 'overclock');
  return g ? goodPrice(g, Math.min(level, (g.max ?? Infinity) - 1)) : BOX_COST;
}
/** Everything the weapon box may hand out, and the paint each one wears in this match: fixed by the seed, so it can be built ahead. */
export const BOX_GUNS: WeaponId[] = [...PRIMARY_IDS, 'baron'];
export const BOX_SKINS = 5;
export function boxSkin(seed: number, id: WeaponId): number {
  return 1 + new Rng(seed * 31 + BOX_GUNS.indexOf(id) * 7919 + 1).int(BOX_SKINS);
}
/** Seconds the box rolls, and seconds the gun then waits. */
export const BOX_ROLL = 2.8;
export const BOX_WAIT = 9;
/** A wonder gun keeps everybody waiting a little longer. */
export const WONDER_ROLL = 5;
export const rollOf = (id: WeaponId): number => (isWonder(id) ? WONDER_ROLL : BOX_ROLL);
export const WONDER_FROM = 5;
/** Chance of a wonder gun: 4 %, more with every roll since the last one and with each level of the lucky charm. */
export const wonderChance = (round: number, dry: number, luck: number): number =>
  round < WONDER_FROM ? 0 : Math.min(0.3, 0.04 + 0.006 * dry + 0.01 * luck);
/** Those nobody holds. There is one of each: whoever swaps his for another gun gives it back to the box. */
export const wondersLeft = (held: Iterable<string>): WonderId[] => {
  const gone = new Set(held);
  return WONDER_IDS.filter((id) => !gone.has(id));
};
export const USE_RANGE = 2.1;
/** During a round the market is open this close to a machine. */
export const MARKET_RANGE = 4;

// ---- rounds ----------------------------------------------------------------------

/** Seconds between two rounds, and what is left of them once everybody wants to go on. */
export const PAUSE = 25;
export const HASTE = 1.5;
/** From the start of a round to its first zombie. */
export const LEAD_IN = 1.6;
/** Seconds between two kills that still count as one chain. */
export const CHAIN = 3.5;
/** Rounds of a shift at least: its boss is the one of the fifth. */
export const SHIFT = 5;

export const RULES = [
  'fog',
  'sprint',
  'headhunter',
  'volatile',
  'bounty',
  'fragile',
  'swarm',
  'glass',
  'acrobat',
  'bleak',
  'scarce',
  'elite',
] as const;
export type RuleKey = (typeof RULES)[number];
/** The first rounds only know the old ones. */
const EARLY = 6;
/** Never together: they lift each other, or make a round nobody enjoys. */
const APART: [RuleKey, RuleKey][] = [
  ['swarm', 'fragile'],
  ['swarm', 'sprint'],
  ['glass', 'bleak'],
  ['headhunter', 'acrobat'],
  ['headhunter', 'fog'],
];

export type Special = 'boss' | 'rush' | undefined;
export const specialOf = (round: number): Special => (round % 5 === 4 ? 'rush' : round % 5 === 0 ? 'boss' : undefined);

/** One rule from round 3, two from 20, three from 40. A boss or a rush is a rule of its own. */
export function rulesFor(round: number, rng: Rng, before: readonly string[] = []): RuleKey[] {
  const special = specialOf(round);
  const n = (round >= 40 ? 3 : round >= 20 ? 2 : round >= 3 ? 1 : 0) - (special ? 1 : 0);
  const out: RuleKey[] = [];
  const pool = RULES.filter(
    (r, i) => (round >= EARLY + 1 || i < EARLY) && !before.includes(r) && !(special === 'rush' && (r === 'sprint' || r === 'swarm'))
  );
  while (out.length < n && pool.length) {
    const r = pool.splice(rng.int(pool.length), 1)[0];
    if (!APART.some(([a, b]) => (a === r && out.includes(b)) || (b === r && out.includes(a)))) out.push(r);
  }
  // Fog is something to see, and whoever only looks at the first rule has to find it
  return out.sort((a, b) => Number(b === 'fog') - Number(a === 'fog'));
}

/** How much faster than in round 1 the horde walks. It grows slowly and stops at a fifth. */
export const hordePace = (round: number, rules?: string | readonly string[]): number =>
  (1 + Math.min(0.2, (round - 1) * 0.0125)) * (rules?.includes('sprint') ? 1.15 : 1);

/** How many come. More people, more of them, but there is an end to it: a round must not take ten minutes. */
export function countFor(round: number, people: number): number {
  const n = (5 + round * 2.6 + round * round * 0.09) * (0.65 + 0.35 * people);
  return Math.round(Math.min(n, 64 + 16 * people));
}
/** How many of them are on their feet at once. */
export const aliveCap = (round: number, people: number): number => Math.min(28, 10 + round * 2 + people * 2);

export interface Lineup {
  /** In this order they come. */
  kinds: ZombieKind[];
  special: Special;
  rules: RuleKey[];
  /** One entry for every boss in `kinds`. */
  bosses: { boss: BossKind; traits: Trait[] }[];
}
/** Everybody of a round. `before` are the rules of the last one, so that no rule comes twice in a row. */
export function lineup(round: number, people: number, rng: Rng, before: readonly string[] = []): Lineup {
  const special = specialOf(round);
  const rules = rulesFor(round, rng, before);
  const count = Math.round(countFor(round, people) * (rules.includes('swarm') ? 1.5 : 1));
  let kinds: ZombieKind[] = Array.from({ length: count }, () => {
    const r = rng.next();
    if (round >= 7 && r < Math.min(0.13, 0.05 + round * 0.004)) return 'brute';
    if (round >= 4 && r < 0.17) return 'spitter';
    if (round >= 6 && r < 0.27) return 'bomber';
    if (round >= 9 && r < 0.3) return 'screamer';
    if (round >= 11 && r < 0.36) return 'leaper';
    if (round >= 13 && r < 0.41) return 'shield';
    return r < clamp((round - 1) * 0.09, 0, 0.75) + 0.2 ? 'runner' : 'walker';
  });
  if (special === 'rush') kinds = kinds.map(() => 'runner');
  const bosses: Lineup['bosses'] = [];
  if (special === 'boss') {
    // The boss is the round, the others keep you moving
    kinds.length = Math.ceil(count * 0.65);
    bosses.push(...bossesOf(round, rng));
    bosses.forEach((_, i) => kinds.splice(3 + i * 12, 0, 'boss'));
  }
  return { kinds, special, rules, bosses };
}
/** Four bosses take turns. From round 25 they have a trait, from 30 two come at once. */
export function bossesOf(round: number, rng: Rng): Lineup['bosses'] {
  const turn = Math.max(0, Math.floor(round / 5) - 1);
  return Array.from({ length: round >= 30 ? 2 : 1 }, (_, i) => ({
    boss: ((turn + i) % 4) as BossKind,
    traits: round >= 25 ? [rng.pick(['armoured', 'burning', 'frozen', 'warden', 'healer'] as const)] : [],
  }));
}
const TRAITS: readonly Trait[] = ['armoured', 'burning', 'frozen', 'split', 'warden', 'healer'];
/** From round 8 one in twenty is an elite, later up to one in three. From 25 some have two traits. */
export const eliteShare = (round: number, rules: readonly string[] = []): number =>
  round < 8 ? 0 : Math.min(0.34, 0.05 + (round - 8) * 0.009) * (rules.includes('elite') ? 2 : 1);
export function traitsOf(kind: ZombieKind, round: number, rng: Rng, rules: readonly string[] = []): Trait[] {
  if (kind === 'boss' || rng.next() >= eliteShare(round, rules)) return [];
  const pool = TRAITS.filter((t) => t !== 'split' || (kind !== 'bomber' && kind !== 'brute'));
  const first = rng.pick(pool);
  if (round < 25 || rng.next() > 0.35) return [first];
  // Fire and ice do not live together
  const cold: Trait[] = ['burning', 'frozen'];
  const rest = pool.filter((t) => t !== first && !(cold.includes(t) && cold.includes(first)));
  return [first, rng.pick(rest)];
}

/** Hits of the horde, next to those of the first five rounds. It grows in even steps, like the health one can train. */
export const harmAt = (round: number): number => 1 + 0.09 * Math.max(0, round - 5);
/** Grenades, machines and scorestreaks grow with the horde, otherwise nobody would need them after round 10. */
export const toolPower = (round: number): number => Math.max(1, healthAt(round) / healthAt(6));
/** Points for everything, after so many shifts: 15 % more for every time the team stayed. */
export const payAt = (shift: number): number => Math.pow(1.15, shift);
export const clearBonus = (round: number, shift: number): number => Math.round((100 + round * 25) * payAt(shift));

// ---- jobs ------------------------------------------------------------------------

export interface Job {
  key: Exclude<QuestState['key'], 'done'>;
  /** Index of the zone it happens in, or of the owl. */
  zone: number;
}
/** The jobs of a shift. The same seed gives the same jobs, so nobody has to remember them. */
export function jobsOf(seed: number, shift: number, zones: number, owls = 0): Job[] {
  const rng = new Rng(seed * 613 + shift * 7907 + 5);
  const mixed = (n: number): number[] => {
    const l = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };
  const out: Job[] = [];
  if (owls && !shift) {
    // Where owls sit, the first one is about them: feed all of them, and put the bow together
    for (const n of mixed(owls)) out.push({ key: 'owl', zone: n });
    out.push({ key: 'bow', zone: 0 });
    if (zones) out.push({ key: 'hold', zone: zones > 1 ? 1 : 0 });
  } else if (zones && !shift) {
    // The first one teaches: all the fuses, then hold the middle
    for (const zone of mixed(zones)) out.push({ key: 'fuse', zone });
    out.push({ key: 'hold', zone: zones > 1 ? 1 : 0 });
  } else if (zones) {
    const kinds: Job['key'][] = ['hold', 'charge', rng.pick(['fuse', 'charge'] as const), rng.pick(['fuse', 'hold'] as const)];
    const at = mixed(zones);
    mixed(kinds.length).forEach((k, i) => out.push({ key: kinds[k], zone: at[i % zones] }));
  }
  out.push({ key: 'boss', zone: 0 }, { key: 'extract', zone: 0 });
  return out;
}
export const fuseTime = (shift: number): number => Math.min(8, 4 + shift * 0.75);
export const holdTime = (shift: number): number => Math.min(80, 45 + shift * 5);
export const chargeNeed = (shift: number, people: number): number => Math.round(Math.min(40, 10 + shift * 4) * (0.6 + 0.4 * people));
export const EXTRACT_TIME = 20;
/** Metres around a job that count. */
export const JOB_RANGE = 4.2;
export const CHARGE_RANGE = 9;
export const jobPay = (shift: number): number => Math.round((750 * payAt(shift)) / 50) * 50;

// ---- contracts --------------------------------------------------------------------

const CONTRACTS: readonly ContractKey[] = ['heads', 'untouched', 'air', 'slide', 'zone', 'fast', 'knife', 'chain'];
/** An extra job for one round, or none. `count` is how many zombies come. */
export function contractFor(
  round: number,
  shift: number,
  people: number,
  count: number,
  zones: number,
  rng: Rng,
  luck = 0
): ContractState | undefined {
  if (round < 2 || rng.next() > 0.5 + luck * 0.12) return undefined;
  const boss = specialOf(round) === 'boss';
  const key = rng.pick(
    CONTRACTS.filter((k) => (k !== 'zone' || zones > 0) && !(boss && (k === 'fast' || k === 'untouched' || k === 'chain')))
  );
  const share = (part: number, max: number) => Math.max(2, Math.round(Math.min(max * (0.7 + 0.3 * people), count * part)));
  const need: Record<ContractKey, number> = {
    heads: share(0.35, 25),
    untouched: 1,
    air: share(0.2, 12),
    slide: share(0.14, 8),
    zone: share(0.4, 30),
    fast: Math.round(40 + (count * 1.2) / (0.7 + 0.3 * people)),
    knife: share(0.15, 9),
    chain: share(0.3, 14),
  };
  const prize = Math.round(((500 + round * 60) * payAt(shift)) / 50) * 50;
  return { key, k: 0, need: need[key], prize, ...(key === 'zone' ? { zone: rng.int(zones) } : {}) };
}
