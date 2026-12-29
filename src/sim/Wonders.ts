import type { Vec3, WeaponId, WonderId } from '../core/types';
import { isBow } from '../weapons/BowDefs';
import { tierMult, type WeaponStats } from '../weapons/Gunsmith';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { BALL, ECHO, GLASS, isWonder, POWER, WHIRL, wider, WIRE } from '../weapons/WonderDefs';
import type { Actor } from './Actor';
import { trace } from './Combat';
import type { SimEvent, WonderEvent } from './events';
import type { Match } from './Match';

/** One pull of the trigger, so that whatever it does counts as one hit at most. */
interface Pull {
  by: string;
  tier: number;
  w: WonderId;
  hit: boolean;
}
export interface Marble extends Pull {
  n: number;
  p: Vec3;
  v: Vec3;
  age: number;
  /** Guests let it lie until the host says what became of it. */
  rests: boolean;
}
export interface Whirl extends Pull {
  n: number;
  p: Vec3;
  r: number;
  t: number;
  /** Seconds since it opened. */
  age: number;
  next: number;
  /** Whoever it reaches, no wall in between. */
  held: Set<Actor>;
}
export interface Post {
  p: Vec3;
  t: number;
}
export interface Wire extends Pull {
  n: number;
  a: Vec3;
  b: Vec3;
  t: number;
  age: number;
  next: number;
}
export interface Ball extends Pull {
  n: number;
  p: Vec3;
  d: Vec3;
  state: 'free' | 'hop' | 'back' | 'lies';
  prey: Actor | null;
  last: string[];
  k: number;
  walls: number;
  t: number;
  to: Vec3;
  /** Fired by a ghost: nobody gets it back. */
  lost: boolean;
}
/** Where somebody was, ten times a second: x, y, z, yaw. */
export type Track = [number, number, number, number][];
interface Take {
  t: number;
  o: Vec3;
  d: Vec3[];
  w: WeaponId;
  tier: number;
  stats: WeaponStats;
  /** How far a bow was drawn. */
  draw: number;
}
export interface Echo extends Pull {
  n: number;
  track: Track;
  age: number;
  takes: Take[];
}
interface Tape {
  at: number;
  track: Track;
  takes: Take[];
}

const cm = (v: Vec3): Vec3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
const chest = (a: Actor): number => a.y + a.height * 0.55 * a.size;
const UP: Vec3 = [0, 1, 0];

/**
 * What the wonder guns do. The machine that decides moves everything and hurts; the others keep the same things from the news,
 * so that they can draw them, ride on them, and go on when the host is gone.
 */
export class Wonders {
  public marbles: Marble[] = [];
  public whirls: Whirl[] = [];
  public posts = new Map<string, Post>();
  public wires: Wire[] = [];
  public balls: Ball[] = [];
  public echoes: Echo[] = [];
  private tapes = new Map<string, Tape>();
  private cold = new Map<string, number>();
  /** When a whirl, a wire or a ball last bit somebody: two on one spot are not twice as strong. */
  private bitten = new Map<Actor, number>();
  private glass = new Map<Actor, { pull: Pull; crack: number; due: number }>();

  constructor(private m: Match) {}

  private tell(e: WonderEvent): void {
    this.m.emit({ t: 'wonder', ...e } as SimEvent);
  }
  zombies(): Actor[] {
    const out: Actor[] = [];
    for (const b of this.m.horde.brains.values()) if (b.a.alive) out.push(b.a);
    return out;
  }
  sees(p: Vec3, a: Actor): boolean {
    return this.m.world.col.canSee(p[0], p[1], p[2], a.x, chest(a), a.z);
  }
  /** Metres until something solid. Panes of glass do not stop it, they break. */
  free(o: Vec3, d: Vec3, max: number): { t: number; n: Vec3 | null } {
    let from = 0;
    for (let i = 0; i < 6; i++) {
      const h = this.m.world.col.raycast(o[0] + d[0] * from, o[1] + d[1] * from, o[2] + d[2] * from, ...d, max - from);
      if (!h) return { t: max, n: null };
      from += h.t;
      const id = h.box?.breakId;
      const pane = id !== undefined && this.m.world.breakables[id].kind === 'glass';
      if (!pane && h.surface !== 'glass') return { t: from, n: [h.nx, h.ny, h.nz] };
      if (pane && this.m.authority) this.m.damageProp(id, 999, o);
      from += 0.12;
    }
    return { t: Math.min(from, max), n: null };
  }

