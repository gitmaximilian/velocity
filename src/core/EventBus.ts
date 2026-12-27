export type WeaponId = 'm4a1' | 'mp5' | 'ak105' | 'm870' | 'mk14' | 'ax50';
export type PlayableMapId = 'shoot_house' | 'highrise' | 'cargo_docks' | 'gemeindebau';
export type MapId = PlayableMapId | 'academy';
export type GameMode = 'tactical_mp' | 'zombies' | 'parcours' | 'tutorial';
export type MpSubMode = 'ffa' | 'team';
export type Difficulty = 'recruit' | 'mercenary' | 'veteran';
export type PlayerStance = 'stand' | 'sprint' | 'tac_sprint' | 'slide' | 'dive' | 'downed';

export type OpticId = 'iron' | 'reflex' | 'holo' | 'acog' | 'sniper_scope';
export type MuzzleId = 'none' | 'suppressor' | 'compensator' | 'brake';
export type BarrelId = 'standard' | 'cqb' | 'heavy';
export type UnderbarrelId = 'none' | 'tac_laser' | 'commando_grip' | 'merc_grip';
export type MagazineId = 'standard' | 'fast_mag' | 'ext_mag' | 'high_velocity';

export interface WeaponAttachments {
  optic: OpticId;
  muzzle: MuzzleId;
  barrel: BarrelId;
  underbarrel: UnderbarrelId;
  magazine: MagazineId;
}

export interface KillEventData {
  killerName: string;
  victimName: string;
  weaponName: string;
  isHeadshot: boolean;
  isLocalKiller: boolean;
  pointsAwarded?: number;
}

export interface HitEventData {
  isHeadshot: boolean;
  isKill: boolean;
  isArmorBreak?: boolean;
  damage: number;
}

export interface MatchSummaryData {
  mode: GameMode;
  mapId: MapId;
  victory: boolean;
  headline: string;
  kills: number;
  deaths: number;
  shotsFired: number;
  shotsHit: number;
  headshots: number;
  topSpeedKmh: number;
  roundReached?: number;
  parcoursTimeSec?: number;
  parcoursMedal?: string;
  isNewRecord: boolean;
}

export interface GameEvents {
  hit: HitEventData;
  kill: KillEventData;
  playerDamaged: { amount: number; fromDirX: number; fromDirZ: number };
  weaponFired: { weaponId: WeaponId; isSuppressed: boolean; papTier: number };
  reloadState: { reloading: boolean; progress: number; tactical: boolean };
  streakUnlocked: { streak: 'uav' | 'specialist'; label: string };
  zombieRoundChange: { round: number; intermission: boolean };
  pointsChanged: { total: number; delta: number; reason: string };
  powerUpActive: { id: 'max_ammo' | 'insta_kill' | 'double_points' | 'nuke'; label: string; duration: number };
  stationPrompt: { text: string; affordable: boolean } | null;
  matchEnded: MatchSummaryData;
  lobbyUpdated: undefined;
  toast: { text: string; tone?: 'accent' | 'info' | 'warn' };
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private listeners = new Map<keyof GameEvents, Set<Handler<unknown>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(handler as Handler<unknown>);
    return () => {
      set?.delete(handler as Handler<unknown>);
    };
  }

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(payload);
    }
  }
}
