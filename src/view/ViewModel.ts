import * as THREE from 'three';
import { clamp, lerp } from '../core/Rng';
import type { Stance, ThrowId } from '../core/types';
import type { ReloadStage, WeaponSlot, WeaponSystem } from '../weapons/WeaponSystem';
import { lens } from './Lens';
import { buildArm, buildItem, dress, WRIST, wristLeft } from './Arms';
import { follow, limb, type Limb } from './Reach';
import { inspectGun, LOOK_CUES, lookTime } from './inspect';
import { ease, seg, turnAt } from './moves';
import { BOW_AIM, BOW_HIP, BOW_TILT, bowArms, bowParts, wheelRate } from './bowHands';
import { heldKey } from './Held';
import { shine } from './Cell';
import { spinRate, wonderKind, wonderParts, wonderReload } from './wonderHands';
import { tierLook } from './guns/forge';
import { KnifeHand } from './KnifeHand';
import { buildWeapon, disposeModel, eyeRelief, type WeaponModel } from './WeaponModel';

/** The gun has its own, narrower lens, so it looks the same with every field of view. */
const LENS = Math.tan((54 * Math.PI) / 360);
const HIP = new THREE.Vector3(0.125, -0.135, -0.36);
const HIP_PISTOL = new THREE.Vector3(0.1, -0.13, -0.44);

