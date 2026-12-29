import type { Vec3 } from '../core/types';
import { tierMult } from '../weapons/Gunsmith';
import {
  BOW_DEF,
  BOW_POWER,
  bowAt,
  bowIndex,
  BRIAR,
  CHIME,
  FLIGHT,
  FLOCK,
  FULL_POWER,
  GRIP,
  GUST,
  HOME,
  pullOf,
  SKIP,
  SWEEP,
  TOLL,
  type Bow,
} from '../weapons/BowDefs';
import { wider } from '../weapons/WonderDefs';
import type { Actor } from './Actor';
import type { BowEvent, SimEvent } from './events';
import type { Match } from './Match';

/** One arrow let go, so that whatever it does counts as one hit at most. */
interface Loose {
  by: string;
  tier: number;
  hit: boolean;
  /** What every bite is worth, and how many it has taken. */
  power: number;
  fell: number;
  /** Small bells it has rung. One shot rings each of them once. */
  rung: Set<number>;
}
export interface Arrow {
  n: number;
  of: Loose;
  bow: Bow;
  p: Vec3;
  v: Vec3;
  /** Metres per second it loses to the ground. None once it has turned. */
  drop: number;
  age: number;
  flown: number;
  /** What a hit of it is worth. */
  k: number;
  /** Bodies it still goes through, and how many it may after a turn. */
  left: number;
  through: number;
  turns: number;
  /** How often its tip may still do something. */
  tips: number;
  /** Small ones that came out of a Flock. */
  small: boolean;
  back: boolean;
  met: Set<Actor>;
  /** Guests let it wait at a wall until the host says what became of it. */
  rests: number;
}
export interface Toll {
  n: number;
  of: Loose;
  p: Vec3;
  /** Whoever it sticks in. It goes where that one goes. */
  z: Actor | null;
  k: number;
  r: number;
  i: number;
  t: number;
}
export interface Briar {
  n: number;
  of: Loose;
  list: Actor[];
  k: number;
  t: number;
  next: number;
}

const cm = (v: Vec3): Vec3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
const chest = (a: Actor): number => a.y + a.height * 0.55 * a.size;
const mid = (a: Actor): Vec3 => [a.x, chest(a), a.z];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
/** How often a tip works on one way. A Briar binds a second group further on. */
const tipsOf = (b: Bow): number => (b.tip === 'briar' && b.grip !== 'volley' ? 2 : 1);
const times = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];

/**
 * Everything that leaves a Nocturne. As with the wonder guns the machine that decides moves and hurts, and the others keep the
 * same things from the news, so that they can draw them and go on when the host is gone.
 */
export class Arrows {
  public flying: Arrow[] = [];
  public tolls: Toll[] = [];
  public briars: Briar[] = [];
  private falls: { z: Actor; of: Loose; k: number; t: number }[] = [];
  /** Last gust of everybody: three arrows on one spot are one wind. */
  private winds = new Map<string, { p: Vec3; at: number }>();
  /** Damage that is passed on is not passed on again. */
  private passing = false;
  private toldAt = 0;

  constructor(private m: Match) {}

  private tell(e: BowEvent): void {
    this.m.emit({ t: 'bow', ...e } as SimEvent);
  }
  private around(p: Vec3, r: number): Actor[] {
    const { wonders } = this.m;
    return wonders.zombies().filter((z) => Math.hypot(z.x - p[0], chest(z) - p[1], z.z - p[2]) < r + 0.35 * z.size && wonders.sees(p, z));
  }
  private bite(z: Actor, of: Loose, k: number, at?: Vec3): void {
    const by = this.m.actors.get(of.by);
    if (!by || !z.mobile || k <= 0) return;
    if (!of.hit) {
      of.hit = true;
      by.hits++;
    }
    const share = z.zombie === 'boss' ? BOW_POWER.boss : BOW_POWER.share;
    this.m.hurt(
      z,
      by,
      BOW_DEF.damage * tierMult(of.tier) * k * of.power,
      false,
      'nocturne',
      at ?? mid(z),
      false,
      false,
      Math.min(1, share * k * of.power) * z.maxHp
    );
    if (!z.alive) this.fell(of);
  }
  private fell(of: Loose): void {
    if (++of.fell === SWEEP) this.m.mode.sweep?.(this.m, of.by);
  }
  /** Small bells on the way from `p` along `d`. */
  private chimes(a: Arrow, d: Vec3, far: number): void {
    this.m.world.def.chimes?.forEach(({ p }, n) => {
      if (a.of.rung.has(n)) return;
      const g: Vec3 = [p[0] - a.p[0], p[1] - a.p[1], p[2] - a.p[2]];
      const t = Math.min(far, Math.max(0, g[0] * d[0] + g[1] * d[1] + g[2] * d[2]));
      if (Math.hypot(g[0] - d[0] * t, g[1] - d[1] * t, g[2] - d[2] * t) < CHIME.r) {
        a.of.rung.add(n);
        this.m.mode.chime?.(this.m, n, a.of.by);
      }
    });
  }

