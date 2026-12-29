import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/Rng';
import type { WeaponId } from '../core/types';
import { HIT_AT, paintOf, type Actor, type Trait } from '../sim/Actor';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { spellMaterial, type Spell } from './spells';
import { heldKey, heldKnife, heldMesh, heldWeapon, type HeldWeapon } from './Held';
import { clothes } from './people/dress';
import { GEAR, type GearId } from './people/gear';
import { BONES, FRAME, HEAVY, NIGHT, PEOPLE, SPREAD, Y, type Bone, type Look } from './people/parts';
import type { Level } from './people/sculpt';
import { bodyFor, order } from './people/wardrobe';

export type { Look } from './people/parts';
export { heldKnife, heldMesh } from './Held';

/** Room every figure fits into, whatever it does. three.js would measure it point by point, which takes 12 ms for each new one. */
const SIZE = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 2.2);

const PARENT: Record<Bone, Bone | null> = {
  hips: null,
  chest: 'hips',
  head: 'chest',
  armL: 'chest',
  foreL: 'armL',
  handL: 'foreL',
  armR: 'chest',
  foreR: 'armR',
  handR: 'foreR',
  thighL: 'hips',
  shinL: 'thighL',
  footL: 'shinL',
  thighR: 'hips',
  shinR: 'thighR',
  footR: 'shinR',
};
/** Rest position of each joint in body space with the arms hanging, feet at 0, facing -z. */
function rest(b: Bone, look: Look): [number, number, number] {
  const { shoulder, hip } = FRAME[look];
  const s = b.endsWith('L') ? -1 : 1;
  switch (b) {
    case 'hips':
      return [0, Y.hips, 0];
    case 'chest':
      return [0, Y.chest, 0];
    case 'head':
      return [0, Y.head, 0.012];
    case 'armL':
    case 'armR':
      return [s * shoulder, Y.shoulder, 0];
    case 'foreL':
    case 'foreR':
      return [s * shoulder, Y.elbow, 0];
    case 'handL':
    case 'handR':
      return [s * shoulder, Y.wrist, 0];
    case 'thighL':
    case 'thighR':
      return [s * hip, Y.thigh, 0];
    case 'shinL':
    case 'shinR':
      return [s * hip, Y.knee, 0];
    default:
      return [s * hip, Y.ankle, 0.018];
  }
}
const UPPER = Y.shoulder - Y.elbow;
const FORE = Y.elbow - Y.wrist;
const THIGH = Y.thigh - Y.knee;
const SHIN = Y.knee - Y.ankle;
/** The leg swings back a little faster than the ground, because it does so evenly only for a moment. */
const GRIP_PACE = 1.15;
/** Middle of the closed hand, seen from the wrist. The left hand mirrors it. */
const GRIP = new THREE.Vector3(-0.022, -0.065, 0);
/** Heads a touch larger than life read better from afar. */
const HEAD = 1.07;

/** Bodies and guns that can turn up later in a match are made while it loads. */
export async function prepareFighters(night: boolean, fine: boolean): Promise<void> {
  for (const id of Object.keys(WEAPON_DEFS) as WeaponId[]) heldWeapon(id);
  if (!night) return order(PEOPLE, fine);
  await order([...PEOPLE, ...NIGHT, ...GEAR], false);
  if (!fine) return;
  // Only walkers come at first. The finest bodies of the others follow in the background, until then the next best stand in
  await order([...PEOPLE, 'walker'], true);
  void order([...NIGHT, ...GEAR], true);
}
export const isZombie = (l: Look): boolean => (NIGHT as Look[]).includes(l);

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();
const q4 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const DOWN = new THREE.Vector3(0, -1, 0);
const UP = new THREE.Vector3(0, 1, 0);
/** How a closed hand sits on a pistol grip: thumb up, knuckles forward. */
const ON_GRIP = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0))
);
/** The left hand carries the handguard from below: palm up, knuckles to the right and a little forward. */
const UNDER = new THREE.Quaternion()
  .setFromEuler(new THREE.Euler(0, 0.42, 0.5, 'YXZ'))
  .multiply(
    new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1))
    )
  );
const BACK = new THREE.Quaternion();
const TWIST = new THREE.Quaternion();
const inverses = new Map<Look, THREE.Matrix4[]>();

/** Poses that only the horde knows. */
const TRICKS = { scream: 0, duck: 0, leap: 0, aim: 0, charge: 0, stun: 0, call: 0, grasp: 0 };

