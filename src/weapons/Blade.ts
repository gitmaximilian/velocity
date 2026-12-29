import { HEAVY_CUT, LIGHT_CUT } from '../sim/Arsenal';

/** A click that comes while the knife is still on its way counts this long. */
const WISH = 0.35;
/** How far the knife has to be up before it cuts. The cut itself takes over the rest of the movement. */
const UP = 0.4;

/**
 * When the knife cuts. It has a clock of its own: whoever puts it away after a cut can shoot, throw or reload at once, but
 * pulling it out again does not make the next cut come any sooner.
 */
export class Blade {
  private rest = 0;
  private wish: { left: number; heavy: boolean } | null = null;

  /** Call every frame, also with a gun in hand. Tells which cut begins now, or null. */
  update(dt: number, knife: boolean, raise: number, can: boolean, light: Press, heavy: Press): 'light' | 'heavy' | null {
    this.rest = Math.max(0, this.rest - dt);
    if (this.wish && (this.wish.left -= dt) <= 0) this.wish = null;
    if (!knife) {
      this.wish = null;
      return null;
    }
    if (light.now || heavy.now) this.wish = { left: WISH, heavy: !light.now };
    if (!can || this.rest > 0 || raise < UP) return null;
    const kind = light.down ? 'light' : heavy.down ? 'heavy' : this.wish ? (this.wish.heavy ? 'heavy' : 'light') : null;
    if (!kind) return null;
    this.wish = null;
    this.rest = kind === 'heavy' ? HEAVY_CUT : LIGHT_CUT;
    return kind;
  }
}
export interface Press {
  down: boolean;
  /** Went down in this frame. */
  now: boolean;
}
