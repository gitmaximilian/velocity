import type { BowId } from '../core/types';
import type { WeaponDef } from './WeaponDefs';

/** The three places of the bow. Each belongs to one owl. */
export type Place = 'grip' | 'limbs' | 'tip';
export type Grip = 'volley' | 'longdraw' | 'runner';
export type Limbs = 'skip' | 'homecoming' | 'flock';
export type Tip = 'gust' | 'toll' | 'briar';
export type PartId = Grip | Limbs | Tip;
/** What an owl was fed with most. */
export type Prey = 'fast' | 'heavy' | 'elite';
export interface Bow {
  grip: Grip;
  limbs: Limbs;
  tip: Tip;
  /** All three feathers are on it. */
  full?: boolean;
}
/** What each feather asks for: the five small bells at once, kills off the ground, and five of them with one shot. */
export const FEATHERS = ['chimes', 'air', 'sweep'] as const;
export type Feather = (typeof FEATHERS)[number];
export const TRIAL: Record<Feather, number> = { chimes: 1, air: 15, sweep: 3 };
/** How many one shot has to take, and how long a small bell sounds. */
export const SWEEP = 5;
export const CHIME = { time: 30, r: 0.75 };
/** What every bite of a bow with all feathers is worth more. */
export const FULL_POWER = 1.3;
export type Trials = [number, number, number];
/** Has somebody all three feathers? */
export const plumed = (t: Trials): boolean => FEATHERS.every((f, i) => t[i] >= TRIAL[f]);

export const PLACES = ['grip', 'limbs', 'tip'] as const;
export const PREY = ['fast', 'heavy', 'elite'] as const;
export const PARTS: { readonly [K in Place]: Readonly<Record<Prey, Bow[K]>> } = {
  grip: { fast: 'volley', heavy: 'longdraw', elite: 'runner' },
  limbs: { fast: 'skip', heavy: 'homecoming', elite: 'flock' },
  tip: { fast: 'gust', heavy: 'toll', elite: 'briar' },
};
const listOf = <K extends Place>(k: K): Bow[K][] => PREY.map((p) => PARTS[k][p]);
/** All twenty-seven. */
export const BOWS: readonly Bow[] = listOf('grip').flatMap((grip) =>
  listOf('limbs').flatMap((limbs) => listOf('tip').map((tip) => ({ grip, limbs, tip })))
);
export const FIRST_BOW: Bow = BOWS[0];
export const bowKey = (b: Bow): string => `${b.grip}-${b.limbs}-${b.tip}${b.full ? '-full' : ''}`;
/** A bow as one small number, for the net. */
export const bowIndex = (b: Bow): number =>
  BOWS.findIndex((x) => x.grip === b.grip && x.limbs === b.limbs && x.tip === b.tip) + (b.full ? BOWS.length : 0);
export const bowAt = (i: number): Bow => BOWS[i] ?? (BOWS[i - BOWS.length] ? { ...BOWS[i - BOWS.length], full: true } : FIRST_BOW);
/** Parts that may be real, whatever they come from. Anything unknown is left out. */
export function cleanParts(raw: unknown): Partial<Bow> {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Partial<Record<Place, PartId>> = {};
  for (const k of PLACES) {
    const v = Object.hasOwn(r, k) ? listOf(k).find((x) => x === r[k]) : undefined;
    if (v) out[k] = v;
  }
  return out as Partial<Bow>;
}
export const complete = (b: Partial<Bow> | null | undefined): b is Bow => !!b && PLACES.every((k) => b[k]);
export const placeOf = (p: PartId): Place => PLACES.find((k) => (listOf(k) as PartId[]).includes(p))!;

/** Put together at the foot of the tower and nowhere else. In no list of guns: ask `isBow`. */
export const BOW_DEF: WeaponDef = {
  id: 'nocturne',
  name: 'N-1 Nocturne',
  weaponClass: 'wonder',
  slot: 'primary',
  fireMode: 'semi',
  rpm: 220,
  // The quiver. There is nothing to reload, kills fill it
  magSize: 16,
  reserveMags: 0,
  damage: 420,
  headMult: 1,
  pellets: 1,
  adsMs: 60,
  reloadSec: 1,
  recoilV: 0.006,
  recoilH: 0.001,
  pattern: [0, 0.2, -0.2, 0.1],
  hipDeg: 0.35,
  adsDeg: 0.04,
  // As fast as the knife
  moveMult: 1.2,
  range: 90,
  minMult: 1,
  penetration: 1,
  muzzleVelocity: 100,
  inertia: 0.2,
  accent: 0xc8143c,
  quiet: true,
};
export const isBow = (id: string): id is BowId => id === 'nocturne';

/** Seconds to a full draw. `Runner` is that slow only for whoever stands still. */
export const DRAW: Record<Grip, number> = { volley: 0.34, longdraw: 0.6, runner: 0.55 };
/** A Runner is fully drawn at this speed, and a run needs so many seconds for it. */
export const RUN = { full: 6.2, least: 2, time: 0.36 };
/** The least one lets go. A short click still draws up to here. */
export const SNAP = 0.3;
/** Seconds until the next arrow lies on the string. */
export const NOCK = 0.16;
/** What a draw is worth, 0.3 to 1. */
export const pullOf = (draw: number): number => 0.3 + 0.7 * Math.min(1, Math.max(0, draw)) ** 1.5;

/** How many arrows, what each weighs, how fast it flies, and through how many it goes at full draw. */
export const GRIP: Record<Grip, { n: number; weight: number; speed: number; through: number; fan: number }> = {
  volley: { n: 3, weight: 0.5, speed: 62, through: 2, fan: 0.055 },
  longdraw: { n: 1, weight: 2, speed: 88, through: 99, fan: 0 },
  runner: { n: 1, weight: 1.15, speed: 72, through: 3, fan: 0 },
};
export const FLIGHT = { drop: 5, life: 2.2, far: 70, wide: 0.55 };
export const SKIP = { most: 3, reach: 16, keep: 0.8 };
/** On the way back it also takes those a Gust has lifted, up to `high` above it. */
export const HOME = { far: 26, wide: 1.5, high: 2.8, speed: 58 };
export const FLOCK = { near: 7, high: 4.2, n: 6, volley: 3, reach: 9, speed: 34, weight: 0.45, light: 0.66 };

export const GUST = { r: 3.4, up: 7.4, rest: 0.95, first: 0.95, land: 0.55, fall: 0.8, own: 3.2, lift: 10.5 };
export const TOLL = { r: 4.4, rings: 5, every: 0.3, first: 0.12, each: 0.08, most: 10, merge: 1.6 };
export const BRIAR = { r: 5, most: 8, time: 3.6, every: 0.45, root: 1.2, thorn: 0.5, back: 1 };

/** Share of the health of a zombie that one bite takes, and of a boss. */
export const BOW_POWER = { share: 0.5, boss: 0.005 };
