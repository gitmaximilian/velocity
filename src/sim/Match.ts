import { clamp, Rng } from '../core/Rng';
import { isPvp, TEAM_MODES, type MatchConfig, type ThrowId, type Vec3, type WeaponId } from '../core/types';
import type { SpawnPoint } from '../maps/MapTypes';
import type { World } from '../maps/World';
import type { Mode } from '../modes/Mode';
import { tierShown, type WeaponStats } from '../weapons/Gunsmith';
import { nightKit, type Kit } from '../weapons/Kit';
import { Actor } from './Actor';
import { Bot, SKILL, type Persona } from './Bot';
import { trace } from './Combat';
import type { BoomKind, Cause, Emit, ModeState, PowerupKind, SimEvent } from './events';
import { Arsenal, type Thrown } from './Arsenal';
import { Horde } from './Horde';
import { NavGrid } from './NavGrid';
import { FIRST_BOW, isBow } from '../weapons/BowDefs';
import { isMagic } from '../weapons/WeaponDefs';
import { isWonder } from '../weapons/WonderDefs';
import { Arrows } from './Arrows';
import { Wonders } from './Wonders';

const BOT_NAMES = ['Falk', 'Mira', 'Juno', 'Orso', 'Vera', 'Kato', 'Linus', 'Nadja', 'Tamo', 'Ylva', 'Rico', 'Senta'];
const PERSONAS: Persona[] = ['rusher', 'flanker', 'anchor'];
/** Blasts hurt through the point where they happen, and padding helps against them. */
const BLASTS: ReadonlySet<string> = new Set(['frag', 'sticky', 'fire', 'blast', 'airstrike', 'gunship']);
/** Kills by machines count, but do not feed the next streak. */
const BY_STREAK: ReadonlySet<string> = new Set(['airstrike', 'sentry', 'wingman', 'gunship']);
const CAUSE: Partial<Record<BoomKind, Cause>> = { frag: 'frag', sticky: 'sticky', strike: 'airstrike', shell: 'gunship' };

export interface Power {
  id: number;
  kind: PowerupKind;
  p: Vec3;
  age: number;
}

/** One running game. With `authority` it decides everything; without it only follows events. */
export class Match {
  public readonly actors = new Map<string, Actor>();
  public readonly bots = new Map<string, Bot>();
  public readonly horde = new Horde();
  public readonly rng: Rng;
  public clock = 0;
  public state: ModeState = { phase: 'countdown', countdown: 3, timeLeft: 0, limit: 0, teams: [0, 0], round: 1 };
  public projectiles: Thrown[] = [];
  public readonly arsenal = new Arsenal(this);
  public readonly wonders = new Wonders(this);
  public readonly arrows = new Arrows(this);
  public powers: Power[] = [];
  public useHeld = new Map<string, number>();
  public nav: NavGrid;
  public over = false;
  /** Where people died, for the heat map. */
  public deathsAt: Vec3[] = [];
  private pid = 0;
  private booms: { p: Vec3; r: number; dmg: number; by: Actor | null; kind: BoomKind; t: number }[] = [];
  /** Who has used up the second chance that everybody has. */
  public readonly selfRevives = new Set<string>();
  private trainNear = 0;

  constructor(
    public readonly cfg: MatchConfig,
    public readonly world: World,
    public mode: Mode,
    public authority: boolean,
    private sink: Emit
  ) {
    this.rng = new Rng(cfg.seed);
    const def = world.def;
    if (cfg.mode === 'zombies') world.addStations();
    this.nav = NavGrid.build(world.col, [...def.playerSpawns, ...def.enemySpawns]);
    for (const g of world.gates) this.nav.addGate(g.def.id, g.box);
    this.nav.closedGates.clear();
  }
  nextId(): number {
    return ++this.pid;
  }
  emit(e: SimEvent): void {
    if (this.authority) this.sink(e);
  }

  // ---- people -------------------------------------------------------------

