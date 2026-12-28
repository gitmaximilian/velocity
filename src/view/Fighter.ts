import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/Rng';
import type { WeaponId } from '../core/types';
import { Baker, bevelBox, type Paint } from '../maps/Baker';
import { heat, paintMaterial } from '../maps/Materials';
import type { Actor, ZombieKind } from '../sim/Actor';
import { buildKnife } from './Knife';
import { defaultAttachments, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { buildWeapon } from './WeaponModel';

export type Look = 'rusher' | 'flanker' | 'anchor' | ZombieKind;
type Bone = 'hips' | 'chest' | 'head' | 'armL' | 'foreL' | 'armR' | 'foreR' | 'thighL' | 'shinL' | 'thighR' | 'shinR';
const BONES: Bone[] = ['hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'thighL', 'shinL', 'thighR', 'shinR'];
/** Rest position of each joint in body space, feet at 0, facing -z. */
const REST: Record<Bone, [number, number, number, Bone | null]> = {
  hips: [0, 0.94, 0, null],
  chest: [0, 1.06, 0, 'hips'],
  head: [0, 1.53, -0.01, 'chest'],
  armL: [-0.215, 1.43, 0, 'chest'],
  foreL: [-0.215, 1.145, 0, 'armL'],
  armR: [0.215, 1.43, 0, 'chest'],
  foreR: [0.215, 1.145, 0, 'armR'],
  thighL: [-0.1, 0.92, 0, 'hips'],
  shinL: [-0.1, 0.49, 0, 'thighL'],
  thighR: [0.1, 0.92, 0, 'hips'],
  shinR: [0.1, 0.49, 0, 'thighR'],
};
const UPPER = 0.285;
const FORE = 0.29;

const DARK: Paint = { c: 0x26313c, r: 0.7 };
const GEAR: Paint = { c: 0x46535f, r: 0.55 };
const WHITE: Paint = { c: 0xf2f5f6, r: 0.5 };
const SOLE: Paint = { c: 0xf5f7f8, r: 0.6 };
const SKIN: Paint = { c: 0xc4916f, r: 0.7 };
const VISOR: Paint = { c: 0x0f1a24, r: 0.05, m: 0.5 };

type Put = (b: Bone, p: Paint, g: THREE.BufferGeometry, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
const B = (w: number, h: number, d: number, b = Math.min(w, h, d) * 0.22) => bevelBox(w, h, d, b);
const C = (r0: number, r1: number, h: number, s = 12) => new THREE.CylinderGeometry(r1, r0, h, s);
const S = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz);

/** Athletes of the show. Light, medium and heavy kit, team colour on torso, shoulders and visor. */
function human(put: Put, look: 'rusher' | 'flanker' | 'anchor', team: number): void {
  const T: Paint = { c: team, r: 0.5, glow: 0.12, night: 0.34 };
  const LIT: Paint = { c: team, r: 0.2, glow: 0.7, night: 0.9 };
  const heavy = look === 'anchor';
  const light = look === 'rusher';
  const k = heavy ? 1.16 : light ? 0.94 : 1.02;
  const suit: Paint = light ? { c: 0x2b3743, r: 0.8 } : heavy ? { c: 0x3a4652, r: 0.75 } : { c: 0xdfe5e9, r: 0.75 };
  const shell = light || heavy ? WHITE : DARK;
  for (const s of [-1, 1] as const) {
    const th: Bone = s < 0 ? 'thighL' : 'thighR';
    const sh: Bone = s < 0 ? 'shinL' : 'shinR';
    const x = s * 0.1;
    put(th, suit, S(0.095 * k, 1, 1, 1.05), x, 0.89, 0);
    put(th, suit, C(0.062 * k, 0.094 * k, 0.4), x, 0.7, 0);
    if (!light) put(th, shell, B(0.045, 0.2, 0.13, 0.018), x + s * 0.075 * k, 0.74, 0);
    if (light) put(th, T, B(0.02, 0.28, 0.05, 0.006), x + s * 0.082, 0.74, 0);
    put(sh, suit, S(0.066 * k), x, 0.49, 0);
    put(sh, shell, B(0.115 * k, 0.13, 0.06, 0.024), x, 0.49, -0.055, 0.1);
    put(sh, suit, C(0.043, 0.064 * k, 0.34), x, 0.31, 0.006);
    put(sh, heavy ? T : shell, B(0.092 * k, 0.22, 0.05, 0.02), x, 0.3, -0.05, -0.06);
    // Shoe: upper, coloured heel, thick sole
    put(sh, DARK, C(0.052, 0.054, 0.1), x, 0.14, 0.008);
    put(sh, light ? T : DARK, B(0.098, 0.08, 0.23, 0.032), x, 0.082, -0.04, 0.12);
    put(sh, T, B(0.06, 0.07, 0.03, 0.01), x, 0.09, 0.07);
    put(sh, SOLE, B(0.112, 0.045, 0.285, 0.018), x, 0.023, -0.04);

    const ar: Bone = s < 0 ? 'armL' : 'armR';
    const fo: Bone = s < 0 ? 'foreL' : 'foreR';
    const ax = s * 0.215;
    put(ar, T, S(0.084 * k, 1, 1.05, 1.05), ax, 1.42, 0);
    put(ar, T, B(0.09 * k, heavy ? 0.18 : 0.12, 0.17 * k, 0.035), ax + s * 0.04, heavy ? 1.43 : 1.44, 0, 0, 0, s * -0.3);
    put(ar, light ? SKIN : suit, C(0.045 * k, 0.058 * k, 0.24), ax, 1.27, 0);
    put(fo, light ? SKIN : suit, S(0.05 * k), ax, 1.145, 0);
    put(fo, light ? SKIN : suit, C(0.035, 0.047 * k, 0.2), ax, 1.04, 0);
    put(fo, shell, B(0.085 * k, 0.15, 0.04, 0.014), ax + s * 0.022, 1.05, 0.028, 0, s * 0.9);
    put(fo, T, C(0.043, 0.044, 0.03), ax, 0.95, 0);
    put(fo, DARK, B(0.06, 0.085, 0.085, 0.024), ax, 0.89, -0.004);
    put(fo, DARK, B(0.055, 0.045, 0.075, 0.018), ax, 0.835, -0.02, -0.4);
  }
  put('hips', suit, B(0.29 * k, 0.17, 0.195, 0.06), 0, 0.95, 0);
  put('hips', DARK, B(0.31 * k, 0.045, 0.21, 0.014), 0, 1.03, 0);
  put('hips', GEAR, B(0.07, 0.1, 0.05, 0.015), 0.13 * k, 0.98, 0.07);
  // Narrow waist, broad chest
  put('chest', suit, B(0.27 * k, 0.2, 0.18, 0.055), 0, 1.13, 0);
  put('chest', T, B(0.37 * k, 0.28, 0.225, 0.075), 0, 1.33, 0);
  put('chest', shell, B(0.24 * k, 0.17, 0.045, 0.02), 0, 1.35, -0.108, 0.06);
  put('chest', LIT, B(0.09 * k, 0.022, 0.012, 0.004), 0.06, 1.39, -0.137, 0.06);
  for (const x of [-0.065, 0.065]) put('chest', DARK, B(0.095, 0.1, 0.05, 0.016), x * k, 1.2, -0.098);
  put('chest', DARK, C(0.053, 0.06, 0.1), 0, 1.5, 0);
  // Number plate on the back reads as a race bib
  put('chest', WHITE, B(0.2 * k, 0.15, 0.02, 0.006), 0, 1.35, heavy ? 0.262 : 0.118);
  if (heavy) {
    put('chest', DARK, B(0.3, 0.34, 0.13, 0.04), 0, 1.31, 0.17);
    put('chest', shell, C(0.12, 0.15, 0.08, 18), 0, 1.485, 0.005);
  } else if (!light) put('chest', shell, B(0.16, 0.2, 0.06, 0.024), 0, 1.17, 0.11);

  // Helmet with a wide visor in the colour of the team
  put('head', DARK, S(0.106, 0.94, 1.1, 1), 0, 1.635, 0);
  put('head', heavy ? T : WHITE, S(heavy ? 0.136 : 0.128, 0.98, 0.98, 1.14), 0, 1.685, 0.012);
  put('head', VISOR, S(0.119, 1.02, 0.52, 1.06), 0, 1.656, -0.036);
  put('head', LIT, B(0.16, 0.024, 0.02, 0.007), 0, 1.675, -0.156);
  put('head', heavy ? GEAR : WHITE, B(0.13, 0.075, 0.09, 0.028), 0, 1.572, -0.082, -0.15);
  for (const s of [-1, 1]) put('head', heavy ? GEAR : T, C(0.036, 0.036, 0.03, 16), s * 0.122, 1.65, 0.015, 0, 0, Math.PI / 2);
  if (!heavy) put('head', T, B(0.042, 0.03, 0.27, 0.012), 0, 1.808, 0.02);
  else put('head', WHITE, B(0.09, 0.03, 0.25, 0.012), 0, 1.815, 0.015);
}

/** The night shift: show robots gone wrong. Each type has its own shape, colour and eye. */
function robot(put: Put, kind: ZombieKind): void {
  const main: Paint = {
    c: { walker: 0xe9eef0, runner: 0x9b1f3c, brute: 0xffc21a, spitter: 0x6fae3a, bomber: 0x2c3742, boss: 0x3b2d78 }[kind],
    r: 0.45,
  };
  const glow = { walker: 0xffc21a, runner: 0xff3b5c, brute: 0xff3b3b, spitter: 0xb6ff3a, bomber: 0xff3b3b, boss: 0xb06bff }[kind];
  const eye: Paint = { c: glow, glow: 5 };
  const core: Paint = { c: glow, r: 0.25, glow: 1.4, night: 1 };
  const joint: Paint = { c: 0x28323c, r: 0.6, m: 0.2 };
  const steel: Paint = { c: 0x7d8b97, r: 0.4, m: 0.5 };
  const big = kind === 'brute' || kind === 'boss';
  const thin = kind === 'runner';
  const w = big ? 1.36 : thin ? 0.82 : 1;
  for (const s of [-1, 1] as const) {
    const th: Bone = s < 0 ? 'thighL' : 'thighR';
    const sh: Bone = s < 0 ? 'shinL' : 'shinR';
    const x = s * 0.1;
    put(th, joint, S(0.07 * w), x, 0.9, 0);
    put(th, steel, C(0.03 * w, 0.04 * w, 0.4), x, 0.7, 0);
    put(th, main, B(0.12 * w, 0.27, 0.13 * w, 0.03), x, 0.75, 0);
    put(sh, joint, C(0.05 * w, 0.05 * w, 0.12 * w, 14), x, 0.49, 0, 0, 0, Math.PI / 2);
    put(sh, steel, C(0.024 * w, 0.032 * w, 0.38), x, 0.28, 0);
    // One bare shin tells that something is broken
    if (s > 0 || big) put(sh, main, B(0.11 * w, 0.26, 0.11 * w, 0.03), x, 0.3, -0.008);
    put(sh, joint, B(0.1 * w, 0.07, 0.23, 0.025), x, 0.035, -0.035);
    const ar: Bone = s < 0 ? 'armL' : 'armR';
    const fo: Bone = s < 0 ? 'foreL' : 'foreR';
    const ax = s * 0.215;
    put(ar, main, S(0.082 * w, 1.05, 1, 1), ax, 1.42, 0);
    put(ar, steel, C(0.028 * w, 0.034 * w, 0.28), ax, 1.28, 0);
    if (big) put(ar, main, B(0.21, 0.18, 0.25, 0.045), ax + s * 0.05, 1.47, 0, 0, 0, s * -0.25);
    put(fo, joint, S(0.045 * w), ax, 1.145, 0);
    put(fo, s > 0 ? main : steel, B(0.085 * w, 0.2, 0.085 * w, 0.022), ax, 1.03, 0);
    put(fo, joint, B(0.07 * w, 0.06, 0.05, 0.014), ax, 0.895, 0);
    for (let i = -1; i <= 1; i++) put(fo, steel, C(0.006, 0.013, 0.1, 6), ax + i * 0.024 * w, 0.82, -0.012, -0.3);
  }
  const deep = big ? 1.4 : 1;
  put('hips', joint, B(0.25 * w, 0.14, 0.17, 0.04), 0, 0.96, 0);
  put('chest', steel, C(0.05 * w, 0.06 * w, 0.18), 0, 1.1, 0);
  put('chest', main, B(0.36 * w, 0.34, 0.22 * deep, 0.07), 0, 1.31, 0);
  put('chest', joint, B(0.22 * w, 0.16, 0.03, 0.012), 0, 1.3, -0.108 * deep);
  put('chest', core, C(0.05 * w, 0.05 * w, 0.03, 18), 0, 1.3, -0.122 * deep, Math.PI / 2);
  put('chest', joint, C(0.036, 0.045, 0.12), 0, 1.5, -0.01);
  if (kind === 'runner') {
    // Low wedge with a single bar of light
    put('head', main, B(0.17, 0.16, 0.27, 0.05), 0, 1.65, -0.02, 0.12);
    put('head', eye, B(0.13, 0.02, 0.02, 0.005), 0, 1.662, -0.156);
    put('head', joint, B(0.04, 0.1, 0.2, 0.012), 0, 1.75, 0.04, 0.2);
  } else if (kind === 'spitter') {
    put('head', main, S(0.12, 1, 1.05, 1), 0, 1.65, 0);
    put('head', eye, C(0.05, 0.05, 0.03, 18), 0, 1.67, -0.115, Math.PI / 2);
    put('head', joint, C(0.03, 0.05, 0.1, 14), 0, 1.58, -0.13, Math.PI / 2);
    put('chest', { ...core, glow: 0.8 }, C(0.09, 0.09, 0.34, 18), 0, 1.33, 0.17);
    for (const y of [1.15, 1.51]) put('chest', joint, C(0.1, 0.1, 0.05, 18), 0, y, 0.17);
  } else {
    put('head', main, B(0.21, 0.24, 0.22, 0.06), 0, 1.655, 0);
    put('head', joint, B(0.17, 0.1, 0.03, 0.02), 0, 1.665, -0.105);
    for (const s of [-1, 1]) put('head', eye, C(0.02, 0.02, 0.02, 12), s * 0.042, 1.67, -0.12, Math.PI / 2);
    put('head', joint, B(0.09, 0.02, 0.02, 0.004), 0, 1.585, -0.11);
  }
  if (kind === 'walker') put('head', steel, C(0.006, 0.008, 0.16, 6), 0.08, 1.83, 0.03, 0, 0, -0.35);
  if (kind === 'brute') put('head', joint, B(0.25, 0.05, 0.27, 0.02), 0, 1.775, 0);
  if (kind === 'bomber') {
    for (const x of [-0.1, 0.1]) {
      put('chest', { c: 0xf5f7f8, r: 0.4 }, C(0.085, 0.085, 0.42, 16), x, 1.3, 0.19);
      for (const y of [1.2, 1.4]) put('chest', eye, C(0.087, 0.087, 0.03, 16), x, y, 0.19);
    }
  }
  if (kind === 'boss') {
    put('chest', joint, B(0.32, 0.5, 0.14, 0.04), 0, 1.33, 0.2);
    for (const s of [-1, 1]) put('chest', { c: 0xf2f8ff, glow: 5 }, C(0.045, 0.045, 0.06, 14), s * 0.17, 1.6, 0.14, Math.PI / 2);
    for (const x of [-0.07, 0, 0.07]) put('head', eye, B(0.022, 0.08, 0.02, 0.005), x, 1.81, 0);
  }
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function rigGeometry(look: Look, team: number): THREE.BufferGeometry {
  const key = `${look}:${team}`;
  let out = geoCache.get(key);
  if (out) return out;
  const bakers = new Map<Bone, Baker>();
  const put: Put = (b, p, g, x, y, z, rx = 0, ry = 0, rz = 0) => {
    let k = bakers.get(b);
    if (!k) bakers.set(b, (k = new Baker()));
    k.geo(p, g, x, y, z, { rx, ry, rz });
  };
  if (look === 'rusher' || look === 'flanker' || look === 'anchor') human(put, look, team);
  else robot(put, look);
  const at: Record<'position' | 'normal' | 'color' | 'surf', number[]> = { position: [], normal: [], color: [], surf: [] };
  const idx: number[] = [];
  const wgt: number[] = [];
  for (const [bone, b] of bakers) {
    const g = new THREE.Group();
    b.flush(g, false, () => paintMaterial());
    const m = g.children[0] as THREE.Mesh;
    for (const k of ['position', 'normal', 'color', 'surf'] as const) for (const v of m.geometry.attributes[k].array) at[k].push(v);
    const i = BONES.indexOf(bone);
    for (let n = m.geometry.attributes.position.count; n--;) {
      idx.push(i, 0, 0, 0);
      wgt.push(1, 0, 0, 0);
    }
    m.geometry.dispose();
  }
  out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'surf'] as const)
    out.setAttribute(k, new THREE.Float32BufferAttribute(at[k], k === 'surf' ? 4 : 3));
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wgt, 4));
  geoCache.set(key, out);
  return out;
}

