import * as THREE from 'three';
import { clamp } from '../core/Rng';
import type { Surface } from '../core/types';

export interface Box {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}
export interface BoxCollider extends Box {
  vaultable?: boolean;
  surface?: Surface;
  /** Glass and wire: blocks bodies, not sight. */
  seeThrough?: boolean;
  /** Set when the collider belongs to something that can be destroyed. */
  breakId?: number;
  disabled?: boolean;
  /** Displacement of a moving collider during the last tick. */
  moveX?: number;
  moveY?: number;
  moveZ?: number;
}
export interface RampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  axis: 'x' | 'z';
  surface?: Surface;
  /** Piece of a banked bend: it also rises across its axis, per metre from its middle, but never higher than `top`. */
  tilt?: { across: number; top: number };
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
  wall: boolean;
  wallX: number;
  wallZ: number;
  vaultY: number | null;
  /** Outward normal of the edge that can be climbed. */
  vaultX: number;
  vaultZ: number;
  jumpPad: JumpPad | null;
  surface: Surface;
  ground: BoxCollider | null;
  ceiling: boolean;
}
export interface RayHit {
  t: number;
  nx: number;
  ny: number;
  nz: number;
  box: BoxCollider | null;
  surface: Surface;
}

const EPS = 0.001;
export const MAX_STEP = 0.48;
export const VAULT_REACH = 2.15;
/** Whoever climbs needs room to crouch up there. */
export const VAULT_ROOM = 1.1;
const RAMP_THICK = 0.3;
/** Overlap that still counts as touching from outside. Whoever is deeper in a box walks out instead of being thrown to its far side. */
const SLOP = 0.12;
/** Corners that stand in the way by less than this do not count as a wall. */
const GRAZE = 0.08;
const CELL = 4;
/** The feet hold on to a ramp this far beside it. */
const RAMP_EDGE = 0.25;
const NONE: readonly RampCollider[] = [];

