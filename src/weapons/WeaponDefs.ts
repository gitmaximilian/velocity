import type { WeaponAttachments, WeaponId } from '../core/types';

export type WeaponClass = 'ar' | 'smg' | 'shotgun' | 'dmr' | 'sniper' | 'lmg' | 'pistol';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  weaponClass: WeaponClass;
  slot: 'primary' | 'secondary';
  fireMode: 'auto' | 'semi' | 'burst';
  rpm: number;
  magSize: number;
  reserveMags: number;
  damage: number;
  headMult: number;
  pellets: number;
  adsMs: number;
  /** Seconds from an empty magazine. */
  reloadSec: number;
  /** Radians per shot. */
  recoilV: number;
  recoilH: number;
  /** Learnable sideways path in -1..1; the last half repeats while the trigger is held. */
  pattern: readonly number[];
  hipDeg: number;
  adsDeg: number;
  moveMult: number;
  /** Full damage up to here, then a linear drop to `minMult` at twice the range. */
  range: number;
  minMult: number;
  penetration: number;
  muzzleVelocity: number;
  /** Turns the view model follows late: 0 light, 1 heavy. */
  inertia: number;
  accent: number;
}

const AR = [0, 0.1, -0.2, -0.5, -0.7, -0.4, 0.1, 0.6, 0.9, 0.7, 0.2, -0.3];
const SMG = [0.2, 0.5, 0.3, -0.4, -0.9, -0.5, 0.3, 0.9, 0.4, -0.3];
const HEAVY = [0, 0.4, 0.8, 0.9, 0.5, -0.2, -0.8, -1, -0.5, 0.3];
const FLAT = [0.2, -0.2, 0.3, -0.3];

/** One table for all balance values. `npm run ttk` prints the time to kill for each row. */
export const WEAPON_DEFS: Record<WeaponId, WeaponDef> = {
  kestrel: { id: 'kestrel', name: 'KR-5 Kestrel', weaponClass: 'ar', slot: 'primary', fireMode: 'auto', rpm: 780, magSize: 30, reserveMags: 6, damage: 26, headMult: 1.5, pellets: 1, adsMs: 205, reloadSec: 2.1, recoilV: 0.0118, recoilH: 0.006, pattern: AR, hipDeg: 2.4, adsDeg: 0.1, moveMult: 1, range: 42, minMult: 0.72, penetration: 1, muzzleVelocity: 720, inertia: 0.4, accent: 0xd8ccb0 },
  hammer: { id: 'hammer', name: 'HM-62 Hammer', weaponClass: 'ar', slot: 'primary', fireMode: 'auto', rpm: 590, magSize: 30, reserveMags: 6, damage: 36, headMult: 1.5, pellets: 1, adsMs: 235, reloadSec: 2.45, recoilV: 0.0185, recoilH: 0.0095, pattern: HEAVY, hipDeg: 2.8, adsDeg: 0.13, moveMult: 0.96, range: 50, minMult: 0.75, penetration: 2, muzzleVelocity: 700, inertia: 0.6, accent: 0x7b4a2c },
  triton: { id: 'triton', name: 'BT-3 Triton', weaponClass: 'ar', slot: 'primary', fireMode: 'burst', rpm: 980, magSize: 27, reserveMags: 6, damage: 32, headMult: 1.45, pellets: 1, adsMs: 215, reloadSec: 2.15, recoilV: 0.0105, recoilH: 0.004, pattern: [0, 0.4, -0.4], hipDeg: 2.7, adsDeg: 0.07, moveMult: 0.98, range: 55, minMult: 0.78, penetration: 1, muzzleVelocity: 760, inertia: 0.45, accent: 0x3f5d73 },
  wasp: { id: 'wasp', name: 'WS-9 Wasp', weaponClass: 'smg', slot: 'primary', fireMode: 'auto', rpm: 940, magSize: 32, reserveMags: 7, damage: 21, headMult: 1.4, pellets: 1, adsMs: 150, reloadSec: 1.8, recoilV: 0.0092, recoilH: 0.0075, pattern: SMG, hipDeg: 1.5, adsDeg: 0.24, moveMult: 1.07, range: 17, minMult: 0.6, penetration: 1, muzzleVelocity: 420, inertia: 0.15, accent: 0x23272d },
  vesper: { id: 'vesper', name: 'VS-45 Vesper', weaponClass: 'smg', slot: 'primary', fireMode: 'auto', rpm: 640, magSize: 25, reserveMags: 7, damage: 31, headMult: 1.4, pellets: 1, adsMs: 165, reloadSec: 1.95, recoilV: 0.0125, recoilH: 0.005, pattern: FLAT, hipDeg: 1.8, adsDeg: 0.2, moveMult: 1.04, range: 23, minMult: 0.62, penetration: 1, muzzleVelocity: 380, inertia: 0.22, accent: 0x5c6a52 },
  breaker: { id: 'breaker', name: 'BR-12 Breaker', weaponClass: 'shotgun', slot: 'primary', fireMode: 'semi', rpm: 74, magSize: 7, reserveMags: 5, damage: 17, headMult: 1.25, pellets: 8, adsMs: 205, reloadSec: 2.6, recoilV: 0.05, recoilH: 0.012, pattern: FLAT, hipDeg: 4.4, adsDeg: 2.7, moveMult: 1.02, range: 9, minMult: 0.25, penetration: 1, muzzleVelocity: 400, inertia: 0.45, accent: 0x6b3f26 },
  rook: { id: 'rook', name: 'AS-20 Rook', weaponClass: 'shotgun', slot: 'primary', fireMode: 'auto', rpm: 250, magSize: 10, reserveMags: 5, damage: 9, headMult: 1.2, pellets: 8, adsMs: 235, reloadSec: 2.7, recoilV: 0.03, recoilH: 0.014, pattern: HEAVY, hipDeg: 5.4, adsDeg: 3.6, moveMult: 0.98, range: 8, minMult: 0.25, penetration: 1, muzzleVelocity: 400, inertia: 0.6, accent: 0x394048 },
  mule: { id: 'mule', name: 'LM-8 Mule', weaponClass: 'lmg', slot: 'primary', fireMode: 'auto', rpm: 680, magSize: 75, reserveMags: 3, damage: 30, headMult: 1.4, pellets: 1, adsMs: 330, reloadSec: 4.3, recoilV: 0.0135, recoilH: 0.008, pattern: AR, hipDeg: 4.2, adsDeg: 0.17, moveMult: 0.88, range: 55, minMult: 0.78, penetration: 2, muzzleVelocity: 740, inertia: 1, accent: 0x4b5140 },
  pike: { id: 'pike', name: 'PX-7 Pike', weaponClass: 'dmr', slot: 'primary', fireMode: 'semi', rpm: 300, magSize: 15, reserveMags: 6, damage: 54, headMult: 1.9, pellets: 1, adsMs: 245, reloadSec: 2.3, recoilV: 0.024, recoilH: 0.006, pattern: FLAT, hipDeg: 3.2, adsDeg: 0.04, moveMult: 0.95, range: 75, minMult: 0.85, penetration: 2, muzzleVelocity: 850, inertia: 0.6, accent: 0xb59f78 },
  condor: { id: 'condor', name: 'LR-50 Condor', weaponClass: 'sniper', slot: 'primary', fireMode: 'semi', rpm: 48, magSize: 5, reserveMags: 6, damage: 112, headMult: 1.8, pellets: 1, adsMs: 330, reloadSec: 3, recoilV: 0.062, recoilH: 0.01, pattern: FLAT, hipDeg: 6.5, adsDeg: 0.01, moveMult: 0.9, range: 200, minMult: 1, penetration: 3, muzzleVelocity: 900, inertia: 0.9, accent: 0x55604c },
  finch: { id: 'finch', name: 'P-18 Finch', weaponClass: 'pistol', slot: 'secondary', fireMode: 'semi', rpm: 420, magSize: 15, reserveMags: 6, damage: 28, headMult: 1.5, pellets: 1, adsMs: 115, reloadSec: 1.45, recoilV: 0.0135, recoilH: 0.005, pattern: FLAT, hipDeg: 1.7, adsDeg: 0.22, moveMult: 1.1, range: 16, minMult: 0.6, penetration: 1, muzzleVelocity: 360, inertia: 0.05, accent: 0x20242a },
  raven: { id: 'raven', name: 'RV-6 Raven', weaponClass: 'pistol', slot: 'secondary', fireMode: 'semi', rpm: 170, magSize: 6, reserveMags: 6, damage: 58, headMult: 1.75, pellets: 1, adsMs: 160, reloadSec: 2.3, recoilV: 0.042, recoilH: 0.008, pattern: FLAT, hipDeg: 2.4, adsDeg: 0.12, moveMult: 1.08, range: 28, minMult: 0.65, penetration: 2, muzzleVelocity: 430, inertia: 0.15, accent: 0xaab0b8 },
};

