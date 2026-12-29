import type { LethalId, PickPerk, StreakId, TacticalId, WeaponAttachments, WeaponId } from '../core/types';
import type { Shop } from '../core/Workshop';
import { defaultAttachments, FIRST_IDS, SECONDARY_IDS, WEAPON_DEFS } from './WeaponDefs';

/** Everything a class brings into a match. Travels to the host as it is. */
export interface Kit {
  /** `skin` is only for the eyes of the others. */
  guns: { id: WeaponId; att: WeaponAttachments; skin?: number }[];
  lethal: LethalId;
  tactical: TacticalId;
  perks: PickPerk[];
  streaks: StreakId[];
  /** What the night shift begins with instead of all that. */
  night?: NightKit;
  /** Workshop of the night shift. Everybody brings their own. */
  shop?: Shop;
}
/** The night shift starts small: one plain pistol. Everything better has to be earned. */
export interface NightKit {
  gun: WeaponId;
  skin?: number;
  lethal: LethalId;
  tactical: TacticalId;
}
export const LETHALS: LethalId[] = ['frag', 'sticky', 'fire'];
export const TACTICALS: TacticalId[] = ['flash', 'smoke', 'stim'];
export const PERKS: PickPerk[] = ['run', 'hands', 'scavenger', 'ghost', 'padding', 'tracker'];
/** Points without a death that a scorestreak costs, cheapest first. */
export const STREAK_COST: Record<StreakId, number> = {
  radar: 300,
  jammer: 400,
  resupply: 450,
  sentry: 600,
  airstrike: 750,
  wingman: 850,
  overdrive: 1000,
  gunship: 1400,
};
export const STREAKS = Object.keys(STREAK_COST) as StreakId[];
export const PERK_SLOTS = 2;
export const STREAK_SLOTS = 3;

/** Which knife, and its finish. Both count from 0, in the order of `KNIVES` and `KNIFE_SKINS`. */
export interface KnifePick {
  kind: number;
  skin: number;
}
export const KNIFE_COUNT: KnifePick = { kind: 3, skin: 17 };

export interface ClassSlot {
  name: string;
  primary: WeaponId;
  secondary: WeaponId;
  /** Parts per weapon, kept for each class on its own. */
  book: Partial<Record<WeaponId, WeaponAttachments>>;
  lethal: LethalId;
  tactical: TacticalId;
  /** Only its owner sees it, so it does not travel. */
  knife: KnifePick;
  perks: PickPerk[];
  streaks: StreakId[];
}
const slot = (
  name: string,
  primary: WeaponId,
  secondary: WeaponId,
  lethal: LethalId,
  tactical: TacticalId,
  [kind, skin]: [number, number],
  perks: PickPerk[],
  streaks: StreakId[]
): ClassSlot => ({ name, primary, secondary, book: {}, lethal, tactical, knife: { kind, skin }, perks, streaks });
export const defaultClasses = (): ClassSlot[] => [
  slot('Assault', 'argon', 'pip', 'frag', 'stim', [0, 0], ['hands', 'scavenger'], ['radar', 'airstrike', 'overdrive']),
  slot('Runner', 'zip', 'stump', 'sticky', 'flash', [2, 1], ['run', 'ghost'], ['radar', 'wingman', 'overdrive']),
  slot('Support', 'torrent', 'trey', 'fire', 'smoke', [1, 3], ['padding', 'scavenger'], ['resupply', 'sentry', 'gunship']),
  slot('Marksman', 'sparrow', 'stitch', 'frag', 'smoke', [1, 7], ['tracker', 'hands'], ['radar', 'jammer', 'airstrike']),
  slot('Ghost', 'reel', 'baron', 'sticky', 'smoke', [0, 5], ['ghost', 'tracker'], ['jammer', 'sentry', 'wingman']),
];

/** Pistols the night shift may begin with. The Nightjar costs a fortune there, so it is not one of them. */
export const START_IDS: WeaponId[] = SECONDARY_IDS.filter((id) => WEAPON_DEFS[id].weaponClass === 'pistol' && id !== 'nightjar');
export const cleanStart = (raw: unknown): WeaponId => one(raw, START_IDS, 'pip');
/** The class of the night shift. Its gun is `secondary`, always with standard parts. */
export const defaultNight = (): ClassSlot =>
  slot('Night shift', 'argon', 'pip', 'frag', 'stim', [0, 0], ['hands', 'scavenger'], ['radar', 'airstrike', 'overdrive']);
/** What a player wears in the night shift: a pistol without extra parts and the throwables picked for it. */
export function nightKit(k: Kit): Kit {
  const { gun = 'pip', skin, lethal = k.lethal, tactical = k.tactical } = k.night ?? {};
  return { ...k, lethal, tactical, guns: [{ id: gun, att: defaultAttachments(gun), ...(skin && { skin }) }] };
}

const pickFrom = <T extends string>(raw: unknown, all: readonly T[], n: number, fallback: readonly T[]): T[] => {
  const out: T[] = [];
  for (const v of [...(Array.isArray(raw) ? raw.slice(0, 12) : []), ...fallback, ...all])
    if (out.length < n && all.includes(v as T) && !out.includes(v as T)) out.push(v as T);
  return out;
};
const one = <T extends string>(raw: unknown, all: readonly T[], fallback: T): T => (all.includes(raw as T) ? (raw as T) : fallback);

/** Keeps what is valid and fills the rest, for stored classes and for messages from other players. */
export function cleanPicks(raw: unknown, d: Pick<ClassSlot, 'lethal' | 'tactical' | 'perks' | 'streaks'>) {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const streaks = pickFrom(r.streaks, STREAKS, STREAK_SLOTS, d.streaks).sort((a, b) => STREAK_COST[a] - STREAK_COST[b]);
  return {
    lethal: one(r.lethal, LETHALS, d.lethal),
    tactical: one(r.tactical, TACTICALS, d.tactical),
    perks: pickFrom(r.perks, PERKS, PERK_SLOTS, d.perks),
    streaks,
  };
}
export function cleanKnife(raw: unknown, d: KnifePick): KnifePick {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (k: keyof KnifePick): number => {
    const v = r[k];
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < KNIFE_COUNT[k] ? v : d[k];
  };
  return { kind: pick('kind'), skin: pick('skin') };
}
/** Highest number of a gun skin: five of its own, then the series. */
export const SKIN_MAX = 13;
export const cleanSkin = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= SKIN_MAX ? v : 0);
export const cleanGun = (raw: unknown, slot: 'primary' | 'secondary', fallback: WeaponId): WeaponId =>
  one(raw, slot === 'primary' ? FIRST_IDS : SECONDARY_IDS, fallback);
/** Two different guns: the second one gives way. */
export const otherGun = (first: WeaponId, second: WeaponId): WeaponId =>
  first === second ? SECONDARY_IDS[(SECONDARY_IDS.indexOf(second) + 1) % SECONDARY_IDS.length] : second;
