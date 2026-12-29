/** Guns that only the box of the night shift hands out. They are in no list of guns: ask `isWonder`. */
export type WonderId = 'undertow' | 'tramline' | 'firstfrost' | 'pinball' | 'encore';
/** The bow of Belfry. Every player puts their own together: ask `isBow`. */
export type BowId = 'nocturne';
export type WeaponId = GunId | WonderId | BowId;
export type GunId =
  | 'argon'
  | 'dart'
  | 'karst'
  | 'gavel'
  | 'meridian'
  | 'monarch'
  | 'trident'
  | 'thud'
  | 'bison'
  | 'racket'
  | 'pip'
  | 'nightjar'
  | 'baron'
  | 'hush'
  | 'reel'
  | 'zip'
  | 'tally'
  | 'torrent'
  | 'sparrow'
  | 'stitch'
  | 'trey'
  | 'stump'
  | BonusId;
/** The bonus series: three guns with a group of their own in the class editor. */
export type BonusId = 'flurry' | 'lumen' | 'quill';
export type PlayableMapId =
  'yard' | 'skydeck' | 'pier' | 'gemeindebau' | 'metro' | 'summit' | 'belfry' | 'velodrome' | 'glasshouse' | 'dam';
export type MapId = PlayableMapId | 'academy' | 'range' | 'custom';
export type ModeId = 'ffa' | 'tdm' | 'domination' | 'gunladder' | 'duel' | 'elimination' | 'zombies' | 'parcours' | 'tutorial' | 'range';
export type Difficulty = 'recruit' | 'mercenary' | 'veteran';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type Stance = 'stand' | 'sprint' | 'tac_sprint' | 'slide' | 'dive' | 'downed' | 'wallrun' | 'crouch';
export type Surface = 'concrete' | 'metal' | 'wood' | 'glass' | 'grass' | 'tile' | 'snow' | 'flesh';
export type Vec3 = [number, number, number];

export type OpticId = 'iron' | 'lv' | 'lvt' | 'reflex' | 'holo' | 'mid' | 'thermal' | 'scope';
export type TriggerId = 'standard' | 'light' | 'steady';
export type MuzzleId = 'none' | 'suppressor' | 'compensator' | 'brake';
export type BarrelId = 'standard' | 'short' | 'heavy';
export type UnderbarrelId = 'none' | 'laser' | 'angled' | 'vertical';
export type MagazineId = 'standard' | 'fast' | 'extended' | 'velocity';

export interface WeaponAttachments {
  optic: OpticId;
  muzzle: MuzzleId;
  barrel: BarrelId;
  underbarrel: UnderbarrelId;
  magazine: MagazineId;
  trigger: TriggerId;
}

export type LethalId = 'frag' | 'sticky' | 'fire';
export type TacticalId = 'flash' | 'smoke' | 'stim';
export type ThrowId = LethalId | 'flash' | 'smoke';
/** Perks a class can bring along. The night shift sells its own. */
export type PickPerk = 'run' | 'hands' | 'scavenger' | 'ghost' | 'padding' | 'tracker';
export type StreakId = 'radar' | 'jammer' | 'resupply' | 'sentry' | 'airstrike' | 'wingman' | 'overdrive' | 'gunship';

export interface MatchConfig {
  mapId: MapId;
  mode: ModeId;
  difficulty: Difficulty;
  bots: number;
  time: TimeOfDay;
  seed: number;
  /** Points, frags or rounds that win, and the longest a match may take. Left out: as usual for the mode. */
  goal?: number;
  minutes?: number;
}

export const TEAM_MODES: ReadonlySet<ModeId> = new Set(['tdm', 'domination', 'elimination']);
const PVP_MODES: readonly ModeId[] = ['ffa', 'tdm', 'domination', 'gunladder', 'duel', 'elimination'];
export const isPvp = (m: ModeId): boolean => PVP_MODES.includes(m);
