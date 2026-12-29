import { nightKit } from '../weapons/Kit';
import { startOf } from '../core/Workshop';
import type { Actor, BossKind, Trait, ZombieKind } from '../sim/Actor';
import { ZOMBIES } from '../sim/Horde';
import type { Match } from '../sim/Match';
import type { PowerupKind } from '../sim/events';
import type { SpawnPoint } from '../maps/MapTypes';
import type { Vec3, WeaponId } from '../core/types';
import { MAX_PLANKS } from '../maps/World';
import { isMagic } from '../weapons/WeaponDefs';
import type { WareId } from './goods';
import { freshState, type Mode, type Weaponry } from './Mode';
import { everybody, NightContract, NightJobs } from './nightJobs';
import { adopt, arm, fade, give, sell, stumble } from './nightMarket';
import { greedOf, perkLevel, reachOf, tierOf } from './nightPerks';
import {
  aliveCap,
  BOX_COST,
  BOX_GUNS,
  BOX_WAIT,
  boxSkin,
  CHAIN,
  clearBonus,
  HASTE,
  hordePace,
  LEAD_IN,
  lineup,
  PAUSE,
  payAt,
  rollOf,
  traitsOf,
  USE_RANGE,
  wareAt,
  WONDER_FROM,
  wonderChance,
  wondersLeft,
} from './nightRules';
import { NightOwls } from './nightOwls';
import { fit, NightWorks } from './nightWorks';

export * from './nightRules';
export { quote, type Quote } from './nightMarket';

const POWERUPS: PowerupKind[] = ['max_ammo', 'nuke', 'double', 'instakill', 'repair'];
/** Kills of machines pay half: they do not take a risk. */
const MACHINES: ReadonlySet<Weaponry> = new Set(['sentry', 'wingman', 'gunship', 'airstrike']);
/** More of them for holding a place, at most this many in one round. */
const LURES = 40;

/** Night shift: survive, earn points, spend them, finish the jobs, then get out or stay. It never ends by itself. */
export class Night implements Mode {
  id: Mode['id'] = 'zombies';
  private queue: ZombieKind[] = [];
  /** Bosses still to come in this round. One that a job calls has no plan and takes the plain one. */
  private plans: { boss: BossKind; traits: Trait[] }[] = [];
  private bosses = new Set<string>();
  private spawnT = 0;
  private overT = 0;
  /** Seconds left of the break, kept while a job interrupts it. */
  private rest = 0;
  private lured = 0;
  private drops = 0;
  /** Round that begins as soon as the match is live. 0 when it has. */
  public first = 1;
  /** Last round whose bonus was paid. */
  private paid = 0;
  /** Kills in quick succession, each worth a little more. */
  private chain = new Map<string, { n: number; t: number }>();
  private pocket = new Map<string, number>();
  private birds = new Set<string>();
  public readonly works = new NightWorks();
  private readonly owls = new NightOwls();
  private contract = new NightContract();
  public readonly jobs = new NightJobs({
    bossAround: () => this.queue.includes('boss') || this.bosses.size > 0,
    callBoss: () => void this.queue.unshift('boss'),
    lure: (m, dt) => this.lure(m, dt),
    bossLeft: (m) => {
      const b = [...this.bosses].map((id) => m.actors.get(id)).find((a) => a?.alive);
      return b ? b.hp / b.maxHp : null;
    },
  });

  fill(): number {
    return 0;
  }
  start(m: Match): void {
    m.state = freshState(0, 0);
    Object.assign(m.state, { effects: { double: 0, instakill: 0 }, rules: [], market: false, ready: [], team: {}, shift: 0 });
    for (const a of m.people()) a.points = 500;
    for (const g of m.world.gates) m.setGate(g.def.id, false);
    for (const b of m.world.barricades) m.setPlanks(b.id, MAX_PLANKS);
    this.owls.start(m);
    this.jobs.start(m);
  }
  respawn(): null {
    return null;
  }
  /** The first life brings one plain pistol. Later ones keep what was bought, see `fade`. */
  spawn(_m: Match, a: Actor): SpawnPoint | null {
    if (!a.guns.length) {
      const kit = a.next ?? a.kit;
      a.guns = [{ id: kit ? nightKit(kit).guns[0].id : 'pip' }];
    }
    a.weapon = a.guns[0].id;
    a.tier = tierOf(a);
    a.maxHp = 100;
    fit(a);
    return null;
  }
  resume(m: Match): void {
    this.first = 0;
    const s = m.state;
    const alive = m.horde.brains.size;
    for (const b of m.horde.brains.values()) if (b.a.zombie === 'boss') this.bosses.add(b.a.id);
    for (let i = alive; i < (s.left ?? 0); i++) this.queue.push(i % 3 ? 'runner' : 'walker');
    this.rest = s.waitNext ?? 0;
    if (!s.left) this.paid = s.round;
    this.tune(m);
    this.jobs.resume(m);
    adopt(m);
  }
  /** Pace and health of the horde follow from the round and its rules. */
  private tune(m: Match): void {
    const { round, rules = [] } = m.state;
    m.horde.speedMult = hordePace(round, rules);
    m.horde.hpMult = (rules.includes('fragile') ? 0.5 : 1) * (rules.includes('swarm') ? 0.6 : 1);
  }

