import { clamp, Rng } from '../core/Rng';
import type { WeaponId } from '../core/types';
import type { Actor, PerkId, ZombieKind } from '../sim/Actor';
import { ZOMBIES } from '../sim/Horde';
import type { Match } from '../sim/Match';
import type { PowerupKind } from '../sim/events';
import { MAX_PLANKS } from '../maps/World';
import type { ZombieStationKind } from '../maps/MapTypes';
import { PRIMARY_IDS } from '../weapons/WeaponDefs';
import { freshState, type Mode } from './Mode';

export const STATION_COST: Record<Exclude<ZombieStationKind, 'overclock' | 'ammo'>, number> = {
  arsenal: 950,
  perk_plates: 2500,
  perk_hands: 1500,
  perk_tempo: 2000,
  perk_run: 1500,
};
/** What a station asks for, given the tier of the gun in the hands. Better guns eat better ammunition. */
export const priceOf = (kind: ZombieStationKind, tier: number): number =>
  kind === 'overclock' ? 3000 * Math.pow(2, Math.min(tier, 2)) : kind === 'ammo' ? 500 * (tier + 1) : STATION_COST[kind];
/** Everything the weapon box may hand out, and the paint each one wears in this match: fixed by the seed, so it can be built ahead. */
export const BOX_GUNS: WeaponId[] = [...PRIMARY_IDS, 'baron'];
export const BOX_SKINS = 5;
export function boxSkin(seed: number, id: WeaponId): number {
  return 1 + new Rng(seed * 31 + BOX_GUNS.indexOf(id) * 7919 + 1).int(BOX_SKINS);
}
/** Seconds the box rolls, and seconds the gun then waits. */
export const BOX_ROLL = 2.8;
export const BOX_WAIT = 9;
/** Seconds between two rounds, and from the start of one to its first zombie. */
export const PAUSE = 9;
const LEAD_IN = 1.6;
const EXTRACT_TIME = 20;
/** Seconds between two kills that still count as one chain. */
export const CHAIN = 3.5;
const MUTATORS = ['fog', 'sprint', 'headhunter', 'volatile', 'bounty', 'fragile'] as const;
export type Mutator = (typeof MUTATORS)[number];
/** How much faster than in round 1 the horde walks. It grows slowly and stops at a fifth. */
export const hordePace = (round: number, mutator?: string): number =>
  (1 + Math.min(0.2, (round - 1) * 0.0125)) * (mutator === 'sprint' ? 1.15 : 1);
const POWERUPS: PowerupKind[] = ['max_ammo', 'nuke', 'double', 'instakill', 'repair'];
const HOLD_TIME = 45;
export const USE_RANGE = 2.1;

/** Night shift: survive, earn points, finish the job, get out. */
export class Night implements Mode {
  id: Mode['id'] = 'zombies';
  private queue: ZombieKind[] = [];
  private spawnT = 0;
  private pauseT = 0;
  private hold = 0;
  private bossId = '';
  private fuses: number[] = [];
  private drops = 0;
  private opened = false;
  /** Last round whose bonus was paid. */
  private paid = 0;
  /** Guns each player carries, so that the box never offers one of them. */
  private owned = new Map<string, WeaponId[]>();
  /** Kills in quick succession, each worth a little more. */
  private chain = new Map<string, { n: number; t: number }>();

  fill(): number {
    return 0;
  }
  start(m: Match): void {
    m.state = freshState(0, 0);
    m.state.effects = { double: 0, instakill: 0 };
    m.state.quest = { step: 0, total: 6, key: 'fuse', k: 0 };
    for (const a of m.people()) a.points = 500;
    for (const g of m.world.gates) m.setGate(g.def.id, false);
    for (const b of m.world.barricades) m.setPlanks(b.id, MAX_PLANKS);
    // One fuse box in each zone, in a different order per run
    this.fuses = m.world.def.zones.map((_, i) => i).sort(() => m.rng.next() - 0.5);
    this.quest(m);
  }
  respawn(): null {
    return null;
  }
  /** A new life starts with the guns of the class. */
  spawn(m: Match, a: Actor): null {
    this.owned.delete(a.id);
    return null;
  }
  resume(m: Match): void {
    this.fuses = m.world.def.zones.map((_, i) => i);
    this.opened = true;
    const alive = m.horde.brains.size;
    for (let i = alive; i < (m.state.left ?? 0); i++) this.queue.push(i % 3 ? 'runner' : 'walker');
    for (const b of m.horde.brains.values()) if (b.a.zombie === 'boss') this.bossId = b.a.id;
  }