  // ---- letting go --------------------------------------------------------------------

  /** Somebody lets go, already checked. `draw`: 0..1. */
  loose(a: Actor, bow: Bow, o: Vec3, d: Vec3, draw: number, tier = a.tier): void {
    const g = GRIP[bow.grip];
    const of: Loose = { by: a.id, tier, hit: false, power: bow.full ? FULL_POWER : 1, fell: 0, rung: new Set() };
    const pull = pullOf(draw);
    const speed = g.speed * (0.55 + 0.45 * draw);
    const flat = Math.hypot(d[0], d[2]) || 1;
    const vs: Vec3[] = [];
    const first = this.m.nextId();
    for (let i = 0; i < g.n; i++) {
      if (i) this.m.nextId();
      // A flat fan, the middle one straight on
      const w = (i - (g.n - 1) / 2) * g.fan;
      const dir = unit([d[0] - (d[2] / flat) * w, d[1], d[2] + (d[0] / flat) * w]);
      const v = times(dir, speed);
      vs.push(cm(v));
      const through = bow.grip === 'longdraw' && draw < 0.9 ? 2 : g.through;
      this.fly(first + i, of, bow, o, v, g.weight * pull, through);
    }
    this.tell({ k: 'loose', by: a.id, n: first, p: cm(o), v: vs, b: bowIndex(bow), tier });
  }
  private fly(n: number, of: Loose, bow: Bow, o: Vec3, v: Vec3, k: number, through: number, small = false): Arrow {
    const a: Arrow = {
      n,
      of,
      bow,
      p: [...o],
      v: [...v],
      drop: small ? 0 : FLIGHT.drop,
      age: 0,
      flown: 0,
      k,
      left: through,
      through,
      turns: 0,
      tips: tipsOf(bow),
      small,
      back: false,
      met: new Set(),
      rests: 0,
    };
    this.flying.push(a);
    return a;
  }

  // ---- flight ------------------------------------------------------------------------

