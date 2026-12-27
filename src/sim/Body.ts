import * as THREE from 'three';
import { wrapAngle } from '../core/Rng';
import type { CollisionWorld, MoveResult } from '../physics/CollisionWorld';
import type { Actor } from './Actor';

const GRAVITY = 24.5;
const pos = new THREE.Vector3();
const vel = new THREE.Vector3();

/** Moves a bot or zombie through the same collision code as the player. */
export function moveBody(a: Actor, wx: number, wz: number, accel: number, dt: number, world: CollisionWorld, radius = 0.36): MoveResult {
  const k = 1 - Math.exp(-accel * (a.grounded ? 1 : 0.25) * dt);
  a.vx += (wx - a.vx) * k;
  a.vz += (wz - a.vz) * k;
  a.vy = Math.max(-40, a.vy - GRAVITY * dt);
  pos.set(a.x, a.y, a.z);
  vel.set(a.vx, a.vy, a.vz);
  const r = world.resolveMovement(pos, vel, radius, a.height * Math.min(1.25, a.size), dt);
  a.x = pos.x;
  a.y = pos.y;
  a.z = pos.z;
  a.vx = vel.x;
  a.vy = vel.y;
  a.vz = vel.z;
  a.grounded = r.grounded;
  if (r.ground?.moveX || r.ground?.moveZ) {
    a.x += r.ground.moveX ?? 0;
    a.z += r.ground.moveZ ?? 0;
  }
  if (r.jumpPad) {
    a.vy = r.jumpPad.boostY;
    a.vx = r.jumpPad.boostX * 1.6 || a.vx;
    a.vz = r.jumpPad.boostZ * 1.6 || a.vz;
    a.grounded = false;
  }
  return r;
}

export function turn(a: number, to: number, rate: number, dt: number): number {
  const d = wrapAngle(to - a);
  const m = rate * dt;
  return wrapAngle(a + (Math.abs(d) < m ? d : Math.sign(d) * m));
}
