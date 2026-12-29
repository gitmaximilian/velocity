import type { AmmoMod, WareId, Wares } from '../modes/goods';
import type { ModeId, StreakId, Surface, ThrowId, Vec3, WeaponId } from '../core/types';
import type { ZombieStationKind } from '../maps/MapTypes';
import type { Feather, PartId, Prey } from '../weapons/BowDefs';
import type { ZombieKind } from './Actor';

export const NO_TEAM = -1;
export const ZOMBIE_TEAM = 9;

/** `forge` upgrades the gun in the hands of everybody for free. Only a boss leaves it behind. */
export type PowerupKind = 'max_ammo' | 'nuke' | 'double' | 'instakill' | 'repair' | 'forge';
export type CloudKind = 'smoke' | 'fire';
/** Mines only lie in the night shift. */
export type UnitKind = 'sentry' | 'wingman' | 'gunship' | 'mine';
export type BoomKind = 'frag' | 'sticky' | 'strike' | 'shell' | 'unit' | 'bomber' | 'spit' | 'nuke' | 'slam' | 'mine' | 'phoenix';
/** What ended someone, apart from a gun. */
export type Cause = 'frag' | 'sticky' | 'fire' | 'melee' | 'airstrike' | UnitKind | 'train' | 'zombie' | 'blast' | 'fall';
/**
 * What elites and bosses do: `guard`, `plate` and `ward` take a shot, `knock` opens a riot shield, `scream` calls, `mark` announces
 * a spot, `lob` is rubble in the air, `thud`, `crash` and `burst` land, `heal`, `ice` and `chill` are what traits do to others.
 */
export type Sign =
  | 'guard'
  | 'plate'
  | 'ward'
  | 'knock'
  | 'scream'
  | 'mark'
  | 'lob'
  | 'thud'
  | 'crash'
  | 'burst'
  | 'heal'
  | 'ice'
  | 'chill'
  | 'call'
  | 'split';
export type BannerKey =
  | 'rush'
  | 'clear'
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
  /** The team stayed for another shift, `n` counts them. */
  | 'stay'
  | 'contract'
  | 'contract_done'
  | 'contract_failed'
  | 'power';

/** `early`: the market does not have it yet in this round. `parts`: a bow needs three of them. */
export type DenyWhy = 'points' | 'max' | 'owned' | 'place' | 'busy' | 'early' | 'parts';

/** What the wonder guns do, for whoever has to draw it. `n` is the number of a thing, `by` who fired it. */
export type WonderEvent =
  | { k: 'marble'; n: number; by: string; p: Vec3; v: Vec3; tier: number }
  | { k: 'whirl'; n: number; by: string; p: Vec3; r: number; tier: number }
  /** First end of a wire. `on` is false when there was nothing to hold it. */
  | { k: 'post'; by: string; p: Vec3; on: boolean }
  | { k: 'wire'; n: number; by: string; a: Vec3; b: Vec3; tier: number }
  /** Pairs of points: from the wire to somebody. */
  | { k: 'arc'; to: Vec3[] }
  | { k: 'beam'; by: string; to: Vec3[] }
  | { k: 'glass'; z: string; s: number }
  | { k: 'shatter'; z: string; p: Vec3; r: number }
  | { k: 'ball'; n: number; by: string; p: Vec3; d: Vec3; tier: number }
  /** From `p` on to the next place, after `s` hits. */
  | { k: 'hop'; n: number; p: Vec3; to: Vec3; s: number; on: 'free' | 'hop' | 'back' | 'lies' }
  | { k: 'catch'; n: number; by: string; p: Vec3 }
  | { k: 'gone'; n: number; p: Vec3 }
  | { k: 'wave'; by: string; o: Vec3; p: Vec3; r: number }
  | { k: 'echo'; n: number; by: string; track: [number, number, number, number][]; tier: number }
  | { k: 'ghostshot'; n: number; w: WeaponId; o: Vec3; to: Vec3[] };

