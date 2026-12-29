import { wrapAngle } from '../core/Rng';
import type { StreakId, ThrowId, Vec3 } from '../core/types';
import { computeStats, type WeaponStats } from '../weapons/Gunsmith';
import { STREAK_COST } from '../weapons/Kit';
import { defaultAttachments } from '../weapons/WeaponDefs';
import type { Actor } from './Actor';
import { scatter, segmentSphere, trace } from './Combat';
import type { CloudKind, SimEvent, UnitKind } from './events';
import type { Match } from './Match';

export interface Cloud {
  id: number;
  kind: CloudKind;
  by: string;
  p: Vec3;
  r: number;
  /** Seconds left. */
  t: number;
}
export interface Unit {
  id: number;
  kind: UnitKind;
  by: string;
  p: Vec3;
  yaw: number;
  pitch: number;
  t: number;
  hp: number;
  /** Second drone of the same owner flies on the other side. */
  slot: number;
  /** Share of the usual damage. Only the machines of the night shift have it. */
  power?: number;
}
/** Radar and jammer: who called it and for how long. */
export interface Sweep {
  kind: 'radar' | 'jammer';
  by: string;
  team: number;
  t: number;
}

const UNIT_LIFE: Record<UnitKind, number> = { sentry: 45, wingman: 30, gunship: 25, mine: 900 };
const UNIT_HP: Record<UnitKind, number> = { sentry: 220, wingman: 110, gunship: Infinity, mine: 1 };
const UNIT_RANGE: Record<UnitKind, number> = { sentry: 34, wingman: 28, gunship: 140, mine: 1.7 };
const UNIT_SIZE: Record<UnitKind, number> = { sentry: 0.6, wingman: 0.42, gunship: 0, mine: 0 };
/** Lives as long as the match: machines that belong to the place and not to a scorestreak. */
export const FOREVER = 1e9;
const SWEEP = 20;
const OVERDRIVE = 15;
const SUPPLY_RANGE = 14;
const CLOUD: Record<CloudKind, { r: number; t: number }> = { smoke: { r: 4.6, t: 9 }, fire: { r: 3.4, t: 7 } };
const FUSE: Record<ThrowId, number> = { frag: 2.1, sticky: 1.4, fire: 3, flash: 1.15, smoke: 1.2 };
export const MELEE_RANGE = 2.4;
/** Seconds between two cuts and after a stab. */
export const LIGHT_CUT = 0.45;
export const HEAVY_CUT = 1;

const gun = (damage: number, range: number): WeaponStats => ({
  ...computeStats('dart', defaultAttachments('dart')),
  damage,
  headDamage: damage,
  range,
});
const UNIT_GUN = { sentry: gun(13, 30), wingman: gun(10, 24) };

export interface Thrown {
  id: number;
  kind: ThrowId | 'spit';
  by: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  dmg: number;
  /** Sticky charge: where it holds. An actor id, or '' for the world. */
  stuck?: string;
  off?: Vec3;
}

/** Throwables, clouds, scorestreaks and their machines. Part of a match; decides only with authority. */
export class Arsenal {
  public clouds: Cloud[] = [];
  public units: Unit[] = [];
  public sweeps: Sweep[] = [];
  private cool = new Map<number, number>();
  private aim = new Map<number, { id: string; look: number }>();
  private burnT = 0;

  constructor(private m: Match) {}

  // ---- questions -------------------------------------------------------------

