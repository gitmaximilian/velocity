import { describe, expect, it } from 'vitest';
import { PressQueue } from '../src/core/InputManager';
import type { MapDefinition } from '../src/maps/MapTypes';
import { MAP_ACADEMY, COURSE } from '../src/maps/mapAcademy';
import { MAPS } from '../src/maps';
import { MAP_VELODROME, TRACK } from '../src/maps/mapVelodrome';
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
    { x: 20, y: 0.95, z: 15, w: 4, h: 1.9, d: 8, material: 'concrete' },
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
const RIDGE_Y = 6.45;
const mods: MovementModState = {
  weaponSpeedMult: 1,
  isAds: false,
  overdrive: false,
  endurance: false,
  autoTacSprint: false,
  isDowned: false,
};

function sim(yaw = 0, map = flat) {
  const w = new World();
  w.load(map);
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
  return { p, q, input, forward, go };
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

  const speed = (p: PlayerController) => Math.hypot(p.velocity.x, p.velocity.z);
  /** Holds jump and strafes: key and turn to the same side, swapped at the top of every hop. */
  function strafe(turn: number, seconds: number) {
    const s = sim();
    s.p.position.z = 25;
    s.forward();
    s.q.press('sprint');
    s.go(0.8);
    s.q.press('jump');
    s.go(0.1);
    s.input.moveY = 0;
    for (let t = 0; t < seconds; t += 1 / 120) {
      const side = Math.floor(t / 0.34 + 0.5) % 2 ? 1 : -1;
      s.input.moveX = turn ? side : 0;
      s.p.look((-side * turn * Math.PI) / 180 / 120, 0);
      s.go(1 / 120);
      // An endless plane
      s.p.position.x *= 0.98;
      if (s.p.position.z < 0) s.p.position.z += 25;
    }
    return speed(s.p);
  }
  it('gains speed by strafing in the air, and only by that', () => {
    const plain = strafe(0, 3);
    const slow = strafe(60, 3);
    const good = strafe(180, 3);
    expect(strafe(0, 8)).toBeCloseTo(plain, 1);
    // As in Counter-Strike: 30 units (0.57 m/s) for every radian turned
    expect(slow - plain).toBeGreaterThan(1.3);
    expect(slow - plain).toBeLessThan(2.3);
    expect(good - plain).toBeGreaterThan(3.4);
    expect(good - plain).toBeLessThan(6.2);
    // No soft limit on the way up, only the hard one
    expect(strafe(180, 10)).toBeGreaterThan(plain + 10);
    expect(strafe(240, 20)).toBeLessThan(34.5);
  });
  it('wins nothing in the air with forward and brakes with back', () => {
    const s = sim();
    s.p.position.z = 25;
    s.forward();
    s.q.press('sprint');
    s.go(0.8);
    s.q.press('jump');
    s.go(0.1);
    const v = speed(s.p);
    s.go(0.2);
    expect(speed(s.p)).toBeCloseTo(v, 2);
    s.input.moveY = -1;
    s.go(0.05);
    expect(speed(s.p)).toBeLessThan(1);
  });
  it('crouches while the slide key is held and gets up again', () => {
    const { p, q, forward, go } = sim();
    q.press('slide');
    forward();
    go(0.5);
    expect(p.stance).toBe('crouch');
    expect(p.currentHeight).toBeLessThan(1.1);
    expect(speed(p)).toBeLessThan(3);
    q.release('slide');
    go(0.5);
    expect(p.stance).toBe('stand');
    expect(p.currentHeight).toBeCloseTo(1.8);
  });
  it('starts a slide on touchdown when it was pressed in the air', () => {
    const { p, q, forward, go } = sim();
    forward();
    q.press('sprint');
    go(0.8);
    q.tap('jump');
    go(0.3);
    q.press('slide');
    go(0.5);
    expect(p.stance).toBe('slide');
    expect(speed(p)).toBeGreaterThan(9);
  });
  it('keeps its speed over an edge', () => {
    const { p, q, forward, go } = sim(-Math.PI / 2);
    p.position.x = 10;
    p.position.z = 15;
    forward();
    q.press('sprint');
    for (let i = 0; i < 200 && p.position.x < 16.9; i++) go(0.01);
    q.press('jump');
    for (let i = 0; i < 100 && p.position.x < 24; i++) {
      go(0.02);
      if (p.lastVaultCount && p.grounded && p.position.y > 1.8) break;
    }
    expect(p.lastVaultCount).toBe(1);
    expect(speed(p)).toBeGreaterThan(7);
  });

  it('never lets the view jump: landing, hopping and climbing at speed', () => {
    const { p, q, go, forward } = sim(-Math.PI / 2);
    p.position.x = 10;
    p.position.z = 15;
    forward();
    q.press('jump');
    let eye = p.eye;
    let y = p.position.y + p.eye;
    let slow = 99;
    let climbed = false;
    let jolt = 0;
    let drop = 0;
    for (let i = 0; i < 400 && p.position.x < 24; i++) {
      if (p.position.x < 16) p.velocity.x = 12;
      const x = p.position.x;
      go(1 / 120);
      jolt = Math.max(jolt, Math.abs(p.position.y + p.eye - y));
      drop = Math.max(drop, eye - p.eye);
      if (climbed && p.position.x < 22) slow = Math.min(slow, (p.position.x - x) * 120);
      climbed = p.lastVaultCount > 0;
      eye = p.eye;
      y = p.position.y + p.eye;
    }
    expect(p.lastVaultCount).toBeGreaterThan(0);
    // 25 m/s for a single step would be a jerk, a fall at full pace is not
    expect(jolt * 120).toBeLessThan(25);
    expect(drop).toBeLessThan(0.02);
    expect(slow).toBeGreaterThan(2.9);
  });

  it('climbs the way it flies at full pace, whatever strafe key is down', () => {
    const { p, q, input, go } = sim(-Math.PI / 2);
    p.position.x = 15;
    p.position.z = 15;
    q.press('jump');
    input.moveX = 1;
    p.velocity.x = 28;
    for (let i = 0; i < 60 && !(p.lastVaultCount && p.grounded); i++) go(1 / 120);
    expect(p.lastVaultCount).toBe(1);
    expect(p.position.x).toBeGreaterThan(18);
    expect(p.velocity.x).toBeGreaterThan(20);
  });
  it('gets up in the air after a slide hop', () => {
    const { p, q, forward, go } = sim();
    forward();
    q.press('sprint');
    go(0.8);
    q.tap('slide');
    go(0.2);
    q.press('jump');
    go(0.35);
    expect(p.grounded).toBe(false);
    expect(p.eye).toBeGreaterThan(1.5);
  });
  it('never jumps from place to place or sinks into a ramp, at full pace on every map', () => {
    for (const map of Object.values(MAPS)) {
      for (let k = 0; k < 12; k++) {
        const { p, q, input, go } = sim(0, map);
        const at = map.playerSpawns[k % map.playerSpawns.length];
        p.spawn(at.x, at.y + 0.05, at.z, at.yaw + k);
        q.press('jump');
        for (let i = 0; i < 960 && p.position.y > map.killPlaneY; i++) {
          if (i % 120 === 0) {
            p.look(k + i, 0);
            p.velocity.x = -Math.sin(p.yaw) * 30;
            p.velocity.z = -Math.cos(p.yaw) * 30;
            input.moveX = (i / 120) % 2 ? 1 : -1;
          }
          const { x, y, z } = p.position;
          const vy = p.velocity.y;
          go(1 / 120);
          expect(Math.hypot(p.position.x - x, p.position.z - z), map.id).toBeLessThan(0.6);
          expect(y - p.position.y, map.id).toBeLessThan(Math.max(0, -vy) / 120 + 0.12);
        }
      }
    }
  });

  it('gets faster when sliding downhill', () => {
    const slope = { minX: -40, maxX: 0, minZ: -5, maxZ: 5, yStart: 12, yEnd: 0, axis: 'x' as const, material: 'concrete' as const };
    const slide = (map: MapDefinition, y: number) => {
      const { p, q, forward, go } = sim(-Math.PI / 2, map);
      p.spawn(-38, y, 0, -Math.PI / 2);
      forward();
      q.press('sprint');
      go(0.6);
      q.press('slide');
      go(1.2);
      return speed(p);
    };
    const down = slide({ ...flat, ramps: [slope] }, 11.5);
    expect(down).toBeGreaterThan(14);
    expect(down).toBeGreaterThan(slide(flat, 0.05) + 4);
  });

  it.each([
    ['yard', 'wagons', -26, 0.05, -28, 26],
    ['yard', 'container roofs', -23, 3.05, 28, 24],
    ['skydeck', 'plant room lids', -28, 0.05, -32.6, 28],
    ['pier', 'pontoons', -24, 0.05, -29.8, 22],
    ['metro', 'trolleys', -38, 0.05, -22.5, 38],
    ['summit', 'south run', 44, RIDGE_Y, 31.5, -30],
  ] as const)('keeps its pace on %s: %s', (id, _name, x, y, z, to) => {
    const dir = Math.sign(to - x);
    // A hop has a fixed length, so the run-up decides whether it fits. At least one run-up in four has to
    let clean = 0;
    for (let k = 0; k < 16; k++) {
      const { p, q, forward, go } = sim(0, MAPS[id]);
      p.spawn(x + dir * k * 0.5, y, z, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
      p.velocity.x = dir * 13;
      forward();
      q.press('jump');
      const from = p.position.x;
      let t = 0;
      let low = 9;
      while (t < 9 && (to - p.position.x) * dir > 0) {
        go(0.05);
        t += 0.05;
        low = Math.min(low, p.position.y);
      }
      if (Math.abs(to - from) / t > 9.5 && low > -0.5 && Math.abs(p.position.z - z) < 0.5) clean++;
    }
    expect(clean).toBeGreaterThanOrEqual(4);
  });

  it.each([
    ['low', 22.5],
    ['in the middle', 24.8],
    ['high', 27.2],
  ])('runs around the banked bends at 10 m/s without a jolt: %s', (_name, radius) => {
    const { ax, az, r0, r1, rise } = TRACK;
    const slope = rise / (r1 - r0);
    for (const way of [-1, 1]) {
      const { p, q, forward, go } = sim(0, MAP_VELODROME);
      p.spawn(ax + radius, slope * (radius - r0) + 0.02, 0);
      forward();
      q.press('sprint');
      let round = 0;
      for (let i = 0; i < 120 * 27; i++) {
        const { x, y, z } = p.position;
        const eye = y + p.eye;
        const [cx, cz] = [Math.max(-ax, Math.min(ax, x)), Math.max(-az, Math.min(az, z))];
        const d = Math.hypot(x - cx, z - cz);
        const [nx, nz] = [(x - cx) / d, (z - cz) / d];
        p.yaw = Math.atan2(nz * way, -nx * way);
        p.velocity.x = (-nz * way + nx * (radius - d)) * 10;
        p.velocity.z = (nx * way + nz * (radius - d)) * 10;
        go(1 / 120);
        const n = p.position;
        const step = Math.hypot(n.x - x, n.z - z);
        round += Math.abs(Math.atan2(n.z, n.x) - Math.atan2(z, x)) > 3 ? 0 : Math.atan2(n.z, n.x) - Math.atan2(z, x);
        if (i < 30) continue;
        expect(step * 120).toBeGreaterThan(9.5);
        expect(p.grounded).toBe(true);
        expect(Math.abs(n.y - slope * (radius - r0))).toBeLessThan(0.08);
        expect(Math.abs(n.y + p.eye - eye)).toBeLessThan(0.03);
      }
      expect(Math.abs(round)).toBeGreaterThan(Math.PI * 2);
    }
  });

  /** Runs the course from a place, with a script of what to press where. */
  function course(from: number, seconds: number, act: (s: ReturnType<typeof sim>, x: number) => void) {
    const s = sim(-Math.PI / 2, MAP_ACADEMY);
    s.p.position.set(from, 0.05, 0);
    s.forward();
    s.q.press('sprint');
    for (let i = 0; i < seconds * 120; i++) {
      act(s, s.p.position.x);
      s.go(1 / 120);
    }
    return s.p;
  }
  it('clears the slide hop gap of the course', () => {
    const p = course(21, 2, (s, x) => {
      if (x > 26 && !s.p.slideCancelCount && s.p.stance !== 'slide') s.q.tap('slide');
      if (x > 29.3 && s.p.stance === 'slide') s.q.tap('jump');
    });
    expect(p.slideCancelCount).toBe(1);
    expect(p.position.x).toBeGreaterThan(COURSE.hop);
    expect(p.position.y).toBeGreaterThan(-0.3);
  });
  it('dives through the low gate, where a slide gets stuck', () => {
    const by = (key: 'dive' | 'slide') => {
      let done = false;
      return course(38.9, 2, (s, x) => {
        if (x > 41 && !done) {
          done = true;
          s.q.tap(key);
        }
      }).position.x;
    };
    expect(by('dive')).toBeGreaterThan(COURSE.dive);
    expect(by('slide')).toBeLessThan(47);
  });
  it('runs along one wall, kicks off and runs along the other', () => {
    let runs = 0;
    let was = false;
    const p = course(59.5, 3.4, (s, x) => {
      const run = s.p.wallRunning;
      if (run && !was) runs++;
      was = run;
      s.input.moveX = s.p.lastWallKickCount ? 0.5 : -0.5;
      if (x > 63.2 && !s.p.lastWallKickCount) s.q.press('jump');
      if (x > 71 && !s.p.lastWallKickCount) {
        s.q.release('jump');
        s.q.press('jump');
      }
    });
    expect(p.lastWallKickCount).toBeGreaterThan(0);
    expect(runs).toBeGreaterThan(1);
    expect(p.position.x).toBeGreaterThan(COURSE.kick);
  });
});
