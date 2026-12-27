import type { Rng } from '../core/Rng';
import type { Vec3 } from '../core/types';
import { Actor, type ZombieKind } from './Actor';
import { moveBody, turn } from './Body';
import { ZOMBIE_TEAM } from './events';
import type { Match } from './Match';
import type { FlowField } from './NavGrid';

interface Kind {
  hp: number;
  speed: number;
  dmg: number;
  size: number;
  reach: number;
  points: number;
}
export const ZOMBIES: Record<ZombieKind, Kind> = {
  walker: { hp: 1, speed: 2.5, dmg: 34, size: 1, reach: 1.35, points: 60 },
  runner: { hp: 0.7, speed: 5.4, dmg: 26, size: 0.94, reach: 1.3, points: 70 },
  brute: { hp: 3.4, speed: 2.7, dmg: 55, size: 1.24, reach: 1.75, points: 160 },
  // Keeps its distance and spits: hunt it down or stay behind cover
  spitter: { hp: 0.9, speed: 3, dmg: 24, size: 1.02, reach: 1.3, points: 110 },
  // Blows up when it dies: shoot early and use it against the others
  bomber: { hp: 1.1, speed: 4.4, dmg: 70, size: 1.08, reach: 1.7, points: 100 },
  boss: { hp: 24, speed: 3.5, dmg: 70, size: 1.75, reach: 2.5, points: 1500 },
};

interface Brain {
  a: Actor;
  node: number;
  stuck: number;
  lx: number;
  lz: number;
  spit: number;
  rush: number;
  board: number;
  climb: number;
  /** Seconds until a swing lands, and whom it is meant for. */
  swing: number;
  prey: Actor | null;
}

/** All zombies of a night shift. They share flow fields instead of planning alone. */
export class Horde {
  public brains = new Map<string, Brain>();
  public speedMult = 1;
  public hpMult = 1;
  /** The last few of a round come running. */
  public hurry = false;
  private flow: FlowField | null = null;
  private flowT = 0;
  private n = 0;
  private unreachable = 0;
  private spitId = 0;

  hpFor(kind: ZombieKind, round: number): number {
    const base = round < 10 ? 90 + round * 38 : 470 * Math.pow(1.09, round - 10);
    return Math.round(base * ZOMBIES[kind].hp * this.hpMult);
  }

  spawn(m: Match, kind: ZombieKind, round: number, near = true): Actor | null {
    const flow = this.flow;
    const spots = [...m.world.def.enemySpawns, ...m.world.def.playerSpawns];
    const ok = spots
      .map((s) => {
        const i = m.nav.nearest(s);
        let close = Infinity;
        let seen = false;
        for (const p of m.people()) {
          if (!p.alive) continue;
          const d = Math.hypot(p.x - s.x, p.z - s.z);
          close = Math.min(close, d);
          if (d < 40 && m.world.col.canSee(p.x, p.eyeY, p.z, s.x, s.y + 1.5, s.z)) seen = true;
        }
        // Never beside a player, never out of reach, and out of sight when there is a choice
        const reach = flow ? flow.dist[i] : 1;
        return { s, w: !Number.isFinite(reach) || close < 9 ? 0 : (seen ? 0.15 : 1) * (near ? 60 / (12 + close) : 1) };
      })
      .filter((x) => x.w > 0);
    if (!ok.length) return null;
    let r = m.rng.next() * ok.reduce((v, x) => v + x.w, 0);
    const spot = ok.find((x) => (r -= x.w) <= 0) ?? ok[0];
    const k = ZOMBIES[kind];
    const a = new Actor(`z${++this.n}`, 'zombie', kind);
    a.team = ZOMBIE_TEAM;
    a.zombie = kind;
    a.size = k.size;
    a.maxHp = this.hpFor(kind, round);
    a.revive(spot.s.x + m.rng.range(-1, 1), spot.s.y, spot.s.z + m.rng.range(-1, 1), spot.s.yaw);
    m.actors.set(a.id, a);
    this.brains.set(a.id, {
      a,
      node: -1,
      stuck: 0,
      lx: a.x,
      lz: a.z,
      spit: m.rng.range(1, 3),
      rush: 5,
      board: 0,
      climb: 0,
      swing: 0,
      prey: null,
    });
    m.emit({ t: 'spawn', id: a.id, p: [a.x, a.y, a.z], yaw: a.yaw });
    return a;
  }
  adopt(a: Actor, rng: Rng): void {
    this.n = Math.max(this.n, Number(a.id.slice(1)) || 0);
    this.brains.set(a.id, {
      a,
      node: -1,
      stuck: 0,
      lx: a.x,
      lz: a.z,
      spit: rng.range(1, 3),
      rush: 5,
      board: 0,
      climb: 0,
      swing: 0,
      prey: null,
    });
  }
  remove(id: string): void {
    this.brains.delete(id);
  }

