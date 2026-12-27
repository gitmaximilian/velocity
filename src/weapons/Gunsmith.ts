import type { WeaponAttachments, WeaponId } from '../core/EventBus';
import {
  BARREL_ATTACHMENTS,
  MAGAZINE_ATTACHMENTS,
  MUZZLE_ATTACHMENTS,
  OPTIC_ATTACHMENTS,
  UNDERBARREL_ATTACHMENTS,
} from './AttachmentDefs';
import { WEAPON_DEFS, type WeaponBaseDef } from './WeaponDefs';

export interface ComputedWeaponStats {
  base: WeaponBaseDef;
  attachments: WeaponAttachments;
  damageBody: number;
  damageHead: number;
  rpm: number;
  adsTimeMs: number;
  reloadTimeSec: number;
  tacticalReloadTimeSec: number;
  magSize: number;
  recoilVert: number;
  recoilHoriz: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  moveSpeedMult: number;
  effectiveRange: number;
  zoom: number;
  isSuppressed: boolean;
  hasTacLaser: boolean;
  noDropoff: boolean;
  shortTags: string[];
  // Normalized 0..100 UI ratings
  ratingDamage: number;
  ratingFireRate: number;
  ratingControl: number;
  ratingMobility: number;
}

export class Gunsmith {
  static computeStats(weaponId: WeaponId, attachments: WeaponAttachments): ComputedWeaponStats {
    const base = WEAPON_DEFS[weaponId];
    const optic = OPTIC_ATTACHMENTS[attachments.optic];
    const muzzle = MUZZLE_ATTACHMENTS[attachments.muzzle];
    const barrel = BARREL_ATTACHMENTS[attachments.barrel];
    const under = UNDERBARREL_ATTACHMENTS[attachments.underbarrel];
    const mag = MAGAZINE_ATTACHMENTS[attachments.magazine];

    const adsTimeMs = Math.max(
      95,
      Math.round(
        base.adsTimeMs +
          (optic.adsDeltaMs ?? 0) +
          (muzzle.adsDeltaMs ?? 0) +
          (barrel.adsDeltaMs ?? 0) +
          (under.adsDeltaMs ?? 0) +
          (mag.adsDeltaMs ?? 0)
      )
    );

    const recoilVert =
      base.recoilVert *
      (optic.recoilVertMult ?? 1) *
      (muzzle.recoilVertMult ?? 1) *
      (barrel.recoilVertMult ?? 1) *
      (under.recoilVertMult ?? 1);

    const recoilHoriz =
      base.recoilHoriz *
      (muzzle.recoilHorizMult ?? 1) *
      (barrel.recoilHorizMult ?? 1) *
      (under.recoilHorizMult ?? 1);

    const hipSpreadDeg = base.hipSpreadDeg * (under.hipSpreadMult ?? 1);
    const moveSpeedMult =
      base.moveSpeedMult * (barrel.moveSpeedMult ?? 1) * (mag.moveSpeedMult ?? 1);
    const effectiveRange =
      base.effectiveRange * (muzzle.rangeMult ?? 1) * (barrel.rangeMult ?? 1);
    const reloadTimeSec = Math.max(0.85, base.reloadTimeSec * (mag.reloadTimeMult ?? 1));
    const tacticalReloadTimeSec = reloadTimeSec * 0.75;
    const magSize = Math.round(base.magSize * (mag.magSizeMult ?? 1));

    const headBonus = 1 + (mag.headshotMultBonus ?? 0);
    const damageHead = Math.round(base.damageHead * headBonus);

    const tags: string[] = [];
    if (attachments.optic !== 'iron') tags.push(optic.shortTag);
    if (attachments.muzzle !== 'none') tags.push(muzzle.shortTag);
    if (attachments.barrel !== 'standard') tags.push(barrel.shortTag);
    if (attachments.underbarrel !== 'none') tags.push(under.shortTag);
    if (attachments.magazine !== 'standard') tags.push(mag.shortTag);

    const rawDamageScore =
      base.pellets > 1 ? Math.min(100, base.damageBody * base.pellets * 0.78) : Math.min(100, base.damageBody * 0.92 + (damageHead - base.damageBody) * 0.25);
    const ratingFireRate = Math.min(100, Math.round((base.rpm / 920) * 100));
    const ratingControl = Math.max(
      12,
      Math.min(100, Math.round(100 - (recoilVert * 1450 + recoilHoriz * 950)))
    );
    const ratingMobility = Math.max(
      20,
      Math.min(100, Math.round((moveSpeedMult - 0.8) * 260 + (320 - adsTimeMs) * 0.16))
    );

    return {
      base,
      attachments,
      damageBody: base.damageBody,
      damageHead,
      rpm: base.rpm,
      adsTimeMs,
      reloadTimeSec,
      tacticalReloadTimeSec,
      magSize,
      recoilVert,
      recoilHoriz,
      hipSpreadDeg,
      adsSpreadDeg: base.adsSpreadDeg,
      moveSpeedMult,
      effectiveRange,
      zoom: optic.zoom ?? 1.08,
      isSuppressed: Boolean(muzzle.suppressed),
      hasTacLaser: Boolean(under.tacLaser),
      noDropoff: Boolean(mag.noDropoff),
      shortTags: tags,
      ratingDamage: Math.round(rawDamageScore),
      ratingFireRate,
      ratingControl,
      ratingMobility,
    };
  }
}
