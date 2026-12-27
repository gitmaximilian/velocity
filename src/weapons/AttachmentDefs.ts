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
}

type Slot = keyof WeaponAttachments;
export const ATTACHMENTS: { [K in Slot]: Record<WeaponAttachments[K], AttachmentSpec> } = {
  optic: {
    iron: { id: 'iron', zoom: 1.1, adsMs: -12 },
    reflex: { id: 'reflex', zoom: 1.2 },
    holo: { id: 'holo', zoom: 1.4, adsMs: 14 },
    mid: { id: 'mid', zoom: 2.6, adsMs: 34, recoilV: 0.95 },
    scope: { id: 'scope', zoom: 5.5, adsMs: 60, move: 0.98 },
  },
  muzzle: {
    none: { id: 'none' },
    suppressor: { id: 'suppressor', suppressed: true, adsMs: 22, range: 0.88 },
    compensator: { id: 'compensator', recoilV: 0.8, adsMs: 14 },
    brake: { id: 'brake', recoilH: 0.7, adsMs: 8, recoilV: 1.04 },
  },
  barrel: {
    standard: { id: 'standard' },
    short: { id: 'short', adsMs: -28, move: 1.04, range: 0.78, recoilV: 1.1 },
    heavy: { id: 'heavy', range: 1.3, recoilV: 0.86, adsMs: 26, move: 0.95 },
  },
  underbarrel: {
    none: { id: 'none' },
    laser: { id: 'laser', laser: true, adsMs: -24, hip: 0.82 },
    angled: { id: 'angled', recoilH: 0.8, adsMs: -6, hip: 1.12 },
    vertical: { id: 'vertical', recoilV: 0.88, hip: 0.8, adsMs: 12 },
  },
  magazine: {
    standard: { id: 'standard' },
    fast: { id: 'fast', reload: 0.72, mag: 0.85 },
    extended: { id: 'extended', mag: 1.4, reload: 1.14, move: 0.97, adsMs: 12 },
    velocity: { id: 'velocity', flatDamage: true, head: 1.08, mag: 0.8 },
  },
};
export const SLOTS: Slot[] = ['optic', 'muzzle', 'barrel', 'underbarrel', 'magazine'];
