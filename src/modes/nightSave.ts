import type { Match } from '../sim/Match';

/** Stand-in until the rules bring their own: remembers the round and the account of whoever plays alone. */
interface Save {
  round: number;
  points: number;
}
export function snapshot(m: Match): unknown {
  return { round: m.state.round, points: m.people()[0]?.points ?? 0 } satisfies Save;
}
export function restore(m: Match, data: unknown): void {
  const s = data as Partial<Save>;
  for (const a of m.people()) a.points = Number(s.points) || a.points;
}
