import type { WeaponAttachments, WeaponId } from '../core/types';
import { ATTACHMENTS, partFor, SLOTS, type AttachmentSpec } from './AttachmentDefs';
import { WEAPON_DEFS, type WeaponDef } from './WeaponDefs';

export interface WeaponStats {
  base: WeaponDef;
  attachments: WeaponAttachments;
  damage: number;
  headDamage: number;
  rpm: number;
  adsMs: number;
  reloadSec: number;
  magSize: number;
  recoilV: number;
  recoilH: number;
  hipDeg: number;
  adsDeg: number;
  moveMult: number;
  range: number;
  zoom: number;
  suppressed: boolean;
  laser: boolean;
  flatDamage: boolean;
}

export function computeStats(id: WeaponId, att: WeaponAttachments): WeaponStats {
  const base = WEAPON_DEFS[id];
  const specs = SLOTS.map((s) =>
    partFor((ATTACHMENTS[s] as Record<string, AttachmentSpec>)[att[s]] ?? { id: 'none' }, base.slot === 'secondary')
  );
  const mul = (k: 'recoilV' | 'recoilH' | 'hip' | 'range' | 'move' | 'reload' | 'mag' | 'head' | 'rpm' | 'aim') =>
    specs.reduce((v, s) => v * (s[k] ?? 1), 1);
  return {
    base,
    attachments: att,
    damage: base.damage,
    headDamage: Math.round(base.damage * base.headMult * mul('head')),
    rpm: Math.round(base.rpm * mul('rpm')),
    adsMs: Math.max(30, base.adsMs + specs.reduce((v, s) => v + (s.adsMs ?? 0), 0)),
    reloadSec: base.reloadSec * mul('reload'),
    magSize: Math.max(1, Math.round(base.magSize * mul('mag'))),
    recoilV: base.recoilV * mul('recoilV'),
    recoilH: base.recoilH * mul('recoilH'),
    hipDeg: base.hipDeg * mul('hip'),
    adsDeg: base.adsDeg * mul('aim'),
    moveMult: base.moveMult * mul('move'),
    range: base.range * mul('range'),
    zoom: specs[0].zoom ?? 1.1,
    suppressed: !!WEAPON_DEFS[id].quiet || specs.some((s) => s.suppressed),
    laser: specs.some((s) => s.laser),
    flatDamage: specs.some((s) => s.flatDamage),
  };
}

/**
 * What a tier of overclocking does to the damage. The first three are steps everybody feels, after that every level is
 * worth the same share again, because the horde grows in shares as well.
 */
export const tierMult = (tier: number): number => (tier <= 3 ? 1 + tier * 0.85 : 3.55 * Math.pow(1.35, tier - 3));
/** Magazines grow as well, but never beyond four times their size. */
export const tierMag = (tier: number): number => (tier <= 3 ? 1 + 0.5 * tier : Math.min(4, 2.5 + 0.1 * (tier - 3)));
/** Paint, light and sound know three tiers. */
export const tierShown = (tier: number): number => Math.min(3, tier);
/** A wonder gun gets wider with its tier, its few rounds stay few. */
export const magOf = (s: WeaponStats, tier: number): number =>
  s.base.weaponClass === 'wonder' ? s.magSize : Math.round(s.magSize * tierMag(tier));

export function damageAt(s: WeaponStats, distance: number, head: boolean): number {
  const raw = head ? s.headDamage : s.damage;
  if (s.flatDamage || distance <= s.range) return raw;
  const t = Math.min(1, (distance - s.range) / s.range);
  return Math.max(1, Math.round(raw * (1 - (1 - s.base.minMult) * t)));
}

/** 0..100 for the bars in the armoury. */
export function ratings(s: WeaponStats): Record<'damage' | 'fireRate' | 'range' | 'control' | 'mobility', number> {
  const pct = (v: number, a: number, b: number) => Math.round(Math.max(4, Math.min(100, ((v - a) / (b - a)) * 100)));
  return {
    damage: pct(s.damage * s.base.pellets, 10, 136),
    fireRate: pct(s.rpm, 0, 1000),
    range: pct(Math.sqrt(s.range), 2, 11),
    control: pct(-(s.recoilV * Math.sqrt(s.rpm) + s.recoilH * 8), -0.38, -0.07),
    mobility: pct(s.moveMult * 200 - s.adsMs * 0.75, 85, 190),
  };
}

/** Seconds to kill with body hits only, all shots on target. */
export function timeToKill(s: WeaponStats, distance: number, hp = 100): number {
  const perShot = damageAt(s, distance, false) * s.base.pellets;
  const shots = Math.ceil(hp / perShot);
  const gap = 60 / s.rpm;
  if (s.base.fireMode !== 'burst') return (shots - 1) * gap;
  const bursts = Math.ceil(shots / 3) - 1;
  return (shots - 1 - bursts) * gap + bursts * (gap + BURST_PAUSE);
}
export const BURST_PAUSE = 0.17;
