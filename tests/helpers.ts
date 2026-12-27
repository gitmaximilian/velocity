import type { MatchConfig, ModeId, MapId } from '../src/core/types';
import { getMap } from '../src/maps';
import { World } from '../src/maps/World';
import { createMode } from '../src/modes';
import type { SimEvent } from '../src/sim/events';
import { Match } from '../src/sim/Match';

export const config = (mode: ModeId = 'tdm', mapId: MapId = 'yard', extra: Partial<MatchConfig> = {}): MatchConfig => ({
  mapId,
  mode,
  difficulty: 'mercenary',
  bots: 7,
  time: 'day',
  seed: 11,
  ...extra,
});
export function world(mapId: MapId): World {
  const w = new World();
  w.load(getMap(mapId));
  return w;
}
export function match(cfg: MatchConfig, events: SimEvent[] = [], authority = true): Match {
  return new Match(cfg, world(cfg.mapId), createMode(cfg.mode), authority, (e) => events.push(e));
}
/** Match and physics run in step at 120 Hz. */
export function run(m: Match, seconds: number, each?: (t: number) => void): void {
  const n = Math.round(seconds * 120);
  for (let i = 0; i < n; i++) {
    m.tick(1 / 120);
    each?.(i / 120);
  }
}
