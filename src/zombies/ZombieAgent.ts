import * as THREE from 'three';
import type { MapDefinition } from '../maps/MapTypes';
import { NavFollower } from '../maps/NavPath';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { HitboxTarget } from '../physics/Raycaster';
import { createZombieMesh, type ZombieClass, type ZombieVisualRig } from './ZombieMesh';

export interface ZombieDamageResult {
  killed: boolean;
  armorBroken: boolean;
  exploded: boolean;
}

export class ZombieAgent {
  public id: string;
  public kind: ZombieClass;
  public alive = true;
  public hp: number;
  public maxHp: number;
  public armorHp: number;

  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public yaw = 0;

  private visual: ZombieVisualRig;
  private attackCooldown = 0;
  private animPhase = Math.random() * 6;
  private hitFlash = 0;
  private moveSpeed: number;
  private scene: THREE.Scene;
  private nav = new NavFollower();

  constructor(id: string, kind: ZombieClass, round: number, spawnPos: THREE.Vector3, scene: THREE.Scene) {
    this.id = id;
    this.kind = kind;
    this.scene = scene;

    const roundScale = 1 + (round - 1) * 0.26;
    const baseHp = kind === 'armored' ? 190 : kind === 'exploder' ? 110 : kind === 'sprinter' ? 85 : 100;
    this.maxHp = Math.round(baseHp * roundScale);
    this.hp = this.maxHp;
    this.armorHp = kind === 'armored' ? Math.round(115 * roundScale) : 0;

    this.moveSpeed =
      kind === 'sprinter'
        ? Math.min(8.6, 6.4 + round * 0.16)
        : kind === 'armored'
          ? 3.8
          : kind === 'exploder'
            ? 5.6
            : Math.min(5.8, 3.6 + round * 0.18);

    this.position.copy(spawnPos);
    this.visual = createZombieMesh(kind);
    this.visual.root.position.copy(this.position);
    scene.add(this.visual.root);
  }

  takeDamage(amount: number, isHeadshot: boolean): ZombieDamageResult {
    if (!this.alive) return { killed: false, armorBroken: false, exploded: false };
    this.hitFlash = 1.0;

    let armorBroken = false;
    if (this.armorHp > 0) {
      const reduced = isHeadshot ? amount * 0.85 : amount * 0.55;
      this.armorHp -= reduced;
      if (this.armorHp <= 0) {
        this.armorHp = 0;
        armorBroken = true;
        if (this.visual.armorGroup) {
          this.visual.armorGroup.visible = false;
        }
      }
      return { killed: false, armorBroken, exploded: false };
    }

    this.hp -= amount;
    if (this.hp <= 0) {
      this.alive = false;
      this.visual.root.visible = false;
      return {
        killed: true,
        armorBroken: false,
        exploded: this.kind === 'exploder',
      };
    }

    return { killed: false, armorBroken: false, exploded: false };
  }

  getHitbox(): HitboxTarget {
    const scale = this.kind === 'armored' ? 1.18 : 1.0;
    const x = this.position.x;
    const y = this.position.y;
    const z = this.position.z;
    return {
      id: this.id,
      kind: 'zombie',
      alive: this.alive,
      headBox: {
        minX: x - 0.24 * scale,
        maxX: x + 0.24 * scale,
        minY: y + 1.42 * scale,
        maxY: y + 1.85 * scale,
        minZ: z - 0.24 * scale,
        maxZ: z + 0.24 * scale,
      },
      bodyBox: {
        minX: x - 0.36 * scale,
        maxX: x + 0.36 * scale,
        minY: y + 0.05,
        maxY: y + 1.44 * scale,
        minZ: z - 0.36 * scale,
        maxZ: z + 0.36 * scale,
      },
    };
  }

  update(
    dt: number,
    targetPos: THREE.Vector3,
    world: CollisionWorld,
    allZombies: ZombieAgent[],
    map: MapDefinition
  ): { meleeDamage: number; selfExploded: boolean } {
    if (!this.alive) return { meleeDamage: 0, selfExploded: false };

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
      this.visual.setHitFlash(this.hitFlash);
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const dx = targetPos.x - this.position.x;
    const dz = targetPos.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    // Steering toward player + gentle crowd separation for authentic CoD zombie "trains"
    let dirX = dist > 0.05 ? dx / dist : 0;
    let dirZ = dist > 0.05 ? dz / dist : 0;
    if (map.zombiePathing) {
      const goal = this.nav.steer(dt, this.position, targetPos, map, world);
      const gx = goal.x - this.position.x;
      const gz = goal.z - this.position.z;
      const gl = Math.hypot(gx, gz);
      dirX = gl > 0.05 ? gx / gl : 0;
      dirZ = gl > 0.05 ? gz / gl : 0;
    }

    for (let i = 0; i < allZombies.length; i++) {
      const other = allZombies[i];
      if (other === this || !other.alive) continue;
      const sx = this.position.x - other.position.x;
      const sz = this.position.z - other.position.z;
      const sd2 = sx * sx + sz * sz;
      if (sd2 > 0.001 && sd2 < 0.85) {
        const sd = Math.sqrt(sd2);
        const push = (0.92 - sd) * 1.4;
        dirX += (sx / sd) * push;
        dirZ += (sz / sd) * push;
      }
    }

    const len = Math.hypot(dirX, dirZ);
    if (len > 0.01) {
      dirX /= len;
      dirZ /= len;
    }

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, dirX * this.moveSpeed, Math.min(1, dt * 8));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, dirZ * this.moveSpeed, Math.min(1, dt * 8));
    this.velocity.y -= 24.5 * dt;

    const res = world.resolveMovement(this.position, this.velocity, 0.35, 1.75, dt);
    // Climb vaultable low obstacles so zombies never stall behind cover
    if (res.vaultTargetY !== null && res.grounded) {
      this.velocity.y = 8.4;
    }

    this.yaw = Math.atan2(-dx, -dz);
    this.animPhase += dt * this.moveSpeed * 2.1;
    this.visual.leftLeg.rotation.x = Math.sin(this.animPhase) * 0.65;
    this.visual.rightLeg.rotation.x = -Math.sin(this.animPhase) * 0.65;
    this.visual.leftArm.rotation.x = Math.sin(this.animPhase * 0.5) * 0.18;
    this.visual.rightArm.rotation.x = -Math.sin(this.animPhase * 0.5) * 0.18;

    if (this.visual.coreMesh) {
      const pulse = 0.88 + Math.sin(this.animPhase * 2.5) * 0.22;
      this.visual.coreMesh.scale.setScalar(pulse);
    }

    this.visual.root.position.copy(this.position);
    this.visual.root.rotation.y = this.yaw;

    // Proximity attack / exploder detonation
    if (dist < 1.65 && Math.abs(targetPos.y - this.position.y) < 1.8) {
      if (this.kind === 'exploder') {
        this.alive = false;
        this.visual.root.visible = false;
        return { meleeDamage: 48, selfExploded: true };
      }
      if (this.attackCooldown <= 0) {
        this.attackCooldown = 0.92;
        return { meleeDamage: this.kind === 'armored' ? 35 : 24, selfExploded: false };
      }
    }

    return { meleeDamage: 0, selfExploded: false };
  }

  dispose(): void {
    this.scene.remove(this.visual.root);
  }
}
