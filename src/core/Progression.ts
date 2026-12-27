import { Rng } from './Rng';
import type { MapId, ModeId, WeaponId } from './types';
import { type Goal, type Progress } from './Storage';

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
}
export interface Reward {
  xp: number;
  level: number;
  levelsUp: number;
  goals: string[];
  camos: { id: WeaponId; tier: number }[];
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
/** Kills for the finishes: painted, carbon, signal, gold. */
export const CAMO_STEPS = [25, 75, 180, 400];
export const camoTier = (kills: number): number => CAMO_STEPS.filter((n) => kills >= n).length;

type Key = 'kills' | 'heads' | 'slideKills' | 'airKills' | 'wins' | 'matches' | 'assists' | 'round' | 'modes';
interface GoalDef {
  id: string;
  key: Key;
  need: number;
  xp: number;
}
export const DAILY: GoalDef[] = [
  { id: 'd_kills', key: 'kills', need: 25, xp: 600 },
  { id: 'd_heads', key: 'heads', need: 8, xp: 600 },
  { id: 'd_slide', key: 'slideKills', need: 4, xp: 700 },
  { id: 'd_air', key: 'airKills', need: 3, xp: 700 },
  { id: 'd_wins', key: 'wins', need: 2, xp: 700 },
  { id: 'd_assists', key: 'assists', need: 6, xp: 500 },
  { id: 'd_round', key: 'round', need: 6, xp: 700 },
  { id: 'd_matches', key: 'matches', need: 3, xp: 500 },
];
export const WEEKLY: GoalDef[] = [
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
  let xp =
    r.kills * (r.mode === 'zombies' ? 12 : 50) + r.assists * 25 + r.heads * 15 + (r.won ? 400 : 120) + Math.min(600, Math.round(r.seconds));
  const out: Reward = { xp: 0, level: 0, levelsUp: 0, goals: [], camos: [] };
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
      xp += d.xp;
      out.goals.push(g.id);
    }
  }
  for (const [id, n] of Object.entries(r.weaponKills) as [WeaponId, number][]) {
    const old = p.mastery[id] ?? 0;
    p.mastery[id] = old + n;
    if (camoTier(old + n) > camoTier(old)) {
      p.camo[id] = camoTier(old + n);
      out.camos.push({ id, tier: camoTier(old + n) });
    }
  }
  const t = p.totals;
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
  if (r.mode === 'zombies') m.round = Math.max(m.round, r.round);
  else m.kills = Math.max(m.kills, r.kills);
  p.xp += xp;
  out.xp = xp;
  out.level = levelOf(p.xp).level;
  out.levelsUp = out.level - before;
  return out;
}