  /** Begins round `n`. Its banner is the last thing that happens, so whoever saves the run on it saves all of it. */
  round(m: Match, n: number): void {
    const s = m.state;
    if (this.jobs.waiting(m)) this.jobs.stay(m);
    s.round = n;
    s.waitNext = 0;
    s.market = false;
    s.ready = [];
    this.drops = this.lured = this.rest = 0;
    const line = lineup(n, Math.max(1, m.people().length), m.rng, s.rules);
    this.queue = line.kinds;
    this.plans = line.bosses;
    this.bosses.clear();
    s.special = line.special;
    s.rules = line.rules;
    s.mutator = line.rules[0];
    this.tune(m);
    this.spawnT = LEAD_IN;
    for (const a of m.people()) {
      a.grenades = Math.max(a.grenades, Math.min(4, a.grenades + 2));
      a.tacticals = Math.max(1, a.tacticals);
      if (!a.alive) m.respawnNow(a);
    }
    this.contract.offer(m, this.queue.length);
    m.emit({ t: 'banner', key: 'round', n, name: s.special ?? s.mutator });
  }

  update(m: Match, dt: number): void {
    const s = m.state;
    if (s.phase !== 'live') return;
    if (this.first) {
      const n = this.first;
      this.first = 0;
      this.round(m, n);
    }
    if (s.box && (s.box.t += dt) > rollOf(s.box.w) + BOX_WAIT) s.box = undefined;
    const fx = s.effects!;
    fx.double = Math.max(0, fx.double - dt);
    fx.instakill = Math.max(0, fx.instakill - dt);
    const people = m.people();
    let alive = 0;
    for (const b of m.horde.brains.values()) if (b.a.alive) alive++;
    s.left = this.queue.length + alive;
    m.horde.hurry = !this.queue.length && alive <= 3;
    this.owls.update(m, dt);
    if (!m.still) this.spawnT -= dt;
    if (this.queue.length && this.spawnT <= 0 && !m.still && (alive < aliveCap(s.round, people.length) || this.queue[0] === 'boss')) {
      this.send(m);
      this.spawnT =
        Math.max(0.24, 1.5 - s.round * 0.1) * ((s.special === 'rush' ? 0.6 : 1) / (0.55 + 0.45 * people.length)) * m.rng.range(0.7, 1.3);
    }
    if (s.left === 0) this.pause(m, dt);
    else {
      // A job called more of them: the break waits
      s.waitNext = 0;
      s.market = false;
      this.contract.tick(m, dt);
    }
    this.works.update(m, dt);
    if (this.jobs.tick(m, dt)) return m.finish(null, true);

    s.down = people.filter((a) => a.downed).map((a) => ({ id: a.id, t: Math.max(0, a.timer), self: a.second }));
    // Over when nobody stands and nobody gets up alone
    if (!people.some((a) => a.mobile || (a.downed && a.second)) && people.some((a) => a.deaths > 0 || a.downed)) {
      this.overT += dt;
      if (this.overT > 1) m.finish(null, false);
    } else this.overT = 0;
  }
  private send(m: Match): void {
    const s = m.state;
    const kind = this.queue[0];
    const plan = kind === 'boss' ? this.plans[0] : undefined;
    const z = m.horde.spawn(m, kind, s.round, plan?.traits ?? traitsOf(kind, s.round, m.rng, s.rules), plan?.boss);
    if (!z) return;
    this.queue.shift();
    if (kind !== 'boss') return;
    this.plans.shift();
    this.bosses.add(z.id);
  }
  /** Between two rounds: the market is open, and the next one comes sooner when everybody wants it. */
  private pause(m: Match, dt: number): void {
    const s = m.state;
    if (this.paid < s.round) {
      this.paid = s.round;
      this.rest = PAUSE + (s.terms?.rest ?? 0);
      const n = clearBonus(s.round, s.shift ?? 0);
      everybody(m, n);
      this.contract.end(m);
      m.emit({ t: 'banner', key: 'clear', n });
    }
    s.market = true;
    if (!this.jobs.leaving(m)) this.rest -= dt;
    const here = m.people().filter((a) => a.alive);
    if (here.length && here.every((a) => s.ready!.includes(a.id))) this.rest = Math.min(this.rest, HASTE);
    s.waitNext = Math.max(0.01, this.rest);
    if (this.rest <= 0) this.round(m, s.round + 1);
  }
  ready(m: Match, a: Actor, on: boolean): void {
    const s = m.state;
    if (!s.market || !a.alive) return;
    const list = (s.ready ?? []).filter((id) => id !== a.id && m.actors.has(id));
    s.ready = on ? [...list, a.id] : list;
  }
  chime(m: Match, n: number, by: string): void {
    this.owls.chime(m, n, by);
  }
  sweep(m: Match, by: string): void {
    this.owls.sweep(m, by);
  }
  buy(m: Match, a: Actor, ware: WareId): void {
    sell(m, a, ware);
  }

