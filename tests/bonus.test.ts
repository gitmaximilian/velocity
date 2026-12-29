import { describe, expect, it } from 'vitest';
import { gunRecipes } from '../src/audio/guns';
import { peakOf, Sketch } from '../src/audio/Sketch';
import { Rng } from '../src/core/Rng';
import { cleanLoadout } from '../src/core/Storage';
import type { BonusId } from '../src/core/types';
import { BOX_GUNS } from '../src/modes/nightRules';
import { weaponAt, weaponIndex } from '../src/net/protocol';
import { computeStats, damageAt, timeToKill } from '../src/weapons/Gunsmith';
import { defaultAttachments, FIRST_IDS, WEAPON_DEFS, WEAPON_ORDER } from '../src/weapons/WeaponDefs';

const IDS: BonusId[] = ['flurry', 'lumen', 'quill'];
const stats = (id: keyof typeof WEAPON_DEFS) => computeStats(id, defaultAttachments(id));
const kill = (id: keyof typeof WEAPON_DEFS, d: number) => timeToKill(stats(id), d);

describe('bonus series', () => {
  it('is marked, on offer everywhere and known in a room', () => {
    expect(WEAPON_ORDER.filter((id) => WEAPON_DEFS[id].bonus)).toEqual(IDS);
    for (const id of IDS) {
      expect(FIRST_IDS).toContain(id);
      expect(BOX_GUNS).toContain(id);
      expect(weaponAt(weaponIndex(id))).toBe(id);
      expect(cleanLoadout({ active: 0, classes: [{ primary: id, secondary: 'pip' }] }).classes[0].primary).toBe(id);
    }
  });
  it('the Flurry is quick up close and weak further out', () => {
    expect(kill('flurry', 6)).toBeLessThan(kill('dart', 6));
    expect(kill('flurry', 20)).toBeGreaterThan(kill('dart', 20));
    expect(stats('flurry').recoilV).toBeGreaterThan(stats('dart').recoilV * 1.3);
    // Less than three seconds of fire
    expect((stats('flurry').magSize * 60) / stats('flurry').rpm).toBeLessThan(3);
  });
  it('the Lumen fires fastest of all and does the least with each hit', () => {
    const others = WEAPON_ORDER.filter((id) => id !== 'lumen');
    for (const id of others) expect(stats('lumen').rpm).toBeGreaterThan(stats(id).rpm);
    for (const id of others.filter((id) => WEAPON_DEFS[id].pellets === 1)) expect(stats('lumen').damage).toBeLessThan(stats(id).damage);
    expect(kill('lumen', 6)).toBeGreaterThan(kill('dart', 6));
  });
  it('the Quill needs one hit to the body up to 45 m, the Monarch keeps the distance', () => {
    const [quill, monarch] = [stats('quill'), stats('monarch')];
    expect(damageAt(quill, 45, false)).toBeGreaterThanOrEqual(100);
    expect(damageAt(quill, 60, false)).toBeLessThan(100);
    expect(damageAt(quill, 200, true)).toBeGreaterThanOrEqual(100);
    expect(damageAt(monarch, 150, false)).toBeGreaterThanOrEqual(100);
    expect(quill.rpm).toBeGreaterThan(monarch.rpm);
    expect(quill.adsMs).toBeLessThan(monarch.adsMs);
  });
  it('has sounds of its own that stay clean', () => {
    const r = gunRecipes();
    for (const id of IDS)
      for (const key of [`shot.${id}`, `quiet.${id}`]) {
        const s = new Sketch(r[key].sec, new Rng(3));
        r[key].paint(s, 0);
        expect(peakOf(s.faded()), key).toBeGreaterThan(0.05);
      }
    for (const stage of ['out', 'in', 'seat', 'bolt']) expect(r[`reload.cell.halden.${stage}`]).toBeDefined();
    expect(r['cycle.quick']).toBeDefined();
  });
});
