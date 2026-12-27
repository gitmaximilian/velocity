import type * as THREE from 'three';
import type { CollisionWorld } from '../physics/CollisionWorld';
import type { MapDefinition } from './MapTypes';

/** Follows the nav graph towards a target that cannot be reached in a straight line. */
export class NavFollower {
  private node = -1;
  private direct = false;
  private checkTimer = 0;
  private stuckTimer = 0;
  private lastX = 0;
  private lastZ = 0;

  /** Returns the point to steer at: the target itself when it is in the open, else the next nav node. */
  steer(dt: number, pos: THREE.Vector3, target: THREE.Vector3, map: MapDefinition, world: CollisionWorld): { x: number; z: number } {
    this.stuckTimer += dt;
    if (this.stuckTimer > 1.4) {
      const moved = Math.hypot(pos.x - this.lastX, pos.z - this.lastZ);
      if (moved < 0.4 && this.node >= 0) {
        const n = map.navNodes[this.node].neighbors;
        this.node = n[Math.floor(Math.random() * n.length)];
      }
      this.stuckTimer = 0;
      this.lastX = pos.x;
      this.lastZ = pos.z;
    }

    this.checkTimer -= dt;
    if (this.checkTimer <= 0) {
      this.checkTimer = 0.2 + Math.random() * 0.1;
      this.direct = Math.abs(target.y - pos.y) < 1.3 && isOpen(pos, target, world);
    }
    if (this.direct) {
      this.node = -1;
      return target;
    }
    const goal = nearestNode(map, target);
    if (this.node < 0) this.node = nearestNode(map, pos);
    const cur = map.navNodes[this.node];
    if (Math.hypot(cur.x - pos.x, cur.z - pos.z) < 1.2 && Math.abs(cur.y - pos.y) < 1.5) {
      if (this.node === goal) return target;
      this.node = nextHop(map, this.node, goal);
    }
    return map.navNodes[this.node];
  }
}

/** Sweeps the body along the line. A ray alone would slip past thin poles and hedge corners. */
function isOpen(a: THREE.Vector3, b: THREE.Vector3, world: CollisionWorld): boolean {
  const from = a.clone();
  const to = b.clone();
  from.y += 1;
  to.y += 1;
  if (!world.hasLineOfSight(from, to)) return false;
  const steps = Math.ceil(from.distanceTo(to) / 0.35);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const y = a.y + (b.y - a.y) * t + 0.5; // anything lower is stepped over
    if (!world.hasHeadroom(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t, 0.42, 1.25)) return false;
  }
  return true;
}

function nearestNode(map: MapDefinition, p: { x: number; y: number; z: number }): number {
  let best = 0;
  let bestD = Infinity;
  for (const n of map.navNodes) {
    const d = Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 6;
    if (d < bestD) {
      bestD = d;
      best = n.id;
    }
  }
  return best;
}

/** Dijkstra from the goal, so the predecessor of `from` is the next hop. Graphs have about 30 nodes. */
function nextHop(map: MapDefinition, from: number, goal: number): number {
  const nodes = map.navNodes;
  const dist = nodes.map(() => Infinity);
  const next = nodes.map(() => goal);
  const done = nodes.map(() => false);
  dist[goal] = 0;
  for (let i = 0; i < nodes.length; i++) {
    let u = -1;
    for (let k = 0; k < nodes.length; k++) if (!done[k] && (u < 0 || dist[k] < dist[u])) u = k;
    if (u < 0 || dist[u] === Infinity || u === from) break;
    done[u] = true;
    for (const v of nodes[u].neighbors) {
      const d = dist[u] + Math.hypot(nodes[u].x - nodes[v].x, nodes[u].y - nodes[v].y, nodes[u].z - nodes[v].z);
      if (d < dist[v]) {
        dist[v] = d;
        next[v] = u;
      }
    }
  }
  return next[from];
}