/** What a Nocturne does. Arrows of one shot, and those out of a Flock, are numbered on from the first. */
export type BowEvent =
  | { k: 'loose'; by: string; n: number; p: Vec3; v: Vec3[]; b: number; tier: number }
  /** It skips off something, or turns round. */
  | { k: 'turn'; n: number; p: Vec3; v: Vec3; back: boolean }
  | { k: 'split'; n: number; p: Vec3; top: Vec3; first: number; v: Vec3[] }
  /** It sticks: in somebody, or in a wall in direction `d`, or it is simply gone. */
  | { k: 'stop'; n: number; p: Vec3; d?: Vec3; z?: string }
  | { k: 'caught'; n: number; by: string; p: Vec3 }
  | { k: 'gust'; by: string; p: Vec3; r: number }
  | { k: 'toll'; n: number; by: string; p: Vec3; r: number; z?: string; s: number }
  /** Ring number `i`, with `c` of them around it. */
  | { k: 'ring'; n: number; i: number; p: Vec3; r: number; c: number }
  | { k: 'briar'; n: number; by: string; ids: string[]; s: number }
  | { k: 'share'; n: number; z: string; p: Vec3 };

/** What happens around the owls, the stand and the bell. `n` is the index of the owl. */
export type OwlEvent =
  | { k: 'eat'; n: number; z: string; p: Vec3; prey: Prey | null }
  | { k: 'full'; n: number; part: PartId }
  | { k: 'take'; n: number; by: string; part: PartId }
  /** The bow is put together, or has a new part. */
  | { k: 'string'; by: string; fresh: boolean; full?: boolean }
  | { k: 'bell'; by: string; s: number }
  /** One of the small bells sounds. `n` is its index. */
  | { k: 'chime'; n: number; by: string }
  /** Somebody has earned a feather. */
  | { k: 'feather'; by: string; f: Feather }
  /** The first bow with all feathers: the big bell strikes thirteen. */
  | { k: 'thirteen'; by: string; s: number };

