import type { WeaponId } from '../core/types';
import type { SpawnPoint } from '../maps/MapTypes';
import type { Actor } from '../sim/Actor';
import type { Match } from '../sim/Match';
import type { P3 } from '../sim/NavGrid';
import { LADDER } from '../weapons/WeaponDefs';
import { freshState, type Mode } from './Mode';
import { rulesOf } from './rules';

/** Beginning of a match as the room wants it. */
const opening = (m: Match) => {
  const r = rulesOf(m.cfg);
  return freshState(r.goal, r.minutes * 60);
};

abstract class Pvp implements Mode {
  abstract id: Mode['id'];
  protected warned = false;
  protected leader = '';
  fill(m: Match, players: number): number {
    return Math.max(0, rulesOf(m.cfg).bots + 1 - players);
  }
  abstract start(m: Match): void;
  respawn(_m: Match, _a: Actor): number | null {
    return 3;
  }
  update(m: Match, dt: number): void {
    const s = m.state;
    if (s.phase !== 'live') return;
    s.timeLeft -= dt;
    if (!this.warned && s.timeLeft < 60) {
      this.warned = true;
      m.emit({ t: 'banner', key: 'one_minute' });
    }
    if (s.timeLeft <= 0) m.finish(this.best(m));
  }
  abstract best(m: Match): string | number | null;
  protected topActor(m: Match): Actor | null {
    let b: Actor | null = null;
    for (const a of m.actors.values()) if (!b || a.score > b.score) b = a;
    return b;
  }
}

/** Everyone for themselves. */
export class Ffa extends Pvp {
  id: Mode['id'] = 'ffa';
  start(m: Match): void {
    m.state = opening(m);
  }
  onKill(m: Match, v: Actor, k: Actor | null): void {
    if (!k || k === v) return;
    k.score++;
    const top = this.topActor(m)!;
    if (top.id !== this.leader) {
      if (this.leader) m.emit({ t: 'banner', key: 'lost_lead', to: this.leader });
      this.leader = top.id;
      m.emit({ t: 'banner', key: 'lead', to: top.id });
    }
    if (k.score >= m.state.limit) m.finish(k.id);
  }
  best(m: Match): string | null {
    return this.topActor(m)?.id ?? null;
  }
}

/** Same frag rules for two people, on a small part of the map. */
export class Duel extends Ffa {
  id: Mode['id'] = 'duel';
  fill(_m: Match, players: number): number {
    return Math.max(0, 2 - players);
  }
  start(m: Match): void {
    m.state = opening(m);
  }
}

export class GunLadder extends Pvp {
  id: Mode['id'] = 'gunladder';
  start(m: Match): void {
    m.state = freshState(LADDER.length, rulesOf(m.cfg).minutes * 60);
    for (const a of m.actors.values()) m.arm(a, LADDER[0]);
  }
  weapon(_m: Match, a: Actor): WeaponId {
    return LADDER[Math.min(LADDER.length - 1, a.level)];
  }
  onKill(m: Match, v: Actor, k: Actor | null): void {
    if (!k || k === v) {
      if (v.level > 0) {
        v.level--;
        v.score = v.level;
        m.emit({ t: 'banner', key: 'demoted', to: v.id });
      }
      return;
    }
    k.level++;
    k.score = k.level;
    if (k.level >= LADDER.length) {
      m.finish(k.id);
      return;
    }
    m.arm(k, LADDER[k.level]);
    m.emit({ t: 'banner', key: 'promoted', to: k.id, n: k.level + 1 });
  }
  best(m: Match): string | null {
    return this.topActor(m)?.id ?? null;
  }
}

export class Tdm extends Pvp {
  id: Mode['id'] = 'tdm';
  start(m: Match): void {
    m.state = opening(m);
  }
  onKill(m: Match, v: Actor, k: Actor | null): void {
    if (!k || k.team === v.team) return;
    k.score++;
    m.addTeam(k.team, 1);
  }
  best(m: Match): number | null {
    const [a, b] = m.state.teams;
    return a === b ? null : a > b ? 0 : 1;
  }
}