/** One turn of the hand from the magazine to the belt and back, in seconds. */
const LOAD = 1.7;
/** Body of one actor. All motion comes from its state, nothing is recorded. */
export class Fighter {
  public readonly root = new THREE.Group();
  public readonly mesh: THREE.SkinnedMesh;
  private body = new THREE.Group();
  private bones = {} as Record<Bone, THREE.Bone>;
  private gun: THREE.Object3D | null = null;
  private gunId: string | null = null;
  private held: HeldWeapon | null = null;
  private phase = Math.random() * 6;
  /** How far the legs swing. */
  private step = 0;
  /** -1 while going backwards. */
  private way = 1;
  private k = {
    run: 0,
    sprint: 0,
    slide: 0,
    dive: 0,
    down: 0,
    crouch: 0,
    wall: 0,
    air: 0,
    ads: 0,
    crawl: 0,
    slam: 0,
    fuse: 0,
    rise: 0,
    ...TRICKS,
    relax: 0,
    reload: 0,
  };
  private hipYaw = 0;
  private lean = 0;
  private land = 0;
  private sink = 0;
  /** Pose at the moment of death, which the fall starts from. */
  private last = new Map<THREE.Bone, THREE.Quaternion>();
  private lastY = 0;
  private fallV = 0;
  private lastYaw = 0;
  private recoil = 0;
  private flinch = 0;
  public dead = -1;
  private fallDir = new THREE.Vector3();
  private zombie: boolean;
  private seed = Math.random();
  private level: Level = 1;
  /** What an elite wears: moves with the same bones. */
  private worn: { id: GearId; mesh: THREE.SkinnedMesh }[] = [];
  /** Riot shield in its three layers, or the rubble of the thrower. */
  private carried: THREE.Mesh[] = [];
  private carry: THREE.Group | null = null;
  private warded = false;
  public spell: Spell | null = null;
  private bash = 0;

