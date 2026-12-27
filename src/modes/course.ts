import { Rng } from '../core/Rng';
import type { Vec3 } from '../core/types';
import type { MapDefinition } from '../maps/MapTypes';

export const MISS_PENALTY = 3;
const RING_R = 1.75;
export const TARGET_R = 0.55;

export type CourseEvent =
  | { t: 'start' }
  | { t: 'ring'; i: number; split: number | null }
  | { t: 'target'; i: number }
  | { t: 'finish'; time: number; best: boolean };

/** Rings in a fixed order and targets anywhere. The clock runs from the first ring to the last. */
export class Course {
  public rings: Vec3[];
  public targets: { p: Vec3; hit: boolean }[];
  public next = 0;
  public time = 0;
  public running = false;
  public done = false;
  private path: number[] = [];
  private pathT = 0;
  private marks: number[] = [];
  private bestMarks: number[] = [];

  constructor(
    def: MapDefinition,
    seed: number | null,
    private best: number | null,
    public ghost: number[] | null
  ) {
    let r = def.parcoursRings.map((p) => [p.x, p.y, p.z] as Vec3);
    this.targets = def.parcoursTargets.map((p) => ({ p: [p.x, p.y, p.z], hit: false }));
    if (seed !== null) {
      // Course of the day: other start, maybe the other way round, half the targets
      const g = new Rng(seed);
      const k = g.int(r.length);
      r = [...r.slice(k), ...r.slice(0, k)];
      if (g.next() < 0.5) r.reverse();
      this.targets = this.targets
        .map((t) => ({ t, k: g.next() }))
        .sort((a, b) => a.k - b.k)
        .slice(0, Math.ceil(this.targets.length / 2))
        .map((x) => x.t);
    }
    this.rings = r;
    if (ghost) {
      // Split times come from the ghost itself
      let i = 0;
      for (let f = 0; f * 3 + 2 < ghost.length && i < r.length; f++) {
        if (Math.hypot(ghost[f * 3] - r[i][0], ghost[f * 3 + 1] + 0.9 - r[i][1], ghost[f * 3 + 2] - r[i][2]) < RING_R + 0.9)
          this.bestMarks[i++] = f / 10;
      }
    }
  }
  restart(): void {
    this.next = 0;
    this.time = 0;
    this.running = this.done = false;
    this.path = [];
    this.pathT = 0;
    this.marks = [];
    for (const t of this.targets) t.hit = false;
  }
  get left(): number {
    return this.targets.filter((t) => !t.hit).length;
  }
  get total(): number {
    return this.time + this.left * MISS_PENALTY;
  }
  /** Path of this run, for the next ghost. */
  get record(): number[] {
    return this.path;
  }

  update(dt: number, x: number, y: number, z: number, out: (e: CourseEvent) => void): void {
    if (this.done || !this.rings.length) return;
    if (this.running) {
      this.time += dt;
      this.pathT -= dt;
      if (this.pathT <= 0) {
        this.pathT += 0.1;
        if (this.path.length < 3 * 10 * 240)
          this.path.push(Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100);
      }
    }
    const r = this.rings[this.next];
    if (Math.hypot(x - r[0], y + 0.9 - r[1], z - r[2]) > RING_R) return;
    if (this.next === 0) {
      this.running = true;
      out({ t: 'start' });
    }
    this.marks[this.next] = this.time;
    const b = this.bestMarks[this.next];
    out({ t: 'ring', i: this.next, split: b === undefined || this.next === 0 ? null : this.time - b });
    this.next++;
    if (this.next >= this.rings.length) {
      this.done = true;
      this.running = false;
      const best = this.best === null || this.total < this.best;
      if (best) {
        this.best = this.total;
        this.ghost = this.path;
        this.bestMarks = [...this.marks];
      }
      out({ t: 'finish', time: this.total, best });
    }
  }
  /** Index of the target a bullet hits before `max`. */
  shoot(o: Vec3, d: Vec3, max: number): number | null {
    let best = max;
    let hit: number | null = null;
    this.targets.forEach((t, i) => {
      if (t.hit) return;
      const v = [t.p[0] - o[0], t.p[1] - o[1], t.p[2] - o[2]];
      const s = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (s < 0 || s > best + 0.6) return;
      const m = Math.hypot(v[0] - d[0] * s, v[1] - d[1] * s, v[2] - d[2] * s);
      if (m < TARGET_R) {
        best = s;
        hit = i;
      }
    });
    if (hit !== null) this.targets[hit].hit = true;
    return hit;
  }
}
