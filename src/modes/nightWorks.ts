import type { Vec3 } from '../core/types';
import { MAX_PLANKS } from '../maps/World';
import type { Actor } from '../sim/Actor';
import { healthAt } from '../sim/Horde';
import type { Match } from '../sim/Match';
import { isMagic, WEAPON_DEFS } from '../weapons/WeaponDefs';
import type { AmmoMod, GoodId } from './goods';
import type { Weaponry } from './Mode';
import { TrophyKills, trophyPower } from './nightTrophies';
import { blastPower, maxHpOf, perkLevel, powerOf } from './nightPerks';
import { harmAt, toolPower } from './nightRules';

const isGun = (w: Weaponry): boolean => w in WEAPON_DEFS;
const TOOLS: ReadonlySet<string> = new Set(['frag', 'sticky', 'fire', 'blast', 'airstrike', 'sentry', 'wingman', 'gunship']);
const THROWN: ReadonlySet<string> = new Set(['frag', 'sticky', 'fire', 'blast']);
/** Armour takes this share of every hit until it is gone. */
const ARMOUR_SHARE = 0.7;
export const armourAt = (round: number): number => Math.round(100 * harmAt(round));
/** Base sentries shoot without end, so each of them is weaker than one that is called for 45 seconds. */
export const sentryPower = (level: number): number => 0.3 * (1 + 0.15 * Math.max(0, level - 1));

interface Burn {
  z: Actor;
  by: Actor;
  /** Damage per second, seconds left and until the next bite. */
  dps: number;
  t: number;
  next: number;
}

/**
 * What the goods do while the fight goes on: special rounds, thorns, shoves, fences and menders. Only the machine that
 * decides runs this. Everything counts by itself here, so that a spark never sets off another one.
 */
export class NightWorks {
  private burns = new Map<string, Burn>();
  private cool = new Map<string, number>();
  private shoved = new Map<string, number>();
  private fenceT = 0;
  private mendT = 0;
  private wins = new TrophyKills();
  /** Damage that is finished: neither goods nor rules change it again. */
  private raw = false;
  /** What the last hit came from. A kill follows its hit at once, so this is also what killed. */
  public last: Weaponry = 'zombie';

  private deal(m: Match, v: Actor, by: Actor | null, dmg: number, w: Weaponry, at?: Vec3): void {
    const was = this.raw;
    this.raw = true;
    m.hurt(v, by, dmg, false, w, at ?? [v.x, v.y + 1.2, v.z]);
    this.raw = was;
  }
  /** A hit made by hand, not one that a spark or a machine made. */
  own(w: Weaponry): boolean {
    return !this.raw && (isGun(w) || w === 'melee');
  }
  /** After a kill made by hand: what the trophies add to it. */
  trophies(m: Match, v: Actor, k: Actor, head: boolean): void {
    if (k.kind !== 'player' || !this.own(this.last)) return;
    const w = this.last;
    const { blast, arc } = this.wins.on(k, head, w);
    const hp = healthAt(m.state.round);
    if (blast) {
      m.emit({ t: 'boom', id: 0, p: [v.x, v.y + 1.2, v.z], r: 3, kind: 'sticky' });
      for (const z of this.around(m, v, 3)) this.deal(m, z, k, hp * 0.5, 'blast');
    }
    if (arc) {
      const near = this.around(m, v, 9).slice(0, 6);
      m.emit({ t: 'spark', kind: 'shock', from: [v.x, v.y + 1.2, v.z], to: near.map((z) => [z.x, z.y + 1.2, z.z] as Vec3) });
      for (const z of near) this.deal(m, z, k, hp * 0.8, 'blast');
    }
    this.last = w;
  }
  private rule(m: Match, k: string): boolean {
    return !!m.state.rules?.includes(k);
  }

  hit(m: Match, v: Actor, by: Actor | null, dmg: number, head: boolean, w: Weaponry): number {
    this.last = w;
    const round = m.state.round;
    if (v.kind === 'player') {
      if (by !== v) dmg *= harmAt(round) * (this.rule(m, 'glass') ? 1.5 : 1);
      const taken = Math.min(v.armour, dmg * ARMOUR_SHARE);
      v.armour -= taken;
      return dmg - taken;
    }
    if (this.raw) return dmg;
    if (TOOLS.has(w)) dmg *= toolPower(round);
    if (by?.kind !== 'player') return dmg;
    dmg *= trophyPower(by, v, w) * powerOf(by) * (this.rule(m, 'glass') ? 1.5 : 1);
    if (THROWN.has(w)) dmg *= blastPower(by);
    const air = !by.grounded;
    if (isGun(w)) {
      if (head) dmg *= 1 + 0.2 * perkLevel(by, 'deadeye');
      if (air) dmg *= 1 + 0.25 * perkLevel(by, 'hangtime');
    }
    if (this.rule(m, 'acrobat') && (isGun(w) || w === 'melee')) dmg *= air || by.stance === 'slide' ? 1.8 : isMagic(w) ? 1 : 0.75;
    // Whoever the radar shows has nowhere to hide
    if (m.arsenal.sweeps.some((s) => s.kind === 'radar')) dmg *= 1.25;
    return dmg;
  }

