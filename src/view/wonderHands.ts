import * as THREE from 'three';
import type { WonderKind } from './guns/Gun';
import { ease, hump, seg, turnAt } from './moves';
import type { WeaponModel } from './WeaponModel';

/** How the hands treat the five guns of the box, and what moves on them all by itself. */

const KINDS: readonly string[] = ['orb', 'spool', 'flask', 'plunger', 'tape'] satisfies WonderKind[];
export const wonderKind = (m: WeaponModel): WonderKind | null => (KINDS.includes(m.kind) ? (m.kind as WonderKind) : null);

const BOWL = new THREE.Vector3(0, 0.044, -0.118);
const REEL = new THREE.Vector3(0, 0.052, 0.04);
const SPOOL = new THREE.Vector3(0, -0.046, -0.09);
/** Turns a second at rest, right after a shot, and how fast that wears off. */
const SPIN: Record<WonderKind, [rest: number, shot: number, fade: number]> = {
  orb: [0.9, 16, 2.2],
  spool: [0, 22, 7],
  flask: [0.35, 20, 3],
  plunger: [0, 0, 1],
  tape: [0.8, 15, 1.6],
};
export const spinRate = (k: WonderKind, since: number): number => SPIN[k][0] + SPIN[k][1] * Math.exp(-since * SPIN[k][2]);

const v = new THREE.Vector3();
export interface Moves {
  pose: THREE.Object3D;
  left: THREE.Group;
  /** How far the parts have turned. */
  spin: number;
}

/** Marble, spool, crown and reels, wherever they are in their turn. `full` is false with nothing loaded. */
export function wonderParts(k: WonderKind, m: WeaponModel, spin: number, since: number, full: boolean): void {
  if (k === 'orb' && m.pump) {
    // The next marble rises out of the depth of the bowl
    const grown = full ? ease(seg(since, 0.12, 0.42)) : 0;
    m.pump.visible = grown > 0;
    turnAt(m.pump, BOWL, spin, spin * 0.37);
    grow(m.pump, BOWL, grown);
  } else if (k === 'spool') turnAt(m.mag, SPOOL, -spin, 0);
  else if (k === 'flask' && m.swing) turnAt(m.swing, m.hinge, 0, spin);
  else if (k === 'tape') {
    if (m.pump) turnAt(m.pump, REEL, spin, 0);
    if (m.swing) turnAt(m.swing, m.hinge, spin * 1.18, 0);
  }
}
/** Scales a turned part around the same middle. */
function grow(o: THREE.Object3D, c: THREE.Vector3, k: number): void {
  o.scale.setScalar(Math.max(k, 0.001));
  o.position.copy(c).multiplyScalar(k).negate().applyEuler(o.rotation).add(c);
}