interface HeldWeapon {
  geo: THREE.BufferGeometry;
  fore: THREE.Vector3;
  muzzle: THREE.Vector3;
  pistol: boolean;
}
const heldCache = new Map<WeaponId, HeldWeapon>();
/** One merged mesh per weapon for everyone but the player themself. */
export function heldWeapon(id: WeaponId): HeldWeapon {
  let h = heldCache.get(id);
  if (h) return h;
  const m = buildWeapon(id, defaultAttachments(id), 0, true);
  m.group.updateMatrixWorld(true);
  const at: Record<'position' | 'normal' | 'color' | 'surf', number[]> = { position: [], normal: [], color: [], surf: [] };
  m.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.surf) return;
    for (const k of ['position', 'normal', 'color', 'surf'] as const) for (const v of o.geometry.attributes[k].array) at[k].push(v);
    o.geometry.dispose();
  });
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'surf'] as const)
    geo.setAttribute(k, new THREE.Float32BufferAttribute(at[k], k === 'surf' ? 4 : 3));
  h = { geo, fore: m.fore, muzzle: m.muzzle, pistol: WEAPON_DEFS[id].slot === 'secondary' };
  heldCache.set(id, h);
  return h;
}

/** Bodies and guns that can turn up later in a match are made while it loads. */
export function prepareFighters(night: boolean): void {
  for (const id of Object.keys(WEAPON_DEFS) as WeaponId[]) heldWeapon(id);
  if (night) for (const k of ['walker', 'runner', 'brute', 'spitter', 'bomber', 'boss'] as const) rigGeometry(k, 0);
}