  /** Smoke between two points. */
  hidden(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    for (const c of this.clouds)
      if (c.kind === 'smoke' && segmentSphere(ax, ay, az, bx, by, bz, c.p[0], c.p[1] + 1.4, c.p[2], c.r * 0.82)) return true;
    return false;
  }
  private against(s: Sweep, a: Actor): boolean {
    return s.by !== a.id && (s.team < 0 || s.team !== a.team);
  }
  jammed(a: Actor): boolean {
    return this.sweeps.some((s) => s.kind === 'jammer' && this.against(s, a));
  }
  /** Does a radar sweep show `foe` to `a`? */
  reveals(a: Actor, foe: Actor): boolean {
    return !foe.ghost && this.sweeps.some((s) => s.kind === 'radar' && !this.against(s, a));
  }
  burning(x: number, y: number, z: number): boolean {
    return this.clouds.some((c) => c.kind === 'fire' && Math.hypot(c.p[0] - x, c.p[2] - z) < c.r && Math.abs(c.p[1] - y) < 2);
  }
  unitAt(u: Unit, out: Vec3): Vec3 {
    const { clock, world } = this.m;
    if (u.kind === 'sentry') {
      out[0] = u.p[0];
      out[1] = u.p[1] + 0.95;
      out[2] = u.p[2];
    } else if (u.kind === 'mine') {
      [out[0], out[1], out[2]] = u.p;
    } else if (u.kind === 'wingman') {
      const o = this.m.actors.get(u.by);
      const a = clock * 0.9 + u.slot * Math.PI;
      const from = o?.alive ? o : { x: u.p[0], y: u.p[1], z: u.p[2] };
      out[0] = from.x + Math.cos(a) * 1.3;
      out[2] = from.z + Math.sin(a) * 1.3;
      const roof = world.col.raycast(from.x, from.y + 1.7, from.z, 0, 1, 0, 1.9);
      out[1] = from.y + 1.7 + Math.max(0.3, Math.min(1.7, (roof?.t ?? 9) - 0.35)) + Math.sin(clock * 2.1 + u.slot) * 0.06;
    } else {
      const b = world.def.bounds;
      const a = clock * 0.3;
      out[0] = (b.minX + b.maxX) / 2 + Math.cos(a) * 46;
      out[1] = 34;
      out[2] = (b.minZ + b.maxZ) / 2 + Math.sin(a) * 46;
    }
    return out;
  }

  // ---- scorestreaks -----------------------------------------------------------

