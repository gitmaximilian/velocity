import type { Vec3 } from '../core/types';
import type { World } from '../maps/World';
import { rayBox } from '../physics/CollisionWorld';
import { damageAt, tierMult, type WeaponStats } from '../weapons/Gunsmith';
import type { Actor } from './Actor';
import type { ShotEnd } from './events';

export interface Hit {
  actor: Actor;
  dmg: number;
  head: boolean;
  legs: boolean;
  p: Vec3;
  wall: boolean;
}
export interface ShotTrace {
  end: ShotEnd;
  hits: Hit[];
  broken: number[];
}
const snap = { x: 0, y: 0, z: 0, h: 0 };
const box = { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 };

/** Follows one bullet through glass, thin walls and bodies. `when` rewinds the targets. */
export function trace(
  world: World,
  targets: Iterable<Actor>,
  shooter: Actor,
  o: Vec3,
  d: Vec3,
  stats: WeaponStats,
  tier: number,
  when: number | null,
  breakables = true
): ShotTrace {
  const hits: Hit[] = [];
  const broken: number[] = [];
  const end: ShotEnd = { p: [o[0] + d[0] * 120, o[1] + d[1] * 120, o[2] + d[2] * 120], n: [0, 0, 0], s: null };
  let power = stats.base.penetration + (tier > 0 ? 1 : 0);
  let scale = 1;
  let from = 0;
  let wall = false;
  const cand: { t: number; a: Actor; head: boolean; legs: boolean }[] = [];
  for (const a of targets) {
    if (a === shooter || !a.alive) continue;
    if (when === null) {
      snap.x = a.x;
      snap.y = a.y;
      snap.z = a.z;
      snap.h = a.height;
    } else a.at(when, snap);
    const s = a.size;
    const headY = snap.y + snap.h * s - 0.16 * s;
    const headR = 0.21 * s;
    const lead = a.crawl ? 0.5 : 0;
    const hx = snap.x - Math.sin(a.yaw) * lead;
    const hz = snap.z - Math.cos(a.yaw) * lead;
    const th = raySphere(o, d, hx, headY, hz, headR);
    const w = 0.34 * s;
    box.minX = snap.x - w;
    box.maxX = snap.x + w;
    box.minZ = snap.z - w;
    box.maxZ = snap.z + w;
    box.minY = snap.y;
    box.maxY = headY - headR * 0.6;
    const tb = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], box);
    if (th !== null && (tb === null || th < tb + 0.35)) cand.push({ t: th, a, head: true, legs: false });
    else if (tb !== null) cand.push({ t: tb, a, head: false, legs: o[1] + d[1] * tb - snap.y < snap.h * 0.42 });
  }
  cand.sort((p, q) => p.t - q.t);
  const worth = tierMult(tier);
  let ci = 0;
  for (let guard = 0; guard < 12; guard++) {
    const ox = o[0] + d[0] * from;
    const oy = o[1] + d[1] * from;
    const oz = o[2] + d[2] * from;
    const h = world.col.raycast(ox, oy, oz, d[0], d[1], d[2], 200 - from);
    const wallT = h ? from + h.t : 200;
    while (ci < cand.length && cand[ci].t < wallT && scale > 0) {
      const c = cand[ci++];
      const dist = c.t;
      const dmg = damageAt(stats, dist, c.head) * scale * worth;
      hits.push({ actor: c.a, dmg, head: c.head, legs: c.legs, p: [o[0] + d[0] * c.t, o[1] + d[1] * c.t, o[2] + d[2] * c.t], wall });
      power -= 1;
      scale *= 0.7;
      if (power <= 0) {
        end.p = hits[hits.length - 1].p;
        end.s = 'flesh';
        end.n = [-d[0], -d[1], -d[2]];
        return { end, hits, broken };
      }
    }
    if (!h) break;
    const p: Vec3 = [ox + d[0] * h.t, oy + d[1] * h.t, oz + d[2] * h.t];
    if (h.box?.breakId !== undefined && breakables) {
      const b = world.breakables[h.box.breakId];
      broken.push(b.id);
      if (b.kind === 'glass') {
        from += h.t + 0.03;
        continue;
      }
    } else if (h.surface === 'glass') {
      from += h.t + 0.12;
      continue;
    }
    if (end.s === null || !wall) {
      end.p = p;
      end.n = [h.nx, h.ny, h.nz];
      end.s = h.surface;
    }
    // Thin cover does not stop everything
    if (!h.box || power <= 0) break;
    const b = h.box;
    const exit = exitDistance(ox, oy, oz, d, b);
    const thick = exit - h.t;
    const soft = h.surface === 'wood' ? 1.6 : h.surface === 'metal' ? 0.7 : 1;
    if (thick > 0.24 * power * soft) break;
    power -= 1;
    scale *= 0.55;
    wall = true;
    from += exit + 0.02;
  }
  return { end, hits, broken };
}

function exitDistance(
  ox: number,
  oy: number,
  oz: number,
  d: Vec3,
  b: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number }
): number {
  const ax = d[0] > 0 ? (b.maxX - ox) / d[0] : d[0] < 0 ? (b.minX - ox) / d[0] : Infinity;
  const ay = d[1] > 0 ? (b.maxY - oy) / d[1] : d[1] < 0 ? (b.minY - oy) / d[1] : Infinity;
  const az = d[2] > 0 ? (b.maxZ - oz) / d[2] : d[2] < 0 ? (b.minZ - oz) / d[2] : Infinity;
  return Math.min(ax, ay, az);
}

function raySphere(o: Vec3, d: Vec3, x: number, y: number, z: number, r: number): number | null {
  const lx = x - o[0];
  const ly = y - o[1];
  const lz = z - o[2];
  const t = lx * d[0] + ly * d[1] + lz * d[2];
  if (t < 0) return null;
  const q = lx * lx + ly * ly + lz * lz - t * t;
  if (q > r * r) return null;
  return Math.max(0, t - Math.sqrt(r * r - q));
}

/** Does the line between two points pass through a ball? */
export function segmentSphere(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  x: number,
  y: number,
  z: number,
  r: number
): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const l = dx * dx + dy * dy + dz * dz || 1e-6;
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l));
  return (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2 + (az + dz * t - z) ** 2 < r * r;
}

/** Random direction inside a cone, denser in the middle. */
export function scatter(dir: Vec3, spread: number, rand: () => number): Vec3 {
  if (spread <= 0) return dir;
  const a = rand() * Math.PI * 2;
  const r = Math.sqrt(rand()) * spread * (0.5 + 0.5 * rand());
  const len = Math.hypot(dir[0], dir[2]) || 1e-6;
  const rx = dir[2] / len;
  const rz = -dir[0] / len;
  const ux = -dir[1] * (dir[0] / len);
  const uz = -dir[1] * (dir[2] / len);
  const uy = len;
  const c = Math.cos(a) * r;
  const s = Math.sin(a) * r;
  const x = dir[0] + rx * c + ux * s;
  const y = dir[1] + uy * s;
  const z = dir[2] + rz * c + uz * s;
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}