  struck(m: Match, v: Actor, by: Actor, dmg: number, w: Weaponry, at: Vec3): void {
    if (v.kind === 'player') {
      const l = perkLevel(v, 'thorns');
      if (l && by.kind === 'zombie' && by.alive && w === 'zombie') {
        this.deal(m, by, v, 0.4 * l * healthAt(m.state.round), 'melee');
        m.emit({ t: 'spark', kind: 'shock', from: [v.x, v.y + 1.1, v.z], to: [[by.x, by.y + 1.2, by.z]] });
      }
      return;
    }
    if (this.raw || by.kind !== 'player' || !isGun(w)) return;
    const mods = by.gunWares.get(w as Actor['weapon']);
    if (!mods) return;
    const level = (k: AmmoMod): number => mods[`mod_${k}`] ?? 0;
    const fire = level('fire');
    if (fire) this.ignite(m, v, by, (dmg * 0.2 * fire) / 3);
    const frost = level('frost');
    if (frost) {
      if (v.frostT <= 0) m.emit({ t: 'spark', kind: 'frost', from: at, to: [] });
      v.frost = Math.max(v.frostT > 0 ? v.frost : 0, (0.2 + 0.1 * frost) * (v.zombie === 'boss' ? 0.5 : 1));
      v.frostT = 1.5 + 0.3 * frost;
    }
    const shock = level('shock');
    if (shock && this.ready(m, `s${by.id}`, 0.35) && m.rng.next() < 0.2 + 0.08 * shock) {
      const near = this.around(m, v, 6).slice(0, 1 + shock);
      if (near.length) {
        m.emit({ t: 'spark', kind: 'shock', from: at, to: near.map((z) => [z.x, z.y + 1.2, z.z] as Vec3) });
        for (const z of near) {
          m.horde.shove(z, 0, 0, 0, 0.5);
          this.deal(m, z, by, dmg * 0.6, 'blast');
        }
        this.cool.set(`s${by.id}`, m.clock);
      }
    }
    const blast = level('blast');
    if (blast && this.ready(m, `b${by.id}`, 0.4) && m.rng.next() < 0.15 + 0.07 * blast) {
      m.emit({ t: 'spark', kind: 'blast', from: at, to: [] });
      for (const z of this.around(m, v, 2.4 + 0.2 * blast)) this.deal(m, z, by, dmg * (0.6 + 0.1 * blast), 'blast');
      this.cool.set(`b${by.id}`, m.clock);
    }
  }
  private ready(m: Match, key: string, gap: number): boolean {
    return m.clock - (this.cool.get(key) ?? -9) > gap;
  }
  /** Zombies near this one with nothing in between, the closest first. */
  private around(m: Match, v: Actor, r: number): Actor[] {
    const out: { z: Actor; d: number }[] = [];
    for (const { a: z } of m.horde.brains.values()) {
      const d = Math.hypot(z.x - v.x, z.y - v.y, z.z - v.z);
      if (z !== v && z.alive && d < r && m.world.col.canSee(v.x, v.y + 1.1, v.z, z.x, z.y + 1.1, z.z)) out.push({ z, d });
    }
    return out.sort((a, b) => a.d - b.d).map((o) => o.z);
  }
  private ignite(m: Match, z: Actor, by: Actor, dps: number): void {
    const b = this.burns.get(z.id);
    if (b) {
      b.dps = Math.max(b.dps, dps);
      b.t = 3;
      b.by = by;
      return;
    }
    this.burns.set(z.id, { z, by, dps, t: 3, next: 0.5 });
    m.emit({ t: 'spark', kind: 'fire', from: [z.x, z.y + 1.1, z.z], to: [] });
  }