  /**
   * One bite. Against a plain zombie a share of its health counts, or the damage of the tier if that is more. A boss only gives
   * a small share, there the tier decides. Whatever the player trained comes on top of the damage, not of the share.
   */
  private bite(z: Actor, pull: Pull, k: number, at?: Vec3): void {
    const by = this.m.actors.get(pull.by);
    if (!by || !z.mobile) return;
    if (!pull.hit) {
      pull.hit = true;
      by.hits++;
    }
    const p = POWER[pull.w];
    const share = z.zombie === 'boss' ? p.boss : p.share;
    const least = share * k * z.maxHp;
    this.m.hurt(
      z,
      by,
      WEAPON_DEFS[pull.w].damage * tierMult(pull.tier) * k,
      false,
      pull.w,
      at ?? [z.x, chest(z), z.z],
      false,
      false,
      least
    );
  }

  private steady(z: Actor, pull: Pull, k: number, gap: number): void {
    const { clock } = this.m;
    if (clock - (this.bitten.get(z) ?? -9) < gap * 0.8) return;
    if (this.bitten.size > 80) this.bitten.clear();
    this.bitten.set(z, clock);
    this.bite(z, pull, k);
  }

  // ---- the trigger -----------------------------------------------------------------

  /** A pull of the trigger, already checked. `ghost`: an echo of it. */
  fire(a: Actor, w: WonderId, o: Vec3, d: Vec3, tier = a.tier, ghost = false): void {
    const pull: Pull = { by: a.id, tier, w, hit: false };
    if (w === 'undertow') this.toss(pull, o, d);
    else if (w === 'tramline') this.string(a, pull, o, d);
    else if (w === 'firstfrost') this.chill(a, pull, o, d);
    else if (w === 'pinball') this.launch(pull, o, d, ghost);
    else {
      this.sound(pull, o, d);
      if (!ghost) this.summon(a, pull);
    }
  }
  /** Everything a carrier of an Encore shoots is remembered for a while. */
  note(a: Actor, o: Vec3, d: Vec3[], w: WeaponId, stats: WeaponStats, draw = 1): void {
    const tape = this.tapes.get(a.id);
    if (tape && tape.takes.length < 160) tape.takes.push({ t: this.m.clock, o, d, w, tier: a.tier, stats, draw });
  }

  // ---- Undertow --------------------------------------------------------------------

