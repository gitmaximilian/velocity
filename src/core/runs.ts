import type { Gear } from '../net/protocol';
import type { PlayResult } from './Play';
import type { Loadout, MapTimes, Progress } from './Storage';

export const gearOf = (l: Loadout): Gear => [l.primary, l.secondary].map((id) => ({ id, att: l.book[id] }));

/** Keeps the best time of a course, the ghost included. */
export function saveRun(p: Progress, r: PlayResult, daily: number | null): void {
  if (r.time === null || !r.best) return;
  if (daily !== null) p.dailyRun = { day: daily, time: r.time };
  else {
    const m: MapTimes = (p.maps[r.map] ??= { parcours: null, round: 0, kills: 0 });
    m.parcours = r.time;
    if (r.ghost) m.ghost = r.ghost;
  }
}