  get streaksOn(): boolean {
    return ['ffa', 'tdm', 'domination', 'elimination'].includes(this.m.cfg.mode);
  }
  /** Points without a death. Each streak waits as soon as its price is passed. */
  earn(a: Actor, n: number): void {
    if (!this.streaksOn || !a.kit) return;
    const top = Math.max(...a.kit.streaks.map((s) => STREAK_COST[s]));
    const old = a.run;
    a.run += n;
    a.kit.streaks.forEach((s, i) => {
      if (old < STREAK_COST[s] && a.run >= STREAK_COST[s]) {
        a.bank[i]++;
        this.m.emit({ t: 'earned', id: a.id, kind: s });
      }
    });
    if (a.run >= top) a.run -= top;
  }
  call(a: Actor, kind: StreakId, p: Vec3, dir: number): boolean {
    const m = this.m;
    const i = a.kit?.streaks.indexOf(kind) ?? -1;
    // The night shift sells them one by one, everywhere else they are earned
    const bought = (a.calls[kind] ?? 0) > 0;
    if (!m.authority || !a.mobile || m.state.phase !== 'live') return false;
    if (!bought && (i < 0 || a.bank[i] <= 0 || !this.streaksOn)) return false;
    let at: Vec3 = [a.x, a.y, a.z];
    if (kind === 'sentry') {
      const spot = this.sentrySpot(a);
      if (!spot) {
        m.emit({ t: 'deny', id: a.id, why: 'place' });
        return false;
      }
      at = spot;
    }
    if (kind === 'airstrike') {
      const b = m.world.def.bounds;
      at = [Math.min(b.maxX, Math.max(b.minX, p[0])), p[1], Math.min(b.maxZ, Math.max(b.minZ, p[2]))];
    }
    if (bought) {
      if (!--a.calls[kind]!) delete a.calls[kind];
      a.rev++;
    } else a.bank[i]--;
    m.emit({ t: 'streak', id: a.id, kind, p: round(at), d: Math.round(dir * 100) / 100 });
    this.start(a, kind);
    if (kind === 'resupply')
      for (const o of m.actors.values())
        if (o.mobile && (o === a || !m.hostile(a, o)) && Math.hypot(o.x - a.x, o.y - a.y, o.z - a.z) < SUPPLY_RANGE) {
          o.hp = o.maxHp;
          o.grenades = o.tacticals = 2;
          m.bots.get(o.id)?.restock();
          m.emit({ t: 'grant', id: o.id, what: 'refill', cost: 0 });
        }
    if (kind === 'sentry') this.spawn('sentry', a, at, dir);
    if (kind === 'wingman') this.spawn('wingman', a, at, dir);
    if (kind === 'gunship') {
      // Without a sky two drones take the job
      if (m.world.def.indoor) for (const s of [0, 1]) this.spawn('wingman', a, at, dir, s);
      else this.spawn('gunship', a, at, dir);
    }
    if (kind === 'airstrike') this.strike(a, at, dir);
    return true;
  }
  /** The part of a call that guests repeat on their own. */
  private start(a: Actor, kind: StreakId): void {
    if (kind === 'radar' || kind === 'jammer') {
      this.sweeps = this.sweeps.filter((s) => s.by !== a.id || s.kind !== kind);
      this.sweeps.push({ kind, by: a.id, team: a.team, t: SWEEP });
    }
    if (kind === 'overdrive') a.over = OVERDRIVE;
  }
  private sentrySpot(a: Actor): Vec3 | null {
    const col = this.m.world.col;
    for (const d of [1.7, 1.2]) {
      const x = a.x - Math.sin(a.yaw) * d;
      const z = a.z - Math.cos(a.yaw) * d;
      const f = col.floorBelow(x, a.y + 0.9, z, 2.2);
      if (f !== null && col.canSee(a.x, a.y + 1, a.z, x, f + 0.6, z) && col.hasHeadroom(x, f + 0.05, z, 0.3, 1.2)) return [x, f, z];
    }
    return null;
  }
  private spawn(kind: UnitKind, a: Actor, p: Vec3, yaw: number, slot = 0, life = UNIT_LIFE[kind]): Unit {
    const u: Unit = { id: this.m.nextId(), kind, by: a.id, p: round(p), yaw, pitch: 0, t: life, hp: UNIT_HP[kind], slot };
    this.units.push(u);
    this.m.emit({ t: 'unit', id: u.id, kind, by: a.id, p: u.p, yaw, slot, life: u.t });
    return u;
  }
  /** Sentries that stay, and mines: things that belong to the place. */
  get fixed(): Unit[] {
    return this.units.filter((u) => u.t > FOREVER / 2);
  }
  /** Puts a sentry down in front of somebody, or exactly at a place known from before. */
  station(a: Actor, power: number, at?: { p: Vec3; yaw: number }): boolean {
    const p = at?.p ?? this.sentrySpot(a);
    if (!p) return false;
    this.spawn('sentry', a, p, at?.yaw ?? a.yaw, 0, FOREVER).power = power;
    return true;
  }
  /** Lays mines around somebody, wherever there is floor. Returns how many found a place. */
  lay(a: Actor, n: number): number {
    const col = this.m.world.col;
    let done = 0;
    for (let i = 0; i < n * 3 && done < n; i++) {
      const w = a.yaw + ((i % n) / n) * Math.PI * 2;
      const r = [1.5, 1, 0.5][Math.floor(i / n)];
      const x = a.x - Math.sin(w) * r;
      const z = a.z - Math.cos(w) * r;
      const f = col.floorBelow(x, a.y + 0.6, z, 1.6);
      if (f === null || !col.canSee(a.x, a.y + 0.6, a.z, x, f + 0.3, z)) continue;
      if (this.units.some((u) => u.kind === 'mine' && Math.hypot(u.p[0] - x, u.p[2] - z) < 0.6)) continue;
      this.spawn('mine', a, [x, f, z], 0);
      done++;
    }
    return done;
  }
  layAt(a: Actor, p: Vec3): void {
    this.spawn('mine', a, p, 0);
  }
  private runMine(u: Unit, owner: Actor): void {
    const near = [...this.m.actors.values()].some(
      (e) =>
        e.mobile &&
        e.doing !== 'rise' &&
        this.m.hostile(owner, e) &&
        Math.hypot(e.x - u.p[0], e.z - u.p[2]) < UNIT_RANGE.mine * e.size &&
        Math.abs(e.y - u.p[1]) < 1.4
    );
    if (!near) return;
    this.end(u, false);
    this.m.explode([u.p[0], u.p[1] + 0.3, u.p[2]], 4.4, 320, owner, 'mine');
  }
  private strike(a: Actor, p: Vec3, dir: number): void {
    const { world } = this.m;
    const fx = -Math.sin(dir);
    const fz = -Math.cos(dir);
    for (let i = 0; i < 7; i++) {
      const k = (i - 3) * 4.6;
      const x = p[0] + fx * k;
      const z = p[2] + fz * k;
      const high = world.def.indoor ? p[1] + 2.2 : 60;
      const h = world.col.raycast(x, high, z, 0, -1, 0, high + 20);
      if (h) this.m.explode([x, high - h.t + 0.3, z], 5.4, 170, a, 'strike', 1.7 + i * 0.13);
    }
  }
  /** A bullet on its way: does it meet a machine of the other side before `far`? */
  shotAt(a: Actor, o: Vec3, d: Vec3, far: number, dmg: number): number | null {
    let best: Unit | null = null;
    let bt = far;
    for (const u of this.units) {
      if (!UNIT_SIZE[u.kind] || !this.foeOf(u, a)) continue;
      this.unitAt(u, pos);
      const lx = pos[0] - o[0];
      const ly = pos[1] - o[1];
      const lz = pos[2] - o[2];
      const t = lx * d[0] + ly * d[1] + lz * d[2];
      const q = lx * lx + ly * ly + lz * lz - t * t;
      if (t > 0 && t < bt && q < UNIT_SIZE[u.kind] ** 2) {
        best = u;
        bt = t;
      }
    }
    if (!best) return null;
    this.damageUnit(best, dmg, a);
    return bt;
  }
  damageUnit(u: Unit, dmg: number, by: Actor): void {
    u.hp -= dmg;
    this.m.emit({ t: 'unithit', id: u.id, by: by.id });
    if (u.hp > 0) return;
    this.end(u, true);
    this.earn(by, 50);
  }
  private end(u: Unit, boom: boolean): void {
    this.units = this.units.filter((x) => x !== u);
    this.cool.delete(u.id);
    this.aim.delete(u.id);
    this.m.emit({ t: 'unitend', id: u.id, boom, p: round(this.unitAt(u, [0, 0, 0])) });
  }
  private foeOf(u: Unit, a: Actor): boolean {
    const o = this.m.actors.get(u.by);
    return !!o && this.m.hostile(o, a);
  }

