import { describe, expect, it } from 'vitest';
import { SECONDARY_IDS, WEAPON_DEFS, defaultAttachments } from '../src/weapons/WeaponDefs';
import { computeStats } from '../src/weapons/Gunsmith';

describe('Nightjar', () => {
  it('is a sidearm that is always silent', () => {
    expect(SECONDARY_IDS).toContain('nightjar');
    for (const muzzle of ['none', 'brake'] as const)
      expect(computeStats('nightjar', { ...defaultAttachments('nightjar'), muzzle }).suppressed).toBe(true);
  });
  it('ends it with one hit to the head at any distance', () => {
    const g = WEAPON_DEFS.nightjar;
    expect(g.damage * g.headMult * g.minMult).toBeGreaterThanOrEqual(150);
    expect(WEAPON_DEFS.nightjar.damage * 2).toBeGreaterThan(100);
  });
});