  private move(a: Arrow, dt: number): boolean {
    const { m } = this;
    a.age += dt;
    if (!m.authority) return this.shadow(a, dt);
    if (a.back && this.homeward(a)) {
      this.tell({ k: 'caught', n: a.n, by: a.of.by, p: cm(a.p) });
      return false;
    }
    a.v[1] -= a.drop * dt;
    const speed = Math.hypot(...a.v) || 1e-6;
    const d = times(a.v, 1 / speed);
    const step = speed * dt;
    const wall = m.wonders.free(a.p, d, step + 0.1);
    const far = wall.n ? Math.max(0, wall.t - 0.06) : step;
    this.chimes(a, d, far);
    // Everybody on the way, the closest first
    const wide = a.back ? HOME.wide : FLIGHT.wide;
    const met: { z: Actor; t: number }[] = [];
    for (const z of m.wonders.zombies()) {
      if (a.met.has(z)) continue;
      const [x, y, k] = [z.x - a.p[0], chest(z) - a.p[1], z.z - a.p[2]];
      const t = Math.min(far, Math.max(0, x * d[0] + y * d[1] + k * d[2]));
      const off = Math.hypot(x - d[0] * t, k - d[2] * t);
      const up = y - d[1] * t;
      if (off < wide * Math.max(1, z.size) && up > -1.05 * z.size && up < Math.max(a.back ? HOME.high : 0, 1.05 * z.size))
        met.push({ z, t });
      else if (a.bow.limbs === 'flock' && !a.small && this.over(a, d, z)) return this.split(a);
    }
    met.sort((p, q) => p.t - q.t);
    for (const { z, t } of met) {
      if (!z.alive) continue;
      const at: Vec3 = [a.p[0] + d[0] * t, a.p[1] + d[1] * t, a.p[2] + d[2] * t];
      if (a.bow.limbs === 'flock' && !a.small) {
        a.p = at;
        return this.split(a);
      }
      if (this.strike(a, z, at)) continue;
      a.p = at;
      if (a.bow.limbs === 'homecoming' && !a.back) return this.turnHome(a);
      this.tell({ k: 'stop', n: a.n, p: cm(at), z: z.id });
      return false;
    }
    a.p = [a.p[0] + d[0] * far, a.p[1] + d[1] * far, a.p[2] + d[2] * far];
    a.flown += far;
    if (wall.n) return this.land(a, d, wall.n);
    if (a.bow.limbs === 'homecoming' && !a.back && a.flown > HOME.far) return this.turnHome(a);
    if (a.age > FLIGHT.life + (a.back ? 1.5 : 0) || a.flown > FLIGHT.far * 2 || a.p[1] < m.world.col.killPlaneY) {
      this.tell({ k: 'stop', n: a.n, p: cm(a.p) });
      return false;
    }
    return true;
  }
  /** True when it goes on through this one. */
  private strike(a: Arrow, z: Actor, at: Vec3): boolean {
    a.met.add(z);
    const pt: Vec3 = [z.x, at[1], z.z];
    // Whoever is tied up first suffers together with the others
    if (a.bow.tip === 'briar') this.work(a, pt, z);
    this.bite(z, a.of, a.k, pt);
    if (a.bow.tip !== 'briar') this.work(a, pt, z);
    return a.left-- > 0;
  }
  private work(a: Arrow, p: Vec3, z: Actor | null): void {
    if (a.tips <= 0) return;
    // Bound a moment ago by this very arrow or the one next to it
    if (a.bow.tip === 'briar' && z && this.briars.some((b) => b.of.by === a.of.by && b.t > BRIAR.time - 0.3 && b.list.includes(z))) return;
    a.tips--;
    if (a.bow.tip === 'gust') this.blow(a, p);
    else if (a.bow.tip === 'toll') this.hang(a, p, z);
    else this.tie(a, p);
  }
  /** It met something solid. */
  private land(a: Arrow, d: Vec3, n: Vec3): boolean {
    if (a.bow.limbs === 'flock' && !a.small && !this.split(a, true)) return false;
    if (a.bow.limbs === 'homecoming' && !a.back) {
      this.work(a, a.p, null);
      return this.turnHome(a);
    }
    if (a.bow.limbs === 'skip' && a.turns < SKIP.most) {
      this.work(a, a.p, null);
      return this.skip(a, d, n);
    }
    this.work(a, a.p, null);
    this.tell({ k: 'stop', n: a.n, p: cm(a.p), d: cm(d) });
    return false;
  }

  // ---- limbs -------------------------------------------------------------------------

