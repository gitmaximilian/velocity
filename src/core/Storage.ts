import { WEAPON_ORDER, defaultAttachments } from '../weapons/WeaponDefs';
import { rulesOf } from '../modes/rules';
import { ATTACHMENTS, SLOTS } from '../weapons/AttachmentDefs';
import {
  cleanGun,
  cleanKnife,
  otherGun,
  cleanPicks,
  cleanStart,
  defaultClasses,
  defaultNight,
  type ClassSlot,
  type Kit,
  type KnifePick,
} from '../weapons/Kit';
import { HINTS, type HintId } from './Hints';
import { DEFAULT_BINDINGS, type Action, type Bindings } from './InputManager';
import { clamp } from './Rng';
import type { Difficulty, MapId, MatchConfig, ModeId, TimeOfDay, WeaponAttachments, WeaponId } from './types';
import { cleanShop, noTally, type Shop, type Tally } from './Workshop';

/** Guns that were replaced hand over their place in stored classes and counts. */
const NEW_GUNS: Record<string, string> = {
  kestrel: 'argon',
  hammer: 'karst',
  triton: 'trident',
  lynx: 'hush',
  wasp: 'dart',
  vesper: 'thud',
  sable: 'reel',
  swift: 'zip',
  breaker: 'gavel',
  rook: 'racket',
  mule: 'bison',
  anvil: 'torrent',
  pike: 'meridian',
  heron: 'tally',
  condor: 'monarch',
  lance: 'sparrow',
  finch: 'pip',
  raven: 'baron',
  fang: 'stitch',
  jay: 'trey',
  stub: 'stump',
};
const OLD_GUNS = new RegExp(`"(${Object.keys(NEW_GUNS).join('|')})"`, 'g');

export type Quality = 'auto' | 'low' | 'medium' | 'high' | 'ultra';
export type ColorMode = 'default' | 'deuter' | 'protan' | 'tritan';

export interface Settings {
  lang: 'de' | 'en';
  playerName: string;
  /** Centimetres are derived from this: 1.0 turns 0.126° per count. */
  sensitivity: number;
  adsSensitivity: number;
  scopeSensitivity: number;
  padSensitivity: number;
  aimAssist: boolean;
  invertY: boolean;
  fov: number;
  speedFov: boolean;
  adsZoom: boolean;
  adsToggle: boolean;
  sprintToggle: boolean;
  autoTacSprint: boolean;
  cameraTilt: number;
  shake: number;
  hitStop: boolean;
  killcam: boolean;
  reducedMotion: boolean;
  volMaster: number;
  volSfx: number;
  volMusic: number;
  volUi: number;
  volAmbience: number;
  mono: boolean;
  subtitles: boolean;
  quality: Quality;
  dynamicRes: boolean;
  /** Frames per second to aim for, 0 is the rate of the screen. */
  targetFps: number;
  showFps: boolean;
  colorMode: ColorMode;
  highContrast: boolean;
  hudScale: number;
  crosshair: 'dynamic' | 'static' | 'dot';
  crossColor: 'white' | 'yellow' | 'green' | 'cyan' | 'pink';
  bindings: Bindings;
  tutorialDone: boolean;
  /** A hit closes the market of the night shift. */
  marketShut: boolean;
}

