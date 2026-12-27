import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/Rng';
import type { WeaponId } from '../core/types';
import { Baker, bevelBox, type Paint } from '../maps/Baker';
import { paintMaterial } from '../maps/Materials';
import type { Actor, ZombieKind } from '../sim/Actor';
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

const DARK: Paint = { c: 0x262c33, r: 0.8 };
const GEAR: Paint = { c: 0x3a434c, r: 0.65 };
const BOOT: Paint = { c: 0x17191c, r: 0.75 };
const SKIN: Paint = { c: 0xb98a6c, r: 0.7 };
const VISOR: Paint = { c: 0x0d1a24, r: 0.06, m: 0.7 };

type Put = (b: Bone, p: Paint, g: THREE.BufferGeometry, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number) => void;
const B = (w: number, h: number, d: number, b = Math.min(w, h, d) * 0.22) => bevelBox(w, h, d, b);
const C = (r0: number, r1: number, h: number, s = 12) => new THREE.CylinderGeometry(r1, r0, h, s);
const S = (r: number, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 16, 12).scale(sx, sy, sz);

function human(put: Put, look: 'rusher' | 'flanker' | 'anchor', team: number): void {
  const T: Paint = { c: team, r: 0.62, glow: 0.1, night: 0.32 };
  const wide = look === 'anchor' ? 1.16 : look === 'flanker' ? 0.94 : 1;
  const cloth: Paint =
    look === 'anchor' ? { c: 0x4a525a, r: 0.9 } : look === 'flanker' ? { c: 0x56606a, r: 0.95 } : { c: 0x3f4a55, r: 0.9 };
  // Trousers, knee pads, boots
  for (const s of [-1, 1] as const) {
    const th: Bone = s < 0 ? 'thighL' : 'thighR';
    const sh: Bone = s < 0 ? 'shinL' : 'shinR';
    const x = s * 0.1;
    put(th, cloth, C(0.066 * wide, 0.092 * wide, 0.43), x, 0.705, 0);
    put(th, GEAR, B(0.05, 0.15, 0.12), x + s * 0.085 * wide, 0.7, 0.01);
    put(sh, cloth, C(0.052, 0.068 * wide, 0.34), x, 0.31, 0);
    put(sh, T, B(0.12 * wide, 0.13, 0.07), x, 0.47, -0.05);
    put(sh, DARK, C(0.064, 0.07, 0.16), x, 0.17, 0);
    put(sh, BOOT, B(0.112, 0.1, 0.28, 0.03), x, 0.05, -0.05);
    const ar: Bone = s < 0 ? 'armL' : 'armR';
    const fo: Bone = s < 0 ? 'foreL' : 'foreR';
    const ax = s * 0.215;
    put(ar, T, S(0.092 * wide, 1, 1.05, 1.05), ax, 1.42, 0);
    put(ar, cloth, C(0.05, 0.062 * wide, 0.26), ax, 1.28, 0);
    if (look === 'anchor') put(ar, GEAR, B(0.13, 0.17, 0.19, 0.03), ax + s * 0.045, 1.41, 0, 0, 0, s * -0.2);
    put(fo, look === 'flanker' ? SKIN : cloth, C(0.036, 0.05, 0.22), ax, 1.03, 0);
    put(fo, T, C(0.049, 0.052, 0.035), ax, 0.965, 0);
    put(fo, DARK, B(0.07, 0.1, 0.085, 0.022), ax, 0.88, 0);
  }
  put('hips', DARK, B(0.31 * wide, 0.17, 0.2, 0.05), 0, 0.95, 0);
  put('hips', GEAR, B(0.34 * wide, 0.05, 0.225, 0.015), 0, 1.02, 0);
  for (const x of [-0.13, 0.13]) put('hips', GEAR, B(0.075, 0.11, 0.06, 0.015), x * wide, 0.965, -0.115);
  put('chest', cloth, B(0.36 * wide, 0.42, 0.225, 0.07), 0, 1.265, 0);
  put('chest', T, B(0.33 * wide, 0.27, 0.05, 0.02), 0, 1.33, -0.115);
  put('chest', T, B(0.35 * wide, 0.36, 0.05, 0.02), 0, 1.3, 0.112);
  for (const x of [-0.1, 0, 0.1]) put('chest', GEAR, B(0.08, 0.12, 0.05, 0.012), x * wide, 1.15, -0.13);
  put('chest', DARK, C(0.055, 0.06, 0.1), 0, 1.5, 0);
  if (look === 'anchor') {
    put('chest', GEAR, B(0.42, 0.32, 0.075, 0.03), 0, 1.31, -0.14);
    put('chest', DARK, B(0.32, 0.42, 0.15, 0.04), 0, 1.28, 0.19);
    put('chest', T, B(0.2, 0.06, 0.02), 0, 1.37, 0.275);
    put('chest', GEAR, C(0.13, 0.15, 0.09), 0, 1.49, 0.01);
    put('head', GEAR, S(0.145, 1, 1.02, 1.12), 0, 1.665, 0.005);
    put('head', T, B(0.05, 0.03, 0.3, 0.012), 0, 1.808, 0.01);
    put('head', VISOR, B(0.225, 0.105, 0.09, 0.03), 0, 1.655, -0.11);
    put('head', DARK, B(0.17, 0.09, 0.1, 0.03), 0, 1.56, -0.085);
  } else if (look === 'flanker') {
    put('head', T, S(0.142, 1, 1.08, 1.12), 0, 1.655, 0.02);
    put('head', DARK, S(0.112, 1, 1.1, 1), 0, 1.645, -0.035);
    put('head', VISOR, B(0.2, 0.062, 0.05, 0.02), 0, 1.68, -0.128);
    put('chest', T, C(0.115, 0.095, 0.09), 0, 1.5, 0);
    put('chest', T, B(0.1, 0.36, 0.022, 0.006), 0.07, 1.31, 0.15, -0.12, 0, 0.06);
    put('chest', DARK, B(0.2, 0.2, 0.08, 0.03), 0, 1.2, 0.155);
  } else {
    put('head', SKIN, S(0.112, 0.96, 1.14, 1), 0, 1.65, -0.008);
    put('head', T, S(0.126, 1, 0.8, 1.07), 0, 1.7, 0.005);
    put('head', T, B(0.17, 0.018, 0.12, 0.006), 0, 1.705, -0.155, 0.14);
    put('head', VISOR, B(0.205, 0.058, 0.055, 0.02), 0, 1.662, -0.105);
    put('head', DARK, B(0.15, 0.075, 0.07, 0.025), 0, 1.585, -0.078);
    for (const s of [-1, 1]) put('head', DARK, C(0.042, 0.042, 0.04), s * 0.125, 1.65, 0.005, 0, 0, Math.PI / 2);
    put('chest', DARK, B(0.24, 0.27, 0.1, 0.04), 0, 1.3, 0.165);
  }
}