  update(dt: number, m: Match): void {
    const goals = m.people().filter((p) => p.mobile);
    this.flowT -= dt;
    if (this.flowT <= 0) {
      this.flowT = 0.3;
      this.flow = m.nav.flow(goals.map((p) => m.nav.nearest(p)));
    }
    if (!goals.length || !this.flow) return;
    let anyReach = this.brains.size === 0;
    const list = [...this.brains.values()];
    for (const b of list) if (this.step(b, dt, m, goals, list)) anyReach = true;
    // Nobody can reach the players: the horde breaks the next gate open
    this.unreachable = anyReach ? 0 : this.unreachable + dt;
    if (this.unreachable > 7) {
      this.unreachable = 0;
      const p = goals[0];
      const g = m.world.gates
        .filter((x) => !x.open)
        .sort((x, y) => Math.hypot(x.def.x - p.x, x.def.z - p.z) - Math.hypot(y.def.x - p.x, y.def.z - p.z))[0];
      if (g) m.openGate(g.def.id);
    }
  }

  private step(b: Brain, dt: number, m: Match, goals: Actor[], all: Brain[]): boolean {
    const a = b.a;
    if (!a.alive) return true;
    const kind = a.zombie!;
    const k = ZOMBIES[kind];
    let t = goals[0];
    let d = Infinity;
    for (const g of goals) {
      const q = Math.hypot(g.x - a.x, g.z - a.z) + Math.abs(g.y - a.y) * 2;
      if (q < d) {
        d = q;
        t = g;
      }
    }
    const flat = Math.hypot(t.x - a.x, t.z - a.z);
    a.attackT = Math.max(0, a.attackT - dt);
    b.spit -= dt;
    b.rush -= dt;
    b.climb -= dt;
    // The arm needs a moment: whoever slides or jumps away in time is not hit
    if (b.prey && (b.swing -= dt) <= 0) {
      const v = b.prey;
      b.prey = null;
      if (v.mobile && Math.hypot(v.x - a.x, v.z - a.z) < k.reach + 0.3 && Math.abs(v.y - a.y) < 1.7)
        m.hurt(v, a, k.dmg * (a.armLost ? 0.5 : 1), false, 'zombie', [v.x, v.y + 1.2, v.z]);
    }
    const sees = flat < 26 && m.world.col.canSee(a.x, a.eyeY, a.z, t.x, t.eyeY, t.z);

    if (kind === 'spitter' && sees && flat > 5 && flat < 20) {
      a.yaw = turn(a.yaw, Math.atan2(a.x - t.x, a.z - t.z), 6, dt);
      if (b.spit <= 0) {
        b.spit = 2.8;
        a.attackT = 0.7;
        const v = Math.sqrt(flat * 12) + 1;
        const o: Vec3 = [a.x, a.eyeY, a.z];
        const dir: Vec3 = [
          ((t.x + t.vx * 0.4 - a.x) / flat) * v * 0.8,
          v * 0.42 + (t.y - a.y) * 0.8,
          ((t.z + t.vz * 0.4 - a.z) / flat) * v * 0.8,
        ];
        m.spit(a, ++this.spitId, o, dir, k.dmg);
      }
      moveBody(a, 0, 0, 8, dt, m.world.col);
      return true;
    }

    // Straight at the target when it is close, otherwise along the shared field
    let tx = t.x;
    let tz = t.z;
    let reach = true;
    let kindOfStep = 0;
    if (!(sees && flat < 7 && Math.abs(t.y - a.y) < 0.7)) {
      const f = this.flow!;
      if (b.node < 0 || a.grounded) {
        const i = m.nav.nearest(a, 3);
        if (i >= 0) b.node = i;
      }
      reach = b.node >= 0 && Number.isFinite(f.dist[b.node]);
      if (reach) {
        let n = b.node;
        for (let s = 0; s < 2; s++) {
          const q = f.next[n];
          if (q < 0 || q === n) break;
          const e = m.nav.edge(n, q);
          if (e?.kind === 1) kindOfStep = 1;
          n = q;
          if (kindOfStep) break;
        }
        tx = m.nav.nodes[n].x;
        tz = m.nav.nodes[n].z;
      }
    }
    let dx = tx - a.x;
    let dz = tz - a.z;
    let l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    // Keep apart from each other
    for (const o of all) {
      if (o === b || !o.a.alive) continue;
      const ox = a.x - o.a.x;
      const oz = a.z - o.a.z;
      const q = Math.hypot(ox, oz);
      const min = 0.42 * (a.size + o.a.size);
      if (q < min && q > 0.001 && Math.abs(o.a.y - a.y) < 1) {
        const push = ((min - q) / min) * 1.5;
        dx += (ox / q) * push;
        dz += (oz / q) * push;
      }
    }
    l = Math.hypot(dx, dz) || 1;
    let speed = k.speed * this.speedMult * (a.crawl ? 0.42 : 1) * (a.attackT > 0.25 ? 0.25 : 1);
    if (kind !== 'boss' && kind !== 'brute') {
      if (this.hurry) speed = Math.max(speed, a.crawl ? speed : 4.6);
      // A hit makes them stumble
      if (a.sinceHurt < 0.18) speed *= 0.4;
    }
    if (kind === 'boss' && b.rush < 0 && sees && flat > 6) {
      speed *= 2.3;
      if (b.rush < -1.4) b.rush = 6;
    }
    // Zombies stop at arm's length instead of walking into the camera
    if (flat < k.reach * 0.72 && Math.abs(t.y - a.y) < 1.2) speed = flat < k.reach * 0.5 ? -1.2 : 0;
    a.yaw = turn(a.yaw, flat < 3 ? Math.atan2(a.x - t.x, a.z - t.z) : Math.atan2(-dx, -dz), 7, dt);
    a.height = a.crawl ? 0.7 : 1.8;
    a.stance = a.crawl ? 'dive' : speed > 4 ? 'sprint' : 'stand';
    const r = moveBody(a, (dx / l) * speed, (dz / l) * speed, 7, dt, m.world.col, 0.34);
    if (r.vaultY !== null && b.climb <= 0) {
      const board = m.world.barricades.find(
        (q) => q.planks > 0 && Math.hypot(q.def.x - a.x, q.def.z - a.z) < q.def.w / 2 + 1 && Math.abs(q.def.y - a.y) < 1
      );
      if (board) {
        b.board += dt * 6;
        a.attackT = Math.max(a.attackT, 0.4);
        if (b.board > 6) {
          b.board = 0;
          m.setPlanks(board.id, board.planks - (kind === 'boss' || kind === 'brute' ? 3 : 1));
        }
      } else {
        a.vy = Math.sqrt(49 * (r.vaultY - a.y + 0.3));
        b.climb = 0.9;
      }
    }
    if (a.y < m.world.col.killPlaneY) m.kill(a, null, 'fall', false, [0, -1, 0]);

    if (flat < k.reach && Math.abs(t.y - a.y) < 1.7 && a.attackT <= 0) {
      a.attackT = kind === 'runner' ? 0.75 : 1.05;
      if (kind === 'bomber') m.kill(a, null, 'blast', false, [0, 1, 0]);
      else {
        m.emit({ t: 'melee', id: a.id, target: t.id });
        b.prey = t;
        b.swing = kind === 'boss' ? 0.4 : kind === 'runner' ? 0.2 : 0.3;
      }
    }

    b.stuck += dt;
    if (b.stuck > 5) {
      const moved = Math.hypot(a.x - b.lx, a.z - b.lz);
      b.stuck = 0;
      b.lx = a.x;
      b.lz = a.z;
      if (moved < 0.4 && flat > 6 && b.board <= 0) {
        const n = m.nav.nodes[m.nav.nearest(a, 6)];
        if (n) {
          a.x = n.x;
          a.y = n.y + 0.05;
          a.z = n.z;
        }
      }
    }
    return reach;
  }
}