  private runUnit(u: Unit, dt: number): void {
    const m = this.m;
    const owner = m.actors.get(u.by);
    if (!owner) return this.end(u, false);
    if (u.kind === 'mine') return this.runMine(u, owner);
    const range = UNIT_RANGE[u.kind];
    const at = this.unitAt(u, pos);
    let aim = this.aim.get(u.id);
    if (!aim) this.aim.set(u.id, (aim = { id: '', look: 0 }));
    aim.look -= dt;
    const seen = (e: Actor) =>
      m.world.col.canSee(at[0], at[1], at[2], e.x, e.y + e.height * 0.62, e.z) &&
      !this.hidden(at[0], at[1], at[2], e.x, e.y + e.height * 0.62, e.z);
    if (aim.look <= 0) {
      aim.look = 0.2;
      let best = range;
      aim.id = '';
      for (const e of m.actors.values()) {
        if (!e.mobile || e.shield > 0 || !m.hostile(owner, e)) continue;
        const d = Math.hypot(e.x - at[0], e.y + 1 - at[1], e.z - at[2]);
        if (d < best && (!e.ghost || d < 5) && seen(e)) {
          best = d;
          aim.id = e.id;
        }
      }
    }
    const e = m.actors.get(aim.id);
    let cool = (this.cool.get(u.id) ?? 0.7) - dt;
    if (e?.mobile) {
      const dx = e.x - at[0];
      const dy = e.y + e.height * 0.62 - at[1];
      const dz = e.z - at[2];
      const d = Math.hypot(dx, dy, dz) || 1;
      const k = 1 - Math.exp(-7 * dt);
      const want = Math.atan2(-dx, -dz);
      const off = wrapAngle(want - u.yaw);
      u.yaw += off * k;
      u.pitch += (Math.asin(dy / d) - u.pitch) * k;
      if (cool <= 0 && Math.abs(off) < 0.12) {
        const dir = scatter([dx / d, dy / d, dz / d], u.kind === 'gunship' ? 0.022 : 0.034, () => m.rng.next());
        if (u.kind === 'gunship') {
          cool = 0.75;
          const h = m.world.col.raycast(at[0], at[1], at[2], dir[0], dir[1], dir[2], 200);
          const t = h?.t ?? d;
          const p: Vec3 = [at[0] + dir[0] * t, at[1] + dir[1] * t + 0.15, at[2] + dir[2] * t];
          m.emit({ t: 'unitfire', id: u.id, from: round(at), ends: [{ p: round(p), n: [0, 1, 0], s: null }] });
          m.explode(p, 3, 62, owner, 'shell', 0.22);
        } else {
          cool = u.kind === 'sentry' ? 0.11 : 0.17;
          const foes = [...m.actors.values()].filter((x) => m.hostile(owner, x));
          const r = trace(m.world, foes, owner, [...at], dir, UNIT_GUN[u.kind], 0, null);
          for (const id of r.broken) m.damageProp(id, UNIT_GUN[u.kind].damage, [...at]);
          m.emit({ t: 'unitfire', id: u.id, from: round(at), ends: [{ p: round(r.end.p), n: r.end.n, s: r.end.s }] });
          for (const h of r.hits) m.hurt(h.actor, owner, h.dmg * (u.power ?? 1), false, u.kind, h.p);
        }
      }
    } else if (u.kind === 'sentry') u.yaw += Math.sin(m.clock * 0.8 + u.id) * dt * 0.7;
    this.cool.set(u.id, Math.max(0, cool));
  }