  /** Off the wall, and a little towards whoever stands there. */
  private skip(a: Arrow, d: Vec3, n: Vec3): boolean {
    const { wonders } = this.m;
    const dot = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
    let to: Vec3 = unit([d[0] - 2 * dot * n[0], d[1] - 2 * dot * n[1], d[2] - 2 * dot * n[2]]);
    const from: Vec3 = [a.p[0] + n[0] * 0.12, a.p[1] + n[1] * 0.12, a.p[2] + n[2] * 0.12];
    let best = Infinity;
    let aim: Vec3 | null = null;
    for (const z of wonders.zombies()) {
      const g: Vec3 = [z.x - from[0], chest(z) - from[1], z.z - from[2]];
      const l = Math.hypot(...g);
      if (l > SKIP.reach || l < 0.6 || g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0.02 || !wonders.sees(from, z)) continue;
      // Rather a fresh one, and rather one on the way
      const cost = l * (1.4 - (g[0] * to[0] + g[1] * to[1] + g[2] * to[2]) / l) + (a.met.has(z) ? 9 : 0);
      if (cost < best) [best, aim] = [cost, times(g, 1 / l)];
    }
    if (aim) to = aim;
    a.turns++;
    a.k *= SKIP.keep;
    a.met.clear();
    a.left = a.through;
    a.tips = tipsOf(a.bow);
    a.drop = 0;
    a.flown = 0;
    a.p = from;
    a.v = times(to, Math.max(40, Math.hypot(...a.v) * 0.94));
    this.tell({ k: 'turn', n: a.n, p: cm(a.p), v: cm(a.v), back: false });
    return a.age < FLIGHT.life;
  }
  private turnHome(a: Arrow): boolean {
    a.back = true;
    a.met.clear();
    a.left = a.through + 4;
    a.tips = tipsOf(a.bow);
    a.drop = 0;
    a.flown = 0;
    a.age = 0;
    this.homeward(a);
    this.tell({ k: 'turn', n: a.n, p: cm(a.p), v: cm(a.v), back: true });
    return true;
  }
  /** Back to whoever let it go, wherever that is now. True when it is there. */
  private homeward(a: Arrow): boolean {
    const by = this.m.actors.get(a.of.by);
    if (!by) return false;
    const to: Vec3 = [by.x - a.p[0], by.y + 1.2 - a.p[1], by.z - a.p[2]];
    const l = Math.hypot(...to);
    if (l < 1.4) return true;
    a.v = times(to, HOME.speed / l);
    return false;
  }
  /** Is it above somebody soon? */
  private over(a: Arrow, d: Vec3, z: Actor): boolean {
    const [x, k] = [z.x - a.p[0], z.z - a.p[2]];
    const l = Math.hypot(d[0], d[2]) || 1;
    const t = (x * d[0] + k * d[2]) / l;
    return (
      a.flown > 1.5 && t > 0 && t < FLOCK.near && Math.abs(x * d[2] - k * d[0]) / l < 1.4 && Math.abs(chest(z) - a.p[1] - d[1] * t) < 2.2
    );
  }
  /** One becomes many, and they come down from above. True when it stays one: at a wall with nobody below. */
  private split(a: Arrow, wall = false): boolean {
    const { m } = this;
    const { col } = m.world;
    // Not inside of whatever it met
    const back = unit(a.v);
    const p: Vec3 = [a.p[0] - back[0] * 0.2, a.p[1] - back[1] * 0.2, a.p[2] - back[2] * 0.2];
    const roof = col.raycast(...p, 0, 1, 0, FLOCK.high + 0.4);
    const top: Vec3 = [p[0], p[1] + Math.max(0.1, (roof?.t ?? FLOCK.high + 0.4) - 0.4), p[2]];
    const r = FLOCK.reach * wider(a.of.tier);
    const prey = m.wonders
      .zombies()
      .map((z) => ({ z, d: Math.hypot(z.x - top[0], z.z - top[2]) }))
      .filter(({ z, d }) => d < r && Math.abs(z.y - p[1]) < 6 && m.wonders.sees(top, z))
      .sort((x, y) => x.d - y.d)
      .map((x) => x.z);
    if (!prey.length && wall) return true;
    const n = a.bow.grip === 'volley' ? FLOCK.volley : FLOCK.n;
    const vs: Vec3[] = [];
    const first = m.nextId();
    for (let i = 0; i < n; i++) {
      if (i) m.nextId();
      // One for everybody, spread over the group when there are more of them than arrows
      const z = prey.length ? prey[prey.length > n ? Math.floor((i * prey.length) / n) : i % prey.length] : null;
      const w = (i / n) * Math.PI * 2;
      const to: Vec3 = z
        ? [z.x - top[0], chest(z) - top[1], z.z - top[2]]
        : [Math.cos(w) * 2 + back[0] * 3, -4, Math.sin(w) * 2 + back[2] * 3];
      const v = times(unit(to), FLOCK.speed);
      vs.push(cm(v));
      const light = a.bow.grip === 'volley';
      const b = this.fly(
        first + i,
        a.of,
        a.bow,
        top,
        v,
        a.k * (light ? FLOCK.light : FLOCK.weight),
        a.bow.grip === 'longdraw' ? 4 : 1,
        true
      );
      // The first ones carry the tip, the others are only arrows
      b.tips = i < (light ? 1 : tipsOf(a.bow) + 1) ? 1 : 0;
    }
    this.tell({ k: 'split', n: a.n, p: cm(p), top: cm(top), first, v: vs });
    this.flying = this.flying.filter((x) => x !== a);
    return false;
  }

  // ---- tips --------------------------------------------------------------------------