  // ---- points --------------------------------------------------------------------

  /** Shifts, greed and drops make every point worth more. */
  pay(m: Match, a: Actor, n: number): number {
    const s = m.state;
    const mult =
      (s.effects!.double > 0 ? 2 : 1) *
      (s.rules?.includes('bounty') ? 1.5 : 1) *
      payAt(s.shift ?? 0) *
      greedOf(a) *
      startOf(a.kit?.shop).bonus;
    return Math.round(n * mult);
  }
  /** Worth more for the head, and a little more for each kill of a chain. */
  reward(m: Match, v: Actor, k: Actor, head: boolean): number {
    if (v.kind !== 'zombie') return 0;
    const c = this.chain.get(k.id);
    const n = c && m.clock - c.t < CHAIN ? c.n + 1 : 0;
    this.chain.set(k.id, { n, t: m.clock });
    const base = ZOMBIES[v.zombie!].points * (1 + 0.5 * v.traits.length) + (head ? 40 : 0) + Math.min(n, 10) * 5;
    const pts = this.pay(m, k, base * (MACHINES.has(this.works.last) ? 0.5 : 1));
    k.points += pts;
    k.score = k.kills;
    this.contract.onKill(m, k, head, this.works.last, n);
    return pts;
  }
  onKill(m: Match, v: Actor, k: Actor | null, head = false): void {
    if (v.kind === 'player') return fade(v);
    if (v.kind !== 'zombie') return;
    const s = m.state;
    const kind = v.zombie!;
    this.owls.feed(m, v);
    if (k && this.works.last === 'nocturne') this.owls.shot(m, k);
    if (kind === 'bomber' || s.rules?.includes('volatile')) {
      // Points of a chain go to whoever set it off
      m.explode([v.x, v.y + 0.8, v.z], kind === 'bomber' ? 4.6 : 2.8, kind === 'bomber' ? 420 : 160, k, 'bomber', 0.16);
    }
    if (k) {
      this.spoils(k);
      this.works.trophies(m, v, k, head);
    }
    this.jobs.onKill(m, v);
    if (kind === 'boss') {
      this.bosses.delete(v.id);
      s.fallen = (s.fallen ?? 0) + 1;
      if (!this.bosses.size && !this.queue.includes('boss')) this.jobs.onBossDown(m);
      this.drop(m, 'max_ammo', v, -0.9);
      this.drop(m, 'forge', v, 0.9);
    } else {
      // Every round leaves something behind, a rush round always ammunition
      const last = !this.queue.length && ![...m.horde.brains.values()].some((b) => b.a !== v && b.a.alive);
      const luck = k ? perkLevel(k, 'luck') : 0;
      const more = !s.rules?.includes('scarce') && this.drops < 4 + 2 * luck && m.rng.next() < 0.035 * (1 + 0.6 * luck);
      if (last && s.special === 'rush') this.drop(m, 'max_ammo', v);
      else if ((last && !this.drops) || more) this.drop(m, m.rng.pick(POWERUPS), v);
    }
  }
  /** What a kill gives back: a little health, and now and then a grenade. */
  private spoils(k: Actor): void {
    const leech = perkLevel(k, 'leech');
    if (leech && k.mobile) k.hp = Math.min(k.maxHp, k.hp + k.maxHp * 0.05 * leech);
    const g = perkLevel(k, 'grenadier') * 2 + perkLevel(k, 'scavenger');
    if (!g) return;
    const n = (this.pocket.get(k.id) ?? 0) + g;
    this.pocket.set(k.id, n % 24);
    if (n >= 24 && k.grenades < 4 + 2 * perkLevel(k, 'grenadier')) k.grenades++;
  }
  private drop(m: Match, kind: PowerupKind, at: Actor, side = 0): void {
    this.drops++;
    // On the floor, even if it died in the air or half in the ground
    const y = m.horde.floorOf(at);
    const n = m.nav.nodes[m.nav.nearest({ x: at.x + side, y, z: at.z }, 6)];
    const p = n && Math.hypot(n.x - at.x, n.z - at.z) > 1.6 ? n : { x: at.x + side, y, z: at.z };
    m.dropPower(kind, [p.x, p.y + 0.9, p.z]);
  }
  /** Up to the third tier a boss upgrades the gun, after that it pays. */
  forge(m: Match, a: Actor): void {
    if (tierOf(a) < 3) give(m, a, 'overclock');
    else a.points += this.pay(m, a, 2000);
  }
  /** The horde comes for whoever holds a place. */
  private lure(m: Match, dt: number): void {
    if (this.queue.length >= 8 || this.lured >= LURES || m.rng.next() >= dt * 0.7) return;
    this.lured++;
    this.queue.push(m.rng.next() < 0.6 ? 'runner' : 'walker');
  }

