import { Rng } from './Rng';
import type { MapId, ModeId, WeaponId } from './types';
import { type Goal, type Progress } from './Storage';
import { isPvp } from './types';

export interface MatchResult {
  map: MapId;
  mode: ModeId;
  kills: number;
  deaths: number;
  assists: number;
  heads: number;
  shots: number;
  hits: number;
  won: boolean;
  seconds: number;
  bestStreak: number;
  topSpeed: number;
  round: number;
  slideKills: number;
  airKills: number;
  weaponKills: Partial<Record<WeaponId, number>>;
  /** Night shift: shifts finished and points earned in this run. */
  shift?: number;
  points?: number;
}
type Part = 'kills' | 'help' | 'end' | 'time' | 'goals' | 'series';
type RecordId = 'map' | 'streak' | 'speed' | 'round' | 'shift' | 'points';
export interface Reward {
  xp: number;
  /** Where the points come from, in the order they are shown. */
  parts: [Part, number][];
  /** Wins in a row, this one included. */
  series: number;
  /** Outfits that came with the new level. */
  outfits: number[];
  records: RecordId[];
  level: number;
  levelsUp: number;
  goals: string[];
}

/** Every level costs a little more than the one before. */
export function levelOf(xp: number): { level: number; into: number; need: number } {
  let level = 1;
  let rest = xp;
  let need = 800;
  while (rest >= need) {
    rest -= need;
    level++;
    need = 800 + (level - 1) * 160;
  }
  return { level, into: rest, need };
}
/** What the arms wear. The first one is for everybody, the others come with the levels. */
export const OUTFITS = [
  { level: 1, glove: 0x39424b, sleeve: 0x2d3f52, panel: 0xe4e8ea, strap: 0xff4b1f },
  { level: 3, glove: 0x2b333b, sleeve: 0xdfe5e8, panel: 0x22303c, strap: 0x2f5bff },
  { level: 6, glove: 0x20282f, sleeve: 0x2450dc, panel: 0xf1f4f5, strap: 0xf1f4f5 },
  { level: 10, glove: 0x2b333b, sleeve: 0xff4b1f, panel: 0x22303c, strap: 0xf1f4f5 },
  { level: 15, glove: 0x22303c, sleeve: 0xffc21a, panel: 0x22303c, strap: 0x22303c },
  { level: 20, glove: 0xe4e8ea, sleeve: 0x12a877, panel: 0xe4e8ea, strap: 0x0b5f49 },
  { level: 30, glove: 0x181d22, sleeve: 0x20262c, panel: 0xff3fa4, strap: 0xff3fa4 },
  { level: 40, glove: 0x181d22, sleeve: 0xe9ecee, panel: 0xd9a531, strap: 0xd9a531 },
] as const;
/** The outfit that is worn, or the first one if the level does not allow it. */
export const outfitOf = (p: Progress): number => (levelOf(p.xp).level >= (OUTFITS[p.outfit]?.level ?? Infinity) ? p.outfit : 0);
/** Every win in a row is worth a tenth more, up to half. */
export const seriesBonus = (series: number): number => Math.min(0.5, Math.max(0, series - 1) * 0.1);

type Key = 'kills' | 'heads' | 'slideKills' | 'airKills' | 'wins' | 'matches' | 'assists' | 'round' | 'modes';
interface GoalDef {
  id: string;
  key: Key;
  need: number;
  xp: number;
}
const DAILY: GoalDef[] = [
  { id: 'd_kills', key: 'kills', need: 25, xp: 600 },
  { id: 'd_heads', key: 'heads', need: 8, xp: 600 },
  { id: 'd_slide', key: 'slideKills', need: 4, xp: 700 },
  { id: 'd_air', key: 'airKills', need: 3, xp: 700 },
  { id: 'd_wins', key: 'wins', need: 2, xp: 700 },
  { id: 'd_assists', key: 'assists', need: 6, xp: 500 },
  { id: 'd_round', key: 'round', need: 6, xp: 700 },
  { id: 'd_matches', key: 'matches', need: 3, xp: 500 },
];
const WEEKLY: GoalDef[] = [
  { id: 'w_kills', key: 'kills', need: 200, xp: 3000 },
  { id: 'w_heads', key: 'heads', need: 60, xp: 3000 },
  { id: 'w_wins', key: 'wins', need: 10, xp: 3500 },
  { id: 'w_slide', key: 'slideKills', need: 25, xp: 3000 },
  { id: 'w_round', key: 'round', need: 12, xp: 3500 },
];
const ALL = [...DAILY, ...WEEKLY];
export const goalDef = (id: string): GoalDef | undefined => ALL.find((g) => g.id === id);

