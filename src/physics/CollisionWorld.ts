import * as THREE from 'three';

export interface BoxCollider {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  vaultable?: boolean;
  isWallKickable?: boolean;
}

export interface RampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  axis: 'x' | 'z';
}

export interface JumpPad {
  x: number;
  y: number;
  z: number;
  radius: number;
  boostY: number;
  boostX: number;
  boostZ: number;
}

export interface MoveResult {
  grounded: boolean;
  steppedUp: number;
  hitWallNormal: THREE.Vector3 | null;
  vaultTargetY: number | null;
  jumpPad: JumpPad | null;
}

const EPS = 0.001;
const MAX_STEP_UP = 0.48;

export class CollisionWorld {
  public boxes: BoxCollider[] = [];
  public ramps: RampCollider[] = [];
  public jumpPads: JumpPad[] = [];
  public killPlaneY = -14;
  public bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };

  private scratchNormal = new THREE.Vector3();

  clear(): void {
    this.boxes = [];
    this.ramps = [];
    this.jumpPads = [];
    this.killPlaneY = -14;
  }

  addBox(box: BoxCollider): void {
    this.boxes.push(box);
  }

  addRamp(ramp: RampCollider): void {
    this.ramps.push(ramp);
  }

  addJumpPad(pad: JumpPad): void {
    this.jumpPads.push(pad);
  }

  getRampHeightAt(x: number, z: number, currentY: number): number | null {
    let bestY: number | null = null;
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      if (x >= r.minX - 0.25 && x <= r.maxX + 0.25 && z >= r.minZ - 0.25 && z <= r.maxZ + 0.25) {
        const t =
          r.axis === 'x'
            ? THREE.MathUtils.clamp((x - r.minX) / Math.max(0.01, r.maxX - r.minX), 0, 1)
            : THREE.MathUtils.clamp((z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ), 0, 1);
        const ry = r.yStart + (r.yEnd - r.yStart) * t;
        if (ry <= currentY + MAX_STEP_UP + 0.15 && (bestY === null || ry > bestY)) {
          bestY = ry;
        }
      }
    }
    return bestY;
  }

  hasHeadroom(x: number, feetY: number, z: number, radius: number, height: number): boolean {
    const minX = x - radius;
    const maxX = x + radius;
    const minY = feetY + 0.05;
    const maxY = feetY + height;
    const minZ = z - radius;
    const maxZ = z + radius;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (
        maxX > b.minX + EPS &&
        minX < b.maxX - EPS &&
        maxY > b.minY + EPS &&
        minY < b.maxY - EPS &&
        maxZ > b.minZ + EPS &&
        minZ < b.maxZ - EPS
      ) {
        return false;
      }
    }
    return true;
  }

  resolveMovement(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    radius: number,
    height: number,
    dt: number
  ): MoveResult {
    let grounded = false;
    let steppedUp = 0;
    let hitWall = false;
    let vaultTargetY: number | null = null;
    this.scratchNormal.set(0, 0, 0);

    // 1. Move X
    pos.x += vel.x * dt;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!this.overlaps(pos.x, pos.y, pos.z, radius, height, b)) continue;

      const stepDelta = b.maxY - pos.y;
      if (stepDelta > 0 && stepDelta <= MAX_STEP_UP && this.hasHeadroom(pos.x, b.maxY, pos.z, radius * 0.92, height)) {
        pos.y = b.maxY;
        steppedUp = Math.max(steppedUp, stepDelta);
        grounded = true;
        continue;
      }

      if (stepDelta > MAX_STEP_UP && stepDelta <= 2.15 && b.vaultable !== false) {
        const probeX = pos.x + Math.sign(vel.x) * (radius + 0.35);
        if (this.hasHeadroom(probeX, b.maxY + 0.02, pos.z, radius * 0.85, 1.5)) {
          vaultTargetY = b.maxY;
        }
      }

      if (vel.x > 0) {
        pos.x = b.minX - radius - EPS;
        this.scratchNormal.x = -1;
      } else if (vel.x < 0) {
        pos.x = b.maxX + radius + EPS;
        this.scratchNormal.x = 1;
      } else {
        const dLeft = Math.abs(pos.x - (b.minX - radius));
        const dRight = Math.abs(pos.x - (b.maxX + radius));
        pos.x = dLeft < dRight ? b.minX - radius - EPS : b.maxX + radius + EPS;
      }
      vel.x = 0;
      hitWall = true;
    }

    // 2. Move Z
    pos.z += vel.z * dt;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!this.overlaps(pos.x, pos.y, pos.z, radius, height, b)) continue;

      const stepDelta = b.maxY - pos.y;
      if (stepDelta > 0 && stepDelta <= MAX_STEP_UP && this.hasHeadroom(pos.x, b.maxY, pos.z, radius * 0.92, height)) {
        pos.y = b.maxY;
        steppedUp = Math.max(steppedUp, stepDelta);
        grounded = true;
        continue;
      }

      if (stepDelta > MAX_STEP_UP && stepDelta <= 2.15 && b.vaultable !== false) {
        const probeZ = pos.z + Math.sign(vel.z) * (radius + 0.35);
        if (this.hasHeadroom(pos.x, b.maxY + 0.02, probeZ, radius * 0.85, 1.5)) {
          vaultTargetY = b.maxY;
        }
      }

      if (vel.z > 0) {
        pos.z = b.minZ - radius - EPS;
        this.scratchNormal.z = -1;
      } else if (vel.z < 0) {
        pos.z = b.maxZ + radius + EPS;
        this.scratchNormal.z = 1;
      } else {
        const dBack = Math.abs(pos.z - (b.minZ - radius));
        const dFront = Math.abs(pos.z - (b.maxZ + radius));
        pos.z = dBack < dFront ? b.minZ - radius - EPS : b.maxZ + radius + EPS;
      }
      vel.z = 0;
      hitWall = true;
    }

    // 3. Move Y
    pos.y += vel.y * dt;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!this.overlaps(pos.x, pos.y, pos.z, radius, height, b)) continue;
      if (vel.y <= 0) {
        pos.y = b.maxY;
        vel.y = 0;
        grounded = true;
      } else {
        pos.y = b.minY - height - EPS;
        vel.y = 0;
      }
    }

    // 4. Ramp projection
    const rampY = this.getRampHeightAt(pos.x, pos.z, pos.y);
    if (rampY !== null && pos.y <= rampY + 0.18 && vel.y <= 0.5) {
      if (pos.y < rampY) {
        steppedUp = Math.max(steppedUp, rampY - pos.y);
      }
      pos.y = rampY;
      vel.y = 0;
      grounded = true;
    }

    // 5. Probe ground epsilon if barely above surface
    if (!grounded && vel.y <= 0.05) {
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (
          pos.x + radius > b.minX + EPS &&
          pos.x - radius < b.maxX - EPS &&
          pos.z + radius > b.minZ + EPS &&
          pos.z - radius < b.maxZ - EPS &&
          Math.abs(pos.y - b.maxY) < 0.035
        ) {
          pos.y = b.maxY;
          grounded = true;
          break;
        }
      }
    }

    // 6. Jump pad check
    let triggeredPad: JumpPad | null = null;
    for (let i = 0; i < this.jumpPads.length; i++) {
      const pad = this.jumpPads[i];
      const dx = pos.x - pad.x;
      const dz = pos.z - pad.z;
      if (dx * dx + dz * dz <= pad.radius * pad.radius && Math.abs(pos.y - pad.y) < 0.85) {
        triggeredPad = pad;
        break;
      }
    }

    if (hitWall) {
      this.scratchNormal.normalize();
    }

    return {
      grounded,
      steppedUp,
      hitWallNormal: hitWall ? this.scratchNormal : null,
      vaultTargetY,
      jumpPad: triggeredPad,
    };
  }

  probeNearbyWall(pos: THREE.Vector3, radius: number, height: number, maxDist: number): THREE.Vector3 | null {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (let d = 0; d < dirs.length; d++) {
      const px = pos.x + dirs[d][0] * (radius + maxDist);
      const pz = pos.z + dirs[d][1] * (radius + maxDist);
      for (let i = 0; i < this.boxes.length; i++) {
        const b = this.boxes[i];
        if (b.maxY - b.minY < 1.2) continue;
        if (
          px >= b.minX &&
          px <= b.maxX &&
          pz >= b.minZ &&
          pz <= b.maxZ &&
          pos.y + height * 0.7 > b.minY &&
          pos.y + 0.3 < b.maxY
        ) {
          return this.scratchNormal.set(-dirs[d][0], 0, -dirs[d][1]);
        }
      }
    }
    return null;
  }

  hasLineOfSight(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return true;
    const inv = 1 / dist;
    const dirX = dx * inv;
    const dirY = dy * inv;
    const dirZ = dz * inv;
    for (let i = 0; i < this.boxes.length; i++) {
      const t = intersectRayBox(a.x, a.y, a.z, dirX, dirY, dirZ, this.boxes[i]);
      if (t !== null && t > 0.05 && t < dist - 0.15) {
        return false;
      }
    }
    return true;
  }

  private overlaps(x: number, y: number, z: number, r: number, h: number, b: BoxCollider): boolean {
    return (
      x + r > b.minX + EPS &&
      x - r < b.maxX - EPS &&
      y + h > b.minY + EPS &&
      y < b.maxY - EPS &&
      z + r > b.minZ + EPS &&
      z - r < b.maxZ - EPS
    );
  }
}

