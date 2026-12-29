import * as THREE from 'three';
import { NOCK } from '../weapons/BowDefs';
import { buildArm, WRIST } from './Arms';
import { BOW } from './guns/bow';
import { ease, hump, seg, turnAt } from './moves';
import { limb, type Limb } from './Reach';
import type { Moves } from './wonderHands';
import type { WeaponModel } from './WeaponModel';

/** How the hands treat the bow: the left one holds it, the right one has the string between its fingers. */

/** Where it is carried, where it is held to take aim, and how far it is tilted. The arrow points at the middle in both. */
export const BOW_HIP = new THREE.Vector3(0.085, -0.115, -0.47);
export const BOW_AIM = new THREE.Vector3(0.05, -0.1, -0.54);
export const BOW_TILT = { hip: -0.62, aim: -0.42 };
/** The nock lies between the first two fingers. */
const FINGERS = 0.024;
const HINGE = new THREE.Vector3(0, BOW.hinge[0], -BOW.hinge[1]);
const LOW = new THREE.Vector3(0, -BOW.hinge[0], -BOW.hinge[1]);
const TIP = new THREE.Vector3(0, BOW.tip[0], -BOW.tip[1]);
const HUB = new THREE.Vector3();
const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
const BACK = new THREE.Vector3(0, 0, -1);

/** Both arms for a bow. A left hand around an upright handle is the right one in a mirror. */
export function bowArms(): { left: Limb; right: Limb } {
  const left = new THREE.Group();
  const hand = buildArm(1, null, undefined, undefined, 'fist');
  hand.scale.x = -1;
  left.add(hand);
  return {
    left: limb(left, [-WRIST[0], WRIST[1], WRIST[2]], [-0.12, -0.3, 0.36]),
    right: limb(buildArm(1, null, undefined, undefined, 'fist'), WRIST, [0.2, -0.2, 0.3]),
  };
}

/** Bends the limbs, runs the string through the nock and moves arrow and hand along. `pull` is 0 at rest and 1 at a full draw. */
export function bowBend(m: WeaponModel, right: THREE.Object3D, pull: number, held = 1): void {
  const back = pull * BOW.draw;
  const z = -BOW.nock + back;
  for (const [o, hinge, s] of [
    [m.swing, HINGE, 1],
    [m.pump, LOW, -1],
  ] as const) {
    if (!o) continue;
    turnAt(o, hinge, s * Math.max(-0.05, pull) * BOW.give, 0);
    const half = m.string[s > 0 ? 0 : 1];
    a.copy(TIP)
      .setY(TIP.y * s)
      .applyEuler(o.rotation)
      .add(o.position);
    b.set(0, 0, z).sub(a);
    half.position.copy(a);
    half.scale.set(1, 1, b.length());
    half.quaternion.setFromUnitVectors(BACK, b.normalize());
  }
  m.mag.position.set(0, 0, back);
  c.set(0, FINGERS, -BOW.nock + back * held);
  right.position.copy(c);
}

/** The whole bow in one picture. `since` is the time since the last arrow, `spin` how far the wheel of a Runner has turned. */
export function bowParts(
  m: WeaponModel,
  h: { left: THREE.Object3D; right: THREE.Object3D },
  draw: number,
  since: number,
  full: boolean,
  spin: number
): void {
  // Let go, the string swings through and hums
  const hum = since < 0.5 ? -Math.exp(-since * 13) * Math.cos(since * 85) * 0.12 : 0;
  const pull = draw > 0 ? 1 - (1 - draw) ** 1.6 : 0;
  bowBend(m, h.right, pull + hum * (1 - pull));
  // The next arrow slides onto the string out of the hand
  const nocked = full ? ease(seg(since, NOCK * 0.35, NOCK * 1.1)) : 0;
  m.mag.visible = nocked > 0;
  m.mag.position.z += (1 - nocked) * 0.16;
  const reach = hump(since, 0, 0.05, 0.08, NOCK * 1.2);
  h.right.position.z += reach * 0.09;
  h.right.position.x += reach * 0.03;
  h.right.position.y -= reach * 0.02;
  h.right.rotation.set(-0.12, 0.1 + reach * 0.2, 0.08);
  h.left.position.set(0, -0.022, -BOW.riser + 0.006);
  h.left.rotation.set(0, 0, 0);
  turnAt(m.bolt, HUB, 0, spin);
}
/** Turns a second of the wheel: faster the faster its owner runs, and once more when an arrow goes through it. */
export const wheelRate = (speed: number, since: number): number => 1.2 + speed * 2.6 + 26 * Math.exp(-since * 5);

/** What a look at the bow shows: the arrow off the string and turned in the fingers, a slow draw, and a flick at the string. */
export function bowLook(h: Moves & { right: THREE.Group }, m: WeaponModel, t: number, k: number): void {
  const off = hump(t, 0.1, 0.18, 0.36, 0.44) * k;
  m.mag.position.x += off * 0.05;
  m.mag.position.y += off * 0.045;
  m.mag.position.z += off * 0.1;
  m.mag.rotation.z += ease(seg(t, 0.16, 0.38)) * Math.PI * 4 * (off > 0 ? 1 : 0);
  h.right.position.x += off * 0.05;
  h.right.position.y += off * 0.045;
  h.right.position.z += off * 0.1;
  const slow = ease(seg(t, 0.54, 0.7)) * (1 - ease(seg(t, 0.74, 0.88))) * k;
  const flick = seg(t, 0.88, 0.99);
  const hum = flick > 0 && flick < 1 ? Math.sin(flick * 60) * (1 - flick) * 0.05 * k : 0;
  if (slow > 0 || hum) bowBend(m, h.right, slow * 0.72 + hum);
}
