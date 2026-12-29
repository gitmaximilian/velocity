import type { Vec3 } from '../core/types';
import type { Actor } from '../sim/Actor';
import type { DenyWhy, OwlEvent, OwlState, SimEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import { PARTS, PREY, complete, type Bow, type PartId, type Prey } from '../weapons/BowDefs';
import { arm } from './nightMarket';
import { payAt, USE_RANGE } from './nightRules';

/** So many make an owl full. */
export const FULL = 8;
/** Seconds in which everything stands still, and rounds from one ring to the next. */
export const STILL = 4;
export const BELL_REST = 2;
const BELL_COST = 1000;

/** What one counts as for an owl. Plain ones only fill it, the others decide what comes out. */
export function preyOf(v: Actor): Prey | null {
  if (v.traits.length) return 'elite';
  if (v.zombie === 'brute' || v.zombie === 'shield' || v.zombie === 'boss') return 'heavy';
  return v.zombie === 'walker' || v.zombie === 'spitter' ? null : 'fast';
}
/** The kind it had most of. Even numbers go to the rarer one, and only plain ones make what fast ones make. */
export function mostOf(fed: readonly number[]): Prey {
  let best = 0;
  fed.forEach((n, i) => {
    if (n > 0 && n >= fed[best]) best = i;
  });
  return PREY[best];
}
export const bellCost = (m: Match): number =>
  Math.round((BELL_COST * payAt(m.state.shift ?? 0) * (1 - (m.state.terms?.cheaper ?? 0))) / 50) * 50;
/** Round from which it may ring again, or 0 when it may now. */
export function bellRests(m: Match): number {
  const b = m.state.bell;
  const next = b?.round ? b.round + BELL_REST : 0;
  return next > m.state.round ? next : 0;
}
/** The pellet in front of this owl is there and somebody may still take it. */
export const lies = (o: OwlState | undefined, id: string): PartId | null => (o?.part && !o.by?.includes(id) ? o.part : null);
/** The bow somebody would have after a visit to the stand. */
export const strung = (a: Actor): Partial<Bow> => ({ ...a.bow, ...a.parts });
export const hasBow = (a: Actor): boolean => a.guns.some((g) => g.id === 'nocturne');

const near = (a: Actor, p: Vec3, r = USE_RANGE): boolean => Math.hypot(a.x - p[0], a.z - p[2]) < r && Math.abs(a.y - p[1]) < 2;
/** What the use key means here on a map with owls. The display asks the same, so both always agree. */
export function owlSpot(m: Match, a: Actor): { what: 'pellet'; n: number; part: PartId } | { what: 'stand' } | { what: 'bell' } | null {
  const { owls = [], bowStand, bell } = m.world.def;
  for (let n = 0; n < owls.length; n++) {
    const part = lies(m.state.owls?.[n], a.id);
    if (part && near(a, owls[n].at)) return { what: 'pellet', n, part };
  }
  if (bowStand && near(a, bowStand.p)) return { what: 'stand' };
  if (bell && near(a, bell.from)) return { what: 'bell' };
  return null;
}

/** Owls, the stand of the bow and the big bell. All of it stands in `ModeState` and on the players, so any machine can go on. */
export class NightOwls {
  private tell(m: Match, e: OwlEvent): void {
    m.emit({ t: 'owl', ...e } as SimEvent);
  }
  start(m: Match): void {
    const { owls, bell } = m.world.def;
    if (owls?.length) m.state.owls = owls.map(() => ({ k: 0, fed: [0, 0, 0], n: 0 }));
    if (bell) m.state.bell = { round: 0, t: 0 };
    for (const a of m.people()) {
      a.bow = null;
      a.parts = {};
    }
  }
  /** Whoever dies inside of a circle is gone. */
  feed(m: Match, v: Actor): void {
    const y = m.horde.floorOf(v);
    const n = (m.world.def.owls ?? []).findIndex((o) => Math.hypot(v.x - o.at[0], v.z - o.at[2]) < o.r && Math.abs(y - o.at[1]) < 3.5);
    const o = m.state.owls?.[n];
    // While its last pellet waits for the first one to take it, it is not hungry
    if (!o || (o.part && !o.by?.length)) return;
    const prey = preyOf(v);
    o.k++;
    if (prey) o.fed[PREY.indexOf(prey)]++;
    this.tell(m, { k: 'eat', n, z: v.id, p: [v.x, v.y, v.z], prey });
    if (o.k < FULL) return;
    o.part = PARTS[m.world.def.owls![n].id][mostOf(o.fed)];
    o.by = [];
    o.k = 0;
    o.fed = [0, 0, 0];
    o.n++;
    this.tell(m, { k: 'full', n, part: o.part });
  }
  /** The use key. True when there was something here. */
  use(m: Match, a: Actor, held: number): boolean {
    const at = owlSpot(m, a);
    if (!at) return false;
    // One press, one thing
    if (held > 0) return true;
    if (at.what === 'pellet') this.take(m, a, at.n, at.part);
    else if (at.what === 'stand') this.string(m, a);
    else this.ring(m, a);
    return true;
  }
  private deny(m: Match, a: Actor, why: DenyWhy): void {
    m.emit({ t: 'deny', id: a.id, why });
  }
  private take(m: Match, a: Actor, n: number, part: PartId): void {
    const o = m.state.owls![n];
    a.parts = { ...a.parts, [m.world.def.owls![n].id]: part };
    a.rev++;
    o.by = [...(o.by ?? []), a.id];
    this.tell(m, { k: 'take', n, by: a.id, part });
    this.tidy(m, o);
  }
  /** Everybody has one: nothing lies there any more. */
  private tidy(m: Match, o: OwlState): void {
    if (o.part && o.by?.length && m.people().every((p) => o.by!.includes(p.id))) {
      delete o.part;
      delete o.by;
    }
  }
  private string(m: Match, a: Actor): void {
    const bow = strung(a);
    const fresh = !hasBow(a);
    if (!complete(bow)) return this.deny(m, a, 'parts');
    if (!fresh && !Object.keys(a.parts).length) return this.deny(m, a, 'owned');
    a.bow = bow;
    a.parts = {};
    a.rev++;
    if (fresh) arm(m, a, 'nocturne');
    this.tell(m, { k: 'string', by: a.id, fresh });
  }
  private ring(m: Match, a: Actor): void {
    const s = m.state;
    if (s.phase !== 'live' || !s.left) return this.deny(m, a, 'busy');
    if (bellRests(m)) return this.deny(m, a, 'early');
    const cost = bellCost(m);
    if (a.points < cost) return this.deny(m, a, 'points');
    a.points -= cost;
    s.bell = { round: s.round, t: STILL };
    this.tell(m, { k: 'bell', by: a.id, s: STILL });
  }
  update(m: Match, dt: number): void {
    const { bell, owls } = m.state;
    if (bell && bell.t > 0) bell.t = Math.max(0, bell.t - dt);
    // Somebody left who had not taken one
    if (owls) for (const o of owls) this.tidy(m, o);
  }
}
