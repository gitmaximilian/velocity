import { clamp } from '../core/Rng';
import type { Actor, PerkId, ZombieKind } from '../sim/Actor';
import { ZOMBIES } from '../sim/Horde';
import type { Match } from '../sim/Match';
import type { PowerupKind } from '../sim/events';
import { MAX_PLANKS } from '../maps/World';
import type { ZombieStationKind } from '../maps/MapTypes';
import { freshState, type Mode } from './Mode';

export const STATION_COST: Record<ZombieStationKind, number> = {
  overclock: 2500,
  ammo: 500,
  arsenal: 1250,
  perk_plates: 2000,
  perk_hands: 1500,
  perk_tempo: 2000,
  perk_run: 1500,
};
export const overclockCost = (tier: number): number => 2500 * Math.pow(2, tier);
export const MUTATORS = ['fog', 'sprint', 'headhunter', 'volatile', 'bounty', 'fragile'] as const;
export type Mutator = (typeof MUTATORS)[number];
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
    this.round(m, 1);
  }
  respawn(): null {
    return null;
  }
  resume(m: Match): void {
    this.fuses = m.world.def.zones.map((_, i) => i);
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
    const rush = n % 5 === 4;
    if (rush) this.queue = this.queue.map(() => 'runner');
    if (n % 5 === 0) this.queue.splice(3, 0, 'boss');
    s.mutator = n >= 3 && n % 3 === 0 ? m.rng.pick(MUTATORS) : undefined;
    m.horde.speedMult = (1 + Math.min(0.35, n * 0.012)) * (s.mutator === 'sprint' ? 1.35 : 1);
    m.horde.hpMult = s.mutator === 'fragile' ? 0.5 : 1;
    m.emit({ t: 'banner', key: 'round', n });
    if (s.mutator) m.emit({ t: 'banner', key: 'mutator', name: s.mutator });
    if (n % 5 === 0) m.emit({ t: 'banner', key: 'boss' });
    if (rush) m.emit({ t: 'banner', key: 'rush' });
    for (const a of m.people()) {
      a.grenades = Math.min(4, a.grenades + 2);
      if (!a.alive) m.respawnNow(a);
    }
  }

  update(m: Match, dt: number): void {
    const s = m.state;
    if (s.phase !== 'live') return;
    const fx = s.effects!;
    fx.double = Math.max(0, fx.double - dt);
    fx.instakill = Math.max(0, fx.instakill - dt);
    let alive = 0;
    for (const b of m.horde.brains.values()) if (b.a.alive) alive++;
    s.left = this.queue.length + alive;
    m.horde.hurry = !this.queue.length && alive <= 3;
    this.spawnT -= dt;
    const cap = Math.min(28, 10 + s.round * 2 + m.people().length * 2);
    if (this.queue.length && this.spawnT <= 0 && alive < cap) {
      const z = m.horde.spawn(m, this.queue[0], s.round);
      if (z) {
        if (z.zombie === 'boss') this.bossId = z.id;
        this.queue.shift();
      }
      this.spawnT = Math.max(0.22, 1.5 - s.round * 0.09) * (s.round % 5 === 4 ? 0.6 : 1) * m.rng.range(0.7, 1.3);
    }
    if (s.left === 0) {
      if (!s.waitNext) {
        s.waitNext = 9;
        const n = 100 + s.round * 50;
        for (const a of m.people()) a.points += n;
        m.emit({ t: 'banner', key: 'clear', n });
      }
      s.waitNext = Math.max(0.01, s.waitNext - dt);
      if (s.waitNext <= 0.01) this.round(m, s.round + 1);
    }
    this.questTick(m, dt);

    const up = m.people().filter((a) => a.mobile);
    if (!up.length && m.people().some((a) => a.deaths > 0 || a.downed)) {
      this.pauseT += dt;
      if (this.pauseT > 1) m.finish(null, false);
    } else this.pauseT = 0;
  }

  onKill(m: Match, v: Actor, k: Actor | null, head: boolean): void {
    if (v.kind !== 'zombie') return;
    const s = m.state;
    const kind = v.zombie!;
    if (k) {
      const mult = (s.effects!.double > 0 ? 2 : 1) * (s.mutator === 'bounty' ? 1.5 : 1);
      const c = this.chain.get(k.id);
      const n = c && m.clock - c.t < 3.5 ? c.n + 1 : 0;
      this.chain.set(k.id, { n, t: m.clock });
      k.points += Math.round((ZOMBIES[kind].points + (head ? 40 : 0) + Math.min(n, 10) * 10) * mult);
      k.score = k.kills;
    }
    if (kind === 'bomber' || s.mutator === 'volatile') {
      // Points of a chain go to whoever set it off
      m.explode([v.x, v.y + 0.8, v.z], kind === 'bomber' ? 4.6 : 2.8, kind === 'bomber' ? 420 : 160, k, 'bomber', 0.16);
    }
    if (kind === 'boss') {
      if (v.id === this.bossId && s.quest?.key === 'boss') this.next(m);
      this.drop(m, 'max_ammo', v);
    } else {
      // Every round leaves something behind, a rush round always ammunition
      const last = !this.queue.length && ![...m.horde.brains.values()].some((b) => b.a !== v && b.a.alive);
      if (last && s.round % 5 === 4) this.drop(m, 'max_ammo', v);
      else if ((last && !this.drops) || (this.drops < 4 && m.rng.next() < 0.035)) this.drop(m, m.rng.pick(POWERUPS), v);
    }
  }
  private drop(m: Match, kind: PowerupKind, at: Actor): void {
    this.drops++;
    m.dropPower(kind, [at.x, at.y + 0.9, at.z]);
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
    this.quest(m);
    m.emit({ t: 'banner', key: 'quest_done' });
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
        // The horde comes for whoever holds the place
        if (this.queue.length < 8 && m.rng.next() < dt * 0.7) this.queue.push(m.rng.next() < 0.6 ? 'runner' : 'walker');
      } else this.hold = Math.max(0, this.hold - dt * 0.6);
      q.k = this.hold / HOLD_TIME;
      if (q.k >= 1) this.next(m);
    } else if (q.key === 'extract') {
      const all = m.people().filter((a) => a.mobile);
      this.hold = all.length && inside.length === all.length ? this.hold + dt : Math.max(0, this.hold - dt);
      q.k = Math.min(1, this.hold / 20);
      if (q.k >= 1) {
        q.key = 'done';
        m.finish(null, true);
      }
    }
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
    if (held > 0.02) return;
    const deny = (why: 'points' | 'max' | 'owned') => m.emit({ t: 'deny', id: a.id, why });
    const gate = m.world.gates.find((g) => !g.open && near(g.def, Math.max(g.def.w, g.def.d) / 2 + 1.6));
    if (gate) {
      if (a.points < gate.def.cost) return deny('points');
      a.points -= gate.def.cost;
      m.openGate(gate.def.id, a.id);
      m.emit({ t: 'banner', key: 'gate' });
      return;
    }
    const st = m.world.def.zombieStations.find((x) => near(x, USE_RANGE));
    if (!st) return;
    const perk = st.kind.startsWith('perk_') ? (st.kind.slice(5) as PerkId) : null;
    if (perk && a.perks.has(perk)) return deny('owned');
    if (st.kind === 'overclock' && a.tier >= 3) return deny('max');
    const cost = st.kind === 'overclock' ? overclockCost(a.tier) : STATION_COST[st.kind];
    if (a.points < cost) return deny('points');
    a.points -= cost;
    if (perk) {
      a.perks.add(perk);
      if (perk === 'plates') {
        a.maxHp = 200;
        a.hp = 200;
      }
    }
    m.emit({ t: 'grant', id: a.id, what: st.kind, cost });
  }
}