  private toss(pull: Pull, o: Vec3, d: Vec3): void {
    const n = this.m.nextId();
    const v: Vec3 = [d[0] * WHIRL.throw, d[1] * WHIRL.throw + 1.5, d[2] * WHIRL.throw];
    this.marbles.push({ ...pull, n, p: [...o], v, age: 0, rests: false });
    this.tell({ k: 'marble', n, by: pull.by, p: cm(o), v: cm(v), tier: pull.tier });
  }
  private roll(b: Marble, dt: number): boolean {
    b.age += dt;
    if (b.rests) return b.age < 6;
    b.v[1] -= 21 * dt;
    const l = Math.hypot(...b.v) || 1e-6;
    const h = this.m.world.col.raycast(...b.p, b.v[0] / l, b.v[1] / l, b.v[2] / l, l * dt + 0.16);
    if (h && h.ny > 0.5) return this.settle(b);
    if (h) {
      // Heavy: a wall takes nearly everything
      const dot = b.v[0] * h.nx + b.v[1] * h.ny + b.v[2] * h.nz;
      [b.v[0], b.v[1], b.v[2]] = [(b.v[0] - 1.3 * dot * h.nx) * 0.4, (b.v[1] - 1.3 * dot * h.ny) * 0.4, (b.v[2] - 1.3 * dot * h.nz) * 0.4];
    } else for (const i of [0, 1, 2] as const) b.p[i] += b.v[i] * dt;
    if (this.m.authority)
      for (const z of this.zombies())
        if (Math.hypot(z.x - b.p[0], z.z - b.p[2]) < 0.6 * z.size && b.p[1] > z.y - 0.1 && b.p[1] < z.y + 1.9 * z.size) {
          b.v[0] *= 0.1;
          b.v[2] *= 0.1;
          b.v[1] = Math.min(b.v[1], -6);
          break;
        }
    return b.age > 3 || b.p[1] < this.m.world.col.killPlaneY ? false : true;
  }
  /** It lies still. Only the host opens the whirl. */
  private settle(b: Marble): boolean {
    if (!this.m.authority) return (b.rests = true);
    const r = WHIRL.r * wider(b.tier);
    const p = cm([b.p[0], b.p[1], b.p[2]]);
    this.open(b.n, b, p, r);
    this.tell({ k: 'whirl', n: b.n, by: b.by, p, r, tier: b.tier });
    return false;
  }
  private open(n: number, pull: Pull, p: Vec3, r: number): void {
    this.whirls.push({
      by: pull.by,
      tier: pull.tier,
      w: 'undertow',
      hit: pull.hit,
      n,
      p,
      r,
      t: WHIRL.time,
      age: 0,
      next: 0,
      held: new Set(),
    });
  }
  private spin(w: Whirl, dt: number): void {
    const { x, z, y } = { x: w.p[0], y: w.p[1], z: w.p[2] };
    const bite = (w.next -= dt) <= 0;
    if (bite) {
      w.next += WHIRL.every;
      w.held.clear();
      const eye: Vec3 = [x, y + 0.9, z];
      for (const a of this.zombies())
        if (Math.hypot(a.x - x, a.z - z) < w.r && Math.abs(this.m.horde.floorOf(a) - y) < 2.8 && this.sees(eye, a)) w.held.add(a);
    }
    for (const a of [...w.held]) {
      if (!a.alive) continue;
      const [dx, dz] = [x - a.x, z - a.z];
      const d = Math.hypot(dx, dz) || 1e-3;
      if (a.zombie === 'boss') {
        // Too heavy to be pulled, but it wades through it
        a.frost = Math.max(a.frostT > 0 ? a.frost : 0, 0.45);
        a.frostT = Math.max(a.frostT, 0.3);
      } else {
        const v = Math.min(WHIRL.pull, d * 9);
        // Inwards and around
        const s = d > 0.7 ? 0.45 : 0;
        this.m.horde.shove(a, ((dx - dz * s) / d) * v, 0, ((dz + dx * s) / d) * v, 0.25);
      }
      // First it gathers them, then it closes
      if (bite && (a.zombie === 'boss' || (d < WHIRL.crush && w.age > WHIRL.gather))) this.steady(a, w, 1, WHIRL.every);
    }
  }

  // ---- Tramline --------------------------------------------------------------------

  private string(a: Actor, pull: Pull, o: Vec3, d: Vec3): void {
    const h = this.free(o, d, 70);
    const n = h.n ?? UP;
    const p: Vec3 = cm([
      o[0] + d[0] * h.t + n[0] * 0.12,
      o[1] + d[1] * h.t + (n[1] > 0.5 ? WIRE.high : n[1] * 0.12),
      o[2] + d[2] * h.t + n[2] * 0.12,
    ]);
    const first = this.posts.get(a.id);
    const far = first ? Math.hypot(first.p[0] - p[0], first.p[1] - p[1], first.p[2] - p[2]) : 0;
    // Too far, through a wall or into the sky: this one is a new first end
    if (!h.n) return this.tell({ k: 'post', by: a.id, p, on: false });
    if (!first || far > WIRE.far * wider(pull.tier) || far < 1.5 || !this.m.world.col.canSee(...first.p, ...p)) {
      this.posts.set(a.id, { p, t: WIRE.post });
      return this.tell({ k: 'post', by: a.id, p, on: true });
    }
    this.posts.delete(a.id);
    const id = this.m.nextId();
    this.hang(id, pull, first.p, p);
    this.tell({ k: 'wire', n: id, by: a.id, a: first.p, b: p, tier: pull.tier });
  }
  private hang(n: number, pull: Pull, a: Vec3, b: Vec3): void {
    const own = this.wires.filter((w) => w.by === pull.by);
    if (own.length >= WIRE.most) this.wires.splice(this.wires.indexOf(own[0]), 1);
    this.wires.push({
      by: pull.by,
      tier: pull.tier,
      w: 'tramline',
      hit: false,
      n,
      a,
      b,
      t: WIRE.time * wider(pull.tier),
      age: 0,
      next: 0.05,
    });
  }
  private live(w: Wire, dt: number): void {
    if ((w.next -= dt) > 0) return;
    w.next += WIRE.every;
    const near: { z: Actor; d: number; p: Vec3 }[] = [];
    const size = wider(w.tier);
    for (const z of this.zombies()) {
      const p = nearest(w.a, w.b, z.x, z.z);
      const up = Math.max(0, z.y - p[1], p[1] - (z.y + 1.9 * z.size));
      const d = Math.hypot(z.x - p[0], z.z - p[2], up * 1.5);
      if (d < WIRE.arc * size * Math.max(1, z.size) && this.sees(p, z)) near.push({ z, d, p });
    }
    near.sort((p, q) => p.d - q.d);
    const to: Vec3[] = [];
    let arcs = Math.round(WIRE.arcs * size);
    for (const { z, d, p } of near) {
      const touch = d < WIRE.touch * z.size;
      if (!touch && arcs-- <= 0) continue;
      if (to.length < 12) to.push(cm(p), cm([z.x, chest(z), z.z]));
      if (z.zombie !== 'boss') this.m.horde.shove(z, 0, 0, 0, 0.35);
      this.steady(z, w, touch ? 1.4 : 1, WIRE.every);
    }
    if (to.length) this.tell({ k: 'arc', to });
  }

