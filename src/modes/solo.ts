import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import type { SpawnPoint } from '../maps/MapTypes';
import { freshState, type Mode } from './Mode';

/** Parcours and academy: the match only provides bodies and shots, the course runs in its own class. */
export class Solo implements Mode {
  constructor(public id: 'parcours' | 'tutorial') {}
  fill(): number {
    return 0;
  }
  start(m: Match): void {
    m.state = freshState(0, 0);
    if (this.id === 'tutorial') m.state.countdown = 0.01;
  }
  update(): void {}
  respawn(): number {
    return 0.6;
  }
  spawn(m: Match, _a: Actor): SpawnPoint {
    return m.world.def.playerSpawns[0];
  }
}
