import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/Rng';
import type { Stance, ThrowId } from '../core/types';
import type { WeaponSlot, WeaponSystem } from '../weapons/WeaponSystem';
import { buildArm } from './Arms';
import { buildWeapon, disposeModel, type WeaponModel } from './WeaponModel';

const HIP = new THREE.Vector3(0.118, -0.142, -0.33);
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const ease = (t: number) => t * t * (3 - 2 * t);

/** The weapon in front of the camera: weight, recoil, and a reload you can read step by step. */
export class ViewModel {
  public readonly root = new THREE.Group();
  private pose = new THREE.Group();
  private model: WeaponModel | null = null;
  private left: THREE.Group | null = null;
  private right: THREE.Group | null = null;
  private laser: THREE.Mesh;
  private flash: THREE.Mesh;
  private flashT = 0;
  private bob = 0;
  private lag = new THREE.Vector2();
  private kickZ = 0;
  private kickR = 0;
  private kickY = 0;
  private kickVel = 0;
  private boltT = 0;
  private pumpT = 0;
  private land = 0;
  private sprint = 0;
  private slide = 0;
  private inspect = 0;
  private melee = 0;
  private tmp = new THREE.Vector3();
  public inertia = 0.4;

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
    this.root.add(this.pose);
    this.flash = new THREE.Mesh(
      flashGeometry(),
      new THREE.MeshBasicMaterial({
        map: flashTexture(),
        color: new THREE.Color(5, 3.1, 1.5),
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
    if (this.model) {
      disposeModel(this.model.group);
      this.pose.remove(this.model.group);
    }
    for (const a of [this.left, this.right]) if (a) disposeModel(a);
    const m = buildWeapon(slot.id, slot.stats.attachments, camo);
    this.model = m;
    this.right = buildArm(1, new THREE.Vector3(0.17, -0.34, 0.4));
    this.left = buildArm(-1, new THREE.Vector3(-0.15, -0.36, 0.42));
    m.group.add(this.right, this.left, this.flash, this.laser);
    this.flash.position.copy(m.muzzle);
    this.laser.visible = !!m.laser;
    if (m.laser) this.laser.position.copy(m.laser);
    this.pose.add(m.group);
    this.inertia = slot.stats.base.inertia;
    // Draw in front of the world without touching the picture's depth order inside the weapon
    this.root.traverse((o) => {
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
    this.flash.scale.setScalar((big ? 1.5 : 1) * (0.8 + Math.random() * 0.5));
    this.kickVel += 0.6 + recoilV * 46;
    this.kickR += recoilV * 2.6;
    this.kickY += recoilH * 2.4;
    this.boltT = 1;
    if (this.model?.pump) this.pumpT = 1;
  }
  onLand(k: number): void {
    this.land = Math.min(0.06, this.land + k * 0.05);
  }
  startInspect(): void {
    if (this.inspect <= 0) this.inspect = 1;
  }
  punch(): void {
    this.melee = 1;
  }
  swing(): void {
    this.punch();
  }
  throwItem(_kind: ThrowId): void {
    this.punch();
  }
  stim(): void {
    this.punch();
  }

  update(
    dt: number,
    w: WeaponSystem,
    p: { stance: Stance; speed: number; grounded: boolean; lookX: number; lookY: number; vy: number; calm: number; hidden: boolean }
  ): void {
    const m = this.model;
    if (!m) return;
    this.root.visible = !p.hidden && !w.scoped;
    const ads = ease(w.ads);
    const heavy = 0.5 + this.inertia;
    const moving = p.grounded ? clamp(p.speed / 8.8, 0, 1.3) : 0;
    this.bob += dt * (6 + p.speed * 0.95) * (moving > 0.05 ? 1 : 0.15);
    this.sprint = damp(
      this.sprint,
      (p.stance === 'sprint' || p.stance === 'tac_sprint') && !w.reloading && w.sinceShot > 0.3 && w.ads < 0.1
        ? p.stance === 'tac_sprint'
          ? 1.25
          : 1
        : 0,
      11 - this.inertia * 4,
      dt
    );
    this.slide = damp(this.slide, p.stance === 'slide' || p.stance === 'dive' ? 1 : p.stance === 'wallrun' ? -0.7 : 0, 12, dt);
    this.land = damp(this.land, 0, 9, dt);
    this.inspect = Math.max(0, this.inspect - dt / 2.6);
    this.melee = Math.max(0, this.melee - dt / 0.32);
    // Heavy guns trail behind the view
    const k = 0.00034 * heavy * p.calm;
    this.lag.x = damp(clamp(this.lag.x + p.lookX * k, -0.05, 0.05), 0, 13 - this.inertia * 6, dt);
    this.lag.y = damp(clamp(this.lag.y + p.lookY * k, -0.05, 0.05), 0, 13 - this.inertia * 6, dt);
    // Recoil as a damped spring
    this.kickVel += (-190 * this.kickZ - 19 * this.kickVel) * dt;
    this.kickZ = Math.max(-0.02, this.kickZ + this.kickVel * dt);
    this.kickR = damp(this.kickR, 0, 13, dt);
    this.kickY = damp(this.kickY, 0, 13, dt);

    const amp = moving * lerp(1, 0.12, ads) * p.calm;
    const bx = Math.sin(this.bob) * 0.0085 * amp;
    const by = -Math.abs(Math.cos(this.bob)) * 0.0095 * amp;
    const breathe = Math.sin(performance.now() * 0.0014) * 0.0012 * (1 - ads * 0.7);
    const rel = Math.max(0.135, 0.182 - (m.sightZ + 0.02) * 0.4);
    const aim = this.tmp.set(0, -m.sightY, -rel - m.sightZ);
    const r = this.pose.position;
    r.lerpVectors(HIP, aim, ads);
    r.x += bx + this.lag.x * lerp(1, 0.35, ads) - this.sprint * 0.015;
    r.y += by + breathe - this.lag.y * lerp(1, 0.35, ads) - this.land - this.sprint * 0.035 + clamp(p.vy * -0.0016, -0.02, 0.02);
    r.z += this.kickZ * lerp(0.075, 0.05, ads) + this.sprint * 0.03;
    const down = 1 - ease(w.raise);
    r.y -= down * 0.22;
    const e = this.pose.rotation;
    e.order = 'YXZ';
    e.x = this.kickR * lerp(1, 0.22, ads) - down * 0.9 - this.sprint * 0.3 + this.lag.y * 0.9;
    e.y = -this.kickY * lerp(1, 0.2, ads) + this.lag.x * 1.8 + this.sprint * 0.62;
    e.z = this.lag.x * -1.4 + this.slide * 0.34 * (1 - ads) + this.sprint * 0.12 + bx * 3;

    this.animateParts(dt, w, m);
    if (this.inspect > 0) {
      const t = Math.sin(this.inspect * Math.PI);
      e.y += t * 0.9;
      e.z += Math.sin(this.inspect * Math.PI * 2) * 0.35;
      r.y += t * 0.03;
    }
    if (this.melee > 0) {
      const t = Math.sin(this.melee * Math.PI);
      r.z -= t * 0.16;
      e.z -= t * 0.7;
    }
    this.flashT -= dt;
    this.flash.visible = this.flashT > 0 && !w.stats.suppressed;
  }

  private animateParts(dt: number, w: WeaponSystem, m: WeaponModel): void {
    this.boltT = Math.max(0, this.boltT - dt / 0.07);
    this.pumpT = Math.max(0, this.pumpT - dt / 0.42);
    m.bolt.position.z = Math.sin(this.boltT * Math.PI) * 0.03;
    const e = this.pose.rotation;
    const r = this.pose.position;
    const hand = this.left!;
    hand.position.copy(m.fore);
    hand.rotation.set(0, 0, 0);
    m.mag.position.set(0, 0, 0);
    m.mag.rotation.set(0, 0, 0);
    m.mag.visible = true;
    if (m.pump) {
      const t = Math.sin(clamp(this.pumpT * 1.5, 0, 1) * Math.PI) * 0.075;
      m.pump.position.z = t;
      hand.position.z += t;
      e.x += t * 0.9;
    }
    if (!w.reloading) return;
    const t = w.reloadProgress;
    // Tilt in, swap the magazine, slap it home, run the bolt
    const tilt = ease(seg(t, 0, 0.14)) * (1 - ease(seg(t, 0.8, 1)));
    e.z += tilt * 0.42;
    e.x += tilt * 0.22;
    r.y += tilt * 0.02;
    const out = ease(seg(t, 0.12, 0.3));
    const back = ease(seg(t, 0.42, 0.7));
    const drop = out * (1 - back);
    const belt = ease(seg(t, 0.2, 0.36)) * (1 - ease(seg(t, 0.36, 0.56)));
    m.mag.position.set(-drop * 0.03, -drop * 0.2 - belt * 0.12, drop * 0.05);
    m.mag.rotation.x = drop * 0.5;
    m.mag.visible = drop < 0.96;
    const grab = ease(seg(t, 0.02, 0.13)) * (1 - ease(seg(t, 0.78, 0.94)));
    hand.position.lerp(this.tmp.copy(m.magAt).add(m.mag.position), grab);
    hand.rotation.x = grab * 0.9;
    r.y += Math.sin(seg(t, 0.68, 0.78) * Math.PI) * 0.012;
    if (w.reloadEmpty) {
      const b = seg(t, 0.82, 0.93);
      m.bolt.position.z = Math.sin(b * Math.PI) * 0.04;
      e.y += Math.sin(b * Math.PI) * -0.1;
      if (m.pump) m.pump.position.z = Math.sin(b * Math.PI) * 0.075;
    }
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