  // ---- First Frost -----------------------------------------------------------------

  private chill(a: Actor, pull: Pull, o: Vec3, d: Vec3): void {
    const size = wider(pull.tier);
    const far = this.free(o, d, GLASS.far * size).t;
    let best: Actor | null = null;
    let bt = Infinity;
    const all = this.zombies();
    for (const z of all) {
      const [x, y, k] = [z.x - o[0], chest(z) - o[1], z.z - o[2]];
      const t = x * d[0] + y * d[1] + k * d[2];
      if (t < 0 || t > far + 0.6 || t > bt) continue;
      const off = Math.hypot(x - d[0] * t, (y - d[1] * t) * 0.6, k - d[2] * t);
      if (off < GLASS.wide * size * Math.max(1, z.size) && this.sees(o, z)) [best, bt] = [z, t];
    }
    const to: Vec3[] = [];
    if (best) {
      // It jumps on to those next to it, plain ones first: glass has had enough
      const seen = new Set<Actor>([best]);
      let from: Actor = best;
      to.push(cm([from.x, chest(from), from.z]));
      this.freeze(from, pull, 1);
      for (let i = Math.round(GLASS.links * size * size); i > 0; i--) {
        let next: Actor | null = null;
        let nd = GLASS.hop * size;
        for (const z of all) {
          const q = Math.hypot(z.x - from.x, z.y - from.y, z.z - from.z) + (z.glass > 0 ? 2 : 0);
          if (!seen.has(z) && z.alive && q < nd && this.sees([from.x, chest(from), from.z], z)) [next, nd] = [z, q];
        }
        if (!next) break;
        seen.add(next);
        this.freeze(next, pull, 0.8);
        to.push(cm([next.x, chest(next), next.z]));
        from = next;
      }
    } else to.push(cm([o[0] + d[0] * far, o[1] + d[1] * far, o[2] + d[2] * far]));
    this.tell({ k: 'beam', by: a.id, to });
  }
  private freeze(z: Actor, pull: Pull, k: number): void {
    if (!z.alive) return;
    if (z.zombie === 'boss') {
      z.frost = Math.max(z.frostT > 0 ? z.frost : 0, 0.4);
      z.frostT = 1;
      return this.bite(z, pull, k);
    }
    const g = this.glass.get(z);
    if (g) {
      if ((g.crack += 0.1 * k) >= GLASS.crack) g.due = Math.min(g.due, 0);
      return;
    }
    const heavy = z.zombie === 'brute' || z.zombie === 'shield' ? 0.6 : 1;
    const c = (this.cold.get(z.id) ?? 0) + GLASS.cold * k * heavy * wider(pull.tier);
    z.frost = Math.max(z.frost, 0.6);
    z.frostT = 1.5;
    if (c < 1) return void this.cold.set(z.id, c);
    this.cold.delete(z.id);
    z.glass = GLASS.time;
    this.glass.set(z, { pull, crack: 0, due: GLASS.time });
    this.m.horde.shove(z, 0, 0, 0, GLASS.time);
    this.tell({ k: 'glass', z: z.id, s: GLASS.time });
  }
  /** It bursts, and what flies around bursts the next ones. */
  private shatter(z: Actor): void {
    const g = this.glass.get(z);
    if (!g) return;
    this.glass.delete(z);
    z.glass = 0;
    if (!z.alive) return;
    const at: Vec3 = [z.x, chest(z), z.z];
    const r = GLASS.splinter * wider(g.pull.tier);
    this.tell({ k: 'shatter', z: z.id, p: cm(at), r });
    for (const o of this.zombies()) {
      const d = Math.hypot(o.x - z.x, o.y - z.y, o.z - z.z);
      if (o === z || d > r || !this.sees(at, o)) continue;
      const q = this.glass.get(o);
      if (q) q.due = Math.min(q.due, 0.03 + d * 0.03);
      else this.bite(o, g.pull, 1);
    }
    this.bite(z, g.pull, 2.6, at);
  }

