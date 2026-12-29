import type { Vec3, WeaponId } from '../src/core/types';
import type { Actor, ZombieKind } from '../src/sim/Actor';
import type { SimEvent } from '../src/sim/events';
import { healthAt } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { tierMult } from '../src/weapons/Gunsmith';
import { WeaponSystem } from '../src/weapons/WeaponSystem';
import { isBow, type Bow } from '../src/weapons/BowDefs';
import { isMagic, WEAPON_DEFS } from '../src/weapons/WeaponDefs';
import { config, match, run } from './helpers';

/** A shooting range for the night shift: one player who never misses, and a crowd or a boss on even floor. */
export interface Range {
  m: Match;
  a: Actor;
  ev: SimEvent[];
  /** Even ground, six metres and more to every side. */
  at: Vec3;
}
const DT = 1 / 60;

export function range(round = 5): Range {
  const ev: SimEvent[] = [];
  const m = match(config('zombies', 'yard', { bots: 0, seed: 5 }), ev);
  const a = m.addPlayer('p0', 'P0');
  m.begin();
  run(m, 3.2);
  const n = m.nav.nodes.find(
    (p, i) =>
      m.nav.open[i] &&
      Array.from({ length: 12 }, (_, k) => (k * Math.PI) / 6).every((w) =>
        m.nav.straight(p, { x: p.x + Math.cos(w) * 7.5, y: p.y, z: p.z + Math.sin(w) * 7.5 })
      )
  )!;
  const r = { m, a, ev, at: [n.x, n.y, n.z] as Vec3 };
  clear(r, round);
  return r;
}
/** Nobody around, no round that ends, nothing that drops. */
export function clear(r: Range, round: number): void {
  const { m, a } = r;
  Object.assign(m.mode as object, { queue: ['walker'], spawnT: 1e9, drops: 99 });
  for (const b of [...m.horde.brains.values()]) {
    m.horde.remove(b.a.id);
    m.actors.delete(b.a.id);
  }
  Object.assign(m.state, { round, rules: [], special: undefined, contract: undefined });
  Object.assign(m.wonders, { marbles: [], whirls: [], wires: [], balls: [], echoes: [] });
  m.wonders.posts.clear();
  m.arrows.clear();
  m.powers = [];
  stand(r);
  a.shield = 0;
  r.ev.length = 0;
}
/** At the edge of the even ground, in good health. */
export function stand(r: Range): void {
  const { a, at } = r;
  [a.x, a.y, a.z] = [at[0] - 6.5, at[1], at[2]];
  a.vx = a.vz = 0;
  a.yaw = -Math.PI / 2;
  a.maxHp = a.hp = 1e9;
}
export function put(r: Range, x: number, z: number, kind: ZombieKind = 'walker', round = r.m.state.round): Actor {
  const v = r.m.horde.spawn(r.m, kind, round, [], kind === 'boss' ? 0 : undefined)!;
  r.m.horde.brains.get(v.id)!.rise = 0;
  v.doing = null;
  [v.x, v.y, v.z] = [r.at[0] + x, r.at[1], r.at[2] + z];
  return v;
}
/** Two dozen walkers in five rows, as they come across a square. */
export function crowd(r: Range): Actor[] {
  return Array.from({ length: 24 }, (_, i) => put(r, -1 + Math.floor(i / 5) * 1.5, ((i % 5) - 2) * 1.6 + (Math.floor(i / 5) % 2) * 0.5));
}
const chest = (z: Actor): number => z.y + z.height * 0.55 * z.size;
const to = (o: Vec3, p: Vec3): Vec3 => {
  const d = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) || 1;
  return [(p[0] - o[0]) / d, (p[1] - o[1]) / d, (p[2] - o[2]) / d];
};

/**
 * Seconds until all of them are gone, `most` at best. The shooter hits the head with every bullet and needs an eighth of a second
 * to get from one to the next, which is more than any human can do. A bow is drawn fully every time, a Runner on the run.
 */
