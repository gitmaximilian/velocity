import { clamp, wrapAngle } from '../core/Rng';
import { cleanName, sanitizeAttachments } from '../core/Storage';
import type { MatchConfig, StreakId, ThrowId, Vec3, WeaponId } from '../core/types';
import { cleanShop } from '../core/Workshop';
import type { WareId } from '../modes/goods';
import { fireRate, handSpeed, tierOf } from '../modes/nightPerks';
import { Actor, DOING, paintOf, TRAITS } from '../sim/Actor';
import type { SimEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import { DRAW, isBow, RUN, SNAP } from '../weapons/BowDefs';
import { computeStats, magOf, type WeaponStats } from '../weapons/Gunsmith';
import { cleanGun, cleanPicks, cleanSkin, cleanStart, defaultClasses, type Kit } from '../weapons/Kit';
import {
  DOING_AT,
  FLAG,
  isVec,
  MAX_PLAYERS,
  num,
  PROTOCOL,
  STANCES,
  weaponAt,
  weaponIndex,
  type Bag,
  type InputRow,
  type Member,
  type Meta,
  type Msg,
  type Row,
  type Score,
  type Sync,
} from './protocol';
import { Playout } from './Playout';
import type { Transport } from './Transport';

/** Seconds others are shown behind the host at least. A worse line gets more. */
const LEAST = 0.05;
/** With more figures than this their places are sent less often. */
const CROWD = 24;
const GRAVITY = 24.5;
const HOST_TIMEOUT = 4;
/** Building a map can hold up the host for seconds. Until its reports came for a while that is no reason to replace it. */
const HOST_LOADS = 15;
const SETTLED = 3;
const AWAY_LIMIT = 40;
/** Seconds after which a silent guest no longer counts as one who follows. */
const FOLLOWS = 2.5;
/** So many lists in a row, one a second, from a host with more people: only then does this one give way. */
const YIELD = 3;
/** Fastest anybody gets, in metres per second: a hop at full pace that hits a jump pad. */
const TOP_PACE = 45;
/** Metres a guest may catch up at once after a hold-up on the line. */
const CATCH_UP = 14;
/** Metres around the map in which a falling guest is still believed. */
const OUTSIDE = 60;

/** What the host remembers about a guest. */
interface Guest {
  gear: Kit;
  stats: Map<WeaponId, WeaponStats>;
  /** Shots the weapon may still fire right now. */
  budget: number;
  /** Full draws of a bow it may have made by now. */
  pull: number;
  fired: number;
  reloadT: number;
  lastIn: number;
  /** Last sign of life of any kind. */
  seen: number;
  awayT: number;
  use: boolean;
  /** Number of its last press of the use key, and presses that still have to take effect. */
  pressed: number | null;
  taps: number;
  strikes: number;
  /** Orders the market still takes from this guest, refilled by time. */
  orders: number;
  /** Metres the guest may still move right now, refilled by time. Packets come in bunches, so one by one they prove nothing. */
  room: number;
  /** Last place the guest reported, and where the host drew it. The gap between the two fades. */
  at: Vec3;
  drawn: Vec3;
  gap: Vec3;
  moving: boolean;
  /** What the guest reported lately, and the moment of it that is shown. */
  past: Report[];
  play: Playout;
}
interface Report {
  c: number;
  p: Vec3;
  yaw: number;
  pitch: number;
}
export interface Shown {
  p: Vec3;
  yaw: number;
  pitch: number;
  /** Nothing newer has come yet, so this place is a guess. */
  guess: boolean;
}
interface Frame {
  c: number;
  rows: Map<string, Row>;
}
const place = (): Pick<Guest, 'room' | 'at' | 'drawn' | 'gap' | 'moving' | 'past' | 'play'> => ({
  room: CATCH_UP,
  at: [0, 0, 0],
  drawn: [NaN, 0, 0],
  gap: [0, 0, 0],
  moving: false,
  past: [],
  play: new Playout(),
});

/** Lobby and match traffic. The host decides everything; guests send what they press and where they stand. */
export class Session {
  public members: Member[] = [];
  public hostId: string | null = null;
  public live = false;
  public cfg: MatchConfig;
  public match: Match | null = null;
  public error: 'full' | 'version' | 'kicked' | 'lost' | null = null;
  public muted = new Set<string>();

  public onRoster?: () => void;
  /** Guests: build the world for this and return the match that follows. */
  public onStart?: (s: Sync) => void | Promise<void>;
  public onEvent?: (e: SimEvent) => void;
  public onLobby?: () => void;
  public onPlace?: (p: Vec3) => void;
  public onHost?: () => void;
  public onRefuse?: () => void;

  private guests = new Map<string, Guest>();
  private frames: Frame[] = [];
  private time = 0;
  /** Guests: which moment of the host is shown. */
  private play = new Playout(LEAST);
  private guess = false;
  private heard = 0;
  /** Seconds for which the host of this match has reported without a gap. */
  private steady = SETTLED;
  private snapT = 0;
  private inT = 0;
  private pingT = 0;
  private scoreT = 0;
  private joinT = 0;
  /** The host says a round is running. */
  private roomLive = false;
  private metaSent = new Map<string, string>();
  private bagSent = new Map<string, number>();
  private out: SimEvent[] = [];
  private needT = 0;
  /** Guest: where the host has the own figure, while it is alive. */
  public standing: { p: Vec3; yaw: number } | null = null;
  /** Presses of the own use key. */
  private presses = 0;
  private pressing = false;
  /** How often the room has changed hands. */
  private era = 0;
  /** Others who say that they are the host, and when they last did. */
  private claims = new Map<string, number>();
  private outdone = 0;
  /** Messages that arrive while the map is being built. */
  private held: [string, Msg][] | null = null;

  constructor(
    public transport: Transport,
    isHost: boolean,
    private name: string,
    private gear: Kit,
    cfg: MatchConfig
  ) {
    this.cfg = { ...cfg };
    transport.onMessage = (from, m) => {
      try {
        this.receive(from, m);
      } catch {
        // A broken message must never stop the game
      }
    };
    if (isHost) this.hostId = transport.id;
    this.members = [{ id: transport.id, name, ready: isHost, ping: 0, link: null }];
  }
  get id(): string {
    return this.transport.id;
  }
  get isHost(): boolean {
    return this.hostId === this.id;
  }
  get people(): Member[] {
    return this.members.filter((m) => !m.away);
  }

  // ---- lobby ---------------------------------------------------------------

  setConfig(c: MatchConfig): void {
    if (!this.isHost) return;
    this.cfg = { ...c };
    this.roster();
  }
  setReady(ready: boolean, name = this.name): void {
    this.name = name;
    const me = this.members.find((m) => m.id === this.id);
    if (me) {
      me.ready = ready;
      me.name = name;
    }
    if (this.isHost) this.roster();
    else this.toHost({ t: 'ready', ready, name });
    this.onRoster?.();
  }
  setGear(g: Kit): void {
    this.gear = g;
    if (!this.isHost) this.toHost({ t: 'gear', gear: g });
  }
  kick(id: string): void {
    if (!this.isHost || id === this.id) return;
    this.transport.send(id, { t: 'refuse', why: 'kicked' }, true);
    this.drop(id);
  }
  /** Host: call after the match exists. */
  launch(match: Match): void {
    this.match = match;
    this.live = true;
    this.metaSent.clear();
    this.bagSent.clear();
    // Building the map takes a moment on slow computers
    for (const g of this.guests.values()) g.seen = this.time + 6;
    for (const m of this.people) if (m.id !== this.id) this.transport.send(m.id, { t: 'start', sync: this.sync() }, true);
    this.roster();
  }
  /** Guest: the match built for `onStart`. */
  follow(match: Match): void {
    this.match = match;
    this.live = true;
  }
  toLobby(): void {
    this.match = null;
    this.live = false;
    this.frames = [];
    for (const m of this.members) m.ready = m.id === this.hostId;
    if (this.isHost) {
      this.transport.send(null, { t: 'lobby' }, true);
      this.roster();
    }
  }
  leave(): void {
    this.transport.send(null, { t: 'bye' }, true);
    const t = this.transport;
    t.onMessage = () => {};
    globalThis.setTimeout(() => t.close(), 250);
  }
  /** Class a member brought along. */
  kitOf(id: string): Kit | undefined {
    return id === this.id ? this.gear : this.guests.get(id)?.gear;
  }
  private roster(): void {
    if (this.isHost)
      this.transport.send(
        null,
        { t: 'roster', members: this.members, cfg: this.cfg, live: this.live, n: this.followers(), era: this.era },
        true
      );
    this.onRoster?.();
  }
  /** Guests that report to this host. Whoever calls itself the host does not. */
  private followers(): number {
    const now = this.time;
    return [...this.guests].filter(([id, g]) => now - g.seen < FOLLOWS && now - (this.claims.get(id) ?? -99) > FOLLOWS + 1).length;
  }
  /**
   * Two hosts in one room: a guest took over because the line was silent for long, or the host slept and woke up again. The one
   * with more people goes on, among equals the one that was there first.
   */
  private rival(from: string, m: Extract<Msg, { t: 'roster' }>): void {
    if (!Array.isArray(m.members) || !m.members.some((x) => x.id === from)) return;
    this.claims.set(from, this.time);
    const [mine, theirs] = [this.followers(), num(m.n) ? m.n : 0];
    const era = num(m.era) ? m.era : 0;
    const wins = theirs !== mine ? theirs > mine : era !== this.era ? era < this.era : from < this.id;
    this.outdone = wins ? this.outdone + 1 : 0;
    if (this.outdone < YIELD) return;
    this.outdone = 0;
    this.guests.clear();
    this.claims.clear();
    this.metaSent.clear();
    this.bagSent.clear();
    this.out = [];
    this.frames = [];
    this.match = null;
    this.live = false;
    this.steady = this.joinT = 0;
    this.play.reset();
    this.hostId = null;
    this.asGuest(from, m);
  }
  private toHost(m: Msg, reliable = true): void {
    if (this.hostId) this.transport.send(this.hostId, m, reliable);
  }

  // ---- game actions of the local player --------------------------------------

  fire(o: Vec3, d: Vec3[], w: WeaponId, draw?: number): void {
    const r = (v: number) => Math.round(v * 1e4) / 1e4;
    this.toHost({
      t: 'fire',
      o: o.map((v) => Math.round(v * 100) / 100) as Vec3,
      d: d.map((x) => x.map(r) as Vec3),
      w,
      when: this.renderClock,
      ...(draw === undefined ? {} : { k: Math.round(draw * 100) / 100 }),
    });
  }
  throwItem(kind: ThrowId, p: Vec3, v: Vec3): void {
    this.toHost({ t: 'nade', kind, p, v });
  }
  stim(): void {
    this.toHost({ t: 'stim' });
  }
  swing(heavy: boolean, blade: boolean): void {
    this.toHost({ t: 'swing', heavy, blade });
  }
  call(kind: StreakId, p: Vec3, d: number): void {
    this.toHost({ t: 'call', kind, p, d });
  }
  buy(ware: WareId): void {
    this.toHost({ t: 'buy', ware });
  }
  /** Ready for the next round, or not any more. */
  next(on: boolean): void {
    this.toHost({ t: 'next', on });
  }
  mark(p: Vec3, foe: boolean): void {
    if (this.isHost) this.event({ t: 'ping', id: this.id, p, foe }, true);
    else this.toHost({ t: 'mark', p, foe });
  }
  say(n: number): void {
    if (this.isHost) this.event({ t: 'chat', id: this.id, n }, true);
    else this.toHost({ t: 'say', n });
  }
  /** Host: every event of the match goes through here. */
  event(e: SimEvent, local = false): void {
    this.out.push(e);
    const g = e.t === 'grant' ? this.guests.get(e.id) : undefined;
    // A full weapon starts counting its shots again
    if (g) g.fired = 0;
    // A caught ball goes back into the magazine
    const c = e.t === 'wonder' && e.k === 'catch' ? this.guests.get(e.by) : undefined;
    if (c) c.fired = Math.max(0, c.fired - 1);
    // Kills fill the quiver, and so does an arrow that came back
    const q = e.t === 'kill' || (e.t === 'bow' && e.k === 'caught') ? this.guests.get(e.by) : undefined;
    if (q && e.t !== 'chat' && isBow(this.match?.actors.get('by' in e ? (e.by ?? '') : '')?.weapon ?? ''))
      q.fired = Math.max(0, q.fired - 1);
    if (local) this.onEvent?.(e);
  }

  /** Host clock as well as we know it. */
  get hostClock(): number {
    return this.isHost ? (this.match?.clock ?? 0) : this.play.clock;
  }
  get renderClock(): number {
    return this.isHost ? this.hostClock : this.play.at;
  }

  // ---- traffic ---------------------------------------------------------------

  private receive(from: string, m: Msg): void {
    if (this.held) {
      // Whoever is heard while the map is being built is there
      if (from === this.hostId) this.heard = this.time;
      if (m.t !== 'snap') this.held.push([from, m]);
      return;
    }
    const guest = this.isHost ? this.guests.get(from) : undefined;
    if (guest) guest.seen = this.time;
    if (m.t === 'ping') return this.transport.send(from, { t: 'pong', at: m.at }, false);
    if (m.t === 'pong') {
      const who = this.members.find((x) => x.id === from);
      if (who && num(m.at)) who.ping = Math.round(who.ping ? who.ping * 0.7 + (this.time - m.at) * 300 : (this.time - m.at) * 1000);
      return;
    }
    if (this.isHost) this.asHost(from, m);
    else this.asGuest(from, m);
  }

  private asHost(from: string, m: Msg): void {
    if (m.t === 'roster') return this.rival(from, m);
    if (m.t === 'join') {
      if (m.v !== PROTOCOL) return this.transport.send(from, { t: 'refuse', why: 'version' }, true);
      let who = this.members.find((x) => x.id === from);
      if (!who) {
        if (this.members.length >= MAX_PLAYERS) {
          const gone = this.members.find((x) => x.away);
          if (!gone) return this.transport.send(from, { t: 'refuse', why: 'full' }, true);
          this.drop(gone.id);
        }
        who = { id: from, name: '', ready: false, ping: 0, link: null };
        this.members.push(who);
      }
      const back = who.away === true;
      who.away = false;
      who.name = this.freeName(cleanName(m.name), from);
      const g = this.guests.get(from);
      this.guests.set(from, {
        ...(g ?? { budget: 3, pull: 1, fired: 0, reloadT: 0, use: false, pressed: null, taps: 0, strikes: 0, orders: 6, ...place() }),
        ...readGear(m.gear),
        lastIn: this.time,
        seen: this.time,
        awayT: 0,
      } as Guest);
      if (this.live && this.match) {
        this.enter(who, back);
        this.transport.send(from, { t: 'start', sync: this.sync() }, true);
      }
      return this.roster();
    }
    const g = this.guests.get(from);
    const who = this.members.find((x) => x.id === from);
    if (!g || !who) return;
    if (m.t === 'bye') {
      this.drop(from);
      return;
    }
    if (m.t === 'ready') {
      who.ready = !!m.ready;
      who.name = this.freeName(cleanName(m.name), from);
      return this.roster();
    }
    if (m.t === 'gear') {
      Object.assign(g, readGear(m.gear));
      const own = this.match?.actors.get(from);
      if (own) {
        own.next = g.gear;
        if (this.match!.canSuit(own)) this.match!.suit(own);
      }
      return;
    }
    if (m.t === 'need') {
      if (this.match) this.transport.send(from, { t: 'start', sync: this.sync() }, true);
      return;
    }
    if (who.away && m.t === 'in') {
      // The tab slept and woke up again
      who.away = false;
      g.awayT = 0;
      this.enter(who, true);
      this.roster();
    }
    const match = this.match;
    const a = match?.actors.get(from);
    if (m.t === 'say' && num(m.n)) return this.event({ t: 'chat', id: from, n: clamp(Math.floor(m.n), 0, 7) }, true);
    if (!match || !a) return;
    if (m.t === 'in') this.input(from, g, a, m.i);
    else if (m.t === 'mark' && isVec(m.p)) this.event({ t: 'ping', id: from, p: m.p, foe: !!m.foe }, true);
    else if (m.t === 'nade') {
      if (!isVec(m.p) || !isVec(m.v) || Math.hypot(m.p[0] - a.x, m.p[2] - a.z) > 2.5 || Math.hypot(...m.v) > 40) return;
      if (m.kind === g.gear.lethal || m.kind === g.gear.tactical) match.throwItem(a, m.kind, m.p, m.v);
    } else if (m.t === 'stim') {
      if (g.gear.tactical === 'stim') match.arsenal.stim(a);
    } else if (m.t === 'swing') {
      // A quick cut can be faster than the next report of what is in the hands
      if (typeof m.blade === 'boolean') a.blade = m.blade;
      match.arsenal.swing(a, m.heavy === true);
    } else if (m.t === 'call') {
      if (isVec(m.p) && num(m.d) && Math.hypot(m.p[0] - a.x, m.p[2] - a.z) < 200) match.arsenal.call(a, m.kind, m.p, wrapAngle(m.d));
    } else if (m.t === 'buy') {
      if (typeof m.ware !== 'string' || m.ware.length > 24 || g.orders < 1) return;
      g.orders--;
      match.mode.buy?.(match, a, m.ware);
    } else if (m.t === 'next') {
      if (g.orders < 1) return;
      g.orders -= 0.5;
      match.mode.ready?.(match, a, m.on === true);
    } else if (m.t === 'fire') this.shot(g, a, m, match);
  }

  /** Puts a player into the running match. */
  private enter(who: Member, back: boolean): void {
    const m = this.match;
    if (!m) return;
    const fresh = !m.actors.has(who.id);
    const a = m.addPlayer(who.id, who.name, this.kitOf(who.id));
    if (!fresh && !back) return;
    m.balanceBots();
    if (m.mode.respawn(m, a) !== null || m.cfg.mode === 'zombies') m.respawnNow(a);
  }

  private input(id: string, g: Guest, a: Actor, i: InputRow): void {
    if (!i || !isVec(i.p) || !isVec(i.v) || !num(i.y) || !num(i.x) || !num(i.f) || !num(i.h)) return;
    const dt = clamp(this.time - g.lastIn, 0.01, 0.5);
    g.lastIn = this.time;
    g.use = !!i.use;
    if (num(i.n)) {
      if (g.pressed !== null && i.n > g.pressed && a.alive) g.taps = Math.min(3, g.taps + i.n - g.pressed);
      g.pressed = Math.max(i.n, g.pressed ?? 0);
    }
    if (!a.alive) return;
    const m = this.match!;
    const b = m.world.def.bounds;
    const c = num(i.c) ? i.c : this.time;
    if (!g.play.push(c, this.time)) return;
    this.found(g, a);
    const far = Math.hypot(i.p[0] - g.at[0], i.p[2] - g.at[2], Math.max(0, i.p[1] - g.at[1]));
    g.room = Math.min(CATCH_UP, g.room + TOP_PACE * dt);
    // Whoever hops over the outer wall falls, like the host would
    const inside = i.p[0] > b.minX - OUTSIDE && i.p[0] < b.maxX + OUTSIDE && i.p[2] > b.minZ - OUTSIDE && i.p[2] < b.maxZ + OUTSIDE;
    // Faster than any move in the game: put the player back
    if (!inside || far > g.room) {
      g.strikes++;
      this.transport.send(id, { t: 'place', p: g.at }, true);
      return;
    }
    g.room -= far;
    g.at = i.p;
    g.moving = true;
    g.past.push({ c, p: i.p, yaw: wrapAngle(i.y), pitch: clamp(i.x, -1.6, 1.6) });
    if (g.past.length > 24) g.past.shift();
    const gap = [a.x - i.p[0], a.y - i.p[1], a.z - i.p[2]] as Vec3;
    g.gap = Math.hypot(...gap) < 4 ? gap : [0, 0, 0];
    [a.vx, a.vy, a.vz] = i.v;
    a.yaw = wrapAngle(i.y);
    a.pitch = clamp(i.x, -1.6, 1.6);
    a.grounded = !!(i.f & FLAG.grounded);
    a.ads = !!(i.f & FLAG.ads);
    a.blade = !!(i.f & FLAG.blade);
    const was = a.reloading;
    a.reloading = !!(i.f & FLAG.reloading);
    if (a.reloading) g.reloadT += dt;
    else if (was) {
      const s = this.statsOf(g, a.weapon);
      if (s && g.reloadT > (s.reloadSec * 0.4) / Math.max(1.25, handSpeed(a))) g.fired = 0;
      g.reloadT = 0;
    }
    if (!a.downed) a.stance = STANCES[i.s] ?? 'stand';
    a.height = clamp(i.h, 0.7, 1.8);
    const w = weaponAt(i.w);
    if (w !== a.weapon && this.owns(g, a, w)) {
      a.weapon = w;
      a.tier = tierOf(a);
      g.fired = 0;
    }
    a.suppressed = this.statsOf(g, a.weapon)?.suppressed ?? false;
    if (a.y < m.world.col.killPlaneY) m.kill(a, null, 'fall', false, [0, -1, 0]);
  }
  /** Somebody else moved the actor, a respawn for example: that is where the guest is now. */
  private found(g: Guest, a: Actor): void {
    if (a.x === g.drawn[0] && a.y === g.drawn[1] && a.z === g.drawn[2]) return;
    g.at = [a.x, a.y, a.z];
    g.drawn = [a.x, a.y, a.z];
    g.gap = [0, 0, 0];
    g.moving = false;
    g.past = [];
  }
  /** Guests report thirty times a second at best. In between they go on the way they went, otherwise fast ones jump from place to place. */
  private glide(g: Guest, a: Actor, dt: number): void {
    this.found(g, a);
    if (!g.moving || !a.alive) return;
    // Measured by the clock of the guest, so a late packet does not throw anybody back
    const t = clamp(g.play.clock - g.past[g.past.length - 1].c, 0, 0.12);
    const k = Math.exp(-14 * dt);
    g.gap = [g.gap[0] * k, g.gap[1] * k, g.gap[2] * k];
    a.x = g.at[0] + a.vx * t + g.gap[0];
    a.y = g.at[1] + (a.grounded ? 0 : (a.vy - GRAVITY * 0.5 * t) * t) + g.gap[1];
    a.z = g.at[2] + a.vz * t + g.gap[2];
    g.drawn = [a.x, a.y, a.z];
  }
  /** Where the picture shows somebody who is only known by reports. Null for everybody else. */
  shown(a: Actor): Shown | null {
    if (!this.isHost) return { p: [a.x, a.y, a.z], yaw: a.yaw, pitch: a.pitch, guess: this.guess };
    // As host the rules want the newest place of a guest, but the eye an even way between two that are known
    const g = this.guests.get(a.id);
    if (!g?.moving || g.past.length < 2 || a.x !== g.drawn[0] || a.y !== g.drawn[1] || a.z !== g.drawn[2]) return null;
    const t = g.play.at;
    let i = g.past.length - 1;
    while (i > 0 && g.past[i].c > t) i--;
    const p = g.past[i];
    const q = g.past[Math.min(i + 1, g.past.length - 1)];
    const k = p === q ? 0 : clamp((t - p.c) / (q.c - p.c), 0, 1);
    const ahead = p === q ? clamp(t - p.c, 0, 0.12) : 0;
    const mix = (n: 0 | 1 | 2) => p.p[n] + (q.p[n] - p.p[n]) * k;
    return {
      guess: p === q,
      p: [mix(0) + a.vx * ahead, mix(1) + (a.grounded ? 0 : (a.vy - GRAVITY * 0.5 * ahead) * ahead), mix(2) + a.vz * ahead],
      yaw: p.yaw + wrapAngle(q.yaw - p.yaw) * k,
      pitch: p.pitch + (q.pitch - p.pitch) * k,
    };
  }
  private owns(g: Guest, a: Actor, w: WeaponId): boolean {
    const mode = this.match!.cfg.mode;
    if (mode === 'gunladder') return false;
    if (mode !== 'zombies') return g.stats.has(w);
    // The pistol of the start, and what the box or the market handed out
    return a.guns.some((x) => x.id === w);
  }
  /** Guns of the night shift come with standard parts, whatever the class has on them. */
  private statsOf(g: Guest, w: WeaponId): WeaponStats | undefined {
    if (this.match?.cfg.mode !== 'zombies') return g.stats.get(w);
    let s = this.plain.get(w);
    if (!s) this.plain.set(w, (s = computeStats(w, sanitizeAttachments(w, null))));
    return s;
  }
  private plain = new Map<WeaponId, WeaponStats>();
  private shot(g: Guest, a: Actor, m: Extract<Msg, { t: 'fire' }>, match: Match): void {
    if (m.w !== a.weapon || !isVec(m.o) || !Array.isArray(m.d) || !num(m.when)) return;
    let s = this.statsOf(g, a.weapon);
    if (!s) g.stats.set(a.weapon, (s = computeStats(a.weapon, sanitizeAttachments(a.weapon, null))));
    if (m.d.length !== s.base.pellets || !m.d.every(isVec)) return;
    const cap = magOf(s, a.tier) + 2;
    const eye = Math.hypot(m.o[0] - a.x, m.o[1] - a.eyeY, m.o[2] - a.z);
    // The last report is a few pictures old, a fast player is already further on
    if (g.budget < 1 || g.fired >= cap || eye > 2.2 + 0.1 * Math.min(TOP_PACE, Math.hypot(a.vx, a.vy, a.vz))) {
      g.strikes++;
      return;
    }
    const f: Vec3 = [-Math.sin(a.yaw) * Math.cos(a.pitch), Math.sin(a.pitch), -Math.cos(a.yaw) * Math.cos(a.pitch)];
    const dirs = m.d.map((d) => {
      const l = Math.hypot(...d) || 1;
      return [d[0] / l, d[1] / l, d[2] / l] as Vec3;
    });
    if (dirs.some((d) => d[0] * f[0] + d[1] * f[1] + d[2] * f[2] < 0.55)) return;
    let draw = 1;
    if (isBow(a.weapon)) {
      // Nobody draws faster than an arm can
      draw = Math.min(num(m.k) ? clamp(m.k, 0, 1) : 0, g.pull);
      if (draw < SNAP * 0.6) return void g.strikes++;
      g.pull -= draw;
    }
    g.budget -= 1;
    g.fired++;
    match.fire(a, m.o, dirs, s, clamp(m.when, match.clock - 0.45, match.clock), draw);
  }

  private asGuest(from: string, m: Msg): void {
    if (m.t === 'roster') {
      // A list from somebody else only counts when the own host has gone silent
      if (this.hostId && from !== this.hostId && this.time - this.heard < 2) return;
      if (!Array.isArray(m.members) || !m.members.some((x) => x.id === from)) return;
      this.hostId = from;
      this.heard = this.time;
      this.members = m.members.slice(0, MAX_PLAYERS).map((x) => ({
        ...x,
        name: cleanName(x.name),
        link: x.id === from ? this.transport.linkOf(from) : null,
        ping: x.id === from ? (this.members.find((o) => o.id === from)?.ping ?? 0) : x.ping,
      }));
      this.cfg = m.cfg;
      this.roomLive = !!m.live;
      if (num(m.era)) this.era = m.era;
      this.onRoster?.();
      return;
    }
    if (m.t === 'refuse' && !this.live) {
      this.error = m.why;
      this.onRefuse?.();
      return;
    }
    if (from !== this.hostId) return;
    this.heard = this.time;
    if (m.t === 'refuse') {
      this.error = m.why;
      this.onRefuse?.();
    } else if (m.t === 'start') {
      // In a running match only something was missing, the clock goes on
      if (this.live && this.match) this.apply(m.sync);
      else {
        this.steady = 0;
        this.frames = [];
        this.play.set(m.sync.clock, this.time);
        this.live = true;
        this.cfg = m.sync.cfg;
        const sync = m.sync;
        const built = this.onStart?.(sync);
        if (built) {
          this.held = [];
          void built.then(() => {
            const list = this.held ?? [];
            this.held = null;
            this.play.reset();
            if (this.match) this.apply(sync);
            for (const [f, x] of list) this.receive(f, x);
          });
        } else if (this.match) this.apply(sync);
      }
    } else if (m.t === 'lobby') {
      this.toLobby();
      this.onLobby?.();
    } else if (m.t === 'place' && isVec(m.p)) this.onPlace?.(m.p);
    else if (m.t === 'bye') {
      this.members = this.members.filter((x) => x.id !== from);
      this.heard = -99;
    } else if (!this.match) return;
    else if (m.t === 'snap') this.snapshot(m);
    else if (m.t === 'meta') {
      for (const x of m.list) this.meta(x);
      for (const id of m.gone) this.match.actors.delete(id);
    } else if (m.t === 'bags') {
      for (const b of m.list) this.bag(b);
    } else if (m.t === 'ev') {
      for (const e of m.list) {
        this.match.follow(e);
        this.onEvent?.(e);
      }
    }
  }

  private snapshot(m: Extract<Msg, { t: 'snap' }>): void {
    const match = this.match!;
    // Overtaken by a newer one
    if (!this.play.push(m.c, this.time)) return;
    this.frames.push({ c: m.c, rows: new Map(m.rows.map((r) => [r[0], r])) });
    if (this.frames.length > 40) this.frames.shift();
    if (m.state) match.state = m.state;
    for (const s of m.sc ?? []) {
      const a = match.actors.get(s[0]);
      if (!a) continue;
      [, a.kills, a.deaths, a.assists, a.score, a.level, a.points, a.grenades, a.tier, a.streak, a.tacticals, a.run, a.armour] = s;
      a.bank = s.slice(13) as number[];
    }
    let unknown = false;
    for (const r of m.rows) {
      const a = match.actors.get(r[0]);
      if (!a) {
        // Positions overtake the news about who has come. Ask only when those stay away
        unknown = true;
        continue;
      }
      a.hp = r[12];
      const f = r[9];
      a.alive = !!(f & FLAG.alive);
      if (r[0] === this.id) this.standing = a.alive ? { p: [r[1], r[2], r[3]], yaw: r[7] } : null;
      a.downed = !!(f & FLAG.downed);
      a.armLost = !!(f & FLAG.arm);
      a.crawl = !!(f & FLAG.crawl);
      a.shield = f & FLAG.shield ? 0.2 : 0;
      a.marked = f & FLAG.marked ? 0.3 : 0;
      a.suppressed = !!(f & FLAG.quiet);
      a.ghost = !!(f & FLAG.ghost);
    }
    if (!unknown) this.needT = this.time + 0.6;
    else if (this.time > this.needT) {
      this.needT = this.time + 1.5;
      this.toHost({ t: 'need' });
    }
  }
  /** Guests: place everyone else between two known positions. */
  private interpolate(): void {
    const t = this.renderClock;
    const fr = this.frames;
    if (!fr.length) return;
    let i = fr.length - 1;
    while (i > 0 && fr[i].c > t) i--;
    const a = fr[i];
    const b = fr[Math.min(i + 1, fr.length - 1)];
    const k = b === a ? 0 : clamp((t - a.c) / (b.c - a.c), 0, 1);
    const ahead = b === a ? clamp(t - a.c, 0, 0.15) : 0;
    this.guess = b === a;
    for (const [id, rb] of b.rows) {
      if (id === this.id) continue;
      const x = this.match!.actors.get(id);
      if (!x) continue;
      const ra = a.rows.get(id) ?? rb;
      const lives = !!(rb[9] & FLAG.alive);
      // Back already, but this picture is from before: stay at the new place
      if (x.alive && !lives) continue;
      const jump =
        lives !== !!(ra[9] & FLAG.alive) || Math.hypot(rb[1] - ra[1], rb[3] - ra[3]) > 5 + Math.hypot(rb[4], rb[6]) * (b.c - a.c);
      const q = jump ? 1 : k;
      const mix = (n: number) => (ra[n] as number) + ((rb[n] as number) - (ra[n] as number)) * q;
      x.x = mix(1) + rb[4] * ahead;
      x.y = mix(2) + (rb[9] & FLAG.grounded ? 0 : (rb[5] - GRAVITY * 0.5 * ahead) * ahead);
      x.z = mix(3) + rb[6] * ahead;
      x.vx = rb[4];
      x.vy = rb[5];
      x.vz = rb[6];
      x.yaw = ra[7] + wrapAngle(rb[7] - ra[7]) * q;
      x.pitch = mix(8);
      x.grounded = !!(rb[9] & FLAG.grounded);
      x.ads = !!(rb[9] & FLAG.ads);
      x.reloading = !!(rb[9] & FLAG.reloading);
      x.blade = !!(rb[9] & FLAG.blade);
      x.stance = STANCES[rb[10]] ?? 'stand';
      x.weapon = weaponAt(rb[11]);
      x.height = rb[13];
      x.attackT = rb[14];
      x.doing = DOING[Math.floor(rb[9] / DOING_AT) % 16] ?? null;
    }
  }

  // ---- host side ----------------------------------------------------------------

  private sync(): Sync {
    const m = this.match!;
    return {
      cfg: m.cfg,
      clock: m.clock,
      broken: m.world.brokenIds(),
      gates: m.world.gates.filter((g) => g.open).map((g) => g.def.id),
      planks: m.world.barricades.map((b) => b.planks),
      meta: [...m.actors.values()].map(metaOf),
      state: m.state,
      powers: m.powers.map((p) => ({ id: p.id, kind: p.kind, p: p.p })),
      clouds: m.arsenal.clouds,
      units: m.arsenal.units,
      bags: m.people().map((a) => bagOf(m, a)),
      sweeps: m.arsenal.sweeps,
    };
  }
  private apply(s: Sync): void {
    const m = this.match!;
    for (const id of s.broken) m.world.breakProp(id);
    for (const g of m.world.gates) m.setGate(g.def.id, s.gates.includes(g.def.id));
    s.planks.forEach((n, i) => m.world.setPlanks(i, n));
    const ids = new Set(s.meta.map((x) => x.id));
    for (const id of [...m.actors.keys()]) if (!ids.has(id) && id !== this.id) m.actors.delete(id);
    for (const x of s.meta) this.meta(x);
    m.state = s.state;
    m.powers = s.powers.map((p) => ({ ...p, kind: p.kind as 'nuke', age: 0 }));
    // Copies: between tabs of one browser the host's own objects would arrive
    m.arsenal.clouds = s.clouds.map((x) => ({ ...x }));
    m.arsenal.units = s.units.map((x) => ({ ...x, hp: x.hp ?? Infinity }));
    m.arsenal.sweeps = s.sweeps.map((x) => ({ ...x }));
    for (const b of s.bags ?? []) this.bag(b);
  }
  private bag(b: Bag): void {
    const m = this.match!;
    const a = m.actors.get(b.id);
    if (!a) return;
    // Copies, for the same reason
    a.wares = { ...b.wares };
    a.guns = b.guns.map((g) => ({ ...g }));
    a.gunWares = new Map(b.gunWares.map(([id, w]) => [id, { ...w }]));
    a.phoenix = b.phoenix;
    a.calls = { ...b.calls };
    a.bow = b.bow ? { ...b.bow } : null;
    a.parts = { ...b.parts };
    a.trials = b.trials ? [...b.trials] : [0, 0, 0];
    if (b.second) m.selfRevives.add(a.id);
    // What the night shift calls a perk of its own is known by name in other places
    if (m.cfg.mode !== 'zombies') return;
    for (const p of ['plates', 'hands', 'tempo', 'run'] as const)
      if (b.wares[`perk_${p}`]) a.perks.add(p);
      else a.perks.delete(p);
  }
  private meta(x: Meta): void {
    const m = this.match!;
    let a = m.actors.get(x.id);
    if (!a) m.actors.set(x.id, (a = new Actor(x.id, x.kind)));
    a.name = x.kind === 'zombie' ? x.name : cleanName(x.name);
    a.team = x.team;
    a.zombie = x.zombie;
    a.size = x.size;
    a.maxHp = x.maxHp;
    a.traits = x.tr ? TRAITS.filter((_, i) => (x.tr! >> i) & 1) : [];
    a.boss = x.boss ?? 0;
    a.guard = x.guard ?? 0;
    a.plate = x.plate ?? 0;
    a.paint = cleanSkin(x.sk);
  }

  /** Call once per frame. */
  update(dt: number, use: boolean): void {
    this.time += dt;
    this.pingT -= dt;
    if (this.pingT <= 0) {
      this.pingT = 1;
      if (this.isHost) {
        for (const m of this.people) if (m.id !== this.id) this.transport.send(m.id, { t: 'ping', at: this.time }, false);
        for (const m of this.members) m.link = m.id === this.id ? null : this.transport.linkOf(m.id);
        this.roster();
      } else this.toHost({ t: 'ping', at: this.time }, false);
    }
    if (this.isHost) this.hostTick(dt);
    else this.guestTick(dt, use);
  }

  private hostTick(dt: number): void {
    const m = this.match;
    for (const [id, g] of this.guests) {
      const who = this.members.find((x) => x.id === id);
      if (!who) continue;
      const a = m?.actors.get(id);
      const s = a && this.statsOf(g, a.weapon);
      const rate = s ? (s.rpm / 60) * Math.max(a.perks.has('tempo') || a.over > 0 ? 1.6 : 1.12, fireRate(a) * 1.12) : 12;
      g.budget = Math.min(3.5, g.budget + rate * dt);
      if (a?.bow) g.pull = Math.min(2, g.pull + (1.15 * fireRate(a) * dt) / (a.bow.grip === 'runner' ? RUN.time : DRAW[a.bow.grip]));
      g.orders = Math.min(6, g.orders + 6 * dt);
      g.play.tick(dt, this.time);
      if (m && a) {
        this.glide(g, a, dt);
        if (g.taps > 0) {
          // Every press begins anew, even when the key was up and down between two reports
          g.taps--;
          m.use(a, false, dt);
          m.use(a, true, dt);
        } else m.use(a, g.use, dt);
        if (!who.away && this.time - g.seen > 6) {
          who.away = true;
          g.use = false;
          g.taps = 0;
          a.alive = false;
          a.timer = -1;
          m.balanceBots();
          this.roster();
        }
      }
      if (who.away) {
        g.awayT += dt;
        if (g.awayT > AWAY_LIMIT) this.drop(id);
      }
    }
    if (!m || this.members.length < 2) {
      this.out = [];
      return;
    }
    this.snapT -= dt;
    this.scoreT -= dt;
    const meta: Meta[] = [];
    for (const a of m.actors.values()) {
      const key = `${a.name}|${a.team}|${a.maxHp}|${a.boss}|${a.traits.length}|${paintOf(a)}`;
      if (this.metaSent.get(a.id) !== key) {
        this.metaSent.set(a.id, key);
        meta.push(metaOf(a));
      }
    }
    const gone = [...this.metaSent.keys()].filter((id) => !m.actors.has(id));
    for (const id of gone) this.metaSent.delete(id);
    if (meta.length) this.transport.send(null, { t: 'meta', list: meta, gone: [] }, true);
    // Before the events: whoever hears of a new gun knows its tier already
    const bags: Bag[] = [];
    for (const a of m.cfg.mode === 'zombies' ? m.people() : [])
      if (this.bagSent.get(a.id) !== a.rev) {
        this.bagSent.set(a.id, a.rev);
        bags.push(bagOf(m, a));
      }
    if (bags.length) this.transport.send(null, { t: 'bags', list: bags }, true);
    if (this.out.length) {
      this.transport.send(null, { t: 'ev', list: this.out }, true);
      this.out = [];
    }
    if (gone.length) this.transport.send(null, { t: 'meta', list: [], gone }, true);
    if (this.snapT <= 0) {
      const relay = this.people.some((x) => this.transport.linkOf(x.id) === 'relay');
      // Counted on, so that uneven pictures do not make fewer of them
      this.snapT = Math.max(0, this.snapT + (relay ? 0.085 : m.actors.size > CROWD ? 0.05 : 0.033));
      const sc = this.scoreT <= 0;
      if (sc) this.scoreT = 0.4;
      this.transport.send(
        null,
        {
          t: 'snap',
          c: Math.round(m.clock * 1e4) / 1e4,
          rows: [...m.actors.values()].map(rowOf),
          state: m.state,
          sc: sc ? [...m.actors.values()].filter((a) => a.kind !== 'zombie').map(scoreOf) : undefined,
        },
        false
      );
    }
  }

  private guestTick(dt: number, use: boolean): void {
    // The list of the host can come before the own request has reached it
    const listed = this.members.some((x) => x.id === this.id);
    if (!this.hostId || (!listed && !this.error) || (!this.live && (this.roomLive || this.time - this.heard > 5))) {
      this.joinT -= dt;
      if (this.joinT <= 0) {
        this.joinT = 1.2;
        this.transport.send(this.hostId, { t: 'join', v: PROTOCOL, name: this.name, gear: this.gear }, true);
      }
    }
    if (this.frames.length && this.time - this.heard < 0.5) this.steady += dt;
    if (this.hostId && this.time - this.heard > (this.steady < SETTLED ? HOST_LOADS : HOST_TIMEOUT)) this.replaceHost();
    const m = this.match;
    if (use && !this.pressing) this.presses++;
    this.pressing = use;
    if (!m || this.isHost) return;
    this.play.tick(dt, this.time);
    m.clock = this.hostClock;
    this.interpolate();
    this.inT -= dt;
    const a = m.actors.get(this.id);
    if (a && this.inT <= 0) {
      this.inT = 0.033;
      const r = rowOf(a);
      this.toHost(
        {
          t: 'in',
          i: {
            p: [r[1], r[2], r[3]],
            v: [r[4], r[5], r[6]],
            y: r[7],
            x: r[8],
            f: r[9],
            s: r[10],
            w: r[11],
            h: r[13],
            use,
            n: this.presses,
            c: Math.round(this.time * 1e4) / 1e4,
          },
        },
        false
      );
    }
  }

  /** The host is gone. Everyone picks the same successor: the next in the list. */
  private replaceHost(): void {
    const old = this.hostId;
    this.members = this.members.filter((x) => x.id !== old);
    this.heard = this.time;
    const next = this.members.find((x) => !x.away);
    if (!next) {
      this.error = 'lost';
      this.onRefuse?.();
      return;
    }
    this.hostId = next.id;
    this.era++;
    if (next.id === this.id) {
      for (const m of this.members)
        if (m.id !== this.id) {
          this.guests.set(m.id, {
            ...readGear(null),
            budget: 3,
            pull: 1,
            fired: 0,
            reloadT: 0,
            lastIn: this.time,
            seen: this.time,
            awayT: 0,
            use: false,
            pressed: null,
            taps: 0,
            strikes: 0,
            orders: 6,
            ...place(),
          });
          this.transport.send(m.id, { t: 'ping', at: this.time }, true);
        }
      if (this.match) {
        this.match.clock = Math.max(this.match.clock, this.frames[this.frames.length - 1]?.c ?? 0);
        if (old) this.match.removeActor(old);
        this.match.promote();
      }
      this.roster();
      this.onHost?.();
    } else {
      // Send loadout and position to the new host
      this.joinT = 0;
      this.play.reset();
      this.frames = [];
      this.transport.send(next.id, { t: 'join', v: PROTOCOL, name: this.name, gear: this.gear }, true);
      this.onRoster?.();
    }
  }
  private drop(id: string): void {
    this.members = this.members.filter((x) => x.id !== id);
    this.guests.delete(id);
    if (this.match) {
      this.match.removeActor(id);
      this.match.balanceBots();
    }
    this.roster();
  }
  private freeName(n: string, id: string): string {
    let out = n;
    for (let i = 2; this.members.some((m) => m.id !== id && m.name === out); i++) out = `${n.slice(0, 14)} ${i}`;
    return out;
  }
}

function readGear(raw: unknown): { gear: Kit; stats: Map<WeaponId, WeaponStats> } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { guns?: unknown; shop?: unknown; night?: unknown };
  const stats = new Map<WeaponId, WeaponStats>();
  const d = defaultClasses()[0];
  const list = Array.isArray(r.guns) ? (r.guns as { id?: unknown; att?: unknown; skin?: unknown }[]) : [];
  const guns = ([d.primary, d.secondary] as const).map((fallback, i) => {
    const id = cleanGun(list[i]?.id, i ? 'secondary' : 'primary', fallback);
    const att = sanitizeAttachments(id, list[i]?.att);
    stats.set(id, computeStats(id, att));
    const skin = list[i]?.id === id ? cleanSkin(list[i]?.skin) : 0;
    return skin ? { id, att, skin } : { id, att };
  });
  const n = (r.night && typeof r.night === 'object' ? r.night : {}) as { gun?: unknown; skin?: unknown };
  const { lethal, tactical } = cleanPicks(r.night, d);
  const skin = cleanSkin(n.skin);
  const night = { gun: cleanStart(n.gun), lethal, tactical, ...(skin && { skin }) };
  return { gear: { guns, ...cleanPicks(raw, d), night, shop: cleanShop(r.shop) }, stats };
}
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
function rowOf(a: Actor): Row {
  const f =
    (a.grounded ? FLAG.grounded : 0) |
    (a.ads ? FLAG.ads : 0) |
    (a.reloading ? FLAG.reloading : 0) |
    (a.alive ? FLAG.alive : 0) |
    (a.downed ? FLAG.downed : 0) |
    (a.armLost ? FLAG.arm : 0) |
    (a.crawl ? FLAG.crawl : 0) |
    (a.shield > 0 ? FLAG.shield : 0) |
    (a.marked > 0 ? FLAG.marked : 0) |
    (a.suppressed ? FLAG.quiet : 0) |
    (a.ghost ? FLAG.ghost : 0) |
    (a.blade ? FLAG.blade : 0) |
    (a.doing ? DOING.indexOf(a.doing) * DOING_AT : 0);
  return [
    a.id,
    r3(a.x),
    r3(a.y),
    r3(a.z),
    r2(a.vx),
    r2(a.vy),
    r2(a.vz),
    r3(a.yaw),
    r3(a.pitch),
    f,
    STANCES.indexOf(a.stance),
    weaponIndex(a.weapon),
    Math.ceil(a.hp),
    r2(a.height),
    r2(a.attackT),
  ];
}
function metaOf(a: Actor): Meta {
  const m: Meta = { id: a.id, kind: a.kind, name: a.name, team: a.team, zombie: a.zombie, size: a.size, maxHp: a.maxHp };
  if (a.traits.length) m.tr = a.traits.reduce((n, t) => n | (1 << TRAITS.indexOf(t)), 0);
  if (a.boss) m.boss = a.boss;
  if (a.guard) m.guard = r2(a.guard);
  if (a.plate) m.plate = r2(a.plate);
  const sk = paintOf(a);
  if (sk) m.sk = sk;
  return m;
}
const bagOf = (m: Match, a: Actor): Bag => ({
  id: a.id,
  wares: { ...a.wares },
  guns: a.guns,
  gunWares: [...a.gunWares],
  phoenix: a.phoenix,
  calls: { ...a.calls },
  second: m.selfRevives.has(a.id),
  bow: a.bow,
  parts: a.parts,
  trials: a.trials,
});
const scoreOf = (a: Actor): Score => [
  a.id,
  a.kills,
  a.deaths,
  a.assists,
  a.score,
  a.level,
  a.points,
  a.grenades,
  a.tier,
  a.streak,
  a.tacticals,
  a.run,
  Math.ceil(a.armour),
  ...a.bank,
];