export function intersectRayBox(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  box: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }
): number | null {
  let tmin = -Infinity;
  let tmax = Infinity;

  if (Math.abs(dx) > 1e-8) {
    const tx1 = (box.minX - ox) / dx;
    const tx2 = (box.maxX - ox) / dx;
    tmin = Math.max(tmin, Math.min(tx1, tx2));
    tmax = Math.min(tmax, Math.max(tx1, tx2));
  } else if (ox < box.minX || ox > box.maxX) {
    return null;
  }

  if (Math.abs(dy) > 1e-8) {
    const ty1 = (box.minY - oy) / dy;
    const ty2 = (box.maxY - oy) / dy;
    tmin = Math.max(tmin, Math.min(ty1, ty2));
    tmax = Math.min(tmax, Math.max(ty1, ty2));
  } else if (oy < box.minY || oy > box.maxY) {
    return null;
  }

  if (Math.abs(dz) > 1e-8) {
    const tz1 = (box.minZ - oz) / dz;
    const tz2 = (box.maxZ - oz) / dz;
    tmin = Math.max(tmin, Math.min(tz1, tz2));
    tmax = Math.min(tmax, Math.max(tz1, tz2));
  } else if (oz < box.minZ || oz > box.maxZ) {
    return null;
  }

  if (tmax < 0 || tmin > tmax) return null;
  return tmin >= 0 ? tmin : tmax;
}