  // ---- hits ----------------------------------------------------------------------

  hit(m: Match, v: Actor, by: Actor | null, dmg: number, head: boolean, w: Weaponry): number {
    if (v.kind === 'player' && by !== v) this.contract.onHurt(m);
    return this.works.hit(m, v, by, dmg, head, w);
  }
  struck(m: Match, v: Actor, by: Actor, dmg: number, w: Weaponry, at: Vec3): void {
    // A wonder gun bites many times a second: only the last one pays
    if (v.kind === 'zombie' && by.kind === 'player' && this.works.own(w) && (v.hp <= 0 || !isMagic(w))) by.points += this.pay(m, by, 10);
    this.works.struck(m, v, by, dmg, w, at);
  }
  downed(_m: Match, a: Actor, bird: boolean): void {
    if (bird) this.birds.add(a.id);
    else stumble(a);
    a.rev++;
  }
  raised(m: Match, a: Actor): void {
    if (this.birds.delete(a.id)) this.works.phoenix(m, a);
  }
  mend(m: Match, a: Actor): number {
    return Math.max(38, a.maxHp * 0.19) * (m.state.rules?.includes('bleak') ? 0.2 : 1);
  }
  reach(_m: Match, a: Actor): number {
    return reachOf(a);
  }

  // ---- the use key -----------------------------------------------------------------

  /** `held` counts the seconds the use key has been down. */
  use(m: Match, a: Actor, held: number): void {
    const near = (p: { x: number; y: number; z: number }, r: number) => Math.hypot(a.x - p.x, a.z - p.z) < r && Math.abs(a.y - p.y) < 2;
    for (const o of m.people()) {
      if (o !== a && o.downed && near(o, 2.2)) {
        if (held > 2.4) m.reviveUp(o, a);
        return;
      }
    }
    if (this.jobs.use(m, a, held) || this.owls.use(m, a, held)) return;
    const board = m.world.barricades.find((b) => b.planks < MAX_PLANKS && near(b.def, b.def.w / 2 + 1.2));
    if (board) {
      if (held > 0.55) {
        m.setPlanks(board.id, board.planks + 1, a.id);
        a.points += this.pay(m, a, 10);
        m.useHeld.set(a.id, 0);
      }
      return;
    }
    // One press, one purchase
    if (held > 0) return;
    const deny = (why: 'points' | 'busy') => m.emit({ t: 'deny', id: a.id, why });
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
    const ware = wareAt(st.kind);
    if (ware) return this.buy(m, a, ware);
    const box = m.state.box;
    if (box) {
      if (box.at !== at || box.by !== a.id || box.t < rollOf(box.w))
        return box.t < rollOf(box.w) && box.by === a.id ? undefined : deny('busy');
      m.state.box = undefined;
      return arm(m, a, box.w, box.skin);
    }
    if (a.points < BOX_COST) return deny('points');
    a.points -= BOX_COST;
    m.state.box = { at, by: a.id, ...this.draw(m, a), t: 0 };
    m.emit({ t: 'grant', id: a.id, what: 'arsenal', cost: BOX_COST });
  }
  /** What the box has for somebody. */
  private draw(m: Match, a: Actor): { w: WeaponId; skin: number } {
    const s = m.state;
    const dry = s.dry?.[a.id] ?? 0;
    const left = wondersLeft(m.people().flatMap((p) => p.guns.map((g) => g.id)));
    const wonder = left.length > 0 && m.rng.next() < wonderChance(s.round, dry, perkLevel(a, 'luck'));
    s.dry = { ...s.dry, [a.id]: wonder || s.round < WONDER_FROM ? 0 : dry + 1 };
    // Their looks are their own
    if (wonder) return { w: m.rng.pick(left), skin: 0 };
    const has: WeaponId[] = [a.weapon, ...a.guns.map((g) => g.id)];
    const w = m.rng.pick(BOX_GUNS.filter((id) => !has.includes(id)));
    return { w, skin: boxSkin(m.cfg.seed, w) };
  }
}