  people(): Actor[] {
    return [...this.actors.values()].filter((a) => a.kind === 'player');
  }
  hostile(a: Actor, b: Actor): boolean {
    return a !== b && (a.team !== b.team || a.team < 0);
  }
  /** Puts on the class chosen last, with its perks. */
  suit(a: Actor): void {
    a.wear();
    if (a.kit && this.cfg.mode === 'zombies') a.kit = nightKit(a.kit);
    if (a.kit && (isPvp(this.cfg.mode) || this.cfg.mode === 'range')) a.perks = new Set(a.kit.perks);
    a.ghost = a.perks.has('ghost');
  }
  /** Changing counts at once only before the first fight of a life. */
  canSuit(a: Actor): boolean {
    return this.state.phase === 'countdown' || a.shield > 0 || this.cfg.mode === 'range';
  }
  addPlayer(id: string, name: string, kit?: Kit): Actor {
    let a = this.actors.get(id);
    if (!a) {
      a = new Actor(id, 'player', name);
      this.actors.set(id, a);
      a.team = this.pickTeam(a);
    }
    a.name = name;
    if (kit) a.next = kit;
    if (!a.kit) this.suit(a);
    return a;
  }
  removeActor(id: string): void {
    this.actors.delete(id);
    this.bots.delete(id);
    this.useHeld.delete(id);
    this.wonders.forget(id);
  }
  private pickTeam(a: Actor): number {
    if (this.cfg.mode === 'zombies' || this.cfg.mode === 'parcours' || this.cfg.mode === 'tutorial' || this.cfg.mode === 'range') return 0;
    if (!TEAM_MODES.has(this.cfg.mode)) return -1;
    const n = [0, 0];
    for (const o of this.actors.values()) if (o !== a && o.team >= 0) n[o.team] += o.kind === 'player' ? 1.01 : 1;
    return n[0] <= n[1] ? 0 : 1;
  }
  /** Adds or removes bots until both sides are full. */
  balanceBots(): void {
    const want = this.mode.fill(this, this.people().length);
    while (this.bots.size > want) {
      const ids = [...this.bots.keys()];
      const n = [0, 0];
      for (const o of this.actors.values()) if (o.team >= 0 && o.team < 2) n[o.team]++;
      const big = n[0] >= n[1] ? 0 : 1;
      this.removeActor(ids.find((i) => this.actors.get(i)!.team === big) ?? ids[0]);
    }
    let i = 0;
    while (this.bots.size < want) {
      while (this.actors.has(`b${i}`)) i++;
      const persona = PERSONAS[i % 3];
      const a = new Actor(`b${i}`, 'bot', BOT_NAMES[i % BOT_NAMES.length]);
      this.actors.set(a.id, a);
      a.team = this.pickTeam(a);
      this.bots.set(a.id, new Bot(a, persona, SKILL[this.cfg.difficulty], this.rng));
      if (this.state.phase === 'live' && this.mode.respawn(this, a) !== null) this.respawnNow(a);
    }
  }
  begin(): void {
    this.balanceBots();
    this.mode.start(this);
    this.respawnAll();
  }
  respawnAll(): void {
    for (const a of this.actors.values()) if (a.kind !== 'zombie') this.respawnNow(a);
  }
  respawnNow(a: Actor): void {
    const s = this.mode.spawn?.(this, a) ?? this.pickSpawn(a);
    const w = this.mode.weapon?.(this, a);
    a.revive(s.x, s.y, s.z, s.yaw);
    a.shield = 2;
    a.timer = 0;
    this.suit(a);
    a.over = a.haste = a.chill = a.blind = a.swingT = a.cutT = 0;
    a.blade = false;
    if (this.cfg.mode !== 'zombies') {
      a.grenades = Math.max(1, a.grenades);
    }
    a.tacticals = Math.max(1, a.tacticals);
    const bot = this.bots.get(a.id);
    if (bot) {
      bot.onSpawn();
      if (w) bot.arm(w);
      a.shield = 1;
    } else if (w) a.weapon = w;
    this.emit({ t: 'spawn', id: a.id, p: [a.x, a.y, a.z], yaw: a.yaw });
  }
  arm(a: Actor, w: WeaponId): void {
    a.weapon = w;
    const bot = this.bots.get(a.id);
    if (bot) bot.arm(w);
    else this.emit({ t: 'grant', id: a.id, what: 'weapon', weapon: w, cost: 0 });
  }

  freeSpawn(list: SpawnPoint[], a: Actor): SpawnPoint {
    const free = list.filter((s) => {
      for (const o of this.actors.values()) if (o !== a && o.alive && Math.hypot(o.x - s.x, o.z - s.z) < 1.4) return false;
      return true;
    });
    return this.rng.pick(free.length ? free : list);
  }
  private pickSpawn(a: Actor): SpawnPoint {
    const d = this.world.def;
    if (a.team === 0 && !TEAM_MODES.has(this.cfg.mode)) return this.freeSpawn(d.playerSpawns, a);
    const all = [...d.playerSpawns, ...d.enemySpawns];
    let best = all[0];
    let score = -Infinity;
    for (const s of all) {
      let near = 60;
      let v = this.rng.next() * 7;
      for (const o of this.actors.values()) {
        if (o === a || !o.alive) continue;
        const q = Math.hypot(o.x - s.x, o.z - s.z);
        if (this.hostile(a, o)) {
          near = Math.min(near, q);
          if (q < 32 && this.world.col.canSee(o.x, o.eyeY, o.z, s.x, s.y + 1.6, s.z)) v -= 22;
        } else if (q < 1.4) v -= 60;
        else if (q < 18) v += 4;
      }
      v += Math.min(near, 30);
      if (TEAM_MODES.has(this.cfg.mode) && this.clock < 1) v += (d.playerSpawns.includes(s) ? 0 : 1) === a.team ? 90 : 0;
      if (v > score) {
        score = v;
        best = s;
      }
    }
    return best;
  }

