import { clamp, wrapAngle } from '../core/Rng';
import type { Stance, WeaponId } from '../core/types';
import { Actor } from '../sim/Actor';

interface Pose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  pitch: number;
  h: number;
  stance: Stance;
  ads: boolean;
  blade: boolean;
  ground: boolean;
  w: WeaponId;
  alive: boolean;
}
interface Frame {
  t: number;
  poses: Map<string, Pose>;
}
const RATE = 0.05;
const KEEP = 6;

/** Remembers the last seconds of everybody, so a death can be shown through the other pair of eyes. */
export class Replay {
  private frames: Frame[] = [];
  private next = 0;
  private ghosts = new Map<string, Actor>();
  public playing = false;
  private at = 0;
  private end = 0;

  clear(): void {
    this.frames = [];
    this.next = 0;
    this.playing = false;
    this.ghosts.clear();
  }
  record(t: number, actors: Iterable<Actor>): void {
    if (this.playing || t < this.next) return;
    this.next = t + RATE;
    const poses = new Map<string, Pose>();
    for (const a of actors) {
      if (a.kind === 'zombie') continue;
      poses.set(a.id, {
        x: a.x,
        y: a.y,
        z: a.z,
        vx: a.vx,
        vz: a.vz,
        yaw: a.yaw,
        pitch: a.pitch,
        h: a.height,
        stance: a.stance,
        ads: a.ads,
        blade: a.blade,
        ground: a.grounded,
        w: a.weapon,
        alive: a.alive,
      });
    }
    this.frames.push({ t, poses });
    while (this.frames[0].t < t - KEEP) this.frames.shift();
  }
  play(seconds: number): boolean {
    const last = this.frames[this.frames.length - 1];
    if (!last || last.t - this.frames[0].t < 1) return false;
    this.playing = true;
    this.end = last.t;
    this.at = Math.max(this.frames[0].t, last.t - seconds);
    return true;
  }
  stop(): void {
    this.playing = false;
    this.frames = [];
  }
  /** Moves on and returns everybody as they were. Empty when it is over. */
  step(dt: number, live: Map<string, Actor>): Map<string, Actor> {
    this.at += dt;
    if (this.at >= this.end + 0.35) {
      this.stop();
      return new Map();
    }
    let i = 0;
    while (i < this.frames.length - 2 && this.frames[i + 1].t < this.at) i++;
    const a = this.frames[i];
    const b = this.frames[i + 1] ?? a;
    const k = clamp((this.at - a.t) / Math.max(1e-3, b.t - a.t), 0, 1);
    const out = new Map<string, Actor>();
    for (const [id, p] of a.poses) {
      const q = b.poses.get(id) ?? p;
      let g = this.ghosts.get(id);
      const src = live.get(id);
      if (!g) this.ghosts.set(id, (g = new Actor(id, src?.kind ?? 'bot', src?.name)));
      if (src) g.team = src.team;
      const m = (u: number, v: number) => (Math.abs(v - u) > 6 ? v : u + (v - u) * k);
      g.x = m(p.x, q.x);
      g.y = m(p.y, q.y);
      g.z = m(p.z, q.z);
      g.vx = q.vx;
      g.vz = q.vz;
      g.yaw = p.yaw + wrapAngle(q.yaw - p.yaw) * k;
      g.pitch = p.pitch + (q.pitch - p.pitch) * k;
      g.height = q.h;
      g.stance = q.stance;
      g.ads = q.ads;
      g.blade = q.blade;
      g.grounded = q.ground;
      g.weapon = q.w;
      g.alive = p.alive;
      out.set(id, g);
    }
    return out;
  }
}
