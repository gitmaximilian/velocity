import type { WeaponAttachments } from '../core/types';

/** Every part has a gain and a price. Multipliers unless the name says Ms. */
export interface AttachmentSpec {
  id: string;
  zoom?: number;
  adsMs?: number;
  recoilV?: number;
  recoilH?: number;
  hip?: number;
  range?: number;
  move?: number;
  reload?: number;
  mag?: number;
  head?: number;
  flatDamage?: boolean;
  suppressed?: boolean;
  laser?: boolean;
  rpm?: number;
  /** Aimed spread. */
  aim?: number;
  /** Sidearms gain more from a part, so that a build can carry a whole match. */
  sidearm?: Omit<AttachmentSpec, 'id' | 'sidearm'>;
}

type Slot = keyof WeaponAttachments;
export const ATTACHMENTS: { [K in Slot]: Record<WeaponAttachments[K], AttachmentSpec> } = {
  optic: {
    iron: { id: 'iron', zoom: 1.1, adsMs: -12 },
    // Smallest sight there is: no magnification at all, the whole view stays free
    lv: { id: 'lv', zoom: 1, adsMs: -8, move: 1.01 },
    reflex: { id: 'reflex', zoom: 1.2 },
    holo: { id: 'holo', zoom: 1.4, adsMs: 14, recoilV: 0.95 },
    mid: { id: 'mid', zoom: 2.6, adsMs: 34, recoilV: 0.9 },
    // Warm bodies glow, smoke is no cover any more
    thermal: { id: 'thermal', zoom: 3, adsMs: 52, move: 0.97 },
    scope: { id: 'scope', zoom: 5.5, adsMs: 60, move: 0.98 },
  },
  muzzle: {
    none: { id: 'none' },
    suppressor: { id: 'suppressor', suppressed: true, adsMs: 16, range: 0.88, sidearm: { adsMs: 6, range: 0.95 } },
    compensator: { id: 'compensator', recoilV: 0.68, adsMs: 14, sidearm: { recoilV: 0.55, adsMs: 8 } },
    brake: { id: 'brake', recoilH: 0.55, adsMs: 8, recoilV: 1.05 },
  },
  barrel: {
    standard: { id: 'standard' },
    short: { id: 'short', adsMs: -36, move: 1.05, range: 0.75, recoilV: 1.1, sidearm: { adsMs: -26, move: 1.07 } },
    heavy: { id: 'heavy', range: 1.45, recoilV: 0.8, adsMs: 28, move: 0.95, sidearm: { range: 2.1, recoilV: 0.75, adsMs: 16, move: 0.98 } },
  },
  underbarrel: {
    none: { id: 'none' },
    laser: { id: 'laser', laser: true, adsMs: -28, hip: 0.62, sidearm: { hip: 0.5, adsMs: -18 } },
    angled: { id: 'angled', recoilH: 0.7, adsMs: -14, hip: 1.12 },
    vertical: { id: 'vertical', recoilV: 0.76, hip: 0.8, adsMs: 14 },
  },
  magazine: {
    standard: { id: 'standard' },
    fast: { id: 'fast', reload: 0.62, mag: 0.85 },
    extended: { id: 'extended', mag: 1.5, reload: 1.14, move: 0.97, adsMs: 12, sidearm: { mag: 1.8, reload: 1.08, move: 0.99, adsMs: 6 } },
    velocity: { id: 'velocity', flatDamage: true, head: 1.1, mag: 0.8 },
  },
  trigger: {
    standard: { id: 'standard' },
    light: { id: 'light', rpm: 1.1, recoilV: 1.14, sidearm: { rpm: 1.28, recoilV: 1.12 } },
    steady: { id: 'steady', aim: 0.55, recoilV: 0.86, recoilH: 0.86, rpm: 0.94 },
  },
};
/** The part as it works on this kind of gun. */
export const partFor = (s: AttachmentSpec, sidearm: boolean): AttachmentSpec => (sidearm && s.sidearm ? { ...s, ...s.sidearm } : s);
/** Sights that are looked through instead of over. */
export const MAGNIFIED: ReadonlySet<string> = new Set(['mid', 'thermal', 'scope']);
export const SLOTS: Slot[] = ['optic', 'muzzle', 'barrel', 'underbarrel', 'magazine', 'trigger'];
