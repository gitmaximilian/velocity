import type { MatchConfig } from '../src/core/types';
import { createMode } from '../src/modes';
import { Session } from '../src/net/Session';
import { LoopHub } from '../src/net/Transport';
import { Match } from '../src/sim/Match';
import { kitOf } from '../src/core/Storage';
import { defaultClasses } from '../src/weapons/Kit';
import { config, world } from './helpers';

export const gear = kitOf(defaultClasses()[0]);

/** A room in memory with a slow line that loses some. */
export class Rig {
  hub: LoopHub;
  all: Session[] = [];
  /** Whoever holds the use key down. */
  using = '';
  constructor(
    delay: number,
    loss: number,
    private cfg: MatchConfig = config('tdm', 'yard', { bots: 7 })
  ) {
    let s = 1;
    this.hub = new LoopHub(delay, loss, () => (s = (s * 16807) % 2147483647) / 2147483647);
  }
  add(id: string, host = false): Session {
    const s = new Session(this.hub.join(id), host, id, gear, this.cfg);
    s.onStart = (sync) => s.follow(new Match(sync.cfg, world(sync.cfg.mapId), createMode(sync.cfg.mode), false, (e) => s.event(e)));
    this.all.push(s);
    return s;
  }
  launch(host: Session): Match {
    const m = new Match(this.cfg, world(this.cfg.mapId), createMode(this.cfg.mode), true, (e) => host.event(e));
    for (const p of host.people) m.addPlayer(p.id, p.name, host.kitOf(p.id));
    m.begin();
    host.launch(m);
    return m;
  }
  run(seconds: number, each?: () => void): void {
    for (let i = 0; i < seconds * 60; i++) {
      for (const s of this.all) {
        if (s.isHost && s.match) {
          s.match.tick(1 / 120);
          s.match.tick(1 / 120);
        }
        s.update(1 / 60, s.id === this.using);
      }
      this.hub.advance(1 / 60);
      each?.();
    }
  }
}