  private round(m: Match, n: number): void {
    const s = m.state;
    s.round = n;
    s.waitNext = 0;
    this.drops = 0;
    const people = Math.max(1, m.people().length);
    const count = Math.min(120, Math.round((5 + n * 2.6 + n * n * 0.09) * (0.65 + 0.35 * people)));
    this.queue = [];
    for (let i = 0; i < count; i++) {
      const r = m.rng.next();
      this.queue.push(
        n >= 7 && r < 0.05 + n * 0.004
          ? 'brute'
          : n >= 4 && r < 0.17
            ? 'spitter'
            : n >= 6 && r < 0.27
              ? 'bomber'
              : r < clamp((n - 1) * 0.09, 0, 0.75) + 0.2
                ? 'runner'
                : 'walker'
      );
    }
    s.special = n % 5 === 4 ? 'rush' : n % 5 === 0 ? 'boss' : undefined;
    if (s.special === 'rush') this.queue = this.queue.map(() => 'runner');
    if (s.special === 'boss') {
      // The boss is the round, the others keep you moving
      this.queue.length = Math.ceil(count * 0.65);
      this.queue.splice(3, 0, 'boss');
    }
    s.mutator = n >= 3 && n % 3 === 0 && !s.special ? m.rng.pick(MUTATORS) : undefined;
    m.horde.speedMult = hordePace(n, s.mutator);
    m.horde.hpMult = s.mutator === 'fragile' ? 0.5 : 1;
    this.spawnT = LEAD_IN;
    m.emit({ t: 'banner', key: 'round', n, name: s.special ?? s.mutator });
    for (const a of m.people()) {
      a.grenades = Math.min(4, a.grenades + 2);
      if (!a.alive) m.respawnNow(a);
    }
  }

  update(m: Match, dt: number): void {
    const s = m.state;
    if (s.phase !== 'live') return;
    if (!this.opened) {
      this.opened = true;
      this.round(m, 1);
    }
    if (s.box && (s.box.t += dt) > BOX_ROLL + BOX_WAIT) s.box = undefined;
    const fx = s.effects!;
    fx.double = Math.max(0, fx.double - dt);
    fx.instakill = Math.max(0, fx.instakill - dt);
    const people = m.people();
    let alive = 0;
    for (const b of m.horde.brains.values()) if (b.a.alive) alive++;
    s.left = this.queue.length + alive;
    m.horde.hurry = !this.queue.length && alive <= 3;
    this.spawnT -= dt;
    const cap = Math.min(28, 10 + s.round * 2 + people.length * 2);
    if (this.queue.length && this.spawnT <= 0 && (alive < cap || this.queue[0] === 'boss')) {
      const z = m.horde.spawn(m, this.queue[0], s.round);
      if (z) {
        if (z.zombie === 'boss') this.bossId = z.id;
        this.queue.shift();
      }
      this.spawnT =
        Math.max(0.24, 1.5 - s.round * 0.1) * ((s.special === 'rush' ? 0.6 : 1) / (0.55 + 0.45 * people.length)) * m.rng.range(0.7, 1.3);
    }
    if (s.left === 0) {
      if (!s.waitNext) {
        s.waitNext = PAUSE;
        if (this.paid < s.round) {
          this.paid = s.round;
          const n = 100 + s.round * 25;
          for (const a of m.people()) a.points += n;
          m.emit({ t: 'banner', key: 'clear', n });
        }
      }
      s.waitNext = Math.max(0.01, s.waitNext - dt);
      if (s.waitNext <= 0.01) this.round(m, s.round + 1);
    } else s.waitNext = 0; // A job called more of them: the break is over
    this.questTick(m, dt);

    s.down = people.filter((a) => a.downed).map((a) => ({ id: a.id, t: Math.max(0, a.timer), self: a.second }));
    // Over when nobody stands and nobody gets up alone
    if (!people.some((a) => a.mobile || (a.downed && a.second)) && people.some((a) => a.deaths > 0 || a.downed)) {
      this.pauseT += dt;
      if (this.pauseT > 1) m.finish(null, false);
    } else this.pauseT = 0;
  }