/** The night shift: people from building sites, depots and stations. */
function undead(put: Put, kind: ZombieKind): void {
  const flesh: Paint = { c: kind === 'spitter' ? 0x8a9a5e : kind === 'boss' ? 0x6e5a56 : 0x8f9782, r: 0.75 };
  const wound: Paint = { c: 0x5c1a14, r: 0.35 };
  const eye: Paint = { c: kind === 'spitter' ? 0xb6ff3a : kind === 'bomber' ? 0xff7a1c : 0xffc21a, glow: 5 };
  const cloth: Paint = {
    c: { walker: 0x3a4652, runner: 0x6a2f35, brute: 0x4b4438, spitter: 0x3c4a3a, bomber: 0x54402c, boss: 0x2c3138 }[kind],
    r: 0.95,
  };
  const vest: Paint = {
    c: { walker: 0xf2c21a, runner: 0x8a3b40, brute: 0xe8641c, spitter: 0x4a5a44, bomber: 0xd8541c, boss: 0xffc21a }[kind],
    r: 0.75,
    night: kind === 'walker' || kind === 'boss' ? 0.4 : 0.15,
  };
  const strip: Paint = { c: 0xe8edf0, r: 0.35, glow: 0.05, night: 0.6 };
  const big = kind === 'brute' || kind === 'boss';
  const w = big ? 1.36 : kind === 'runner' ? 0.86 : 1;
  for (const s of [-1, 1] as const) {
    const th: Bone = s < 0 ? 'thighL' : 'thighR';
    const sh: Bone = s < 0 ? 'shinL' : 'shinR';
    const x = s * 0.1;
    put(th, cloth, C(0.06 * w, 0.085 * w, 0.43), x, 0.705, 0);
    put(sh, s < 0 && kind !== 'boss' ? flesh : cloth, C(0.042 * w, 0.058 * w, 0.38), x, 0.29, 0);
    if (kind === 'walker' || kind === 'boss') put(sh, strip, C(0.056 * w, 0.056 * w, 0.03), x, 0.3, 0);
    put(sh, BOOT, B(0.105 * (big ? 1.2 : 1), 0.09, 0.25, 0.03), x, 0.045, -0.04);
    const ar: Bone = s < 0 ? 'armL' : 'armR';
    const fo: Bone = s < 0 ? 'foreL' : 'foreR';
    const ax = s * 0.215;
    put(ar, cloth, S(0.085 * w, 1.05, 1, 1), ax, 1.42, 0);
    put(ar, cloth, C(0.046 * w, 0.058 * w, 0.26), ax, 1.28, 0);
    put(fo, flesh, C(0.03 * w, 0.045 * w, 0.24), ax, 1.03, 0);
    put(fo, flesh, B(0.06 * w, 0.075, 0.045, 0.016), ax, 0.89, 0);
    for (let i = -1; i <= 1; i++) put(fo, flesh, C(0.007, 0.012, 0.09, 6), ax + i * 0.022 * w, 0.825, -0.012, -0.3);
    if (big) put(ar, { c: 0x5d6670, r: 0.5, m: 0.6 }, B(0.2, 0.16, 0.24, 0.03), ax + s * 0.05, 1.47, 0, 0, 0, s * -0.25);
  }
  put('hips', cloth, B(0.29 * w, 0.18, 0.2, 0.05), 0, 0.95, 0);
  put('chest', cloth, B(0.33 * w, 0.44, 0.21 * (big ? 1.4 : 1), 0.07), 0, 1.265, 0);
  put('chest', vest, B(0.345 * w, 0.36, 0.23 * (big ? 1.4 : 1), 0.05), 0, 1.28, 0);
  put('chest', flesh, C(0.05, 0.055, 0.12), 0, 1.5, -0.02, 0.3);
  put('chest', wound, B(0.12, 0.1, 0.03, 0.012), 0.06, 1.2, -0.112 * (big ? 1.4 : 1));
  if (kind === 'walker' || kind === 'boss' || kind === 'brute') {
    for (const y of [1.18, 1.36]) put('chest', strip, B(0.35 * w, 0.032, 0.236 * (big ? 1.4 : 1), 0.004), 0, y, 0);
  }
  put('head', flesh, S(0.112, 0.94, 1.16, 1.02), 0, 1.65, -0.02);
  put('head', flesh, B(0.11, 0.06, 0.1, 0.025), 0, 1.555, -0.055, 0.25);
  put('head', wound, B(0.07, 0.022, 0.02, 0.004), 0, 1.588, -0.118);
  for (const s of [-1, 1]) put('head', eye, S(0.0135), s * 0.04, 1.668, -0.123);
  if (kind === 'walker' || kind === 'boss' || kind === 'brute') {
    const h: Paint = kind === 'walker' ? { c: 0xf5f7f8, r: 0.4 } : { c: 0xffc21a, r: 0.4 };
    put('head', h, new THREE.SphereGeometry(0.136, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.95, 1.14), 0, 1.695, 0);
    put('head', h, C(0.158, 0.152, 0.014, 18), 0, 1.697, -0.012);
  }
  if (kind === 'runner') put('head', { c: 0x5a262c, r: 0.95 }, S(0.128, 1, 1.05, 1.02), 0, 1.68, 0.03);
  if (kind === 'spitter') {
    put('chest', { c: 0xa8d83a, r: 0.2, glow: 0.7, night: 1.2 }, S(0.12, 1.15, 0.9, 1), 0, 1.47, -0.09);
    put('chest', { c: 0x9ac83a, r: 0.25, glow: 0.45, night: 0.9 }, S(0.15, 1, 1.1, 0.8), 0, 1.2, -0.09);
  }
  if (kind === 'bomber') {
    for (const x of [-0.1, 0.1]) {
      put('chest', { c: 0xc23a1c, r: 0.45, m: 0.3 }, C(0.085, 0.085, 0.42, 16), x, 1.28, 0.19);
      put('chest', { c: 0xff7a1c, glow: 3.5 }, C(0.087, 0.087, 0.03, 16), x, 1.36, 0.19);
    }
  }
  if (kind === 'boss') {
    put('chest', { c: 0xff4b1f, glow: 2.6 }, S(0.075), 0, 1.31, -0.15);
    put('chest', { c: 0x4a525a, r: 0.4, m: 0.7 }, B(0.3, 0.5, 0.14, 0.03), 0, 1.33, 0.2);
    for (const s of [-1, 1]) put('chest', { c: 0xffd98a, glow: 5 }, C(0.045, 0.045, 0.06, 14), s * 0.17, 1.6, 0.14, Math.PI / 2);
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
  else undead(put, look);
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
  const m = buildWeapon(id, defaultAttachments(id));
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

let mat: THREE.MeshStandardMaterial | null = null;
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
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
  private gun: THREE.Mesh | null = null;
  private gunId: WeaponId | null = null;
  private held: HeldWeapon | null = null;
  private phase = Math.random() * 6;
  private k = { run: 0, sprint: 0, slide: 0, dive: 0, down: 0, crouch: 0, wall: 0, air: 0, ads: 0, crawl: 0 };
  private hipYaw = 0;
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
    mat ??= paintMaterial();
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
    to('crouch', a.height < 1.4 && a.stance === 'stand');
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
    const ph = this.phase * back;
    const run = k.run * (1 - k.slide) * (1 - k.dive) * (1 - k.down) * (1 - k.air * 0.7) * (1 - k.crawl);
    const low = Math.max(k.slide, k.crouch, k.down * 0.9);
    const amp = Math.min(1, run) * (0.62 + k.sprint * 0.28);
    const sl = Math.sin(ph);
    const sr = Math.sin(ph + Math.PI);
    const hop = Math.abs(Math.cos(ph)) * 0.045 * run;
    b.hips.position.set(0, 0.94 - 0.42 * low - 0.03 * run + hop + 0.001, 0);
    b.hips.rotation.set(-0.06 - 0.16 * k.sprint * run + k.slide * 0.5, this.hipYaw, k.wall * 0.35, 'YXZ');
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
    if (this.gunId !== a.weapon) {
      this.gunId = a.weapon;
      this.held = heldWeapon(a.weapon);
      if (this.gun) b.chest.remove(this.gun);
      this.gun = new THREE.Mesh(this.held.geo, mat!);
      this.gun.castShadow = true;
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
        this.k.down * 0.4,
      -this.hipYaw + Math.sin(ph) * 0.1 * run,
      -this.k.wall * 0.25,
      'YXZ'
    );
    b.head.rotation.set(pitch * 0.4 + lie * 0.55 + this.k.slide * 0.1, 0, 0);
    const g = this.gun!;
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
    q1.setFromUnitVectors(DOWN, v1.copy(elbow).normalize());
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
    b.armL.rotation.set(-0.5 - e * 1.4, 0, -e * 1.1);
    b.armR.rotation.set(-0.2 - e * 1.1, 0, e * 1.2);
    b.foreL.rotation.set(0.5, 0, 0);
    b.foreR.rotation.set(0.4, 0, 0);
    b.thighL.rotation.x = e * 0.7;
    b.shinL.rotation.x = -e * 1.1;
    b.thighR.rotation.x = -e * 0.2;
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