export interface MapTimes {
  parcours: number | null;
  /** Compact path of the best run: x, y, z per 0.1 s. */
  ghost?: number[];
  round: number;
  kills: number;
  /** Night shift: most shifts in one run, and most points earned in one. */
  shift?: number;
  points?: number;
}
export interface MatchSummary {
  d: number;
  map: MapId;
  mode: ModeId;
  kills: number;
  deaths: number;
  acc: number;
  top: number;
  won: boolean;
}
export interface Goal {
  id: string;
  n: number;
  need: number;
  done: boolean;
}
export interface Progress {
  xp: number;
  mastery: Partial<Record<WeaponId, number>>;
  /** The painting on each gun, 0 is the plain one. */
  skins: Partial<Record<WeaponId, number>>;
  /** Colours of gloves and sleeves, see `OUTFITS`. */
  outfit: number;
  /** Wins in a row. */
  series: number;
  day: number;
  week: number;
  daily: Goal[];
  weekly: Goal[];
  totals: {
    kills: number;
    deaths: number;
    heads: number;
    shots: number;
    hits: number;
    wins: number;
    matches: number;
    seconds: number;
    bestStreak: number;
    topSpeed: number;
  };
  history: MatchSummary[];
  maps: Partial<Record<MapId, MapTimes>>;
  dailyRun: { day: number; time: number | null };
}
export interface Loadout {
  active: number;
  classes: ClassSlot[];
  /** Only for the night shift: a pistol, a knife and throwables. */
  night: ClassSlot;
}
export const classOf = (l: Loadout): ClassSlot => l.classes[l.active];
export const partsOf = (c: ClassSlot, id: WeaponId): WeaponAttachments => c.book[id] ?? defaultAttachments(id);
export const kitOf = (c: ClassSlot, shop?: Shop, skins: Progress['skins'] = {}, night?: ClassSlot): Kit => ({
  guns: [c.primary, c.secondary].map((id) => ({ id, att: partsOf(c, id), ...(skins[id] && { skin: skins[id] }) })),
  lethal: c.lethal,
  tactical: c.tactical,
  perks: c.perks,
  streaks: c.streaks,
  ...(night && {
    night: {
      gun: night.secondary,
      lethal: night.lethal,
      tactical: night.tactical,
      ...(skins[night.secondary] && { skin: skins[night.secondary] }),
    },
  }),
  ...(shop && { shop }),
});

/** A night shift somebody plays alone, as it stood at the start of a round. */
export interface SavedRun {
  cfg: MatchConfig;
  round: number;
  /** When it was saved, in milliseconds. */
  at: number;
  tally: Tally;
  /** Points earned so far. */
  earned: number;
  /** Whatever `snapshot` in modes/nightSave wrote. */
  data: unknown;
}
/** What stays from night shifts: scrap, the workshop, and one run to go on with for each map. */
export interface NightBook {
  scrap: number;
  shop: Shop;
  runs: Partial<Record<MapId, SavedRun>>;
}

const KEYS = {
  settings: 'velocity.settings.v3',
  loadout: 'velocity.classes.v1',
  progress: 'velocity.progress.v1',
  maps: 'velocity.maps.v1',
  night: 'velocity.night.v1',
  pick: 'velocity.pick.v1',
  hints: 'velocity.hints.v1',
};

const DEFAULT_SETTINGS: Settings = {
  lang: 'en',
  playerName: '',
  sensitivity: 1,
  adsSensitivity: 0.75,
  scopeSensitivity: 0.45,
  padSensitivity: 1,
  aimAssist: true,
  invertY: false,
  fov: 100,
  speedFov: true,
  adsZoom: true,
  adsToggle: false,
  sprintToggle: false,
  autoTacSprint: true,
  cameraTilt: 1,
  shake: 1,
  hitStop: true,
  killcam: true,
  reducedMotion: false,
  volMaster: 0.7,
  volSfx: 1,
  volMusic: 0.55,
  volUi: 0.8,
  volAmbience: 0.7,
  mono: false,
  subtitles: false,
  quality: 'auto',
  dynamicRes: true,
  targetFps: 0,
  showFps: false,
  colorMode: 'default',
  highContrast: false,
  hudScale: 1,
  crosshair: 'dynamic',
  crossColor: 'white',
  bindings: DEFAULT_BINDINGS,
  tutorialDone: false,
  marketShut: true,
};

const OLD_PART: Record<string, string> = {
  acog: 'mid',
  sniper_scope: 'scope',
  cqb: 'short',
  tac_laser: 'laser',
  commando_grip: 'angled',
  merc_grip: 'vertical',
  fast_mag: 'fast',
  ext_mag: 'extended',
  high_velocity: 'velocity',
};
const OLD_MAP: Record<string, MapId> = { shoot_house: 'yard', highrise: 'skydeck', cargo_docks: 'pier', gemeindebau: 'gemeindebau' };

function read<T>(key: string): Partial<T> | null {
  try {
    const raw = localStorage.getItem(key);
    const v: unknown = raw ? JSON.parse(raw.replace(OLD_GUNS, (_, id: string) => `"${NEW_GUNS[id]}"`)) : null;
    return v && typeof v === 'object' ? (v as Partial<T>) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    // Private windows and full disks: the game works without saved data
  }
}