/** Same steps as every reload: out .22, in .55, seat .72, bolt .88. */
export function wonderReload(h: Moves, k: WonderKind, m: WeaponModel, t: number, empty: boolean): void {
  const e = h.pose.rotation;
  const r = h.pose.position;
  const hold = ease(seg(t, 0, 0.14)) * (1 - ease(seg(t, 0.84, 1)));
  const thump = Math.sin(seg(t, 0.69, 0.8) * Math.PI);
  const near = ease(seg(t, 0.02, 0.13)) * (1 - ease(seg(t, 0.77, 0.9)));
  const out = ease(seg(t, 0.14, 0.3));
  const back = ease(seg(t, 0.46, 0.7));
  const away = out * (1 - back);
  e.x += thump * 0.04;
  r.y += thump * 0.01;
  if (k === 'orb') {
    // Hatch up, three marbles roll in one after the other, hatch down with the flat hand
    e.x += hold * 0.16;
    e.z += hold * -0.34;
    e.y += hold * -0.14;
    r.y += hold * 0.005;
    const lid = ease(seg(t, 0.12, 0.22)) * (1 - seg(t, 0.69, 0.73));
    if (m.swing) turnAt(m.swing, m.hinge, lid * 1.35, 0);
    const n = seg(t, 0.28, 0.66) * 3;
    const f = n % 1;
    if (m.pump) {
      const fall = n > 0 && n < 3 ? Math.max(0, 1 - f * 1.7) : 0;
      m.pump.visible = n > 0;
      m.pump.scale.setScalar(1);
      turnAt(m.pump, BOWL, t * 30, t * 11);
      m.pump.position.y += fall * fall * 0.17;
      m.pump.position.x -= fall * 0.05;
    }
    const dip = n > 0 && n < 3 ? Math.sin(f * Math.PI) : 0;
    h.left.position.lerp(v.set(-0.05 + dip * 0.02, 0.15 - dip * 0.02 - thump * 0.03, -0.105), near);
    h.left.rotation.set(near * 0.5, 0, near * -0.9);
    return;
  }
  if (k === 'spool') {
    e.z += hold * -0.5;
    e.x += hold * 0.24;
    e.y += hold * -0.22;
    r.y += hold * 0.075;
    r.x -= hold * 0.03;
    // Off to the side like a wheel, the new one snaps in and winds itself tight
    turnAt(m.mag, SPOOL, away * 1.6 - ease(seg(t, 0.7, 0.86)) * Math.PI * 4, away * 0.5);
    m.mag.position.x -= away * 0.11;
    m.mag.position.y -= away * 0.21;
    m.mag.visible = away < 0.97;
    h.left.position.lerp(v.set(-0.02 - away * 0.11, m.magAt.y - 0.02 - away * 0.21, m.magAt.z), near);
    h.left.rotation.x = near * 0.7;
    return;
  }
  if (k === 'flask') {
    e.z += hold * -0.36;
    e.x += hold * 0.3;
    e.y += hold * -0.26;
    r.y += hold * 0.06;
    // Unscrewed to the front, screwed in from there
    const thread = ease(seg(t, 0.1, 0.24)) * 5 - ease(seg(t, 0.52, 0.72)) * 7;
    turnAt(m.mag, m.magAt, 0, thread);
    m.mag.position.z -= Math.min(1, away * 2) * 0.075;
    m.mag.position.y -= Math.max(0, away * 2 - 1) * 0.24;
    m.mag.visible = away < 0.97;
    v.copy(m.fore);
    v.z -= Math.min(1, away * 2) * 0.075;
    v.y -= Math.max(0, away * 2 - 1) * 0.24;
    h.left.position.lerp(v, near);
    h.left.rotation.z = near * Math.sin(thread) * 0.5;
    return;
  }
  if (k === 'plunger') {
    e.z += hold * -0.44;
    e.x += hold * 0.34;
    e.y += hold * -0.2;
    r.y += hold * 0.06;
    // Nose up: the balls run down the lane towards the hands, then the spring is drawn
    const roll = seg(t, 0.3, 0.62);
    m.mag.visible = t < 0.12 ? !empty : roll > 0;
    m.mag.position.z = t < 0.12 ? 0 : -0.15 * (1 - roll * roll) - Math.sin(seg(t, 0.62, 0.7) * Math.PI) * 0.008;
    h.left.position.lerp(v.set(-0.02, m.magAt.y - 0.02, -0.27), ease(seg(t, 0.02, 0.16)) * (1 - ease(seg(t, 0.62, 0.72))));
    const draw = ease(seg(t, 0.72, 0.84)) * (1 - seg(t, 0.87, 0.89));
    const grab = ease(seg(t, 0.64, 0.73)) * (1 - ease(seg(t, 0.88, 0.98)));
    m.bolt.position.z = Math.max(draw, empty && t < 0.8 ? 1 : 0) * m.throw;
    h.left.position.lerp(v.set(-0.03, 0.035, 0.17 + draw * m.throw), grab);
    const snap = Math.sin(seg(t, 0.87, 0.96) * Math.PI);
    r.z += snap * -0.014;
    e.x += snap * 0.03;
    return;
  }
  // The cassette comes down, is turned over in the hand and goes back in with its other side
  e.z += hold * -0.4;
  e.x += hold * 0.26;
  e.y += hold * -0.24;
  r.y += hold * 0.085;
  r.x -= hold * 0.02;
  const flip = ease(seg(t, 0.28, 0.5)) * Math.PI;
  m.mag.rotation.set(0, flip, 0);
  m.mag.position.set(0, 0, m.magAt.z).sub(v.set(0, 0, m.magAt.z).applyEuler(m.mag.rotation));
  m.mag.position.y -= away * 0.12;
  m.mag.position.x -= away * 0.03;
  h.left.position.lerp(v.set(-0.012 - away * 0.03, m.magAt.y - 0.025 - away * 0.12, m.magAt.z), near);
  h.left.rotation.x = near * 0.7;
  h.left.rotation.y = near * Math.sin(flip) * 0.6;
}

