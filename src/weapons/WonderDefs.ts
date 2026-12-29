import type { WonderId } from '../core/types';
import type { WeaponDef } from './WeaponDefs';

const COMMON = {
  weaponClass: 'wonder',
  slot: 'primary',
  headMult: 1,
  pellets: 1,
  pattern: [0, 0.2, -0.2, 0.1],
  adsDeg: 0.05,
  range: 60,
  minMult: 1,
  penetration: 1,
  muzzleVelocity: 100,
} as const;

/**
 * The five guns that only the box hands out. `damage` is one bite of what they do, grows with the tier like that of any gun and
 * decides against bosses. Everybody else loses a share of the own health, see `POWER`: that keeps them good in every round.
 */
export const WONDER_DEFS: Record<WonderId, WeaponDef> = {
  undertow: {
    ...COMMON,
    id: 'undertow',
    name: 'W-1 Undertow',
    fireMode: 'semi',
    rpm: 110,
    magSize: 3,
    reserveMags: 4,
    damage: 580,
    adsMs: 75,
    reloadSec: 2.3,
    recoilV: 0.03,
    recoilH: 0.004,
    hipDeg: 1.2,
    moveMult: 0.98,
    inertia: 0.6,
    accent: 0x1fb6a6,
  },
  tramline: {
    ...COMMON,
    id: 'tramline',
    name: 'W-2 Tramline',
    fireMode: 'semi',
    rpm: 240,
    magSize: 6,
    reserveMags: 3,
    damage: 440,
    adsMs: 70,
    reloadSec: 2.2,
    recoilV: 0.016,
    recoilH: 0.003,
    hipDeg: 0.6,
    moveMult: 1,
    inertia: 0.5,
    accent: 0xe2452f,
  },
  firstfrost: {
    ...COMMON,
    id: 'firstfrost',
    // No line break and no split between the two words
    name: 'W-3 First\u00a0Frost',
    fireMode: 'auto',
    rpm: 600,
    magSize: 60,
    reserveMags: 3,
    damage: 250,
    adsMs: 70,
    reloadSec: 2.1,
    recoilV: 0.0012,
    recoilH: 0.0008,
    hipDeg: 0.8,
    moveMult: 1,
    inertia: 0.45,
    accent: 0x8fd4f2,
  },
  pinball: {
    ...COMMON,
    id: 'pinball',
    name: 'W-4 Pinball',
    fireMode: 'semi',
    rpm: 130,
    magSize: 4,
    reserveMags: 4,
    damage: 430,
    adsMs: 65,
    reloadSec: 1.9,
    recoilV: 0.024,
    recoilH: 0.004,
    hipDeg: 1,
    moveMult: 1.02,
    inertia: 0.4,
    accent: 0xe0398b,
  },
  encore: {
    ...COMMON,
    id: 'encore',
    name: 'W-5 Encore',
    fireMode: 'semi',
    rpm: 200,
    magSize: 10,
    reserveMags: 3,
    damage: 620,
    adsMs: 65,
    reloadSec: 2,
    recoilV: 0.018,
    recoilH: 0.004,
    hipDeg: 0.8,
    moveMult: 1.02,
    inertia: 0.35,
    accent: 0xe8a72c,
  },
};
export const WONDER_IDS = Object.keys(WONDER_DEFS) as WonderId[];
export const isWonder = (id: string): id is WonderId => Object.hasOwn(WONDER_DEFS, id);

/** Share of the health of a zombie that one bite takes, and of a boss: that one is small, so no boss falls to it alone. */
export const POWER: Record<WonderId, { share: number; boss: number }> = {
  undertow: { share: 0.4, boss: 0.008 },
  tramline: { share: 0.5, boss: 0.004 },
  firstfrost: { share: 0.5, boss: 0.003 },
  pinball: { share: 0.8, boss: 0.004 },
  encore: { share: 0.6, boss: 0.012 },
};
/** Overclocking makes the effect wider and longer: up to a third with the first three tiers, then slowly to four fifths. */
export const wider = (tier: number): number => 1 + 0.11 * Math.min(3, tier) + 0.03 * Math.min(16, Math.max(0, tier - 3));

export const WHIRL = { r: 6.5, time: 4, every: 0.25, gather: 0.45, pull: 11, crush: 2.6, throw: 26 };
export const WIRE = { time: 12, far: 34, high: 1.15, touch: 1.1, arc: 3.4, arcs: 4, every: 0.2, most: 3, post: 30 };
export const GLASS = { far: 24, wide: 0.75, hop: 3, links: 2, time: 4, splinter: 3.4, cold: 0.55, crack: 0.25, run: 4.5, touch: 1.25 };
export const BALL = { speed: 36, reach: 11, hits: 16, grow: 1.12, top: 2, swing: 0.12, back: 24, lies: 4, catch: 1.5, walls: 4 };
export const ECHO = { time: 5, hz: 10, far: 30, near: 0.75, wide: 0.1, bend: 0.4, share: 0.35 };
