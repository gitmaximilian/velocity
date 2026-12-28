import type { Difficulty, MatchConfig, ModeId, MapId } from '../src/core/types';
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

/** Seconds until bots kill somebody who only runs left and right in the open, 20 at most. */
export function duel(difficulty: Difficulty, bots: number, distance: number, seed: number): number {
  const m = match(config('tdm', 'gemeindebau', { difficulty, bots, seed }));
  const me = m.addPlayer('me', 'Me');
  m.begin();
  m.state.phase = 'live';
  const col = m.world.col;
  const list = [...m.bots.values()];
  const open = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) =>
    col.canSee(a.x, a.y + 1.5, a.z, b.x, b.y + 1.2, b.z);
  // A place with room to both sides and one bot after the other in view
  for (let i = 0; i < 4000; i++) {
    const p = m.nav.nodes[m.rng.int(m.nav.nodes.length)];
    if (!open(p, { ...p, x: p.x + 2.6 }) || !open(p, { ...p, x: p.x - 2.6 })) continue;
    const near = m.nav.nodes.filter(
      (n) => Math.abs(Math.hypot(n.x - p.x, n.z - p.z) - distance) < 1.2 && Math.abs(n.y - p.y) < 1 && open(n, p)
    );
    if (near.length < bots) continue;
    me.team = 0;
    me.revive(p.x, p.y, p.z, 0);
    me.shield = 0;
    for (const b of list) {
      const n = m.rng.pick(near);
      b.a.team = 1;
      b.a.revive(n.x, n.y, n.z, Math.atan2(n.x - p.x, n.z - p.z));
      b.onSpawn();
      b.a.shield = 0;
    }
    let v = 5;
    for (let t = 0; t < 20; t += 1 / 60) {
      if (Math.abs(me.x + v / 60 - p.x) > 2.4) v = -v;
      me.x += v / 60;
      me.vx = v;
      for (const a of [me, ...list.map((b) => b.a)]) a.record(m.clock);
      m.tick(1 / 60);
      if (!me.alive) return t;
    }
    return 20;
  }
  throw new Error('no open place');
}