  /** Worth more for the head, and a little more for each kill of a chain. */
  reward(m: Match, v: Actor, k: Actor, head: boolean): number {
    const s = m.state;
    if (v.kind !== 'zombie') return 0;
    const c = this.chain.get(k.id);
    const n = c && m.clock - c.t < CHAIN ? c.n + 1 : 0;
    this.chain.set(k.id, { n, t: m.clock });
    const mult = (s.effects!.double > 0 ? 2 : 1) * (s.mutator === 'bounty' ? 1.5 : 1);
    const pts = Math.round((ZOMBIES[v.zombie!].points + (head ? 40 : 0) + Math.min(n, 10) * 5) * mult);
    k.points += pts;
    k.score = k.kills;
    return pts;
  }
  onKill(m: Match, v: Actor, k: Actor | null): void {
    if (v.kind !== 'zombie') return;
    const s = m.state;
    const kind = v.zombie!;
    if (kind === 'bomber' || s.mutator === 'volatile') {
      // Points of a chain go to whoever set it off
      m.explode([v.x, v.y + 0.8, v.z], kind === 'bomber' ? 4.6 : 2.8, kind === 'bomber' ? 420 : 160, k, 'bomber', 0.16);
    }
    if (kind === 'boss') {
      if (v.id === this.bossId && s.quest?.key === 'boss') this.next(m);
      this.drop(m, 'max_ammo', v, -0.9);
      this.drop(m, 'forge', v, 0.9);
    } else {
      // Every round leaves something behind, a rush round always ammunition
      const last = !this.queue.length && ![...m.horde.brains.values()].some((b) => b.a !== v && b.a.alive);
      if (last && s.special === 'rush') this.drop(m, 'max_ammo', v);
      else if ((last && !this.drops) || (this.drops < 4 && m.rng.next() < 0.035)) this.drop(m, m.rng.pick(POWERUPS), v);
    }
  }
  private drop(m: Match, kind: PowerupKind, at: Actor, side = 0): void {
    this.drops++;
    // On the floor, even if it died in the air or half in the ground
    const y = m.horde.floorOf(at);
    const n = m.nav.nodes[m.nav.nearest({ x: at.x + side, y, z: at.z }, 6)];
    const p = n && Math.hypot(n.x - at.x, n.z - at.z) > 1.6 ? n : { x: at.x + side, y, z: at.z };
    m.dropPower(kind, [p.x, p.y + 0.9, p.z]);
  }

  private quest(m: Match): void {
    const q = m.state.quest!;
    const zones = m.world.def.zones;
    q.k = 0;
    if (q.step < zones.length) {
      const z = zones[this.fuses[q.step]];
      q.key = 'fuse';
      q.at = [z.x, z.y, z.z];
    } else if (q.step === zones.length) {
      const z = zones[1] ?? zones[0];
      q.key = 'hold';
      q.at = [z.x, z.y, z.z];
      this.hold = 0;
    } else if (q.step === zones.length + 1) {
      q.key = 'boss';
      q.at = undefined;
      if (!m.horde.brains.has(this.bossId)) this.queue.unshift('boss');
      m.emit({ t: 'banner', key: 'boss' });
    } else if (q.step === zones.length + 2) {
      q.key = 'extract';
      this.hold = 0;
      const p = m.world.def.playerSpawns[0];
      q.at = [p.x, p.y, p.z];
      m.emit({ t: 'banner', key: 'extract' });
    } else {
      q.key = 'done';
      q.at = undefined;
    }
    q.total = zones.length + 3;
  }
  private next(m: Match): void {
    const q = m.state.quest!;
    q.step++;
    for (const a of m.people()) a.points += 750;
    m.emit({ t: 'banner', key: 'quest_done', n: q.step });
    this.quest(m);
  }
  private questTick(m: Match, dt: number): void {
    const q = m.state.quest!;
    if (q.key === 'boss') {
      // The bar shows the health the boss has left
      const b = m.actors.get(this.bossId);
      q.k = b ? 1 - b.hp / b.maxHp : 0;
      if (!b && !this.queue.includes('boss')) this.queue.unshift('boss');
      return;
    }
    if (!q.at || q.key === 'done') return;
    const inside = m.people().filter((a) => a.mobile && Math.hypot(a.x - q.at![0], a.z - q.at![2]) < 4.2 && Math.abs(a.y - q.at![1]) < 2.4);
    if (q.key === 'hold') {
      if (inside.length) {
        this.hold += dt;
        this.lure(m, dt);
      } else this.hold = Math.max(0, this.hold - dt * 0.6);
      q.k = this.hold / HOLD_TIME;
      if (q.k >= 1) this.next(m);
    } else if (q.key === 'extract') {
      const all = m.people().filter((a) => a.mobile);
      this.hold = all.length && inside.length === all.length ? this.hold + dt : Math.max(0, this.hold - dt);
      if (this.hold > 0) this.lure(m, dt);
      q.k = Math.min(1, this.hold / EXTRACT_TIME);
      if (q.k >= 1) {
        q.key = 'done';
        // The light that takes them out leaves nothing of the night behind
        m.emit({ t: 'boom', id: 0, p: q.at, r: 30, kind: 'nuke' });
        for (const b of [...m.horde.brains.values()]) m.kill(b.a, null, 'blast', false, [0, 1, 0]);
        m.finish(null, true);
      }
    }
  }
  /** The horde comes for whoever holds a place. */
  private lure(m: Match, dt: number): void {
    if (this.queue.length < 8 && m.rng.next() < dt * 0.7) this.queue.push(m.rng.next() < 0.6 ? 'runner' : 'walker');
  }

