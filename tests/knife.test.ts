import { expect, it } from 'vitest';
import { WeaponSystem } from '../src/weapons/WeaponSystem';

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
