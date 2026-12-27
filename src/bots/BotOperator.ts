import * as THREE from 'three';
import type { Difficulty } from '../core/EventBus';
import type { MapDefinition, SpawnPoint } from '../maps/MapTypes';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { HitboxTarget } from '../physics/Raycaster';
import { createBotMesh, type BotRole, type BotVisualRig } from './BotMesh';

const DIFF_CONFIG: Record<
  Difficulty,
  { reactionSec: number; accuracySpread: number; dmgMult: number; moveMult: number }
> = {
  recruit: { reactionSec: 0.62, accuracySpread: 0.16, dmgMult: 0.65, moveMult: 0.86 },
  mercenary: { reactionSec: 0.38, accuracySpread: 0.095, dmgMult: 0.95, moveMult: 1.0 },
  veteran: { reactionSec: 0.22, accuracySpread: 0.055, dmgMult: 1.25, moveMult: 1.12 },
};

export interface BotShotOutput {
  origin: THREE.Vector3;
  endPoint: THREE.Vector3;
  hitPlayer: boolean;
  damage: number;
  weaponName: string;
}

export class BotOperator {
  public id: string;
  public name: string;
  public role: BotRole;
  public team: 0 | 1;
  public alive = true;
  public hp = 100;
  public maxHp = 100;

  public position = new THREE.Vector3();
  public velocity = new THREE.Vector3();
  public yaw = 0;
  public lastShotPingTime = -99;

  private visual: BotVisualRig;
  private respawnTimer = 0;
  private currentNavId = 0;
  private strafeDir = 1;
  private strafeTimer = 1.2;
  private stuckTimer = 0;
  private stuckX = 0;
  private stuckZ = 0;
  private fireCooldown = 0.5;
  private sightTimer = 0;
  private sniperGlintTimer = 0;
  private hitFlash = 0;
  private walkPhase = 0;
  private eyeScratch = new THREE.Vector3();
  private targetScratch = new THREE.Vector3();

  constructor(id: string, name: string, role: BotRole, team: 0 | 1, friendly: boolean, scene: THREE.Scene) {
    this.id = id;
    this.name = name;
    this.role = role;
    this.team = team;
    this.visual = createBotMesh(role, friendly);
    scene.add(this.visual.root);
  }

  spawn(point: SpawnPoint, map: MapDefinition): void {
    this.position.set(point.x, point.y, point.z);
    this.velocity.set(0, 0, 0);
    this.yaw = point.yaw;
    this.hp = this.maxHp;
    this.alive = true;
    this.respawnTimer = 0;
    this.sniperGlintTimer = 0;
    this.sightTimer = 0;
    this.visual.root.visible = true;
    this.visual.glintMesh.visible = false;
    this.currentNavId = this.findNearestNav(map);
    this.syncVisual();
  }

