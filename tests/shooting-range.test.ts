import { describe, expect, it } from 'vitest';
import { kitOf } from '../src/core/Storage';
import { TARGETS } from '../src/maps/mapRange';
import { placeOf, ShootingRange } from '../src/modes/range';
import type { SimEvent } from '../src/sim/events';
import { defaultClasses } from '../src/weapons/Kit';
import { computeStats } from '../src/weapons/Gunsmith';
import { defaultAttachments } from '../src/weapons/WeaponDefs';
import { config, match, run, world } from './helpers';

const stand = () => {
  const ev: SimEvent[] = [];
  const m = match(config('range', 'range', { bots: 0 }), ev);
  const a = m.addPlayer('p0', 'P0', kitOf(defaultClasses()[0]));
  m.begin();
  run(m, 2.5);
  return { m, a, ev, range: m.mode as ShootingRange };
};
const at = (i: number) => `t${i}`;
const shoot = (r: ReturnType<typeof stand>, i: number, high = 1.2) => {
  const { m, a } = r;
  const z = m.actors.get(at(i))!;
  [a.x, a.y, a.z] = [2, 0, z.z];
  const o: [number, number, number] = [a.x, a.y + 1.6, a.z];
  const d = [z.x - o[0], z.y + high - o[1], z.z - o[2]];
  const l = Math.hypot(...d);
  m.fire(a, o, [[d[0] / l, d[1] / l, d[2] / l]], computeStats('argon', defaultAttachments('argon')), null);
};

describe('the shooting range', () => {
  it('puts up every target, and none of them ever harms anybody', () => {
    const r = stand();
    expect([...r.m.actors.values()].filter((x) => x.kind === 'bot' && x.alive)).toHaveLength(TARGETS.length);
    run(r.m, 6);
    expect([r.a.hp, r.a.deaths]).toEqual([100, 0]);
    expect(r.m.over).toBe(false);
  });
  it('moves the ones that should move and leaves the others where they are', () => {
    const r = stand();
    const before = TARGETS.map((_, i) => r.m.actors.get(at(i))!.z);
    run(r.m, 0.7);
    TARGETS.forEach((p, i) => {
      const z = r.m.actors.get(at(i))!.z;
      if (p.move) expect(z, `target ${i}`).not.toBeCloseTo(before[i], 2);
      else expect(z, `target ${i}`).toBe(before[i]);
    });
  });
  it('keeps every target clear of walls on its whole way', () => {
    const w = world('range');
    for (const p of TARGETS)
      for (let t = 0; t < 40; t += 0.1) {
        const [x, y, z] = placeOf(p, t);
        expect(w.col.hasHeadroom(x, y + 0.05, z, 0.35, 1.7), `${p.x} ${p.z} at ${t.toFixed(1)}`).toBe(true);
      }
  });
  it('counts damage, distance, hits and the time to kill, and the target comes back', () => {
    const r = stand();
    const z = r.m.actors.get(at(1))!;
    let n = 0;
    while (z.alive && n < 20) {
      shoot(r, 1);
      n++;
      if (z.alive) run(r.m, 0.1);
    }
    const s = r.range.sheet;
    expect(z.alive).toBe(false);
    expect(s.hits).toBe(n);
    expect(s.kill).toBeCloseTo((n - 1) * 0.1, 1);
    expect(s.dist).toBeCloseTo(23, 0);
    expect(s.dmg).toBeGreaterThan(0);
    run(r.m, 1.5);
    expect(z.alive).toBe(true);
    // At once a target again, not protected for two seconds
    shoot(r, 1);
    expect(z.hp).toBeLessThan(z.maxHp);
    run(r.m, 0.02);
    expect([r.range.sheet.shots, r.range.sheet.met]).toEqual([n + 1, n + 1]);
    r.range.reset(r.m);
    run(r.m, 0.1);
    expect(r.range.sheet).toMatchObject({ shots: 0, met: 0, kill: null });
  });
  it('tells a hit on the head from one on the body', () => {
    const r = stand();
    shoot(r, 9, 1.65);
    const { head, dmg } = r.range.sheet;
    run(r.m, 0.2);
    shoot(r, 9, 1.0);
    expect([head, r.range.sheet.head]).toEqual([true, false]);
    expect(dmg).toBeGreaterThan(r.range.sheet.dmg);
  });
  it('changes the gun at once and never runs out of grenades', () => {
    const r = stand();
    expect(r.m.canSuit(r.a)).toBe(true);
    r.a.grenades = r.a.tacticals = 0;
    run(r.m, 0.1);
    expect([r.a.grenades, r.a.tacticals]).toEqual([2, 2]);
  });
});