export const WEAPON_ORDER: WeaponId[] = ['kestrel', 'hammer', 'triton', 'wasp', 'vesper', 'breaker', 'rook', 'mule', 'pike', 'condor', 'finch', 'raven'];
export const PRIMARY_IDS = WEAPON_ORDER.filter((id) => WEAPON_DEFS[id].slot === 'primary');
export const SECONDARY_IDS = WEAPON_ORDER.filter((id) => WEAPON_DEFS[id].slot === 'secondary');
/** Order for the gun ladder: easy to demanding, sidearms last. */
export const LADDER: WeaponId[] = ['wasp', 'kestrel', 'vesper', 'hammer', 'rook', 'triton', 'mule', 'breaker', 'pike', 'finch', 'raven', 'condor'];

export type PresetKey = 'rush' | 'precision' | 'quiet';
export function buildPreset(key: PresetKey, id: WeaponId): WeaponAttachments {
  const c = WEAPON_DEFS[id].weaponClass;
  const far = c === 'sniper' ? 'scope' : c === 'dmr' ? 'mid' : null;
  if (key === 'rush') return { optic: far ?? 'reflex', muzzle: 'brake', barrel: 'short', underbarrel: 'laser', magazine: 'fast' };
  if (key === 'precision') return { optic: far ?? 'holo', muzzle: 'compensator', barrel: 'heavy', underbarrel: 'angled', magazine: 'velocity' };
  return { optic: far ?? 'reflex', muzzle: 'suppressor', barrel: 'standard', underbarrel: 'vertical', magazine: 'extended' };
}
export function defaultAttachments(id: WeaponId): WeaponAttachments {
  const c = WEAPON_DEFS[id].weaponClass;
  return {
    optic: c === 'sniper' ? 'scope' : c === 'dmr' ? 'mid' : c === 'shotgun' || c === 'pistol' ? 'iron' : 'reflex',
    muzzle: 'none', barrel: 'standard', underbarrel: 'none', magazine: 'standard',
  };
}
