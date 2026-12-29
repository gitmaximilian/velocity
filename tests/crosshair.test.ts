import { describe, expect, it } from 'vitest';
import { aimLook, type AimFrame } from '../src/ui/Crosshair';

const calm: AimFrame = {
  on: true,
  style: 'dynamic',
  shape: 'ar',
  spread: 10,
  speed: 0,
  sprint: 0,
  air: false,
  slide: false,
  crouch: false,
  ads: 0,
  reload: null,
  sinceShot: 99,
  mag: 1,
  foe: false,
};
const look = (o: Partial<AimFrame> = {}) => aimLook({ ...calm, ...o });

describe('the crosshair', () => {
  it('opens with everything that makes a shot worse', () => {
    const gap = look().gap;
    expect(look({ speed: 6 }).gap).toBeGreaterThan(gap);
    expect(look({ air: true }).gap).toBeGreaterThan(look({ speed: 6 }).gap);
    expect(look({ sinceShot: 0 }).gap).toBeGreaterThan(gap + 5);
    expect(look({ sinceShot: 0.4 }).gap).toBeCloseTo(gap, 1);
    expect(look({ crouch: true }).gap).toBeLessThan(gap);
  });
  it('steps back while the gun cannot fire', () => {
    expect(look({ sprint: 1 })).toMatchObject({ up: 0, side: 0.5 });
    expect(look({ sprint: 2 }).side).toBeLessThan(0.3);
    expect(look({ reload: 0.5 })).toMatchObject({ up: 0, side: 0 });
    expect(look({ reload: 0.5 }).dot).toBeGreaterThan(0);
  });
  it('leaves the picture to the sight, but not with a bow', () => {
    expect(look({ ads: 0.45 })).toMatchObject({ up: 0, side: 0, dot: 0 });
    expect(look({ ads: 0.2 }).gap).toBeLessThan(look().gap);
    expect(look({ ads: 1, shape: 'bow' }).up).toBe(1);
  });
  it('leans in a slide and stays put for whoever wants it still', () => {
    expect(look({ slide: true }).tilt).toBeGreaterThan(0);
    const still = look({ style: 'static' });
    expect(look({ style: 'static', air: true, speed: 9, slide: true, sinceShot: 0 })).toEqual(still);
  });
});
