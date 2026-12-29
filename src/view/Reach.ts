import * as THREE from 'three';
import { buildForearm } from './Arms';

/** Where the elbows are in front of the eye. They belong to the body: the gun may turn, they stay. */
const ELBOW = { right: new THREE.Vector3(0.27, -0.43, 0.1), left: new THREE.Vector3(-0.25, -0.47, 0.02) };
/** How far a wrist bends from the way the hand lies best, in radians. */
export const BEND = 0.75;
/** How much an elbow goes along when the hand reaches for something. */
const ALONG = 0.3;

/** A hand that holds something, and the forearm that follows it. */
export interface Limb {
  hand: THREE.Group;
  sleeve: THREE.Group;
  /** Where the forearm begins and where it would like to go, both as seen by the hand. */
  wrist: THREE.Vector3;
  rest: THREE.Vector3;
}

export function limb(hand: THREE.Group, wrist: readonly number[], reach: readonly number[]): Limb {
  const w = new THREE.Vector3(wrist[0], wrist[1], wrist[2]);
  return { hand, sleeve: buildForearm(0.8), wrist: w, rest: new THREE.Vector3(reach[0], reach[1], reach[2]).sub(w).normalize() };
}

const axis = new THREE.Vector3();
const turn = new THREE.Quaternion();
/** Turns `want` back towards `rest` until the wrist can do it. Both have length 1. */
export function bendTo(want: THREE.Vector3, rest: THREE.Vector3, most = BEND): THREE.Vector3 {
  const angle = want.angleTo(rest);
  if (angle <= most) return want;
  axis.crossVectors(rest, want);
  if (axis.lengthSq() < 1e-8) return want.copy(rest);
  return want.copy(rest).applyQuaternion(turn.setFromAxisAngle(axis.normalize(), most));
}

const elbow = new THREE.Vector3();
const dir = new THREE.Vector3();
const rest = new THREE.Vector3();
const inv = new THREE.Matrix4();
const look = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** Lays the forearm from the wrist towards the elbow. `gun` takes the space of both hands to the space in front of the eye. */
export function follow(l: Limb, side: 'left' | 'right', gun: THREE.Matrix4): void {
  const { hand, sleeve } = l;
  sleeve.visible = hand.visible;
  sleeve.position.copy(l.wrist).applyQuaternion(hand.quaternion).add(hand.position);
  // The elbow goes a part of the way with the hand, measured from where the hand usually is
  dir.copy(sleeve.position).applyMatrix4(gun);
  elbow.copy(ELBOW[side]);
  elbow.y += (dir.y + 0.2) * ALONG;
  elbow.x += (dir.x - (side === 'right' ? 0.14 : 0.06)) * ALONG;
  elbow.applyMatrix4(inv.copy(gun).invert());
  dir.copy(elbow).sub(sleeve.position).normalize();
  rest.copy(l.rest).applyQuaternion(hand.quaternion);
  bendTo(dir, rest);
  sleeve.quaternion.setFromRotationMatrix(look.lookAt(dir, ZERO, UP));
}
