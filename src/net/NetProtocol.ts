import type {
  Difficulty,
  GameMode,
  MapId,
  MpSubMode,
  PlayerStance,
  WeaponId,
} from '../core/EventBus';

export type TransportKind = 'offline' | 'local' | 'webrtc' | 'wss_relay';

export interface LobbyMember {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  pingMs: number;
  weaponId: WeaponId;
  kills: number;
  parcoursSec?: number;
}

export interface LobbyConfig {
  mapId: MapId;
  mode: GameMode;
  mpSubMode: MpSubMode;
  difficulty: Difficulty;
  botCount: number;
}

export interface RemotePlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  stance: PlayerStance;
  weaponId: WeaponId;
  hp: number;
  alive: boolean;
  isDowned: boolean;
  ts: number;
}

export type NetMessage =
  | { t: 'hello'; id: string; name: string; weaponId: WeaponId }
  | { t: 'roster'; hostId: string; members: LobbyMember[]; config: LobbyConfig; inMatch: boolean }
  | { t: 'ready'; id: string; ready: boolean; weaponId: WeaponId; name: string }
  | { t: 'ping'; id: string; sentAt: number }
  | { t: 'pong'; id: string; sentAt: number }
  | { t: 'start'; config: LobbyConfig }
  | { t: 'state'; s: RemotePlayerState }
  | { t: 'shot'; id: string; ox: number; oy: number; oz: number; ex: number; ey: number; ez: number; suppressed: boolean }
  | { t: 'hit_player'; shooterId: string; targetId: string; damage: number; isHeadshot: boolean; weaponName: string }
  | { t: 'revive'; reviverId: string; targetId: string }
  | { t: 'parcours_finish'; id: string; name: string; timeSec: number };

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}
