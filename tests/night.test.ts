import { describe, expect, it } from 'vitest';
import type { Actor, ZombieKind } from '../src/sim/Actor';
import type { SimEvent } from '../src/sim/events';
import { RISE, SLAM, TOP_SPEED, ZOMBIES } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { PLAYABLE } from '../src/maps';
import { BOX_GUNS, BOX_ROLL, BOX_WAIT, boxSkin, hordePace, PAUSE, priceOf } from '../src/modes/night';
import { SPRINT_SPEED, WALK_SPEED } from '../src/player/PlayerController';
import { ATTACHMENTS } from '../src/weapons/AttachmentDefs';
import { WEAPON_DEFS } from '../src/weapons/WeaponDefs';
import { GUN_SKINS } from '../src/view/GunSkins';
import type { MapId } from '../src/core/types';
import { config, match, run } from './helpers';

interface Rig {
  m: Match;
  a: Actor;
  ev: SimEvent[];
}
/** A running night without the spawns of its rounds, so that each test brings its own zombies. */
function night(map: MapId = 'yard', people = 1, seed = 5): Rig {
  const ev: SimEvent[] = [];
  const m = match(config('zombies', map, { bots: 0, seed }), ev);
  const all = Array.from({ length: people }, (_, i) => m.addPlayer(`p${i}`, `P${i}`));
  m.begin();
  run(m, 3.2);
  clear(m);
  for (const p of all) p.shield = 0;
  return { m, a: all[0], ev };
}
/** Stops the round. One that never comes keeps it from ending. */
function clear(m: Match): void {
  const mode = m.mode as unknown as { queue: ZombieKind[]; spawnT: number };
  mode.queue = ['walker'];
  mode.spawnT = 1e9;
  for (const b of [...m.horde.brains.values()]) {
    m.horde.remove(b.a.id);
    m.actors.delete(b.a.id);
  }
}
/** Even floor with room around it. */
function open(m: Match, room = 4): { x: number; y: number; z: number } {
  const n = m.nav.nodes.find(
    (p, i) =>
      m.nav.open[i] &&
      [0, 1, 2, 3, 4, 5, 6, 7].every((k) =>
        m.nav.straight(p, { x: p.x + Math.cos((k * Math.PI) / 4) * room, y: p.y, z: p.z + Math.sin((k * Math.PI) / 4) * room })
      )
  );
  if (!n) throw new Error('no open floor');
  return n;
}
/** Puts a zombie there, already out of the ground. */
function put(m: Match, kind: ZombieKind, x: number, y: number, z: number): Actor {
  const z0 = m.horde.spawn(m, kind, 1)!;
  const b = m.horde.brains.get(z0.id)!;
  b.rise = 0;
  b.rest = 0;
  z0.doing = null;
  [z0.x, z0.y, z0.z] = [x, y, z];
  return z0;
}
const stand = (a: Actor, p: { x: number; y: number; z: number }): void => void ([a.x, a.y, a.z] = [p.x, p.y, p.z]);

describe('where they come from', () => {
  it.each([...PLAYABLE])('comes out of open ground near the player on %s, never beside', (map) => {
    const { m, a } = night(map);
    for (let i = 0; i < 24; i++) {
      const z = m.horde.spawn(m, 'walker', 1);
      expect(z).not.toBeNull();
      const b = m.horde.brains.get(z!.id)!;
      expect(Math.hypot(z!.x - a.x, z!.z - a.z)).toBeGreaterThan(8.9);
      expect(z!.doing).toBe('rise');
      expect(z!.y).toBeLessThan(b.floor - 1);
    }
    run(m, RISE + 0.05);
    for (const b of m.horde.brains.values()) expect(Math.abs(b.a.y - b.floor)).toBeLessThan(0.3);
  });
  it('can be shot while it is still climbing', () => {
    const { m, a } = night();
    const z = m.horde.spawn(m, 'walker', 1)!;
    run(m, RISE * 0.7);
    m.hurt(z, a, 9999, true, 'argon', [z.x, z.y + 1.6, z.z]);
    expect(z.alive).toBe(false);
  });
});