function pick(list: GoalDef[], n: number, seed: number): Goal[] {
  const r = new Rng(seed);
  return [...list]
    .map((g) => ({ g, k: r.next() }))
    .sort((a, b) => a.k - b.k)
    .slice(0, n)
    .map(({ g }) => ({ id: g.id, n: 0, need: g.need, done: false }));
}
export function refreshGoals(p: Progress, now = new Date()): void {
  const day = Math.floor(now.getTime() / 86400000);
  const week = Math.floor((day + 3) / 7);
  if (p.day !== day) {
    p.day = day;
    p.daily = pick(DAILY, 3, day);
  }
  if (p.week !== week) {
    p.week = week;
    p.weekly = pick(WEEKLY, 2, week * 7 + 1);
  }
}

export function applyMatch(p: Progress, r: MatchResult, now = new Date()): Reward {
  refreshGoals(p, now);
  const before = levelOf(p.xp).level;
  // Only rounds against opponents count for the series, a quiet run does not end it
  if (isPvp(r.mode)) p.series = r.won ? p.series + 1 : 0;
  const parts: Record<Part, number> = {
    kills: r.kills * (r.mode === 'zombies' ? 12 : 50),
    help: r.assists * 25 + r.heads * 15,
    end: r.won ? 400 : 120,
    time: Math.min(600, Math.round(r.seconds)),
    goals: 0,
    series: 0,
  };
  if (isPvp(r.mode) && r.won) parts.series = Math.round((parts.kills + parts.help + parts.end + parts.time) * seriesBonus(p.series));
  const out: Reward = { xp: 0, parts: [], series: p.series, outfits: [], records: [], level: 0, levelsUp: 0, goals: [] };
  const add: Record<Key, number> = {
    kills: r.kills,
    heads: r.heads,
    slideKills: r.slideKills,
    airKills: r.airKills,
    wins: r.won ? 1 : 0,
    matches: 1,
    assists: r.assists,
    round: r.round,
    modes: 1,
  };
  for (const g of [...p.daily, ...p.weekly]) {
    const d = goalDef(g.id);
    if (!d || g.done) continue;
    g.n = d.key === 'round' ? Math.max(g.n, add.round) : g.n + add[d.key];
    if (g.n >= g.need) {
      g.n = g.need;
      g.done = true;
      parts.goals += d.xp;
      out.goals.push(g.id);
    }
  }
  for (const [id, n] of Object.entries(r.weaponKills) as [WeaponId, number][]) {
    p.mastery[id] = (p.mastery[id] ?? 0) + n;
  }
  const t = p.totals;
  // The first round ever is no record
  if (t.matches > 0) {
    const old = p.maps[r.map]?.kills ?? 0;
    if (r.mode !== 'zombies' && old > 0 && r.kills > old) out.records.push('map');
    const top = p.maps[r.map]?.round ?? 0;
    if (r.mode === 'zombies' && top > 0 && r.round > top) out.records.push('round');
    for (const k of ['shift', 'points'] as const) {
      const old = p.maps[r.map]?.[k] ?? 0;
      if (r.mode === 'zombies' && old > 0 && (r[k] ?? 0) > old) out.records.push(k);
    }
    if (r.bestStreak > t.bestStreak) out.records.push('streak');
    if (Math.round(r.topSpeed) > t.topSpeed) out.records.push('speed');
  }
  t.kills += r.kills;
  t.deaths += r.deaths;
  t.heads += r.heads;
  t.shots += r.shots;
  t.hits += r.hits;
  t.wins += r.won ? 1 : 0;
  t.matches++;
  t.seconds += Math.round(r.seconds);
  t.bestStreak = Math.max(t.bestStreak, r.bestStreak);
  t.topSpeed = Math.max(t.topSpeed, Math.round(r.topSpeed));
  p.history.push({
    d: now.getTime(),
    map: r.map,
    mode: r.mode,
    kills: r.kills,
    deaths: r.deaths,
    acc: r.shots ? r.hits / r.shots : 0,
    top: Math.round(r.topSpeed),
    won: r.won,
  });
  p.history = p.history.slice(-30);
  const m = (p.maps[r.map] ??= { parcours: null, round: 0, kills: 0 });
  if (r.mode === 'zombies') {
    m.round = Math.max(m.round, r.round);
    for (const k of ['shift', 'points'] as const) if (r[k]) m[k] = Math.max(m[k] ?? 0, Math.floor(r[k]));
  } else m.kills = Math.max(m.kills, r.kills);
  out.parts = (Object.entries(parts) as [Part, number][]).filter(([, n]) => n > 0);
  out.xp = out.parts.reduce((n, [, x]) => n + x, 0);
  p.xp += out.xp;
  out.level = levelOf(p.xp).level;
  out.levelsUp = out.level - before;
  out.outfits = OUTFITS.flatMap((o, i) => (o.level > before && o.level <= out.level ? [i] : []));
  return out;
}
