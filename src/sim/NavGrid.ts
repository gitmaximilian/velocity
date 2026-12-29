import { CollisionWorld, MAX_STEP, VAULT_REACH } from '../physics/CollisionWorld';

const CELL = 0.9;
const RADIUS = 0.36;
const HEIGHT = 1.75;
const MAX_DROP = 7;

export type EdgeKind = 0 | 1 | 2; // walk, vault, drop
export interface NavEdge {
  to: number;
  cost: number;
  kind: EdgeKind;
}
export interface P3 {
  x: number;
  y: number;
  z: number;
}

/**
 * Walkable grid flooded from the spawn points, so every node can be reached and left again.
 * Bots, zombies and the map check all use it.
 */
export class NavGrid {
  public nodes: P3[] = [];
  public edges: NavEdge[][] = [];
  /** Closed gates: node index -> gate id. */
  private gateOf = new Map<number, string>();
  public closedGates = new Set<string>();
  private cells = new Map<number, number[]>();
  /** 1 where the floor is even in all eight directions: room to rise, to walk side by side, to cut across. */
  public open: Uint8Array = new Uint8Array(0);

  static build(world: CollisionWorld, seeds: P3[]): NavGrid {
    const g = new NavGrid();
    g.flood(world, seeds);
    g.pruneOneWay(seeds.length);
    g.open = Uint8Array.from(g.edges, (l, i) => {
      let even = 0;
      for (const e of l) if (e.kind === 0 && Math.abs(g.nodes[e.to].y - g.nodes[i].y) < 0.12) even++;
      return even >= 8 ? 1 : 0;
    });
    return g;
  }
  /** Something to stand on below this node: an upper floor, a bridge, a roof. */
  above(i: number): boolean {
    const n = this.nodes[i];
    return (this.cells.get(Math.round(n.x / CELL) * 4096 + Math.round(n.z / CELL)) ?? []).some((k) => this.nodes[k].y < n.y - 1);
  }
  /** A straight walk over even floor, no ledge, no gate and nothing in the way. */
  straight(a: P3, b: P3): boolean {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(len / 0.8);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      const y = a.y + (b.y - a.y) * t;
      const cell = this.cells.get(Math.round(x / CELL) * 4096 + Math.round(z / CELL));
      const n = cell?.find((k) => Math.abs(this.nodes[k].y - y) < 0.5);
      if (n === undefined || this.shut(n)) return false;
    }
    return true;
  }

  private flood(world: CollisionWorld, seeds: P3[]): void {
    const b = world.bounds;
    const open: number[] = [];
    const add = (cx: number, cz: number, y: number): number => {
      const k = cx * 4096 + cz;
      const list = this.cells.get(k) ?? [];
      for (const i of list) if (Math.abs(this.nodes[i].y - y) < 0.3) return i;
      const id = this.nodes.length;
      this.nodes.push({ x: cx * CELL, y, z: cz * CELL });
      this.edges.push([]);
      list.push(id);
      this.cells.set(k, list);
      open.push(id);
      return id;
    };
    for (const s of seeds) {
      const cx0 = Math.round(s.x / CELL);
      const cz0 = Math.round(s.z / CELL);
      // The spawn itself can sit between two cells, take the nearest free one
      let done = false;
      for (let r = 0; r < 3 && !done; r++) {
        for (let dx = -r; dx <= r && !done; dx++) {
          for (let dz = -r; dz <= r && !done; dz++) {
            const h = this.floors(world, (cx0 + dx) * CELL, (cz0 + dz) * CELL).find((f) => Math.abs(f.y - s.y) < 1);
            if (h) {
              add(cx0 + dx, cz0 + dz, h.y);
              done = true;
            }
          }
        }
      }
    }
    const cache = new Map<number, Floor[]>();
    const floorsAt = (cx: number, cz: number): Floor[] => {
      const k = cx * 4096 + cz;
      let f = cache.get(k);
      if (!f) {
        const x = cx * CELL;
        const z = cz * CELL;
        const inside = x > b.minX + 0.3 && x < b.maxX - 0.3 && z > b.minZ + 0.3 && z < b.maxZ - 0.3;
        f = inside ? this.floors(world, x, z) : [];
        cache.set(k, f);
      }
      return f;
    };
    while (open.length) {
      const id = open.pop()!;
      const n = this.nodes[id];
      const cx = Math.round(n.x / CELL);
      const cz = Math.round(n.z / CELL);
      const here = floorsAt(cx, cz).find((f) => Math.abs(f.y - n.y) < 0.3);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dz) continue;
          const len = Math.hypot(dx, dz) * CELL;
          for (const f of floorsAt(cx + dx, cz + dz)) {
            const dh = f.y - n.y;
            const slope = f.ramp || here?.ramp;
            let kind: EdgeKind;
            let cost = len;
            if (Math.abs(dh) <= (slope ? 0.95 : MAX_STEP)) kind = 0;
            else if (dh > 0 && dh <= VAULT_REACH - 0.1 && f.vaultable && !(dx && dz)) {
              kind = 1;
              cost += 2.2 + dh;
            } else if (dh < 0 && dh > -MAX_DROP) {
              kind = 2;
              cost += 1 - dh * 0.35;
            } else continue;
            if (!this.passable(world, n, (cx + dx) * CELL, f.y, (cz + dz) * CELL, kind)) continue;
            if (f.ramp && !here?.ramp && kind === 0 && dh > 0) {
              // Never across the corner of a ramp: half a step beside the line it is a wall
              if ((dx && dz && dh > 0.25) || !this.climbs(world, n, (cx + dx) * CELL, f.y, (cz + dz) * CELL)) continue;
            }
            const to = add(cx + dx, cz + dz, f.y);
            if (to !== id) this.edges[id].push({ to, cost, kind });
          }
        }
      }
    }
  }

  /** A ramp is entered at its foot. From the side it is a wall as soon as it is higher than a step. */
  private climbs(world: CollisionWorld, a: P3, x: number, y: number, z: number): boolean {
    let h = a.y;
    for (let t = 0.125; t <= 1; t += 0.125) h = world.getRampHeightAt(a.x + (x - a.x) * t, a.z + (z - a.z) * t, h) ?? h;
    return Math.abs(h - y) < 0.15;
  }

  private passable(world: CollisionWorld, a: P3, x: number, y: number, z: number, kind: EdgeKind): boolean {
    const top = Math.max(a.y, y);
    if (kind === 1 && !world.hasHeadroom(a.x, a.y, a.z, RADIUS, y - a.y + 1.1)) return false;
    for (const t of kind === 0 ? [0.33, 0.67] : [0.5]) {
      const h = kind === 0 ? a.y + (y - a.y) * t : top;
      // On slopes the body rides up the ramp, so test a little above the line
      if (!world.hasHeadroom(a.x + (x - a.x) * t, h + (kind === 0 ? 0.42 : 0.02), a.z + (z - a.z) * t, RADIUS, HEIGHT - 0.42)) return false;
    }
    if (kind === 2 && !world.hasHeadroom(x, y + 0.02, z, RADIUS, Math.max(HEIGHT, a.y - y + 1))) return false;
    return true;
  }

  private floors(world: CollisionWorld, x: number, z: number): Floor[] {
    const out: Floor[] = [];
    const boxes = world.query(x - RADIUS, x + RADIUS, z - RADIUS, z + RADIUS).slice();
    for (const b of boxes) {
      if (world.dynamic.includes(b)) continue;
      if (x < b.minX - 0.05 || x > b.maxX + 0.05 || z < b.minZ - 0.05 || z > b.maxZ + 0.05) continue;
      out.push({ y: b.maxY, ramp: false, vaultable: b.vaultable !== false });
    }
    for (const r of world.rampsAt(x, z)) {
      if (x < r.minX || x > r.maxX || z < r.minZ || z > r.maxZ) continue;
      out.push({ y: world.rampY(r, x, z), ramp: true, vaultable: false });
    }
    const uniq: Floor[] = [];
    for (const f of out) {
      if (f.y < world.killPlaneY) continue;
      const same = uniq.find((u) => Math.abs(u.y - f.y) < 0.12);
      if (same) {
        same.ramp ||= f.ramp;
        same.vaultable ||= f.vaultable;
        continue;
      }
      if (world.hasHeadroom(x, f.y + (f.ramp ? 0.3 : 0.02), z, RADIUS, HEIGHT - (f.ramp ? 0.3 : 0))) uniq.push(f);
    }
    return uniq;
  }

  /** Keeps nodes that can return to the first seed. */
  private pruneOneWay(seeds: number): void {
    const back: number[][] = this.nodes.map(() => []);
    this.edges.forEach((list, i) => list.forEach((e) => back[e.to].push(i)));
    const ok = new Uint8Array(this.nodes.length);
    const queue: number[] = [];
    for (let i = 0; i < Math.min(1, seeds) && i < this.nodes.length; i++) {
      ok[i] = 1;
      queue.push(i);
    }
    while (queue.length)
      for (const p of back[queue.pop()!])
        if (!ok[p]) {
          ok[p] = 1;
          queue.push(p);
        }
    const remap = new Int32Array(this.nodes.length).fill(-1);
    const nodes: P3[] = [];
    const edges: NavEdge[][] = [];
    this.nodes.forEach((n, i) => {
      if (!ok[i]) return;
      remap[i] = nodes.length;
      nodes.push(n);
      edges.push(this.edges[i]);
    });
    this.nodes = nodes;
    this.edges = edges.map((l) => l.filter((e) => remap[e.to] >= 0).map((e) => ({ ...e, to: remap[e.to] })));
    this.cells.clear();
    nodes.forEach((n, i) => {
      const k = Math.round(n.x / CELL) * 4096 + Math.round(n.z / CELL);
      const l = this.cells.get(k);
      if (l) l.push(i);
      else this.cells.set(k, [i]);
    });
  }

  addGate(id: string, box: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number }): void {
    this.closedGates.add(id);
    this.nodes.forEach((n, i) => {
      if (
        n.x > box.minX - 0.5 &&
        n.x < box.maxX + 0.5 &&
        n.z > box.minZ - 0.5 &&
        n.z < box.maxZ + 0.5 &&
        n.y > box.minY - 0.8 &&
        n.y < box.maxY
      ) {
        this.gateOf.set(i, id);
      }
    });
  }
  private shut(i: number): boolean {
    if (this.closedGates.size === 0) return false;
    const g = this.gateOf.get(i);
    return g !== undefined && this.closedGates.has(g);
  }

  nearest(p: P3, maxCells = 5): number {
    const cx = Math.round(p.x / CELL);
    const cz = Math.round(p.z / CELL);
    let best = -1;
    let bestD = Infinity;
    for (let r = 0; r <= maxCells; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          for (const i of this.cells.get((cx + dx) * 4096 + cz + dz) ?? []) {
            const n = this.nodes[i];
            const dy = n.y - p.y;
            const d = Math.hypot(n.x - p.x, n.z - p.z) + (dy > 0.6 ? dy * 5 : Math.abs(dy) * 1.2);
            if (d < bestD) {
              bestD = d;
              best = i;
            }
          }
        }
      }
      if (best >= 0 && bestD < r * CELL + 0.3) break;
    }
    return best;
  }

  /** A*, as a list of node indices including both ends. `avoid` adds cost, for flanking and danger. */
  path(from: number, to: number, avoid?: (i: number) => number): number[] | null {
    if (from < 0 || to < 0) return null;
    const goal = this.nodes[to];
    const g = new Float32Array(this.nodes.length).fill(Infinity);
    const prev = new Int32Array(this.nodes.length).fill(-1);
    const h = (i: number) => Math.hypot(this.nodes[i].x - goal.x, this.nodes[i].z - goal.z, (this.nodes[i].y - goal.y) * 0.5);
    const heap = new Heap();
    g[from] = 0;
    heap.push(from, h(from));
    while (heap.size) {
      const u = heap.pop();
      if (u === to) {
        const out = [to];
        for (let i = to; i !== from;) out.push((i = prev[i]));
        return out.reverse();
      }
      for (const e of this.edges[u]) {
        if (this.shut(e.to)) continue;
        const c = g[u] + e.cost + (avoid ? avoid(e.to) : 0);
        if (c < g[e.to] - 1e-4) {
          g[e.to] = c;
          prev[e.to] = u;
          heap.push(e.to, c + h(e.to));
        }
      }
    }
    return null;
  }

  /** Distance to the nearest goal and the next hop, for crowds that share a target. */
  flow(goals: number[]): FlowField {
    const search = this.search(goals);
    search.run();
    return search;
  }
  /** The same in pieces: a big map in one go is a pause that everybody sees. */
  search(goals: number[]): FlowSearch {
    this.back ??= this.reverse();
    const shut = new Uint8Array(this.nodes.length);
    if (this.closedGates.size) for (const [i, g] of this.gateOf) if (this.closedGates.has(g)) shut[i] = 1;
    return new FlowSearch(this.back, shut, goals);
  }
  private back?: Links;
  /** All ways backwards in flat lists: those into node `i` lie from `first[i]` to `first[i + 1]`. */
  private reverse(): Links {
    const n = this.nodes.length;
    const first = new Int32Array(n + 1);
    for (const l of this.edges) for (const e of l) first[e.to + 1]++;
    for (let i = 0; i < n; i++) first[i + 1] += first[i];
    const at = first.slice();
    const to = new Int32Array(first[n]);
    const cost = new Float32Array(first[n]);
    this.edges.forEach((l, i) => {
      for (const e of l) {
        const k = at[e.to]++;
        to[k] = i;
        cost[k] = e.cost;
      }
    });
    return { first, to, cost };
  }
  edge(a: number, b: number): NavEdge | undefined {
    return this.edges[a].find((e) => e.to === b);
  }
}