  // ---- Pinball ---------------------------------------------------------------------

  private launch(pull: Pull, o: Vec3, d: Vec3, lost: boolean): void {
    const n = this.m.nextId();
    this.balls.push({ ...pull, n, p: [...o], d: [...d], state: 'free', prey: null, last: [], k: 0, walls: 0, t: 1.4, to: [...o], lost });
    this.tell({ k: 'ball', n, by: pull.by, p: cm(o), d: cm(d), tier: pull.tier });
  }
  private hop(b: Ball, p: Vec3): void {
    this.tell({ k: 'hop', n: b.n, p: cm(p), to: cm(b.to), s: b.k, on: b.state });
  }
  /** The next one, not the one before if there is a choice. */
  private seek(b: Ball): void {
    const max = Math.round(BALL.hits * wider(b.tier));
    let best: Actor | null = null;
    let bd = Infinity;
    if (b.k < max)
      for (const z of this.zombies()) {
        const i = b.last.indexOf(z.id);
        const d = Math.hypot(z.x - b.p[0], chest(z) - b.p[1], z.z - b.p[2]);
        const cost = d + (i < 0 ? 0 : 6 + i * 3);
        if (d < BALL.reach * wider(b.tier) && cost < bd && this.sees(b.p, z)) [best, bd] = [z, cost];
      }
    if (best) {
      b.prey = best;
      b.state = 'hop';
      // Alone with one it needs a little way to come back with a swing
      b.t = b.last.at(-1) === best.id ? BALL.swing : 0;
      b.to = [best.x, chest(best), best.z];
      return this.hop(b, b.p);
    }
    this.home(b);
  }
  /** Back to where it came from, but a few steps beside it: whoever wants it has to go and get it. */
  private home(b: Ball): void {
    const a = this.m.actors.get(b.by);
    b.prey = null;
    b.state = 'back';
    b.t = 3;
    if (!a || b.lost) {
      b.t = 0;
      return;
    }
    const col = this.m.world.col;
    let at: Vec3 = [a.x, a.y + 0.25, a.z];
    for (let i = 0; i < 8; i++) {
      const w = this.m.rng.range(0, Math.PI * 2);
      const r = this.m.rng.range(2, 3.4);
      const [x, z] = [a.x + Math.cos(w) * r, a.z + Math.sin(w) * r];
      const y = col.floorBelow(x, a.y + 1, z, 3);
      if (y === null || !col.canSee(a.x, a.y + 1, a.z, x, y + 0.5, z)) continue;
      at = [x, y + 0.25, z];
      break;
    }
    b.to = cm(at);
    this.hop(b, b.p);
  }
  private bounce(b: Ball, dt: number): boolean {
    if (!this.m.authority) return this.shadow(b, dt);
    if (b.state === 'lies' || b.state === 'back') {
      if ((b.t -= dt) <= 0) {
        this.tell({ k: 'gone', n: b.n, p: cm(b.p) });
        return false;
      }
      const a = this.m.actors.get(b.by);
      // On its way back it may pass whoever fired it: that alone is no catch
      const here = b.state === 'lies' || Math.hypot(b.to[0] - b.p[0], b.to[2] - b.p[2]) < 0.6;
      if (here && a?.mobile && Math.hypot(a.x - b.p[0], a.z - b.p[2]) < BALL.catch && b.p[1] > a.y - 0.8 && b.p[1] < a.y + 2.4) {
        this.tell({ k: 'catch', n: b.n, by: b.by, p: cm(b.p) });
        return false;
      }
      if (b.state === 'back' && glide(b.p, b.to, BALL.back * dt)) {
        b.state = 'lies';
        b.t = BALL.lies * wider(b.tier);
        this.hop(b, b.p);
      }
      return true;
    }
    if (b.state === 'hop') {
      if (b.t > 0) {
        b.t -= dt;
        return true;
      }
      const z = b.prey!;
      if (!z.alive) {
        this.seek(b);
        return true;
      }
      if (!glide(b.p, [z.x, chest(z), z.z], BALL.speed * dt)) return true;
      this.strike(b, z);
      return true;
    }
    // Straight on until it meets somebody
    if ((b.t -= dt) <= 0) {
      this.seek(b);
      return true;
    }
    const step = BALL.speed * dt;
    const h = this.free(b.p, b.d, step + 0.15);
    if (h.n) {
      const dot = b.d[0] * h.n[0] + b.d[1] * h.n[1] + b.d[2] * h.n[2];
      b.d = [b.d[0] - 2 * dot * h.n[0], b.d[1] - 2 * dot * h.n[1], b.d[2] - 2 * dot * h.n[2]];
      b.to = [...b.d];
      this.tell({ k: 'hop', n: b.n, p: cm(b.p), to: cm(b.d), s: 0, on: 'free' });
      if (++b.walls > BALL.walls) this.seek(b);
      return true;
    }
    for (const i of [0, 1, 2] as const) b.p[i] += b.d[i] * step;
    for (const z of this.zombies())
      if (Math.hypot(z.x - b.p[0], (chest(z) - b.p[1]) * 0.7, z.z - b.p[2]) < 0.85 * Math.max(1, z.size)) {
        this.strike(b, z);
        break;
      }
    return true;
  }
  private strike(b: Ball, z: Actor): void {
    const k = Math.min(BALL.top, Math.pow(BALL.grow, b.k++));
    b.last = [...b.last.filter((id) => id !== z.id), z.id].slice(-4);
    const at: Vec3 = [z.x, chest(z), z.z];
    b.p = [...at];
    if (z.zombie === 'boss') this.steady(z, b, k, BALL.swing * 0.7);
    else this.bite(z, b, k, at);
    this.seek(b);
  }
  /** What a guest sees of it: from one end of the news to the other. */
  private shadow(b: Ball, dt: number): boolean {
    // On the ground the time runs down as it does for the host
    if (b.state === 'lies') return (b.t -= dt) > -1;
    b.t += dt;
    if (b.state === 'free') for (const i of [0, 1, 2] as const) b.p[i] += b.d[i] * BALL.speed * dt;
    else glide(b.p, b.to, (b.state === 'back' ? BALL.back : BALL.speed) * dt);
    return b.t < 8;
  }

