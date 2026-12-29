import { beforeAll, describe, expect, it } from 'vitest';
import type { Vec3, WeaponId, WonderId } from '../src/core/types';
import { PROTOCOL, weaponAt, weaponIndex } from '../src/net/protocol';
import type { Session } from '../src/net/Session';
import type { Actor } from '../src/sim/Actor';
import type { SimEvent, WonderEvent } from '../src/sim/events';
import type { Match } from '../src/sim/Match';
import { WEAPON_DEFS } from '../src/weapons/WeaponDefs';
import { WONDER_IDS } from '../src/weapons/WonderDefs';
import { config } from './helpers';
import { range } from './range';
import { Rig } from './rig';

let at: Vec3;
beforeAll(() => {
  at = range().at;
});

/** A night shift for three on even ground: the guest shoots, the third one watches. */
class Night {
  rig = new Rig(0.08, 0.05, config('zombies', 'yard', { bots: 0, seed: 5 }));
  host: Session;
  guest: Session;
  third: Session;
  m: Match;
  a: Actor;
  seen: WonderEvent[] = [];
  constructor(guns: WonderId[]) {
    this.host = this.rig.add('host', true);
    this.guest = this.rig.add('guest');
    this.third = this.rig.add('third');
    this.rig.run(3);
    this.m = this.rig.launch(this.host);
    this.rig.run(4);
    Object.assign(this.m.mode, { spawnT: 1e9, drops: 99 });
    for (const b of [...this.m.horde.brains.values()]) this.m.kill(b.a, null, 'blast', false, [0, 1, 0]);
    this.a = this.m.actors.get('guest')!;
    this.a.guns = guns.map((id) => ({ id }));
    this.a.rev++;
    this.third.onEvent = (e: SimEvent) => e.t === 'wonder' && this.seen.push(e);
    this.run(0.6, guns[0]);
  }
  /** Everybody stays where the test wants them. */
  run(seconds: number, w: WeaponId = this.me.weapon, each?: () => void): void {
    this.rig.run(seconds, () => {
      for (const p of this.m.people()) p.maxHp = p.hp = 1e6;
      for (const x of [this.a, this.me])
        Object.assign(x, { x: at[0] - 6, y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, yaw: -Math.PI / 2, pitch: 0, alive: true });
      this.me.weapon = w;
      // The game of a guest runs along, it only decides nothing
      for (const s of this.rig.all) if (!s.isHost) s.match?.tick(1 / 60);
      each?.();
    });
  }
  get me(): Actor {
    return this.guest.match!.actors.get('guest')!;
  }
  put(x: number, z: number): Actor {
    const v = this.m.horde.spawn(this.m, 'walker', 5, [])!;
    this.m.horde.brains.get(v.id)!.rise = 0;
    v.doing = null;
    [v.x, v.y, v.z] = [at[0] + x, at[1], at[2] + z];
    return v;
  }
  fire(w: WeaponId, turn = 0): void {
    // Posts go into the floor on both sides of the crowd
    const d: Vec3 = [Math.cos(turn), w === 'tramline' ? -0.28 : -0.07, Math.sin(turn)];
    const l = Math.hypot(...d);
    this.guest.fire([at[0] - 6, at[1] + 1.6, at[2]], [[d[0] / l, d[1] / l, d[2] / l]], w);
  }
}
const WANT: Record<WonderId, WonderEvent['k'][]> = {
  undertow: ['marble', 'whirl'],
  tramline: ['post', 'wire', 'arc'],
  firstfrost: ['beam', 'glass', 'shatter'],
  pinball: ['ball', 'hop'],
  encore: ['wave', 'echo'],
};

