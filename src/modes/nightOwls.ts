import type { Vec3 } from '../core/types';
import type { Actor } from '../sim/Actor';
import type { DenyWhy, OwlEvent, OwlState, SimEvent } from '../sim/events';
import type { Match } from '../sim/Match';
import { CHIME, complete, FEATHERS, PARTS, plumed, PREY, TRIAL, type Bow, type Feather, type PartId, type Prey } from '../weapons/BowDefs';
import { arm } from './nightMarket';
import { payAt, USE_RANGE } from './nightRules';

/** So many make an owl full. */
export const FULL = 8;
/** Seconds in which everything stands still, and rounds from one ring to the next. */
export const STILL = 4;
export const BELL_REST = 2;
const BELL_COST = 1000;
/** Seconds of the thirteenth hour: every point counts twice. */
export const LATE = 45;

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

/** Everything is there for a bow with all feathers. */
export const ripe = (a: Actor): boolean => hasBow(a) && !!a.bow && !a.bow.full && plumed(a.trials);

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
    const { owls, bell, chimes } = m.world.def;
    if (owls?.length) m.state.owls = owls.map(() => ({ k: 0, fed: [0, 0, 0], n: 0 }));
    if (bell) m.state.bell = { round: 0, t: 0 };
    if (chimes) m.state.chimes = chimes.map(() => 0);
    for (const a of m.people()) {
      a.bow = null;
      a.parts = {};
      a.trials = [0, 0, 0];
    }
  }
  /** One step further with a feather. Only a bow that has not got them all yet asks for it. */
  private step(m: Match, a: Actor, f: Feather): void {
    const i = FEATHERS.indexOf(f);
    if (!hasBow(a) || !a.bow || a.bow.full || a.trials[i] >= TRIAL[f]) return;
    a.trials = a.trials.map((n, k) => (k === i ? n + 1 : n)) as Actor['trials'];
    a.rev++;
    if (a.trials[i] >= TRIAL[f]) this.tell(m, { k: 'feather', by: a.id, f });
  }
  /** An arrow took somebody. Whoever let it go has to be off the ground. */
  shot(m: Match, k: Actor): void {
    if (!k.grounded) this.step(m, k, 'air');
  }
  sweep(m: Match, id: string): void {
    const a = m.actors.get(id);
    if (a) this.step(m, a, 'sweep');
  }
  /** All of them at once are a feather for everybody who carries a bow, whoever rang which. */
  chime(m: Match, n: number, by: string): void {
    const all = m.state.chimes;
    if (all?.[n] === undefined) return;
    all[n] = CHIME.time;
    this.tell(m, { k: 'chime', n, by });
    if (!all.every((t) => t > 0)) return;
    m.state.chimes = all.map(() => 0);
    for (const a of m.people()) this.step(m, a, 'chimes');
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
    const full = ripe(a);
    if (!complete(bow)) return this.deny(m, a, 'parts');
    if (!fresh && !full && !Object.keys(a.parts).length) return this.deny(m, a, 'owned');
    a.bow = full ? { ...bow, full } : bow;
    a.parts = {};
    a.rev++;
    if (fresh) arm(m, a, 'nocturne');
    this.tell(m, { k: 'string', by: a.id, fresh, ...(full ? { full } : {}) });
    if (full) this.strike(m, a);
  }
  /** Once a night. It costs nothing, and the bell may ring as usual afterwards. */
  private strike(m: Match, a: Actor): void {
    const { bell, effects } = m.state;
    if (!bell || bell.struck) return;
    bell.struck = true;
    bell.late = LATE;
    bell.t = STILL;
    if (effects) effects.double = Math.max(effects.double, LATE);
    this.tell(m, { k: 'thirteen', by: a.id, s: LATE });
  }
  private ring(m: Match, a: Actor): void {
    const s = m.state;
    if (s.phase !== 'live' || !s.left) return this.deny(m, a, 'busy');
    if (bellRests(m)) return this.deny(m, a, 'early');
    const cost = bellCost(m);
    if (a.points < cost) return this.deny(m, a, 'points');
    a.points -= cost;
    s.bell = { ...s.bell, round: s.round, t: STILL };
    this.tell(m, { k: 'bell', by: a.id, s: STILL });
  }
  update(m: Match, dt: number): void {
    const { bell, owls, chimes } = m.state;
    if (bell && bell.t > 0) bell.t = Math.max(0, bell.t - dt);
    if (bell?.late) bell.late = Math.max(0, bell.late - dt);
    chimes?.forEach((t, i) => (chimes[i] = Math.max(0, t - dt)));
    // Somebody left who had not taken one
    if (owls) for (const o of owls) this.tidy(m, o);
  }
}