describe('nobody gets lost', () => {
  const kinds: ZombieKind[] = ['walker', 'runner', 'brute', 'bomber', 'boss'];
  it.each([...PLAYABLE])(
    'brings every kind to somebody who stands still on %s',
    (map) => {
      for (const kind of kinds) {
        const { m, a } = night(map, 1, 3);
        a.maxHp = a.hp = 1e6;
        for (let i = 0; i < 5; i++) m.horde.spawn(m, kind, 1);
        const first = new Map<string, number>();
        const ids = [...m.horde.brains.keys()];
        run(m, 45, (t) => {
          for (const id of ids) {
            const z = m.actors.get(id);
            if (!first.has(id) && (!z || Math.hypot(z.x - a.x, z.z - a.z) < 4)) first.set(id, t);
          }
        });
        expect(first.size, kind).toBe(ids.length);
      }
    },
    60_000
  );
  it('fetches the ones that are far behind', () => {
    const { m, a } = night('gemeindebau');
    const f = m.nav.flow([m.nav.nearest(a)]);
    let far = 0;
    f.dist.forEach((d, i) => {
      if (Number.isFinite(d) && d > f.dist[far]) far = i;
    });
    const p = m.nav.nodes[far];
    expect(f.dist[far]).toBeGreaterThan(50);
    const z = put(m, 'walker', p.x, p.y, p.z);
    run(m, 10);
    expect(m.nav.flow([m.nav.nearest(a)]).dist[m.nav.nearest(z)]).toBeLessThan(44);
  });
});

describe('how fast they are', () => {
  /** Fastest any of them gets on level ground on the way to somebody who stands still, in the given round. */
  function fastest(kind: ZombieKind, round: number, mutator?: string, hurry = false): number {
    const { m, a } = night('yard', 1, 3);
    a.maxHp = a.hp = 1e6;
    const mode = m.mode as unknown as { queue: ZombieKind[] };
    // The last of a round are the ones that hurry
    if (hurry) mode.queue = [];
    m.horde.speedMult = hordePace(round, mutator);
    for (let i = 0; i < (hurry ? 3 : 8); i++) m.horde.spawn(m, kind, 1);
    let top = 0;
    run(m, 12, () => {
      for (const b of m.horde.brains.values()) if (b.rise <= 0 && b.a.grounded) top = Math.max(top, Math.hypot(b.a.vx, b.a.vz));
    });
    expect(top).toBeGreaterThan(1);
    return top;
  }
  const late = 40;
  it('lets a walking player leave walkers and brutes behind in every round', () => {
    // Even with the heaviest gun in the hands
    const slow = WALK_SPEED * Math.min(...Object.values(WEAPON_DEFS).map((w) => w.moveMult));
    for (const kind of ['walker', 'brute'] as const)
      for (const mutator of [undefined, 'sprint'])
        for (let n = 1; n <= late; n++) expect(ZOMBIES[kind].speed * 1.12 * hordePace(n, mutator)).toBeLessThan(slow);
    expect(fastest('walker', late, 'sprint')).toBeLessThan(slow);
    expect(fastest('walker', late, 'sprint', true)).toBeLessThan(slow);
    expect(fastest('brute', late, 'sprint')).toBeLessThan(slow);
  }, 60_000);
  it('lets a sprinting player leave everybody behind, in every round', () => {
    const parts = Object.values(ATTACHMENTS).map((slot) => Math.min(1, ...Object.values(slot).map((x) => x.move ?? 1)));
    const heavy = Math.min(...Object.values(WEAPON_DEFS).map((w) => w.moveMult)) * parts.reduce((x, y) => x * y, 1);
    expect(TOP_SPEED).toBeLessThan(SPRINT_SPEED * heavy);
    for (const kind of Object.keys(ZOMBIES) as ZombieKind[]) expect(fastest(kind, late, 'sprint'), kind).toBeLessThan(TOP_SPEED + 0.2);
  }, 60_000);
  it('makes runners quicker than a walking player only later on', () => {
    expect(fastest('runner', 1)).toBeLessThan(WALK_SPEED);
    expect(ZOMBIES.runner.speed * hordePace(3, 'sprint')).toBeLessThan(WALK_SPEED);
  });
  it('grows by a fifth at most', () => {
    for (let n = 1; n < late; n++) expect(hordePace(n + 1)).toBeGreaterThanOrEqual(hordePace(n));
    expect(hordePace(1)).toBe(1);
    expect(hordePace(late)).toBeLessThanOrEqual(1.2);
  });
  it('hurries only while nobody looks', () => {
    const { m, a } = night();
    a.maxHp = a.hp = 1e6;
    (m.mode as unknown as { queue: ZombieKind[] }).queue = [];
    for (let i = 0; i < 3; i++) m.horde.spawn(m, 'walker', 1);
    let inView = 0;
    let away = 0;
    const seen = new Map<string, number>();
    run(m, 12, (t) => {
      for (const b of m.horde.brains.values()) {
        const z = b.a;
        const v = Math.hypot(z.vx, z.vz);
        if (b.rise > 0 || !z.grounded) continue;
        if (!m.world.col.canSee(a.x, a.eyeY, a.z, z.x, z.eyeY, z.z)) {
          seen.delete(z.id);
          away = Math.max(away, v);
        } else if (!seen.has(z.id)) seen.set(z.id, t);
        else if (t - seen.get(z.id)! > 0.8) inView = Math.max(inView, v);
      }
    });
    expect(away).toBeGreaterThan(3);
    expect(inView).toBeGreaterThan(1);
    expect(inView).toBeLessThan(ZOMBIES.walker.speed * 1.12 + 0.3);
  });
});