export class Domination extends Tdm {
  id: Mode['id'] = 'domination';
  private tick = 0;
  start(m: Match): void {
    m.state = opening(m);
    m.state.zones = m.world.def.zones.map(() => ({ owner: -1, k: 0, contested: false }));
  }
  onKill(_m: Match, v: Actor, k: Actor | null): void {
    if (k && k.team !== v.team) k.score++;
  }
  update(m: Match, dt: number): void {
    super.update(m, dt);
    if (m.state.phase !== 'live') return;
    m.world.def.zones.forEach((z, i) => {
      const s = m.state.zones![i];
      const n = [0, 0];
      const inside: Actor[] = [];
      for (const a of m.actors.values()) {
        if (!a.mobile || a.team > 1) continue;
        if (Math.hypot(a.x - z.x, a.z - z.z) < z.r && Math.abs(a.y - z.y) < 2.4) {
          n[a.team]++;
          inside.push(a);
        }
      }
      s.contested = n[0] > 0 && n[1] > 0;
      const d = Math.sign(n[1] - n[0]) * Math.min(3, Math.abs(n[1] - n[0]));
      if (!s.contested && d !== 0) s.k = Math.max(-1, Math.min(1, s.k + d * dt * 0.22));
      const now = s.k <= -0.999 ? 0 : s.k >= 0.999 ? 1 : (s.owner === 0 && s.k >= 0) || (s.owner === 1 && s.k <= 0) ? -1 : s.owner;
      if (now !== s.owner) {
        if (now >= 0) {
          m.emit({ t: 'banner', key: 'zone_taken', n: i, team: now });
          for (const a of inside)
            if (a.team === now) {
              a.score += 2;
              m.arsenal.earn(a, 150);
            }
        }
        s.owner = now;
      }
    });
    this.tick += dt;
    if (this.tick >= 1.5) {
      this.tick = 0;
      for (const s of m.state.zones!) if (s.owner >= 0) m.addTeam(s.owner, 1);
    }
  }
  goal(m: Match, a: Actor): P3 | null {
    const zones = m.world.def.zones;
    let best: P3 | null = null;
    let score = Infinity;
    zones.forEach((z, i) => {
      const s = m.state.zones![i];
      let mates = 0;
      for (const o of m.actors.values()) if (o !== a && o.team === a.team && o.mobile && Math.hypot(o.x - z.x, o.z - z.z) < 7) mates++;
      const own = s.owner === a.team;
      const v = Math.hypot(z.x - a.x, z.z - a.z) + (own ? (s.contested || Math.abs(s.k) < 0.95 ? -12 : 26) : -8) + mates * 16;
      if (v < score) {
        score = v;
        best = z;
      }
    });
    return best;
  }
}

/** Rounds without respawn. The team with people left wins the round. */
export class Elimination extends Pvp {
  id: Mode['id'] = 'elimination';
  private pause = 0;
  private swapped = false;
  start(m: Match): void {
    m.state = freshState(rulesOf(m.cfg).goal, 100);
  }
  respawn(): null {
    return null;
  }
  update(m: Match, dt: number): void {
    const s = m.state;
    if (s.phase !== 'live') return;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        s.round++;
        s.timeLeft = 100;
        s.phase = 'countdown';
        s.countdown = 3;
        this.swapped = !this.swapped;
        m.respawnAll();
      }
      return;
    }
    s.timeLeft -= dt;
    const left = [0, 0];
    const hp = [0, 0];
    for (const a of m.actors.values()) {
      if (a.alive && a.team <= 1 && a.team >= 0) {
        left[a.team]++;
        hp[a.team] += a.hp;
      }
    }
    s.left = left[0] * 10 + left[1];
    let win = -1;
    if (left[0] === 0 || left[1] === 0) win = left[0] === left[1] ? -2 : left[0] > 0 ? 0 : 1;
    else if (s.timeLeft <= 0) win = left[0] !== left[1] ? (left[0] > left[1] ? 0 : 1) : hp[0] >= hp[1] ? 0 : 1;
    if (win === -1) return;
    this.pause = 4;
    if (win >= 0) {
      m.addTeam(win, 1);
      m.emit({ t: 'banner', key: 'round_won', team: win });
    }
  }
  onKill(_m: Match, v: Actor, k: Actor | null): void {
    if (k && k.team !== v.team) k.score++;
  }
  spawn(m: Match, a: Actor): SpawnPoint | null {
    const side = (a.team === 0) !== this.swapped ? m.world.def.playerSpawns : m.world.def.enemySpawns;
    return m.freeSpawn(side, a);
  }
  best(m: Match): number | null {
    const [a, b] = m.state.teams;
    return a === b ? null : a > b ? 0 : 1;
  }
}
