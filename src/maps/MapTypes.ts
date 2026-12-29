import type { LightPreset } from '../view/Sky';
import type { MapId, TimeOfDay, Vec3 } from '../core/types';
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
  | 'wood'
  | 'timber'
  | 'brick'
  | 'tile'
  | 'tile_dark'
  | 'terrazzo'
  | 'steel'
  | 'corrugated'
  | 'snow'
  | 'rock'
  | 'ashlar';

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
  /** Built from pieces that can be shot out. */
  breakable?: 'glass' | 'panel' | 'crate';
  tint?: number;
  /** Paints the block in a colour of the map. */
  tone?: Tone;
  /** Dark foot and bright coping in the given colour. */
  trim?: Tone;
  /** Marks the upper edges as a way up. */
  ledge?: boolean;
  /** Sharp edges, for walls built from several pieces in one plane. */
  flush?: boolean;
}

/** Named colours. `main`, `deep` and `light` come from the accent of the map, `route` is always orange. */
export type Tone = 'main' | 'deep' | 'light' | 'white' | 'grey' | 'dark' | 'steel' | 'route' | 'lamp';

/**
 * Visual detail without colliders. `yaw` is the direction a thing faces, with x to its right when seen from the front.
 * `floor` lays it flat, its upper edge pointing away from `yaw`.
 */
export type DressDef = { x: number; y: number; z: number } & (
  | { k: 'paint'; yaw: number; w: number; h: number; c: Tone; skew?: number; floor?: boolean }
  /** Slanted bars side by side. */
  | { k: 'stripes'; yaw: number; w: number; h: number; c: Tone; n: number; floor?: boolean }
  /** Arrow heads that point to the right, or up with `up`. */
  | { k: 'chevrons'; yaw: number; h: number; c: Tone; n: number; up?: boolean; floor?: boolean }
  /** Long wall seen from the front, `y` is its foot: skirting, coping and thin uprights. */
  | { k: 'wall'; yaw: number; w: number; h: number; c: Tone; every?: number; lamp?: boolean }
  | { k: 'screen'; yaw: number; w: number; h: number; text: string; sub?: string; c?: Tone; legs?: number }
  | { k: 'box'; w: number; h: number; d: number; c: Tone; bevel?: number }
  | { k: 'pipe'; axis: 'x' | 'y' | 'z'; length: number; r: number; c: Tone }
  /** Lattice girder of the lighting rig with spots below. */
  | { k: 'truss'; axis: 'x' | 'z'; length: number; spots?: number }
  | { k: 'planter'; axis: 'x' | 'z'; length: number }
  /** Row of windows with deep reveals. */
  | { k: 'windows'; yaw: number; w: number; h: number; n: number }
  | { k: 'camera'; yaw: number }
  /** Band around an oval, from radius `r0` at its foot to `r1`, `rise` higher. `ax` and `az` are the middles of its bends. */
  | { k: 'band'; ax: number; az: number; r0: number; r1: number; rise: number; fill: Tone | MaterialTag; tint?: number }
  /** Floor of `w` by `d` around an oval. */
  | { k: 'surround'; ax: number; az: number; r: number; w: number; d: number; fill: MaterialTag; tint?: number }
  /** Track bike, its front wheel to the right. */
  | { k: 'bike'; yaw: number; c: Tone }
);

export interface MapRampDef extends RampCollider {
  material: MaterialTag;
  /** false = collider only, for slopes that something else draws. */
  visible?: boolean;
}

/** What a ramp needs to be drawn. */
export type RouteRamp = Pick<RampCollider, 'minX' | 'maxX' | 'minZ' | 'maxZ' | 'yStart' | 'yEnd' | 'axis'>;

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
  /** Stack of shipping crates. Each one can be destroyed. */
  | { kind: 'crates'; x: number; y: number; z: number; cols: number; rows: number; axis: 'x' | 'z' }
  | { kind: 'rail'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number }
  | { kind: 'column'; x: number; y: number; z: number; height: number; r: number }
  | { kind: 'light_strip'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number }
  | { kind: 'counter'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number }
  | { kind: 'logs'; x: number; y: number; z: number; axis: 'x' | 'z' }
  | { kind: 'boulder'; x: number; z: number; r: number; seed: number }
  | { kind: 'fir'; x: number; z: number; height: number; seed: number }
  | { kind: 'pylon'; x: number; y: number; z: number; height: number }
  | UrbanPropDef
  | KeepPropDef
  | GardenPropDef
  | HydroPropDef;

