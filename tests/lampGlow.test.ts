import type * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAPS, PLAYABLE } from '../src/maps';
import { World } from '../src/maps/World';
import { accentLight, lampGlow, lampPatches } from '../src/view/LampGlow';
import { GEAR } from '../src/view/people/gear';
import { clothes, paleRim } from '../src/view/people/dress';
import { NIGHT, PEOPLE } from '../src/view/people/parts';
import { NEAR, dissolve } from '../src/view/spells';

const load = (id: (typeof PLAYABLE)[number]): World => {
  const w = new World();
  w.load(MAPS[id]);
  return w;
};

describe('light around the lamps', () => {
  it.each(PLAYABLE)('%s has some, in one small mesh', (id) => {
    const mesh = lampGlow(MAPS[id], load(id).col);
    expect(mesh).not.toBeNull();
    expect(mesh!.geometry.attributes.position.count / 3).toBeLessThan(25000);
    for (const v of mesh!.geometry.attributes.position.array) if (!Number.isFinite(v)) throw new Error('broken corner');
  });
  it.each(['yard', 'skydeck', 'pier', 'glasshouse', 'dam', 'velodrome'] as const)('%s is lit the same on both sides', (id) => {
    const x = lampPatches(MAPS[id], load(id).col).reduce((s, p) => s + p.at[0] * Math.max(...p.c), 0);
    expect(Math.abs(x)).toBeLessThan(12);
  });
  it.each(['yard', 'skydeck', 'glasshouse', 'dam', 'velodrome', 'pier'] as const)('%s shows its own colour', (id) => {
    const main = accentLight(id);
    const own = lampPatches(MAPS[id], load(id).col).filter((p) => {
      const k = Math.max(...p.c);
      return p.c.every((v, i) => Math.abs(v / k - main[i]) < 0.01);
    });
    expect(own.length).toBeGreaterThan(3);
  });
});

describe('the dead by night', () => {
  it('have a pale edge, and the living do not', () => {
    for (const p of PEOPLE) expect(paleRim(p)).toBe(0);
    for (const z of [...NIGHT, ...GEAR]) expect(paleRim(z)).toBeGreaterThan(0);
  });
  it('are never drawn through a wall', () => {
    const m: THREE.Material = clothes('door', 0, 0);
    expect(m.depthTest && m.depthWrite && !m.transparent).toBe(true);
  });
  it('dissolve closer than an arm', () => {
    expect(NEAR.gone).toBeLessThan(NEAR.whole);
    expect(NEAR.whole).toBeCloseTo(0.7);
    expect(dissolve('v')).toContain('discard');
  });
});
