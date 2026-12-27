export type WeaponId =
  | 'kestrel' | 'wasp' | 'hammer' | 'breaker' | 'pike' | 'condor'
  | 'triton' | 'vesper' | 'mule' | 'rook' | 'finch' | 'raven';
export type PlayableMapId = 'yard' | 'skydeck' | 'pier' | 'gemeindebau' | 'metro' | 'summit';
export type MapId = PlayableMapId | 'academy' | 'custom';
export type ModeId =
  | 'ffa' | 'tdm' | 'domination' | 'gunladder' | 'duel' | 'elimination'
  | 'zombies' | 'parcours' | 'tutorial';
export type Difficulty = 'recruit' | 'mercenary' | 'veteran';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type Stance = 'stand' | 'sprint' | 'tac_sprint' | 'slide' | 'dive' | 'downed' | 'wallrun';
export type Surface = 'concrete' | 'metal' | 'wood' | 'glass' | 'grass' | 'tile' | 'snow' | 'flesh';
export type Vec3 = [number, number, number];

export type OpticId = 'iron' | 'reflex' | 'holo' | 'mid' | 'scope';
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
}

export interface MatchConfig {
  mapId: MapId;
  mode: ModeId;
  difficulty: Difficulty;
  bots: number;
  time: TimeOfDay;
  seed: number;
}

export const TEAM_MODES: ReadonlySet<ModeId> = new Set(['tdm', 'domination', 'elimination']);
export const PVP_MODES: readonly ModeId[] = ['ffa', 'tdm', 'domination', 'gunladder', 'duel', 'elimination'];
export const isPvp = (m: ModeId): boolean => PVP_MODES.includes(m);
export const COOP_MODES: ReadonlySet<ModeId> = new Set(['zombies', 'parcours', 'tutorial']);