describe('attacks', () => {
  it('announces a swing before it lands', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, p);
    put(m, 'walker', p.x + 1, p.y, p.z);
    ev.length = 0;
    let begun = -1;
    let hit = -1;
    run(m, 3, (t) => {
      if (begun < 0 && ev.some((e) => e.t === 'melee')) begun = t;
      if (hit < 0 && ev.some((e) => e.t === 'hurt')) hit = t;
    });
    expect(begun).toBeGreaterThanOrEqual(0);
    expect(hit - begun).toBeGreaterThan(ZOMBIES.walker.windup - 0.05);
  });
  it('misses whoever steps away in time', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, p);
    put(m, 'walker', p.x + 1.2, p.y, p.z);
    ev.length = 0;
    // Away at a run as soon as the arm goes up
    run(m, 1.2, () => {
      if (ev.some((e) => e.t === 'melee')) a.x -= 6.5 / 120;
    });
    expect(ev.some((e) => e.t === 'melee')).toBe(true);
    expect(ev.some((e) => e.t === 'hurt')).toBe(false);
  });
  it('never hits through a wall', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, p);
    m.world.col.addBox({ minX: p.x + 0.45, maxX: p.x + 0.6, minY: p.y, maxY: p.y + 3, minZ: p.z - 3, maxZ: p.z + 3 } as never);
    put(m, 'walker', p.x + 1.1, p.y, p.z);
    ev.length = 0;
    run(m, 1);
    expect(ev.some((e) => e.t === 'hurt')).toBe(false);
  });
  it('lets a slam pass under whoever jumps, and hits whoever stands', () => {
    for (const jump of [false, true]) {
      const { m, a, ev } = night();
      const p = open(m, 5);
      stand(a, p);
      const z = put(m, 'boss', p.x + 5, p.y, p.z);
      m.horde.brains.get(z.id)!.slam = 0;
      ev.length = 0;
      let boom = -1;
      run(m, SLAM.windup + 0.8, (t) => {
        if (boom < 0 && ev.some((e) => e.t === 'boom' && e.kind === 'slam')) boom = t;
        a.y = p.y + (jump && boom >= 0 ? 0.8 : 0);
      });
      expect(boom).toBeGreaterThan(SLAM.windup - 0.05);
      expect(ev.some((e) => e.t === 'hurt' && e.id === a.id)).toBe(!jump);
    }
  });
  it('gives a moment to get away from a bomber', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, p);
    const z = put(m, 'bomber', p.x + 1.3, p.y, p.z);
    ev.length = 0;
    run(m, ZOMBIES.bomber.windup - 0.1);
    expect(z.doing).toBe('fuse');
    expect(z.alive).toBe(true);
    run(m, 0.6);
    expect(z.alive).toBe(false);
    expect(ev.some((e) => e.t === 'boom' && e.kind === 'bomber')).toBe(true);
  });
});