  // ---- Encore ----------------------------------------------------------------------

  /** A ring of sound that grows on its way and goes through everybody. */
  private sound(pull: Pull, o: Vec3, d: Vec3): void {
    const size = wider(pull.tier);
    const far = this.free(o, d, ECHO.far * size).t;
    for (const z of this.zombies()) {
      const [x, y, k] = [z.x - o[0], chest(z) - o[1], z.z - o[2]];
      const t = x * d[0] + y * d[1] + k * d[2];
      if (t < 0 || t > far + 0.5) continue;
      const off = Math.hypot(x - d[0] * t, y - d[1] * t, k - d[2] * t);
      if (off < (ECHO.near + ECHO.wide * t) * size + 0.3 * z.size && this.sees(o, z)) this.bite(z, pull, 1);
    }
    this.tell({ k: 'wave', by: pull.by, o: cm(o), p: cm([o[0] + d[0] * far, o[1] + d[1] * far, o[2] + d[2] * far]), r: size });
  }
  private summon(a: Actor, pull: Pull): void {
    if (this.echoes.some((e) => e.by === a.id)) return;
    const tape = this.tapes.get(a.id);
    if (!tape || tape.track.length < 5) return;
    const from = this.m.clock - (tape.track.length - 1) / ECHO.hz;
    const n = this.m.nextId();
    const takes = tape.takes.filter((s) => s.t >= from).map((s) => ({ ...s, t: s.t - from }));
    const track = tape.track.map((p) => [...p]) as Track;
    this.echoes.push({ ...pull, n, track, age: 0, takes });
    this.tell({ k: 'echo', n, by: a.id, track, tier: pull.tier });
  }
  private record(): void {
    for (const a of this.m.people()) {
      if (!a.mobile || !a.guns.some((g) => g.id === 'encore')) {
        this.tapes.delete(a.id);
        continue;
      }
      let t = this.tapes.get(a.id);
      if (!t) this.tapes.set(a.id, (t = { at: 0, track: [], takes: [] }));
      if (this.m.clock < t.at) continue;
      t.at = this.m.clock + 1 / ECHO.hz;
      t.track.push([...cm([a.x, a.y, a.z]), Math.round(a.yaw * 100) / 100]);
      if (t.track.length > ECHO.time * ECHO.hz) t.track.shift();
      while (t.takes.length && t.takes[0].t < this.m.clock - ECHO.time) t.takes.shift();
    }
  }
  private play(e: Echo): void {
    const a = this.m.actors.get(e.by);
    if (!a) return void (e.age = 99);
    while (e.takes.length && e.takes[0].t <= e.age) {
      const s = e.takes.shift()!;
      const d = this.bend(s.o, s.d[0]);
      if (isWonder(s.w)) {
        this.fire(a, s.w, s.o, d, s.tier, true);
        continue;
      }
      if (isBow(s.w)) {
        if (a.bow) this.m.arrows.loose(a, a.bow, s.o, d, s.draw, s.tier);
        continue;
      }
      // The same shot of the same gun, but in the voice of the Encore
      const targets = this.zombies();
      const ends: Vec3[] = [];
      const pull: Pull = { by: e.by, tier: e.tier, w: 'encore', hit: true };
      const by = this.m.actors.get(e.by)!;
      for (const x of s.d.slice(0, 3)) {
        const r = trace(this.m.world, targets, a, s.o, s.d.length > 1 ? this.bend(s.o, x) : d, s.stats, s.tier, null);
        ends.push(cm(r.end.p));
        for (const h of r.hits)
          this.m.hurt(
            h.actor,
            by,
            h.dmg * (s.d.length / Math.min(3, s.d.length)),
            h.head,
            pull.w,
            h.p,
            h.legs,
            false,
            h.actor.zombie === 'boss' ? 0 : ECHO.share * h.actor.maxHp
          );
      }
      this.tell({ k: 'ghostshot', n: e.n, w: s.w, o: cm(s.o), to: ends });
    }
  }
  /** Things have moved in the meantime: the ghost turns a little towards the closest one. */
  private bend(o: Vec3, d: Vec3): Vec3 {
    let best = d;
    let bw = ECHO.bend;
    for (const z of this.zombies()) {
      const [x, y, k] = [z.x - o[0], chest(z) - o[1], z.z - o[2]];
      const l = Math.hypot(x, y, k) || 1;
      if (l > 40) continue;
      const w = Math.acos(Math.min(1, (x * d[0] + y * d[1] + k * d[2]) / l));
      if (w < bw && this.sees(o, z)) [best, bw] = [[x / l, y / l, k / l], w];
    }
    return best;
  }