  private blow(a: Arrow, p: Vec3): void {
    const { m } = this;
    const last = this.winds.get(a.of.by);
    const again = !!last && m.clock - last.at < 0.12 && Math.hypot(last.p[0] - p[0], last.p[1] - p[1], last.p[2] - p[2]) < 2;
    const r = GUST.r * wider(a.of.tier);
    if (!again) {
      this.winds.set(a.of.by, { p: [...p], at: m.clock });
      this.tell({ k: 'gust', by: a.of.by, p: cm(p), r });
    }
    for (const z of this.around(p, r)) {
      this.bite(z, a.of, a.k * GUST.first);
      if (!z.alive) continue;
      const [x, k] = [z.x - p[0], z.z - p[2]];
      const l = Math.hypot(x, k) || 1;
      if (z.zombie !== 'boss' && z.glass <= 0) m.horde.shove(z, (x / l) * 1.4, GUST.up, (k / l) * 1.4, GUST.rest);
      const f = this.falls.find((q) => q.z === z);
      if (f) f.k = Math.max(f.k, a.k);
      else this.falls.push({ z, of: a.of, k: a.k, t: GUST.land });
    }
  }
  private hang(a: Arrow, p: Vec3, z: Actor | null): void {
    const near = this.tolls.find(
      (q) => q.of.by === a.of.by && q.i < 2 && Math.hypot(q.p[0] - p[0], q.p[1] - p[1], q.p[2] - p[2]) < TOLL.merge
    );
    if (near) {
      near.k = Math.min(near.k + a.k, Math.max(near.k, 2.4));
      return;
    }
    const n = this.m.nextId();
    const r = TOLL.r * wider(a.of.tier);
    this.tolls.push({ n, of: a.of, p: [...p], z, k: a.k, r, i: 0, t: TOLL.first });
    this.tell({ k: 'toll', n, by: a.of.by, p: cm(p), r, ...(z ? { z: z.id } : {}), s: Math.round(a.k * 100) / 100 });
  }
  private ring(b: Toll, dt: number): boolean {
    if (b.z?.alive) b.p = mid(b.z);
    if ((b.t -= dt) > 0) return true;
    b.t += TOLL.every;
    b.i++;
    if (this.m.authority) {
      const all = this.around(b.p, b.r);
      this.tell({ k: 'ring', n: b.n, i: b.i, p: cm(b.p), r: b.r, c: all.length });
      const k = b.k * (0.26 + TOLL.each * Math.min(TOLL.most, all.length));
      for (const z of all) this.bite(z, b.of, k);
    }
    return b.i < TOLL.rings;
  }
  private tie(a: Arrow, p: Vec3): void {
    const { wonders } = this.m;
    const r = BRIAR.r * wider(a.of.tier);
    const near = wonders
      .zombies()
      .map((z) => ({ z, d: Math.hypot(z.x - p[0], chest(z) - p[1], z.z - p[2]) }))
      .filter(({ z, d }) => d < r && (d < 1.2 || wonders.sees(p, z)))
      .sort((x, y) => x.d - y.d)
      .map((x) => x.z);
    const free = near.filter((z) => !this.briars.some((b) => b.list.includes(z)));
    // On one that is tied up already it grows on
    const old = near[0] && this.briars.find((b) => b.list.includes(near[0]));
    if (old) {
      old.list = [...old.list.filter((z) => z.alive), ...free].slice(0, BRIAR.most);
      old.t = BRIAR.time;
      old.k = Math.max(old.k, a.k);
      this.tell({ k: 'briar', n: old.n, by: a.of.by, ids: old.list.map((z) => z.id), s: BRIAR.time });
      this.root(old);
      return;
    }
    if (!free.length) return;
    const b: Briar = { n: this.m.nextId(), of: a.of, list: free.slice(0, BRIAR.most), k: a.k, t: BRIAR.time, next: BRIAR.every };
    this.briars.push(b);
    this.tell({ k: 'briar', n: b.n, by: a.of.by, ids: b.list.map((z) => z.id), s: BRIAR.time });
    this.root(b);
  }
  private root(b: Briar): void {
    for (const z of b.list) if (z.zombie !== 'boss' && z.glass <= 0) this.m.horde.shove(z, 0, 0, 0, BRIAR.root);
  }
  private grow(b: Briar, dt: number): boolean {
    b.t -= dt;
    b.list = b.list.filter((z) => z.alive && this.m.actors.has(z.id));
    if (!this.m.authority) return b.t > 0 && b.list.length > 0;
    if ((b.next -= dt) <= 0) {
      b.next += BRIAR.every;
      this.passing = true;
      for (const z of [...b.list]) this.bite(z, b.of, b.k * BRIAR.thorn);
      this.passing = false;
    }
    return b.t > 0 && b.list.length > 0;
  }
  /** What one of a bundle suffers all suffer, whatever it came from. `dmg` is all of the hit, even if less was needed. */
  suffer(v: Actor, by: Actor | null, dmg: number): void {
    if (this.passing || !this.briars.length || !by) return;
    const b = this.briars.find((x) => x.list.includes(v));
    if (!b) return;
    const share = Math.min(1, dmg / v.maxHp) * BRIAR.back;
    this.passing = true;
    const hit: string[] = [];
    for (const z of [...b.list]) {
      if (z === v || !z.alive) continue;
      hit.push(z.id);
      const k = z.zombie === 'boss' ? Math.min(share * 0.02, BOW_POWER.boss) : share;
      this.m.hurt(z, by, 0, false, 'nocturne', mid(z), false, false, k * z.maxHp);
      if (!z.alive) this.fell(b.of);
    }
    this.passing = false;
    if (hit.length && this.m.clock - this.toldAt > 0.1) {
      this.toldAt = this.m.clock;
      this.tell({ k: 'share', n: b.n, z: v.id, p: cm(mid(v)) });
    }
  }