describe('weapon box', () => {
  const at = (r: Rig, who = r.a): void => {
    const s = r.m.world.def.zombieStations.find((x) => x.kind === 'arsenal')!;
    stand(who, s);
  };
  const press = (r: Rig, who = r.a): void => {
    r.m.use(who, false, 0);
    r.m.use(who, true, 1 / 60);
    r.m.use(who, false, 0);
  };
  it('rolls, then hands the gun to whoever paid', () => {
    const r = night('yard', 2);
    const [a, b] = r.m.people();
    a.points = 1000;
    at(r);
    at(r, b);
    press(r);
    expect(a.points).toBe(1000 - priceOf('arsenal', 0));
    const box = { ...r.m.state.box! };
    expect(box.by).toBe(a.id);
    expect(box.skin).toBe(boxSkin(r.m.cfg.seed, box.w));
    // Too early, and then the wrong hands
    press(r);
    expect(r.m.state.box).toBeDefined();
    run(r.m, BOX_ROLL + 0.1, () => (at(r), at(r, b)));
    b.points = 5000;
    press(r, b);
    expect(b.points).toBe(5000);
    expect(r.ev.some((e) => e.t === 'deny' && e.id === b.id && e.why === 'busy')).toBe(true);
    press(r);
    expect(r.m.state.box).toBeUndefined();
    expect(r.ev.find((e) => e.t === 'grant' && e.what === 'weapon')).toMatchObject({ id: a.id, weapon: box.w, skin: box.skin });
  });
  it('sells once per press, however long the key is held', () => {
    const r = night();
    r.a.points = 20000;
    const s = r.m.world.def.zombieStations.find((x) => x.kind === 'overclock')!;
    stand(r.a, s);
    for (let i = 0; i < 60; i++) r.m.use(r.a, true, 1 / 120);
    expect(r.ev.filter((e) => e.t === 'grant')).toHaveLength(1);
    expect(r.a.points).toBe(20000 - priceOf('overclock', 0));
  });
  it('closes when nobody takes it', () => {
    const r = night();
    r.a.points = 1000;
    r.a.maxHp = r.a.hp = 1e6;
    at(r);
    press(r);
    run(r.m, BOX_ROLL + BOX_WAIT + 0.2);
    expect(r.m.state.box).toBeUndefined();
    expect(r.ev.some((e) => e.t === 'grant' && e.what === 'weapon')).toBe(false);
  });
  it('never offers a gun one already has', () => {
    const r = night();
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) {
      r.a.points = 1000;
      at(r);
      press(r);
      const w = r.m.state.box!.w;
      expect(w).not.toBe(r.a.weapon);
      seen.add(w);
      r.m.state.box!.t = BOX_ROLL + 0.1;
      press(r);
      r.a.weapon = w;
    }
    expect(seen.size).toBeGreaterThan(BOX_GUNS.length * 0.5);
  });
  it('knows the paint of every gun in it', () => {
    for (const id of BOX_GUNS) for (let s = 1; s < 30; s++) expect(GUN_SKINS[id][boxSkin(s, id) - 1]).toBeDefined();
  });
});

