import * as THREE from 'three';
import type { WeaponAttachments, WeaponId } from '../core/types';
import type { Baker, Paint } from '../maps/Baker';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { GUNS } from './guns';
import { barrel, optic, underbarrel } from './guns/attachments';
import { dress } from './guns/dress';
import { detail } from './guns/forge';
import { CHALK, Gun, POLY, type ReloadKind } from './guns/Gun';
import { lens, type LensKind } from './Lens';

export interface WeaponModel {
  group: THREE.Group;
  mag: THREE.Group;
  bolt: THREE.Group;
  pump: THREE.Group | null;
  /** Points in weapon space, forward is -z. */
  sightY: number;
  sightZ: number;
  muzzle: THREE.Vector3;
  eject: THREE.Vector3;
  /** Where the left hand holds. */
  fore: THREE.Vector3;
  magAt: THREE.Vector3;
  laser: THREE.Vector3 | null;
  kind: ReloadKind;
  /** Barrels, cylinder or feed cover, turning around `hinge`. */
  swing: THREE.Group | null;
  hinge: THREE.Vector3;
  grip: THREE.Vector3;
  /** Half width and half height of what the left hand holds. */
  hold: [number, number];
  throw: number;
  rock: boolean;
  pistol: boolean;
  /** Half height of a magnifying glass, 0 without one. */
  lens: number;
}

/** Finishes earned with kills: painted, carbon, signal, gold. */
const CAMO: Paint[] = [
  { c: 0x5a7382, r: 0.6 },
  { c: 0x2a2d31, r: 0.2, m: 0.75 },
  { c: 0xff4b1f, r: 0.5 },
  { c: 0xd9a83a, r: 0.2, m: 1 },
];

/** Guns whose furniture is wood as long as nobody paints it. */
const WOOD: WeaponId[] = ['karst', 'gavel', 'bison', 'stump', 'meridian', 'sparrow', 'baron'];

const skins = new Map<WeaponId, Paint>();
function skinOf(id: WeaponId, camo: number): Paint {
  if (camo > 0) return CAMO[camo - 1];
  let p = skins.get(id);
  if (!p) skins.set(id, (p = { c: WEAPON_DEFS[id].accent, r: 0.5, m: 0.05, kind: WOOD.includes(id) ? 2 : undefined }));
  return p;
}
const bright = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.6 + (c & 255) * 0.1 > 130;
const glassMat = new THREE.MeshBasicMaterial({
  color: 0x9fd4e6,
  transparent: true,
  opacity: 0.08,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const reticleMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.32, 0.14), transparent: true, depthWrite: false });
/** The open sight has no pane, only a clear red point. */
const pointMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(1.7, 0.07, 0.05),
  transparent: true,
  opacity: 0.7,
  depthWrite: false,
});

/** `far` leaves out pins, lettering and other parts nobody can see on somebody else's gun. */
export function buildWeapon(id: WeaponId, a: WeaponAttachments, camo = 0, far = false): WeaponModel {
  const pistol = WEAPON_DEFS[id].slot === 'secondary';
  // A second can on a silent gun would only be in the way
  if (WEAPON_DEFS[id].quiet && a.muzzle !== 'none') a = { ...a, muzzle: 'none' };
  const skin = skinOf(id, camo);
  const g = new Gun(skin, bright(skin.c) ? POLY : CHALK, a, !far);
  const s = GUNS[id](g);
  const end = barrel(g, s, pistol);
  if (s.rail) g.rail(s.rail[0], s.rail[1], s.top);
  const sight = optic(g, s, pistol);
  const laser = underbarrel(g, s, pistol);
  if (!far) dress(g, pistol ? g.bolt : g.b, id, pistol);
  const group = new THREE.Group();
  const part = (b: Baker): THREE.Group => {
    const o = new THREE.Group();
    b.flush(o, false, () => glassMat);
    for (const m of o.children) m.matrixAutoUpdate = true;
    group.add(o);
    return o;
  };
  const some = (o: THREE.Group): THREE.Group | null => (o.children.length ? o : (o.removeFromParent(), null));
  part(g.b);
  const mag = part(g.mag);
  const bolt = part(g.bolt);
  const pump = some(part(g.pump));
  const swing = some(part(g.swing));
  if (!far) detail(group, true);
  if (sight.glass) {
    const [w, h] = sight.glass;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), glassMat);
    glass.position.set(0, sight.y, -sight.f);
    const holo = a.optic === 'holo';
    const open = a.optic === 'lv';
    glass.visible = !open;
    const reticle = new THREE.Mesh(
      holo
        ? new THREE.RingGeometry(0.0055, 0.0059, 40)
        : new THREE.CircleGeometry(open ? (pistol ? 0.00085 : 0.00044) : pistol ? 0.00095 : 0.00052, 20),
      open ? pointMat : reticleMat
    );
    reticle.position.set(0, sight.y, -sight.f - 0.001);
    // A ring to find the target, a point in it to hit
    if (holo) reticle.add(new THREE.Mesh(new THREE.CircleGeometry(pistol ? 0.0006 : 0.0003, 16), reticleMat));
    group.add(glass, reticle);
  }
  if (sight.lens && !far) {
    const [w, h] = sight.lens;
    const glass = lens.mesh(a.optic as LensKind, w, h);
    glass.position.set(0, sight.y, -sight.f + 0.0016);
    group.add(glass);
  }
  return {
    group,
    mag,
    bolt,
    pump,
    sightY: sight.y,
    sightZ: -sight.f,
    muzzle: new THREE.Vector3(0, s.bore, -end),
    eject: new THREE.Vector3(s.eject[0], s.eject[1], -s.eject[2]),
    fore: new THREE.Vector3(0, s.fore[1], -s.fore[0]),
    magAt: new THREE.Vector3(0, s.mag[1], -s.mag[0]),
    laser: laser && new THREE.Vector3(...laser),
    kind: s.kind,
    swing,
    hinge: new THREE.Vector3(0, s.hinge?.[0] ?? 0, -(s.hinge?.[1] ?? 0)),
    grip: new THREE.Vector3(0, s.grip[1], -s.grip[0]),
    hold: [s.fore[2] / 2, s.fore[3] / 2],
    throw: s.throw,
    rock: !!s.rock,
    pistol,
    lens: sight.lens?.[1] ?? 0,
  };
}

export function disposeModel(o: THREE.Object3D): void {
  o.traverse((m) => {
    if (!(m instanceof THREE.Mesh)) return;
    m.geometry.dispose();
    const vol = (m.material as THREE.Material).userData.volume as THREE.Texture | undefined;
    if (!vol) return;
    vol.dispose();
    (m.material as THREE.Material).dispose();
  });
}
