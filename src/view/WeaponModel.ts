import * as THREE from 'three';
import type { WeaponAttachments, WeaponId } from '../core/types';
import type { Baker, Paint } from '../maps/Baker';
import { isMagic, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { isBow, type Bow } from '../weapons/BowDefs';
import { GUNS } from './guns';
import { glow } from './Cell';
import { barrel, optic, underbarrel } from './guns/attachments';
import { dress } from './guns/dress';
import { detail } from './guns/forge';
import { CHALK, Gun, POLY, type ReloadKind, type Spec } from './guns/Gun';
import { BLUED, GRAPHITE, NIGHT, SIGNAL } from './guns/kit';
import { NICKEL } from './guns/sidearms';
import { artOf, type Frame } from './GunSkins';
import { lens, type LensKind } from './Lens';

export interface WeaponModel {
  group: THREE.Group;
  mag: THREE.Group;
  bolt: THREE.Group;
  pump: THREE.Group | null;
  /** Column of light that sinks with the magazine, its foot, and the core that turns around the bore. */
  cell: THREE.Group | null;
  coil: THREE.Group | null;
  foot: THREE.Vector3;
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
  /** The halves of the string of a bow. */
  string: THREE.Group[];
  grip: THREE.Vector3;
  /** Half width and half height of what the left hand holds. */
  hold: [number, number];
  throw: number;
  rock: boolean;
  pistol: boolean;
  /** Half height of a magnifying glass, 0 without one. */
  lens: number;
  /** Window of the open thermal sight. */
  pane: THREE.Mesh | null;
}

/** Distance from the eye to the sight while aiming. `lens` is 0 without a magnifying glass. */
export const eyeRelief = (lens: number, pistol: boolean): number => (lens ? (pistol ? 0.11 : 0.088) : pistol ? 0.34 : 0.17);

/** Guns whose furniture is wood as long as nobody paints it. */
const WOOD: WeaponId[] = ['karst', 'gavel', 'bison', 'stump', 'meridian', 'sparrow', 'baron'];

const shells = new Map<WeaponId, Paint>();
function shellOf(id: WeaponId): Paint {
  let p = shells.get(id);
  if (!p) shells.set(id, (p = { c: WEAPON_DEFS[id].accent, r: 0.5, m: 0.05, kind: WOOD.includes(id) ? 2 : undefined }));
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
/** A pane that fits a frame with round corners. */
function pane4(w: number, h: number, [low, high]: [number, number]): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w + low, -h)
    .lineTo(w - low, -h)
    .quadraticCurveTo(w, -h, w, -h + low);
  s.lineTo(w, h - high)
    .quadraticCurveTo(w, h, w - high, h)
    .lineTo(-w + high, h)
    .quadraticCurveTo(-w, h, -w, h - high);
  s.lineTo(-w, -h + low).quadraticCurveTo(-w, -h, -w + low, -h);
  return new THREE.ShapeGeometry(s, 8);
}
const reticleMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.32, 0.14), transparent: true, depthWrite: false });
/** The open sight has no pane, only a clear red point. */
const pointMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(1.7, 0.07, 0.05),
  transparent: true,
  opacity: 0.7,
  depthWrite: false,
});

/** Side view of everything that gets paint. */
function frameOf(parts: Baker[], s: Spec, pistol: boolean): Frame {
  const q = [9, -9, 9, -9];
  for (const b of parts) {
    const { pos, ext, n } = b.painted();
    for (let i = 0; i < n; i++) {
      if (ext[i * 4 + 3] > -2.5) continue;
      q[0] = Math.min(q[0], -pos[i * 3 + 2]);
      q[1] = Math.max(q[1], -pos[i * 3 + 2]);
      q[2] = Math.min(q[2], pos[i * 3 + 1]);
      q[3] = Math.max(q[3], pos[i * 3 + 1]);
    }
  }
  const [f0, f1, y0, y1] = [q[0] - 0.02, q[1] + 0.02, q[2] - 0.02, q[3] + 0.02];
  const f = pistol
    ? s.grip[0] + (s.kind === 'pistol' ? 0.06 : 0.13)
    : s.kind === 'bullpup'
      ? (s.grip[0] + s.mag[0]) / 2
      : (s.grip[0] + s.mag[0]) / 2 + 0.03;
  return { f0, f1, y0, y1, at: [f, s.bore - (pistol ? 0.004 : 0.012)], pistol };
}