export function clearing(r: Range, w: WeaponId, tier: number, foes: Actor[], most: number, bow?: Bow): number {
  const { m, a } = r;
  const g = new WeaponSystem();
  g.equip([w], {});
  g.overclock(tier);
  if (bow) g.string((a.bow = bow));
  let down = false;
  a.guns = [{ id: w }];
  a.weapon = w;
  a.tier = tier;
  a.gunWares.set(w, { overclock: tier });
  const auto = WEAPON_DEFS[w].fireMode === 'auto';
  let prey: Actor | null = null;
  let turn = 0;
  let n = 0;
  // Gun up and aimed before it begins
  g.raise = 1;
  g.ads = 1;
  for (let t = 0; t < most; t += DT) {
    const live = foes.filter((z) => z.alive);
    if (!live.length) return t;
    a.hp = 1e9;
    const eye: Vec3 = [a.x, a.eyeY, a.z];
    live.sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z));
    if (!prey?.alive) {
      prey = live.find((z) => !z.glass) ?? live[0];
      if (n) turn = isMagic(w) ? 0 : 0.125;
    }
    turn -= DT;
    const ready = turn <= 0;
    // Let go for one picture as soon as it is fully drawn
    down = isBow(w) && g.draw < 1;
    const shot = g.update(
      DT,
      {
        isDown: (x) => x === 'ads' || (x === 'fire' && ready && (auto || down)),
        framePressed: (x) => x === 'fire' && ready && !auto && !isBow(w),
      },
      {
        stance: 'stand',
        grounded: true,
        speed: bow?.grip === 'runner' ? 7 : 0,
        fastHands: false,
        rapidFire: false,
        overdrive: false,
        infiniteReserve: false,
        canFire: true,
      }
    );
    if (shot) {
      const p = isMagic(w) ? spot(w, n, a, live, prey) : ([prey.x, prey.y + prey.height * prey.size - 0.16 * prey.size, prey.z] as Vec3);
      const d = to(eye, p);
      n++;
      a.yaw = Math.atan2(-d[0], -d[2]);
      m.fire(
        a,
        eye,
        Array.from({ length: shot.pellets }, () => d),
        shot.stats,
        null,
        shot.draw
      );
      if (!prey.alive || isMagic(w)) prey = null;
    }
    m.tick(DT);
  }
  return most;
}
/** Where somebody who knows the gun would aim. */
function spot(w: WeaponId, n: number, a: Actor, live: Actor[], prey: Actor): Vec3 {
  const x = live.reduce((s, z) => s + z.x, 0) / live.length;
  const z = live.reduce((s, q) => s + q.z, 0) / live.length;
  if (w === 'undertow') return [x, prey.y, z];
  // One end on each side, right through the middle of them
  if (w === 'tramline') return [x - 0.5 * (a.x < x ? 1 : -1), prey.y, z + (n % 2 ? 4 : -4)];
  if (w === 'encore' || isBow(w)) {
    // Through as many as possible
    let best = prey;
    let bn = -1;
    for (const p of live) {
      const d = to([a.x, a.eyeY, a.z], [p.x, chest(p), p.z]);
      const k = live.filter((q) => {
        const t = (q.x - a.x) * d[0] + (q.z - a.z) * d[2];
        return t > 0 && Math.hypot(q.x - a.x - d[0] * t, q.z - a.z - d[2] * t) < 0.9 + 0.13 * t;
      }).length;
      if (k > bn) [best, bn] = [p, k];
    }
    return [best.x, chest(best), best.z];
  }
  return [prey.x, chest(prey), prey.z];
}
/** Tiers at which a plain rifle needs about so many hits to the chest in this round. */
export function tiersFor(round: number, hits: readonly number[] = [12, 4, 1]): number[] {
  return [
    ...new Set(
      hits.map((h) => {
        let t = 0;
        while (healthAt(round) / (34 * tierMult(t)) > h) t++;
        return t;
      })
    ),
  ];
}

/** Damage to a boss that never falls, in so many seconds. */
export function wear(r: Range, w: WeaponId, tier: number, seconds: number, bow?: Bow): number {
  const z = put(r, 2, 0, 'boss');
  z.hp = 1e300;
  const from = r.ev.length;
  clearing(r, w, tier, [z], seconds, bow);
  return r.ev.slice(from).reduce((s, e) => s + (e.t === 'hurt' && e.id === z.id ? e.dmg : 0), 0);
}
