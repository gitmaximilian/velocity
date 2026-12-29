import { clamp } from '../core/Rng';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import type { Weaponry } from './Mode';
import { FULL, hasBow } from './nightOwls';
import {
  EXTRACT_TIME,
  CHARGE_RANGE,
  chargeNeed,
  contractFor,
  fuseTime,
  holdTime,
  JOB_RANGE,
  jobPay,
  jobsOf,
  SHIFT,
  type Job,
} from './nightRules';

/** What the jobs need from the rounds. */
export interface Rounds {
  /** Is a boss of this round alive or still to come? */
  bossAround(m: Match): boolean;
  /** Sends one more, right now. */
  callBoss(): void;
  /** Sends a few more for whoever holds a place. */
  lure(m: Match, dt: number): void;
  /** Health the boss has left, 0..1, or null without one. */
  bossLeft(m: Match): number | null;
}
const people = (m: Match): Actor[] => m.people();
export const everybody = (m: Match, n: number): void => {
  for (const a of people(m)) a.points += n;
};

/** Jobs of a shift: one after the other, then the boss, then the light that takes everybody out. */
export class NightJobs {
  private list: Job[] = [];
  /** Seconds held, or kills made, for the job at hand. */
  private done = 0;

  constructor(private rounds: Rounds) {}

  private shiftOf(m: Match): number {
    return m.state.shift ?? 0;
  }
  private plan(m: Match): Job[] {
    const { zones, owls, bowStand } = m.world.def;
    return jobsOf(m.cfg.seed, this.shiftOf(m), zones.length, bowStand ? owls?.length : 0);
  }
  /** A new shift begins. */
  start(m: Match, step = 0): void {
    this.list = this.plan(m);
    m.state.quest = { step: clamp(step, 0, this.list.length - 1), total: this.list.length, key: 'fuse', k: 0 };
    this.set(m);
  }
  /** Takes over what another machine began. */
  resume(m: Match): void {
    const q = m.state.quest;
    if (!q) return this.start(m);
    this.list = this.plan(m);
    this.done = q.k * this.need(m, q.key);
  }
  private need(m: Match, key: string): number {
    const s = this.shiftOf(m);
    return key === 'hold' ? holdTime(s) : key === 'charge' ? chargeNeed(s, people(m).length) : key === 'extract' ? EXTRACT_TIME : 1;
  }
  private set(m: Match): void {
    const q = m.state.quest!;
    const job = this.list[q.step];
    this.done = q.k = 0;
    q.key = job?.key ?? 'done';
    q.at = undefined;
    if (!job) return;
    if (job.key === 'boss') {
      if (this.due(m)) {
        if (!this.rounds.bossAround(m)) this.rounds.callBoss();
        m.emit({ t: 'banner', key: 'boss' });
      }
    } else if (job.key === 'extract') {
      const p = m.world.def.playerSpawns[0];
      q.at = [p.x, p.y, p.z];
      m.emit({ t: 'banner', key: 'extract' });
    } else if (job.key === 'owl') q.at = [...m.world.def.owls![job.zone].at];
    else if (job.key === 'bow') q.at = [...m.world.def.bowStand!.p];
    else {
      const z = m.world.def.zones[job.zone];
      q.at = [z.x, z.y, z.z];
    }
  }
  /** The first boss comes when it is called. Later ones only from the last round of their shift on, or shifts would pay for nothing. */
  private due(m: Match): boolean {
    const s = this.shiftOf(m);
    return !s || m.state.round >= SHIFT * (s + 1);
  }
  next(m: Match): void {
    const q = m.state.quest!;
    q.step++;
    everybody(m, jobPay(this.shiftOf(m)));
    m.emit({ t: 'banner', key: 'quest_done', n: q.step });
    this.set(m);
  }
  /** The light still waits, and nobody stands in it: whoever starts the next round now has decided to stay. */
  waiting(m: Match): boolean {
    return m.state.quest?.key === 'extract' && this.done <= 0;
  }
  /** Somebody stands in the light. The next round has to wait. */
  leaving(m: Match): boolean {
    return m.state.quest?.key === 'extract' && this.done > 0;
  }
  stay(m: Match): void {
    m.state.shift = this.shiftOf(m) + 1;
    m.emit({ t: 'banner', key: 'stay', n: m.state.shift });
    this.start(m);
  }