  // ---- throwables -------------------------------------------------------------

  /** Returns true when the thing is used up. */
  land(p: Thrown, hit: { nx: number; ny: number; nz: number } | null): boolean {
    const m = this.m;
    if (p.kind === 'spit') return false;
    if (p.kind === 'sticky' && p.stuck === undefined) {
      const near = [...m.actors.values()].find(
        (a) => a.id !== p.by && a.mobile && Math.hypot(a.x - p.x, a.z - p.z) < 0.55 * a.size && p.y > a.y && p.y < a.y + a.height * a.size
      );
      if (near || hit) {
        p.stuck = near?.id ?? '';
        if (near) p.off = [p.x - near.x, p.y - near.y, p.z - near.z];
        p.age = FUSE.sticky - 1.1;
        p.vx = p.vy = p.vz = 0;
        if (m.authority) m.emit({ t: 'stick', id: p.id, p: round([p.x, p.y, p.z]), to: p.stuck });
      }
    }
    if (p.stuck) {
      const a = m.actors.get(p.stuck);
      if (a && p.off) [p.x, p.y, p.z] = [a.x + p.off[0], a.y + p.off[1], a.z + p.off[2]];
    }
    const ground = !!hit && hit.ny > 0.6;
    if (p.age < FUSE[p.kind] && !(p.kind === 'fire' && ground)) return false;
    if (!m.authority) return true;
    const at: Vec3 = [p.x, p.y + 0.1, p.z];
    const by = m.actors.get(p.by) ?? null;
    if (p.kind === 'frag') m.explode(at, 6.2, p.dmg, by, 'frag');
    if (p.kind === 'sticky') m.explode(at, 5, p.dmg, by, 'sticky');
    if (p.kind === 'flash') this.flash(at, by);
    if (p.kind === 'smoke' || p.kind === 'fire') {
      const f = m.world.col.floorBelow(p.x, p.y + 0.3, p.z, 6) ?? p.y;
      const c = CLOUD[p.kind];
      this.cloud({ id: m.nextId(), kind: p.kind, by: p.by, p: round([p.x, f, p.z]), r: c.r, t: c.t });
    }
    return true;
  }
  cloud(c: Cloud): void {
    this.clouds.push(c);
    this.m.emit({ t: 'cloud', id: c.id, kind: c.kind, by: c.by, p: c.p, r: c.r, life: c.t });
  }
  private flash(p: Vec3, by: Actor | null): void {
    const m = this.m;
    const hit: { id: string; k: number }[] = [];
    for (const a of m.actors.values()) {
      if (!a.mobile || (by && by !== a && !m.hostile(by, a))) continue;
      const dx = p[0] - a.x;
      const dy = p[1] - a.eyeY;
      const dz = p[2] - a.z;
      const d = Math.hypot(dx, dy, dz) || 0.1;
      if (d > 24 || !m.world.col.canSee(p[0], p[1] + 0.2, p[2], a.x, a.eyeY, a.z)) continue;
      const c = Math.cos(a.pitch);
      const look = (-Math.sin(a.yaw) * c * dx + Math.sin(a.pitch) * dy - Math.cos(a.yaw) * c * dz) / d;
      const k = (look > 0.35 ? 1 : 0.35) * Math.min(1, 1.25 - d / 24);
      a.blind = Math.max(a.blind, k * 3.2);
      hit.push({ id: a.id, k: Math.round(k * 100) / 100 });
    }
    m.emit({ t: 'flash', p: round(p), by: by?.id ?? '', hit });
  }
  stim(a: Actor): boolean {
    if (!this.m.authority || !a.mobile || a.tacticals <= 0) return false;
    a.tacticals--;
    a.hp = a.maxHp;
    a.haste = 4;
    this.m.emit({ t: 'stim', id: a.id });
    return true;
  }
  /** Quick strike with whatever is in hand. From behind one is enough. */
  /** A quick cut, or a heavy stab: slower and shorter, but it takes one hit. */
  swing(a: Actor, heavy = false): void {
    const m = this.m;
    if (!m.authority || !a.mobile || a.swingT > 0 || m.state.phase !== 'live') return;
    // The knife follows CS: 40 and then 25, a stab 65, from behind 90 and 180. A blow with the gun is slower and hits harder
    const again = a.cutT > 0;
    a.cutT = 1;
    // A little less than the player waits, or a late message would swallow every second cut
    a.swingT = a.blade ? (heavy ? HEAVY_CUT : LIGHT_CUT) * 0.85 : heavy ? 1.05 : 0.6;
    a.shield = 0;
    let best: Actor | null = null;
    let bd = MELEE_RANGE * (heavy ? 0.82 : 1);
    for (const e of m.actors.values()) {
      if (!e.mobile || !m.hostile(a, e)) continue;
      const dx = e.x - a.x;
      const dz = e.z - a.z;
      const d = Math.hypot(dx, dz) || 0.01;
      const front = (-Math.sin(a.yaw) * dx - Math.cos(a.yaw) * dz) / d;
      if (d < bd + (e.size - 1) * 0.4 && Math.abs(e.y - a.y) < 1.5 && (front > 0.62 || d < 0.7)) {
        if (!m.world.col.canSee(a.x, a.eyeY, a.z, e.x, e.y + e.height * 0.6, e.z)) continue;
        best = e;
        bd = d;
      }
    }
    m.emit({ t: 'swing', id: a.id, hit: best?.id ?? '' });
    const eye: Vec3 = [a.x, a.eyeY - 0.2, a.z];
    if (best) {
      const back = Math.cos(wrapAngle(best.yaw - a.yaw)) > 0.5;
      const blade = back ? (heavy ? 180 : 90) : heavy ? 65 : again ? 25 : 40;
      const dmg = best.kind === 'zombie' ? (heavy ? 320 : 160) : a.blade ? blade : back ? 150 : 75;
      m.hurt(best, a, dmg, false, 'melee', [best.x, best.y + 1.2, best.z]);
      return;
    }
    const h = m.world.col.raycast(...eye, -Math.sin(a.yaw), 0, -Math.cos(a.yaw), 1.7);
    if (h?.box?.breakId !== undefined) m.damageProp(h.box.breakId, 90, eye);
  }