/** Letters, digits and a few signs. Names travel to other players, so nothing else gets through. */
export function cleanName(raw: unknown, fallback = 'Guest'): string {
  const s = String(raw ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return s || fallback;
}

export function sanitizeAttachments(id: WeaponId, raw: unknown): WeaponAttachments {
  const out = defaultAttachments(id) as unknown as Record<string, string>;
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  for (const slot of SLOTS) {
    const v = OLD_PART[String(src[slot])] ?? String(src[slot]);
    if (v in ATTACHMENTS[slot]) out[slot] = v;
  }
  return out as unknown as WeaponAttachments;
}

const RANGES: Partial<Record<keyof Settings, [number, number]>> = {
  sensitivity: [0.05, 6],
  adsSensitivity: [0.1, 2],
  scopeSensitivity: [0.1, 2],
  padSensitivity: [0.2, 3],
  fov: [70, 120],
  cameraTilt: [0, 1.5],
  shake: [0, 1],
  volMaster: [0, 1],
  volSfx: [0, 1],
  volMusic: [0, 1],
  volUi: [0, 1],
  volAmbience: [0, 1],
  hudScale: [0.7, 1.5],
  targetFps: [0, 360],
};

export function loadSettings(): Settings {
  const s: Settings = structuredClone(DEFAULT_SETTINGS);
  const saved = read<Settings>(KEYS.settings);
  if (saved) {
    for (const k of Object.keys(s) as (keyof Settings)[]) {
      const v = saved[k];
      if (k !== 'bindings' && typeof v === typeof s[k]) (s as unknown as Record<string, unknown>)[k] = v;
    }
    for (const a of Object.keys(s.bindings) as Action[]) {
      const b = saved.bindings?.[a];
      if (Array.isArray(b) && b.every((c) => typeof c === 'string')) s.bindings[a] = b.slice(0, 4);
    }
    // The knife took 3, the streaks moved up by one
    if (saved.bindings && !saved.bindings.slot3 && s.bindings.streak1.includes('Digit3'))
      for (const k of ['streak1', 'streak2', 'streak3'] as const) s.bindings[k] = [...DEFAULT_BINDINGS[k]];
    // Looking at the gun moved to F, where it takes turns with doors and stations
    if (s.bindings.inspect.join() === 'KeyI' && s.bindings.use.includes('KeyF')) s.bindings.inspect = [...DEFAULT_BINDINGS.inspect];
    // The pulse moved to X, marking keeps the middle mouse button and gets H
    if (s.bindings.ping.includes('KeyX') && (!saved.bindings?.pulse || s.bindings.pulse.join() === 'KeyH')) {
      s.bindings.pulse = ['KeyX'];
      s.bindings.ping = s.bindings.ping.map((c) => (c === 'KeyX' ? 'KeyH' : c));
    }
  } else {
    const old = read<{
      playerName: string;
      sensitivity: number;
      adsSensitivity: number;
      fov: number;
      volume: number;
      tutorialCompleted: boolean;
    }>('mv_alpine_settings_v2');
    if (old) {
      s.playerName = old.playerName === 'ALPINE-01' ? '' : (old.playerName ?? '');
      s.sensitivity = old.sensitivity ?? 1;
      s.adsSensitivity = old.adsSensitivity ?? s.adsSensitivity;
      s.fov = old.fov ?? s.fov;
      s.volMaster = old.volume ?? s.volMaster;
      s.tutorialDone = !!old.tutorialCompleted;
    } else if (typeof matchMedia !== 'undefined') s.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  // Earlier versions followed the browser; German is a choice now
  if (s.lang !== 'de') s.lang = 'en';
  for (const [k, [a, b]] of Object.entries(RANGES)) {
    const rec = s as unknown as Record<string, number>;
    rec[k] = Number.isFinite(rec[k]) ? clamp(rec[k], a, b) : (DEFAULT_SETTINGS as unknown as Record<string, number>)[k];
  }
  s.playerName = cleanName(s.playerName, `Guest ${100 + Math.floor(Math.random() * 900)}`);
  return s;
}
export const saveSettings = (s: Settings): void => write(KEYS.settings, s);

/** Fills gaps in stored classes, so an old or damaged file still gives five usable ones. `knife` is for classes without one. */
export function cleanLoadout(raw: unknown, knife?: KnifePick): Loadout {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { active?: unknown; classes?: unknown; night?: unknown };
  const list = Array.isArray(r.classes) ? r.classes : [];
  const classes = defaultClasses().map((d, i) => {
    const c = (list[i] && typeof list[i] === 'object' ? list[i] : {}) as Partial<ClassSlot>;
    const book: ClassSlot['book'] = {};
    for (const id of WEAPON_ORDER) if (c.book?.[id]) book[id] = sanitizeAttachments(id, c.book[id]);
    const primary = cleanGun(c.primary, 'primary', d.primary);
    return {
      name: cleanName(c.name, d.name),
      primary,
      secondary: otherGun(primary, cleanGun(c.secondary, 'secondary', d.secondary)),
      book,
      knife: cleanKnife(c.knife, knife ?? d.knife),
      ...cleanPicks(c, d),
    };
  });
  const active = clamp(Math.floor(Number(r.active) || 0), 0, classes.length - 1);
  // Whoever has none yet keeps the knife and the throwables of the class in use
  const n = (r.night && typeof r.night === 'object' ? r.night : { ...classes[active], secondary: 'pip' }) as Partial<ClassSlot>;
  const d = defaultNight();
  const night = { ...d, secondary: cleanStart(n.secondary), knife: cleanKnife(n.knife, d.knife), ...cleanPicks(n, d) };
  return { active, classes, night };
}
export function loadLoadout(): Loadout {
  const saved = read<Loadout>(KEYS.loadout);
  // Earlier versions had one knife for all classes, stored with the progress
  const was = read<{ knife: unknown }>(KEYS.progress)?.knife;
  const knife = was && typeof was === 'object' ? cleanKnife(was, { kind: 0, skin: 0 }) : undefined;
  const l = saved ? cleanLoadout(saved, knife) : firstLoadout(knife);
  // Kept at once, because the progress loses that knife the next time it is saved
  if (knife) saveLoadout(l);
  return l;
}
function firstLoadout(knife?: KnifePick): Loadout {
  // The single loadout of earlier versions becomes the first class
  const l = cleanLoadout(null, knife);
  const old = read<{ primary: WeaponId; secondary: WeaponId; book: ClassSlot['book'] }>('velocity.loadout.v2');
  if (old) l.classes[0] = cleanLoadout({ classes: [old] }, knife).classes[0];
  return l;
}
export const saveLoadout = (l: Loadout): void => write(KEYS.loadout, l);

export function emptyProgress(): Progress {
  return {
    xp: 0,
    mastery: {},
    skins: {},
    outfit: 0,
    series: 0,
    day: 0,
    week: 0,
    daily: [],
    weekly: [],
    totals: { kills: 0, deaths: 0, heads: 0, shots: 0, hits: 0, wins: 0, matches: 0, seconds: 0, bestStreak: 0, topSpeed: 0 },
    history: [],
    maps: {},
    dailyRun: { day: 0, time: null },
  };
}
export function loadProgress(): Progress {
  const p: Progress & { knife?: unknown } = { ...emptyProgress(), ...read<Progress>(KEYS.progress) };
  // Belongs to the classes now, see `loadLoadout`
  delete p.knife;
  p.totals = { ...emptyProgress().totals, ...p.totals };
  const old = read<Record<string, { mpBestKills: number; zombiesBestRound: number }>>('mv_alpine_records_v1');
  if (old) {
    for (const [k, v] of Object.entries(old)) {
      const id = OLD_MAP[k];
      // Old course times used a random order and cannot be compared
      if (id && v && !p.maps[id]) p.maps[id] = { parcours: null, round: v.zombiesBestRound ?? 0, kills: v.mpBestKills ?? 0 };
    }
  }
  return p;
}
export const saveProgress = (p: Progress): void => write(KEYS.progress, p);
export const loadCustomMaps = (): Record<string, unknown> => read<Record<string, unknown>>(KEYS.maps) ?? {};
export const saveCustomMaps = (m: Record<string, unknown>): void => write(KEYS.maps, m);

const count = (v: unknown, max = 1e9): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.floor(v), 0, max) : 0);
/** Keeps what is valid. A run that cannot be read is gone, everything else stays. */
export function cleanNight(raw: unknown): NightBook {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: NightBook = { scrap: count(r.scrap), shop: cleanShop(r.shop), runs: {} };
  const runs = (r.runs && typeof r.runs === 'object' ? r.runs : {}) as Record<string, Partial<SavedRun> | null>;
  for (const [map, v] of Object.entries(runs)) {
    // Maps made in the editor change, so a run on one of them is never stored
    if (!v || typeof v !== 'object' || !v.data || typeof v.data !== 'object' || v.cfg?.mapId !== map || v.cfg.mode !== 'zombies') continue;
    const round = count(v.round, 1e6);
    if (round < 1) continue;
    const t = (v.tally ?? {}) as Partial<Tally>;
    const tally = noTally();
    for (const k of Object.keys(tally) as (keyof Tally)[]) tally[k] = count(t[k], round);
    out.runs[map as MapId] = {
      cfg: { ...v.cfg, bots: 0, seed: count(v.cfg.seed), difficulty: cleanDifficulty(v.cfg.difficulty), time: cleanTime(v.cfg.time) },
      round,
      at: count(v.at, 1e15),
      tally,
      earned: typeof v.earned === 'number' && Number.isFinite(v.earned) ? Math.max(0, v.earned) : 0,
      data: v.data,
    };
  }
  return out;
}
export const loadNight = (): NightBook => cleanNight(read<NightBook>(KEYS.night));
export const saveNight = (n: NightBook): void => write(KEYS.night, n);

