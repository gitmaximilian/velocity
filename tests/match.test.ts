import { describe, expect, it } from 'vitest';
import type { ModeId, PlayableMapId } from '../src/core/types';
import { PLAYABLE } from '../src/maps';
import type { SimEvent } from '../src/sim/events';
import { config, match, run, duel } from './helpers';

describe('matches with bots only', () => {
  it.each(PLAYABLE)(
    '%s: bots move, fight and stay inside',
    (id: PlayableMapId) => {
      const m = match(config('tdm', id));
      m.begin();
      const b = m.world.def.bounds;
      run(m, 60, () => {
        for (const a of m.actors.values()) {
          expect(Number.isFinite(a.x + a.y + a.z)).toBe(true);
          if (a.alive) expect(a.x > b.minX - 2 && a.x < b.maxX + 2 && a.z > b.minZ - 2 && a.z < b.maxZ + 2).toBe(true);
        }
      });
      let idle = 0;
      let alive = 0;
      for (const x of m.bots.values()) {
        idle += x.idleTime;
        alive += x.aliveTime;
      }
      expect(idle / alive).toBeLessThan(0.05);
      expect(m.deathsAt.length).toBeGreaterThan(5);
    },
    30_000
  );

  it.each(['ffa', 'tdm', 'domination', 'gunladder', 'duel', 'elimination'] as ModeId[])(
    '%s ends with a winner',
    (mode) => {
      const m = match(config(mode, 'yard', { bots: mode === 'duel' ? 2 : 7 }));
      m.begin();
      for (let i = 0; i < 25 * 60 * 60 && !m.over; i++) m.tick(1 / 60);
      expect(m.over).toBe(true);
    },
    60_000
  );

  it('repeats exactly with the same seed', () => {
    const shot = () => {
      const m = match(config('tdm', 'pier'));
      m.begin();
      run(m, 20);
      return JSON.stringify([...m.actors.values()].map((a) => [a.id, a.x, a.z, a.hp, a.kills]));
    };
    expect(shot()).toBe(shot());
  });
});

describe('night shift', () => {
  it('sends waves that reach a player who stands still', () => {
    const ev: SimEvent[] = [];
    const m = match(config('zombies', 'gemeindebau', { bots: 0 }), ev);
    const a = m.addPlayer('me', 'Ich');
    m.begin();
    m.respawnNow(a);
    let hurt = 1e9;
    run(m, 90, (t) => {
      if (a.hp < a.maxHp && hurt > 1e8) hurt = t;
    });
    expect(hurt).toBeLessThan(75);
  }, 30_000);
});

describe('bots', () => {
  const median = (d: 'recruit' | 'mercenary' | 'veteran', n: number) =>
    Array.from({ length: 11 }, (_, i) => duel(d, n, 15, i + 1)).sort((a, b) => a - b)[5];
  it('leave people time to answer on every level', () => {
    const [easy, normal, hard] = (['recruit', 'mercenary', 'veteran'] as const).map((d) => median(d, 1));
    expect(easy).toBeGreaterThan(3);
    expect(normal).toBeGreaterThan(2);
    expect(hard).toBeGreaterThan(1.3);
    expect(easy).toBeGreaterThan(normal);
    expect(normal).toBeGreaterThan(hard);
    // Not everybody at once
    expect(median('recruit', 3)).toBeGreaterThan(2.5);
  });
});
