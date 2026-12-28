import { expect, it } from 'vitest';
import { WeaponSystem } from '../src/weapons/WeaponSystem';
import { config, match } from './helpers';

it('goes back to the last used weapon, the knife included', () => {
  const g = new WeaponSystem();
  g.equip(['kestrel', 'finch'], {});
  g.swapLast();
  expect([g.active, g.knife]).toEqual([1, false]);
  g.swapLast();
  expect(g.active).toBe(0);
  g.drawKnife();
  expect(g.knife).toBe(true);
  g.swapLast();
  expect([g.active, g.knife]).toEqual([0, false]);
  g.swapLast();
  expect(g.knife).toBe(true);
  g.select(1);
  g.swapLast();
  expect(g.knife).toBe(true);
});

it('hurts like the knife in CS: 40 and 25, a stab 65, from behind 90 and dead', () => {
  const m = match(config('duel', 'yard', { bots: 1 }));
  const me = m.addPlayer('me', 'Me');
  m.begin();
  m.state.phase = 'live';
  const foe = [...m.bots.values()][0].a;
  const place = (yaw: number) => {
    me.revive(0, foe.y, 0, 0);
    foe.revive(0, foe.y, -1.2, yaw);
    me.shield = foe.shield = me.swingT = me.cutT = 0;
    me.blade = true;
    me.x = foe.x;
    me.z = foe.z + 1.2;
  };
  const front = Math.PI;
  place(front);
  m.arsenal.swing(me);
  expect(foe.hp).toBe(60);
  const quick = me.swingT;
  // Too early, nothing happens
  m.arsenal.swing(me);
  expect(foe.hp).toBe(60);
  me.swingT = 0;
  m.arsenal.swing(me);
  expect(foe.hp).toBe(35);
  place(front);
  m.arsenal.swing(me, true);
  expect(foe.hp).toBe(35);
  expect(me.swingT).toBeGreaterThan(quick);
  place(0);
  m.arsenal.swing(me);
  expect(foe.hp).toBe(10);
  place(0);
  m.arsenal.swing(me, true);
  expect(foe.alive).toBe(false);
});
