import type { WeaponAttachments, WeaponId } from '../core/EventBus';

export type WeaponClass = 'ar' | 'smg' | 'shotgun' | 'dmr' | 'sniper';

export interface WeaponBaseDef {
  id: WeaponId;
  slotIndex: number;
  name: string;
  shortName: string;
  categoryLabel: string;
  weaponClass: WeaponClass;
  fireMode: 'auto' | 'semi';
  rpm: number;
  magSize: number;
  reserveMags: number;
  damageBody: number;
  damageHead: number;
  pellets: number;
  adsTimeMs: number;
  reloadTimeSec: number;
  recoilVert: number;
  recoilHoriz: number;
  hipSpreadDeg: number;
  adsSpreadDeg: number;
  moveSpeedMult: number;
  effectiveRange: number;
  penetrationCount: number;
  tanAccent: boolean;
}

export const WEAPON_ORDER: WeaponId[] = ['m4a1', 'mp5', 'ak105', 'm870', 'mk14', 'ax50'];

export const WEAPON_DEFS: Record<WeaponId, WeaponBaseDef> = {
  m4a1: {
    id: 'm4a1',
    slotIndex: 1,
    name: 'M4A1 Tactical',
    shortName: 'M4A1',
    categoryLabel: 'Sturmgewehr',
    weaponClass: 'ar',
    fireMode: 'auto',
    rpm: 800,
    magSize: 30,
    reserveMags: 6,
    damageBody: 26,
    damageHead: 38,
    pellets: 1,
    adsTimeMs: 195,
    reloadTimeSec: 1.9,
    recoilVert: 0.0155,
    recoilHoriz: 0.008,
    hipSpreadDeg: 2.3,
    adsSpreadDeg: 0.14,
    moveSpeedMult: 1.0,
    effectiveRange: 48,
    penetrationCount: 1,
    tanAccent: true,
  },
  mp5: {
    id: 'mp5',
    slotIndex: 2,
    name: 'MP5 Sub',
    shortName: 'MP5',
    categoryLabel: 'Maschinenpistole',
    weaponClass: 'smg',
    fireMode: 'auto',
    rpm: 880,
    magSize: 30,
    reserveMags: 7,
    damageBody: 22,
    damageHead: 32,
    pellets: 1,
    adsTimeMs: 150,
    reloadTimeSec: 1.65,
    recoilVert: 0.0125,
    recoilHoriz: 0.009,
    hipSpreadDeg: 1.5,
    adsSpreadDeg: 0.22,
    moveSpeedMult: 1.06,
    effectiveRange: 30,
    penetrationCount: 1,
    tanAccent: false,
  },
  ak105: {
    id: 'ak105',
    slotIndex: 3,
    name: 'AK-105',
    shortName: 'AK-105',
    categoryLabel: 'Schweres AR',
    weaponClass: 'ar',
    fireMode: 'auto',
    rpm: 600,
    magSize: 30,
    reserveMags: 6,
    damageBody: 36,
    damageHead: 54,
    pellets: 1,
    adsTimeMs: 220,
    reloadTimeSec: 2.1,
    recoilVert: 0.0235,
    recoilHoriz: 0.011,
    hipSpreadDeg: 2.6,
    adsSpreadDeg: 0.16,
    moveSpeedMult: 0.97,
    effectiveRange: 54,
    penetrationCount: 1,
    tanAccent: true,
  },
  m870: {
    id: 'm870',
    slotIndex: 4,
    name: 'M870 Breacher',
    shortName: 'M870',
    categoryLabel: 'Pump-Shotgun',
    weaponClass: 'shotgun',
    fireMode: 'semi',
    rpm: 78,
    magSize: 8,
    reserveMags: 6,
    damageBody: 16,
    damageHead: 22,
    pellets: 8,
    adsTimeMs: 200,
    reloadTimeSec: 2.25,
    recoilVert: 0.055,
    recoilHoriz: 0.014,
    hipSpreadDeg: 5.4,
    adsSpreadDeg: 2.95,
    moveSpeedMult: 1.02,
    effectiveRange: 18,
    penetrationCount: 1,
    tanAccent: false,
  },
  mk14: {
    id: 'mk14',
    slotIndex: 5,
    name: 'MK14 EBR',
    shortName: 'MK14 EBR',
    categoryLabel: 'Präzisions-DMR',
    weaponClass: 'dmr',
    fireMode: 'semi',
    rpm: 340,
    magSize: 15,
    reserveMags: 6,
    damageBody: 52,
    damageHead: 105,
    pellets: 1,
    adsTimeMs: 235,
    reloadTimeSec: 2.05,
    recoilVert: 0.027,
    recoilHoriz: 0.007,
    hipSpreadDeg: 2.8,
    adsSpreadDeg: 0.06,
    moveSpeedMult: 0.96,
    effectiveRange: 76,
    penetrationCount: 2,
    tanAccent: true,
  },
  ax50: {
    id: 'ax50',
    slotIndex: 6,
    name: 'AX-50 Intervention',
    shortName: 'AX-50',
    categoryLabel: 'Sniper',
    weaponClass: 'sniper',
    fireMode: 'semi',
    rpm: 52,
    magSize: 5,
    reserveMags: 7,
    damageBody: 108,
    damageHead: 180,
    pellets: 1,
    adsTimeMs: 285,
    reloadTimeSec: 2.45,
    recoilVert: 0.068,
    recoilHoriz: 0.012,
    hipSpreadDeg: 4.5,
    adsSpreadDeg: 0.015,
    moveSpeedMult: 0.93,
    effectiveRange: 120,
    penetrationCount: 3,
    tanAccent: true,
  },
};

export type PresetKey = 'rush' | 'laser' | 'stealth';

export const GUNSMITH_PRESETS: Record<
  PresetKey,
  { label: string; build: (weaponId: WeaponId) => WeaponAttachments }
> = {
  rush: {
    label: 'Rush / Speed',
    build: (id) => ({
      optic: id === 'ax50' ? 'sniper_scope' : 'reflex',
      muzzle: 'brake',
      barrel: 'cqb',
      underbarrel: 'tac_laser',
      magazine: 'fast_mag',
    }),
  },
  laser: {
    label: 'Laser-Präzision',
    build: (id) => ({
      optic: id === 'ax50' ? 'sniper_scope' : id === 'mk14' ? 'acog' : 'holo',
      muzzle: 'compensator',
      barrel: 'heavy',
      underbarrel: 'commando_grip',
      magazine: 'high_velocity',
    }),
  },
  stealth: {
    label: 'Stealth / Silenced',
    build: (id) => ({
      optic: id === 'ax50' ? 'sniper_scope' : 'reflex',
      muzzle: 'suppressor',
      barrel: id === 'mp5' || id === 'm870' ? 'cqb' : 'standard',
      underbarrel: 'merc_grip',
      magazine: 'ext_mag',
    }),
  },
};
