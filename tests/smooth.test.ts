import { describe, expect, it } from 'vitest';
import { Between } from '../src/core/Between';
import { Rng } from '../src/core/Rng';
import type { Actor } from '../src/sim/Actor';
import type { Match } from '../src/sim/Match';
import { config, match } from './helpers';

const STEP = 1 / 120;
type P = [number, number, number];
/** Lengths of pictures as a busy computer brings them: around 60 a second, some of them late. */
function* pictures(seconds: number, seed = 3): Generator<number> {
  const rnd = new Rng(seed);
  for (let t = 0; t < seconds;) {
    const dt = rnd.next() < 0.05 ? rnd.range(0.025, 0.033) : rnd.range(0.0147, 0.0187);
    t += dt;
    yield dt;
  }
}
/** Runs a match like the game does and reports every picture. */
function play(m: Match, seconds: number, each: (steps: number) => void, drawn = true): void {
  const b = new Between();
  let acc = 0;
  let steps = 0;
  for (const dt of pictures(seconds)) {
    acc += dt;
    while (acc >= STEP) {
      acc -= STEP;
      b.before(m, null);
      m.tick(STEP);
      b.after(m, STEP);
      steps++;
    }
    if (!drawn) continue;
    b.show(m, acc / STEP, STEP, dt, null);
    each(steps + acc / STEP);
    b.hide(m);
  }
}
function start(mode: 'tdm' | 'zombies'): Match {
  const m = match(config(mode, 'yard'));
  const me = m.addPlayer('me', 'Me');
  m.begin();
  m.state.phase = 'live';
  me.maxHp = me.hp = 1e9;
  return m;
}

describe('what is drawn', () => {
  for (const mode of ['tdm', 'zombies'] as const)
    it(`shows everybody on an even path in uneven pictures, ${mode}`, () => {
      const m = start(mode);
      const truth: Map<Actor, P>[] = [];
      const tick = m.tick.bind(m);
      m.tick = (dt) => {
        tick(dt);
        truth.push(new Map([...m.actors.values()].filter((a) => a.alive).map((a) => [a, [a.x, a.y, a.z]])));
      };
      const err: number[] = [];
      const raw: number[] = [];
      play(m, 12, (t) => {
        // The picture shows the time one step ago, like the own eye
        const i = Math.floor(t + 1e-9) - 2;
        const k = t - Math.floor(t + 1e-9);
        for (const a of m.actors.values()) {
          const p = truth[i]?.get(a);
          const q = truth[i + 1]?.get(a);
          if (!p || !q || Math.hypot(a.vx, a.vz) < 1) continue;
          const at = p.map((v, n) => v + (q[n] - v) * k);
          err.push(Math.hypot(a.x - at[0], a.y - at[1], a.z - at[2]));
          raw.push(Math.hypot(q[0] - at[0], q[1] - at[1], q[2] - at[2]));
        }
      });
      const p95 = (l: number[]) => l.sort((x, y) => x - y)[Math.floor(l.length * 0.95)];
      expect(err.length).toBeGreaterThan(800);
      // Without this the last step was drawn: centimetres next to the path
      expect(p95(raw)).toBeGreaterThan(0.012);
      expect(p95(err)).toBeLessThan(0.002);
    }, 20_000);

  it('leaves the match itself alone', () => {
    const a = start('tdm');
    const b = start('tdm');
    play(a, 12, () => {});
    play(b, 12, () => {}, false);
    const list = (m: Match) => [...m.actors.values()].map((x) => [x.id, x.x, x.y, x.z, x.yaw, x.pitch, x.hp, x.kills]);
    expect(list(a)).toEqual(list(b));
    expect(a.clock).toBe(b.clock);
  }, 20_000);

  it('takes a stair softly and a new place at once', () => {
    const m = match(config('tdm', 'yard', { bots: 1 }));
    m.begin();
    const a = [...m.actors.values()][0];
    const b = new Between();
    const go = (f: () => void) => {
      b.before(m, null);
      f();
      b.after(m, STEP);
      b.show(m, 1, STEP, 1 / 60, null);
      const p = [a.x, a.y, a.z, a.yaw];
      b.hide(m);
      return p;
    };
    a.grounded = true;
    [a.x, a.y, a.z, a.yaw] = [0, 0, 0, 0];
    go(() => {});
    const up = go(() => {
      a.x += 0.04;
      a.y += 0.3;
    });
    expect(up[1]).toBeLessThan(0.1);
    let last = up[1];
    for (let i = 0; i < 30; i++) {
      const [, y] = go(() => {});
      expect(y).toBeGreaterThanOrEqual(last);
      last = y;
    }
    expect(last).toBeCloseTo(0.3, 2);
    expect(go(() => (a.x += 12))[0]).toBeCloseTo(12.04, 9);
    // A body turns quickly, but not within one picture
    const yaw = go(() => (a.yaw = 1))[3];
    expect(yaw).toBeGreaterThan(0.05);
    expect(yaw).toBeLessThan(0.5);
    for (let i = 0; i < 20; i++) last = go(() => {})[3];
    expect(last).toBeCloseTo(1, 2);
  });
});
