import * as THREE from 'three';
import { CollisionWorld, intersectRayBox } from './CollisionWorld';

export interface HitboxTarget {
  id: string;
  kind: 'bot' | 'zombie' | 'remote_player' | 'parcours_target';
  alive: boolean;
  headBox: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
  bodyBox: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
}

export interface RayEntityHit {
  targetId: string;
  kind: HitboxTarget['kind'];
  isHeadshot: boolean;
  distance: number;
  point: THREE.Vector3;
}

export interface ShotRayResult {
  worldDistance: number;
  worldHitPoint: THREE.Vector3;
  worldHitNormal: THREE.Vector3;
  hitWorld: boolean;
  entityHits: RayEntityHit[];
}

export class Raycaster {
  static castShot(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    maxRange: number,
    world: CollisionWorld,
    targets: HitboxTarget[],
    maxPenetrations = 1
  ): ShotRayResult {
    let worldDist = maxRange;
    let hitWorld = false;
    const hitNormal = new THREE.Vector3(0, 1, 0);

    for (let i = 0; i < world.boxes.length; i++) {
      const b = world.boxes[i];
      const t = intersectRayBox(origin.x, origin.y, origin.z, direction.x, direction.y, direction.z, b);
      if (t !== null && t > 0.02 && t < worldDist) {
        worldDist = t;
        hitWorld = true;
        const hx = origin.x + direction.x * t;
        const hy = origin.y + direction.y * t;
        const hz = origin.z + direction.z * t;
        const eps = 0.02;
        if (Math.abs(hx - b.minX) < eps) hitNormal.set(-1, 0, 0);
        else if (Math.abs(hx - b.maxX) < eps) hitNormal.set(1, 0, 0);
        else if (Math.abs(hy - b.minY) < eps) hitNormal.set(0, -1, 0);
        else if (Math.abs(hy - b.maxY) < eps) hitNormal.set(0, 1, 0);
        else if (Math.abs(hz - b.minZ) < eps) hitNormal.set(0, 0, -1);
        else hitNormal.set(0, 0, 1);
      }
    }

    const rawHits: RayEntityHit[] = [];
    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      if (!tgt.alive) continue;
      const tHead = intersectRayBox(
        origin.x,
        origin.y,
        origin.z,
        direction.x,
        direction.y,
        direction.z,
        tgt.headBox
      );
      if (tHead !== null && tHead > 0.05 && tHead < worldDist) {
        rawHits.push({
          targetId: tgt.id,
          kind: tgt.kind,
          isHeadshot: true,
          distance: tHead,
          point: new THREE.Vector3(
            origin.x + direction.x * tHead,
            origin.y + direction.y * tHead,
            origin.z + direction.z * tHead
          ),
        });
        continue;
      }
      const tBody = intersectRayBox(
        origin.x,
        origin.y,
        origin.z,
        direction.x,
        direction.y,
        direction.z,
        tgt.bodyBox
      );
      if (tBody !== null && tBody > 0.05 && tBody < worldDist) {
        rawHits.push({
          targetId: tgt.id,
          kind: tgt.kind,
          isHeadshot: false,
          distance: tBody,
          point: new THREE.Vector3(
            origin.x + direction.x * tBody,
            origin.y + direction.y * tBody,
            origin.z + direction.z * tBody
          ),
        });
      }
    }

    rawHits.sort((a, b) => a.distance - b.distance);
    const entityHits = rawHits.slice(0, Math.max(1, maxPenetrations));

    const endDist =
      entityHits.length > 0 && maxPenetrations === 1 ? entityHits[0].distance : worldDist;

    return {
      worldDistance: worldDist,
      worldHitPoint: new THREE.Vector3(
        origin.x + direction.x * endDist,
        origin.y + direction.y * endDist,
        origin.z + direction.z * endDist
      ),
      worldHitNormal: hitNormal,
      hitWorld: hitWorld && (entityHits.length === 0 || maxPenetrations > 1),
      entityHits,
    };
  }
}