/** Damped spring in small steps, so it stays calm at low frame rates. */
class Spring {
  x = 0;
  v = 0;
  to(target: number, stiff: number, damping: number, dt: number): number {
    const n = Math.min(8, Math.ceil(dt * 160));
    const h = Math.min(dt, 0.05) / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      this.v += ((target - this.x) * stiff - this.v * damping) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

interface Built {
  m: WeaponModel;
  left: Limb;
  right: Limb;
}
/** Light of an upgraded gun, one colour for each tier. */
const TIERS = [0x000000, 0xffb01a, 0x3f8cff, 0xff4a1f].map((c) => new THREE.Color(c));
const ITEMS: (ThrowId | 'stim')[] = ['frag', 'sticky', 'fire', 'flash', 'smoke', 'stim'];

/** The weapon in front of the camera: weight, recoil, and a reload you can read step by step. */
export class ViewModel {
  public readonly root = new THREE.Group();
  private pose = new THREE.Group();
  private model: WeaponModel | null = null;
  /** Chosen knife and finish; the model follows by itself. */
  public pick = { kind: 0, skin: 0 };
  /** Colours of gloves and sleeves. */
  public outfit = 0;
  private blade = new KnifeHand((o) => this.inFront(o));
  /** Guns stay built, so changing weapons costs nothing in the middle of a fight. */
  /** Rest of the moment after an upgrade, 1 to 0. */
  private hot = 0;
  private rack = new Map<string, Built>();
  private left: THREE.Group | null = null;
  private right: THREE.Group | null = null;
  private limbs: { left: Limb; right: Limb } | null = null;
  private laser: THREE.Mesh;
  private flash: THREE.Mesh;
  private flashT = 0;
  private time = 0;
  private bob = 0;
  private lagX = new Spring();
  private lagY = new Spring();
  private kick = new Spring();
  private rise = new Spring();
  private side = new Spring();
  private drop = new Spring();
  private lean = new Spring();
  private run = new Spring();
  private tac = new Spring();
  private aim = new Spring();
  private boltT = 0;
  /** Seconds since the last shot, for pump and bolt action. */
  private cycle = 9;
  /** How far the moving part of a gun from the box has turned. */
  private spin = 0;
  /** How fast whoever carries it runs. */
  private pace = 0;
  /** How far a look at the gun has come, from 0 to 1, and how much of it still shows after it was broken off. */
  private lookT = 1;
  private lookK = 0;
  private looking = false;
  /** Sounds of a look at the gun or the knife. */
  public cue: ((stage: ReloadStage | 'knife') => void) | null = null;
  /** Quick actions of the left hand run from 1 to 0. */
  private knife = false;
  private act: 'none' | 'swing' | 'throw' | 'stim' = 'none';
  private actT = 0;
  private items = new Map<ThrowId | 'stim', THREE.Group>();
  private held: THREE.Group | null = null;
  private seen = new WeakSet<WeaponSlot>();
  /** First time in the hand: the charging handle is pulled. */
  private first = 0;
  private tmp = new THREE.Vector3();
  private inv = new THREE.Matrix4();
  public inertia = 0.4;

  constructor(private camera: THREE.PerspectiveCamera) {
    camera.add(this.root);
    this.root.add(this.pose);
    this.pose.add(this.blade.root);
    this.flash = new THREE.Mesh(
      flashGeometry(),
      new THREE.MeshBasicMaterial({
        map: flashTexture(),
        color: new THREE.Color(3.2, 2.1, 1.1),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.flash.visible = false;
    this.laser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0007, 0.0007, 12, 5).rotateX(Math.PI / 2).translate(0, 0, -6),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(3, 0.35, 0.12),
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
  }

  equip(slot: WeaponSlot, camo: number): void {
    if (this.model) this.pose.remove(this.model.group);
    const { m, left, right } = this.built(slot, camo);
    this.model = m;
    this.left = left.hand;
    this.right = right.hand;
    this.limbs = { left, right };
    m.group.add(this.flash, this.laser);
    this.held?.removeFromParent();
    this.held = null;
    this.act = 'none';
    this.looking = false;
    this.lookK = 0;
    this.cycle = 9;
    this.first = this.seen.has(slot) ? 0 : 1;
    this.seen.add(slot);
    this.flash.position.copy(m.muzzle);
    const tint = (this.flash.material as THREE.MeshBasicMaterial).color.setRGB(3.2, 2.1, 1.1);
    if (slot.stats.base.light) tint.setHex(slot.stats.base.light).multiplyScalar(2.4);
    this.laser.visible = !!m.laser;
    if (m.laser) this.laser.position.copy(m.laser);
    this.pose.add(m.group);
    this.inertia = slot.stats.base.inertia;
    this.inFront(this.flash);
    this.inFront(this.laser);
  }
  private built(slot: WeaponSlot, camo: number): Built {
    const key = `${this.outfit}.${heldKey(slot.id, slot.bow)}.${camo}.${Object.values(slot.stats.attachments).join('.')}`;
    let b = this.rack.get(key);
    if (!b) {
      const m = buildWeapon(slot.id, slot.stats.attachments, camo, false, slot.bow);
      dress(this.outfit);
      const bow = m.kind === 'bow' ? bowArms() : null;
      const right = bow?.right ?? limb(buildArm(1, null), WRIST, [0.13, -0.27, 0.34]);
      const [w, h] = m.pistol ? [0.02, 0.012] : m.hold;
      const left = bow?.left ?? limb(buildArm(-1, null, w, h), wristLeft(w, h), m.pistol ? [-0.15, -0.2, 0.34] : [-0.17, -0.27, 0.3]);
      right.hand.position.copy(m.grip);
      m.group.add(right.hand, left.hand, right.sleeve, left.sleeve);
      this.inFront(m.group);
      b = { m, left, right };
    }
    // Used last goes to the end, the oldest ones make room
    this.rack.delete(key);
    this.rack.set(key, b);
    for (const [k, old] of this.rack) {
      if (this.rack.size <= 26) break;
      if (old.m === this.model || old === b) continue;
      disposeModel(old.m.group);
      this.rack.delete(k);
    }
    return b;
  }
  /** The same gun without the arms, to stand somewhere in the world. Shares its geometry with the one in the hands. */
  display(slot: WeaponSlot, camo: number): THREE.Group {
    const { m, left, right } = this.built(slot, camo);
    const own: THREE.Object3D[] = [left.hand, left.sleeve, right.hand, right.sleeve, this.flash, this.laser];
    const g = new THREE.Group();
    for (const o of m.group.children) if (!own.includes(o)) g.add(o.clone());
    g.traverse((o) => (o.renderOrder = 0));
    return g;
  }
  /** Builds everything the hands may need during a match. Returns it, so that it can be drawn once in advance. */
  prepare(slots: WeaponSlot[], camo: (id: WeaponSlot['id']) => number): THREE.Object3D[] {
    this.blade.pick(this.pick.kind, this.pick.skin, this.outfit);
    const guns = slots.map((s) => this.built(s, camo(s.id)).m.group);
    return [...guns, ...ITEMS.map((k) => this.item(k))];
  }
  private item(kind: ThrowId | 'stim'): THREE.Group {
    let o = this.items.get(kind);
    if (!o) {
      this.items.set(kind, (o = buildItem(kind)));
      this.inFront(o);
    }
    return o;
  }
  /** Draws in front of the world without touching the depth order inside the weapon. */
  private inFront(root: THREE.Object3D): void {
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.frustumCulled = false;
      o.castShadow = false;
      o.receiveShadow = false;
      o.renderOrder = o.material.transparent ? 11 : 10;
      o.onBeforeRender = (r) => r.getContext().depthRange(0, 0.06);
      o.onAfterRender = (r) => r.getContext().depthRange(0, 1);
    });
  }

  fire(recoilV: number, recoilH: number, big: boolean): void {
    this.flashT = 0.045;
    this.flash.rotation.z = Math.random() * 6;
    this.flash.scale.setScalar((big ? 1.25 : 0.78) * (0.8 + Math.random() * 0.5));
    this.kick.v += 0.55 + Math.min(1.1, recoilV * 34);
    this.rise.v += 0.5 + Math.min(2.6, recoilV * 90);
    this.side.v += recoilH * 60;
    this.boltT = 1;
    this.cycle = 0;
    this.looking = false;
    this.first = 0;
  }
  onLand(k: number): void {
    this.drop.v = Math.min(0.9, this.drop.v + k * 0.8);
  }
  /** The gun has just been made better: it turns once in the light. */
  forged(): void {
    this.hot = 1;
    this.looking = false;
  }
  startInspect(): void {
    if (this.knife) this.blade.look(() => this.cue?.('knife'));
    else if (!this.looking && this.lookK < 0.3 && this.act === 'none') {
      this.looking = true;
      this.lookT = 0;
    }
  }
  punch(): void {
    this.begin('swing', null);
  }
  /** Cut or stab with the knife in the hand, a blow with the gun otherwise. */
  swing(heavy = false): void {
    if (this.knife) this.blade.cut(heavy);
    else this.begin('swing', null);
  }
  throwItem(kind: ThrowId): void {
    this.begin('throw', kind);
  }
  stim(): void {
    this.begin('stim', 'stim');
  }
  private begin(act: 'swing' | 'throw' | 'stim', item: ThrowId | 'stim' | null): void {
    this.act = act;
    this.actT = 1;
    this.looking = false;
    this.held?.removeFromParent();
    this.held = null;
    if (!item || !this.left) return;
    const o = this.item(item);
    this.held = o;
    (this.knife ? this.blade.free : this.left).add(o);
    if (this.knife) o.position.set(-0.008, -0.01, -0.02);
    else o.position.set(0, this.model?.pistol ? 0.004 : -0.004, -0.004);
    o.visible = true;
  }

  update(
    dt: number,
    w: WeaponSystem,
    p: { stance: Stance; speed: number; grounded: boolean; lookX: number; lookY: number; vy: number; calm: number; hidden: boolean }
  ): void {
    const m = this.model;
    if (!m) return;
    this.root.visible = !p.hidden;
    const s = Math.tan((this.camera.fov * Math.PI) / 360) / LENS;
    this.root.scale.set(s, s, 1);
    this.time += dt;
    this.cycle += dt;
    const slow = this.inertia;
    const goal = ease(w.ads);
    // A little overshoot when the gun comes up, exact as soon as it rests
    const ads = this.aim.to(goal, 5000 - slow * 1000, 120 - slow * 10, dt);
    const a = clamp(ads, 0, 1);
    const free = !(w.knife && this.blade.busy) && !w.reloading && w.sinceShot > 0.3 && w.ads < 0.1 && this.act === 'none' && !this.looking;
    const running = free && (p.stance === 'sprint' || p.stance === 'tac_sprint');
    const gait = this.run.to(running && p.stance === 'sprint' ? 1 : 0, 150 - slow * 60, 19, dt);
    const dash = this.tac.to(running && p.stance === 'tac_sprint' ? 1 : 0, 150 - slow * 60, 19, dt);
    // With a knife the arms swing instead of carrying something across the body
    const run = w.knife ? 0 : gait;
    const tac = w.knife ? 0 : dash;
    const lean = this.lean.to(p.stance === 'slide' || p.stance === 'dive' ? 1 : p.stance === 'wallrun' ? -0.7 : 0, 130, 17, dt);
    const drop = this.drop.to(clamp(p.vy * 0.0022, -0.02, 0.02), 170, 17, dt);
    const push = 0.00036 * (0.5 + slow) * p.calm;
    const lx = this.lagX.to(clamp(p.lookX * push * 9, -0.055, 0.055), 150 - slow * 70, 17 - slow * 5, dt);
    const ly = this.lagY.to(clamp(p.lookY * push * 9, -0.055, 0.055), 150 - slow * 70, 17 - slow * 5, dt);
    const kick = this.kick.to(0, 420, 27, dt);
    const rise = this.rise.to(0, 330, 25, dt);
    const side = this.side.to(0, 330, 25, dt);
    if (w.reloading || w.ads > 0.1 || w.raise < 0.9 || w.knife) this.looking = false;
    this.lookK = clamp(this.lookK + (this.looking ? dt * 20 : -dt * 9), 0, 1);

    const moving = p.grounded ? clamp(p.speed / 8.8, 0, 1.3) : 0;
    this.bob += dt * (5.6 + p.speed * 0.95) * (moving > 0.05 ? 1 : 0);
    const amp = moving * lerp(1, 0.1, a) * p.calm * (1 + run * 0.7 + tac * 0.7);
    const bx = Math.sin(this.bob) * 0.0085 * amp;
    const by = -Math.abs(Math.cos(this.bob)) * 0.009 * amp;
    const breath = Math.sin(this.time * 1.5) * 0.0014 * (1 - a * 0.8) * p.calm;
    const steady = lerp(1, 0.25, a);
    const eye = eyeRelief(m.lens, m.pistol);
    if (m.lens) lens.share = m.lens / eye / LENS;
    lens.pane = m.pane;
    const r = this.pose.position;
    const bow = m.kind === 'bow' && !w.knife;
    if (bow) r.lerpVectors(BOW_HIP, BOW_AIM, ads);
    else r.lerpVectors(m.pistol || w.knife ? HIP_PISTOL : HIP, this.tmp.set(0, -m.sightY, -eye - m.sightZ), ads);
    const down = 1 - ease(w.raise);
    r.x += bx + lx * steady + run * -0.03 + tac * 0.01;
    r.y += by + breath - ly * steady - drop * lerp(1, 0.4, a) - run * 0.035 - tac * 0.055 - down * 0.24;
    r.z += kick * lerp(1, 0.6, a) + run * 0.03 + tac * 0.06;
    const e = this.pose.rotation;
    e.order = 'YXZ';
    e.x = rise * lerp(1, 0.16, a) - down * 0.8 - run * 0.24 + tac * 0.95 + ly * 1.2 * steady + breath * 2;
    e.y = -side * lerp(1, 0.16, a) + lx * 2 * steady + run * 0.68 + tac * 0.22 + 0.035 * (1 - a);
    e.z = lx * -1.6 * steady + lean * 0.36 * (1 - a) + run * 0.16 - tac * 0.2 + bx * 3;
    if (bow) e.z += lerp(BOW_TILT.hip, BOW_TILT.aim, a);
    this.pace = p.speed;

    this.hot = Math.max(0, this.hot - dt * 1.1);
    tierLook.uTierT.value = this.time % 1000;
    tierLook.uTier.value.copy(TIERS[Math.min(3, w.slot.tier)] ?? TIERS[0]).multiplyScalar(0.55 + this.hot * this.hot * 5);
    if (this.hot > 0) {
      const k = Math.sin(Math.min(1, (1 - this.hot) * 1.25) * Math.PI) * (1 - a);
      r.y += k * 0.035;
      r.x -= k * 0.05;
      e.y += k * 0.55;
      e.z += k * 0.3;
    }
    this.animateParts(dt, w, m);
    if (this.lookK > 0) {
      const from = this.lookT;
      if (this.looking) this.lookT = Math.min(1, from + dt / lookTime(m.kind));
      for (const [at, stage] of LOOK_CUES[m.kind]) if (from < at && this.lookT >= at) this.cue?.(stage);
      inspectGun(this.handles, m, this.lookT, ease(this.lookK));
      if (this.lookT >= 1) this.looking = false;
    }
    m.group.visible = !w.knife;
    if (this.limbs && !w.knife) {
      this.pose.updateMatrix();
      m.group.updateMatrix();
      this.inv.multiplyMatrices(this.pose.matrix, m.group.matrix);
      follow(this.limbs.left, 'left', this.inv);
      follow(this.limbs.right, 'right', this.inv);
    }
    this.blade.pick(this.pick.kind, this.pick.skin, this.outfit);
    const t = 1 - this.actT;
    this.blade.update(
      dt,
      w.knife,
      this.act === 'throw' ? t : null,
      this.act === 'stim' ? t : null,
      clamp(gait * 0.75 + dash, 0, 1),
      this.bob
    );
    this.knife = w.knife;
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && !w.stats.suppressed && m.kind !== 'bow';
  }

  private animateParts(dt: number, w: WeaponSystem, m: WeaponModel): void {
    const hand = this.left!;
    const right = this.right!;
    this.boltT = Math.max(0, this.boltT - dt / 0.075);
    // Aiming skips the rest of the first raise, the sight has to be true
    this.first = w.ads > 0 ? 0 : Math.max(0, this.first - dt / 0.75);
    m.group.position.set(0, 0, 0);
    m.group.rotation.set(0, 0, 0);
    m.mag.position.set(0, 0, 0);
    m.mag.rotation.set(0, 0, 0);
    m.mag.visible = true;
    m.bolt.position.set(0, 0, 0);
    m.bolt.rotation.set(0, 0, 0);
    if (m.pump) m.pump.position.z = 0;
    if (m.swing) turnAt(m.swing, m.hinge, 0, 0);
    right.position.copy(m.grip);
    right.rotation.set(0, 0, 0);
    if (m.pistol) {
      hand.position.set(-0.004, m.grip.y - 0.034, m.grip.z - 0.006);
      hand.rotation.set(0.5, -0.25, -0.75);
    } else {
      hand.position.copy(m.fore);
      hand.rotation.set(0, 0, 0);
    }

    // The bolt stays open on an empty magazine
    const open = w.slot.mag === 0 && m.kind !== 'bolt' && m.kind !== 'pump' && m.kind !== 'belt';
    m.bolt.position.z = m.throw * (open ? 1 : Math.sin(this.boltT * Math.PI));
    if (m.kind === 'bow') {
      this.spin = (this.spin + dt * wheelRate(this.pace, this.cycle)) % (Math.PI * 200);
      bowParts(m, { left: hand, right }, w.draw, this.cycle, w.slot.mag > 0, this.spin);
      if (this.act !== 'none') this.action(dt, m, hand);
      return;
    }
    const own = wonderKind(m);
    if (own) {
      this.spin = (this.spin + dt * spinRate(own, this.cycle)) % (Math.PI * 200);
      wonderParts(own, m, this.spin, this.cycle, w.slot.mag > 0);
    }
    if (m.cell || m.coil) shine(m, w, this.cycle, dt);
    if (!w.reloading) {
      if (m.kind === 'pump') this.pumpAction(m, hand, seg(this.cycle, 0.13, 0.56));
      if (m.kind === 'bolt') this.boltAction(m, right, seg(this.cycle, 0.14, 0.82));
      if (this.first > 0 && w.raise > 0.5 && m.kind !== 'cylinder' && m.kind !== 'break')
        this.charge(m, hand, right, seg(1 - this.first, 0.35, 0.95));
    } else if (own) wonderReload(this.handles, own, m, w.reloadProgress, w.reloadEmpty);
    else this.reload(w, m, hand, right);
    if (this.act !== 'none') this.action(dt, m, hand);
  }

  /** What the look at a gun may move. */
  private handles = ((v: ViewModel) => ({
    get pose() {
      return v.pose;
    },
    get left() {
      return v.left!;
    },
    get right() {
      return v.right!;
    },
    get spin() {
      return v.spin;
    },
    pump: (t: number) => v.pumpAction(v.model!, v.left!, t),
    bolt: (t: number) => v.boltAction(v.model!, v.right!, t),
  }))(this);

  private pumpAction(m: WeaponModel, hand: THREE.Group, t: number): void {
    if (t <= 0 || t >= 1 || !m.pump) return;
    const k = Math.sin(t * Math.PI);
    m.pump.position.z = k * 0.085;
    m.bolt.position.z = k * m.throw;
    hand.position.z += k * 0.085;
    this.pose.rotation.x += k * 0.07;
    this.pose.rotation.z += k * 0.06;
  }
  private boltAction(m: WeaponModel, right: THREE.Group, t: number): void {
    if (t <= 0 || t >= 1) return;
    const lift = ease(seg(t, 0.15, 0.3)) * (1 - ease(seg(t, 0.72, 0.86)));
    const back = ease(seg(t, 0.3, 0.48)) * (1 - ease(seg(t, 0.52, 0.72)));
    turnAt(m.bolt, this.tmp.set(0, 0.043, 0), 0, lift * 0.95);
    m.bolt.position.z = back * 0.075;
    const reach = ease(seg(t, 0, 0.15)) * (1 - ease(seg(t, 0.86, 1)));
    right.position.x += reach * 0.036;
    right.position.y += reach * (0.075 + lift * 0.03);
    right.position.z += reach * (0.03 + back * 0.07);
    this.pose.rotation.z += reach * 0.14;
    this.pose.rotation.x += back * 0.05;
  }
  /** Hand to the handle, back, let go. */
  private charge(m: WeaponModel, hand: THREE.Group, right: THREE.Group, t: number): void {
    if (t <= 0 || t >= 1) return;
    if (m.kind === 'pump') return this.pumpAction(m, hand, t);
    if (m.kind === 'bolt') return this.boltAction(m, right, t);
    const near = ease(seg(t, 0, 0.35)) * (1 - ease(seg(t, 0.72, 1)));
    const pull = ease(seg(t, 0.38, 0.6)) * (1 - seg(t, 0.62, 0.68));
    m.bolt.position.z = pull * Math.max(0.03, m.throw);
    if (m.kind === 'plunger') this.tmp.set(-0.03, 0.035, 0.17);
    else this.tmp.set(-0.035, m.sightY - 0.03, m.pistol ? 0.03 : 0.02);
    hand.position.lerp(this.tmp, near);
    hand.position.z += pull * 0.04;
    this.pose.rotation.z += near * -0.16;
    this.pose.rotation.x += near * 0.08 - pull * 0.05;
  }

  /** Same steps as `RELOAD_STAGES`: out .22, in .55, seat .72, bolt .88. */
  private reload(w: WeaponSystem, m: WeaponModel, hand: THREE.Group, right: THREE.Group): void {
    const t = w.reloadProgress;
    const e = this.pose.rotation;
    const r = this.pose.position;
    const hold = ease(seg(t, 0, 0.13)) * (1 - ease(seg(t, 0.84, 1)));
    const thump = Math.sin(seg(t, 0.68, 0.79) * Math.PI);
    if (m.kind === 'pump') {
      // Four shells, one after the other
      e.z += hold * -0.5;
      e.x += hold * 0.2;
      r.y += hold * 0.03;
      const n = seg(t, 0.12, 0.78) * 4;
      const k = n < 4 ? Math.sin((n % 1) * Math.PI) : 1;
      const near = ease(seg(t, 0.02, 0.12)) * (1 - ease(seg(t, 0.78, 0.86)));
      hand.position.lerp(this.tmp.set(-0.012, -0.035 - (1 - k) * 0.11, -0.05 + (1 - k) * 0.05), near);
      hand.rotation.x = near * 0.5;
      r.z -= k * near * 0.006;
      if (w.reloadEmpty) this.pumpAction(m, hand, seg(t, 0.86, 0.98));
      return;
    }
    if (m.kind === 'break' || m.kind === 'cylinder') {
      const gap = ease(seg(t, 0.08, 0.2)) * (1 - ease(seg(t, 0.74, 0.86)));
      const out = ease(seg(t, 0.22, 0.34));
      const back = ease(seg(t, 0.5, 0.7));
      const away = out * (1 - back);
      const tip = m.kind === 'break';
      e.x += hold * (tip ? 0.3 : 0.45 - away * 0.2);
      e.z += hold * (tip ? -0.12 : 0.35);
      r.y += hold * 0.03;
      if (m.swing) turnAt(m.swing, m.hinge, gap * -0.72, 0);
      turnAt(m.mag, m.hinge, tip ? gap * -0.72 : 0, tip ? 0 : gap * 1.5);
      m.mag.position.z += away * 0.14;
      m.mag.position.y += away * (tip ? 0.05 : 0);
      if (tip) m.mag.visible = away < 0.95;
      const near = ease(seg(t, 0.2, 0.34)) * (1 - ease(seg(t, 0.72, 0.86)));
      hand.position.lerp(this.tmp.set(-0.045, m.magAt.y - away * 0.12, m.magAt.z + 0.05), near);
      e.x -= Math.sin(seg(t, 0.8, 0.9) * Math.PI) * 0.1;
      return;
    }
    if (m.kind === 'top') return this.topReload(w, m, hand, t, hold, thump);
    const bull = m.kind === 'bullpup';
    const belt = m.kind === 'belt';
    const from = belt ? 0.24 : 0.12;
    const out = ease(seg(t, from, from + 0.18));
    const back = ease(seg(t, 0.46, 0.7));
    const drop = out * (1 - back);
    // Long guns roll over to the right, so that the well and both magazines can be seen
    e.z += hold * (m.pistol ? 0.3 : belt ? 0.22 : bull ? -0.5 : -0.42);
    e.x += hold * (m.pistol ? 0.36 : belt ? 0.2 : bull ? 0.42 : 0.26);
    e.y += hold * (m.pistol ? 0.16 : belt ? 0 : bull ? -0.12 : -0.2);
    r.x -= hold * (m.pistol || belt ? 0 : 0.03);
    if (bull) r.z -= hold * 0.2;
    r.y += hold * (m.pistol ? 0.05 : belt ? 0.02 : bull ? 0.07 : 0.075) + thump * 0.012;
    e.x += thump * 0.035;
    // An empty magazine falls, a half full one goes back to the belt
    const gone = w.reloadEmpty && !belt && t < 0.46;
    m.mag.position.set(gone ? 0 : drop * -0.05, drop * (gone ? -0.34 : -0.24), drop * 0.06);
    m.mag.rotation.x = drop * (gone ? 0.15 : 0.45);
    m.mag.visible = drop < 0.97;
    if (m.rock) {
      // Curved steel hooks in at the front lip and swings back until it clicks
      const swing = ease(seg(t, 0.05, 0.16)) * (1 - seg(t, 0.16, 0.3)) + (1 - ease(seg(t, 0.6, 0.72))) * seg(t, 0.46, 0.5);
      m.mag.rotation.x += swing * 0.55;
      m.mag.position.z -= swing * 0.012;
    }
    if (m.swing) {
      const lid = ease(seg(t, 0.1, 0.22)) * (1 - ease(seg(t, 0.76, 0.86)));
      turnAt(m.swing, m.hinge, lid * -0.5, 0);
    }
    const grab = ease(seg(t, 0.02, 0.12)) * (1 - ease(seg(t, 0.76, 0.88)));
    this.tmp.copy(m.magAt).add(m.mag.position);
    if (gone) this.tmp.y = m.magAt.y - 0.06 - out * 0.2;
    if (belt && t < 0.24) this.tmp.set(-0.04, m.sightY - 0.02, m.hinge.z + 0.12);
    this.tmp.y -= 0.01;
    hand.position.lerp(this.tmp, grab);
    if (!m.pistol) hand.rotation.x = grab * 0.7;
    if (!w.reloadEmpty) return;
    if (m.kind === 'bolt') {
      this.boltAction(m, right, 0.3 + seg(t, 0.1, 0.2) * 0.2 + seg(t, 0.86, 0.98) * 0.5);
      return;
    }
    // Slide or bolt snaps forward
    m.bolt.position.z = m.throw * (1 - seg(t, 0.86, 0.885));
    const snap = Math.sin(seg(t, 0.8, 0.94) * Math.PI);
    e.y -= snap * 0.09;
    e.z -= snap * 0.08;
  }

  /** The magazine lies on top: tail up, off to the left, the new one front first and pressed down. */
  private topReload(w: WeaponSystem, m: WeaponModel, hand: THREE.Group, t: number, hold: number, thump: number): void {
    const e = this.pose.rotation;
    const r = this.pose.position;
    const tail = ease(seg(t, 0.1, 0.2)) * (1 - ease(seg(t, 0.6, 0.72)));
    const away = ease(seg(t, 0.18, 0.34)) * (1 - ease(seg(t, 0.44, 0.62)));
    e.z += hold * -0.3;
    e.x += hold * 0.05 - thump * 0.05;
    r.y -= hold * 0.035 + thump * 0.014;
    m.mag.rotation.x = tail * 0.3;
    m.mag.position.set(away * -0.2, tail * 0.03 - away * 0.13, tail * 0.05 - away * 0.03);
    m.mag.rotation.z = away * 0.7;
    m.mag.visible = away < 0.97;
    const grab = ease(seg(t, 0.02, 0.1)) * (1 - ease(seg(t, 0.76, 0.88)));
    this.tmp.copy(m.magAt).add(m.mag.position);
    this.tmp.x -= 0.02;
    this.tmp.y += 0.012;
    this.tmp.z += 0.05;
    hand.position.lerp(this.tmp, grab);
    hand.rotation.set(grab * 0.35, 0, grab * -0.35);
    if (w.reloadEmpty) m.bolt.position.z = m.throw * (1 - seg(t, 0.86, 0.885));
  }

  private action(dt: number, m: WeaponModel, hand: THREE.Group): void {
    this.actT = Math.max(0, this.actT - dt / (this.act === 'swing' ? 0.35 : this.act === 'throw' ? 0.45 : 0.6));
    const t = 1 - this.actT;
    const e = this.pose.rotation;
    const r = this.pose.position;
    if (this.act === 'swing') {
      // Short wind up, hard hit, soft way back
      const wind = Math.sin(seg(t, 0, 0.3) * Math.PI);
      const hit = ease(seg(t, 0.16, 0.42)) * (1 - ease(seg(t, 0.52, 1)));
      e.y += hit * 1.05 - wind * 0.25;
      e.z += hit * 0.75;
      e.x += wind * 0.16 - hit * 0.12;
      r.x -= hit * 0.15;
      r.y += hit * 0.05;
      r.z += wind * 0.05 - hit * 0.16;
    } else if (this.act === 'throw') {
      const low = ease(seg(t, 0, 0.25)) * (1 - ease(seg(t, 0.72, 1)));
      const go = ease(seg(t, 0.32, 0.56));
      e.z -= low * 0.3;
      e.x -= low * 0.18;
      r.x += low * 0.05;
      r.y -= low * 0.05;
      this.place(hand, -0.13 + go * 0.12, 0.01 + Math.sin(go * Math.PI) * 0.07, -0.3 - go * 0.26, low);
      hand.rotation.x = low * (0.9 - go * 1.7);
      if (this.held) this.held.visible = t < 0.5;
    } else {
      const low = ease(seg(t, 0, 0.25)) * (1 - ease(seg(t, 0.78, 1)));
      const stab = ease(seg(t, 0.3, 0.42)) * (1 - ease(seg(t, 0.66, 0.78)));
      e.z -= low * 0.5;
      e.y += low * 0.35;
      r.x += low * 0.02;
      r.y -= low * 0.03;
      this.place(hand, -0.06 + stab * 0.1, 0.0 - stab * 0.07, -0.32 + stab * 0.05, low);
      hand.rotation.z = low * -0.5;
      if (this.held) this.held.visible = t > 0.08 && t < 0.9;
    }
    if (this.actT > 0) return;
    this.act = 'none';
    this.held?.removeFromParent();
    this.held = null;
  }
  /** Moves the hand towards a point given in front of the eye. */
  private place(hand: THREE.Group, x: number, y: number, z: number, k: number): void {
    this.pose.updateMatrix();
    this.inv.copy(this.pose.matrix).invert();
    hand.position.lerp(this.tmp.set(x, y, z).applyMatrix4(this.inv), k);
  }

  /** World position of the muzzle, for tracers and light. */
  muzzle(out: THREE.Vector3): THREE.Vector3 {
    if (!this.model || !this.root.visible) return this.root.localToWorld(out.set(0.05, -0.06, -0.6));
    return this.model.group.localToWorld(out.copy(this.model.muzzle));
  }
  ejectPort(out: THREE.Vector3): THREE.Vector3 {
    return this.model ? this.model.group.localToWorld(out.copy(this.model.eject)) : this.root.getWorldPosition(out);
  }
}

function flashGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  const s = 0.085;
  quad([-s, -s, 0], [s, -s, 0], [s, s, 0], [-s, s, 0]);
  quad([0, -s * 0.6, 0.04], [0, -s * 0.6, -0.2], [0, s * 0.6, -0.2], [0, s * 0.6, 0.04]);
  quad([-s * 0.6, 0, 0.04], [-s * 0.6, 0, -0.2], [s * 0.6, 0, -0.2], [s * 0.6, 0, 0.04]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
export function flashTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.translate(64, 64);
  for (let i = 0; i < 9; i++) {
    x.rotate((Math.PI * 2) / 9 + (i % 2) * 0.2);
    const g = x.createLinearGradient(0, 0, 0, 34 + (i % 3) * 13);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(-9, 0);
    x.lineTo(0, 60);
    x.lineTo(9, 0);
    x.fill();
  }
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 34);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(-64, -64, 128, 128);
  return new THREE.CanvasTexture(c);
}