export interface FlowField {
  dist: Float32Array;
  next: Int32Array;
}
interface Links {
  first: Int32Array;
  to: Int32Array;
  cost: Float32Array;
}

/** A flow field in the making. It holds for good once `run` has said that it is done. */
export class FlowSearch implements FlowField {
  public readonly dist: Float32Array;
  public readonly next: Int32Array;
  private heap = new Heap();
  constructor(
    private links: Links,
    private shut: Uint8Array,
    goals: number[]
  ) {
    this.dist = new Float32Array(shut.length).fill(Infinity);
    this.next = new Int32Array(shut.length).fill(-1);
    for (const t of goals) {
      if (t < 0) continue;
      this.dist[t] = 0;
      this.next[t] = t;
      this.heap.push(t, 0);
    }
  }
  /** Goes on for so many places. True when nothing is left to do. */
  run(places = Infinity): boolean {
    const { dist, next, heap, shut } = this;
    const { first, to, cost } = this.links;
    while (heap.size && places > 0) {
      const d = heap.topKey;
      const u = heap.pop();
      if (d > dist[u] + 1e-3) continue;
      places--;
      for (let k = first[u], end = first[u + 1]; k < end; k++) {
        const v = to[k];
        if (shut[v]) continue;
        const c = dist[u] + cost[k];
        if (c < dist[v] - 1e-4) {
          dist[v] = c;
          next[v] = u;
          heap.push(v, c);
        }
      }
    }
    return heap.size === 0;
  }
}
interface Floor {
  y: number;
  ramp: boolean;
  vaultable: boolean;
}