  takeDamage(amount: number): { killed: boolean } {
    if (!this.alive) return { killed: false };
    this.hp -= amount;
    this.hitFlash = 1.0;
    // Reactive lateral strafe dodge when hit
    this.strafeDir *= -1;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.respawnTimer = 3.2;
      this.visual.root.visible = false;
      this.visual.glintMesh.visible = false;
      return { killed: true };
    }
    return { killed: false };
  }

  getHitbox(): HitboxTarget {
    const x = this.position.x;
    const y = this.position.y;
    const z = this.position.z;
    return {
      id: this.id,
      kind: 'bot',
      alive: this.alive,
      headBox: {
        minX: x - 0.22,
        maxX: x + 0.22,
        minY: y + 1.44,
        maxY: y + 1.84,
        minZ: z - 0.22,
        maxZ: z + 0.22,
      },
      bodyBox: {
        minX: x - 0.34,
        maxX: x + 0.34,
        minY: y + 0.05,
        maxY: y + 1.45,
        minZ: z - 0.34,
        maxZ: z + 0.34,
      },
    };
  }

  update(
    dt: number,
    nowSec: number,
    playerPos: THREE.Vector3,
    playerSpeedMs: number,
    playerIsSlidingOrDiving: boolean,
    playerAlive: boolean,
    world: CollisionWorld,
    map: MapDefinition,
    difficulty: Difficulty,
    isEnemyToPlayer: boolean
  ): BotShotOutput | null {
    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        const spawns = map.enemySpawns.length > 0 ? map.enemySpawns : map.playerSpawns;
        const pick = spawns[Math.floor(Math.random() * spawns.length)];
        this.spawn(pick, map);
      }
      return null;
    }

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 5);
      this.visual.flashHit(this.hitFlash);
    }

    const cfg = DIFF_CONFIG[difficulty];
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      this.strafeTimer = 0.8 + Math.random() * 1.1;
    }

    this.eyeScratch.set(this.position.x, this.position.y + 1.55, this.position.z);
    this.targetScratch.set(playerPos.x, playerPos.y + 1.15, playerPos.z);

    const dxToPlayer = playerPos.x - this.position.x;
    const dzToPlayer = playerPos.z - this.position.z;
    const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);
    const canSeePlayer =
      isEnemyToPlayer &&
      playerAlive &&
      distToPlayer < (this.role === 'sniper' ? 68 : 42) &&
      world.hasLineOfSight(this.eyeScratch, this.targetScratch);

    // Movement goal selection via NavGraph
    const baseSpeed =
      (this.role === 'breacher' ? 6.4 : this.role === 'sniper' ? 4.4 : 5.3) * cfg.moveMult;
    let moveX = 0;
    let moveZ = 0;

    if (canSeePlayer && this.role !== 'breacher' && distToPlayer < 18) {
      // Tactical strafing while engaging
      const nx = dxToPlayer / Math.max(0.01, distToPlayer);
      const nz = dzToPlayer / Math.max(0.01, distToPlayer);
      moveX = -nz * this.strafeDir * baseSpeed * 0.72;
      moveZ = nx * this.strafeDir * baseSpeed * 0.72;
      if (this.role === 'sniper' && distToPlayer < 11) {
        moveX -= nx * baseSpeed * 0.6;
        moveZ -= nz * baseSpeed * 0.6;
      }
    } else {
      const node = map.navNodes[this.currentNavId] ?? map.navNodes[0];
      if (node) {
        const ndx = node.x - this.position.x;
        const ndz = node.z - this.position.z;
        const ndist = Math.hypot(ndx, ndz);
        if (ndist < 1.0) {
          // Pick next nav neighbor (bias toward player for breacher, sniper spot for sniper)
          this.currentNavId = this.chooseNextNav(map, playerPos);
        } else {
          moveX = (ndx / ndist) * baseSpeed;
          moveZ = (ndz / ndist) * baseSpeed;
        }
      }
    }

    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, moveX, Math.min(1, dt * 8));
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, moveZ, Math.min(1, dt * 8));
    this.velocity.y -= 24.5 * dt;

    const move = world.resolveMovement(this.position, this.velocity, 0.36, 1.8, dt);
    // Climb low cover instead of running against it
    if (move.vaultTargetY !== null && move.grounded) this.velocity.y = 8.4;
    this.recoverWhenStuck(dt, moveX, moveZ, map);
    if (this.position.y < world.killPlaneY) {
      const sp = map.enemySpawns[0];
      this.spawn(sp, map);
      return null;
    }

    // Face player when visible, otherwise face travel direction
    const targetYaw = canSeePlayer
      ? Math.atan2(-dxToPlayer, -dzToPlayer)
      : Math.hypot(this.velocity.x, this.velocity.z) > 0.4
        ? Math.atan2(-this.velocity.x, -this.velocity.z)
        : this.yaw;
    let deltaYaw = targetYaw - this.yaw;
    while (deltaYaw > Math.PI) deltaYaw -= Math.PI * 2;
    while (deltaYaw < -Math.PI) deltaYaw += Math.PI * 2;
    this.yaw += deltaYaw * Math.min(1, dt * 9);

    // Leg walk animation
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.5) {
      this.walkPhase += dt * speed * 1.9;
      this.visual.leftLeg.rotation.x = Math.sin(this.walkPhase) * 0.55;
      this.visual.rightLeg.rotation.x = -Math.sin(this.walkPhase) * 0.55;
    } else {
      this.visual.leftLeg.rotation.x = 0;
      this.visual.rightLeg.rotation.x = 0;
    }

    this.syncVisual();

    // Combat & Fair Velocity-Based Evasion Aim Model
    if (!canSeePlayer) {
      this.sightTimer = Math.max(0, this.sightTimer - dt * 1.5);
      this.sniperGlintTimer = 0;
      this.visual.glintMesh.visible = false;
      return null;
    }

    this.sightTimer += dt;
    if (this.sightTimer < cfg.reactionSec) {
      return null;
    }

    // Sniper Scope-Glint Telegraph (0.65 s visible white flash before firing!)
    if (this.role === 'sniper') {
      if (this.fireCooldown <= 0) {
        this.sniperGlintTimer += dt;
        this.visual.glintMesh.visible = true;
        this.visual.glintMesh.rotation.y += dt * 7;
        const pulse = 0.85 + Math.sin(this.sniperGlintTimer * 24) * 0.3;
        this.visual.glintMesh.scale.setScalar(pulse);
        if (this.sniperGlintTimer < 0.65) {
          return null;
        }
        this.sniperGlintTimer = 0;
        this.visual.glintMesh.visible = false;
      } else {
        this.visual.glintMesh.visible = false;
        return null;
      }
    }

    if (this.fireCooldown > 0) return null;

    // Fire!
    this.lastShotPingTime = nowSec;
    this.fireCooldown =
      this.role === 'sniper' ? 1.85 : this.role === 'breacher' ? 0.24 : 0.34;

    // Movement = survival: high Omnimovement speed, sliding, or diving drastically cuts bot accuracy
    const evasionPenalty =
      (playerSpeedMs > 9.5 ? 0.52 : playerSpeedMs > 6.5 ? 0.25 : 0) +
      (playerIsSlidingOrDiving ? 0.32 : 0);
    const distPenalty = Math.min(0.45, distToPlayer / 75);
    const hitChance = THREE.MathUtils.clamp(
      (this.role === 'sniper' ? 0.72 : 0.54) - cfg.accuracySpread * 1.4 - evasionPenalty - distPenalty,
      0.08,
      0.78
    );
    const hitPlayer = Math.random() < hitChance;

    const baseDmg = this.role === 'sniper' ? 48 : this.role === 'breacher' ? 13 : 16;
    const damage = Math.round(baseDmg * cfg.dmgMult);
    const missOffset = hitPlayer ? 0 : 1.4;
    const endPoint = new THREE.Vector3(
      this.targetScratch.x + (Math.random() - 0.5) * missOffset,
      this.targetScratch.y + (Math.random() - 0.5) * missOffset,
      this.targetScratch.z + (Math.random() - 0.5) * missOffset
    );

    return {
      origin: this.eyeScratch.clone(),
      endPoint,
      hitPlayer,
      damage,
      weaponName: this.role === 'sniper' ? 'AX-50' : this.role === 'breacher' ? 'MP5' : 'M4A1',
    };
  }

  private findNearestNav(map: MapDefinition): number {
    let best = 0;
    let bestD = Infinity;
    for (const n of map.navNodes) {
      const d = Math.hypot(n.x - this.position.x, n.z - this.position.z);
      if (d < bestD) {
        bestD = d;
        best = n.id;
      }
    }
    return best;
  }

  /** Leaves a leg of the nav graph that turned out to be blocked, e.g. after being pushed off the route by a fight. */
  private recoverWhenStuck(dt: number, moveX: number, moveZ: number, map: MapDefinition): void {
    this.stuckTimer += dt;
    if (this.stuckTimer < 0.8) return;
    const moved = Math.hypot(this.position.x - this.stuckX, this.position.z - this.stuckZ);
    if (moved < 0.5 && Math.hypot(moveX, moveZ) > 1) {
      const cur = map.navNodes[this.currentNavId];
      const options = map.navNodes
        .filter((n) => n.id !== this.currentNavId && Math.abs(n.y - this.position.y) < 1.5)
        .sort((a, b) => this.flatDistance(a) - this.flatDistance(b))
        .slice(0, 3)
        .map((n) => n.id);
      const pool = options.length > 0 ? options : (cur?.neighbors ?? [0]);
      this.currentNavId = pool[Math.floor(Math.random() * pool.length)];
    }
    this.stuckTimer = 0;
    this.stuckX = this.position.x;
    this.stuckZ = this.position.z;
  }

  private flatDistance(p: { x: number; z: number }): number {
    return Math.hypot(p.x - this.position.x, p.z - this.position.z);
  }

  private chooseNextNav(map: MapDefinition, playerPos: THREE.Vector3): number {
    const cur = map.navNodes[this.currentNavId];
    if (!cur || cur.neighbors.length === 0) return 0;

    if (this.role === 'sniper') {
      const sniperNeighbors = cur.neighbors.filter((id) => map.navNodes[id]?.isSniperSpot);
      if (sniperNeighbors.length > 0 && Math.random() < 0.7) {
        return sniperNeighbors[Math.floor(Math.random() * sniperNeighbors.length)];
      }
    }

    if (this.role === 'breacher' && Math.random() < 0.65) {
      let closest = cur.neighbors[0];
      let minD = Infinity;
      for (const nid of cur.neighbors) {
        const n = map.navNodes[nid];
        const d = Math.hypot(n.x - playerPos.x, n.z - playerPos.z);
        if (d < minD) {
          minD = d;
          closest = nid;
        }
      }
      return closest;
    }

    return cur.neighbors[Math.floor(Math.random() * cur.neighbors.length)];
  }

  private syncVisual(): void {
    this.visual.root.position.copy(this.position);
    this.visual.root.rotation.y = this.yaw;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.visual.root);
  }
}
