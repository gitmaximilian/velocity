/**
 * Short lines for the first nights. Each one comes once per player ever, never two at a time and never in the middle of a fight.
 * Only plain rules, so they can be tested without a screen. What the lines say is in the texts, when they fit in `NightDesk`.
 */
/** The first one that fits is shown first. */
export const HINTS = ['mate', 'boss', 'market', 'box', 'boards', 'job'] as const;
export type HintId = (typeof HINTS)[number];

/** Seconds a line stays, seconds it stays at least when its moment is over, and seconds of rest before the next one. */
export const HINT_TIME = 7;
export const HINT_LEAST = 2.5;
export const HINT_REST = 5;

export class Hints {
  /** What is on the screen. */
  public now: HintId | null = null;
  private t = 0;
  private rest = 0;

  constructor(
    private seen: Set<HintId>,
    private keep: (seen: ReadonlySet<HintId>) => void,
    /** For people who know all of this. */
    private off = false
  ) {}

  /** `due`: whose moment it is. `fight`: no time to read. */
  step(dt: number, due: ReadonlySet<HintId>, fight: boolean): HintId | null {
    if (this.off) return null;
    if (this.now) {
      this.t += dt;
      if (fight || this.t >= HINT_TIME || (this.t >= HINT_LEAST && !due.has(this.now))) this.hide();
      return this.now;
    }
    this.rest -= dt;
    if (fight || this.rest > 0) return null;
    const next = HINTS.find((id) => due.has(id) && !this.seen.has(id));
    if (!next) return null;
    this.now = next;
    this.t = 0;
    this.note(next);
    return next;
  }
  /** Whoever has done it needs no line about it, now or later. */
  learn(id: HintId): void {
    if (this.now === id) this.hide();
    if (!this.off) this.note(id);
  }
  private hide(): void {
    this.now = null;
    this.rest = HINT_REST;
  }
  private note(id: HintId): void {
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.keep(this.seen);
  }
}
