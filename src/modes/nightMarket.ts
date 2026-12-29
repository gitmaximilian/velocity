import type { StreakId, WeaponId } from '../core/types';
import type { Actor } from '../sim/Actor';
import { FOREVER } from '../sim/Arsenal';
import type { DenyWhy } from '../sim/events';
import type { Match } from '../sim/Match';
import { isMagic, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { goodOf, goodPrice, gunPrice, type Good, type GoodId, type WareId, type Wares } from './goods';
import { grenadeCap, tierOf } from './nightPerks';
import { choiceOf } from './nightTrophies';
import { MARKET_RANGE } from './nightRules';
import { armourAt, fit, sentryPower } from './nightWorks';

export interface Quote {
  price: number;
  /** What this player, the gun in the hands or the team has already. */
  level: number;
  /** Why it cannot be bought right now, or null. */
  why: DenyWhy | null;
}
/** Sentries that stand at once. Every further one makes all of them stronger. */
export const SENTRIES = 4;
export const MINES = 3;
/** What ammunition for a wonder gun costs, next to that of any other of the same tier. */
export const WONDER_REFILL = 4;
const MINE_CAP = 12;
const CALL_CAP = 5;
const PHOENIX_CAP = 3;

/** `gun_argon` is an argon. Wonder guns and the bow are not for sale. */
export function gunOf(ware: string): WeaponId | null {
  const id = ware.startsWith('gun_') ? ware.slice(4) : '';
  return Object.hasOwn(WEAPON_DEFS, id) && !isMagic(id) ? (id as WeaponId) : null;
}
export function levelOf(m: Match, a: Actor, g: Good): number {
  if (g.id === 'refill') return tierOf(a);
  return (g.gun ? a.gunWares.get(a.weapon)?.[g.id] : g.team ? m.state.team?.[g.id] : a.wares[g.id]) ?? 0;
}
/** The market is open everywhere during the break, and near a machine at any time. */
export function open(m: Match, a: Actor): boolean {
  return (
    !!m.state.market || m.world.def.zombieStations.some((s) => Math.hypot(a.x - s.x, a.z - s.z) < MARKET_RANGE && Math.abs(a.y - s.y) < 2)
  );
}
/** Price, level and whether it can be had. The same answer on every machine, so the display can ask as well. */
export function quote(m: Match, a: Actor, ware: WareId): Quote {
  const off = 1 - (m.state.terms?.cheaper ?? 0);
  const gun = gunOf(ware);
  const g = gun ? undefined : goodOf(ware as GoodId);
  const level = g ? levelOf(m, a, g) : 0;
  // Few rounds, and dear ones
  const dear = g?.id === 'refill' && isMagic(a.weapon) ? WONDER_REFILL : 1;
  const price = Math.round((gun ? gunPrice(gun) : g ? goodPrice(g, level) * dear : 0) * off);
  const no = (why: DenyWhy | null): Quote => ({ price, level, why });
  if (!gun && !g) return no('place');
  if (!a.mobile || m.state.phase !== 'live' || m.over) return no('busy');
  if (gun && a.guns.some((x) => x.id === gun)) return no('owned');
  // Not for sale: a boss has to fall for it, then it can be taken anywhere
  if (g?.shelf === 'trophies') return no(level ? 'max' : choiceOf(m, a).includes(g.id) ? null : 'place');
  if (g) {
    if (g.from && m.state.round < g.from) return no('early');
    if (g.max && level >= g.max) return no('max');
    if (full(m, a, g.id)) return no(g.id === 'gates' ? 'owned' : 'max');
    if ((g.id === 'fence' || g.id === 'mender') && !m.world.barricades.length) return no('place');
  }
  if (!open(m, a)) return no('place');
  return no(a.points < price ? 'points' : null);
}
function full(m: Match, a: Actor, id: GoodId): boolean {
  if (id === 'gates') return m.world.gates.every((x) => x.open);
  if (id === 'armour') return a.armour >= armourAt(m.state.round) * 0.95;
  if (id === 'grenades') return a.grenades >= grenadeCap(a) && a.tacticals >= 2;
  if (id === 'phoenix') return a.phoenix >= PHOENIX_CAP;
  if (id === 'mines') return m.arsenal.units.filter((u) => u.kind === 'mine' && u.by === a.id).length > MINE_CAP - MINES;
  if (id.startsWith('call_')) return (a.calls[id.slice(5) as StreakId] ?? 0) >= CALL_CAP;
  return false;
}

/** Checks everything and sells. Only the machine that decides calls it. */
export function sell(m: Match, a: Actor, ware: WareId): boolean {
  const q = quote(m, a, ware);
  const deny = (why: DenyWhy): false => {
    m.emit({ t: 'deny', id: a.id, why });
    return false;
  };
  if (q.why) return deny(q.why);
  if (!give(m, a, ware, q.price)) return deny('place');
  a.points -= q.price;
  return true;
}

/** Hands over one level of something, whoever pays for it. False when there is no room for it here. */
export function give(m: Match, a: Actor, ware: WareId, cost = 0): boolean {
  const gun = gunOf(ware);
  if (gun) {
    arm(m, a, gun, undefined, cost);
    m.emit({ t: 'ware', id: a.id, ware, level: 1, cost });
    return true;
  }
  const g = goodOf(ware as GoodId);
  if (!g) return false;
  const level = levelOf(m, a, g) + 1;
  // Things that need a place come first: without one nothing is sold
  if (g.id === 'mines' && !m.arsenal.lay(a, MINES)) return false;
  if (g.id === 'sentry') {
    if (m.arsenal.fixed.length < SENTRIES && !m.arsenal.station(a, sentryPower(level))) return false;
    for (const u of m.arsenal.fixed) u.power = sentryPower(level);
  }
  if (g.gun) {
    const w = shelf(a, a.weapon);
    if (g.id !== 'refill') w[g.id] = level;
    // Its price follows the tier
    w.refill = w.overclock ?? 0;
  } else if (g.team) m.state.team = { ...m.state.team, [g.id]: level };
  else a.wares[g.id] = level;

  if (g.id === 'overclock') {
    a.tier = level;
    m.emit({ t: 'grant', id: a.id, what: 'overclock', tier: level, cost });
  } else if (g.id === 'refill') m.emit({ t: 'grant', id: a.id, what: 'ammo', cost });
  else if (g.id === 'phoenix') a.phoenix++;
  else if (g.id === 'armour') a.armour = armourAt(m.state.round);
  else if (g.id === 'grenades') {
    a.grenades = grenadeCap(a);
    a.tacticals = 2;
  } else if (g.id === 'gates') {
    for (const x of m.world.gates) if (!x.open) m.openGate(x.def.id, a.id);
  } else if (g.id.startsWith('call_')) {
    const k = g.id.slice(5) as StreakId;
    a.calls[k] = (a.calls[k] ?? 0) + 1;
  }
  const machine = PERK_MACHINES.find((p) => p === g.id);
  if (machine) m.emit({ t: 'grant', id: a.id, what: machine, cost });
  fit(a);
  m.emit({ t: 'ware', id: a.id, ware, level: g.id === 'refill' ? level - 1 : level, cost });
  return true;
}
/** What the workshop puts into somebody's hands before the first round. */
export interface HeadStart {
  points?: number;
  wares?: Partial<Record<GoodId, number>>;
  /** Tier of both guns. */
  tier?: number;
  cheaper?: number;
  rest?: number;
  luck?: number;
  /** After the first contract of a round comes another one. */
  second?: boolean;
}
/** Call it after `begin` and before the first round, for a new run only. What counts for the whole room is up to the host. */
export function headStart(m: Match, a: Actor, h: HeadStart): void {
  a.points += h.points ?? 0;
  for (const [id, n] of Object.entries(h.wares ?? {})) for (let i = 0; i < Math.min(5, n); i++) give(m, a, id as GoodId);
  for (const g of a.guns) {
    const w = shelf(a, g.id);
    w.overclock = w.refill = Math.min(3, h.tier ?? 0);
  }
  a.tier = tierOf(a);
  if (h.tier) m.emit({ t: 'grant', id: a.id, what: 'overclock', tier: a.tier, cost: 0 });
  m.state.terms = { cheaper: Math.min(0.5, h.cheaper ?? 0), rest: h.rest ?? 0, luck: h.luck ?? 0, second: !!h.second };
  a.rev++;
}
const PERK_MACHINES = ['perk_plates', 'perk_hands', 'perk_tempo', 'perk_run'] as const;

function shelf(a: Actor, gun: WeaponId): Wares {
  let w = a.gunWares.get(gun);
  if (!w) a.gunWares.set(gun, (w = {}));
  return w;
}
/**
 * A new gun takes the empty hand, with two of them the place of the one that is held. It starts with half the tiers of the one that goes, or with its own
 * if it had more of them once: otherwise nobody would ever change guns again after round 10.
 */
export function arm(m: Match, a: Actor, id: WeaponId, skin?: number, cost = 0): void {
  const old = tierOf(a);
  const held = a.guns.findIndex((g) => g.id === a.weapon);
  const i = a.guns.length < 2 ? a.guns.length : Math.max(0, held);
  a.guns[i] = skin === undefined ? { id } : { id, skin };
  const w = shelf(a, id);
  w.overclock = Math.max(w.overclock ?? 0, Math.floor(old / 2));
  w.refill = w.overclock;
  a.weapon = id;
  a.tier = w.overclock;
  a.rev++;
  m.emit({ t: 'grant', id: a.id, what: 'weapon', weapon: id, ...(skin === undefined ? {} : { skin }), tier: a.tier, cost });
}

/** Going down costs one level of every perk, unless a self-revive was there. */
export function stumble(a: Actor): void {
  for (const id of Object.keys(a.wares) as GoodId[]) if (id.startsWith('perk_')) keep(a.wares, id, (a.wares[id] ?? 0) - 1);
  a.armour = 0;
  fit(a);
}
/**
 * Dead for good, and back with the next round: training stays, the guns come back with half of their tiers and all of
 * their special rounds, and half of the perk levels is left, rounded up. What was carried is gone.
 */
export function fade(a: Actor): void {
  // One level went when this player fell down, so this is half of what is left
  for (const id of Object.keys(a.wares) as GoodId[]) if (id.startsWith('perk_')) keep(a.wares, id, Math.ceil((a.wares[id] ?? 0) / 2));
  for (const w of a.gunWares.values()) {
    w.overclock = Math.ceil((w.overclock ?? 0) / 2);
    w.refill = w.overclock;
  }
  a.armour = 0;
  a.phoenix = 0;
  a.calls = {};
  a.tier = tierOf(a);
  fit(a);
}
function keep(w: Wares, id: GoodId, n: number): void {
  if (n > 0) w[id] = n;
  else delete w[id];
}
/** Whoever paid for a sentry may be gone, the sentry stays. */
export function adopt(m: Match): void {
  const heir = m.people()[0];
  if (heir) for (const u of m.arsenal.units) if (u.t > FOREVER / 2 && !m.actors.has(u.by)) u.by = heir.id;
}
