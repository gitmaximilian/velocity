import { describe, expect, it } from 'vitest';
import type { MapId } from '../src/core/types';
import { PLAYABLE } from '../src/maps';
import { TRAITS, type Actor, type BossKind, type Doing, type Trait, type ZombieKind } from '../src/sim/Actor';
import type { SimEvent } from '../src/sim/events';
import { TOP_SPEED, ZOMBIES } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { bossOf, CHARGE, CHILL, DOME, GRASP, GUARD, HEAL, LEAP, LOB, MAX_ALIVE, SCREAM, WARD } from '../src/sim/Tricks';
import { SPRINT_SPEED } from '../src/player/PlayerController';
import { config, match, run } from './helpers';

interface Rig {
  m: Match;
  a: Actor;
  ev: SimEvent[];
}
type P = { x: number; y: number; z: number };
type SignEvent = Extract<SimEvent, { t: 'sign' }>;

/** A night without the spawns of its rounds. */
function night(map: MapId = 'yard', people = 1, seed = 5): Rig {
  const ev: SimEvent[] = [];
  const m = match(config('zombies', map, { bots: 0, seed }), ev);
  const all = Array.from({ length: people }, (_, i) => m.addPlayer(`p${i}`, `P${i}`));
  m.begin();
  run(m, 3.2);
  const mode = m.mode as unknown as { queue: ZombieKind[]; spawnT: number };
  mode.queue = ['walker'];
  mode.spawnT = 1e9;
  for (const b of [...m.horde.brains.values()]) {
    m.horde.remove(b.a.id);
    m.actors.delete(b.a.id);
  }
  for (const p of all) p.shield = 0;
  return { m, a: all[0], ev };
}
/** Even floor with room around it. */
function open(m: Match, room = 4): P {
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
/** Two places on even floor, this far apart, that see each other. */
function lane(m: Match, long: number): [P, P] {
  for (const [i, p] of m.nav.nodes.entries()) {
    if (!m.nav.open[i]) continue;
    for (let k = 0; k < 8; k++) {
      const q = { x: p.x + Math.cos((k * Math.PI) / 4) * long, y: p.y, z: p.z + Math.sin((k * Math.PI) / 4) * long };
      const j = m.nav.nearest(q, 1);
      if (j < 0 || Math.abs(m.nav.nodes[j].y - p.y) > 0.05 || !m.nav.straight(p, q)) continue;
      if (m.world.col.canSee(p.x, p.y + 1.5, p.z, q.x, q.y + 1.5, q.z)) return [p, q];
    }
  }
  throw new Error('no lane');
}
function put(m: Match, kind: ZombieKind, at: P, traits: Trait[] = [], boss?: BossKind, round = 1): Actor {
  const z = m.horde.spawn(m, kind, round, traits, boss)!;
  const b = m.horde.brains.get(z.id)!;
  b.rise = b.rest = b.cool = b.call = 0;
  z.doing = null;
  [z.x, z.y, z.z] = [at.x, at.y, at.z];
  return z;
}
const stand = (a: Actor, p: P): void => void ([a.x, a.y, a.z] = [p.x, p.y, p.z]);
const face = (z: Actor, p: P): void => void (z.yaw = Math.atan2(z.x - p.x, z.z - p.z));
const signs = (ev: SimEvent[], what: SignEvent['what']): SignEvent[] => ev.filter((e): e is SignEvent => e.t === 'sign' && e.what === what);
const hurt = (ev: SimEvent[], a: Actor): boolean => ev.some((e) => e.t === 'hurt' && e.id === a.id);
/** Seconds from the first moment it does this until `end` is true. */
function announced(r: Rig, z: Actor, doing: Doing, end: () => boolean, sec = 5, each?: (t: number) => void): number {
  let from = -1;
  let to = -1;
  run(r.m, sec, (t) => {
    each?.(t);
    if (from < 0 && z.doing === doing) from = t;
    if (from >= 0 && to < 0 && end()) to = t;
  });
  expect(from, doing).toBeGreaterThanOrEqual(0);
  expect(to, `after ${doing}`).toBeGreaterThanOrEqual(0);
  return to - from;
}

describe('screamer', () => {
  it('breathes in first, then the others hurry and a few more come', () => {
    const r = night();
    const [p, q] = lane(r.m, 10);
    stand(r.a, p);
    r.a.maxHp = r.a.hp = 1e6;
    const z = put(r.m, 'screamer', q);
    const w = put(r.m, 'walker', { ...q, x: q.x + 1.5 });
    const t = announced(r, z, 'scream', () => signs(r.ev, 'scream').length > 0, 3);
    expect(t).toBeGreaterThan(SCREAM.windup - 0.05);
    expect(r.m.horde.brains.get(w.id)!.frenzy).toBeGreaterThan(0);
    const more = r.m.horde.brains.size - 2;
    expect(more).toBeGreaterThanOrEqual(1);
    expect(more).toBeLessThanOrEqual(3);
    let top = 0;
    run(r.m, SCREAM.hurry, () => {
      for (const b of r.m.horde.brains.values()) if (b.rise <= 0 && b.a.grounded) top = Math.max(top, Math.hypot(b.a.vx, b.a.vz));
    });
    expect(top).toBeLessThan(TOP_SPEED + 0.2);
    run(r.m, 1);
    expect(r.m.horde.brains.get(w.id)!.frenzy).toBeLessThanOrEqual(0);
  });
  it('is silenced by a hit while it breathes in', () => {
    const r = night();
    const [p, q] = lane(r.m, 10);
    stand(r.a, p);
    const z = put(r.m, 'screamer', q);
    run(r.m, 0.4);
    expect(z.doing).toBe('scream');
    r.m.hurt(z, r.a, z.maxHp * 0.3, false, 'argon', [z.x, z.y + 1.2, z.z]);
    expect(z.alive).toBe(true);
    run(r.m, 2);
    expect(signs(r.ev, 'scream')).toHaveLength(0);
  });
});

describe('riot shield', () => {
  const rig = (): Rig & { z: Actor; p: P; q: P } => {
    const r = night();
    const [p, q] = lane(r.m, 8);
    stand(r.a, p);
    const z = put(r.m, 'shield', q);
    face(z, p);
    return { ...r, z, p, q };
  };
  it('covers the front until it breaks, and shows it', () => {
    const { m, a, ev, z } = rig();
    const hp = z.hp;
    const hit = () => m.hurt(z, a, 40, false, 'argon', [z.x - Math.sin(z.yaw) * 0.4, z.y + 1.2, z.z - Math.cos(z.yaw) * 0.4]);
    hit();
    expect(z.hp).toBe(hp);
    expect(z.guard).toBeLessThan(1);
    for (let i = 0; i < 40 && z.guard > 0; i++) hit();
    expect(z.guard).toBe(0);
    expect(z.doing).toBe('stun');
    expect(signs(ev, 'guard').at(-1)!.r).toBe(0);
    hit();
    expect(z.hp).toBeLessThan(hp);
  });
  it('covers neither feet nor back', () => {
    const { m, a, z } = rig();
    const hp = z.hp;
    m.hurt(z, a, 20, false, 'argon', [z.x, z.y + 0.3, z.z]);
    expect(z.hp).toBeLessThan(hp);
    expect(z.guard).toBe(1);
    const then = z.hp;
    stand(a, { x: z.x + Math.sin(z.yaw) * 4, y: z.y, z: z.z + Math.cos(z.yaw) * 4 });
    m.hurt(z, a, 20, false, 'argon', [z.x, z.y + 1.2, z.z]);
    expect(z.hp).toBeLessThan(then);
    expect(z.guard).toBe(1);
  });
  it('gives way to blasts', () => {
    const { m, a, z } = rig();
    m.hurt(z, a, z.maxHp * 0.5, false, 'frag', [z.x, z.y + 1, z.z]);
    expect(z.guard).toBe(0);
    expect(z.hp).toBeLessThan(z.maxHp);
  });
  it('opens when somebody slides into it', () => {
    const { m, a, ev, z } = rig();
    stand(a, { x: z.x - Math.sin(z.yaw) * 1.2, y: z.y, z: z.z - Math.cos(z.yaw) * 1.2 });
    a.stance = 'slide';
    a.vx = Math.sin(z.yaw) * 7;
    a.vz = Math.cos(z.yaw) * 7;
    m.tick(1 / 120);
    expect(z.doing).toBe('stun');
    expect(signs(ev, 'knock')).toHaveLength(1);
    a.vx = a.vz = 0;
    a.stance = 'stand';
    const hp = z.hp;
    m.hurt(z, a, 20, false, 'argon', [z.x, z.y + 1.2, z.z]);
    expect(z.hp).toBeLessThan(hp);
    expect(z.guard).toBe(1);
    run(m, GUARD.open + 0.1);
    expect(z.doing).not.toBe('stun');
  });
  it('turns slower than a sprinting player runs around it', () => {
    const { m, a, z, q } = rig();
    a.maxHp = a.hp = 1e6;
    let behind = false;
    let w = Math.atan2(-Math.cos(z.yaw), -Math.sin(z.yaw));
    run(m, 2, () => {
      w += (SPRINT_SPEED * 0.8) / 2 / 120;
      stand(a, { x: z.x + Math.cos(w) * 2, y: q.y, z: z.z + Math.sin(w) * 2 });
      const l = 2;
      if ((-Math.sin(z.yaw) * (a.x - z.x) - Math.cos(z.yaw) * (a.z - z.z)) / l < GUARD.front) behind = true;
    });
    expect(behind).toBe(true);
  });
});

describe('leaper', () => {
  const rig = (): Rig & { z: Actor; p: P } => {
    const r = night();
    const [p, q] = lane(r.m, 8);
    stand(r.a, p);
    r.a.maxHp = r.a.hp = 1000;
    return { ...r, z: put(r.m, 'leaper', q), p };
  };
  it('marks the spot at least 0.6 s before it takes off', () => {
    const r = rig();
    const t = announced(r, r.z, 'crouch', () => r.z.doing === 'leap', 3);
    expect(t).toBeGreaterThanOrEqual(0.6);
    expect(signs(r.ev, 'mark').length).toBeGreaterThan(0);
  });
  it('hits whoever stays and misses whoever leaves', () => {
    for (const go of [false, true]) {
      const r = rig();
      run(r.m, 1.75, () => {
        if (go && r.z.doing) r.a.x += 4.5 / 120;
      });
      expect(signs(r.ev, 'thud')).toHaveLength(1);
      expect(hurt(r.ev, r.a)).toBe(!go);
    }
  });
  it('can be shot out of the air', () => {
    const r = rig();
    let shot = false;
    run(r.m, 2, () => {
      if (shot || r.z.doing !== 'leap' || r.z.y < r.p.y + 0.5) return;
      shot = true;
      r.m.hurt(r.z, r.a, r.z.maxHp * 0.3, false, 'argon', [r.z.x, r.z.y + 1.2, r.z.z]);
    });
    expect(shot).toBe(true);
    expect(r.z.alive).toBe(true);
    expect(hurt(r.ev, r.a)).toBe(false);
    expect(r.z.grounded).toBe(true);
  });
});

describe('traits', () => {
  it('armoured: plates take the first hits', () => {
    const { m, a, ev } = night();
    const z = put(m, 'walker', open(m), ['armoured']);
    const at: [number, number, number] = [z.x, z.y + 1.2, z.z];
    m.hurt(z, a, 20, false, 'argon', at);
    expect(z.hp).toBe(z.maxHp);
    expect(z.plate).toBeLessThan(1);
    m.hurt(z, a, z.maxHp * 0.8, false, 'argon', at);
    expect(z.plate).toBe(0);
    expect(z.hp).toBeLessThan(z.maxHp);
    expect(signs(ev, 'plate').at(-1)!.r).toBe(0);
  });
  it('burning: leaves fire where it falls, and never burns itself', () => {
    const { m, a } = night();
    const z = put(m, 'walker', open(m), ['burning']);
    m.hurt(z, a, 50, false, 'fire', [z.x, z.y, z.z]);
    expect(z.hp).toBe(z.maxHp);
    const n = m.arsenal.clouds.length;
    m.hurt(z, a, 9999, false, 'argon', [z.x, z.y + 1, z.z]);
    expect(m.arsenal.clouds.length).toBe(n + 1);
    // Many of them do not turn the map into a sea of flames
    for (let i = 0; i < 12; i++) m.kill(put(m, 'walker', open(m), ['burning']), a, 'argon', false, [0, 0, 0]);
    expect(m.arsenal.clouds.filter((c) => c.by === 'horde').length).toBeLessThanOrEqual(5);
  });
  it('frozen: its touch slows for a moment, and so does its end', () => {
    const { m, a, ev } = night();
    const p = open(m);
    stand(a, p);
    a.maxHp = a.hp = 1000;
    const z = put(m, 'walker', { ...p, x: p.x + 1 }, ['frozen']);
    run(m, 1);
    expect(a.chill).toBeGreaterThan(0);
    a.chill = 0;
    m.kill(z, a, 'argon', false, [0, 0, 0]);
    expect(signs(ev, 'ice')).toHaveLength(1);
    expect(a.chill).toBeCloseTo(CHILL.burst);
    run(m, CHILL.burst + 0.05);
    expect(a.chill).toBe(0);
    // Slower, but still faster than anything on foot
    expect(SPRINT_SPEED * CHILL.slow).toBeGreaterThan(TOP_SPEED);
  });
  it('split: two small ones stand up, which do not split again', () => {
    const { m, a } = night();
    const z = put(m, 'walker', open(m), ['split']);
    const n = m.horde.brains.size;
    m.kill(z, a, 'argon', false, [0, 0, 0]);
    const kids = [...m.horde.brains.values()].map((b) => b.a).filter((x) => x !== z && x.alive);
    expect(kids).toHaveLength(n - 1 + 2);
    for (const k of kids) {
      expect(k.traits).toEqual([]);
      expect(k.size).toBeLessThan(0.8);
      expect(k.maxHp).toBeLessThan(z.maxHp * 0.4);
    }
  });
  it('does nothing special when the whole night is swept away', () => {
    const { m } = night();
    const z = put(m, 'walker', open(m), ['split', 'burning', 'frozen']);
    m.kill(z, null, 'blast', false, [0, 0, 0]);
    expect([...m.horde.brains.values()].filter((b) => b.a.alive)).toHaveLength(0);
    expect(m.arsenal.clouds).toHaveLength(0);
  });
  it('warden: holds a hand over the others, but not over itself', () => {
    const { m, a, ev } = night();
    const p = open(m);
    const w = put(m, 'walker', p, ['warden']);
    const z = put(m, 'walker', { ...p, x: p.x + 2 });
    run(m, 0.2);
    const at = (v: Actor): [number, number, number] => [v.x, v.y + 1.2, v.z];
    m.hurt(z, a, 50, false, 'argon', at(z));
    m.hurt(w, a, 50, false, 'argon', at(w));
    const [soft, full] = [z.maxHp - z.hp, w.maxHp - w.hp];
    expect(soft / full).toBeCloseTo(WARD.through, 1);
    expect(signs(ev, 'ward').length).toBe(1);
    m.kill(w, a, 'argon', false, [0, 0, 0]);
    run(m, 0.2);
    const hp = z.hp;
    m.hurt(z, a, 50, false, 'argon', at(z));
    expect(hp - z.hp).toBeCloseTo(full, 0);
  });
  it('healer: mends the others in steps', () => {
    const { m, ev } = night();
    const p = open(m);
    put(m, 'walker', p, ['healer']);
    const z = put(m, 'walker', { ...p, x: p.x + 2 });
    z.hp = 1;
    run(m, HEAL.every + 0.1);
    expect(signs(ev, 'heal').length).toBeGreaterThan(0);
    expect(z.hp).toBeGreaterThanOrEqual(1 + z.maxHp * HEAL.k - 1);
    expect(z.hp).toBeLessThanOrEqual(z.maxHp);
  });
  it('go together, two at a time', () => {
    const { m, a } = night();
    const z = put(m, 'brute', open(m), ['armoured', 'split']);
    m.hurt(z, a, z.maxHp * 5, false, 'argon', [z.x, z.y + 1.2, z.z]);
    expect(z.alive).toBe(false);
    expect([...m.horde.brains.values()].filter((b) => b.a.alive && b.a !== z)).toHaveLength(2);
  });
});

describe('bosses', () => {
  it('take turns every fifth round', () => {
    expect([5, 10, 15, 20, 25].map(bossOf)).toEqual([0, 1, 2, 3, 0]);
    const { m } = night();
    expect(m.horde.spawn(m, 'boss', 10)!.boss).toBe(1);
  });
  it('are two different ones when two come at once', () => {
    const { m } = night();
    for (const round of [30, 35, 40, 45]) {
      const [x, y] = [m.horde.spawn(m, 'boss', round)!, m.horde.spawn(m, 'boss', round)!];
      expect(x.boss).not.toBe(y.boss);
      m.kill(x, null, 'blast', false, [0, 0, 0]);
      m.kill(y, null, 'blast', false, [0, 0, 0]);
      run(m, 6);
    }
  });
  const rig = (boss: BossKind, long: number): Rig & { z: Actor; p: P; q: P } => {
    const r = night();
    const [p, q] = lane(r.m, long);
    stand(r.a, p);
    r.a.maxHp = r.a.hp = 1000;
    const z = put(r.m, 'boss', q, [], boss);
    face(z, p);
    return { ...r, z, p, q };
  };
  it('thrower: the rubble hits whoever stays, and is seen for about a second', () => {
    for (const go of [false, true]) {
      const r = rig(1, 11);
      const t = announced(
        r,
        r.z,
        'throw',
        () => signs(r.ev, 'crash').length > 0,
        3,
        () => {
          if (go && signs(r.ev, 'lob').length) r.a.x += 4.5 / 120;
        }
      );
      const lob = signs(r.ev, 'lob')[0];
      expect(lob.s).toBeGreaterThanOrEqual(LOB.min);
      expect(Math.hypot(lob.to![0] - r.p.x, lob.to![2] - r.p.z)).toBeLessThan(1);
      expect(t).toBeGreaterThan(LOB.windup + LOB.min - 0.1);
      expect(hurt(r.ev, r.a)).toBe(!go);
    }
  });
  it('charger: runs straight, misses whoever steps aside, and is stunned by a wall', () => {
    for (const go of [false, true]) {
      const r = rig(2, 9);
      const [ux, uz] = [(r.p.x - r.q.x) / 9, (r.p.z - r.q.z) / 9];
      const t = announced(
        r,
        r.z,
        'aim',
        () => r.z.doing === 'charge',
        2.6,
        () => {
          if (!go || r.z.doing !== 'charge' || Math.hypot(r.a.x - r.p.x, r.a.z - r.p.z) > 2.2) return;
          r.a.x += (-uz * 5) / 120;
          r.a.z += (ux * 5) / 120;
        }
      );
      expect(t).toBeGreaterThan(CHARGE.windup - 0.05);
      expect(hurt(r.ev, r.a)).toBe(!go);
    }
    const r = rig(2, 9);
    const [ux, uz] = [(r.p.x - r.q.x) / 9, (r.p.z - r.q.z) / 9];
    let wall = false;
    let far = 0;
    run(r.m, 5, () => {
      if (r.z.doing === 'charge' && !wall) {
        wall = true;
        const [x, z] = [r.p.x - ux * 2.5, r.p.z - uz * 2.5];
        r.m.world.col.addBox({ minX: x - 1.2, maxX: x + 1.2, minY: r.p.y, maxY: r.p.y + 3, minZ: z - 1.2, maxZ: z + 1.2 } as never);
      }
      if (r.z.doing === 'stun') far = Math.max(far, r.z.attackT, 0.01);
    });
    expect(signs(r.ev, 'crash').length).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(0);
  });
  it('charger: takes more while it is stunned', () => {
    const r = rig(2, 9);
    const at = (): [number, number, number] => [r.z.x, r.z.y + 1.6, r.z.z];
    r.m.hurt(r.z, r.a, 40, false, 'argon', at());
    const usual = r.z.maxHp - r.z.hp;
    const b = r.m.horde.brains.get(r.z.id)!;
    b.act = 'stun';
    b.actT = 1;
    const hp = r.z.hp;
    r.m.hurt(r.z, r.a, 40, false, 'argon', at());
    expect((hp - r.z.hp) / usual).toBeCloseTo(1.6, 1);
  });
  it('caller: hides behind those it called, or until somebody walks in', () => {
    const r = rig(3, 11);
    const t = announced(r, r.z, 'call', () => r.z.guard > 0, 3);
    expect(t).toBeGreaterThan(DOME.windup - 0.05);
    const called = [...r.m.horde.brains.values()].filter((b) => b.master === r.z.id);
    expect(called.length).toBeGreaterThan(0);
    const at = (): [number, number, number] => [r.z.x, r.z.y + 1.4, r.z.z];
    let hp = r.z.hp;
    r.m.hurt(r.z, r.a, 100, false, 'argon', at());
    const out = hp - r.z.hp;
    stand(r.a, { x: r.z.x + 1.5, y: r.z.y, z: r.z.z });
    hp = r.z.hp;
    r.m.hurt(r.z, r.a, 100, false, 'argon', at());
    expect(out / (hp - r.z.hp)).toBeCloseTo(DOME.through, 1);
    stand(r.a, r.p);
    for (const b of called) r.m.kill(b.a, r.a, 'argon', false, [0, 0, 0]);
    run(r.m, 0.1);
    expect(r.z.guard).toBe(0);
  });
  it('caller: hands grab whoever stands, not whoever walks or jumps', () => {
    for (const how of ['stand', 'walk', 'jump'] as const) {
      // Long enough that whoever walks never comes within reach of its arms
      const r = rig(3, 16);
      r.m.horde.brains.get(r.z.id)!.call = 99;
      const [ux, uz] = [(r.q.x - r.p.x) / 16, (r.q.z - r.p.z) / 16];
      let bursts = 0;
      const t = announced(
        r,
        r.z,
        'grasp',
        () => signs(r.ev, 'burst').length > 0,
        4,
        () => {
          const n = signs(r.ev, 'burst').length;
          // Walks on from the first mark, no faster than anybody walks
          if (how === 'walk' && signs(r.ev, 'mark').length && n < 3) {
            [r.a.vx, r.a.vz] = [ux * 4.4, uz * 4.4];
            r.a.x += r.a.vx / 120;
            r.a.z += r.a.vz / 120;
          }
          // In the air whenever one is about to open
          if (how === 'jump') r.a.y = r.p.y + 0.7;
          bursts = n;
        }
      );
      expect(t).toBeGreaterThan(GRASP.windup + GRASP.fuse - 0.1);
      expect(bursts).toBeGreaterThan(1);
      expect(hurt(r.ev, r.a), how).toBe(how === 'stand');
    }
  });
});

describe('fair and stable', () => {
  it('never takes a player with full health and plates down with one hit', () => {
    for (const difficulty of ['recruit', 'mercenary', 'veteran'] as const) {
      const m = match(config('zombies', 'yard', { bots: 0, difficulty }));
      const a = m.addPlayer('p', 'P');
      m.begin();
      run(m, 3.2);
      a.shield = 0;
      const z = m.horde.spawn(m, 'walker', 500)!;
      for (const dmg of [...Object.values(ZOMBIES).map((k) => k.dmg), LEAP.dmg, LOB.dmg, CHARGE.dmg, GRASP.dmg]) {
        a.hp = a.maxHp;
        m.hurt(a, z, dmg, false, 'zombie', [a.x, a.y + 1, a.z]);
        expect(a.alive && a.mobile, `${difficulty} ${dmg}`).toBe(true);
      }
    }
  });
  it('never lets more than the limit walk, however many are called', () => {
    const { m, a } = night();
    a.maxHp = a.hp = 1e9;
    for (let i = 0; i < 24; i++) m.horde.spawn(m, i % 3 ? 'walker' : 'screamer', 20, i % 5 ? [] : ['split']);
    m.horde.spawn(m, 'boss', 20);
    let most = 0;
    run(m, 20, (t) => {
      if (Math.round(t * 120) % 240 === 0) {
        const z = [...m.horde.brains.values()].find((b) => b.a.traits.includes('split') && b.a.alive);
        if (z) m.kill(z.a, a, 'argon', false, [0, 0, 0]);
      }
      most = Math.max(most, [...m.horde.brains.values()].filter((b) => b.a.alive).length);
    });
    expect(most).toBeLessThanOrEqual(MAX_ALIVE);
  });
  it('counts health in the millions without losing track', () => {
    const { m, a } = night();
    m.horde.hpMult = 40;
    for (const [kind, boss] of [['shield'], ['walker'], ['boss', 3]] as [ZombieKind, BossKind?][]) {
      const z = put(m, kind, open(m), ['armoured'], boss, 100);
      expect(z.maxHp).toBeGreaterThan(1e6);
      const hit = z.maxHp / 20;
      let n = 0;
      while (z.alive && n++ < 400) m.hurt(z, a, hit, false, 'argon', [z.x, z.y + 1.2, z.z]);
      expect(z.alive).toBe(false);
      for (const v of [z.guard, z.plate]) expect(v).toBeGreaterThanOrEqual(0);
    }
  });
  const kinds: [ZombieKind, BossKind?][] = [['screamer'], ['shield'], ['leaper'], ['boss', 1], ['boss', 2], ['boss', 3]];
  it.each([...PLAYABLE])(
    'brings every new kind and boss to somebody on %s',
    (map) => {
      for (const [kind, boss] of kinds) {
        const { m, a } = night(map, 1, 3);
        a.maxHp = a.hp = 1e9;
        const list = Array.from({ length: 4 }, () => m.horde.spawn(m, kind, 1, [], boss)!);
        const near = new Set<string>();
        // Two of the bosses keep their distance: being in sight and close enough to attack is all they want
        const want = boss === 1 || boss === 3 ? 24 : 4;
        run(m, 45, () => {
          for (const z of list) if (!z.alive || Math.hypot(z.x - a.x, z.z - a.z) < want) near.add(z.id);
        });
        expect(near.size, `${kind} ${boss ?? ''}`).toBe(list.length);
        for (const z of list) expect(Number.isFinite(z.x + z.y + z.z)).toBe(true);
      }
    },
    90_000
  );
  it.each([...PLAYABLE])(
    'survives a crowd of elites with two bosses around somebody who moves on %s',
    (map) => {
      const { m, a } = night(map, 1, 9);
      a.maxHp = a.hp = 1e9;
      const all: ZombieKind[] = ['walker', 'runner', 'brute', 'spitter', 'bomber', 'screamer', 'shield', 'leaper'];
      for (let i = 0; i < 24; i++) m.horde.spawn(m, all[i % all.length], 30, [TRAITS[i % 6], TRAITS[(i * 5 + 1) % 6]]);
      m.horde.spawn(m, 'boss', 30, ['frozen']);
      m.horde.spawn(m, 'boss', 30, ['warden']);
      const spots = m.nav.nodes.filter((_, i) => m.nav.open[i]);
      const col = m.world.col;
      run(m, 12, (t) => {
        if (Math.round(t * 120) % 360 === 0) stand(a, m.rng.pick(spots));
        for (const b of m.horde.brains.values()) {
          const z = b.a;
          if (!z.alive || b.rise > 0) continue;
          if (!Number.isFinite(z.x + z.y + z.z + z.hp)) throw new Error(`${z.zombie} is nowhere`);
          if (z.y < col.killPlaneY) throw new Error(`${z.zombie} fell out of ${map}`);
        }
      });
    },
    60_000
  );
});

describe('ways to the players', () => {
  it('are the same in pieces as in one go, and no piece takes long', () => {
    const { nav } = match(config('zombies', 'belfry'));
    const n = nav.nodes.length;
    for (const goals of [[0], [Math.floor(n / 2), n - 1]]) {
      const whole = nav.flow(goals);
      const parts = nav.search(goals);
      let k = 1;
      while (!parts.run(1200)) k++;
      expect(k).toBeGreaterThan(5);
      expect(parts.dist).toEqual(whole.dist);
      expect(parts.next).toEqual(whole.next);
      // Every hop leads nearer, along a way that exists
      for (let i = 0; i < n; i++) {
        const to = whole.next[i];
        if (to < 0 || to === i) continue;
        const cost = Math.min(...nav.edges[i].filter((e) => e.to === to).map((e) => e.cost));
        expect(whole.dist[i]).toBeCloseTo(whole.dist[to] + cost, 2);
      }
    }
  });
});