class Heap {
  private ids: number[] = [];
  private keys: number[] = [];
  get size(): number {
    return this.ids.length;
  }
  get topKey(): number {
    return this.keys[0];
  }
  push(id: number, k: number): void {
    const { ids, keys } = this;
    let i = ids.length;
    ids.push(id);
    keys.push(k);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= k) break;
      ids[i] = ids[p];
      keys[i] = keys[p];
      i = p;
    }
    ids[i] = id;
    keys[i] = k;
  }
  pop(): number {
    const { ids, keys } = this;
    const out = ids[0];
    const id = ids.pop()!;
    const k = keys.pop()!;
    const n = ids.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && keys[c + 1] < keys[c]) c++;
        if (keys[c] >= k) break;
        ids[i] = ids[c];
        keys[i] = keys[c];
        i = c;
      }
      ids[i] = id;
      keys[i] = k;
    }
    return out;
  }
}

/** Walks a path of nodes, cuts corners where the straight line is free, and reports when it is stuck. */
export class PathFollower {
  private path: number[] = [];
  private i = 0;
  private cutTimer = 0;
  private stuckT = 0;
  private lastX = 0;
  private lastZ = 0;
  public stuck = false;
  public nextKind: EdgeKind = 0;

  set(path: number[] | null): void {
    this.path = path ?? [];
    this.i = Math.min(1, this.path.length - 1);
    this.cutTimer = 0;
    this.stuck = false;
    this.stuckT = 0;
  }
  get done(): boolean {
    return this.i < 0 || this.i >= this.path.length;
  }
  get goal(): number {
    return this.path[this.path.length - 1] ?? -1;
  }
  remaining(): number {
    return this.path.length - this.i;
  }

