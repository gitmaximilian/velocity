import { clamp } from '../core/Rng';
import type { Difficulty, MapId, StreakId, Vec3, WeaponId } from '../core/types';
import { PLAYABLE } from '../maps';
import { MAX_PLANKS } from '../maps/World';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import { STREAKS } from '../weapons/Kit';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { isWonder } from '../weapons/WonderDefs';
import { goodOf, type GoodId, type Wares } from './goods';
import { Night } from './night';
import { SENTRIES } from './nightMarket';
import { grenadeCap, tierOf } from './nightPerks';
import { fit, armourAt, sentryPower } from './nightWorks';

export const SAVE_VERSION = 1;

/** A run alone, as it was at the start of a round. Plain JSON, so it can be stored as it is. */
export interface NightSave {
  v: typeof SAVE_VERSION;
  /** The match to build before `restore`: same map, same seed, or jobs and box are others. */
  map: MapId;
  difficulty: Difficulty;
  seed: number;
  round: number;
  shift: number;
  /** Steps of the jobs of this shift that are done. */
  step: number;
  terms: { cheaper: number; rest: number; luck: number; second: boolean };
  gates: string[];
  planks: number[];
  team: Wares;
  sentries: { p: Vec3; yaw: number }[];
  mines: Vec3[];
  me: {
    points: number;
    wares: Wares;
    /** In the order of the slots. */
    guns: { id: WeaponId; skin?: number }[];
    /** Upgrades of every gun ever held. */
    gunWares: Partial<Record<WeaponId, Wares>>;
    grenades: number;
    tacticals: number;
    armour: number;
    phoenix: number;
    calls: Partial<Record<StreakId, number>>;
    /** The one free second chance is gone. */
    second: boolean;
    /** Rolls of the box since the last wonder gun. */
    dry: number;
    kills: number;
    headshots: number;
    deaths: number;
    shots: number;
    hits: number;
    damage: number;
  };
}

/**
 * Takes the run down. Call it on the banner `round`: everything of the new round is set by then and nothing has happened yet.
 * Null in other modes, with more than one player, on a machine that does not decide, and when the run is over.
 */
export function snapshot(m: Match): NightSave | null {
  const all = m.people();
  const a = all[0];
  const s = m.state;
  if (!(m.mode instanceof Night) || !m.authority || all.length !== 1 || !a.alive || m.over || s.phase !== 'live') return null;
  const save: NightSave = {
    v: SAVE_VERSION,
    map: m.cfg.mapId,
    difficulty: m.cfg.difficulty,
    seed: m.cfg.seed,
    round: s.round,
    shift: s.shift ?? 0,
    step: s.quest?.step ?? 0,
    terms: {
      cheaper: s.terms?.cheaper ?? 0,
      rest: s.terms?.rest ?? 0,
      luck: s.terms?.luck ?? 0,
      second: !!s.terms?.second,
    },
    gates: m.world.gates.filter((g) => g.open).map((g) => g.def.id),
    planks: m.world.barricades.map((b) => b.planks),
    team: { ...s.team },
    sentries: m.arsenal.fixed.map((u) => ({ p: u.p, yaw: u.yaw })),
    mines: m.arsenal.units.filter((u) => u.kind === 'mine').map((u) => u.p),
    me: {
      points: a.points,
      wares: a.wares,
      guns: a.guns,
      gunWares: Object.fromEntries(a.gunWares),
      grenades: a.grenades,
      tacticals: a.tacticals,
      armour: a.armour,
      phoenix: a.phoenix,
      calls: a.calls,
      second: m.selfRevives.has(a.id),
      dry: s.dry?.[a.id] ?? 0,
      kills: a.kills,
      headshots: a.headshots,
      deaths: a.deaths,
      shots: a.shots,
      hits: a.hits,
      damage: a.damage,
    },
  };
  // A copy: the run goes on and must not change what was taken down
  return JSON.parse(JSON.stringify(save)) as NightSave;
}

// ---- reading ---------------------------------------------------------------------

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
const real = (v: unknown, lo: number, hi: number, fallback = lo): number =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const whole = (v: unknown, lo: number, hi: number, fallback = lo): number => Math.floor(real(v, lo, hi, fallback));
const vec = (v: unknown): Vec3 | null =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Math.abs(n) < 1000) ? [v[0], v[1], v[2]] : null;
const isGun = (v: unknown): v is WeaponId => typeof v === 'string' && Object.hasOwn(WEAPON_DEFS, v);
/** Nobody gets further than this, and above it the numbers would leave what a computer can count. */
const TOP = { round: 100_000, level: 1500, points: 1e200 };

type Kind = 'gun' | 'team' | 'own';
/** Known goods only, on the shelf they belong to, and never above their highest level. */
export function cleanWares(raw: unknown, kind: Kind): Wares {
  const out: Wares = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    const g = goodOf(k as GoodId);
    if (!g || (g.gun ? 'gun' : g.team ? 'team' : 'own') !== kind) continue;
    const n = whole(v, 0, g.max ?? TOP.level);
    if (n > 0) out[g.id] = n;
  }
  return out;
}
const LEVELS: readonly Difficulty[] = ['recruit', 'mercenary', 'veteran'];

/**
 * Whatever comes out of the store, a sound run or null. Null means there is nothing to go on with: another version, no map,
 * no gun. Everything else that is wrong is put right. `maps`: where it may have been, by default every map there is.
 */