/**
 * `far` leaves out pins, lettering and other parts nobody can see on somebody else's gun. A skin then only marks what would be
 * painted, see Held.
 */
export function buildWeapon(id: WeaponId, a: WeaponAttachments, skin = 0, far = false, bow: Bow | null = null): WeaponModel {
  const pistol = WEAPON_DEFS[id].slot === 'secondary';
  // A second can on a silent gun would only be in the way
  if (WEAPON_DEFS[id].quiet && a.muzzle !== 'none') a = { ...a, muzzle: 'none' };
  const shell = shellOf(id);
  const g = new Gun(shell, bright(shell.c) ? POLY : CHALK, a, !far);
  g.bow = bow;
  const parts = [g.b, g.mag, g.bolt, g.pump, g.swing];
  const own = isMagic(id);
  const painted = skin > 0 && !own;
  // Rubber, bare steel, springs and sights stay as they are
  if (painted) for (const b of parts) b.coat = [shell, CHALK, GRAPHITE, NIGHT, BLUED, SIGNAL, NICKEL];
  const s = GUNS[id](g);
  const art = painted && !far ? artOf(id, skin, frameOf(parts, s, pistol)) : null;
  for (const b of parts) b.coat = [];
  // Barrels that tip open take whatever sits on the muzzle along
  const frame = g.b;
  if (s.kind === 'break') g.b = g.swing;
  const end = own ? s.barrel[1] : barrel(g, s, pistol);
  g.b = frame;
  if (s.rail) g.rail(s.rail[0], s.rail[1], s.top);
  // Nothing on a bow gets into the way of the eye
  const sight = isBow(id) ? { y: 0, f: 0, glass: null, lens: undefined } : optic(g, s, pistol);
  const laser = isBow(id) ? null : underbarrel(g, s, pistol);
  if (!far && !own) dress(g, pistol ? g.bolt : g.b, id, pistol);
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
  const cell = some(part(g.cell));
  const coil = some(part(g.coil));
  // The light leaves together with the magazine it stands in
  if (cell) mag.add(cell);
  const string = isBow(id) && !far ? g.string.map(part) : [];
  if (!far) {
    glow(cell, 'cell');
    glow(coil, 'coil');
    detail(group, true, art);
  }
  let pane: THREE.Mesh | null = null;
  if (sight.glass && a.optic === 'lvt') {
    pane = lens.window(...sight.glass, pistol ? 0.00085 : 0.00044);
    pane.position.set(0, sight.y, -sight.f);
    group.add(pane);
  } else if (sight.glass) {
    const [w, h] = sight.glass;
    const glass = new THREE.Mesh(pane4(w, h, sight.round ?? [0, 0]), glassMat);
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
    cell,
    coil,
    foot: new THREE.Vector3(0, s.cell ?? 0, 0),
    sightY: sight.y,
    sightZ: -sight.f,
    muzzle: new THREE.Vector3(0, s.bore, -end),
    eject: new THREE.Vector3(s.eject[0], s.eject[1], -s.eject[2]),
    fore: new THREE.Vector3(0, s.fore[1], -s.fore[0]),
    magAt: new THREE.Vector3(0, s.mag[1], -s.mag[0]),
    laser: laser && new THREE.Vector3(...laser),
    kind: s.kind,
    swing,
    string,
    hinge: new THREE.Vector3(0, s.hinge?.[0] ?? 0, -(s.hinge?.[1] ?? 0)),
    grip: new THREE.Vector3(0, s.grip[1], -s.grip[0]),
    hold: [s.fore[2] / 2, s.fore[3] / 2],
    throw: s.throw,
    rock: !!s.rock,
    pistol,
    lens: sight.lens?.[1] ?? 0,
    pane,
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
