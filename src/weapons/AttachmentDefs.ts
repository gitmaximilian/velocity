import type { BarrelId, MagazineId, MuzzleId, OpticId, UnderbarrelId } from '../core/EventBus';

export interface AttachmentSpec<T extends string> {
  id: T;
  name: string;
  shortTag: string;
  summary: string;
  adsDeltaMs?: number;
  zoom?: number;
  recoilVertMult?: number;
  recoilHorizMult?: number;
  hipSpreadMult?: number;
  rangeMult?: number;
  moveSpeedMult?: number;
  reloadTimeMult?: number;
  magSizeMult?: number;
  headshotMultBonus?: number;
  noDropoff?: boolean;
  suppressed?: boolean;
  tacLaser?: boolean;
}

export const OPTIC_ATTACHMENTS: Record<OpticId, AttachmentSpec<OpticId>> = {
  iron: {
    id: 'iron',
    name: 'Kimme & Korn',
    shortTag: 'IRON',
    summary: 'Schnellstes ADS, freies Sichtfeld',
    zoom: 1.08,
    adsDeltaMs: 0,
  },
  reflex: {
    id: 'reflex',
    name: 'Reflex-Rotpunkt',
    shortTag: '1.2x RED',
    summary: '1.2x Zoom, präziser Leuchtpunkt',
    zoom: 1.2,
    adsDeltaMs: 8,
  },
  holo: {
    id: 'holo',
    name: 'Holo-Visier',
    shortTag: '1.35x HOLO',
    summary: '1.35x Zoom, Ring-Absehen',
    zoom: 1.35,
    adsDeltaMs: 14,
  },
  acog: {
    id: 'acog',
    name: 'VLK ACOG 2.5x',
    shortTag: '2.5x VLK',
    summary: '2.5x Mitteldistanz-Optik',
    zoom: 2.5,
    adsDeltaMs: 20,
    recoilVertMult: 0.94,
  },
  sniper_scope: {
    id: 'sniper_scope',
    name: 'Sniper-Optik 5.5x',
    shortTag: '5.5x SCOPE',
    summary: '5.5x Zielfernrohr mit Fadenkreuz',
    zoom: 5.5,
    adsDeltaMs: 45,
  },
};

export const MUZZLE_ATTACHMENTS: Record<MuzzleId, AttachmentSpec<MuzzleId>> = {
  none: {
    id: 'none',
    name: 'Standard-Mündung',
    shortTag: 'STD',
    summary: 'Ohne Aufsatz',
  },
  suppressor: {
    id: 'suppressor',
    name: 'Monolith-Schalldämpfer',
    shortTag: 'SILENCED',
    summary: 'Leise, kein Blitz, +12% Reichweite',
    suppressed: true,
    rangeMult: 1.12,
    adsDeltaMs: 18,
  },
  compensator: {
    id: 'compensator',
    name: 'Kompensator',
    shortTag: 'COMP',
    summary: '-25% vertikaler Rückstoß',
    recoilVertMult: 0.75,
    adsDeltaMs: 10,
  },
  brake: {
    id: 'brake',
    name: 'Mündungsbremse',
    shortTag: 'BRAKE',
    summary: '-20% horizontaler Kick',
    recoilHorizMult: 0.8,
    adsDeltaMs: 8,
  },
};

export const BARREL_ATTACHMENTS: Record<BarrelId, AttachmentSpec<BarrelId>> = {
  standard: {
    id: 'standard',
    name: 'Standard-Lauf',
    shortTag: 'STD',
    summary: 'Ausgewogenes Handling',
  },
  cqb: {
    id: 'cqb',
    name: 'CQB-Kurzlauf',
    shortTag: 'CQB',
    summary: '-35 ms ADS, +8% Bewegungstempo',
    adsDeltaMs: -35,
    moveSpeedMult: 1.08,
    recoilVertMult: 1.12,
    rangeMult: 0.88,
  },
  heavy: {
    id: 'heavy',
    name: 'Präzisionslauf',
    shortTag: 'HEAVY',
    summary: '+25% Reichweite, -20% Rückstoß',
    rangeMult: 1.25,
    recoilVertMult: 0.8,
    recoilHorizMult: 0.86,
    moveSpeedMult: 0.96,
    adsDeltaMs: 22,
  },
};

export const UNDERBARREL_ATTACHMENTS: Record<UnderbarrelId, AttachmentSpec<UnderbarrelId>> = {
  none: {
    id: 'none',
    name: 'Ohne Unterlauf',
    shortTag: 'NONE',
    summary: 'Kein Gewichtszuwachs',
  },
  tac_laser: {
    id: 'tac_laser',
    name: 'Grüner Tac-Laser',
    shortTag: 'LASER',
    summary: 'Grüner ADS-Laser, -30 ms ADS',
    tacLaser: true,
    adsDeltaMs: -30,
    hipSpreadMult: 0.88,
  },
  commando_grip: {
    id: 'commando_grip',
    name: 'Kommando-Griff',
    shortTag: 'COMMANDO',
    summary: '-18% Horizontal-Rückstoß & Sway',
    recoilHorizMult: 0.82,
    recoilVertMult: 0.94,
    adsDeltaMs: 6,
  },
  merc_grip: {
    id: 'merc_grip',
    name: 'Söldner-Griff',
    shortTag: 'MERC',
    summary: '-30% Hüft-/Slide-Streuung',
    hipSpreadMult: 0.7,
    recoilVertMult: 0.9,
    adsDeltaMs: 12,
  },
};

export const MAGAZINE_ATTACHMENTS: Record<MagazineId, AttachmentSpec<MagazineId>> = {
  standard: {
    id: 'standard',
    name: 'Standard-Magazin',
    shortTag: 'STD',
    summary: 'Werksmagazin',
  },
  fast_mag: {
    id: 'fast_mag',
    name: 'Fast-Mag',
    shortTag: 'FAST',
    summary: '-35% Nachladezeit',
    reloadTimeMult: 0.65,
  },
  ext_mag: {
    id: 'ext_mag',
    name: 'Erweitertes Magazin',
    shortTag: 'EXT +50%',
    summary: '+50% Kapazität, +15 ms ADS',
    magSizeMult: 1.5,
    adsDeltaMs: 15,
    moveSpeedMult: 0.98,
  },
  high_velocity: {
    id: 'high_velocity',
    name: 'HV-Munition',
    shortTag: 'HV-AP',
    summary: '+15% Kopftreffer, kein Distanzverlust',
    headshotMultBonus: 0.15,
    noDropoff: true,
  },
};

export const SLOT_LABELS = {
  optic: 'Visier',
  muzzle: 'Mündung',
  barrel: 'Lauf',
  underbarrel: 'Unterlauf',
  magazine: 'Magazin',
} as const;