describe('wonder guns in a room', () => {
  it('has a number for every gun', () => {
    expect(PROTOCOL).toBe(19);
    for (const id of Object.keys(WEAPON_DEFS) as WeaponId[]) expect(weaponAt(weaponIndex(id))).toBe(id);
  });
  for (const w of WONDER_IDS)
    it(`lets a guest use the ${w}, and everybody sees it`, () => {
      const n = new Night([w]);
      expect(n.a.weapon).toBe(w);
      expect(n.third.match!.actors.get('guest')!.weapon).toBe(w);
      const foes = Array.from({ length: 6 }, (_, i) => n.put(1 + (i % 2) * 1.4, (i % 3) - 1));
      n.run(0.3);
      const shots = w === 'tramline' ? [-0.5, 0.5] : w === 'firstfrost' ? Array.from({ length: 24 }, (_, i) => ((i % 5) - 2) * 0.05) : [0];
      for (const turn of shots) {
        n.fire(w, turn);
        n.run(w === 'firstfrost' ? 0.1 : 0.4);
      }
      n.run(4.5);
      expect(foes.filter((z) => !z.alive).length).toBeGreaterThan(1);
      expect(n.a.kills).toBeGreaterThan(1);
      expect([...new Set(n.seen.map((e) => e.k))]).toEqual(expect.arrayContaining(WANT[w]));
      // What lies about is the same for all
      const [h, g] = [n.m.wonders, n.third.match!.wonders];
      n.run(4);
      for (const k of ['marbles', 'whirls', 'wires', 'balls'] as const) expect(g[k].length, k).toBe(h[k].length);
      const ice = (m: Match) => [...m.actors.values()].filter((x) => x.alive && x.glass > 0).length;
      expect(ice(n.third.match!)).toBe(ice(n.m));
    });
  it('gives a caught ball back to a guest and counts it', () => {
    const n = new Night(['pinball']);
    const guests = (n.host as unknown as { guests: Map<string, { fired: number }> }).guests;
    n.put(1, 0);
    n.run(0.3);
    n.fire('pinball');
    n.run(0.4);
    expect(guests.get('guest')!.fired).toBe(1);
    // Steps onto the ball as soon as it lies there
    n.run(4, 'pinball', () => {
      const b = n.m.wonders.balls[0];
      if (b?.state === 'lies') [n.a.x, n.a.z] = [n.me.x, n.me.z] = [b.p[0], b.p[2]];
    });
    expect(n.seen.some((e) => e.k === 'catch' && e.by === 'guest')).toBe(true);
    expect(guests.get('guest')!.fired).toBe(0);
  });
  it('lets nobody use a gun of the box without having it', () => {
    const n = new Night(['pinball']);
    const had = n.a.shots;
    const own = n.a.weapon;
    for (const w of WONDER_IDS.filter((x) => x !== 'pinball')) {
      n.run(0.3, w);
      n.fire(w);
    }
    n.run(0.5, 'pinball');
    expect(n.a.weapon).toBe(own);
    expect(n.a.shots).toBe(had);
    expect(n.seen).toEqual([]);
  });
  it('survives nonsense', () => {
    const n = new Night(['tramline', 'encore']);
    const o: Vec3 = [at[0] - 6, at[1] + 1.6, at[2]];
    const bad = [
      { t: 'fire', o, d: [[0, 0, 0]], w: 'tramline', when: n.m.clock },
      { t: 'fire', o, d: [[NaN, 0, 0]], w: 'tramline', when: n.m.clock },
      { t: 'fire', o, d: [], w: 'tramline', when: n.m.clock },
      {
        t: 'fire',
        o,
        d: [
          [1, 0, 0],
          [1, 0, 0],
        ],
        w: 'tramline',
        when: n.m.clock,
      },
      { t: 'fire', o: [1e9, 0, 0], d: [[1, 0, 0]], w: 'tramline', when: n.m.clock },
      { t: 'fire', o, d: [[1, 0, 0]], w: '__proto__', when: n.m.clock },
      { t: 'wonder', k: 'wire', n: 1, by: 'guest', a: o, b: o, tier: 500 },
      { t: 'ev', e: [{ t: 'wonder', k: 'whirl', n: 1, by: 'guest', p: o, r: 1e9, tier: 0 }] },
    ];
    for (const x of bad) n.guest.transport.send('host', x as never, true);
    n.run(0.5);
    expect(n.m.wonders.wires).toEqual([]);
    expect(n.m.wonders.whirls).toEqual([]);
    // A hundred at once: no more than the magazine holds
    for (let i = 0; i < 100; i++) n.fire('tramline', i % 2 ? 0.5 : -0.5);
    n.run(1);
    expect(n.m.wonders.wires.length).toBeLessThan(5);
    expect(n.host.live).toBe(true);
  });
  it('goes on with everything when the host leaves', () => {
    const n = new Night(['tramline']);
    n.fire('tramline', -0.5);
    n.run(0.4);
    n.fire('tramline', 0.5);
    n.run(0.6);
    expect(n.guest.match!.wonders.wires).toHaveLength(1);
    const old = n.guest.match!.wonders.wires[0].n;
    n.rig.hub.leave('host');
    n.rig.all = n.rig.all.filter((s) => s !== n.host);
    n.run(12);
    expect(n.guest.isHost).toBe(true);
    const m = n.guest.match!;
    expect(m.actors.get('guest')!.guns.map((g) => g.id)).toEqual(['tramline']);
    expect(m.nextId()).toBeGreaterThan(old);
    m.wonders.fire(m.actors.get('guest')!, 'undertow', [at[0] - 6, at[1] + 1.6, at[2]], [1, -0.3, 0]);
    n.rig.run(2);
    expect(m.wonders.whirls.length).toBe(1);
    expect(n.third.match!.wonders.whirls.length).toBe(1);
  }, 20_000);
});
