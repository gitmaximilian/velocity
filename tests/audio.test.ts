import { describe, expect, it } from 'vitest';
import { effectRecipes } from '../src/audio/effects';
import { peakOf, Sketch } from '../src/audio/Sketch';
import { Rng } from '../src/core/Rng';

const recipes = effectRecipes();
const WARNINGS = ['warn', 'swell', 'breath', 'coil', 'heave', 'snort', 'charge', 'call', 'grasp'].map((k) => `zombie.${k}`);
const SIGNS = [
  'guard',
  'guard.break',
  'plate',
  'plate.break',
  'ward',
  'ward.end',
  'knock',
  'scream',
  'lob',
  'thud',
  'crash',
  'burst',
  'heal',
  'ice',
  'chill',
  'call',
  'split',
].map((k) => `sign.${k}`);

describe('sounds of the horde', () => {
  it.each([...WARNINGS, ...SIGNS])('%s can be heard and stays clean', (key) => {
    const r = recipes[key];
    expect(r).toBeDefined();
    const s = new Sketch(r.sec, new Rng(7));
    r.paint(s, 0);
    const d = s.faded();
    let sum = 0;
    for (const v of d) sum += v * v;
    const level = 10 * Math.log10(sum / d.length);
    expect(Number.isFinite(level)).toBe(true);
    expect(level).toBeGreaterThan(-42);
    expect(level).toBeLessThan(-6);
    expect(peakOf(d)).toBeGreaterThan(0.05);
  });
  it('announces with voices that differ from each other', () => {
    // Zero crossings and length together tell them apart, however roughly
    const mark = WARNINGS.map((k) => {
      const s = new Sketch(recipes[k].sec, new Rng(7));
      recipes[k].paint(s, 0);
      const d = s.faded();
      let n = 0;
      for (let i = 1; i < d.length; i++) if (d[i] > 0 !== d[i - 1] > 0) n++;
      return [recipes[k].sec, Math.log2(n / recipes[k].sec)];
    });
    for (let i = 0; i < mark.length; i++)
      for (let j = 0; j < i; j++)
        expect(Math.abs(mark[i][0] - mark[j][0]) * 4 + Math.abs(mark[i][1] - mark[j][1]), `${WARNINGS[i]} ${WARNINGS[j]}`).toBeGreaterThan(
          0.12
        );
  });
});