  /** Writes the point to steer at. False when the path is finished. */
  steer(dt: number, pos: P3, nav: NavGrid, world: CollisionWorld, out: { x: number; z: number }): boolean {
    if (this.done) return false;
    let n = nav.nodes[this.path[this.i]];
    while (Math.hypot(n.x - pos.x, n.z - pos.z) < 0.55 && Math.abs(n.y - pos.y) < 1.3) {
      this.i++;
      if (this.done) return false;
      n = nav.nodes[this.path[this.i]];
    }
    this.cutTimer -= dt;
    if (this.cutTimer <= 0) {
      this.cutTimer = 0.18;
      for (let k = Math.min(this.path.length - 1, this.i + 7); k > this.i; k--) {
        let flat = true;
        for (let q = this.i; q < k; q++) if (nav.edge(this.path[q], this.path[q + 1])?.kind !== 0) flat = false;
        if (flat && sweepFree(pos, nav.nodes[this.path[k]], world)) {
          this.i = k;
          break;
        }
      }
      n = nav.nodes[this.path[this.i]];
    }
    this.nextKind = this.i > 0 ? (nav.edge(this.path[this.i - 1], this.path[this.i])?.kind ?? 0) : 0;
    this.stuckT += dt;
    if (this.stuckT > 0.9) {
      this.stuck = Math.hypot(pos.x - this.lastX, pos.z - this.lastZ) < 0.45;
      this.stuckT = 0;
      this.lastX = pos.x;
      this.lastZ = pos.z;
    }
    out.x = n.x;
    out.z = n.z;
    return true;
  }
}

/** True when a body can walk the straight line. A thin ray would slip past poles. */
function sweepFree(a: P3, b: P3, world: CollisionWorld): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (Math.abs(b.y - a.y) > 0.6 + len * 0.7) return false;
  const steps = Math.ceil(len / 0.4);
  let ground = a.y;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const y = a.y + (b.y - a.y) * t;
    if (!world.hasHeadroom(x, y + 0.5, z, 0.4, 1.2)) return false;
    const f = world.floorBelow(x, y + 0.6, z, 1.4);
    // The side of a ramp is a wall, even if the line to a point on it is free
    if (f === null || f - ground > 0.5) return false;
    ground = f;
  }
  return Math.abs(ground - b.y) < 0.4;
}
