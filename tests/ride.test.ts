import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/types';
import { World } from '../src/maps/World';
import { MAPS } from '../src/maps';
import { PlayerController } from '../src/player/PlayerController';
import { JUMP, Ride, RIDE } from '../src/player/Ride';

const DT = 1 / 120;
const world = new World();
world.load({
  ...MAPS.yard,
  blocks: [
    { x: 0, y: -0.5, z: 0, w: 120, h: 1, d: 120, material: 'concrete' },
    { x: 30, y: 3, z: 0, w: 1, h: 6, d: 20, material: 'concrete' },
  ],
  ramps: [],
  props: [],
  graphics: [],
  jumpPads: [],
  zombieStations: [],
});
const line = (a: Vec3, b: Vec3) => ({ n: 1, a, b, t: 9 });
function runner(x: number, y: number, v: Vec3): PlayerController {
  const p = new PlayerController();
  p.spawn(x, y, 0.3);
  p.velocity.set(...v);
  return p;
}
const pace = (p: PlayerController) => Math.hypot(p.velocity.x, p.velocity.z);

describe('riding a wire', () => {
  const wire = line([-10, 1.15, 0], [10, 1.15, 0]);
  it('carries whoever jumps onto it to its end, at full speed and on top of it', () => {
    const p = runner(-6, 1.6, [6, -1, 0]);
    const r = new Ride();
    let steps = 0;
    while (r.step(DT, p, false, world.col, [wire], []) && steps < 500) {
      steps++;
      if (steps > 60) {
        expect(p.position.y).toBeCloseTo(1.19, 1);
        expect(Math.abs(p.position.z)).toBeLessThan(0.05);
        expect(pace(p)).toBeGreaterThan(RIDE.pace - 0.2);
      }
    }
    expect(p.position.x).toBeGreaterThan(9.4);
    expect(steps * DT).toBeLessThan(1.4);
    expect(pace(p)).toBeGreaterThan(RIDE.pace - 0.5);
  });
  it('runs both ways and lets go with a jump', () => {
    const p = runner(5, 1.4, [-7, -1, 0]);
    const r = new Ride();
    // The key was still down from the jump that led here
    for (let i = 0; i < 40; i++) expect(r.step(DT, p, true, world.col, [wire], [])).toBe(true);
    expect(p.position.x).toBeLessThan(2);
    r.step(DT, p, false, world.col, [wire], []);
    expect(r.step(DT, p, true, world.col, [wire], [])).toBe(false);
    expect(p.velocity.y).toBeCloseTo(RIDE.hop);
    expect(p.velocity.x).toBeLessThan(-RIDE.pace + 0.2);
  });
  it('leaves everybody alone who runs under it, stands or does not touch it', () => {
    const r = new Ride();
    const p = runner(0, 0, [7, 0, 0]);
    p.grounded = true;
    expect(r.step(DT, p, false, world.col, [wire], [])).toBe(false);
    for (const q of [runner(0, 1.4, [1, 0, 0]), runner(0, 3.2, [7, 0, 0])]) {
      const v = q.velocity.clone();
      expect(r.step(DT, q, false, world.col, [wire], [])).toBe(false);
      expect(q.velocity).toEqual(v);
    }
  });
  it('ends when the wire is gone and at a wall, without going through', () => {
    const r = new Ride();
    const p = runner(0, 1.4, [7, 0, 0]);
    expect(r.step(DT, p, false, world.col, [wire], [])).toBe(true);
    expect(r.step(DT, p, false, world.col, [], [])).toBe(false);
    expect(pace(p)).toBeGreaterThan(10);
    const q = runner(25, 1.4, [7, 0, 0]);
    const s = new Ride();
    const into = line([20, 1.15, 0], [40, 1.15, 0]);
    let n = 0;
    while (s.step(DT, q, false, world.col, [into], []) && n++ < 400);
    expect(n).toBeLessThan(200);
    expect(q.position.x).toBeLessThan(29.5);
  });
});

describe('jumping through a whirl', () => {
  const pool = { n: 1, p: [0, 0, 0] as Vec3, r: 6.5 };
  it('throws on, once, and never slows down', () => {
    const r = new Ride();
    const p = runner(0, 1, [8, 1, 0]);
    expect(r.step(DT, p, false, world.col, [], [pool])).toBe(false);
    expect(pace(p)).toBeCloseTo(JUMP.least);
    expect(p.velocity.y).toBe(JUMP.lift);
    r.step(DT, p, false, world.col, [], [pool]);
    expect(pace(p)).toBeCloseTo(JUMP.least);
    const q = runner(0, 1, [28, 1, 0]);
    new Ride().step(DT, q, false, world.col, [], [pool]);
    expect(pace(q)).toBeCloseTo(28);
  });
  it('needs a jump and the middle', () => {
    const p = runner(5.5, 1, [8, 1, 0]);
    new Ride().step(DT, p, false, world.col, [], [pool]);
    expect(pace(p)).toBeCloseTo(8);
  });
});