/** Props of the dam, built by HydroKit. */
export type HydroPropDef =
  /** Water and solid body of a spillway. The ramp itself is one of the map: from `y` at `minZ` down to 0 at `maxZ`. */
  | { kind: 'chute'; minX: number; maxX: number; minZ: number; maxZ: number; y: number; solidFrom: number; water: boolean }
  /** Generator with a shaft up to `top`. Can be climbed in two steps. */
  | { kind: 'turbine'; x: number; y: number; z: number; top: number }
  /** Wide concrete pipe to run through. */
  | { kind: 'culvert'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number };

/** Props of the greenhouses, built by GardenKit. */
export type GardenPropDef =
  | { kind: 'palm'; x: number; y: number; z: number; height: number; seed: number }
  /** Leafy plants on an area, `h` is their height. Nobody bumps into them. */
  | { kind: 'plants'; x: number; y: number; z: number; w: number; d: number; h: number; seed: number }
  /** Pitched glass roof. `y` is the eaves, the ridge runs along `axis`. Nobody gets through it or onto it. */
  | {
      kind: 'gable';
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      y: number;
      rise: number;
      axis: 'x' | 'z';
      bays: number;
    };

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

/** Props of the mountain keep, built by KeepKit. */
export type KeepPropDef =
  /** Rounds off an opening in a wall. `y` is its top, `t` the thickness of the wall. */
  | { kind: 'arch'; x: number; y: number; z: number; axis: 'x' | 'z'; w: number; rise: number; t: number }
  /** Banner on a rod at height `y`. */
  | { kind: 'cloth'; x: number; y: number; z: number; yaw: number; w: number; h: number; c?: Tone; both?: boolean }
  /** Pointed window, `y` is its sill. */
  | { kind: 'lancet'; x: number; y: number; z: number; yaw: number; w: number; h: number }
  /** On the wall behind it, or on a post of the given height. */
  | { kind: 'lantern'; x: number; y: number; z: number; yaw: number; post?: number }
  | { kind: 'spire'; x: number; y: number; z: number; w: number; h: number }
  | { kind: 'saddle'; minX: number; maxX: number; minZ: number; maxZ: number; y: number; h: number; axis: 'x' | 'z' }
  | { kind: 'merlons'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number; h?: number; t?: number }
  /** Masonry below a ramp with the same limits. */
  | ({ kind: 'flight'; y?: number } & RouteRamp)
  | { kind: 'pier'; x: number; y: number; z: number; h: number; r: number }
  | { kind: 'hay'; x: number; y: number; z: number; axis: 'x' | 'z'; rows?: number }
  | { kind: 'barrel'; x: number; y: number; z: number }
  /** Big cask on its side, the head faces `yaw`. */
  | { kind: 'cask'; x: number; y: number; z: number; yaw: number; r: number }
  /** Ring of candles on a chain of the given length, `y` is where it hangs from. */
  | { kind: 'chandelier'; x: number; y: number; z: number; drop: number; r: number }
  | { kind: 'topiary'; x: number; y: number; z: number; h: number }
  /** `y` is the lip, `beam` the length of the yoke along z, `rope` the lower end of the rope, `top` the ceiling. */
  | { kind: 'bell'; x: number; y: number; z: number; r: number; beam: number; rope: Vec3; top: number }
  /** Bowl of fire on three legs. */
  | { kind: 'brazier'; x: number; y: number; z: number }
  /** Ice along an edge, `y` is what it hangs from. */
  | { kind: 'icicles'; x: number; y: number; z: number; axis: 'x' | 'z'; length: number; seed: number }
  /** Bench of a chapel, it looks towards `yaw`. */
  | { kind: 'pew'; x: number; y: number; z: number; yaw: number; w: number }
  /** Organ with a case of timber and copper pipes, `h` high in the middle. */
  | { kind: 'organ'; x: number; y: number; z: number; yaw: number; w: number; h: number }
  /** Snow blown against a wall. */
  | { kind: 'drift'; x: number; y: number; z: number; w: number; d: number; h: number }
  | { kind: 'crag'; hx: number; hz: number; depth: number; spread: number; seed: number };

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
  team?: 0 | 1;
}

