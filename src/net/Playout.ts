import { clamp } from '../core/Rng';

const KEEP = 120;
/** Share of the packets that may come too late. The rest is worth the wait. */
const LATE = 0.05;
const LONGEST = 0.4;
/** The time shown runs this much slower at most to wait for a worse line, and this much faster when it got better. */
const WAIT = 0.08;
const HASTE = 0.02;
/** Seconds more than needed that are not worth a change. */
const SPARE = 0.02;

/**
 * Decides which moment of the other side is shown. Packets come unevenly, so the picture stays a little behind the
 * newest one: as little as the line allows, and never with a leap when a packet was quick or slow.
 */
export class Playout {
  /** Time of the other side minus ours, for the last packets. The quickest ones show the true distance. */
  private offs: number[] = [];
  private gaps: number[] = [];
  private last = -Infinity;
  private offset: number | null = null;
  private behind = 0;
  /** Moment of the other side that is shown now. */
  public at = 0;
  /** Its clock right now, as well as we know it. */
  public clock = 0;

  constructor(private least = 0) {}
  get ready(): boolean {
    return this.offset !== null;
  }
  /** Seconds between the clock and what is shown. */
  get delay(): number {
    return this.clock - this.at;
  }
  /** A packet from the moment `stamp` of the other side has come. False for one that was overtaken. */
  push(stamp: number, now: number): boolean {
    const off = stamp - now;
    // The other side started anew, or slept
    if (this.offset !== null && Math.abs(off - Math.max(...this.offs)) > 1.5) this.reset();
    this.offs.push(off);
    if (this.offs.length > KEEP) this.offs.shift();
    const fresh = stamp > this.last;
    if (fresh) {
      if (this.last > -Infinity) this.gaps.push(Math.min(LONGEST, stamp - this.last));
      if (this.gaps.length > KEEP) this.gaps.shift();
      this.last = stamp;
    }
    const best = Math.max(...this.offs);
    const nth = (l: number[]) => l.sort((a, b) => b - a)[Math.floor(l.length * LATE)] ?? 0;
    this.behind = clamp(nth(this.offs.map((o) => best - o)) + nth([...this.gaps]) + 0.004, this.least, LONGEST);
    if (this.offset === null) {
      this.clock = now + best;
      this.at = this.clock - this.behind;
    }
    this.offset = best;
    return fresh;
  }
  /** Once per picture. */
  tick(dt: number, now: number): void {
    if (this.offset === null) return;
    const to = now + this.offset;
    this.clock = follow(this.clock + dt, to, dt, 0.004);
    this.at = follow(this.at + dt, to - this.behind, dt, SPARE);
  }
  /** Starts with a time that is already known. */
  set(clock: number, now: number): void {
    this.reset();
    this.offset = clock - now;
    this.offs = [this.offset];
    this.behind = Math.max(this.least, 0.1);
    this.clock = clock;
    this.at = clock - this.behind;
  }
  reset(): void {
    this.offs = [];
    this.gaps = [];
    this.last = -Infinity;
    this.offset = null;
  }
}
function follow(v: number, to: number, dt: number, spare: number): number {
  const d = to - v;
  // The other side slept: nothing to follow. After a hold-up it may be seen for a moment, better than staying behind
  if (Math.abs(d) > 0.5) return to;
  const k = Math.abs(d) > 0.2 ? 3 : 1;
  if (d < 0) return v + Math.max(d * 4, -WAIT * k) * dt;
  return d > spare ? v + Math.min((d - spare) * 2, HASTE * k * k) * dt : v;
}
