import type { MapId, WeaponAttachments, WeaponId } from './EventBus';

export interface UserSettings {
  playerName: string;
  sensitivity: number;
  adsSensitivity: number;
  fov: number;
  adsZoomEnabled: boolean;
  volume: number;
  autoTacSprint: boolean;
  cameraTilt: number;
  tutorialCompleted?: boolean;
}

export type WeaponLoadouts = Record<WeaponId, WeaponAttachments>;

export interface MapRecord {
  mpBestKills: number;
  zombiesBestRound: number;
  parcoursBestSec: number | null;
}

export type PersonalRecords = Record<MapId, MapRecord>;

const SETTINGS_KEY = 'mv_alpine_settings_v2';
const LOADOUTS_KEY = 'mv_alpine_loadouts_v1';
const RECORDS_KEY = 'mv_alpine_records_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  playerName: 'ALPINE-01',
  sensitivity: 1.0,
  adsSensitivity: 0.72,
  fov: 100,
  adsZoomEnabled: false,
  volume: 0.65,
  autoTacSprint: true,
  cameraTilt: 1.0,
  tutorialCompleted: false,
};

export const DEFAULT_LOADOUTS: WeaponLoadouts = {
  m4a1: {
    optic: 'reflex',
    muzzle: 'compensator',
    barrel: 'standard',
    underbarrel: 'tac_laser',
    magazine: 'fast_mag',
  },
  mp5: {
    optic: 'reflex',
    muzzle: 'suppressor',
    barrel: 'cqb',
    underbarrel: 'merc_grip',
    magazine: 'ext_mag',
  },
  ak105: {
    optic: 'holo',
    muzzle: 'compensator',
    barrel: 'standard',
    underbarrel: 'commando_grip',
    magazine: 'high_velocity',
  },
  m870: {
    optic: 'iron',
    muzzle: 'brake',
    barrel: 'cqb',
    underbarrel: 'merc_grip',
    magazine: 'fast_mag',
  },
  mk14: {
    optic: 'acog',
    muzzle: 'suppressor',
    barrel: 'heavy',
    underbarrel: 'commando_grip',
    magazine: 'high_velocity',
  },
  ax50: {
    optic: 'sniper_scope',
    muzzle: 'none',
    barrel: 'cqb',
    underbarrel: 'tac_laser',
    magazine: 'fast_mag',
  },
};

const DEFAULT_RECORDS: PersonalRecords = {
  shoot_house: { mpBestKills: 0, zombiesBestRound: 0, parcoursBestSec: null },
  highrise: { mpBestKills: 0, zombiesBestRound: 0, parcoursBestSec: null },
  cargo_docks: { mpBestKills: 0, zombiesBestRound: 0, parcoursBestSec: null },
  gemeindebau: { mpBestKills: 0, zombiesBestRound: 0, parcoursBestSec: null },
  academy: { mpBestKills: 0, zombiesBestRound: 0, parcoursBestSec: null },
};

export class Storage {
  static loadSettings(): UserSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  static saveSettings(settings: UserSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }

  static loadLoadouts(): WeaponLoadouts {
    try {
      const raw = localStorage.getItem(LOADOUTS_KEY);
      if (!raw) return structuredClone(DEFAULT_LOADOUTS);
      const parsed = JSON.parse(raw) as Partial<WeaponLoadouts>;
      const merged = structuredClone(DEFAULT_LOADOUTS);
      (Object.keys(merged) as WeaponId[]).forEach((id) => {
        if (parsed[id]) {
          merged[id] = { ...merged[id], ...parsed[id] };
        }
      });
      return merged;
    } catch {
      return structuredClone(DEFAULT_LOADOUTS);
    }
  }

  static saveLoadouts(loadouts: WeaponLoadouts): void {
    try {
      localStorage.setItem(LOADOUTS_KEY, JSON.stringify(loadouts));
    } catch {
      // Ignore storage quota errors
    }
  }

  static loadRecords(): PersonalRecords {
    try {
      const raw = localStorage.getItem(RECORDS_KEY);
      if (!raw) return structuredClone(DEFAULT_RECORDS);
      const parsed = JSON.parse(raw) as Partial<PersonalRecords>;
      const merged = structuredClone(DEFAULT_RECORDS);
      (Object.keys(merged) as MapId[]).forEach((id) => {
        if (parsed[id]) {
          merged[id] = { ...merged[id], ...parsed[id] };
        }
      });
      return merged;
    } catch {
      return structuredClone(DEFAULT_RECORDS);
    }
  }

  static saveRecords(records: PersonalRecords): void {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }
}
