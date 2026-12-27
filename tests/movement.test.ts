import { describe, expect, it } from 'vitest';
import { PressQueue } from '../src/core/InputManager';
import type { MapDefinition } from '../src/maps/MapTypes';
import { World } from '../src/maps/World';
import { PlayerController, type MovementModState } from '../src/player/PlayerController';

const flat: MapDefinition = {
  id: 'custom',
  backdrop: 'city',
  bounds: { minX: -60, maxX: 60, minZ: -60, maxZ: 60 },
  killPlaneY: -10,
  previewCamera: { radius: 1, height: 1, lookY: 0 },
  blocks: [
    { x: 0, y: -0.5, z: 0, w: 120, h: 1, d: 120, material: 'concrete' },
    { x: 20, y: 0.5, z: 0, w: 4, h: 1, d: 10, material: 'concrete' },
    { x: 0, y: 3, z: 30, w: 40, h: 6, d: 1, material: 'concrete' },
  ],
  ramps: [],
  props: [],
  graphics: [],
  jumpPads: [],
  playerSpawns: [],
  enemySpawns: [],
  zones: [],
  zombieStations: [],
  parcoursRings: [],
  parcoursTargets: [],
};
const mods: MovementModState = {
  weaponSpeedMult: 1,
  isAds: false,
  overdrive: false,
  endurance: false,
  autoTacSprint: false,
  isDowned: false,
};

function sim(yaw = 0) {
  const w = new World();
  w.load(flat);
  const p = new PlayerController();
  p.spawn(0, 0.05, 0, yaw);
  const q = new PressQueue();
  const input = Object.assign(q, { moveX: 0, moveY: 0 });
  const go = (s: number) => {
    for (let i = 0; i < Math.round(s * 120); i++) {
      q.beginStep(1 / 120);
      p.stepPhysics(1 / 120, input, w.col, mods);
    }
  };
  go(0.2);
  const forward = () => (input.moveY = 1);
  return { p, q, forward, go };
}

describe('movement', () => {
  it('stands still without input', () => {
    const { p, go } = sim();
    go(1);
    expect(p.grounded).toBe(true);
    expect(Math.hypot(p.position.x, p.position.z)).toBeLessThan(0.01);
    expect(p.position.y).toBeCloseTo(0, 1);
  });
  it('jumps about one metre and lands again', () => {
    const { p, q, go } = sim();
    let top = 0;
    q.press('jump');
    q.release('jump');
    for (let i = 0; i < 20; i++) {
      go(0.05);
      top = Math.max(top, p.position.y);
    }
    expect(top).toBeGreaterThan(0.8);
    expect(top).toBeLessThan(1.8);
    expect(p.grounded).toBe(true);
  });
  it('gives the same result for the same input', () => {
    const a = sim();
    const b = sim();
    for (const s of [a, b]) {
      s.forward();
      s.q.press('sprint');
      s.go(0.6);
      s.q.press('jump');
      s.go(0.5);
    }
    expect(a.p.position.toArray()).toEqual(b.p.position.toArray());
  });
  it('never passes through a wall, even at full speed', () => {
    const { p, q, forward, go } = sim(Math.PI);
    p.position.z = 20;
    forward();
    q.press('sprint');
    let near = 0;
    for (let i = 0; i < 30; i++) {
      q.tap(i % 2 ? 'evade' : 'jump');
      go(0.1);
      near = Math.max(near, p.position.z);
    }
    // It did reach the wall, and stayed in front of it
    expect(near).toBeGreaterThan(28.5);
    expect(near).toBeLessThan(29.2);
  });
});