  // ---- time ------------------------------------------------------------------------

  update(dt: number): void {
    const { authority, state } = this.m;
    if (authority && state.phase === 'live') this.record();
    if (this.marbles.length) this.marbles = this.marbles.filter((b) => this.roll(b, dt));
    for (const w of [...this.whirls]) {
      w.t -= dt;
      w.age += dt;
      if (authority) this.spin(w, dt);
      if (w.t <= 0) this.whirls.splice(this.whirls.indexOf(w), 1);
    }
    for (const [id, p] of this.posts) if ((p.t -= dt) <= 0) this.posts.delete(id);
    for (const w of [...this.wires]) {
      w.t -= dt;
      w.age += dt;
      if (authority) this.live(w, dt);
      if (w.t <= 0) this.wires.splice(this.wires.indexOf(w), 1);
    }
    if (this.balls.length) this.balls = this.balls.filter((b) => this.bounce(b, dt));
    for (const e of [...this.echoes]) {
      e.age += dt;
      if (authority) this.play(e);
      if (e.age > e.track.length / ECHO.hz) this.echoes.splice(this.echoes.indexOf(e), 1);
    }
    if (!authority) {
      for (const z of this.zombies()) if (z.glass > 0) z.glass = Math.max(0.01, z.glass - dt);
      return;
    }
    if (this.cold.size > 60) this.cold.clear();
    if (!this.glass.size) return;
    const runners = this.m.people().filter((p) => p.mobile && Math.hypot(p.vx, p.vz) > GLASS.run);
    for (const [z, g] of [...this.glass]) {
      g.due -= dt;
      z.glass = Math.max(0.01, g.due);
      const run = runners.some((p) => Math.hypot(p.x - z.x, p.z - z.z) < GLASS.touch * z.size && Math.abs(p.y - z.y) < 1.8);
      if (g.due <= 0 || run || !z.alive) this.shatter(z);
    }
  }