/** Lines of the first nights that were shown or are not needed any more. Only names that exist. */
export const cleanHints = (raw: unknown): Set<HintId> => new Set(Array.isArray(raw) ? HINTS.filter((id) => raw.includes(id)) : []);
export const loadHints = (): Set<HintId> => cleanHints(read(KEYS.hints));
export const saveHints = (seen: ReadonlySet<HintId>): void => write(KEYS.hints, [...seen]);
/** Has played so many night shifts that the lines of the first ones would only be in the way. */
export const knowsNight = (p: Progress): boolean =>
  Object.values(p.maps).some((m) => (m?.round ?? 0) >= 10) || p.history.filter((x) => x.mode === 'zombies').length >= 5;

const cleanDifficulty = (v: unknown): Difficulty => (v === 'recruit' || v === 'veteran' ? v : 'mercenary');
const cleanTime = (v: unknown): TimeOfDay => (v === 'day' || v === 'dusk' ? v : 'night');
const MENU_MODES: readonly ModeId[] = ['zombies', 'ffa', 'tdm', 'domination', 'elimination', 'gunladder', 'duel', 'parcours'];
/**
 * Mode and map chosen last. Whoever is new starts with the night shift; whoever has played before the choice was stored
 * keeps the mode that used to be the first one.
 */
