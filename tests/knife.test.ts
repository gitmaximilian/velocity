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

it('cuts twice from the front, stabs once, and a stab takes longer', () => {
  const m = match(config('duel', 'yard', { bots: 1 }));
  const me = m.addPlayer('me', 'Me');
  m.begin();
  m.state.phase = 'live';
  const foe = [...m.bots.values()][0].a;
  const face = () => {
    me.revive(0, foe.y, 0, 0);
    foe.revive(0, foe.y, -1.2, Math.PI);
    me.shield = foe.shield = me.swingT = 0;
    me.x = foe.x;
    me.z = foe.z + 1.2;
  };
  face();
  m.arsenal.swing(me);
  expect(foe.hp).toBe(25);
  const quick = me.swingT;
  face();
  m.arsenal.swing(me, true);
  expect(foe.alive).toBe(false);
  expect(me.swingT).toBeGreaterThan(quick);
});
