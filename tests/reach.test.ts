import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bendTo, BEND, follow, limb } from '../src/view/Reach';
import { WRIST } from '../src/view/Arms';

const REACH = [0.13, -0.27, 0.34] as const;
const arm = () => limb(new THREE.Group(), WRIST, REACH);
/** Where the forearm points, as the player sees it. */
const way = (l: ReturnType<typeof arm>, gun: THREE.Matrix4) =>
  new THREE.Vector3(0, 0, 1).applyQuaternion(l.sleeve.quaternion).transformDirection(gun);
const held = (x: number, y: number, z: number) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(0.125, -0.135, -0.36),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)),
    new THREE.Vector3(1, 1, 1)
  );

describe('the arms of the player', () => {
  it('stay with the body when the gun turns', () => {
    const l = arm();
    const calm = held(0, 0, 0);
    follow(l, 'right', calm);
    const before = way(l, calm);
    // The forearm used to be glued to the gun and turned by the same half radian
    const rolled = held(0.26, -0.2, -0.42);
    follow(l, 'right', rolled);
    expect(before.angleTo(way(l, rolled))).toBeLessThan(0.2);
  });
  it('begin at the wrist and run down out of the picture', () => {
    const l = arm();
    const gun = held(0, 0, 0);
    follow(l, 'right', gun);
    expect(l.sleeve.position.distanceTo(new THREE.Vector3(...WRIST))).toBeLessThan(1e-6);
    expect(way(l, gun).y).toBeLessThan(-0.2);
    expect(way(l, gun).z).toBeGreaterThan(0.3);
  });
  it('never bend a wrist further than a wrist can', () => {
    const l = arm();
    for (let i = 0; i < 60; i++) {
      const gun = held(Math.sin(i) * 1.4, Math.cos(i * 1.7) * 1.4, Math.sin(i * 2.3) * 1.4);
      follow(l, 'right', gun);
      const to = new THREE.Vector3(0, 0, 1).applyQuaternion(l.sleeve.quaternion);
      expect(to.angleTo(l.rest)).toBeLessThan(BEND + 1e-3);
    }
    const back = bendTo(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 0, 1));
    expect(back.toArray().every(Number.isFinite)).toBe(true);
  });
});
