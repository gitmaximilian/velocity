import { HIT_AT, type Actor } from '../sim/Actor';
import { SLAM, ZOMBIES } from '../sim/Horde';
import { LEAP } from '../sim/Tricks';
import { wrapAngle } from './Rng';

/** Angle of a body that still stands in the picture although its middle does not. */
const EDGE = 0.12;
/** A step that whoever strikes may still make. */
const STEP = 0.35;
/** Half of the angle in front of it that it can hit, as in the rules. */
const FRONT = 1.37;

export interface Eye {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Half of the angle the picture shows from left to right. */
  half: number;
}

/** How far the raised arm of this one reaches, 0 when it is not about to hit anybody. */
function reach(a: Actor): number {
  // Below that the blow has landed, and the arm only comes down
  if (a.attackT <= HIT_AT) return 0;
  switch (a.doing) {
    case 'swing':
    case 'fuse':
      return ZOMBIES[a.zombie!].reach + STEP;
    case 'slam':
      return SLAM.radius;
    case 'crouch':
      return LEAP.max;
    default:
      return 0;
  }
}

/** World direction of a zombie, the way `yaw` counts. */
export const toward = (e: Pick<Eye, 'x' | 'z'>, a: Actor): number => Math.atan2(e.x - a.x, e.z - a.z);

/**
 * Whoever is about to hit from outside the picture, the closest blow first. Reads only what guests know too.
 * `last` stays as long as it is a danger, so that the sign does not jump between two. `free`: no wall in between.
 */
export function behind(e: Eye, all: Iterable<Actor>, last: Actor | null, free: (a: Actor) => boolean): Actor | null {
  let best: Actor | null = null;
  for (const a of all) {
    if (a.kind !== 'zombie' || !a.alive) continue;
    const r = reach(a);
    if (!r || (best && a !== last && a.attackT >= best.attackT)) continue;
    const flat = Math.hypot(a.x - e.x, a.z - e.z);
    if (flat > r || Math.abs(a.y - e.y) > 1.7) continue;
    const at = toward(e, a);
    if (Math.abs(wrapAngle(at - e.yaw)) < e.half + EDGE) continue;
    // An arm raised against somebody else. Blasts and waves go all around
    const aims = a.doing === 'swing' || a.doing === 'crouch';
    if (aims && flat > 0.5 && Math.abs(wrapAngle(at + Math.PI - a.yaw)) > FRONT) continue;
    if (!free(a)) continue;
    if (a === last) return a;
    best = a;
  }
  return best;
}