describe('rounds', () => {
  it('tells what kind of round begins, and leaves time to breathe', () => {
    const { m, a, ev } = night();
    a.maxHp = a.hp = 1e9;
    const mode = m.mode as unknown as { queue: ZombieKind[] };
    for (let n = 2; n <= 5; n++) {
      clear(m);
      mode.queue = [];
      ev.length = 0;
      run(m, 0.1);
      expect(ev.some((e) => e.t === 'banner' && e.key === 'clear')).toBe(true);
      run(m, PAUSE + 0.1);
      expect(m.state.round).toBe(n);
      expect(ev.some((e) => e.t === 'banner' && e.key === 'round' && e.n === n)).toBe(true);
      expect(m.horde.brains.size).toBe(0);
    }
    expect(m.state.special).toBe('boss');
    expect(mode.queue).toContain('boss');
  });
  it('leaves ammunition and an upgrade behind when the boss falls', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, { x: p.x + 4, y: p.y, z: p.z });
    const z = put(m, 'boss', p.x, p.y, p.z);
    m.hurt(z, a, 1e6, false, 'argon', [z.x, z.y + 1, z.z]);
    expect(m.powers.map((w) => w.kind).sort()).toEqual(['forge', 'max_ammo']);
    const w = m.powers.find((x) => x.kind === 'forge')!;
    stand(a, { x: w.p[0], y: w.p[1] - 0.9, z: w.p[2] });
    run(m, 0.1);
    expect(ev.some((e) => e.t === 'grant' && e.what === 'overclock' && e.cost === 0)).toBe(true);
  });
  it('asks more for every tier', () => {
    expect([0, 1, 2].map((t) => priceOf('overclock', t))).toEqual([3000, 6000, 12000]);
    expect(priceOf('ammo', 2)).toBeGreaterThan(priceOf('ammo', 0));
  });
});

describe('falling and getting up', () => {
  it('gives whoever is alone one second chance', () => {
    const { m, a } = night();
    m.kill(a, null, 'zombie', false, [0, 0, 0]);
    expect(a.downed).toBe(true);
    run(m, 2);
    expect(m.over).toBe(false);
    expect(m.state.down).toMatchObject([{ id: a.id, self: true }]);
    run(m, 3.5);
    expect(a.mobile).toBe(true);
    a.shield = 0;
    m.kill(a, null, 'zombie', false, [0, 0, 0]);
    run(m, 1.5);
    expect(m.over).toBe(true);
  });
  it('goes on as long as somebody can still help', () => {
    const { m } = night('yard', 2);
    const [a, b] = m.people();
    m.kill(a, null, 'zombie', false, [0, 0, 0]);
    run(m, 1.5);
    expect(m.over).toBe(false);
    stand(b, a);
    for (let i = 0; i < 170; i++) {
      m.use(b, true, 1 / 60);
      run(m, 1 / 60);
    }
    expect(a.mobile).toBe(true);
  });
});

it('can be finished: fuses, hold, boss, extraction', () => {
  const { m, a, ev } = night('yard');
  (m.mode as unknown as { spawnT: number }).spawnT = 0;
  const steps: string[] = [];
  a.maxHp = a.hp = 1e9;
  for (let t = 0; t < 60 * 260 && !m.over; t++) {
    const q = m.state.quest!;
    if (steps[steps.length - 1] !== q.key) steps.push(q.key);
    if (q.at) stand(a, { x: q.at[0], y: q.at[1], z: q.at[2] });
    m.use(a, q.key === 'fuse' && t % 300 < 280, 1 / 60);
    a.hp = a.maxHp;
    const boss = [...m.horde.brains.values()].find((b) => b.a.zombie === 'boss' && b.rise <= 0);
    if (q.key === 'boss' && boss) m.hurt(boss.a, a, 200, false, 'argon', [boss.a.x, boss.a.y, boss.a.z]);
    m.tick(1 / 60);
  }
  steps.push(m.state.quest!.key);
  expect(steps).toEqual(['fuse', 'hold', 'boss', 'extract', 'done']);
  expect(ev.find((e) => e.t === 'end')).toMatchObject({ won: true });
  // The state travels as it is
  expect(JSON.parse(JSON.stringify(m.state))).toEqual(m.state);
}, 60_000);