  constructor(
    public look: Look,
    public team: number,
    private tone = 0,
    public readonly traits: readonly Trait[] = []
  ) {
    const list: THREE.Bone[] = [];
    for (const n of BONES) {
      const b = new THREE.Bone();
      const at = rest(n, look);
      const p = PARENT[n];
      if (p) {
        const q = rest(p, look);
        b.position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]);
        this.bones[p].add(b);
      } else b.position.set(...at);
      this.bones[n] = b;
      list.push(b);
    }
    this.mesh = new THREE.SkinnedMesh(bodyFor(look, 1), clothes(look, team, tone, traits[0]));
    this.mesh.add(this.bones.hips);
    // The net was made with the arms spread, so it is tied to the bones in that pose
    let inv = inverses.get(look);
    if (!inv) {
      this.bones.armL.rotation.z = -SPREAD;
      this.bones.armR.rotation.z = SPREAD;
      this.mesh.updateMatrixWorld(true);
      inv = list.map((b) => b.matrixWorld.clone().invert());
      inverses.set(look, inv);
      this.bones.armL.rotation.z = this.bones.armR.rotation.z = 0;
    }
    this.mesh.bind(new THREE.Skeleton(list, inv), new THREE.Matrix4());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.boundingSphere = SIZE;
    this.bones.head.scale.setScalar(HEAD);
    this.body.add(this.mesh);
    this.root.add(this.body);
    this.zombie = isZombie(look);
    for (const t of traits) {
      if (t === 'burning') continue;
      const id: GearId = HEAVY.has(look) ? `${t}+` : t;
      const mesh = new THREE.SkinnedMesh(bodyFor(id, 1), clothes(id, 0, 0));
      mesh.bind(this.mesh.skeleton, this.mesh.bindMatrix);
      mesh.frustumCulled = false;
      mesh.boundingSphere = SIZE;
      mesh.receiveShadow = true;
      this.mesh.add(mesh);
      this.worn.push({ id, mesh });
    }
    if (look === 'shield' || look === 'thrower') {
      this.carry = new THREE.Group();
      this.carried = (look === 'shield' ? (['door', 'planks', 'plate'] as const) : (['rubble'] as const)).map((id) => {
        const m = new THREE.Mesh(bodyFor(id, 1), clothes(id, 0, 0));
        m.castShadow = m.receiveShadow = true;
        return m;
      });
      this.carry.add(...this.carried);
      this.carry.visible = look === 'shield';
      this.body.add(this.carry);
    }
  }
  /** Somebody else protects it: blue light runs around its edges. */
  ward(on: boolean): void {
    if (on === this.warded) return;
    this.warded = on;
    this.dress();
  }
  /** Glass or light in place of the clothes, null brings them back. */
  enchant(s: Spell | null): void {
    if (s === this.spell) return;
    this.spell = s;
    this.dress();
    for (const w of this.worn) w.mesh.material = s ? spellMaterial(s) : clothes(w.id, 0, 0);
  }
  private dress(): void {
    this.mesh.material = this.spell ? spellMaterial(this.spell) : clothes(this.look, this.team, this.tone, this.traits[0], this.warded);
  }
  setTeam(team: number): void {
    if (team === this.team) return;
    this.team = team;
    this.dress();
  }
  /** Finer up close, coarser far away. */
  detail(level: Level): void {
    if (level === this.level) return;
    this.level = level;
    this.mesh.geometry = bodyFor(this.look, level);
    for (const w of this.worn) w.mesh.geometry = bodyFor(w.id, level);
  }
  fire(): void {
    this.recoil = 1;
  }
  hit(): void {
    this.flinch = 1;
  }
  die(dir: THREE.Vector3): void {
    this.dead = 0;
    if (this.carry) this.carry.visible = false;
    this.fallDir.copy(dir);
    for (const n of BONES) this.last.set(this.bones[n], this.bones[n].quaternion.clone());
    this.lastY = this.bones.hips.position.y;
  }
  revive(): void {
    this.dead = -1;
    this.body.position.set(0, 0, 0);
    this.body.quaternion.identity();
    for (const n of BONES) this.bones[n].scale.setScalar(n === 'head' ? HEAD : 1);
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
    // Glass keeps the pose it was caught in
    if (this.spell === 'ice') return;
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
    to('slam', a.doing === 'slam' || a.doing === 'throw', 16);
    to('fuse', a.doing === 'fuse', 14);
    to('rise', a.doing === 'rise', a.doing === 'rise' ? 60 : 7);
    if (this.zombie) {
      to('scream', a.doing === 'scream', 9);
      to('duck', a.doing === 'crouch', 11);
      to('leap', a.doing === 'leap', 16);
      to('aim', a.doing === 'aim', 8);
      to('charge', a.doing === 'charge', 14);
      to('stun', a.doing === 'stun', 9);
      to('call', a.doing === 'call', 7);
      to('grasp', a.doing === 'grasp', 9);
      this.gear(a, dt);
    }
    k.run = damp(k.run, clamp(speed / 5, 0, 1.5), 10, dt);
    // Legs follow the direction of travel, the upper body keeps aiming
    let turn = 0;
    if (speed > 0.6) {
      const move = Math.atan2(-a.vx, -a.vz);
      turn = wrapAngle(move - a.yaw);
      // Backwards the legs run the other way round, and do not change their mind at every little turn
      this.way = Math.abs(turn) > (this.way < 0 ? 1.75 : 2.05) ? -1 : 1;
      if (this.way < 0) turn = wrapAngle(turn + Math.PI);
    }
    this.hipYaw = damp(this.hipYaw, clamp(turn, -1.2, 1.2), 10, dt);
    // The faster, the longer the steps. Their rhythm follows from that, so that the foot on the ground stays where it is
    const pace = speed / a.size;
    const reachOut = clamp(0.3 + pace * 0.085, 0, 0.84);
    this.step = damp(this.step, pace > 0.2 ? reachOut : 0, 10, dt);
    if (pace > 0.2) this.phase += (this.way * dt * pace * GRIP_PACE) / (reachOut * (THIGH + SHIN));
    // Lean into turns and to the side of travel, and sink in after a landing
    const spin = dt > 0 ? clamp(wrapAngle(a.yaw - this.lastYaw) / dt, -6, 6) : 0;
    this.lastYaw = a.yaw;
    const side = a.vx * Math.cos(a.yaw) - a.vz * Math.sin(a.yaw);
    this.lean = damp(this.lean, clamp(spin * speed * 0.008 - side * 0.022, -0.26, 0.26), 8, dt);
    if (a.grounded && this.fallV < -3) this.land = clamp(-this.fallV / 12, 0.25, 1);
    this.fallV = a.grounded ? 0 : a.vy;
    this.land = damp(this.land, 0, 7, dt);
    // The knees give way quickly, but not between two pictures
    this.sink = damp(this.sink, this.land, 26, dt);
    const ph = this.phase;
    const free = (1 - k.slide) * (1 - k.dive) * (1 - k.down) * (1 - k.air * 0.75) * (1 - k.crawl);
    const run = k.run * free;
    const low = Math.max(
      k.slide,
      k.crouch,
      k.down * 0.9,
      this.sink * 0.5,
      k.slam * this.blow(a) * 0.55,
      k.fuse * 0.25,
      k.duck * 0.92,
      k.aim * 0.5,
      k.stun * 0.22,
      k.scream * 0.16
    );
    const stride = Math.min(1, run);
    const amp = this.step * free;
    const still = 1 - stride;
    const t = performance.now() * 0.001 + this.seed * 20;
    const tilt = -0.05 - 0.22 * k.sprint * run + k.slide * 0.5;
    const flat = 1 - Math.max(k.air, k.slide, k.dive, k.crawl);
    let reach = 0;
    for (const s of ['L', 'R'] as const) {
      const left = s === 'L';
      const p = left ? ph : ph + Math.PI;
      const swing = Math.sin(p);
      // The leg comes forward bent and reaches the ground almost straight
      const lift = Math.max(0, Math.cos(p));
      const thigh =
        amp * (swing + 0.34) +
        lift * 0.25 * amp +
        low * (left ? 1.12 : 1.12 - k.slide * 0.75) +
        k.air * (left ? 0.75 : 0.12) +
        still * (left ? 0.17 : -0.02);
      const knee =
        lift * lift * 1.75 * amp +
        Math.max(0, -swing) * 0.28 * amp +
        stride * 0.2 +
        low * (left ? 1.75 - k.slide * 1.5 : 1.75) +
        k.air * (left ? 1.15 : 0.5) +
        still * (left ? 0.27 : 0.1);
      b[`thigh${s}`].rotation.set(thigh, still * (left ? 0.16 : -0.2), (left ? -1 : 1) * (0.03 + still * 0.05 + low * 0.1 * (1 - k.slide)));
      b[`shin${s}`].rotation.x = -knee;
      // Sole flat on the ground, heel first in front, pushing off behind
      const push = Math.max(0, -swing) * (1 - lift) * 0.55 * amp;
      b[`foot${s}`].rotation.x =
        flat * (knee - thigh - tilt * 0.5 - push + lift * 0.1 - push * 0.4 + Math.max(0, swing) * 0.22 * amp) - (1 - flat) * 0.55;
      reach = Math.max(reach, Math.cos(thigh + tilt) * THIGH + Math.cos(thigh + tilt - knee) * SHIN + push * 0.1);
    }
    // The body rides on the leg that stands; at a sprint it leaves the ground for a moment, when the legs are furthest apart
    const ride = reach + Y.ankle + (Y.hips - Y.thigh) + (1 - Math.abs(Math.cos(ph))) * 0.07 * k.sprint * run;
    b.hips.position.set(
      0,
      lerp(ride + k.slide * 0.1, 0.94 - 0.3 * low, Math.max(k.air, k.dive, k.crawl)) - still * 0.004 * (1 + Math.sin(t * 1.9)),
      0
    );
    b.hips.rotation.set(
      tilt,
      this.hipYaw + Math.sin(ph) * 0.17 * run,
      k.wall * 0.35 + this.lean + Math.cos(ph) * 0.055 * run + still * flat * Math.sin(t * 0.55) * 0.018,
      'YXZ'
    );

    const lie = Math.max(k.dive, k.crawl);
    this.body.rotation.x = -lie * 1.47;
    this.body.position.y = lie * (0.2 + k.dive * 0.06);
    this.body.position.z = lie * 0.55;

    if (this.zombie) this.shamble(a, ph, run);
    else this.aim(a, ph, run, lie, dt);
  }

  /** How far the arms are pulled back before a hit lands, 0 to 1. They whip down in a tenth of a second. */
  private windup(a: Actor): number {
    if (a.attackT <= 0) return 0;
    const left = a.attackT - HIT_AT;
    if (left < 0) return Math.max(0, 1 + left / 0.1);
    const u = clamp(1 - left / (a.doing === 'slam' || a.doing === 'throw' ? 0.95 : 0.42), 0, 1);
    return u * u * (3 - 2 * u);
  }
  /** The hit itself and the way back from it, 0 to 1. */
  private blow(a: Actor): number {
    const since = HIT_AT - a.attackT;
    if (a.attackT <= 0 || since < 0) return 0;
    return Math.min(1, since / 0.09) * clamp(1 - (since - 0.14) / 0.22, 0, 1);
  }

  private shamble(a: Actor, ph: number, run: number): void {
    const b = this.bones;
    const { slam, fuse, rise, crawl, sprint, scream, duck, leap, aim, charge, stun, call, grasp } = this.k;
    const t = performance.now() * 0.001 + this.seed * 20;
    // Only blows of the arm, everything else has a pose of its own
    const arm = a.doing === 'swing' || a.doing === 'slam' || a.doing === 'throw' || a.doing === 'board' || !a.doing;
    const up = arm ? this.windup(a) : 0;
    const blow = arm ? this.blow(a) : 0;
    const one = 1 - slam;
    const wob = Math.sin(t * 1.7) * (0.07 + stun * 0.2) + fuse * Math.sin(t * 47) * 0.05 + scream * Math.sin(t * 61) * 0.025;
    b.chest.rotation.set(
      -0.4 -
        sprint * 0.12 +
        this.flinch * 0.45 +
        up * lerp(0.32, 0.75, slam) -
        blow * lerp(0.35, 0.75, slam) +
        crawl * 0.7 -
        fuse * 0.3 +
        rise * 0.3 +
        scream * 0.62 -
        duck * 0.5 -
        leap * 0.25 -
        aim * 0.42 -
        charge * 0.5 +
        stun * 0.22 +
        call * 0.5 -
        grasp * 0.3,
      -this.hipYaw + Math.sin(ph) * 0.12 * run + (up - blow) * -0.3 * one,
      wob,
      'YXZ'
    );
    b.head.rotation.set(
      0.36 +
        Math.sin(t * 2.3) * 0.06 +
        crawl * 0.6 -
        up * 0.2 +
        blow * 0.2 +
        fuse * 0.5 +
        scream * 0.3 +
        duck * 0.75 +
        leap * 0.2 +
        aim * 0.05 -
        charge * 0.3 -
        stun * (0.75 + Math.sin(t * 2.6) * 0.18) +
        call * 0.2 +
        grasp * 0.25,
      Math.sin(t * 0.9) * 0.16 * (1 - fuse) * (1 - aim) + stun * Math.sin(t * 2.6) * 0.5,
      (this.seed - 0.5) * 0.7 + wob,
      'YXZ'
    );
    // Some reach out, some let their arms hang. The right arm strikes, a slam takes both
    const reach = 0.65 + this.seed * 0.5 + sprint * 0.2 + Math.sin(t * 1.3) * 0.14;
    const pull = crawl * Math.sin(t * 5) * 0.6;
    const wide = HEAVY.has(this.look) ? 0.05 : 0.14;
    // Reaching forward gives way to whatever else the arms are for
    const busy = Math.max(scream, duck, aim, charge, stun, call, grasp);
    const calm = 1 - busy;
    const shiver = Math.sin(t * 38) * 0.05 * (scream + call + grasp);
    const pose =
      scream * -0.55 +
      duck * -1.05 +
      leap * 1.5 +
      aim * -0.75 +
      charge * -0.95 +
      stun * (0.1 + Math.sin(t * 1.9) * 0.1) +
      call * 2.5 +
      grasp * 1.35 +
      shiver;
    const spread = scream * 0.75 + duck * 0.35 + aim * 0.5 + charge * 0.3 + call * 0.55 + grasp * 0.15;
    const climb = rise * (1.5 + Math.sin(t * 9) * 0.45);
    const clutch = fuse * 0.25;
    b.armL.rotation.set(
      reach * calm + pose + pull + crawl * 1.75 + up * lerp(0.35, 2.3, slam) + blow * lerp(0.5, 0.35, slam) + climb + clutch,
      0.1 - fuse * 0.5,
      wide - spread,
      'XYZ'
    );
    b.armR.rotation.set(
      reach * calm * (0.7 + this.seed * 0.3) +
        pose -
        pull +
        crawl * 1.75 +
        up * lerp(1.7, 2.4, slam) +
        blow * lerp(0.45, 0.45, slam) +
        rise * (1.5 - Math.sin(t * 9) * 0.45) +
        clutch,
      -0.1 + fuse * 0.5,
      -wide + spread,
      'XYZ'
    );
    // Palms down, fingers hanging, a jerk now and then
    const jerk = Math.max(0, Math.sin(t * 2.7) - 0.86) * 2.2;
    b.foreL.rotation.set(0.35 + Math.sin(t * 2.1) * 0.12 + jerk + fuse * 1.2 + up * slam * 0.35 - blow * 0.25, -0.6, 0, 'XYZ');
    b.foreR.rotation.set(0.55 + jerk * 0.6 + fuse * 1.1 + up * lerp(0.6, 0.2, slam) - blow * 0.45, 0.6, 0, 'XYZ');
    const open = Math.max(up, blow);
    b.handL.rotation.set(0, -0.6, 0.5 - open * 0.5 * slam + Math.sin(t * 1.9) * 0.15, 'YXZ');
    b.handR.rotation.set(0, 0.6, -0.5 + open * 0.5 - Math.sin(t * 2.2) * 0.15, 'YXZ');
    if (this.look === 'shield' && this.carry?.visible) this.brace();
  }

  /** Shield in front, rubble overhead, plates that are shot off. */
  private gear(a: Actor, dt: number): void {
    for (const w of this.worn) {
      w.mesh.castShadow = this.mesh.castShadow;
      if (w.id.startsWith('armoured')) w.mesh.visible = a.plate > 0;
    }
    const c = this.carry;
    if (!c) return;
    const t = performance.now() * 0.001 + this.seed * 20;
    if (this.look === 'thrower') {
      const up = a.doing === 'throw' ? this.windup(a) : 0;
      c.visible = a.doing === 'throw' && a.attackT > HIT_AT && up > 0.02;
      // Torn out of the floor, then over the head
      c.position.set(0, lerp(0.35, 2.12, up), lerp(-0.72, -0.1, up));
      c.rotation.set(up * 2.4, this.seed * 6, 0.4);
      c.scale.setScalar(0.9);
      return;
    }
    c.visible = a.guard > 0;
    if (!c.visible) return;
    this.carried[2].visible = a.guard > 0.7;
    this.carried[1].visible = a.guard > 0.36;
    this.bash = damp(this.bash, a.doing === 'swing' ? this.blow(a) - this.windup(a) * 0.5 : 0, 22, dt);
    const open = this.k.stun;
    const low = this.k.rise;
    const walk = Math.sin(this.phase * 2) * 0.018 * Math.min(1, this.k.run * 2);
    c.position.set(
      lerp(-0.05, -0.5, open),
      1.02 + walk - open * 0.25 - low * 0.2,
      lerp(-0.5, -0.24, open) - this.bash * 0.3 + this.flinch * 0.09
    );
    c.rotation.set(
      0.05 + this.flinch * 0.12 + this.bash * 0.1,
      open * 1.15 + Math.sin(t * 1.1) * 0.03,
      open * 0.5 + Math.sin(t * 0.8) * 0.025,
      'YXZ'
    );
  }
  /** Seconds since a reload began. */
  private loadT = 0;
  /** Both hands go to the back of the shield. */
  private brace(): void {
    const b = this.bones;
    const c = this.carry!;
    b.hips.updateMatrix();
    b.chest.updateMatrix();
    c.updateMatrix();
    m1.multiplyMatrices(b.hips.matrix, b.chest.matrix).invert().multiply(c.matrix);
    this.reach('L', v1.set(-0.2, 0.06, 0.17).applyMatrix4(m1), null, 0);
    if (this.k.stun < 0.5) this.reach('R', v1.set(0.22, -0.02, 0.21).applyMatrix4(m1), null, 0);
  }

  private aim(a: Actor, ph: number, run: number, lie: number, dt: number): void {
    const b = this.bones;
    const skin = paintOf(a);
    const id = a.blade ? 'blade' : `${heldKey(a.weapon, a.bow)}.${skin}`;
    if (this.gunId !== id) {
      this.gunId = id;
      this.held = heldWeapon(a.weapon, a.bow);
      if (this.gun) b.chest.remove(this.gun);
      this.gun = a.blade ? heldKnife() : heldMesh(a.weapon, a.bow, skin);
      b.chest.add(this.gun);
      if (this.spell === 'ghost' && this.gun instanceof THREE.Mesh) this.gun.material = spellMaterial('ghost');
    }
    const pitch = clamp(a.pitch, -1.2, 1.2) * (1 - lie);
    const t = performance.now() * 0.001 + this.seed * 20;
    const breath = Math.sin(t * 1.9) * (1 - Math.min(1, run));
    // The gun comes up at once when there is something to shoot at, and goes down again slowly
    const rest = a.sinceShot > 0.35 ? 1 : 0;
    this.k.relax = damp(this.k.relax, rest, rest ? 8 : 26, dt);
    this.k.reload = damp(this.k.reload, a.reloading ? 1 : 0, 12, dt);
    const { reload: busy } = this.k;
    this.loadT = a.reloading ? this.loadT + dt : 0;
    const relax = this.k.sprint * (1 - this.k.ads) * this.k.relax * (1 - lie);
    b.chest.rotation.set(
      pitch * 0.55 -
        0.05 +
        breath * 0.008 -
        this.k.sprint * 0.12 +
        this.flinch * 0.22 +
        this.recoil * 0.05 +
        lie * 0.6 -
        this.k.slide * 0.25 +
        this.k.down * 0.4 -
        this.sink * 0.3,
      -this.hipYaw - Math.sin(ph) * (0.3 + this.k.sprint * 0.12) * run,
      -this.k.wall * 0.25 - this.lean * 0.4 - Math.cos(ph) * 0.05 * run,
      'YXZ'
    );
    // The cheek goes down to the stock; at rest the eyes wander a little
    const calm = (1 - Math.min(1, run)) * (1 - this.k.ads) * (a.sinceShot > 2 ? 1 : 0);
    b.head.rotation.set(
      pitch * 0.4 + lie * 0.55 + this.k.slide * 0.1 + this.k.sprint * 0.12 * run - busy * 0.3 - this.k.ads * 0.1 - breath * 0.01,
      Math.sin(ph) * 0.12 * run + Math.sin(t * 0.47) * Math.sin(t * 0.21) * 0.22 * calm,
      -this.lean * 0.6 - this.k.ads * 0.12,
      'YXZ'
    );
    const g = this.gun!;
    if (a.blade) {
      // Low guard, the blade forward and up; the free hand stays in front of the chest
      const cut = clamp(this.recoil, 0, 1);
      g.position.set(0.2 - cut * 0.18, 0.1 + cut * 0.16, -0.32 - cut * 0.2 + relax * 0.12);
      g.rotation.set(pitch * 0.45 + 0.75 - cut * 0.6, 0.2 + cut * 0.6, -0.2, 'YXZ');
      // Running, both arms swing against each other
      const swing = Math.sin(ph) * Math.min(1, run) * (1 - cut);
      g.position.z += swing * 0.13;
      g.position.y -= Math.abs(swing) * 0.03;
      this.reach('R', v1.copy(g.position), q3.setFromEuler(g.rotation), 0.8);
      this.reach('L', v1.set(-0.17, 0.12 - relax * 0.1 - swing * 0.05, -0.25 + relax * 0.1 - swing * 0.16), null, 0);
      return;
    }
    const p = this.held!.pistol;
    // The gun leans over and takes the push of the new magazine
    const step = (this.loadT / LOAD) % 1;
    const reload = busy * (0.13 - Math.sin(clamp((step - 0.66) / 0.12, 0, 1) * Math.PI) * 0.06);
    const wide = FRAME[this.look].shoulder;
    // Weapon in chest space: stock in the shoulder when aiming, across the body when sprinting
    g.position.set(
      lerp(p ? 0.04 : wide * 0.62, 0.05, relax),
      lerp((p ? 0.33 : 0.29) + this.k.ads * (p ? 0.11 : 0.115) + breath * 0.004, 0.09, relax) - reload * 0.4,
      lerp(p ? -0.47 : -0.24, -0.29, relax) + this.recoil * 0.05
    );
    g.rotation.set(pitch * 0.45 + this.recoil * 0.06 - relax * 0.3 + reload + lie * 0.72, relax * 0.95, relax * 0.25 + reload, 'YXZ');
    g.updateMatrix();
    v1.set(0, -0.055, 0.03).applyMatrix4(g.matrix);
    this.reach('R', v1, q3.copy(g.quaternion).multiply(ON_GRIP), 0.85);
    if (p) v1.set(-0.03, -0.07, 0.015).applyMatrix4(g.matrix);
    else v1.copy(this.held!.fore).applyMatrix4(g.matrix);
    let hold = p ? 0.75 : 0.85;
    if (busy > 0.01) {
      // To the magazine, down to the belt for a new one, back up and in
      const ease = (from: number, to: number) => {
        const k = clamp((step - from) / (to - from), 0, 1);
        return k * k * (3 - 2 * k);
      };
      const well = busy * ease(0, 0.16) * (1 - ease(0.8, 0.98));
      const belt = ease(0.22, 0.42) * (1 - ease(0.48, 0.68));
      v2.set(p ? 0 : -0.01, p ? -0.13 : -0.14, p ? 0.02 : -0.09).applyMatrix4(g.matrix);
      v2.lerp(v3.set(-0.17, -0.2, -0.13), belt);
      v1.lerp(v2, well);
      hold *= 1 - well * 0.9;
    }
    this.reach('L', v1, q3.copy(g.quaternion).multiply(p ? ON_GRIP : UNDER), hold);
  }

  /**
   * Shoulder and elbow bring the hand to a point in chest space. `turn` is how the hand should lie there and
   * `firm` how much of that the wrist gives in to; half of the turning happens in the forearm, as in life.
   */
  private reach(side: 'L' | 'R', target: THREE.Vector3, turn: THREE.Quaternion | null, firm: number): void {
    const up = this.bones[`arm${side}`];
    const lo = this.bones[`fore${side}`];
    const hand = this.bones[`hand${side}`];
    const grip = v4.copy(GRIP);
    if (side === 'L') grip.x = -grip.x;
    if (turn) target.sub(grip.applyQuaternion(turn));
    else target.y -= grip.y;
    const d = v2.copy(target).sub(up.position);
    const len = clamp(d.length(), 0.14, UPPER + FORE - 0.008);
    d.normalize();
    const cosA = clamp((UPPER * UPPER + len * len - FORE * FORE) / (2 * UPPER * len), -1, 1);
    // Elbows point down and out
    const pole = v3.set(side === 'L' ? -0.6 : 0.8, -1, 0.15);
    pole.addScaledVector(d, -pole.dot(d)).normalize();
    const elbow = pole.multiplyScalar(Math.sin(Math.acos(cosA)) * UPPER).addScaledVector(d, cosA * UPPER);
    const down = d.multiplyScalar(len).sub(elbow).normalize();
    q1.setFromUnitVectors(DOWN, v4.copy(elbow).normalize());
    up.quaternion.copy(q1);
    q2.setFromUnitVectors(DOWN, down);
    if (turn) {
      // A hand on a grip is turned far. Measured from the middle of that range there is only one way round, otherwise it flips
      const usual = side === 'R' ? 2.3 : 1;
      q4.copy(q2).multiply(TWIST.setFromAxisAngle(UP, usual)).slerp(turn, firm);
      const bend = q4.premultiply(BACK.copy(q2).invert());
      const twist = clamp(wrapAngle(2 * Math.atan2(bend.y, bend.w) - usual) + usual, -1.6, 1.6) * 0.5;
      q2.multiply(TWIST.setFromAxisAngle(UP, twist));
      hand.quaternion.copy(TWIST.invert()).multiply(bend);
    } else hand.quaternion.identity();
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
    b.thighR.rotation.x = e * 0.12 + buckle * 0.6;
    b.shinR.rotation.x = -e * 0.2 - buckle * 0.9;
    b.chest.rotation.x = -buckle * 0.35;
    b.head.rotation.x = e * 0.5;
    b.footL.rotation.x = b.footR.rotation.x = -0.5 * e;
    b.handL.rotation.x = b.handR.rotation.x = 0.3 * e;
    if (this.gun) {
      // The gun ends up flat on the body
      this.gun.rotation.set(lerp(this.gun.rotation.x, -1.5, e), this.gun.rotation.y, e * 0.5, 'YXZ');
      this.gun.position.set(lerp(this.gun.position.x, 0.08, e), 0.2 - e * 0.12, lerp(this.gun.position.z, -0.19, e));
    }
    const from = clamp(this.dead / 0.12, 0, 1);
    if (from >= 1) return;
    for (const [bone, q] of this.last) bone.quaternion.copy(q1.copy(q).slerp(bone.quaternion, from));
    b.hips.position.y = lerp(this.lastY, b.hips.position.y, from);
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
