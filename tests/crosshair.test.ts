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
  it('is there whatever you do, only a little weaker while the gun cannot fire', () => {
    for (const o of [
      { sprint: 1 },
      { sprint: 2, speed: 9 },
      { reload: 0.5 },
      { reload: 0.5, sprint: 2 },
      { air: true },
      { slide: true },
    ] as const) {
      const l = look(o);
      expect(l.dot, JSON.stringify(o)).toBe(1);
      expect(Math.min(l.up, l.side), JSON.stringify(o)).toBeGreaterThan(0.35);
    }
    expect(look({ sprint: 2 }).side).toBeLessThan(look().side);
  });
  it('of the knife stands still, because a knife does not scatter', () => {
    const knife = { shape: 'knife', spread: 0 } as const;
    expect(look({ ...knife, speed: 9, air: true, sinceShot: 0 })).toEqual(look(knife));
  });
  it('leaves the picture to the sight, but not with a bow', () => {
    expect(look({ ads: 1 })).toMatchObject({ up: 0, side: 0, dot: 0 });
    expect(look({ ads: 0.8 }).dot).toBeGreaterThan(0);
    expect(look({ ads: 0.5 }).gap).toBeLessThan(look().gap);
    expect(look({ ads: 1, shape: 'bow' }).up).toBe(1);
  });
  it('stays put for whoever wants it still', () => {
    const still = look({ style: 'static' });
    expect(look({ style: 'static', air: true, speed: 9, sinceShot: 0 })).toEqual(still);
  });
});