  // ---- time -------------------------------------------------------------------

  update(dt: number): void {
    const m = this.m;
    for (const c of this.clouds) c.t -= dt;
    if (this.clouds.some((c) => c.t <= 0)) this.clouds = this.clouds.filter((c) => c.t > 0);
    for (const s of this.sweeps) s.t -= dt;
    if (this.sweeps.some((s) => s.t <= 0)) this.sweeps = this.sweeps.filter((s) => s.t > 0);
    for (const u of this.units) u.t -= dt;
    if (!m.authority) return;
    for (const u of [...this.units]) {
      if (u.t <= 0) this.end(u, false);
      else if (m.state.phase === 'live') this.runUnit(u, dt);
    }
    this.burnT -= dt;
    if (this.burnT > 0) return;
    this.burnT = 0.25;
    for (const c of this.clouds) {
      if (c.kind !== 'fire') continue;
      const by = m.actors.get(c.by) ?? null;
      for (const a of [...m.actors.values()]) {
        if (!a.mobile || Math.hypot(a.x - c.p[0], a.z - c.p[2]) > c.r || Math.abs(a.y - c.p[1]) > 1.8) continue;
        // Fire of a burning zombie does nothing to the horde
        if (c.by === 'horde' && a.kind === 'zombie') continue;
        if (by && by !== a && !m.hostile(by, a)) continue;
        m.hurt(a, by, a.kind === 'zombie' ? 45 : by === a ? 5 : 8, false, 'fire', [c.p[0], c.p[1] + 0.3, c.p[2]]);
      }
    }
  }
  /** A round starts over: nothing stays on the field. */
  clear(): void {
    this.clouds = [];
    for (const u of [...this.units]) this.end(u, false);
    this.sweeps = [];
  }