/** Everything others have to see or hear. Plain data, so it travels over the network as it is. */
export type SimEvent =
  | { t: 'spawn'; id: string; p: Vec3; yaw: number }
  | { t: 'shot'; id: string; w: WeaponId; o: Vec3; ends: ShotEnd[]; quiet: boolean; tier: number }
  | { t: 'hurt'; id: string; by: string; dmg: number; hp: number; from: Vec3; head: boolean; at: Vec3 }
  | {
      t: 'kill';
      id: string;
      by: string;
      w: WeaponId | Cause;
      head: boolean;
      dir: Vec3;
      pts: number;
      assists: string[];
      wall?: boolean;
    }
  | { t: 'throw'; id: number; kind: ThrowId; by: string; p: Vec3; v: Vec3 }
  | { t: 'stick'; id: number; p: Vec3; to: string }
  | { t: 'flash'; p: Vec3; by: string; hit: { id: string; k: number }[] }
  | { t: 'cloud'; id: number; kind: CloudKind; by: string; p: Vec3; r: number; life: number }
  | { t: 'stim'; id: string }
  | { t: 'swing'; id: string; hit: string }
  | { t: 'boom'; id: number; p: Vec3; r: number; kind: BoomKind }
  | { t: 'spit'; id: number; by: string; p: Vec3; v: Vec3 }
  | { t: 'break'; ids: number[]; from: Vec3 }
  | { t: 'gate'; id: string; open: boolean; by?: string }
  | { t: 'planks'; id: number; n: number; by?: string }
  | { t: 'earned'; id: string; kind: StreakId }
  | { t: 'streak'; id: string; kind: StreakId; p: Vec3; d: number }
  | { t: 'unit'; id: number; kind: UnitKind; by: string; p: Vec3; yaw: number; slot: number; life: number }
  | { t: 'unitfire'; id: number; from: Vec3; ends: ShotEnd[] }
  | { t: 'unithit'; id: number; by: string }
  | { t: 'unitend'; id: number; boom: boolean; p: Vec3 }
  | { t: 'power'; id: number; kind: PowerupKind; p?: Vec3; by?: string }
  | { t: 'grant'; id: string; what: ZombieStationKind | 'refill' | 'weapon'; weapon?: WeaponId; skin?: number; tier?: number; cost: number }
  /** Something from the market, with the level it has now. */
  | { t: 'ware'; id: string; ware: WareId; level: number; cost: number }
  /** What special rounds of a gun and other electricity do: from one point to others. */
  | { t: 'spark'; kind: AmmoMod; from: Vec3; to: Vec3[] }
  | { t: 'deny'; id: string; why: DenyWhy }
  | { t: 'banner'; key: BannerKey; n?: number; to?: string; team?: number; name?: string }
  | { t: 'limb'; id: string; part: 'arm' | 'legs' | 'head' }
  | { t: 'melee'; id: string; target: string }
  /** Something only the night has. `r` is a radius or what is left, `to` and `s` where and in how many seconds it lands, `h` how high it flies. */
  | { t: 'sign'; id: string; what: Sign; p: Vec3; r: number; to?: Vec3; s?: number; h?: number; by?: string }
  | ({ t: 'wonder' } & WonderEvent)
  | ({ t: 'bow' } & BowEvent)
  | ({ t: 'owl' } & OwlEvent)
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
  /** `charge`: zombies have to fall near the place. `owl`: the same, and somebody has to take what it coughs up. */
  key: 'fuse' | 'hold' | 'charge' | 'boss' | 'extract' | 'owl' | 'bow' | 'done';
  k: number;
  at?: Vec3;
}
/** The weapon box while it is open: it rolls until `t` passes BOX_ROLL, then the gun waits for whoever paid. */
export interface BoxState {
  /** Index of the station. */
  at: number;
  by: string;
  w: WeaponId;
  skin: number;
  t: number;
}
export type ContractKey = 'heads' | 'untouched' | 'air' | 'slide' | 'zone' | 'fast' | 'knife' | 'chain';
export interface ContractState {
  key: ContractKey;
  /** Kills so far. With `fast` the seconds gone by, with `untouched` 0 until the round is over. */
  k: number;
  need: number;
  /** Points for everybody. */
  prize: number;
  /** Only with `zone`: index of the zone to stand in. */
  zone?: number;
  done?: boolean;
  failed?: boolean;
}
/** One owl, in the order of the map. */
export interface OwlState {
  /** How many it has swallowed, and how many of those were fast, heavy and elite. */
  k: number;
  fed: [number, number, number];
  /** What lies in front of it, and who has taken one already. While nobody has, it eats nothing. */
  part?: PartId;
  by?: string[];
  /** Pellets so far. */
  n: number;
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
  /** What is special about this round. */
  special?: 'boss' | 'rush';
  box?: BoxState;
  /** Rolls of the box since the last wonder gun, by player. */
  dry?: Record<string, number>;
  /** Every special rule of this round. From round 20 there are two, from 40 three. */
  rules?: string[];
  /** The market is open everywhere, and not only next to a machine. */
  market?: boolean;
  /** Ids of the people who want the next round now. */
  ready?: string[];
  /** Goods the whole team shares. */
  team?: Wares;
  /** Extra job of this round with a prize, `k` out of `need`. */
  contract?: ContractState;
  /** What the one who opened the night brought from the workshop: share off every price, seconds more in the break. */
  terms?: { cheaper?: number; rest?: number; luck?: number; second?: boolean };
  owls?: OwlState[];
  /** The big bell: round in which it rang last, 0 for never, and seconds left in which everything stands still. */
  bell?: {
    round: number;
    t: number;
    /** Seconds left of the thirteenth hour, and whether it has struck tonight. */ late?: number;
    struck?: boolean;
  };
  /** Seconds each of the small bells still sounds. */
  chimes?: number[];
  /** Bosses that fell tonight. Each one is worth a trophy for everybody. */
  fallen?: number;
  /** How often the team stayed when it could have left. */
  shift?: number;
  /** Who lies on the ground, and the seconds left. `self` gets up alone when they are over. */
  down?: { id: string; t: number; self: boolean }[];
}
export type SpawnedZombie = ZombieKind;
