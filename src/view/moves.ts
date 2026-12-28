import type * as THREE from 'three';
import { clamp } from '../core/Rng';

export const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a), 0, 1);
export const ease = (t: number): number => t * t * (3 - 2 * t);
/** Up between the first two, down between the last two. */
export const hump = (t: number, a: number, a1: number, b: number, b1: number): number => ease(seg(t, a, a1)) * (1 - ease(seg(t, b, b1)));

/** Turns a part around an axis that is not its origin. */
export function turnAt(o: THREE.Object3D, c: THREE.Vector3, rx: number, rz: number): void {
  o.rotation.set(rx, 0, rz);
  o.position.copy(c).negate().applyEuler(o.rotation).add(c);
}