  /** Guests repeat what the host decided. */
  follow(e: SimEvent): void {
    const m = this.m;
    const a = 'id' in e && typeof e.id === 'string' ? m.actors.get(e.id) : undefined;
    switch (e.t) {
      case 'streak':
        if (a) this.start(a, e.kind);
        break;
      case 'stim':
        if (a) a.haste = 4;
        break;
      case 'cloud':
        this.clouds.push({ id: e.id, kind: e.kind, by: e.by, p: e.p, r: e.r, t: e.life });
        break;
      case 'flash':
        for (const h of e.hit) {
          const o = m.actors.get(h.id);
          if (o) o.blind = Math.max(o.blind, h.k * 3.2);
        }
        break;
      case 'unit':
        this.units.push({ id: e.id, kind: e.kind, by: e.by, p: e.p, yaw: e.yaw, pitch: 0, t: e.life, hp: UNIT_HP[e.kind], slot: e.slot });
        break;
      case 'unitfire': {
        const u = this.units.find((x) => x.id === e.id);
        const p = e.ends[0]?.p;
        if (u && p) {
          const d = Math.hypot(p[0] - e.from[0], p[1] - e.from[1], p[2] - e.from[2]) || 1;
          u.yaw = Math.atan2(-(p[0] - e.from[0]), -(p[2] - e.from[2]));
          u.pitch = Math.asin((p[1] - e.from[1]) / d);
        }
        break;
      }
      case 'unitend':
        this.units = this.units.filter((u) => u.id !== e.id);
        break;
    }
  }
}

const pos: Vec3 = [0, 0, 0];
const round = (v: Vec3): Vec3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