  // ---- bot helpers ---------------------------------------------------------

  callout(a: Actor, e: Actor): void {
    if (a.team < 0) return;
    for (const b of this.bots.values()) if (b.a !== a && b.a.team === a.team) b.hear(e, 30, e, this.clock);
  }
  patrolNode(a: Actor, persona: Persona, rng: Rng): number {
    const z = this.world.def.zones;
    if (persona === 'anchor' && z.length && rng.next() < 0.6) {
      const c = rng.pick(z);
      return this.nav.nearest({ x: c.x + rng.range(-5, 5), y: c.y, z: c.z + rng.range(-5, 5) });
    }
    // Look for the fight: random places, the closest of three to an enemy
    let best = -1;
    let bd = Infinity;
    for (let i = 0; i < 3; i++) {
      const n = rng.int(this.nav.nodes.length);
      const p = this.nav.nodes[n];
      let d = 90;
      for (const o of this.actors.values()) if (o.alive && this.hostile(a, o)) d = Math.min(d, Math.hypot(o.x - p.x, o.z - p.z));
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }
  dangerCost(node: number): number {
    const n = this.nav.nodes[node];
    if (this.arsenal.clouds.length && this.arsenal.burning(n.x, n.y, n.z)) return 25;
    if (!this.world.movers.some((m) => m.def.deadly)) return 0;
    return n.y < -0.6 ? (this.trainNear > 0 ? 40 : 5) : 0;
  }
  /** Clear line between two people: no wall, no smoke. */
  sees(a: Actor, e: Actor): boolean {
    const c = this.world.col;
    const low = e.y + e.height * 0.45;
    return (
      (c.canSee(a.x, a.eyeY, a.z, e.x, e.eyeY - 0.1, e.z) || c.canSee(a.x, a.eyeY, a.z, e.x, low, e.z)) &&
      !this.arsenal.hidden(a.x, a.eyeY, a.z, e.x, low, e.z)
    );
  }

  // ---- combat --------------------------------------------------------------

  /** Judges one trigger pull. `when` is the moment the shooter saw, `draw` how far a bow was drawn. */
  fire(a: Actor, o: Vec3, dirs: Vec3[], stats: WeaponStats, when: number | null, draw = 1): void {
    if (!this.authority || !a.mobile) return;
    a.sinceShot = 0;
    a.shield = 0;
    a.shots++;
    if (!stats.suppressed) a.marked = Math.max(a.marked, 1.6);
    if (this.cfg.mode === 'zombies') this.wonders.note(a, o, dirs, a.weapon, stats, draw);
    if (isWonder(a.weapon) || isBow(a.weapon)) {
      // Others hear and see the gun, what comes out of it is told on its own
      this.emit({ t: 'shot', id: a.id, w: a.weapon, o: round(o), ends: [], quiet: isBow(a.weapon), tier: tierShown(a.tier) });
      if (isBow(a.weapon)) this.arrows.loose(a, a.bow ?? FIRST_BOW, o, dirs[0], draw);
      else this.wonders.fire(a, a.weapon, o, dirs[0]);
      return;
    }
    const ends = [];
    const sum = new Map<Actor, { dmg: number; head: boolean; legs: boolean; p: Vec3; wall: boolean }>();
    const broken = new Map<number, number>();
    const targets = [...this.actors.values()].filter((t) => this.hostile(a, t));
    for (const d of dirs) {
      const r = trace(this.world, targets, a, o, d, stats, a.tier, when);
      const span = Math.hypot(r.end.p[0] - o[0], r.end.p[1] - o[1], r.end.p[2] - o[2]);
      const met = this.arsenal.shotAt(a, o, d, span, stats.damage);
      if (met !== null) {
        ends.push({
          p: [o[0] + d[0] * met, o[1] + d[1] * met, o[2] + d[2] * met] as Vec3,
          n: [-d[0], -d[1], -d[2]] as Vec3,
          s: 'metal' as const,
        });
        continue;
      }
      ends.push(r.end);
      for (const id of r.broken) broken.set(id, (broken.get(id) ?? 0) + stats.damage);
      for (const h of r.hits) {
        const s = sum.get(h.actor);
        if (s) {
          s.dmg += h.dmg;
          s.head ||= h.head;
        } else sum.set(h.actor, { dmg: h.dmg, head: h.head, legs: h.legs, p: h.p, wall: h.wall });
      }
    }
    this.emit({
      t: 'shot',
      id: a.id,
      w: a.weapon,
      o: round(o),
      ends: ends.map((e) => ({ p: round(e.p), n: e.n, s: e.s })),
      quiet: stats.suppressed,
      tier: tierShown(a.tier),
    });
    for (const [id, dmg] of broken) this.damageProp(id, dmg, o);
    if (sum.size) a.hits++;
    for (const [t, h] of sum) this.hurt(t, a, h.dmg, h.head, a.weapon, h.p, h.legs, h.wall);
    for (const b of this.bots.values()) b.hear(a, stats.suppressed ? 8 : 45, a, this.clock);
  }
  damageProp(id: number, dmg: number, from: Vec3): void {
    const ids = this.world.damageProp(id, dmg);
    if (ids.length) this.emit({ t: 'break', ids, from });
  }

  hurt(
    v: Actor,
    by: Actor | null,
    dmg: number,
    head: boolean,
    w: Extract<SimEvent, { t: 'kill' }>['w'],
    at: Vec3,
    legs = false,
    wall = false,
    /** What it takes at least, whatever training and rules say. Shields still help against it. */
    least = 0
  ): void {
    if (!v.mobile || v.shield > 0 || this.over || this.state.phase === 'countdown') return;
    const s = this.state;
    if (v.kind === 'zombie') {
      if (s.effects && s.effects.instakill > 0 && v.zombie !== 'boss') dmg = v.hp;
      const wonder = isMagic(w);
      if (s.rules?.includes('headhunter') && !wonder) dmg *= head ? 1.6 : 0.6;
      if (v.zombie === 'brute' && !head && !wonder) dmg *= 0.6;
      const raw = dmg;
      const full = Math.max(dmg, least);
      dmg = this.horde.tricks.soak(this, v, by, full, head, w, at, legs);
      if (dmg <= 0) return;
      // Share and damage lose the same
      const k = dmg / full;
      dmg = Math.min(dmg, raw * k);
      least *= k;
    }
    if (v.kind === 'player' && by && by.kind !== 'player') dmg *= SKILL[this.cfg.difficulty].dmg;
    dmg = this.mode.hit?.(this, v, by, dmg, head, w) ?? dmg;
    dmg = Math.max(dmg, least);
    // Whatever the rules say, this one always is enough
    if (w === 'nightjar' && head && v.zombie !== 'boss') dmg = Math.max(dmg, v.hp);
    const blast = BLASTS.has(w);
    if (blast && v.perks.has('padding')) dmg *= 0.5;
    const all = dmg;
    dmg = Math.min(v.hp, Math.max(1, Math.round(dmg)));
    v.hp -= dmg;
    v.sinceHurt = 0;
    if (by && by !== v) {
      by.damage += dmg;
      const k = v.damagedBy.get(by.id);
      v.damagedBy.set(by.id, { dmg: (k?.dmg ?? 0) + dmg, t: this.clock });
      this.bots.get(v.id)?.onHurt(by, this.clock);
      if (by.perks.has('tracker')) v.marked = Math.max(v.marked, 4);
    }
    const from: Vec3 = by && !blast ? [by.x, by.y + 1.4, by.z] : at;
    this.emit({ t: 'hurt', id: v.id, by: by?.id ?? '', dmg, hp: v.hp, from: round(from), head, at: round(at) });
    if (v.kind === 'zombie' && v.zombie !== 'boss') {
      if (legs && !v.crawl && dmg > v.maxHp * 0.3 && this.rng.next() < 0.6) {
        v.crawl = true;
        this.emit({ t: 'limb', id: v.id, part: 'legs' });
      } else if (!legs && !head && !v.armLost && dmg > v.maxHp * 0.25 && this.rng.next() < 0.45) {
        v.armLost = true;
        this.emit({ t: 'limb', id: v.id, part: 'arm' });
      }
    }
    if (by && by !== v) this.mode.struck?.(this, v, by, all, w, at);
    if (v.hp <= 0 && v.alive) {
      const l = Math.hypot(v.x - from[0], v.z - from[2]) || 1;
      this.kill(v, by, w, head, [(v.x - from[0]) / l, 0.2, (v.z - from[2]) / l], wall);
    }
    if (v.kind === 'zombie') this.arrows.suffer(v, by, all);
  }

  kill(v: Actor, by: Actor | null, w: Extract<SimEvent, { t: 'kill' }>['w'], head: boolean, dir: Vec3, wall = false): void {
    if (!this.authority || !v.alive || this.over) return;
    // Together you go down first and can be helped up; alone there is one second chance
    if (this.cfg.mode === 'zombies' && v.kind === 'player' && !v.downed && w !== 'fall') {
      const others = this.people().some((p) => p !== v && p.mobile);
      const bird = v.phoenix > 0;
      if (bird || others || !this.selfRevives.has(v.id)) {
        if (bird) v.phoenix--;
        else if (!others) this.selfRevives.add(v.id);
        v.downed = true;
        v.second = bird || !others;
        v.stance = 'downed';
        v.hp = 1;
        v.timer = bird ? 2 : others ? 30 : 5;
        this.mode.downed?.(this, v, bird);
        this.emit({ t: 'banner', key: 'downed', name: v.name });
        return;
      }
    }
    v.alive = false;
    v.downed = false;
    v.hp = 0;
    v.deaths++;
    v.streak = 0;
    v.run = 0;
    v.over = 0;
    v.timer = this.mode.respawn(this, v) ?? -1;
    if (v.kind !== 'zombie') this.deathsAt.push([v.x, v.y, v.z]);
    const assists: string[] = [];
    for (const [id, k] of v.damagedBy) {
      if (id === by?.id || this.clock - k.t > 8 || k.dmg < 20) continue;
      const a = this.actors.get(id);
      if (a) {
        a.assists++;
        assists.push(id);
        if (v.kind !== 'zombie') this.arsenal.earn(a, 50);
      }
    }
    if (by === v) by = null;
    let pts = 0;
    if (by) {
      by.kills++;
      if (head) by.headshots++;
      by.streak++;
      pts = this.mode.reward?.(this, v, by, head) ?? (head ? 150 : 100);
      if (v.kind !== 'zombie') {
        const every = by.perks.has('scavenger') ? 1 : 3;
        if (by.streak % every === 0) {
          by.grenades = Math.min(2, by.grenades + 1);
          by.tacticals = Math.min(2, by.tacticals + 1);
        }
        if (!BY_STREAK.has(w)) this.arsenal.earn(by, pts);
      }
    }
    if (v.kind === 'zombie' && head) this.emit({ t: 'limb', id: v.id, part: 'head' });
    this.emit({ t: 'kill', id: v.id, by: by?.id ?? '', w, head, dir, pts, assists, wall });
    if (v.kind === 'zombie') this.horde.tricks.fell(this, v, by);
    this.mode.onKill?.(this, v, by, head);
    if (v.kind === 'zombie') {
      this.horde.remove(v.id);
      this.actors.delete(v.id);
    }
  }
  throwItem(a: Actor, kind: ThrowId, p: Vec3, v: Vec3): void {
    if (!this.authority || !a.mobile) return;
    const lethal = kind !== 'flash' && kind !== 'smoke';
    if ((lethal ? a.grenades : a.tacticals) <= 0) return;
    if (lethal) a.grenades--;
    else a.tacticals--;
    a.shield = 0;
    const id = this.nextId();
    this.projectiles.push({ id, kind, by: a.id, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], age: 0, dmg: 140 });
    this.emit({ t: 'throw', id, kind, by: a.id, p: round(p), v: round(v) });
  }
  spit(a: Actor, _n: number, p: Vec3, v: Vec3, dmg: number): void {
    const id = ++this.pid;
    this.projectiles.push({ id, kind: 'spit', by: a.id, x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], age: 0, dmg });
    this.emit({ t: 'spit', id, by: a.id, p: round(p), v: round(v) });
  }
  explode(p: Vec3, r: number, dmg: number, by: Actor | null, kind: BoomKind, delay = 0): void {
    this.booms.push({ p, r, dmg, by, kind, t: delay });
  }
  private boom(b: (typeof this.booms)[number]): void {
    this.emit({ t: 'boom', id: 0, p: round(b.p), r: b.r, kind: b.kind });
    for (const a of [...this.actors.values()]) {
      if (!a.mobile) continue;
      const d = Math.hypot(a.x - b.p[0], a.y + 0.9 - b.p[1], a.z - b.p[2]);
      if (d > b.r) continue;
      const own = b.by === a;
      if (own && b.kind === 'mine') continue;
      if (b.by && !own && !this.hostile(b.by, a)) continue;
      if (!this.world.col.canSee(b.p[0], b.p[1] + 0.3, b.p[2], a.x, a.y + a.height * 0.6, a.z)) continue;
      if (b.kind === 'bomber' && a.kind === 'player') {
        this.hurt(a, null, 55 * (1 - d / b.r), false, 'blast', b.p);
        continue;
      }
      this.hurt(a, b.by, b.dmg * (own ? 0.6 : 1) * (1 - 0.75 * (d / b.r)), false, CAUSE[b.kind] ?? 'blast', b.p);
    }
    if (b.by)
      for (const u of [...this.arsenal.units]) {
        const p = this.arsenal.unitAt(u, [0, 0, 0]);
        const o = this.actors.get(u.by);
        const d = Math.hypot(p[0] - b.p[0], p[1] - b.p[1], p[2] - b.p[2]);
        if (o && this.hostile(b.by, o) && d < b.r && u.kind !== 'gunship') this.arsenal.damageUnit(u, b.dmg * (1.4 - d / b.r), b.by);
      }
    for (const q of this.world.breakables) {
      if (q.box.disabled) continue;
      const o = q.box;
      const d = Math.hypot(
        clamp(b.p[0], o.minX, o.maxX) - b.p[0],
        clamp(b.p[1], o.minY, o.maxY) - b.p[1],
        clamp(b.p[2], o.minZ, o.maxZ) - b.p[2]
      );
      if (d < b.r * 0.62) this.damageProp(q.id, 260 * (1 - d / b.r), b.p);
    }
  }

  // ---- world ---------------------------------------------------------------

  setGate(id: string, open: boolean): void {
    this.world.setGate(id, open);
    if (open) this.nav.closedGates.delete(id);
    else this.nav.closedGates.add(id);
  }
  openGate(id: string, by?: string): void {
    this.setGate(id, true);
    this.emit({ t: 'gate', id, open: true, by });
  }
  setPlanks(id: number, n: number, by?: string): void {
    this.world.setPlanks(id, n);
    this.emit({ t: 'planks', id, n: this.world.barricades[id].planks, by });
  }
  dropPower(kind: PowerupKind, p: Vec3): void {
    const id = ++this.pid;
    this.powers.push({ id, kind, p, age: 0 });
    this.emit({ t: 'power', id, kind, p: round(p) });
  }
  private takePower(w: Power, a: Actor): void {
    const fx = this.state.effects;
    this.emit({ t: 'power', id: w.id, kind: w.kind, by: a.id });
    if (w.kind === 'max_ammo') for (const p of this.people()) this.emit({ t: 'grant', id: p.id, what: 'refill', cost: 0 });
    if (w.kind === 'double' && fx) fx.double = 25;
    if (w.kind === 'instakill' && fx) fx.instakill = 20;
    if (w.kind === 'repair') for (const b of this.world.barricades) this.setPlanks(b.id, 5);
    if (w.kind === 'forge')
      for (const p of this.people()) {
        if (!p.mobile) continue;
        this.mode.forge?.(this, p);
      }
    if (w.kind === 'nuke') {
      this.emit({ t: 'boom', id: 0, p: w.p, r: 30, kind: 'nuke' });
      for (const z of [...this.horde.brains.values()]) if (z.a.zombie !== 'boss') this.kill(z.a, null, 'blast', false, [0, 1, 0]);
      for (const p of this.people()) p.points += this.mode.pay?.(this, p, 400) ?? 400;
    }
  }
  reviveUp(v: Actor, by: Actor | null): void {
    v.downed = false;
    v.stance = 'stand';
    v.hp = v.maxHp;
    v.shield = 2;
    if (by) by.points += this.mode.pay?.(this, by, 100) ?? 100;
    this.mode.raised?.(this, v, by);
    this.emit({ t: 'banner', key: 'revived', name: v.name });
  }
  addTeam(team: number, n: number): void {
    if (team !== 0 && team !== 1) return;
    this.state.teams[team] += n;
    if (this.state.teams[team] >= this.state.limit) this.finish(team);
  }
  finish(winner: string | number | null, won?: boolean): void {
    if (this.over) return;
    this.emit({ t: 'end', mode: this.cfg.mode, winner, won });
    this.over = true;
    this.state.phase = 'over';
  }
  /** Call every tick while the use key is down, `false` when it is released. */
  use(a: Actor, down: boolean, dt: number): void {
    if (!down || !a.mobile) {
      this.useHeld.delete(a.id);
      return;
    }
    const h = this.useHeld.get(a.id);
    this.useHeld.set(a.id, (h ?? 0) + (h === undefined ? 0 : dt));
    this.mode.use?.(this, a, h === undefined ? 0 : h + dt);
  }

  // ---- following a host -------------------------------------------------------

  /** Guests repeat what the host decided. */
  follow(e: SimEvent): void {
    this.arsenal.follow(e);
    this.wonders.follow(e);
    this.arrows.follow(e);
    const a = 'id' in e && typeof e.id === 'string' ? this.actors.get(e.id) : undefined;
    switch (e.t) {
      case 'spawn':
        if (a) {
          a.revive(e.p[0], e.p[1], e.p[2], e.yaw);
          a.shield = 2;
          // Zombies climb out of the ground: hidden until the first position arrives
          if (a.zombie) a.y -= 1.9 * a.size;
        }
        break;
      case 'hurt':
        if (a) {
          a.hp = e.hp;
          a.sinceHurt = 0;
        }
        break;
      case 'kill':
        if (a) {
          a.alive = a.downed = false;
          a.hp = 0;
          if (a.kind === 'zombie') this.actors.delete(a.id);
        }
        break;
      case 'shot':
        if (a) a.sinceShot = 0;
        break;
      case 'break':
        for (const id of e.ids) this.world.breakProp(id);
        break;
      case 'gate':
        this.setGate(e.id, e.open);
        break;
      case 'planks':
        this.world.setPlanks(e.id, e.n);
        break;
      case 'stick': {
        const p = this.projectiles.find((x) => x.id === e.id);
        if (p && p.stuck === undefined) {
          [p.x, p.y, p.z] = e.p;
          p.vx = p.vy = p.vz = 0;
          p.stuck = e.to;
        }
        break;
      }
      case 'throw':
      case 'spit':
        this.projectiles.push({
          id: e.id,
          kind: e.t === 'throw' ? e.kind : 'spit',
          by: e.by,
          x: e.p[0],
          y: e.p[1],
          z: e.p[2],
          vx: e.v[0],
          vy: e.v[1],
          vz: e.v[2],
          age: 0,
          dmg: 0,
        });
        break;
      case 'power':
        this.powers = this.powers.filter((p) => p.id !== e.id);
        if (e.p) this.powers.push({ id: e.id, kind: e.kind, p: e.p, age: 0 });
        break;
      case 'sign':
        if (!a) break;
        if (e.what === 'guard') a.guard = e.r;
        if (e.what === 'call') a.guard = e.r > 0 ? 1 : 0;
        if (e.what === 'plate') a.plate = e.r;
        if (e.what === 'chill') a.chill = e.r;
        break;
      case 'end':
        this.over = true;
        break;
    }
  }
  /** The host left and this machine takes over with what it knows. */
  promote(): void {
    this.authority = true;
    this.pid = 10000;
    for (const a of this.actors.values()) {
      if (a.kind === 'bot') {
        const b = new Bot(a, PERSONAS[Number(a.id.slice(1)) % 3], SKILL[this.cfg.difficulty], this.rng);
        this.bots.set(a.id, b);
        b.arm(a.weapon);
      } else if (a.kind === 'zombie') this.horde.adopt(a, this.rng);
      if (!a.alive && a.kind !== 'zombie') a.timer = this.mode.respawn(this, a) ?? -1;
    }
    this.wonders.adopt();
    this.mode.resume?.(this);
    this.balanceBots();
  }

  // ---- time ----------------------------------------------------------------

  /** The bell has rung, and the whole horde stands still. */
  get still(): boolean {
    return (this.state.bell?.t ?? 0) > 0;
  }
  tick(dt: number): void {
    if (this.authority) this.clock += dt;
    this.world.updateMovers(this.clock);
    this.stepProjectiles(dt);
    this.arsenal.update(dt);
    this.wonders.update(dt);
    this.arrows.update(dt);
    for (const a of this.actors.values()) {
      a.sinceHurt += dt;
      a.sinceShot += dt;
      a.shield = Math.max(0, a.shield - dt);
      a.marked = Math.max(0, a.marked - dt);
      a.over = Math.max(0, a.over - dt);
      a.haste = Math.max(0, a.haste - dt);
      a.chill = Math.max(0, a.chill - dt);
      a.blind = Math.max(0, a.blind - dt);
      a.swingT = Math.max(0, a.swingT - dt);
      a.cutT = Math.max(0, a.cutT - dt);
    }
    if (!this.authority) return;
    const s = this.state;
    if (s.phase === 'countdown') {
      s.countdown -= dt;
      if (s.countdown <= 0) {
        s.phase = 'live';
        s.countdown = 0;
        this.emit({ t: 'banner', key: 'go' });
      }
    }
    const live = s.phase === 'live';
    if (live) {
      for (const b of this.bots.values()) b.update(dt, this);
      // After the big bell nobody moves, not even in the middle of a jump
      if (this.still) for (const b of this.horde.brains.values()) b.a.vx = b.a.vy = b.a.vz = 0;
      else this.horde.update(dt, this);
    }
    for (const a of this.actors.values()) {
      if (a.alive && !a.downed && a.kind !== 'zombie' && a.sinceHurt > 4.5 && a.hp < a.maxHp)
        a.hp = Math.min(a.maxHp, a.hp + (this.mode.mend?.(this, a) ?? 38) * dt);
      if (a.downed) {
        a.timer -= dt;
        if (a.timer <= 0) {
          if (!a.second) {
            a.timer = -1;
            a.alive = false;
            a.downed = false;
            a.deaths++;
            this.emit({ t: 'kill', id: a.id, by: '', w: 'zombie', head: false, dir: [0, 0, 0], pts: 0, assists: [] });
            this.mode.onKill?.(this, a, null, false);
          } else this.reviveUp(a, null);
        }
      } else if (!a.alive && a.timer > 0 && live) {
        a.timer -= dt;
        if (a.timer <= 0) this.respawnNow(a);
      }
      a.record(this.clock);
    }
    for (const b of [...this.booms]) {
      b.t -= dt;
      if (b.t <= 0) {
        this.booms.splice(this.booms.indexOf(b), 1);
        this.boom(b);
      }
    }
    this.trains(dt);
    for (const w of [...this.powers]) {
      w.age += dt;
      const near = (a: Actor) => {
        const r = this.mode.reach?.(this, a) ?? 1.5;
        return Math.hypot(a.x - w.p[0], a.z - w.p[2]) < r && Math.abs(a.y - w.p[1]) < Math.max(2, r * 0.6);
      };
      const taker = this.people().find((a) => a.mobile && near(a));
      if (taker || w.age > 28) {
        this.powers.splice(this.powers.indexOf(w), 1);
        if (taker) this.takePower(w, taker);
        else this.emit({ t: 'power', id: w.id, kind: w.kind });
      }
    }
    if (!this.over) this.mode.update(this, dt);
  }

  private trains(dt: number): void {
    this.trainNear = Math.max(0, this.trainNear - dt);
    for (const m of this.world.movers) {
      if (!m.def.deadly) continue;
      const v = Math.hypot(m.box.moveX ?? 0, m.box.moveZ ?? 0);
      if (v < 0.01) continue;
      if (this.trainNear <= 0) this.emit({ t: 'banner', key: 'train' });
      this.trainNear = 1.2;
      const b = m.box;
      for (const a of [...this.actors.values()]) {
        if (!a.alive) continue;
        if (
          a.x > b.minX - 0.7 &&
          a.x < b.maxX + 0.7 &&
          a.z > b.minZ - 0.4 &&
          a.z < b.maxZ + 0.4 &&
          a.y < b.maxY - 0.1 &&
          a.y + a.height > b.minY
        ) {
          this.kill(a, null, 'train', false, [Math.sign(b.moveX ?? 0), 0.6, 0]);
        }
      }
    }
  }

  private stepProjectiles(dt: number): void {
    for (const p of [...this.projectiles]) {
      if (p.kind === 'spit' && this.still) continue;
      p.age += dt;
      if (p.stuck !== undefined) {
        if (this.arsenal.land(p, null)) this.projectiles.splice(this.projectiles.indexOf(p), 1);
        continue;
      }
      p.vy -= (p.kind === 'spit' ? 10 : 19) * dt;
      const l = Math.hypot(p.vx, p.vy, p.vz) || 1e-6;
      const step = l * dt;
      const h = this.world.col.raycast(p.x, p.y, p.z, p.vx / l, p.vy / l, p.vz / l, step + 0.09);
      if (h) {
        if (p.kind === 'spit') {
          this.splash(p);
          continue;
        }
        if (h.box?.breakId !== undefined && this.world.breakables[h.box.breakId].kind === 'glass' && this.authority)
          this.damageProp(h.box.breakId, 99, [p.x, p.y, p.z]);
        const dot = p.vx * h.nx + p.vy * h.ny + p.vz * h.nz;
        const k = 1.42 * dot;
        p.vx = (p.vx - k * h.nx) * 0.72;
        p.vy = (p.vy - k * h.ny) * 0.72;
        p.vz = (p.vz - k * h.nz) * 0.72;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      if (p.kind === 'spit') {
        const t = this.people().find((a) => a.mobile && Math.hypot(a.x - p.x, a.z - p.z) < 0.6 && p.y > a.y && p.y < a.y + a.height);
        if (t || p.age > 4) this.splash(p);
      } else if (this.arsenal.land(p, h)) this.projectiles.splice(this.projectiles.indexOf(p), 1);
    }
  }
  private splash(p: Thrown): void {
    this.projectiles.splice(this.projectiles.indexOf(p), 1);
    if (!this.authority) return;
    this.emit({ t: 'boom', id: p.id, p: [p.x, p.y, p.z], r: 2.2, kind: 'spit' });
    // A little back from the wall it hit, so that it only reaches this side of it
    const l = Math.hypot(p.vx, p.vy, p.vz) || 1;
    const [x, y, z] = [p.x - (p.vx / l) * 0.2, p.y - (p.vy / l) * 0.2, p.z - (p.vz / l) * 0.2];
    for (const a of this.people())
      if (Math.hypot(a.x - p.x, a.y + 0.9 - p.y, a.z - p.z) < 2.2 && this.world.col.canSee(x, y, z, a.x, a.y + 0.9, a.z))
        this.hurt(a, this.actors.get(p.by) ?? null, p.dmg, false, 'zombie', [p.x, p.y, p.z]);
  }
}

const round = (v: Vec3): Vec3 => [Math.round(v[0] * 100) / 100, Math.round(v[1] * 100) / 100, Math.round(v[2] * 100) / 100];