  // ---- time --------------------------------------------------------------------------

  update(dt: number): void {
    if (this.flying.length) {
      const now = this.flying;
      this.flying = [];
      const go = now.filter((a) => this.move(a, dt));
      // A Flock has put new ones into the list in the meantime
      this.flying = [...go, ...this.flying];
    }
    if (this.tolls.length) this.tolls = this.tolls.filter((b) => this.ring(b, dt));
    if (this.briars.length) this.briars = this.briars.filter((b) => this.grow(b, dt));
    if (!this.falls.length) return;
    const due = this.falls.filter((f) => (f.t -= dt) <= 0);
    if (!due.length) return;
    this.falls = this.falls.filter((f) => f.t > 0);
    for (const f of due) this.bite(f.z, f.of, f.k * GUST.fall);
  }

  /** What a guest sees of an arrow: straight on until something solid or the next news. */
  private shadow(a: Arrow, dt: number): boolean {
    if (a.rests) return (a.rests -= dt) > 0;
    if (a.back && this.homeward(a)) return false;
    a.v[1] -= a.drop * dt;
    const l = Math.hypot(...a.v) || 1e-6;
    const h = this.m.world.col.raycast(...a.p, a.v[0] / l, a.v[1] / l, a.v[2] / l, l * dt + 0.1);
    if (h && h.box?.breakId === undefined) a.rests = 0.5;
    const s = h ? Math.max(0, h.t - 0.06) / l : dt;
    for (const i of [0, 1, 2] as const) a.p[i] += a.v[i] * s;
    return a.age < FLIGHT.life + 1.5;
  }
  /** Guests keep what the host tells. */
  follow(e: SimEvent): void {
    if (e.t !== 'bow') return;
    const { m } = this;
    const of = (by: string, tier = 0): Loose => ({ by, tier, hit: true, power: 1, fell: 0, rung: new Set() });
    switch (e.k) {
      case 'loose': {
        const bow = bowAt(e.b);
        const g = GRIP[bow.grip];
        e.v.forEach((v, i) => this.fly(e.n + i, of(e.by, e.tier), bow, e.p, v, g.weight, g.through));
        break;
      }
      case 'turn': {
        const a = this.flying.find((x) => x.n === e.n);
        if (!a) break;
        a.p = [...e.p];
        a.v = [...e.v];
        a.back = e.back;
        a.age = a.rests = a.drop = 0;
        a.turns++;
        break;
      }
      case 'split': {
        const a = this.flying.find((x) => x.n === e.n);
        this.flying = this.flying.filter((x) => x !== a);
        if (a) e.v.forEach((v, i) => this.fly(e.first + i, a.of, a.bow, e.top, v, a.k * FLOCK.weight, 1, true));
        break;
      }
      case 'stop':
      case 'caught':
        this.flying = this.flying.filter((x) => x.n !== e.n);
        break;
      case 'toll':
        this.tolls.push({
          n: e.n,
          of: of(e.by),
          p: [...e.p],
          z: (e.z && m.actors.get(e.z)) || null,
          k: e.s,
          r: e.r,
          i: 0,
          t: TOLL.first,
        });
        break;
      case 'briar': {
        const list = e.ids.map((id) => m.actors.get(id)).filter((z) => z !== undefined);
        const b = this.briars.find((x) => x.n === e.n);
        if (b) Object.assign(b, { list, t: e.s });
        else this.briars.push({ n: e.n, of: of(e.by), list, k: 0.6, t: e.s, next: BRIAR.every });
        break;
      }
    }
  }
  clear(): void {
    this.flying = [];
    this.tolls = [];
    this.briars = [];
    this.falls = [];
  }
}
