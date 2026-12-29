import type { MatchConfig, Stance, StreakId, ThrowId, Vec3, WeaponId } from '../core/types';
import type { ActorKind, BossKind, ZombieKind } from '../sim/Actor';
import type { Cloud, Sweep, Unit } from '../sim/Arsenal';
import type { ModeState, SimEvent } from '../sim/events';
import type { WareId, Wares } from '../modes/goods';
import type { Bow, Trials } from '../weapons/BowDefs';
import type { Kit } from '../weapons/Kit';
import { WEAPON_ORDER } from '../weapons/WeaponDefs';
import { WONDER_IDS } from '../weapons/WonderDefs';

export const PROTOCOL = 19;
export const MAX_PLAYERS = 4;
export const STANCES: Stance[] = ['stand', 'sprint', 'tac_sprint', 'slide', 'dive', 'downed', 'wallrun', 'crouch'];

export interface Member {
  id: string;
  name: string;
  ready: boolean;
  ping: number;
  link: 'local' | 'direct' | 'relay' | null;
  away?: boolean;
}

/** id, x, y, z, vx, vy, vz, yaw, pitch, flags, stance, weapon, hp, height, attack */
export type Row = [string, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
export interface Meta {
  id: string;
  kind: ActorKind;
  name: string;
  team: number;
  zombie: ZombieKind | null;
  size: number;
  maxHp: number;
  arm?: boolean;
  /** Skin of the gun in the hands, left out for a plain one. */
  sk?: number;
  /** Elites only: traits as bits in the order of TRAITS, which boss, and what is left of shield and plates. */
  tr?: number;
  boss?: BossKind;
  guard?: number;
  plate?: number;
}
/** What somebody bought in the night shift. Travels only when it changed. */
export interface Bag {
  id: string;
  wares: Wares;
  guns: { id: WeaponId; skin?: number }[];
  gunWares: [WeaponId, Wares][];
  phoenix: number;
  calls: Partial<Record<StreakId, number>>;
  /** The free second chance is gone. The next host has to know. */
  second: boolean;
  /** The bow, and parts that are not on it yet. */
  bow?: Bow | null;
  parts?: Partial<Bow>;
  trials?: Trials;
}
/** id, kills, deaths, assists, score, level, points, grenades, tier, streak, tacticals, run, armour, then the waiting scorestreaks */
export type Score = [string, number, number, number, number, number, number, number, number, number, number, number, number, ...number[]];
export interface Sync {
  cfg: MatchConfig;
  clock: number;
  broken: number[];
  gates: string[];
  planks: number[];
  meta: Meta[];
  state: ModeState;
  powers: { id: number; kind: string; p: Vec3 }[];
  clouds: Cloud[];
  units: Unit[];
  bags: Bag[];
  sweeps: Sweep[];
}
export interface InputRow {
  p: Vec3;
  v: Vec3;
  y: number;
  x: number;
  f: number;
  s: number;
  w: number;
  h: number;
  use: boolean;
  /** How often the use key was pressed so far. A short press can fall between two reports, its number cannot. */
  n?: number;
  /** Clock of the guest at this moment. */
  c?: number;
}

export type Msg =
  | { t: 'join'; v: number; name: string; gear: Kit }
  | { t: 'refuse'; why: 'full' | 'version' | 'kicked' }
  | {
      t: 'roster';
      members: Member[];
      cfg: MatchConfig;
      live: boolean;
      /** How many follow this host right now, and how often the room has changed hands before. */
      n?: number;
      era?: number;
    }
  | { t: 'ready'; ready: boolean; name: string }
  | { t: 'gear'; gear: Kit }
  | { t: 'start'; sync: Sync }
  | { t: 'lobby' }
  | { t: 'snap'; c: number; rows: Row[]; state?: ModeState; sc?: Score[] }
  | { t: 'meta'; list: Meta[]; gone: string[] }
  | { t: 'bags'; list: Bag[] }
  | { t: 'need' }
  | { t: 'ev'; list: SimEvent[] }
  | { t: 'in'; i: InputRow }
  | { t: 'fire'; o: Vec3; d: Vec3[]; w: WeaponId; when: number; k?: number }
  | { t: 'nade'; kind: ThrowId; p: Vec3; v: Vec3 }
  | { t: 'buy'; ware: WareId }
  | { t: 'next'; on: boolean }
  | { t: 'stim' }
  | { t: 'swing'; heavy?: boolean; blade?: boolean }
  | { t: 'call'; kind: StreakId; p: Vec3; d: number }
  | { t: 'mark'; p: Vec3; foe: boolean }
  | { t: 'say'; n: number }
  | { t: 'place'; p: Vec3 }
  | { t: 'ping'; at: number }
  | { t: 'pong'; at: number }
  | { t: 'bye' };

export const FLAG = {
  grounded: 1,
  ads: 2,
  reloading: 4,
  alive: 8,
  downed: 16,
  arm: 32,
  crawl: 64,
  shield: 128,
  marked: 256,
  quiet: 512,
  ghost: 1024,
  blade: 2048,
} as const;
/** Four more bits say what a zombie is doing, as an index into DOING. */
export const DOING_AT = 4096;
/** The guns of the box stand behind all others, and the bow behind them. */
const CODES: readonly WeaponId[] = [...WEAPON_ORDER, ...WONDER_IDS, 'nocturne'];
export const weaponIndex = (id: WeaponId): number => CODES.indexOf(id);
export const weaponAt = (i: number): WeaponId => CODES[i] ?? 'argon';
export const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isVec = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every(num);