export type ZombieStationKind = 'overclock' | 'ammo' | 'arsenal' | 'perk_plates' | 'perk_hands' | 'perk_tempo' | 'perk_run';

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

/** Capture area. Also used as holdout spot. */
export interface ZoneDef extends ParcoursNodeDef {
  r: number;
}

export type MoverKind = 'lift' | 'gondola' | 'train' | 'load';
/** Moves back and forth between two points on a shared clock, so every player sees the same. */
export interface MoverDef extends ParcoursNodeDef {
  kind: MoverKind;
  w: number;
  h: number;
  d: number;
  /** End point. */
  tx: number;
  ty: number;
  tz: number;
  /** Seconds for one way, and seconds of rest at each end. */
  travel: number;
  rest: number;
  /** Runs people over. */
  deadly?: boolean;
}

/** Opens for points in the night shift, open everywhere else. */
export interface GateDef extends ParcoursNodeDef {
  id: string;
  w: number;
  h: number;
  d: number;
  cost: number;
}
/** Boarded opening that zombies tear down. */
export interface BarricadeDef extends ParcoursNodeDef {
  axis: 'x' | 'z';
  w: number;
}
export interface GraphicDef extends ParcoursNodeDef {
  yaw: number;
  text: string;
  sub?: string;
  w: number;
  h: number;
  color?: string;
  bg?: string;
  floor?: boolean;
  lit?: boolean;
  align?: 'left' | 'right';
  slant?: boolean;
}

/** A stone owl that swallows whoever falls near it. `at` is the middle of its circle, `perch` where it sits. */
export interface OwlDef {
  id: 'grip' | 'limbs' | 'tip';
  at: Vec3;
  r: number;
  perch: Vec3;
  yaw: number;
}

export interface MapDefinition {
  id: MapId;
  backdrop: 'city' | 'court' | 'harbour' | 'alps' | 'valley' | 'none';
  indoor?: boolean;
  /** Weather that belongs to a time of day. */
  weather?: Partial<Record<TimeOfDay, 'rain' | 'snow'>>;
  /** It snows out of a sky that is not covered in the evening and at night. */
  clearNight?: boolean;
  /** Where the light of this map differs from the usual one. */
  light?: Partial<Record<TimeOfDay, Partial<LightPreset>>>;
  credit?: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  killPlaneY: number;
  /** Sun position by day. */
  sun?: [number, number, number];
  previewCamera: { radius: number; height: number; lookY: number };
  blocks: MapBlockDef[];
  ramps: MapRampDef[];
  props?: MapPropDef[];
  graphics?: GraphicDef[];
  dress?: DressDef[];
  movers?: MoverDef[];
  jumpPads: JumpPad[];
  playerSpawns: SpawnPoint[];
  enemySpawns: SpawnPoint[];
  zones: ZoneDef[];
  gates?: GateDef[];
  barricades?: BarricadeDef[];
  zombieStations: ZombieStationDef[];
  owls?: OwlDef[];
  /** Where the bow is put together. */
  bowStand?: { p: Vec3; yaw: number };
  /** The big bell, and the floor spot from which it is rung. */
  bell?: { p: Vec3; from: Vec3 };
  /** Small bells to hit with arrows. `p` is the middle of each, `drop` the chain it hangs on. */
  chimes?: { p: Vec3; drop: number }[];
  parcoursRings: ParcoursNodeDef[];
  parcoursTargets: ParcoursNodeDef[];
}
