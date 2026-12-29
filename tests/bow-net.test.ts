import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/types';
import { bellCost, FULL } from '../src/modes/nightOwls';
import type { Msg } from '../src/net/protocol';
import type { Session } from '../src/net/Session';
import type { Actor, ZombieKind } from '../src/sim/Actor';
import type { BowEvent, OwlEvent, SimEvent } from '../src/sim/events';
import type { Match } from '../src/sim/Match';
import { BOW_DEF, BOWS, bowKey, type Bow } from '../src/weapons/BowDefs';
import { config } from './helpers';
import { range } from './range';
import { Rig } from './rig';

let at: Vec3;
beforeAll(() => {
  at = range().at;
});

/** A night on the map with owls for three: the guest does everything, the third one watches. */
class Night {
  rig = new Rig(0.08, 0.05, config('zombies', 'belfry', { bots: 0, seed: 5 }));
  host: Session;
  guest: Session;
  third: Session;
  m: Match;
  a: Actor;
  seen: (BowEvent | OwlEvent)[] = [];
  spot: Vec3 = [at[0] - 6, at[1], at[2]];
  constructor(bow: Bow | null = null) {
    this.host = this.rig.add('host', true);
    this.guest = this.rig.add('guest');
    this.third = this.rig.add('third');
    this.rig.run(3);
    this.m = this.rig.launch(this.host);
    this.rig.run(4);
    Object.assign(this.m.mode, { spawnT: 1e9, drops: 99, queue: ['walker'] });
    for (const b of [...this.m.horde.brains.values()]) this.m.kill(b.a, null, 'blast', false, [0, 1, 0]);
    this.a = this.m.actors.get('guest')!;
    if (bow) {
      this.a.guns = [{ id: 'nocturne' }];
      this.a.bow = bow;
      this.a.rev++;
    }
    this.third.onEvent = (e: SimEvent) => (e.t === 'bow' || e.t === 'owl') && this.seen.push(e);
    this.run(0.6);
  }
  get me(): Actor {
    return this.guest.match!.actors.get('guest')!;
  }
  /** Everybody stays where the test wants them. */
  run(seconds: number, use = false): void {
    this.rig.using = use ? 'guest' : '';
    this.rig.run(seconds, () => {
      for (const p of this.m.people()) p.maxHp = p.hp = 1e6;
      const [x, y, z] = this.spot;
      for (const o of [this.a, this.me]) Object.assign(o, { x, y, z, vx: 0, vy: 0, vz: 0, yaw: -Math.PI / 2, pitch: 0, alive: true });
      this.me.weapon = this.me.guns.some((g) => g.id === 'nocturne') ? 'nocturne' : this.me.guns[0].id;
      for (const s of this.rig.all) if (!s.isHost) s.match?.tick(1 / 60);
    });
  }
  press(p: Vec3): void {
    this.spot = p;
    this.run(0.4);
    this.run(0.3, true);
    this.run(0.4);
  }
  put(x: number, z: number, kind: ZombieKind = 'walker', p = at): Actor {
    const v = this.m.horde.spawn(this.m, kind, 5, [])!;
    this.m.horde.brains.get(v.id)!.rise = 0;
    [v.x, v.y, v.z] = [p[0] + x, p[1], p[2] + z];
    return v;
  }
  loose(draw = 1): void {
    const l = Math.hypot(1, 0.07);
    this.guest.fire([at[0] - 6, at[1] + 1.6, at[2]], [[1 / l, -0.07 / l, 0]], 'nocturne', draw);
  }
  feed(n: number, kind: ZombieKind, count = FULL): void {
    for (let i = 0; i < count; i++) this.m.kill(this.put(0, 0, kind, this.m.world.def.owls![n].at), this.a, 'argon', false, [0, 0, 1]);
  }
  get fired(): number {
    return (this.host as unknown as { guests: Map<string, { fired: number }> }).guests.get('guest')!.fired;
  }
}
const kinds = (n: Night): string[] => [...new Set(n.seen.map((e) => e.k))];