/** Axis-aligned boxes and ramps in a 2D hash grid. */
export class CollisionWorld {
  public boxes: BoxCollider[] = [];
  public ramps: RampCollider[] = [];
  public jumpPads: JumpPad[] = [];
  /** Colliders that change position every tick. Kept outside the grid. */
  public dynamic: BoxCollider[] = [];
  public killPlaneY = -14;
  public bounds = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };

  private grid = new Map<number, number[]>();
  /** Ramps by cell, a little wider than they are: a banked bend is made of hundreds. */
  private slopes = new Map<number, RampCollider[]>();
  private stamp: number[] = [];
  private mark = 0;
  private near: BoxCollider[] = [];
  private crossed = new Set<RampCollider>();
  private result: MoveResult = {
    grounded: false,
    steppedUp: 0,
    wall: false,
    wallX: 0,
    wallZ: 0,
    vaultY: null,
    vaultX: 0,
    vaultZ: 0,
    jumpPad: null,
    surface: 'concrete',
    ground: null,
    ceiling: false,
  };

  clear(): void {
    this.boxes = [];
    this.ramps = [];
    this.jumpPads = [];
    this.dynamic = [];
    this.grid.clear();
    this.slopes.clear();
    this.stamp = [];
    this.killPlaneY = -14;
  }

  addBox(b: BoxCollider): BoxCollider {
    const idx = this.boxes.length;
    this.boxes.push(b);
    this.stamp.push(0);
    // Huge ground slabs would fill thousands of cells; clip them to the playable area
    const x0 = Math.floor(clamp(b.minX, this.bounds.minX - 12, this.bounds.maxX + 12) / CELL);
    const x1 = Math.floor(clamp(b.maxX, this.bounds.minX - 12, this.bounds.maxX + 12) / CELL);
    const z0 = Math.floor(clamp(b.minZ, this.bounds.minZ - 12, this.bounds.maxZ + 12) / CELL);
    const z1 = Math.floor(clamp(b.maxZ, this.bounds.minZ - 12, this.bounds.maxZ + 12) / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const k = key(x, z);
        const list = this.grid.get(k);
        if (list) list.push(idx);
        else this.grid.set(k, [idx]);
      }
    }
    return b;
  }
  addDynamic(b: BoxCollider): BoxCollider {
    this.dynamic.push(b);
    return b;
  }
  addRamp(r: RampCollider): void {
    this.ramps.push(r);
    const at = (v: number) => Math.floor(v / CELL);
    for (let x = at(r.minX - RAMP_EDGE); x <= at(r.maxX + RAMP_EDGE); x++)
      for (let z = at(r.minZ - RAMP_EDGE); z <= at(r.maxZ + RAMP_EDGE); z++) {
        const list = this.slopes.get(key(x, z));
        if (list) list.push(r);
        else this.slopes.set(key(x, z), [r]);
      }
  }
  /** Ramps that may lie under or over a point. */
  rampsAt(x: number, z: number): readonly RampCollider[] {
    return this.slopes.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? NONE;
  }
  addJumpPad(p: JumpPad): void {
    this.jumpPads.push(p);
  }

  /** Colliders whose cells touch the area. The array is reused by the next call. */
  query(minX: number, maxX: number, minZ: number, maxZ: number): BoxCollider[] {
    const out = this.near;
    out.length = 0;
    this.mark++;
    const x1 = Math.floor(maxX / CELL);
    const z1 = Math.floor(maxZ / CELL);
    for (let x = Math.floor(minX / CELL); x <= x1; x++) {
      for (let z = Math.floor(minZ / CELL); z <= z1; z++) {
        const list = this.grid.get(key(x, z));
        if (!list) continue;
        for (const i of list) {
          if (this.stamp[i] === this.mark) continue;
          this.stamp[i] = this.mark;
          if (!this.boxes[i].disabled) out.push(this.boxes[i]);
        }
      }
    }
    for (const d of this.dynamic) if (!d.disabled) out.push(d);
    return out;
  }

  rampY(r: RampCollider, x: number, z: number): number {
    const t = r.axis === 'x' ? (x - r.minX) / (r.maxX - r.minX) : (z - r.minZ) / (r.maxZ - r.minZ);
    if (r.tilt) {
      // Goes on beyond its edges, so that the pieces of a bend flow into each other
      const v = r.axis === 'x' ? z - (r.minZ + r.maxZ) / 2 : x - (r.minX + r.maxX) / 2;
      return Math.min(r.tilt.top, r.yStart + (r.yEnd - r.yStart) * t + r.tilt.across * v);
    }
    return r.yStart + (r.yEnd - r.yStart) * clamp(t, 0, 1);
  }

  getRampHeightAt(x: number, z: number, y: number): number | null {
    let best: number | null = null;
    for (const r of this.rampsAt(x, z)) {
      if (x < r.minX - RAMP_EDGE || x > r.maxX + RAMP_EDGE || z < r.minZ - RAMP_EDGE || z > r.maxZ + RAMP_EDGE) continue;
      const ry = this.rampY(r, x, z);
      if (ry <= y + MAX_STEP + 0.15 && (best === null || ry > best)) best = ry;
    }
    return best;
  }

  /** Lowest ramp underside above the feet, or null. */
  private rampCeiling(x: number, z: number, y: number): number | null {
    let best: number | null = null;
    for (const r of this.rampsAt(x, z)) {
      if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
      const top = this.rampY(r, x, z);
      if (top <= y + MAX_STEP + 0.15) continue;
      const under = top - RAMP_THICK;
      if (best === null || under < best) best = under;
    }
    return best;
  }

  hasHeadroom(x: number, y: number, z: number, radius: number, height: number): boolean {
    const y0 = y + 0.05;
    const y1 = y + height;
    for (const b of this.query(x - radius, x + radius, z - radius, z + radius)) {
      if (
        x + radius > b.minX + EPS &&
        x - radius < b.maxX - EPS &&
        y1 > b.minY + EPS &&
        y0 < b.maxY - EPS &&
        z + radius > b.minZ + EPS &&
        z - radius < b.maxZ - EPS
      )
        return false;
    }
    const c = this.rampCeiling(x, z, y);
    return c === null || y1 <= c;
  }

  /** `snap` keeps the feet on a ramp that falls away under them. Somebody in the air lands when they touch it, not before. */
  resolveMovement(pos: THREE.Vector3, vel: THREE.Vector3, radius: number, height: number, dt: number, snap = true): MoveResult {
    const res = this.result;
    res.grounded = res.wall = res.ceiling = false;
    res.steppedUp = 0;
    res.wallX = res.wallZ = 0;
    res.vaultY = null;
    res.jumpPad = null;
    res.ground = null;
    res.surface = 'concrete';

    this.moveAxis(pos, vel, radius, height, dt, 'x', res);
    this.moveAxis(pos, vel, radius, height, dt, 'z', res);

    const from = pos.y;
    pos.y += vel.y * dt;
    for (const b of this.query(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius)) {
      if (!overlaps(pos.x, pos.y, pos.z, radius, height, b)) continue;
      // Decide by where the body came from, not by its speed: a rising lift must not push it down
      if (b.maxY - from <= SLOP + Math.max(0, b.moveY ?? 0)) {
        pos.y = b.maxY;
        vel.y = Math.max(0, b.moveY ? b.moveY / dt : 0);
        res.grounded = true;
        res.ground = b;
        res.surface = b.surface ?? 'concrete';
      } else if (vel.y > 0 && from + height - b.minY <= SLOP) {
        pos.y = Math.max(from, b.minY - height - EPS);
        vel.y = 0;
        res.ceiling = true;
      }
    }
    if (vel.y > 0) {
      const c = this.rampCeiling(pos.x, pos.z, pos.y);
      if (c !== null && pos.y + height > c) {
        pos.y = Math.max(from, c - height - EPS);
        vel.y = 0;
        res.ceiling = true;
      }
    }

    const ry = this.getRampHeightAt(pos.x, pos.z, pos.y);
    // Where a box is higher than the ramp next to it, the feet stay on the box
    if (ry !== null && (pos.y <= ry || (snap && !res.grounded && pos.y <= ry + 0.18)) && vel.y <= 0.5) {
      if (pos.y < ry) res.steppedUp += ry - pos.y;
      pos.y = ry;
      vel.y = 0;
      res.grounded = true;
      res.surface =
        this.rampsAt(pos.x, pos.z).find((r) => pos.x >= r.minX && pos.x <= r.maxX && pos.z >= r.minZ && pos.z <= r.maxZ)?.surface ??
        'concrete';
    }

    if (!res.grounded && vel.y <= 0.05) {
      for (const b of this.query(pos.x - radius, pos.x + radius, pos.z - radius, pos.z + radius)) {
        if (
          pos.x + radius > b.minX + EPS &&
          pos.x - radius < b.maxX - EPS &&
          pos.z + radius > b.minZ + EPS &&
          pos.z - radius < b.maxZ - EPS &&
          Math.abs(pos.y - b.maxY) < 0.035
        ) {
          pos.y = b.maxY;
          res.grounded = true;
          res.ground = b;
          res.surface = b.surface ?? 'concrete';
          break;
        }
      }
    }

    for (const pad of this.jumpPads) {
      const dx = pos.x - pad.x;
      const dz = pos.z - pad.z;
      if (dx * dx + dz * dz <= pad.radius * pad.radius && Math.abs(pos.y - pad.y) < 0.85) {
        res.jumpPad = pad;
        break;
      }
    }
    return res;
  }

  private moveAxis(pos: THREE.Vector3, vel: THREE.Vector3, r: number, h: number, dt: number, axis: 'x' | 'z', res: MoveResult): void {
    const from = pos[axis];
    const v = vel[axis];
    const side = axis === 'x' ? 'z' : 'x';
    pos[axis] += v * dt;
    const hits = this.query(pos.x - r, pos.x + r, pos.z - r, pos.z + r).slice();
    for (const b of hits) {
      if (!overlaps(pos.x, pos.y, pos.z, r, h, b)) continue;
      const rise = b.maxY - pos.y;
      if (rise > 0 && rise <= MAX_STEP && this.hasHeadroom(pos.x, b.maxY, pos.z, r * 0.92, h)) {
        pos.y = b.maxY;
        res.steppedUp += rise;
        res.grounded = true;
        res.ground = b;
        res.surface = b.surface ?? 'concrete';
        continue;
      }
      const lo = axis === 'x' ? b.minX : b.minZ;
      const hi = axis === 'x' ? b.maxX : b.maxZ;
      let n: number;
      if (v > 0) n = -1;
      else if (v < 0) n = 1;
      else n = Math.abs(from - (lo - r)) < Math.abs(from - (hi + r)) ? -1 : 1;
      const back = n < 0 ? lo - r - EPS : hi + r + EPS;
      if (Math.abs(back - from) > Math.abs(v * dt) + SLOP + Math.abs((axis === 'x' ? b.moveX : b.moveZ) ?? 0)) {
        // Already in the box: every way is open but the one further in
        const [near, far] = [from + r - lo, hi + r - from];
        const across = axis === 'x' ? Math.min(pos.z + r - b.minZ, b.maxZ + r - pos.z) : Math.min(pos.x + r - b.minX, b.maxX + r - pos.x);
        if (Math.min(near, far) < Math.min(across, rise, pos.y + h - b.minY) && near < far === v > 0) {
          pos[axis] = from;
          vel[axis] = 0;
        }
        continue;
      }
      if (v !== 0) {
        // A shoulder that touches a corner slips past it, instead of stopping the whole body dead
        const left = axis === 'x' ? b.minZ - pos.z - r : b.minX - pos.x - r;
        const right = axis === 'x' ? b.maxZ - pos.z + r : b.maxX - pos.x + r;
        const aside = -left < right ? left - EPS : right + EPS;
        if (
          Math.abs(aside) <= GRAZE &&
          this.hasHeadroom(pos.x + (side === 'x' ? aside : 0), pos.y, pos.z + (side === 'z' ? aside : 0), r, h)
        ) {
          const most = Math.abs(v * dt);
          pos[side] += clamp(aside, -most, most);
          if (Math.abs(aside) > most) pos[axis] = back;
          continue;
        }
      }
      if (rise > MAX_STEP && rise <= VAULT_REACH && b.vaultable !== false) {
        const reach = -n * (r + 0.35);
        const px = pos.x + (axis === 'x' ? reach : 0);
        const pz = pos.z + (axis === 'z' ? reach : 0);
        const free = (x: number, z: number) => this.hasHeadroom(x, b.maxY + 0.02, z, r * 0.85, VAULT_ROOM);
        // Room on the edge and on the way up
        if (free(px, pz) && free(pos.x, pos.z)) {
          res.vaultY = b.maxY;
          res.vaultX = axis === 'x' ? n : 0;
          res.vaultZ = axis === 'z' ? n : 0;
        }
      }
      pos[axis] = back;
      vel[axis] = 0;
      res.wall = true;
      if (axis === 'x') res.wallX = n;
      else res.wallZ = n;
    }
    // Low end of a ramp seen from below or from the side
    const c = this.rampCeiling(pos.x, pos.z, pos.y);
    if (c !== null && pos.y + h > c && v !== 0) {
      pos[axis] = from;
      vel[axis] = 0;
      res.wall = true;
      if (axis === 'x') res.wallX = -Math.sign(v);
      else res.wallZ = -Math.sign(v);
    }
  }

  /** Rise per metre of the ramp under the feet, along x and z. */
  slopeAt(x: number, y: number, z: number, out: { x: number; z: number }): void {
    out.x = out.z = 0;
    for (const r of this.rampsAt(x, z)) {
      if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
      const run = r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ;
      const k = (r.yEnd - r.yStart) / run;
      if (Math.abs(this.rampY(r, x, z) - y) > 0.3) continue;
      out[r.axis] = k;
      if (r.tilt) out[r.axis === 'x' ? 'z' : 'x'] = r.tilt.across;
      return;
    }
  }

  /** Outward normal of a tall wall next to the body. */
  probeWall(pos: THREE.Vector3, radius: number, height: number, dist: number, out: THREE.Vector3): boolean {
    for (let d = 0; d < 4; d++) {
      const dx = d === 0 ? 1 : d === 1 ? -1 : 0;
      const dz = d === 2 ? 1 : d === 3 ? -1 : 0;
      const px = pos.x + dx * (radius + dist);
      const pz = pos.z + dz * (radius + dist);
      for (const b of this.query(Math.min(px, pos.x), Math.max(px, pos.x), Math.min(pz, pos.z), Math.max(pz, pos.z))) {
        if (b.maxY - b.minY < 1.2) continue;
        if (px >= b.minX && px <= b.maxX && pz >= b.minZ && pz <= b.maxZ && pos.y + height * 0.7 > b.minY && pos.y + 0.3 < b.maxY) {
          out.set(-dx, 0, -dz);
          return true;
        }
      }
    }
    return false;
  }

  /** Nearest hit along a normalized direction. `sight` ignores glass and wire. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, sight = false): RayHit | null {
    let t = max;
    let hit: BoxCollider | null = null;
    const test = (b: BoxCollider) => {
      if (b.disabled || (sight && b.seeThrough)) return;
      const h = rayBox(ox, oy, oz, dx, dy, dz, b);
      if (h !== null && h > 0.02 && h < t) {
        t = h;
        hit = b;
      }
    };
    // Walk the grid cell by cell and stop as soon as the hit lies in a visited cell
    this.mark++;
    let cx = Math.floor(ox / CELL);
    let cz = Math.floor(oz / CELL);
    const sx = dx > 0 ? 1 : -1;
    const sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity;
    const tdz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tx = Math.abs(dx) > 1e-9 ? ((cx + (dx > 0 ? 1 : 0)) * CELL - ox) / dx : Infinity;
    let tz = Math.abs(dz) > 1e-9 ? ((cz + (dz > 0 ? 1 : 0)) * CELL - oz) / dz : Infinity;
    let entered = 0;
    const slopes = this.crossed;
    slopes.clear();
    for (let i = 0; i < 160 && entered < t; i++) {
      const list = this.grid.get(key(cx, cz));
      if (list) {
        for (const idx of list) {
          if (this.stamp[idx] === this.mark) continue;
          this.stamp[idx] = this.mark;
          test(this.boxes[idx]);
        }
      }
      for (const r of this.slopes.get(key(cx, cz)) ?? NONE) slopes.add(r);
      if (tx < tz) {
        entered = tx;
        tx += tdx;
        cx += sx;
      } else {
        entered = tz;
        tz += tdz;
        cz += sz;
      }
    }
    for (const d of this.dynamic) test(d);

    let ramp: RampCollider | null = null;
    let rnx = 0;
    let rny = 1;
    let rnz = 0;
    for (const r of slopes) {
      const run = r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ;
      const slope = (r.yEnd - r.yStart) / run;
      const across = r.tilt?.across ?? 0;
      // Plane y = yStart + slope * (u - uMin) + across * (v - vMid)
      const u0 = r.axis === 'x' ? ox - r.minX : oz - r.minZ;
      const du = r.axis === 'x' ? dx : dz;
      const dv = r.axis === 'x' ? dz : dx;
      const v0 = r.axis === 'x' ? oz - (r.minZ + r.maxZ) / 2 : ox - (r.minX + r.maxX) / 2;
      const denom = dy - slope * du - across * dv;
      if (Math.abs(denom) < 1e-9) continue;
      const th = (r.yStart + slope * u0 + across * v0 - oy) / denom;
      if (th <= 0.02 || th >= t) continue;
      const hx = ox + dx * th;
      const hz = oz + dz * th;
      if (hx < r.minX || hx > r.maxX || hz < r.minZ || hz > r.maxZ) continue;
      if (r.tilt && oy + dy * th > r.tilt.top) continue;
      t = th;
      ramp = r;
      const inv = 1 / Math.hypot(slope, across, 1);
      const side = denom < 0 ? 1 : -1;
      rnx = -(r.axis === 'x' ? slope : across) * inv * side;
      rnz = -(r.axis === 'z' ? slope : across) * inv * side;
      rny = inv * side;
    }
    if (ramp) return { t, nx: rnx, ny: rny, nz: rnz, box: null, surface: ramp.surface ?? 'concrete' };
    if (!hit) return null;
    const b = hit as BoxCollider;
    const hx = ox + dx * t;
    const hy = oy + dy * t;
    const hz = oz + dz * t;
    const faces: [number, number, number, number][] = [
      [Math.abs(hx - b.minX), -1, 0, 0],
      [Math.abs(hx - b.maxX), 1, 0, 0],
      [Math.abs(hy - b.minY), 0, -1, 0],
      [Math.abs(hy - b.maxY), 0, 1, 0],
      [Math.abs(hz - b.minZ), 0, 0, -1],
      [Math.abs(hz - b.maxZ), 0, 0, 1],
    ];
    faces.sort((p, q) => p[0] - q[0]);
    return { t, nx: faces[0][1], ny: faces[0][2], nz: faces[0][3], box: b, surface: b.surface ?? 'concrete' };
  }

  canSee(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.05) return true;
    return this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.1, true) === null;
  }

  /** Floor below a point, null over a drop. */
  floorBelow(x: number, y: number, z: number, max = 30): number | null {
    const h = this.raycast(x, y, z, 0, -1, 0, max);
    return h ? y - h.t : null;
  }
}

