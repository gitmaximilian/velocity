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
  | 'floor_tile'
  | 'plaster_white'
  | 'plaster_beige'
  | 'raw_block'
  | 'asphalt'
  | 'paving'
  | 'grass'
  | 'hedge'
  | 'wood';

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
  /** false = collider only (used for map borders). */
  visible?: boolean;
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
    }
  | UrbanPropDef;

export type FacadeSide = '+x' | '-x' | '+z' | '-z';

/** Props of the residential kit, built by UrbanKit. */
export type UrbanPropDef =
  | {
      kind: 'facade';
      side: FacadeSide;
      /** World coordinate of the wall plane. */
      plane: number;
      /** Extent along the wall. */
      from: number;
      to: number;
      /** One letter per bay: W window, L loggia, S stair tower under renovation, D entrance, '.' blank. */
      bays: string;
      firstStorey?: number;
      parapet?: 'white' | 'green' | 'brick';
    }
  | {
      kind: 'car';
      x: number;
      z: number;
      /** Heading in radians, 0 = front towards -z. Only multiples of PI/2 are supported by the collider. */
      yaw: number;
      body: 'hatch' | 'estate' | 'van';
      color: number;
    }
  | { kind: 'motorbike'; x: number; z: number; yaw: number; color: number }
  | { kind: 'pine'; x: number; z: number; height: number; seed: number }
  | { kind: 'bush'; x: number; z: number; radius: number; seed: number }
  | { kind: 'scaffold'; minX: number; maxX: number; minZ: number; maxZ: number; height: number }
  | { kind: 'street_lamp'; x: number; z: number; yaw: number }
  | { kind: 'no_stopping_sign'; x: number; z: number; yaw: number }
  | { kind: 'hydrant'; x: number; z: number }
  | { kind: 'bench'; x: number; z: number; yaw: number }
  | { kind: 'bins'; x: number; z: number; count: number }
  | { kind: 'carpet_bar'; x: number; z: number; axis: 'x' | 'z' }
  | { kind: 'skip'; x: number; z: number; axis: 'x' | 'z' }
  | { kind: 'site_fence'; x: number; z: number; axis: 'x' | 'z'; length: number }
  | { kind: 'swing'; x: number; z: number };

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
  /** Light, sky and backdrop. Default is the alpine skyline. */
  environment?: 'alpine' | 'vienna';
  /** Zombies follow the nav graph when they cannot see the player. */
  zombiePathing?: boolean;
  credit?: string;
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
