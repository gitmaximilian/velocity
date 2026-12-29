import * as THREE from 'three';
import type { ReloadStage } from '../weapons/WeaponSystem';
import { ease, hump, seg, turnAt } from './moves';
import type { WeaponModel } from './WeaponModel';
import { bowLook } from './bowHands';
import { wonderKind, wonderLook } from './wonderHands';

interface Hands {
  pose: THREE.Object3D;
  left: THREE.Group;
  right: THREE.Group;
  pump(t: number): void;
  bolt(t: number): void;
  spin: number;
}
type Kind = WeaponModel['kind'];

/** Seconds a look takes. */
export const lookTime = (k: Kind): number => (k === 'pistol' ? 4.4 : k === 'cylinder' || k === 'break' ? 4.8 : 5.2);

/** What can be heard, and when. */
const MAG: [number, ReloadStage][] = [
  [0.19, 'out'],
  [0.37, 'seat'],
  [0.74, 'bolt'],
];
export const LOOK_CUES: Record<Kind, [number, ReloadStage][]> = {
  mag: MAG,
  bullpup: MAG,
  pistol: MAG,
  top: [
    [0.21, 'out'],
    [0.37, 'seat'],
    [0.74, 'bolt'],
  ],
  belt: [
    [0.18, 'out'],
    [0.39, 'seat'],
  ],
  pump: [[0.68, 'bolt']],
  bow: [
    [0.38, 'in'],
    [0.88, 'bolt'],
  ],
  bolt: [[0.66, 'bolt']],
  cylinder: [
    [0.27, 'out'],
    [0.48, 'seat'],
  ],
  break: [
    [0.65, 'out'],
    [0.86, 'seat'],
  ],
  orb: [
    [0.2, 'bolt'],
    [0.66, 'bolt'],
  ],
  spool: [
    [0.2, 'out'],
    [0.5, 'bolt'],
  ],
  flask: [
    [0.24, 'in'],
    [0.6, 'bolt'],
  ],
  plunger: [
    [0.18, 'in'],
    [0.7, 'bolt'],
  ],
  tape: [
    [0.18, 'out'],
    [0.41, 'seat'],
  ],
};

const AXIS = new THREE.Vector3(1, 0, 0);
const v = new THREE.Vector3();
const u = new THREE.Vector3();
const q = new THREE.Quaternion();

/**
 * Looks at the gun in the hand: first its left side with a look into the magazine, then the right side with a check
 * of the chamber. `t` runs from 0 to 1, `k` fades everything out when something more important happens.
 */