export function readSave(raw: unknown, maps: readonly string[] = PLAYABLE): NightSave | null {
  const r = obj(raw);
  const me = obj(r.me);
  if (r.v !== SAVE_VERSION || typeof r.map !== 'string' || !maps.includes(r.map)) return null;
  if (typeof r.round !== 'number' || !(r.round >= 1)) return null;
  const guns: NightSave['me']['guns'] = [];
  for (const g of list(me.guns, 2)) {
    const { id, skin } = obj(g);
    if (!isGun(id) || guns.some((x) => x.id === id)) continue;
    guns.push(typeof skin === 'number' && !isWonder(id) ? { id, skin: whole(skin, 0, 5) } : { id });
  }
  if (!guns.length) return null;
  const gunWares: NightSave['me']['gunWares'] = {};
  for (const [id, w] of Object.entries(obj(me.gunWares))) {
    if (!isGun(id)) continue;
    const c = cleanWares(w, 'gun');
    c.refill = c.overclock ?? 0;
    gunWares[id] = c;
  }
  const calls: NightSave['me']['calls'] = {};
  for (const [k, n] of Object.entries(obj(me.calls)))
    if (STREAKS.includes(k as StreakId) && goodOf(`call_${k as StreakId}`) && whole(n, 0, 5) > 0) calls[k as StreakId] = whole(n, 0, 5);
  const terms = obj(r.terms);
  const round = whole(r.round, 1, TOP.round);
  const wares = cleanWares(me.wares, 'own');
  return {
    v: SAVE_VERSION,
    map: r.map as MapId,
    difficulty: LEVELS.includes(r.difficulty as Difficulty) ? (r.difficulty as Difficulty) : 'mercenary',
    seed: whole(r.seed, 0, 2 ** 32, 1),
    round,
    // No shift is shorter than five rounds, except the first
    shift: whole(r.shift, 0, Math.ceil(round / 5) + 1),
    step: whole(r.step, 0, 20),
    terms: {
      cheaper: real(terms.cheaper, 0, 0.5),
      rest: real(terms.rest, 0, 60),
      luck: whole(terms.luck, 0, 10),
      second: terms.second === true,
    },
    gates: list(r.gates, 40).filter((g): g is string => typeof g === 'string' && g.length < 40),
    planks: list(r.planks, 40).map((n) => whole(n, 0, MAX_PLANKS)),
    team: cleanWares(r.team, 'team'),
    sentries: list(r.sentries, SENTRIES).flatMap((u) => {
      const p = vec(obj(u).p);
      return p ? [{ p, yaw: real(obj(u).yaw, -7, 7, 0) }] : [];
    }),
    mines: list(r.mines, 12)
      .map(vec)
      .filter((p) => p !== null),
    me: {
      points: real(me.points, 0, TOP.points),
      wares,
      guns,
      gunWares,
      grenades: whole(me.grenades, 0, 4 + 2 * (wares.perk_grenadier ?? 0), 1),
      tacticals: whole(me.tacticals, 0, 2, 1),
      armour: real(me.armour, 0, armourAt(round)),
      phoenix: whole(me.phoenix, 0, 3),
      calls,
      second: me.second !== false,
      dry: whole(me.dry, 0, 1000),
      kills: whole(me.kills, 0, 1e9),
      headshots: whole(me.headshots, 0, 1e9),
      deaths: whole(me.deaths, 0, 1e6),
      shots: whole(me.shots, 0, 1e9),
      hits: whole(me.hits, 0, 1e9),
      damage: real(me.damage, 0, TOP.points),
    },
  };
}

/**
 * Goes on with a run. Build the match with the map, difficulty and seed of the save, add the player, call `begin`, then this.
 * The round starts anew after the countdown. False when the save does not fit this match: then it simply is a new run.
 */
export function restore(m: Match, raw: unknown): boolean {
  const save = readSave(raw, [m.cfg.mapId]);
  const a = m.people()[0];
  if (!save || !a || !(m.mode instanceof Night) || !m.authority) return false;
  const s = m.state;
  s.round = save.round;
  s.shift = save.shift;
  s.terms = save.terms;
  s.team = save.team;
  for (const g of m.world.gates) m.setGate(g.def.id, save.gates.includes(g.def.id));
  for (const b of m.world.barricades) m.setPlanks(b.id, save.planks[b.id] ?? MAX_PLANKS);
  s.dry = { [a.id]: save.me.dry };
  carry(m, a, save.me);
  const power = sentryPower(save.team.sentry ?? 1);
  if (save.team.sentry) for (const u of save.sentries) if (inside(m, u.p)) m.arsenal.station(a, power, u);
  for (const p of save.mines) if (inside(m, p)) m.arsenal.layAt(a, p);
  m.mode.jobs.start(m, save.step);
  m.mode.first = save.round;
  // Shows guns and place to whoever draws
  m.respawnNow(a);
  a.grenades = save.me.grenades;
  a.tacticals = save.me.tacticals;
  return true;
}
function carry(m: Match, a: Actor, me: NightSave['me']): void {
  Object.assign(a, {
    points: me.points,
    wares: me.wares,
    guns: me.guns,
    gunWares: new Map(Object.entries(me.gunWares) as [WeaponId, Wares][]),
    armour: me.armour,
    phoenix: me.phoenix,
    calls: me.calls,
    kills: me.kills,
    headshots: me.headshots,
    deaths: me.deaths,
    shots: me.shots,
    hits: me.hits,
    damage: me.damage,
  });
  if (me.second) m.selfRevives.add(a.id);
  a.grenades = Math.min(a.grenades, grenadeCap(a));
  a.weapon = me.guns[0].id;
  a.tier = tierOf(a);
  fit(a);
}
const inside = (m: Match, p: Vec3): boolean => {
  const b = m.world.def.bounds;
  return p[0] > b.minX && p[0] < b.maxX && p[2] > b.minZ && p[2] < b.maxZ && p[1] > m.world.col.killPlaneY;
};
