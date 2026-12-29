import type { MatchConfig, ModeId } from '../core/types';

/** What a room or a single player can set for a match. The first of `goals` and `minutes` that is marked is the usual one. */
interface Range {
  /** Points, frags or rounds that win. */
  goals?: { of: readonly number[]; usual: number };
  minutes?: { of: readonly number[]; usual: number };
  bots?: boolean;
}
const MINUTES = [5, 10, 15, 20] as const;
const RANGES: Partial<Record<ModeId, Range>> = {
  ffa: { bots: true, goals: { of: [10, 25, 50, 75], usual: 25 }, minutes: { of: MINUTES, usual: 10 } },
  tdm: { bots: true, goals: { of: [25, 50, 75, 100], usual: 50 }, minutes: { of: MINUTES, usual: 10 } },
  domination: { bots: true, goals: { of: [75, 150, 200, 300], usual: 150 }, minutes: { of: [6, 12, 18, 24], usual: 12 } },
  elimination: { bots: true, goals: { of: [3, 6, 9, 12], usual: 6 } },
  gunladder: { bots: true, minutes: { of: [6, 12, 18, 24], usual: 12 } },
  duel: { goals: { of: [5, 10, 15, 20], usual: 10 }, minutes: { of: [4, 7, 10, 15], usual: 7 } },
};
export const MAX_BOTS = 11;
export const USUAL_BOTS = 7;

export const rangeOf = (mode: ModeId): Range => RANGES[mode] ?? {};
const oneOf = (v: unknown, r: Range['goals']): number => (r && r.of.includes(v as number) ? (v as number) : (r?.usual ?? 0));

export interface Rules {
  bots: number;
  goal: number;
  minutes: number;
}
/** The rules a match really has. Whatever a file or somebody else claims, only known values get through. */
export function rulesOf(c: Pick<MatchConfig, 'mode' | 'bots' | 'goal' | 'minutes'>): Rules {
  const r = rangeOf(c.mode);
  const bots = Number.isFinite(c.bots) ? Math.min(MAX_BOTS, Math.max(0, Math.round(c.bots))) : USUAL_BOTS;
  return { bots, goal: oneOf(c.goal, r.goals), minutes: oneOf(c.minutes, r.minutes) };
}