export function inspectGun(h: Hands, m: WeaponModel, t: number, k: number): void {
  const { left, right } = h;
  const e = h.pose.rotation;
  const r = h.pose.position;
  const spins = m.kind === 'cylinder' || m.kind === 'break';
  const from = spins ? 0.18 : 0;
  const one = hump(t, from, from + 0.1, spins ? 0.5 : 0.42, spins ? 0.6 : 0.52) * k;
  const two = hump(t, spins ? 0.52 : 0.44, spins ? 0.62 : 0.55, 0.9, 1) * k;
  const both = Math.min(1, one + two);
  // The light has to travel over the paint, so the gun never rests
  const drift = Math.sin(t * 13) * both;
  if (m.pistol) {
    e.y += one * 1.08 - two * 1.02 + drift * 0.07;
    e.x += one * 0.2 + two * 0.24 + Math.sin(t * 9 + 1) * 0.05 * both;
    e.z += one * 0.16 - two * 0.3;
    r.x += one * -0.055 - two * 0.15;
    r.y += one * 0.075 + two * 0.075;
    r.z += both * 0.07;
  } else {
    const bull = m.kind === 'bullpup' || m.kind === 'top';
    e.y += one * (bull ? 0.92 : 0.98) - two * 0.92 + drift * 0.06;
    e.x += one * 0.14 + two * 0.2 + Math.sin(t * 9 + 1) * 0.04 * both;
    e.z += one * 0.3 - two * 0.34;
    r.x += one * (bull ? 0.02 : 0.03) - two * 0.2;
    r.y += one * 0.085 + two * 0.06;
    r.z += one * -0.13 - two * 0.09;
  }

  const own = wonderKind(m);
  if (m.kind === 'bow') {
    // Seen from the side it fills the picture, so it stays further away
    r.z -= both * 0.12;
    e.z += both * 0.45;
    return bowLook(h, m, t, k);
  }
  if (own) return wonderLook(h, own, m, t, k);
  const reach = (to: THREE.Vector3, n: number): void => void left.position.lerp(to, n);
  if (m.kind === 'mag' || m.kind === 'bullpup' || m.kind === 'pistol') {
    // Halfway out, a look at the rounds, back in with the palm
    const near = hump(t, 0.1, 0.17, 0.38, 0.45) * k;
    const out = hump(t, 0.18, 0.24, 0.32, 0.37) * k;
    const tap = Math.sin(seg(t, 0.36, 0.41) * Math.PI) * k;
    m.mag.position.y -= out * (m.pistol ? 0.055 : 0.075);
    m.mag.position.z += out * 0.012;
    m.mag.rotation.x += out * (m.rock ? 0.3 : 0.1);
    reach(
      v
        .copy(m.magAt)
        .add(m.mag.position)
        .setY(m.magAt.y + m.mag.position.y - (m.pistol ? 0.05 : 0.02)),
      near
    );
    if (!m.pistol) left.rotation.x += near * 0.7;
    r.y += tap * 0.014;
    e.x += tap * 0.04;
  } else if (m.kind === 'top') {
    const near = hump(t, 0.1, 0.18, 0.38, 0.45) * k;
    const lift = hump(t, 0.2, 0.26, 0.32, 0.37) * k;
    m.mag.rotation.x += lift * 0.16;
    m.mag.position.y += lift * 0.016;
    m.mag.position.z += lift * 0.02;
    reach(v.copy(m.magAt).add(u.set(-0.02, 0.014 + lift * 0.02, 0.06)), near);
    left.rotation.x += near * 0.35;
    left.rotation.z -= near * 0.35;
  } else if (m.kind === 'belt' && m.swing) {
    // The cover opens, the belt lies there, the cover falls shut under the flat hand
    const near = hump(t, 0.1, 0.17, 0.4, 0.46) * k;
    const lid = ease(seg(t, 0.17, 0.25)) * (1 - seg(t, 0.355, 0.39)) * k;
    turnAt(m.swing, m.hinge, lid * -0.85, 0);
    reach(v.set(-0.035, m.sightY - 0.02 + lid * 0.05, m.hinge.z + 0.1), near);
    const slap = Math.sin(seg(t, 0.38, 0.44) * Math.PI) * k;
    r.y -= slap * 0.012;
    e.x -= slap * 0.03;
  } else if (spins) {
    // Once around the finger, the hands stay where they are
    const turn = (ease(seg(t, 0.03, 0.17)) + ease(seg(t, 0.9, 0.99))) * k * Math.PI * 2;
    if (turn > 0 && Math.abs(turn % (Math.PI * 2)) > 0.001) {
      v.set(0, m.grip.y - 0.012, m.grip.z - 0.062);
      turnAt(m.group, v, turn, 0);
      for (const o of [left, right]) {
        o.position.sub(v).applyAxisAngle(AXIS, -turn).add(v);
        o.quaternion.premultiply(q.setFromAxisAngle(AXIS, -turn));
      }
      left.position.y -= Math.sin((turn / 2) % Math.PI) * 0.12;
    }
    // The cylinder opens to the left, so it is the first side that shows it
    const wheel = m.kind === 'cylinder';
    const gap = (wheel ? hump(t, 0.27, 0.32, 0.46, 0.49) : hump(t, 0.64, 0.7, 0.83, 0.87)) * k;
    if (m.kind === 'break' && m.swing) {
      turnAt(m.swing, m.hinge, gap * -0.6, 0);
      turnAt(m.mag, m.hinge, gap * -0.6, 0);
      e.x += gap * 0.25;
    } else {
      // Swung out, the thumb lets the cylinder run
      const run = (1 - Math.pow(1 - seg(t, 0.32, 0.46), 2.4)) * Math.PI * 4 * k;
      turnAt(m.mag, m.hinge, 0, gap * 1.35);
      u.copy(m.magAt);
      u.sub(v.copy(u).applyAxisAngle(Z, run)).applyAxisAngle(Z, gap * 1.35);
      m.mag.position.add(u);
      m.mag.rotation.z += run;
    }
    const click = Math.sin((wheel ? seg(t, 0.47, 0.53) : seg(t, 0.85, 0.9)) * Math.PI) * k;
    e.z -= click * 0.1;
    return;
  }

  // Right side: is there a round in the chamber?
  if (m.kind === 'pump') h.pump(seg(t, 0.62, 0.78) * k);
  else if (m.kind === 'bolt') h.bolt(seg(t, 0.6, 0.86) * k);
  else if (m.kind !== 'belt') {
    const near = hump(t, 0.58, 0.64, 0.76, 0.82) * k;
    const pull = ease(seg(t, 0.65, 0.7)) * (1 - seg(t, 0.735, 0.75)) * k;
    m.bolt.position.z += pull * Math.max(0.028, m.throw * 0.7);
    reach(v.set(m.pistol ? -0.012 : -0.035, m.sightY - 0.03, (m.pistol ? 0.03 : 0.02) + pull * 0.03), near);
    const snap = Math.sin(seg(t, 0.735, 0.79) * Math.PI) * k;
    r.z += snap * 0.01;
    e.x += snap * 0.03;
  }
}
const Z = new THREE.Vector3(0, 0, 1);