function key(x: number, z: number): number {
  return (x + 512) * 1024 + (z + 512);
}

function overlaps(x: number, y: number, z: number, r: number, h: number, b: Box): boolean {
  return (
    x + r > b.minX + EPS && x - r < b.maxX - EPS && y + h > b.minY + EPS && y < b.maxY - EPS && z + r > b.minZ + EPS && z - r < b.maxZ - EPS
  );
}

/** Slab test. Returns the entry distance, or the exit distance from inside. */
export function rayBox(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, b: Box): number | null {
  let lo = -Infinity;
  let hi = Infinity;
  if (Math.abs(dx) > 1e-8) {
    const a = (b.minX - ox) / dx;
    const c = (b.maxX - ox) / dx;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  } else if (ox < b.minX || ox > b.maxX) return null;
  if (Math.abs(dy) > 1e-8) {
    const a = (b.minY - oy) / dy;
    const c = (b.maxY - oy) / dy;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  } else if (oy < b.minY || oy > b.maxY) return null;
  if (Math.abs(dz) > 1e-8) {
    const a = (b.minZ - oz) / dz;
    const c = (b.maxZ - oz) / dz;
    lo = Math.max(lo, Math.min(a, c));
    hi = Math.min(hi, Math.max(a, c));
  } else if (oz < b.minZ || oz > b.maxZ) return null;
  if (hi < 0 || lo > hi) return null;
  return lo >= 0 ? lo : hi;
}