  /** `held` counts the seconds the use key has been down. */
  use(m: Match, a: Actor, held: number): void {
    const near = (p: { x: number; y: number; z: number }, r: number) => Math.hypot(a.x - p.x, a.z - p.z) < r && Math.abs(a.y - p.y) < 2;
    for (const o of m.people()) {
      if (o !== a && o.downed && near(o, 2.2)) {
        if (held > 2.4) m.reviveUp(o, a);
        return;
      }
    }
    const q = m.state.quest!;
    if (q.key === 'fuse' && q.at && near({ x: q.at[0], y: q.at[1], z: q.at[2] }, 2.4)) {
      q.k = clamp(held / 4, 0, 1);
      if (q.k >= 1) {
        this.next(m);
        m.useHeld.set(a.id, -99);
      }
      return;
    }
    const board = m.world.barricades.find((b) => b.planks < MAX_PLANKS && near(b.def, b.def.w / 2 + 1.2));
    if (board) {
      if (held > 0.55) {
        m.setPlanks(board.id, board.planks + 1, a.id);
        a.points += 10;
        m.useHeld.set(a.id, 0);
      }
      return;
    }
    // One press, one purchase
    if (held > 0) return;
    const deny = (why: 'points' | 'max' | 'owned' | 'busy') => m.emit({ t: 'deny', id: a.id, why });
    const gate = m.world.gates.find((g) => !g.open && near(g.def, Math.max(g.def.w, g.def.d) / 2 + 1.6));
    if (gate) {
      if (a.points < gate.def.cost) return deny('points');
      a.points -= gate.def.cost;
      m.openGate(gate.def.id, a.id);
      m.emit({ t: 'banner', key: 'gate' });
      return;
    }
    const at = m.world.def.zombieStations.findIndex((x) => near(x, USE_RANGE));
    const st = m.world.def.zombieStations[at];
    if (!st) return;
    const box = m.state.box;
    if (st.kind === 'arsenal' && box) {
      if (box.at !== at || box.by !== a.id || box.t < BOX_ROLL) return box.t < BOX_ROLL && box.by === a.id ? undefined : deny('busy');
      m.state.box = undefined;
      this.owned.set(a.id, [...this.guns(a).filter((w) => w !== a.weapon), box.w]);
      m.emit({ t: 'grant', id: a.id, what: 'weapon', weapon: box.w, skin: box.skin, cost: 0 });
      return;
    }
    const perk = st.kind.startsWith('perk_') ? (st.kind.slice(5) as PerkId) : null;
    if (perk && a.perks.has(perk)) return deny('owned');
    if (st.kind === 'overclock' && a.tier >= 3) return deny('max');
    const cost = priceOf(st.kind, a.tier);
    if (a.points < cost) return deny('points');
    a.points -= cost;
    if (perk) {
      a.perks.add(perk);
      if (perk === 'plates') {
        a.maxHp = 200;
        a.hp = 200;
      }
    }
    if (st.kind === 'arsenal') {
      const has = this.guns(a);
      const w = m.rng.pick(BOX_GUNS.filter((id) => !has.includes(id)));
      m.state.box = { at, by: a.id, w, skin: boxSkin(m.cfg.seed, w), t: 0 };
    }
    m.emit({ t: 'grant', id: a.id, what: st.kind, cost });
  }
  private guns(a: Actor): WeaponId[] {
    const kit = a.kit?.guns.map((g) => g.id) ?? [];
    return this.owned.get(a.id) ?? [...new Set([...kit, a.weapon])];
  }
}