/** What a look at one of them shows while the gun itself is turned from side to side. */
export function wonderLook(h: Moves, k: WonderKind, m: WeaponModel, t: number, fade: number): void {
  const e = h.pose.rotation;
  const r = h.pose.position;
  const near = hump(t, 0.1, 0.18, 0.38, 0.46) * fade;
  if (k === 'orb') {
    // Tipped forth and back, the marble rolls through its bowl
    const tip = Math.sin(seg(t, 0.14, 0.42) * Math.PI * 2) * fade + Math.sin(seg(t, 0.6, 0.88) * Math.PI * 2) * fade * 0.7;
    e.x += tip * 0.26;
    if (m.pump) m.pump.position.z += tip * 0.019;
  } else if (k === 'spool') {
    // The thumb sets the spool going and it runs out by itself
    const run = 1 - Math.pow(1 - seg(t, 0.2, 0.5), 3);
    turnAt(m.mag, SPOOL, -h.spin - run * Math.PI * 8 * fade, 0);
    h.left.position.lerp(v.set(-0.045, SPOOL.y - 0.012 + Math.sin(seg(t, 0.17, 0.24) * Math.PI) * 0.03, SPOOL.z), near);
    h.left.rotation.x += near * 0.6;
  } else if (k === 'flask') {
    const run = (ease(seg(t, 0.55, 0.72)) + seg(t, 0.72, 0.9) * 0.4) * Math.PI * 6;
    if (m.swing) turnAt(m.swing, m.hinge, 0, h.spin + run * fade);
    // Two taps against the glass
    const tap = (Math.sin(seg(t, 0.22, 0.27) * Math.PI) + Math.sin(seg(t, 0.3, 0.35) * Math.PI)) * fade;
    h.left.position.lerp(v.set(-0.055 + tap * 0.02, m.fore.y - 0.01, m.fore.z + 0.02), near);
    r.x += tap * 0.004;
  } else if (k === 'plunger') {
    // Drawn slowly, let go all at once
    const draw = ease(seg(t, 0.62, 0.74)) * (1 - seg(t, 0.765, 0.78)) * fade;
    const grab = hump(t, 0.55, 0.62, 0.77, 0.84) * fade;
    m.bolt.position.z += draw * m.throw;
    h.left.position.lerp(v.set(-0.03, 0.035, 0.17 + draw * m.throw), grab);
    const snap = Math.sin(seg(t, 0.77, 0.85) * Math.PI) * fade;
    r.z -= snap * 0.02;
    e.x += snap * 0.05;
    m.mag.position.z = Math.sin(seg(t, 0.16, 0.42) * Math.PI * 3) * 0.004 * fade;
  } else {
    // Wound back, stopped with a finger, and on it plays
    const run = -ease(seg(t, 0.18, 0.4)) * Math.PI * 7 * fade;
    if (m.pump) turnAt(m.pump, REEL, h.spin + run, 0);
    if (m.swing) turnAt(m.swing, m.hinge, h.spin * 1.18 + run, 0);
    const press = Math.sin(seg(t, 0.16, 0.22) * Math.PI) + Math.sin(seg(t, 0.38, 0.44) * Math.PI);
    h.left.position.lerp(v.set(-0.02, 0.128 - press * 0.012, -0.045), near);
    h.left.rotation.z -= near * 0.8;
  }
}