  /** Guests keep what the host tells. */
  follow(e: SimEvent): void {
    if (e.t === 'kill') return void this.glass.delete(this.m.actors.get(e.id)!);
    if (e.t !== 'wonder') return;
    const pull = (w: WonderId, tier = 0, by = ''): Pull => ({ w, tier, by, hit: true });
    const ball = 'n' in e ? this.balls.find((b) => b.n === e.n) : undefined;
    switch (e.k) {
      case 'marble':
        this.marbles.push({ ...pull('undertow', e.tier, e.by), n: e.n, p: [...e.p], v: [...e.v], age: 0, rests: false });
        break;
      case 'whirl':
        this.marbles = this.marbles.filter((b) => b.n !== e.n);
        this.open(e.n, pull('undertow', e.tier, e.by), e.p, e.r);
        break;
      case 'post':
        if (e.on) this.posts.set(e.by, { p: e.p, t: WIRE.post });
        break;
      case 'wire':
        this.posts.delete(e.by);
        this.hang(e.n, pull('tramline', e.tier, e.by), e.a, e.b);
        break;
      case 'glass': {
        const z = this.m.actors.get(e.z);
        if (z) z.glass = e.s;
        break;
      }
      case 'shatter': {
        const z = this.m.actors.get(e.z);
        if (z) z.glass = 0;
        break;
      }
      case 'ball':
        this.balls.push({
          ...pull('pinball', e.tier, e.by),
          n: e.n,
          p: [...e.p],
          d: [...e.d],
          state: 'free',
          prey: null,
          last: [],
          k: 0,
          walls: 0,
          t: 0,
          to: [...e.p],
          lost: false,
        });
        break;
      case 'hop':
        if (!ball) break;
        ball.p = [...e.p];
        ball.state = e.on;
        ball.k = e.s;
        ball.t = e.on === 'lies' ? BALL.lies * wider(ball.tier) : 0;
        if (e.on === 'free') ball.d = [...e.to];
        else ball.to = e.to;
        break;
      case 'catch':
      case 'gone':
        this.balls = this.balls.filter((b) => b.n !== e.n);
        break;
      case 'echo':
        this.echoes.push({ ...pull('encore', e.tier, e.by), n: e.n, track: e.track, age: 0, takes: [] });
        break;
    }
  }
  /** The next host goes on with what it knows. A ball in the air lost its aim and starts anew. */
  adopt(): void {
    for (const b of this.balls)
      if (b.state === 'back') b.t = 3;
      else if (b.state !== 'lies') [b.state, b.t, b.prey] = ['free', 0, null];
    for (const z of this.zombies())
      if (z.glass > 0) this.glass.set(z, { pull: { by: '', tier: 0, w: 'firstfrost', hit: true }, crack: 0, due: z.glass });
  }
  /** Who gave something up takes it along. */
  forget(id: string): void {
    this.tapes.delete(id);
    this.posts.delete(id);
  }
}

/** Point of the line from `a` to `b` next to a place, seen from above. */
export function nearest(a: Vec3, b: Vec3, x: number, z: number): Vec3 {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const l = dx * dx + dz * dz || 1e-6;
  const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / l));
  return [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t];
}
/** Moves a point towards another one. True when it is there. */
function glide(p: Vec3, to: Vec3, step: number): boolean {
  const [x, y, z] = [to[0] - p[0], to[1] - p[1], to[2] - p[2]];
  const d = Math.hypot(x, y, z);
  if (d <= step) {
    [p[0], p[1], p[2]] = to;
    return true;
  }
  const k = step / d;
  p[0] += x * k;
  p[1] += y * k;
  p[2] += z * k;
  return false;
}
