import type { ModeId, Surface, Vec3, WeaponId } from '../core/types';
import type { ZombieStationKind } from '../maps/MapTypes';
import type { ZombieKind } from './Actor';

export const NO_TEAM = -1;
export const ZOMBIE_TEAM = 9;

export type PowerupKind = 'max_ammo' | 'nuke' | 'double' | 'instakill' | 'repair';
export type StreakKind = 'radar' | 'supply' | 'overdrive';
export type BannerKey =
  | 'go'
  | 'lead'
  | 'lost_lead'
  | 'one_minute'
  | 'zone_taken'
  | 'zone_lost'
  | 'round'
  | 'round_won'
  | 'round_lost'
  | 'boss'
  | 'quest'
  | 'quest_done'
  | 'gate'
  | 'train'
  | 'mutator'
  | 'last_alive'
  | 'promoted'
  | 'demoted'
  | 'downed'
  | 'revived'
  | 'extract'
  | 'power';

/** Everything others have to see or hear. Plain data, so it travels over the network as it is. */
export type SimEvent =
  | { t: 'spawn'; id: string; p: Vec3; yaw: number }
  | { t: 'shot'; id: string; w: WeaponId; o: Vec3; ends: ShotEnd[]; quiet: boolean; tier: number }
  | { t: 'hurt'; id: string; by: string; dmg: number; hp: number; from: Vec3; head: boolean; at: Vec3 }
  | {
      t: 'kill';
      id: string;
      by: string;
      w: WeaponId | 'grenade' | 'train' | 'zombie' | 'blast' | 'fall';
      head: boolean;
      dir: Vec3;
      pts: number;
      assists: string[];
      wall?: boolean;
    }
  | { t: 'grenade'; id: number; by: string; p: Vec3; v: Vec3 }
  | { t: 'boom'; id: number; p: Vec3; r: number; kind: 'grenade' | 'bomber' | 'spit' | 'nuke' }
  | { t: 'spit'; id: number; by: string; p: Vec3; v: Vec3 }
  | { t: 'break'; ids: number[]; from: Vec3 }
  | { t: 'gate'; id: string; open: boolean; by?: string }
  | { t: 'planks'; id: number; n: number; by?: string }
  | { t: 'streak'; id: string; kind: StreakKind }
  | { t: 'power'; id: number; kind: PowerupKind; p?: Vec3; by?: string }
  | { t: 'grant'; id: string; what: ZombieStationKind | 'refill' | 'weapon'; weapon?: WeaponId; cost: number }
  | { t: 'deny'; id: string; why: 'points' | 'max' | 'owned' }
  | { t: 'banner'; key: BannerKey; n?: number; to?: string; team?: number; name?: string }
  | { t: 'limb'; id: string; part: 'arm' | 'legs' | 'head' }
  | { t: 'melee'; id: string; target: string }
  | { t: 'ping'; id: string; p: Vec3; foe: boolean }
  | { t: 'chat'; id: string; n: number }
  | { t: 'end'; mode: ModeId; winner: string | number | null; won?: boolean };

export interface ShotEnd {
  p: Vec3;
  n: Vec3;
  /** null when the shot left the map. */
  s: Surface | null;
}
export type Emit = (e: SimEvent) => void;

export interface ZoneState {
  owner: number;
  /** -1 (team 0 full) .. 1 (team 1 full) */
  k: number;
  contested: boolean;
}
export interface QuestState {
  step: number;
  total: number;
  key: 'fuse' | 'hold' | 'boss' | 'extract' | 'done';
  k: number;
  at?: Vec3;
}
/** Rule state shown on the HUD. */
export interface ModeState {
  phase: 'countdown' | 'live' | 'over';
  countdown: number;
  timeLeft: number;
  limit: number;
  teams: [number, number];
  round: number;
  zones?: ZoneState[];
  left?: number;
  mutator?: string;
  quest?: QuestState;
  effects?: { double: number; instakill: number };
  waitNext?: number;
}
export type SpawnedZombie = ZombieKind;