  update(m: Match, dt: number): void {
    for (const [id, b] of this.burns) {
      b.t -= dt;
      b.next -= dt;
      if (b.next <= 0 && b.z.alive) {
        b.next = 0.5;
        this.deal(m, b.z, b.by, b.dps * 0.5, 'fire');
      }
      if (b.t <= 0 || !b.z.alive) this.burns.delete(id);
    }
    const people = m.people().filter((a) => a.mobile);
    for (const a of people) if (a.stance === 'slide') this.shove(m, a);
    const team = m.state.team ?? {};
    if ((this.fenceT -= dt) <= 0) {
      this.fenceT = 0.5;
      if (team.fence && people.length) this.fence(m, team.fence, people);
    }
    if ((this.mendT -= dt) <= 0) {
      this.mendT = 5;
      if (team.mender) this.mend(m, team.mender, people);
    }
  }
  /** Sliding into them sends them flying. */
  private shove(m: Match, a: Actor): void {
    const l = perkLevel(a, 'shove');
    const v = Math.hypot(a.vx, a.vz);
    if (!l || v < 4.5) return;
    const [dx, dz] = [a.vx / v, a.vz / v];
    let any = '';
    for (const { a: z, rise } of [...m.horde.brains.values()]) {
      const [x, y] = [z.x - a.x, z.z - a.z];
      const d = Math.hypot(x, y);
      if (!z.alive || rise > 0 || d > 1.5 + 0.2 * l || Math.abs(z.y - a.y) > 1.3 || (d > 0.6 && x * dx + y * dz < 0)) continue;
      if (m.clock - (this.shoved.get(z.id) ?? -9) < 0.8) continue;
      this.shoved.set(z.id, m.clock);
      any = z.id;
      const heavy = z.zombie === 'boss' ? 0 : z.zombie === 'brute' || z.zombie === 'shield' ? 0.6 : 1;
      if (heavy) {
        // Forwards and to its own side, so that the way is free
        const side = Math.sign(x * dz - y * dx) || 1;
        const f = (7 + 2 * l) * heavy;
        m.horde.shove(z, (dx + dz * side * 0.5) * f, 4.5 * heavy, (dz - dx * side * 0.5) * f, 0.7 + 0.2 * l);
      }
      this.last = 'melee';
      this.deal(m, z, a, 0.3 * l * healthAt(m.state.round) * powerOf(a), 'melee');
    }
    if (any) m.emit({ t: 'swing', id: a.id, hit: any });
    if (this.shoved.size > 200) this.shoved.clear();
  }
  private fence(m: Match, l: number, people: Actor[]): void {
    for (const b of m.world.barricades) {
      if (b.planks <= 0) continue;
      const { x, y, z, w, axis } = b.def;
      const to: Vec3[] = [];
      for (const { a } of [...m.horde.brains.values()]) {
        const [along, across] = axis === 'x' ? [a.x - x, a.z - z] : [a.z - z, a.x - x];
        if (!a.alive || Math.abs(along) > w / 2 + 0.6 || Math.abs(across) > 1.4 || Math.abs(a.y - y) > 1.2) continue;
        a.frost = Math.max(a.frostT > 0 ? a.frost : 0, 0.5);
        a.frostT = Math.max(a.frostT, 0.7);
        to.push([a.x, a.y + 1.1, a.z]);
        const by = people.reduce((p, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(p.x - x, p.z - z) ? q : p));
        this.last = 'sentry';
        this.deal(m, a, by, 0.14 * l * healthAt(m.state.round), 'sentry');
      }
      if (to.length) m.emit({ t: 'spark', kind: 'shock', from: [x, y + 1, z], to: to.slice(0, 4) });
    }
  }
  /** Boards come back one by one, and so does armour. */
  private mend(m: Match, l: number, people: Actor[]): void {
    for (let i = 0; i < l; i++) {
      const b = m.world.barricades.filter((q) => q.planks < MAX_PLANKS).sort((p, q) => p.planks - q.planks)[0];
      if (b) m.setPlanks(b.id, b.planks + 1, 'mender');
    }
    const full = armourAt(m.state.round);
    for (const a of people) if (a.armour > 0) a.armour = Math.min(full, a.armour + full * 0.06 * l);
  }
  /** The self-revive does not go unnoticed. */
  phoenix(m: Match, a: Actor): void {
    m.emit({ t: 'boom', id: 0, p: [a.x, a.y + 0.4, a.z], r: 6, kind: 'phoenix' });
    a.shield = 3;
    for (const { a: z } of [...m.horde.brains.values()]) {
      const [x, y] = [z.x - a.x, z.z - a.z];
      const d = Math.hypot(x, y) || 1;
      if (!z.alive || d > 6 || Math.abs(z.y - a.y) > 2.5) continue;
      if (z.zombie !== 'boss') m.horde.shove(z, (x / d) * 11, 5, (y / d) * 11, 1.2);
      this.deal(m, z, a, healthAt(m.state.round) * (z.zombie === 'boss' ? 1 : 0.7), 'blast');
    }
  }
}

/** Health and the perks that others know by name follow from the goods. Call it whenever those change. */
export function fit(a: Actor): void {
  const was = a.maxHp;
  a.maxHp = maxHpOf(a);
  // More room is filled at once, less cuts off
  if (a.alive && !a.downed) a.hp = Math.min(a.maxHp, a.hp + Math.max(0, a.maxHp - was));
  for (const p of ['plates', 'hands', 'tempo', 'run'] as const)
    if ((a.wares[`perk_${p}` as GoodId] ?? 0) > 0) a.perks.add(p);
    else a.perks.delete(p);
  a.rev++;
}
