import type { PlayResult } from './Play';
import type { MapTimes, Progress } from './Storage';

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