/** Everybody else's knife looks the same. */
let blade: THREE.Group | null = null;
let mat: THREE.MeshStandardMaterial | null = null;
function warmMaterial(): THREE.MeshStandardMaterial {
  const m = paintMaterial();
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uHeat = heat.uHeat;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat;').replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
        if (uHeat > .5) { float f = 8. + 8. * abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.rgb = vec3(f, 0., f); }`
    );
  };
  m.customProgramCacheKey = () => 'warm';
  return m;
}
export const heldKnife = (): THREE.Object3D => (blade ??= buildKnife(1, 5).group).clone();
export function heldMesh(id: WeaponId): THREE.Mesh {
  const m = new THREE.Mesh(heldWeapon(id).geo, (mat ??= warmMaterial()));
  m.castShadow = true;
  return m;
}
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);

/** Body of one actor. All motion comes from its state, nothing is recorded. */
export class Fighter {
  public readonly root = new THREE.Group();
  public readonly mesh: THREE.SkinnedMesh;
  private body = new THREE.Group();
  private bones = {} as Record<Bone, THREE.Bone>;
  private gun: THREE.Object3D | null = null;
  private gunId: WeaponId | 'blade' | null = null;
  private held: HeldWeapon | null = null;
  private phase = Math.random() * 6;
  private k = { run: 0, sprint: 0, slide: 0, dive: 0, down: 0, crouch: 0, wall: 0, air: 0, ads: 0, crawl: 0 };
  private hipYaw = 0;
  private lean = 0;
  private land = 0;
  private fallV = 0;
  private lastYaw = 0;
  private recoil = 0;
  private flinch = 0;
  public dead = -1;
  private fallDir = new THREE.Vector3();
  private zombie: boolean;
  private seed = Math.random();

  constructor(
    public look: Look,
    public team: number
  ) {
    mat ??= warmMaterial();
    const list: THREE.Bone[] = [];
    for (const n of BONES) {
      const b = new THREE.Bone();
      const [x, y, z, parent] = REST[n];
      if (parent) {
        const p = REST[parent];
        b.position.set(x - p[0], y - p[1], z - p[2]);
        this.bones[parent].add(b);
      } else b.position.set(x, y, z);
      this.bones[n] = b;
      list.push(b);
    }
    this.mesh = new THREE.SkinnedMesh(rigGeometry(look, team), mat);
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.body.add(this.mesh);
    this.root.add(this.body);
    this.zombie = !['rusher', 'flanker', 'anchor'].includes(look);
  }
  setTeam(team: number): void {
    if (team === this.team) return;
    this.team = team;
    this.mesh.geometry = rigGeometry(this.look, team);
  }
  fire(): void {
    this.recoil = 1;
  }
  hit(): void {
    this.flinch = 1;
  }
  die(dir: THREE.Vector3): void {
    this.dead = 0;
    this.fallDir.copy(dir);
  }
  revive(): void {
    this.dead = -1;
    this.body.position.set(0, 0, 0);
    this.body.quaternion.identity();
    for (const n of BONES) this.bones[n].scale.setScalar(1);
    this.k.dive = this.k.slide = this.k.down = 0;
  }
  limb(part: 'arm' | 'legs' | 'head'): void {
    if (part === 'arm') this.bones.armL.scale.setScalar(0.001);
    if (part === 'head') this.bones.head.scale.setScalar(0.001);
    if (part === 'legs') {
      this.bones.shinL.scale.setScalar(0.001);
      this.bones.shinR.scale.setScalar(0.001);
    }
  }

  muzzle(out: THREE.Vector3): THREE.Vector3 {
    if (!this.gun || !this.held) return out.copy(this.root.position).setY(this.root.position.y + 1.4);
    return this.gun.localToWorld(out.copy(this.held.muzzle));
  }

  update(dt: number, a: Actor, visible: boolean): void {
    this.root.visible = visible;
    this.root.position.set(a.x, a.y, a.z);
    this.root.scale.setScalar(a.size);
    this.recoil = damp(this.recoil, 0, 16, dt);
    this.flinch = damp(this.flinch, 0, 9, dt);
    if (!visible) return;
    const b = this.bones;
    if (this.dead >= 0) {
      this.fall(dt);
      return;
    }
    this.root.rotation.y = a.yaw;
    const k = this.k;
    const speed = Math.hypot(a.vx, a.vz);
    const to = (key: keyof typeof k, on: boolean, r = 12) => (k[key] = damp(k[key], on ? 1 : 0, r, dt));
    to('sprint', a.stance === 'sprint' || a.stance === 'tac_sprint');
    to('slide', a.stance === 'slide');
    to('dive', a.stance === 'dive' && !a.crawl);
    to('crawl', a.crawl);
    to('down', a.stance === 'downed');
    to('wall', a.stance === 'wallrun');
    to('ads', a.ads);
    to('air', !a.grounded && a.stance !== 'dive', 9);
    to('crouch', a.stance === 'crouch' || (a.height < 1.4 && a.stance === 'stand'));
    k.run = damp(k.run, clamp(speed / 5, 0, 1.5), 10, dt);
    this.phase += dt * (2.6 + speed * 1.25) * (this.zombie ? 0.9 : 1) * (speed > 0.2 ? 1 : 0);
    // Legs follow the direction of travel, the upper body keeps aiming
    let turn = 0;
    let back = 1;
    if (speed > 0.6) {
      const move = Math.atan2(-a.vx, -a.vz);
      turn = wrapAngle(move - a.yaw);
      if (Math.abs(turn) > 1.9) {
        turn = wrapAngle(turn + Math.PI);
        back = -1;
      }
    }
    this.hipYaw = damp(this.hipYaw, clamp(turn, -1.2, 1.2), 10, dt);
    // Lean into turns and to the side of travel, and sink in after a landing
    const spin = dt > 0 ? clamp(wrapAngle(a.yaw - this.lastYaw) / dt, -6, 6) : 0;
    this.lastYaw = a.yaw;
    const side = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw);
    this.lean = damp(this.lean, clamp(spin * speed * 0.008 - side * 0.022, -0.26, 0.26), 8, dt);
    if (a.grounded && this.fallV < -3) this.land = clamp(-this.fallV / 12, 0.25, 1);
    this.fallV = a.grounded ? 0 : a.vy;
    this.land = damp(this.land, 0, 7, dt);
    const ph = this.phase * back;
    const run = k.run * (1 - k.slide) * (1 - k.dive) * (1 - k.down) * (1 - k.air * 0.7) * (1 - k.crawl);
    const low = Math.max(k.slide, k.crouch, k.down * 0.9, this.land * 0.55);
    const amp = Math.min(1, run) * (0.62 + k.sprint * 0.34);
    const sl = Math.sin(ph);
    const sr = Math.sin(ph + Math.PI);
    const hop = Math.abs(Math.cos(ph)) * 0.045 * run;
    b.hips.position.set(0, 0.94 - 0.42 * low - 0.03 * run + hop + 0.001, 0);
    // Hips turn with the leading leg, the shoulders answer the other way
    b.hips.rotation.set(
      -0.06 - 0.16 * k.sprint * run + k.slide * 0.5,
      this.hipYaw + sl * 0.2 * run,
      k.wall * 0.35 + this.lean + Math.cos(ph) * 0.05 * run,
      'YXZ'
    );
    const bend = (s: number, c: number) => Math.max(0, c) * 1.15 * amp + (1 - Math.min(1, run)) * 0.06 + Math.max(0, -s) * 0.15 * amp;
    b.thighL.rotation.x = sl * amp + low * 1.15 + k.air * 0.5 + 0.06;
    b.thighR.rotation.x = sr * amp + low * (1.15 - k.slide * 0.75) + k.air * 0.1 + 0.02;
    b.shinL.rotation.x = -bend(sl, Math.cos(ph)) - low * (1.7 - k.slide * 1.5) - k.air * 0.9;
    b.shinR.rotation.x = -bend(sr, Math.cos(ph + Math.PI)) - low * 1.6 - k.air * 0.5;
    b.thighL.rotation.z = -0.05;
    b.thighR.rotation.z = 0.05;

    const lie = Math.max(k.dive, k.crawl);
    this.body.rotation.x = -lie * 1.32;
    this.body.position.y = lie * 0.3;
    this.body.position.z = lie * 0.55;

    if (this.zombie) this.shamble(a, ph, run);
    else this.aim(a, ph, run, lie);
  }

  private shamble(a: Actor, ph: number, run: number): void {
    const b = this.bones;
    const t = performance.now() * 0.001 + this.seed * 20;
    const hit = a.attackT > 0 ? Math.sin(clamp(a.attackT * 1.4, 0, 1) * Math.PI) : 0;
    const crawl = this.k.crawl;
    const wob = Math.sin(t * 1.7) * 0.07;
    b.chest.rotation.set(
      -0.3 - this.k.sprint * 0.15 + this.flinch * 0.45 - hit * 0.25 + crawl * 0.7,
      -this.hipYaw + Math.sin(ph) * 0.12 * run,
      wob,
      'YXZ'
    );
    b.head.rotation.set(0.24 + Math.sin(t * 2.3) * 0.06 + crawl * 0.6, Math.sin(t * 0.9) * 0.16, (this.seed - 0.5) * 0.7 + wob, 'YXZ');
    const reach = 1.25 + Math.sin(t * 1.3) * 0.14 + hit * 0.5;
    const pull = crawl * Math.sin(t * 5) * 0.6;
    b.armL.rotation.set(reach + pull + crawl * 1.1, 0.1, 0.16);
    b.armR.rotation.set(reach * (0.75 + this.seed * 0.3) - pull + crawl * 1.1 + hit * 0.6, -0.1, -0.16);
    b.foreL.rotation.x = 0.35 + Math.sin(t * 2.1) * 0.12;
    b.foreR.rotation.x = 0.5 - hit * 0.3;
  }

  private aim(a: Actor, ph: number, run: number, lie: number): void {
    const b = this.bones;
    const id = a.blade ? 'blade' : a.weapon;
    if (this.gunId !== id) {
      this.gunId = id;
      this.held = heldWeapon(a.weapon);
      if (this.gun) b.chest.remove(this.gun);
      this.gun = a.blade ? heldKnife() : heldMesh(a.weapon);
      b.chest.add(this.gun);
    }
    const pitch = clamp(a.pitch, -1.2, 1.2) * (1 - lie);
    const relax = this.k.sprint * (1 - this.k.ads) * (a.sinceShot > 0.35 ? 1 : 0) * (1 - lie);
    b.chest.rotation.set(
      pitch * 0.55 -
        0.05 -
        this.k.sprint * 0.12 +
        this.flinch * 0.22 +
        this.recoil * 0.05 +
        lie * 0.6 -
        this.k.slide * 0.25 +
        this.k.down * 0.4 -
        this.land * 0.3,
      -this.hipYaw - Math.sin(ph) * (0.32 + this.k.sprint * 0.1) * run,
      -this.k.wall * 0.25 - this.lean * 0.4 - Math.cos(ph) * 0.05 * run,
      'YXZ'
    );
    b.head.rotation.set(
      pitch * 0.4 + lie * 0.55 + this.k.slide * 0.1 - (a.reloading ? 0.22 : 0),
      Math.sin(ph) * 0.12 * run,
      -this.lean * 0.6
    );
    const g = this.gun!;
    if (a.blade) {
      // Low guard, the blade forward; the free hand stays up
      const cut = clamp(this.recoil, 0, 1);
      g.position.set(0.2 - cut * 0.16, 0.12 + cut * 0.14, -0.3 - cut * 0.24 + relax * 0.1);
      g.rotation.set(pitch * 0.45 + 0.25 - cut * 0.25, 0.2 + cut * 0.5, -0.2, 'YXZ');
      this.reach('R', v1.copy(g.position));
      this.reach('L', v1.set(-0.17, 0.2 - relax * 0.12, -0.26 + relax * 0.1));
      return;
    }
    const p = this.held!.pistol;
    const reload = a.reloading ? Math.sin(performance.now() * 0.006) * 0.05 + 0.1 : 0;
    // Weapon in chest space: shoulder height when aiming, across the body when sprinting
    g.position.set(
      lerp(p ? 0.05 : 0.12, 0.04, relax),
      lerp(p ? 0.33 : 0.29, 0.13, relax) + this.k.ads * 0.035 - reload * 0.4,
      lerp(p ? -0.46 : -0.2, -0.24, relax) + this.recoil * 0.05
    );
    g.rotation.set(pitch * 0.45 + this.recoil * 0.06 - relax * 0.35 + reload, relax * 1.0, relax * 0.2 + reload, 'YXZ');
    g.updateMatrix();
    v1.set(0.012, -0.05, 0.03).applyMatrix4(g.matrix);
    this.reach('R', v1);
    v1.copy(p ? v2.set(-0.014, -0.05, 0.02) : this.held!.fore).applyMatrix4(g.matrix);
    if (a.reloading) v1.lerp(v2.set(-0.12, 0.02, -0.12), 0.5 + 0.5 * Math.sin(performance.now() * 0.007));
    this.reach('L', v1);
  }

  /** Two-bone reach in chest space. */
  private reach(side: 'L' | 'R', target: THREE.Vector3): void {
    const up = this.bones[`arm${side}`];
    const lo = this.bones[`fore${side}`];
    const d = v2.copy(target).sub(up.position);
    const len = clamp(d.length(), 0.12, UPPER + FORE - 0.012);
    d.normalize();
    const cosA = clamp((UPPER * UPPER + len * len - FORE * FORE) / (2 * UPPER * len), -1, 1);
    // Elbows point down and out
    const pole = v3.set(side === 'L' ? -0.55 : 0.75, -1, 0.15);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const elbow = pole.multiplyScalar(Math.sin(Math.acos(cosA)) * UPPER).addScaledVector(d, cosA * UPPER);
    // `target` may be v1 itself, so the direction needs a vector of its own
    q1.setFromUnitVectors(DOWN, v4.copy(elbow).normalize());
    up.quaternion.copy(q1);
    const rest = v1.copy(target).sub(up.position).normalize().multiplyScalar(len).sub(elbow).normalize();
    q2.setFromUnitVectors(DOWN, rest);
    lo.quaternion.copy(q1.invert().multiply(q2));
  }

  private fall(dt: number): void {
    this.dead += dt;
    const t = clamp(this.dead / 0.55, 0, 1);
    const e = t * t * (3 - 2 * t);
    const local = v1.copy(this.fallDir).applyAxisAngle(v2.set(0, 1, 0), -this.root.rotation.y);
    const axis = v2.set(local.z, 0, -local.x);
    if (axis.lengthSq() < 0.01) axis.set(-1, 0, 0);
    this.body.quaternion.setFromAxisAngle(axis.normalize(), e * 1.45);
    this.body.position.set(local.x * e * 0.5, Math.sin(t * Math.PI) * 0.16 + e * 0.13, local.z * e * 0.5);
    const b = this.bones;
    // Knees give way first, then the arms are thrown out
    const buckle = Math.sin(t * Math.PI);
    b.hips.position.y = 0.94 - buckle * 0.22;
    b.armL.rotation.set(-0.5 - e * 1.4, 0, -e * 1.1);
    b.armR.rotation.set(-0.2 - e * 1.1, 0, e * 1.2);
    b.foreL.rotation.set(0.5, 0, 0);
    b.foreR.rotation.set(0.4, 0, 0);
    b.thighL.rotation.x = e * 0.7 + buckle * 0.5;
    b.shinL.rotation.x = -e * 1.1 - buckle * 0.7;
    b.thighR.rotation.x = -e * 0.2 + buckle * 0.6;
    b.shinR.rotation.x = -e * 0.35 - buckle * 0.9;
    b.chest.rotation.x = -buckle * 0.35;
    b.head.rotation.x = e * 0.5;
    if (this.gun) {
      this.gun.rotation.z = e * 1.2;
      this.gun.position.y = 0.2 - e * 0.2;
    }
  }
  /** Points on the body for the burst of cubes when it dissolves. */
  scatter(n: number, each: (p: THREE.Vector3) => void): void {
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < n; i++) {
      const b = this.bones[BONES[i % BONES.length]];
      each(
        m1.copy(b.matrixWorld) &&
          v1.set((Math.random() - 0.5) * 0.25, (Math.random() - 0.6) * 0.35, (Math.random() - 0.5) * 0.2).applyMatrix4(m1)
      );
    }
  }
  dispose(): void {
    this.root.removeFromParent();
    this.mesh.skeleton.dispose();
  }
}
