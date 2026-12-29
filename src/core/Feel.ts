/** What makes a hit feel like one: pure rules, so that they can be tested. */

/** Steps of the minor scale of five notes everything in the game is tuned to. */
const STEPS = [0, 3, 5, 7, 10, 12, 15, 17];
/** Playback rate of the note for the n-th kill in a row. It climbs, then stays at the top. */
export const chainRate = (n: number): number => 2 ** (STEPS[Math.min(STEPS.length, Math.max(1, n)) - 1] / 12);

/** A picture that stands still for a moment gives weight. In the middle of a horde it would only look like a hitch. */
export class Stop {
  private left = 0;
  private rest = 0;
  /** `big` ones always count, the others only after a pause. */
  add(sec: number, big = false): void {
    if (this.rest > 0 && !big) return;
    this.left = Math.max(this.left, sec);
    this.rest = 0.7;
  }
  /** True while it lasts. */
  tick(dt: number): boolean {
    this.rest -= dt;
    if (this.left <= 0) return false;
    this.left -= dt;
    return true;
  }
}

/** The last rounds of a magazine: 0 for none of them, then rising to 1 for the very last. */
export function lastRounds(mag: number, cap: number): number {
  const n = Math.min(6, Math.floor(cap * 0.25));
  return cap < 8 || mag >= n ? 0 : 1 - mag / n;
}

/** Many pellets in one body are one hit to the ear. */
export class Once {
  private at = new Map<string, number>();
  constructor(private gap: number) {}
  ok(key: string, now: number): boolean {
    if (now - (this.at.get(key) ?? -1e9) < this.gap) return false;
    this.at.set(key, now);
    return true;
  }
}

/** Jumps that keep their speed, one right after the other. Standing still, stumbling or waiting begins anew. */
export class Hops {
  private last = -9;
  private n = 0;
  /** Which one of the series this jump is, 0 for one that does not count. */
  jump(now: number, kmh: number): number {
    this.n = kmh > 32 && now - this.last < 1.1 ? this.n + 1 : 0;
    this.last = now;
    return this.n;
  }
}

/** The same thing bought again and again climbs like kills do. */
export class Spree {
  private last = -9;
  private n = 0;
  buy(now: number): number {
    this.n = now - this.last < 1.2 ? this.n + 1 : 1;
    this.last = now;
    return this.n;
  }
}