describe('the bow in a room', () => {
  for (const [i, want] of [
    [0, ['loose', 'turn', 'gust']],
    [13, ['loose', 'turn', 'toll', 'ring']],
    [26, ['loose', 'split', 'briar']],
  ] as const)
    it(`lets a guest use ${bowKey(BOWS[i])}, and everybody sees it`, () => {
      const n = new Night(BOWS[i]);
      expect(n.a.weapon).toBe('nocturne');
      expect(n.third.match!.actors.get('guest')).toMatchObject({ weapon: 'nocturne', bow: BOWS[i] });
      const foes = Array.from({ length: 6 }, (_, k) => n.put(1 + (k % 2) * 1.4, (k % 3) - 1));
      n.run(0.3);
      for (let k = 0; k < 4; k++) {
        n.loose();
        n.run(0.8);
      }
      expect(foes.filter((z) => !z.alive).length).toBeGreaterThan(1);
      expect(kinds(n)).toEqual(expect.arrayContaining([...want]));
      n.run(5);
      // Nothing is left over anywhere
      for (const s of n.rig.all)
        expect([s.match!.arrows.flying.length, s.match!.arrows.tolls.length, s.match!.arrows.briars.length], s.id).toEqual([0, 0, 0]);
    });
  it('lets a guest feed the owls, put the bow together and ring the bell', () => {
    const n = new Night();
    const { owls, bowStand, bell } = n.m.world.def;
    n.feed(0, 'runner', 3);
    n.run(0.3);
    expect(n.third.match!.state.owls![0]).toMatchObject({ k: 3, fed: [3, 0, 0] });
    n.feed(0, 'runner', 5);
    n.feed(1, 'brute');
    n.feed(2, 'walker');
    for (const o of owls!) n.press(o.at);
    expect(n.me.parts).toEqual({ grip: 'volley', limbs: 'homecoming', tip: 'gust' });
    n.press(bowStand!.p);
    for (const s of n.rig.all)
      expect(s.match!.actors.get('guest'), s.id).toMatchObject({ bow: { grip: 'volley', limbs: 'homecoming', tip: 'gust' }, parts: {} });
    // It goes to the empty hand, the pistol of the start stays
    expect(n.me.guns.map((g) => g.id)).toEqual(['pip', 'nocturne']);
    // The others still find theirs
    expect(n.host.match!.state.owls![0]).toMatchObject({ part: 'volley', by: ['guest'] });
    n.a.points = bellCost(n.m);
    n.put(3, 3);
    n.press(bell!.from);
    expect(n.a.points).toBeLessThan(bellCost(n.m));
    expect([n.m.still, n.third.match!.still]).toEqual([true, true]);
    expect(kinds(n)).toEqual(expect.arrayContaining(['eat', 'full', 'take', 'string', 'bell']));
  });
  it('lets a guest earn the feathers, set them, and everybody hears thirteen strokes', () => {
    const n = new Night(BOWS[4]);
    const { bowStand, chimes } = n.m.world.def;
    chimes!.forEach((_, i) => n.m.mode.chime!(n.m, i, 'guest'));
    expect(n.a.trials).toEqual([1, 0, 0]);
    n.run(0.4);
    expect(n.me.trials).toEqual([1, 0, 0]);
    n.a.trials = [1, 15, 2];
    n.m.mode.sweep!(n.m, 'guest');
    n.press(bowStand!.p);
    for (const s of n.rig.all) {
      expect(s.match!.actors.get('guest'), s.id).toMatchObject({ bow: { ...BOWS[4], full: true }, trials: [1, 15, 3] });
      expect(s.match!.state.bell, s.id).toMatchObject({ struck: true });
      expect(s.match!.state.bell!.late, s.id).toBeGreaterThan(40);
    }
    expect(kinds(n)).toEqual(expect.arrayContaining(['chime', 'feather', 'string', 'thirteen']));
  });
  it('fills the quiver of a guest with kills', () => {
    const n = new Night(BOWS[8]);
    n.loose();
    n.run(0.5);
    expect(n.fired).toBe(1);
    n.m.kill(n.put(2, 0), n.a, 'nocturne', false, [0, 0, 1]);
    expect(n.fired).toBe(0);
  });
  it('believes no draw an arm could not make, and no quiver without a bottom', () => {
    const n = new Night({ grip: 'longdraw', limbs: 'skip', tip: 'toll' });
    let got = 0;
    const { loose } = n.m.arrows;
    n.m.arrows.loose = (...x) => {
      got += x[4];
      loose.apply(n.m.arrows, x);
    };
    for (let k = 0; k < 60; k++) {
      n.loose(k % 2 ? 1 : 1e9);
      n.run(1 / 30);
    }
    // Two seconds, and what was ready before
    expect(got).toBeLessThan(6.5);
    expect(got).toBeGreaterThan(2);
    for (let k = 0; k < 40; k++) {
      n.loose();
      n.run(0.75);
    }
    expect(n.a.shots).toBeLessThanOrEqual(BOW_DEF.magSize + 2);
  });
  it('survives nonsense', () => {
    const n = new Night();
    const o: Vec3 = [at[0] - 6, at[1] + 1.6, at[2]];
    const d = [[1, 0, 0]];
    const bad = [
      { t: 'fire', o, d, w: 'nocturne', when: n.m.clock, k: 1 },
      { t: 'bow', k: 'loose', by: 'guest', n: 1, p: o, v: d, b: 99, tier: 1e9 },
      { t: 'ev', list: [{ t: 'owl', k: 'take', n: 0, by: 'guest', part: 'toll' }] },
      { t: 'bags', list: [{ id: 'guest', wares: {}, guns: [{ id: 'nocturne' }], gunWares: [], bow: BOWS[3], parts: {}, calls: {} }] },
    ];
    for (const x of bad) n.guest.transport.send('host', x as unknown as Msg, true);
    n.run(0.5);
    expect([n.a.bow, n.a.parts, n.m.arrows.flying.length, n.m.state.owls![0].n]).toEqual([null, {}, 0, 0]);
    // With a bow, but without a sound draw
    n.a.guns = [{ id: 'nocturne' }];
    n.a.bow = BOWS[0];
    n.a.rev++;
    n.run(0.5);
    const { shots } = n.a;
    for (const k of [NaN, -4, 0, 'full', null, undefined, {}])
      n.guest.transport.send('host', { t: 'fire', o, d, w: 'nocturne', when: n.m.clock, k } as unknown as Msg, true);
    n.run(0.5);
    expect(n.a.shots).toBe(shots);
    // Far from everything the use key does nothing
    n.a.points = 1e6;
    n.press([at[0], at[1], at[2] + 3]);
    expect([n.a.points, n.m.state.bell!.round]).toEqual([1e6, 0]);
  });
  it('goes on with everything when the host leaves', () => {
    const n = new Night({ grip: 'runner', limbs: 'homecoming', tip: 'toll' });
    n.feed(1, 'brute', 5);
    n.feed(2, 'runner');
    n.a.parts = { tip: 'briar' };
    n.a.rev++;
    n.m.state.bell = { round: 1, t: 0 };
    n.run(0.6);
    n.rig.hub.leave('host');
    n.rig.all = n.rig.all.filter((s) => s !== n.host);
    n.run(12);
    expect(n.guest.isHost).toBe(true);
    const m = n.guest.match!;
    expect(m.actors.get('guest')).toMatchObject({ bow: { grip: 'runner', limbs: 'homecoming', tip: 'toll' }, parts: { tip: 'briar' } });
    expect(m.state.owls!.map((o) => [o.k, o.part])).toEqual([
      [0, undefined],
      [5, undefined],
      [0, 'gust'],
    ]);
    expect(m.state.bell!.round).toBe(1);
    const a = m.actors.get('guest')!;
    m.arrows.loose(a, a.bow!, [at[0] - 6, at[1] + 1.6, at[2]], [1, 0, 0], 1);
    n.rig.run(0.3);
    expect(n.third.match!.arrows.flying.length).toBe(1);
    n.rig.run(4);
    expect([m.arrows.flying.length, n.third.match!.arrows.flying.length]).toEqual([0, 0]);
  }, 20_000);
});