export function loadPick(played: boolean, maps: readonly MapId[]): MatchConfig {
  const d: MatchConfig = played
    ? { mapId: 'gemeindebau', mode: 'tdm', difficulty: 'mercenary', bots: 7, time: 'day', seed: 1 }
    : { mapId: 'gemeindebau', mode: 'zombies', difficulty: 'mercenary', bots: 7, time: 'night', seed: 1 };
  const v = read<MatchConfig>(KEYS.pick);
  if (!v) return d;
  return {
    ...d,
    mapId: maps.includes(v.mapId as MapId) ? v.mapId! : d.mapId,
    mode: MENU_MODES.includes(v.mode as ModeId) ? v.mode! : d.mode,
    difficulty: cleanDifficulty(v.difficulty),
    time: cleanTime(v.time ?? d.time),
    ...rulesOf({
      mode: MENU_MODES.includes(v.mode as ModeId) ? v.mode! : d.mode,
      bots: typeof v.bots === 'number' ? Math.max(1, v.bots) : d.bots,
      goal: v.goal,
      minutes: v.minutes,
    }),
  };
}
export const savePick = ({ mapId, mode, difficulty, time, bots, goal, minutes }: MatchConfig): void =>
  write(KEYS.pick, { mapId, mode, difficulty, time, bots, goal, minutes });