  onBossDown(m: Match): void {
    if (m.state.quest?.key === 'boss' && this.due(m)) this.next(m);
  }
  onKill(m: Match, v: Actor): void {
    const q = m.state.quest!;
    if (q.key !== 'charge' || !q.at || Math.hypot(v.x - q.at[0], v.z - q.at[2]) > CHARGE_RANGE || Math.abs(v.y - q.at[1]) > 3) return;
    q.k = Math.min(1, ++this.done / this.need(m, 'charge'));
    if (q.k >= 1) this.next(m);
  }
  /** The use key next to a fuse. True when there is one. */
  use(m: Match, a: Actor, held: number): boolean {
    const q = m.state.quest!;
    if (q.key !== 'fuse' || !q.at || Math.hypot(a.x - q.at[0], a.z - q.at[2]) > 2.4 || Math.abs(a.y - q.at[1]) > 2) return false;
    q.k = clamp(held / fuseTime(this.shiftOf(m)), 0, 1);
    if (q.k >= 1) {
      this.next(m);
      m.useHeld.set(a.id, -99);
    }
    return true;
  }
  /** Returns true when everybody is out. */
  tick(m: Match, dt: number): boolean {
    const q = m.state.quest!;
    if (q.key === 'boss') {
      // The bar shows the health the boss has left
      q.k = 1 - (this.rounds.bossLeft(m) ?? 1);
      if (this.due(m) && !this.rounds.bossAround(m)) this.rounds.callBoss();
      return false;
    }
    if (q.key === 'owl') {
      // Fed at any time it counts, as soon as somebody has what it coughed up
      const o = m.state.owls?.[this.list[q.step].zone];
      q.k = o?.part && !o.by?.length ? 1 : (o?.k ?? 0) / FULL;
      if (!o || (o.n > 0 && q.k < 1)) this.next(m);
      return false;
    }
    if (q.key === 'bow') {
      if (people(m).some(hasBow)) this.next(m);
      return false;
    }
    if (!q.at || (q.key !== 'hold' && q.key !== 'extract')) return false;
    const at = q.at;
    const all = people(m).filter((a) => a.mobile);
    const inside = all.filter((a) => Math.hypot(a.x - at[0], a.z - at[2]) < JOB_RANGE && Math.abs(a.y - at[1]) < 2.4).length;
    const need = this.need(m, q.key);
    const on = q.key === 'hold' ? inside > 0 : all.length > 0 && inside === all.length;
    this.done = on ? this.done + dt : Math.max(0, this.done - dt * (q.key === 'hold' ? 0.6 : 1));
    if (on) this.rounds.lure(m, dt);
    q.k = Math.min(1, this.done / need);
    if (q.k < 1) return false;
    if (q.key === 'hold') {
      this.next(m);
      return false;
    }
    q.key = 'done';
    // The light that takes them out leaves nothing of the night behind
    m.emit({ t: 'boom', id: 0, p: at, r: 30, kind: 'nuke' });
    for (const b of [...m.horde.brains.values()]) m.kill(b.a, null, 'blast', false, [0, 1, 0]);
    return true;
  }
}

/** The extra job of one round. Everything it needs to know stands in `state.contract`, so any machine can go on with it. */
export class NightContract {
  /** One more after the first is only for those who paid for it in the workshop. */
  private again = false;

  offer(m: Match, count: number): void {
    const s = m.state;
    this.again = !!s.terms?.second;
    this.draw(m, count);
  }
  private draw(m: Match, count: number): void {
    const s = m.state;
    const luck = Math.max(0, s.terms?.luck ?? 0, ...people(m).map((a) => a.wares.perk_luck ?? 0));
    s.contract = contractFor(s.round, s.shift ?? 0, people(m).length, count, m.world.def.zones.length, m.rng, luck);
    if (s.contract) m.emit({ t: 'banner', key: 'contract', name: s.contract.key, n: s.contract.need });
  }
  private get(m: Match): NonNullable<Match['state']['contract']> | null {
    const c = m.state.contract;
    return c && !c.done && !c.failed ? c : null;
  }
  private count(m: Match, to: number): void {
    const c = this.get(m)!;
    c.k = Math.min(c.need, to);
    if (c.k >= c.need) this.win(m);
  }
  private win(m: Match): void {
    const c = this.get(m)!;
    c.done = true;
    everybody(m, c.prize);
    m.emit({ t: 'banner', key: 'contract_done', n: c.prize });
    if (this.again && m.state.left && m.state.left > 8) {
      this.again = false;
      this.draw(m, m.state.left);
    }
  }
  private lose(m: Match): void {
    this.get(m)!.failed = true;
    m.emit({ t: 'banner', key: 'contract_failed' });
  }
  onHurt(m: Match): void {
    if (this.get(m)?.key === 'untouched') this.lose(m);
  }
  onKill(m: Match, k: Actor, head: boolean, w: Weaponry, chain: number): void {
    const c = this.get(m);
    if (!c) return;
    const hand = w !== 'sentry' && w !== 'wingman' && w !== 'gunship' && w !== 'airstrike';
    if (c.key === 'chain') {
      if (chain + 1 > c.k) this.count(m, chain + 1);
      return;
    }
    const z = c.key === 'zone' ? m.world.def.zones[c.zone ?? 0] : null;
    const ok =
      c.key === 'heads'
        ? head
        : c.key === 'air'
          ? hand && !k.grounded
          : c.key === 'slide'
            ? hand && k.stance === 'slide'
            : c.key === 'knife'
              ? w === 'melee'
              : !!z && Math.hypot(k.x - z.x, k.z - z.z) < z.r + 0.5 && Math.abs(k.y - z.y) < 3;
    if (ok) this.count(m, c.k + 1);
  }
  tick(m: Match, dt: number): void {
    const c = this.get(m);
    if (c?.key !== 'fast') return;
    c.k = Math.round((c.k + dt) * 1000) / 1000;
    if (c.k >= c.need) this.lose(m);
  }
  /** The last one of the round fell. */
  end(m: Match): void {
    const c = this.get(m);
    if (!c) return;
    if (c.key === 'fast' || c.key === 'untouched') {
      if (c.key === 'untouched') c.k = 1;
      this.win(m);
    } else this.lose(m);
  }
}
