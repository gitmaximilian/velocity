import type { Action } from '../core/InputManager';
import type { Stance } from '../core/types';
import type { Key } from '../i18n';
import { COURSE } from '../maps/mapAcademy';

export interface TutorialState {
  x: number;
  y: number;
  z: number;
  stance: Stance;
  turned: number;
  hits: number;
  reloaded: boolean;
  slot: number;
  /** Distance of an explosion to the circle, if there was one. */
  boom: number | null;
  evaded: boolean;
  /** Jumps out of a slide, wall kicks and hops in a row, counted by the player body. */
  slideHops: number;
  kicks: number;
  chain: number;
  kmh: number;
}
interface Step {
  tip: Key;
  keys: Action[];
  /** Beacon position along the course. */
  at?: number;
  done: (s: TutorialState, t: TutorialState) => boolean;
}
/** Sprinting ends at 30 km/h and a slide at 48: only strafing in the air gets there. */
const HOP_GOAL = 36;
const STEPS: Step[] = [
  { tip: 'tut_look', keys: [], done: (s) => s.turned > 1.6 },
  { tip: 'tut_move', keys: ['forward', 'left', 'back', 'right'], at: COURSE.gate, done: (s) => s.x > COURSE.gate },
  { tip: 'tut_sprint', keys: ['sprint'], at: COURSE.sprint, done: (s) => s.x > COURSE.sprint },
  { tip: 'tut_slide', keys: ['sprint', 'slide'], at: COURSE.bar + 1.5, done: (s) => s.x > COURSE.bar + 1 },
  { tip: 'tut_jump', keys: ['jump'], at: COURSE.gap + 1, done: (s) => s.x > COURSE.gap && s.y > -0.3 },
  { tip: 'tut_wall', keys: ['sprint', 'jump'], at: COURSE.wall, done: (s) => s.x > COURSE.wall && s.y > -0.3 },
  { tip: 'tut_vault', keys: ['jump'], at: COURSE.block + 1, done: (s) => s.x > COURSE.block },
  { tip: 'tut_slidehop', keys: ['slide', 'jump'], at: COURSE.hop + 1, done: (s, b) => s.x > COURSE.hop && s.slideHops > b.slideHops },
  { tip: 'tut_dive', keys: ['dive'], at: COURSE.dive + 1, done: (s) => s.x > COURSE.dive },
  { tip: 'tut_crouch', keys: ['slide'], at: COURSE.tunnel + 1, done: (s) => s.x > COURSE.tunnel },
  { tip: 'tut_kick', keys: ['jump'], at: COURSE.kick + 1, done: (s, b) => s.x > COURSE.kick && s.y > -0.3 && s.kicks > b.kicks },
  { tip: 'tut_hop', keys: ['jump', 'left', 'right'], at: COURSE.lane, done: (s) => s.chain >= 4 && s.kmh >= HOP_GOAL },
  { tip: 'tut_evade', keys: ['left', 'evade'], done: (s) => s.evaded },
  { tip: 'tut_shoot', keys: ['fire'], done: (s) => s.hits >= 3 },
  { tip: 'tut_ads', keys: ['ads', 'fire'], done: (s) => s.hits >= 5 },
  { tip: 'tut_reload', keys: ['reload'], done: (s) => s.reloaded },
  { tip: 'tut_swap', keys: ['slot2', 'swap'], done: (s, b) => s.slot !== b.slot },
  { tip: 'tut_grenade', keys: ['grenade'], done: (s) => s.boom !== null && s.boom < 4.5 },
];

/** Eighteen short steps, movement first. Each one ends by doing the thing, not by reading. */
export class Tutorial {
  public i = 0;
  private base: TutorialState | null = null;
  get finished(): boolean {
    return this.i >= STEPS.length;
  }
  get tip(): Key {
    return STEPS[this.i]?.tip ?? 'tut_done';
  }
  get keys(): Action[] {
    return STEPS[this.i]?.keys ?? [];
  }
  get beacon(): number | null {
    return STEPS[this.i]?.at ?? null;
  }
  get showCircle(): boolean {
    return STEPS[this.i]?.tip === 'tut_grenade';
  }
  skip(): void {
    this.i++;
    this.base = null;
  }
  /** Returns true when a step was finished. */
  update(s: TutorialState): boolean {
    const st = STEPS[this.i];
    if (!st) return false;
    if (!this.base) {
      this.base = { ...s };
      s.reloaded = s.evaded = false;
      s.boom = null;
      return false;
    }
    if (!st.done(s, this.base)) return false;
    this.skip();
    return true;
  }
}
