import type { MapId } from '../core/EventBus';
import type { JumpPad, RampCollider } from '../physics/CollisionWorld';

export type MaterialTag =
  | 'arch_white'
  | 'concrete'
  | 'charcoal'
  | 'slate_navy'
  | 'sand'
  | 'glass'
  | 'signal_glut'
  | 'floor_tile';

export interface MapBlockDef {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: MaterialTag;
  vaultable?: boolean;
  collidable?: boolean;
  minimap?: boolean;
}

export interface MapRampDef extends RampCollider {
  material: MaterialTag;
}

export type MapPropDef =
  | {
      kind: 'iso_container';
      x: number;
      y: number;
      z: number;
      axis: 'x' | 'z';
      theme: 'navy' | 'white' | 'glut' | 'sand' | 'charcoal';
      openThrough?: boolean;
    }
  | {
      kind: 'slide_gate';
      x: number;
      y: number;
      z: number;
      axis: 'x' | 'z';
      width?: number;
    }
  | {
      kind: 'jersey_barrier';
      x: number;
      y: number;
      z: number;
      axis: 'x' | 'z';
      length?: number;
    }
  | {
      kind: 'hvac_cluster';
      x: number;
      y: number;
      z: number;
    }
  | {
      kind: 'floodlight_tower';
      x: number;
      y: number;
      z: number;
      yaw: number;
      height?: number;
    }
  | {
      kind: 'glass_canopy';
      x: number;
      y: number;
      z: number;
      w: number;
      d: number;
      height?: number;
    }
  | {
      kind: 'arena_banner';
      x: number;
      y: number;
      z: number;
      yaw: number;
      label: string;
      subLabel?: string;
    };

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team?: 0 | 1;
}

export interface NavNode {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: number[];
  isSniperSpot?: boolean;
}

export type ZombieStationKind =
  | 'pack_a_punch'
  | 'ammo_crate'
  | 'armory'
  | 'perk_jugger'
  | 'perk_speed'
  | 'perk_doubletap'
  | 'perk_staminup';

export interface ZombieStationDef {
  kind: ZombieStationKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface ParcoursNodeDef {
  x: number;
  y: number;
  z: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  accentTag: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  killPlaneY: number;
  previewCamera: { radius: number; height: number; lookY: number };
  blocks: MapBlockDef[];
  ramps: MapRampDef[];
  props?: MapPropDef[];
  jumpPads: JumpPad[];
  playerSpawns: SpawnPoint[];
  enemySpawns: SpawnPoint[];
  navNodes: NavNode[];
  zombieStations: ZombieStationDef[];
  parcoursRings: ParcoursNodeDef[];
  parcoursTargets: ParcoursNodeDef[];
}
