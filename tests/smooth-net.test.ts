import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/Rng';
import { kitOf } from '../src/core/Storage';
import { createMode } from '../src/modes';
import { Playout } from '../src/net/Playout';
import { Session } from '../src/net/Session';
import { LoopHub } from '../src/net/Transport';
import { Match } from '../src/sim/Match';
import { defaultClasses } from '../src/weapons/Kit';
import { config, world } from './helpers';

const gear = kitOf(defaultClasses()[0]);
/** Left and right at 6 m/s like in a fight, a turn every 0.8 seconds, high above the map. */
const PACE = 6;
const TURN = 0.8;
const lane = (t: number): number => Math.abs(((((t / TURN) % 2) + 2) % 2) - 1) * PACE * TURN;

/** Two people on an uneven line. Reports how far each of them sees the other next to an even copy of the way, in metres. */
function room([delay, jitter, loss]: readonly [number, number, number]): { guest: number[]; host: number[] } {
  const rnd = new Rng(5);
  const hub = new LoopHub(delay, loss, () => rnd.next());
  hub.jitter = jitter;
  const cfg = config('tdm', 'yard', { bots: 2 });
  const host = new Session(hub.join('host'), true, 'host', gear, cfg);
  const guest = new Session(hub.join('guest'), false, 'guest', gear, cfg);
  guest.onStart = (s) => guest.follow(new Match(s.cfg, world(s.cfg.mapId), createMode(s.cfg.mode), false, () => {}));
  const saw = { guest: [] as [number, number][], host: [] as [number, number][] };
  let m: Match | null = null;
  let acc = 0;
  let now = 0;
  let began = 0;
  while (now < 25) {
    const dt = rnd.next() < 0.04 ? rnd.range(0.025, 0.033) : rnd.range(0.0147, 0.0187);
    now += dt;
    if (now > 3 && !m) {
      m = new Match(cfg, world('yard'), createMode('tdm'), true, (e) => host.event(e));
      for (const p of host.people) m.addPlayer(p.id, p.name, host.kitOf(p.id));
      m.begin();
      host.launch(m);
      began = now - dt;
    }
    // The match runs in steps, the reports carry the time of the last one
    host.update(dt, false);
    for (acc += dt; acc >= 1 / 120; acc -= 1 / 120) m?.tick(1 / 120);
    const own = guest.match?.actors.get('guest');
    if (m && own) {
      const foe = m.actors.get('host')!;
      const there = m.actors.get('guest')!;
      for (const a of [foe, own, there]) Object.assign(a, { alive: true, hp: 100, grounded: true, y: 30, vy: 0, vz: 0 });
      Object.assign(foe, { x: lane(m.clock), z: 0, vx: (lane(m.clock + 1e-4) - lane(m.clock)) * 1e4 });
      if (now < 6) Object.assign(there, { x: lane(now), z: 5 });
      Object.assign(own, { x: lane(now), z: 5, vx: (lane(now + 1e-4) - lane(now)) * 1e4 });
    }
    guest.update(dt, false);
    hub.advance(dt);
    const seen = [guest.match?.actors.get('host')?.x ?? NaN, (m && host.shown(m.actors.get('guest')!)?.p[0]) ?? NaN];
    if (now > 10) (['guest', 'host'] as const).forEach((k, i) => saw[k].push([i ? now : now - began, seen[i]]));
  }
  // The copy is late by the same time throughout, whichever fits best
  const next = (l: [number, number][]): number[] => {
    let best: number[] = [];
    for (let lag = 0; lag < 0.4; lag += 0.004) {
      const e = l.map(([t, x]) => Math.abs(x - lane(t - lag))).sort((a, b) => a - b);
      if (!best.length || e[e.length >> 1] < best[e.length >> 1]) best = e;
    }
    return best;
  };
  return { guest: next(saw.guest), host: next(saw.host) };
}

describe('others over an uneven line', () => {
  for (const [name, line] of [
    ['a good line', [0.02, 0.01, 0]],
    ['30 ms of jitter', [0.04, 0.03, 0.01]],
    ['60 ms of jitter and 3 % loss', [0.06, 0.06, 0.03]],
  ] as const)
    it(`run at an even pace, ${name}`, () => {
      const { guest, host } = room(line);
      for (const l of [guest, host]) {
        expect(l.length).toBeGreaterThan(700);
        // Guessing on after a turn, or a leap of the clock, would be off by half a metre here
        expect(l[Math.floor(l.length * 0.99)]).toBeLessThan(0.2);
      }
    });
});

describe('Playout', () => {
  it('waits longer on a worse line and never leaps', () => {
    const rnd = new Rng(2);
    const run = (jitter: number) => {
      const p = new Playout(0.05);
      const mail: [number, number][] = [];
      let worst = 0;
      for (let i = 0; i < 1800; i++) {
        const now = i / 60;
        // Three pictures per packet, the clock over there is 100 s ahead
        if (i % 3 === 0) mail.push([now + 0.03 + rnd.next() * jitter, now + 100]);
        for (const x of mail.filter((q) => q[0] <= now)) {
          p.push(x[1], now);
          mail.splice(mail.indexOf(x), 1);
        }
        const was = p.at;
        p.tick(1 / 60, now);
        if (i > 120) worst = Math.max(worst, Math.abs((p.at - was) * 60 - 1));
      }
      return { behind: 1799 / 60 + 100 - p.at, worst };
    };
    const [good, bad] = [run(0.002), run(0.08)];
    expect(good.behind).toBeLessThan(0.1);
    expect(bad.behind).toBeGreaterThan(good.behind + 0.05);
    expect(bad.behind).toBeLessThan(0.25);
    expect(Math.max(good.worst, bad.worst)).toBeLessThan(0.1);
  });
  it('drops what was overtaken and starts anew after a sleep', () => {
    const p = new Playout();
    expect(p.push(10, 0)).toBe(true);
    expect(p.push(10.1, 0.1)).toBe(true);
    expect(p.push(10.05, 0.11)).toBe(false);
    expect(p.push(3, 0.2)).toBe(true);
    p.tick(0.016, 0.2);
    expect(p.clock).toBeCloseTo(3, 1);
  });
});
