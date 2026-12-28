import { Rng } from '../src/core/Rng';
import type { Difficulty, PlayableMapId, Vec3, WeaponId } from '../src/core/types';
import { getMap, PLAYABLE } from '../src/maps';
import { World } from '../src/maps/World';
import { createMode } from '../src/modes';
import { priceOf } from '../src/modes/night';
import type { Actor } from '../src/sim/Actor';
import { Match } from '../src/sim/Match';
import { WEAPON_DEFS } from '../src/weapons/WeaponDefs';

/** A scripted player runs in circles and shoots. Prints per round: length, time until the first contact, damage, points, stragglers. */
const last = Number(process.argv[2] ?? 12);
const only = process.argv[3] as PlayableMapId | undefined;
const people = Number(process.argv[4] ?? 1);
const difficulty = (process.argv[5] ?? 'mercenary') as Difficulty;
const seed = Number(process.argv[6] ?? 42);
const DT = 1 / 60;
/** Share of shots that hit, and of those to the head: somebody decent, not somebody great. */
const HIT = 0.55;
const HEAD = 0.18;

for (const id of only ? [only] : PLAYABLE) {
  const w = new World();
  w.load(getMap(id));
  const m = new Match({ mapId: id, mode: 'zombies', difficulty, bots: 0, time: 'night', seed }, w, createMode('zombies'), true, (e) => {
    if (e.t === 'hurt' && e.id.startsWith('p')) hurt += e.dmg;
    if (e.t === 'banner' && e.key === 'downed') downs++;
    if (e.t === 'kill' && e.id.startsWith('p')) ends.push(`${e.id} round ${m.state.round}: ${e.w}`);
    if (e.t === 'spawn' && e.id.startsWith('z') && born.has(e.id)) moved++;
  });
  // The script does not look out for trains
  for (const x of w.movers) x.def = { ...x.def, deadly: false };
  const luck = new Rng(seed);
  let hurt = 0;
  let downs = 0;
  let moved = 0;
  const ends: string[] = [];
  const team = Array.from({ length: people }, (_, i) => m.addPlayer(`p${i}`, `P${i}`));
  m.begin();
  const goal = new Map<Actor, { flow: ReturnType<typeof m.nav.flow>; t: number }>();
  const gun = new Map<Actor, { mag: number; wait: number; tier: number }>();
  for (const a of team) gun.set(a, { mag: 30, wait: 0, tier: 0 });
  const row = { t: 0, first: -1, tail: 0, n: 0, max: 0, close: 0 };
  let round = 0;
  const lines: string[] = [];
  const born = new Map<string, number>();
  for (let i = 0; i < 60 * 60 * 60 && m.state.round <= last && !m.over; i++) {
    m.tick(DT);
    const s = m.state;
    if (s.round !== round) {
      if (round) lines.push(print(round));
      round = s.round;
      Object.assign(row, { t: 0, first: -1, tail: 0, n: 0, max: 0, close: 0 });
      hurt = downs = moved = 0;
    }
    row.t += DT;
    const live = [...m.horde.brains.values()].map((b) => b.a).filter((z) => z.alive);
    row.max = Math.max(row.max, live.length);
    if (live.length && (s.left ?? 0) <= 3) row.tail += DT;
    for (const z of live) if (!born.has(z.id)) (born.set(z.id, m.clock), row.n++);
    for (const a of team) drive(a, live);
  }
  function print(r: number): string {
    const pts = team.map((a) => Math.round(a.points)).join('/');
    return [
      r,
      row.t.toFixed(0),
      row.n,
      row.max,
      row.first.toFixed(1),
      row.tail.toFixed(1),
      hurt.toFixed(0),
      downs,
      moved,
      pts,
      m.state.quest?.key,
    ].join('\t');
  }
  function drive(a: Actor, live: Actor[]): void {
    a.maxHp = 100;
    if (!a.alive || m.state.phase !== 'live') return;
    let near: Actor | null = null;
    let nd = 1e9;
    for (const z of live) {
      const d = Math.hypot(z.x - a.x, z.z - a.z);
      if (d < 15 && row.first < 0) row.first = row.t;
      if (d < nd && w.col.canSee(a.x, a.eyeY, a.z, z.x, z.y + 1.2, z.z)) [near, nd] = [z, d];
    }
    // Along the grid to a place far away from everybody
    let g = goal.get(a);
    const at = m.nav.nearest(a);
    if (!g || g.t < m.clock || g.flow.dist[at] < 1.5) {
      let best = 0;
      let bd = -1;
      for (let k = 0; k < 12; k++) {
        const n = m.rng.int(m.nav.nodes.length);
        const p = m.nav.nodes[n];
        const d = Math.min(30, ...live.map((z) => Math.hypot(z.x - p.x, z.z - p.z))) - Math.hypot(p.x - a.x, p.z - a.z) * 0.3;
        if (d > bd) [best, bd] = [n, d];
      }
      g = { flow: m.nav.flow([best]), t: m.clock + 6 };
      goal.set(a, g);
    }
    const pace = nd < 9 ? 7.6 : 3.5;
    if (!a.downed) {
      let n = at;
      for (let k = 0; k < 2; k++) if (g.flow.next[n] >= 0) n = g.flow.next[n];
      const p = m.nav.nodes[n];
      const l = Math.hypot(p.x - a.x, p.z - a.z) || 1;
      const st = Math.min(1, (pace * DT) / l);
      a.vx = ((p.x - a.x) / l) * pace;
      a.vz = ((p.z - a.z) / l) * pace;
      a.x += (p.x - a.x) * st;
      a.z += (p.z - a.z) * st;
      a.y += (p.y - a.y) * Math.min(1, st * 1.5);
    }
    const w8 = gun.get(a)!;
    w8.wait -= DT;
    const def = WEAPON_DEFS['argon' as WeaponId];
    if (w8.wait <= 0 && near && nd < 38 && !a.downed) {
      w8.wait = 60 / def.rpm;
      if (--w8.mag <= 0) {
        w8.mag = 30 * (1 + w8.tier * 0.5);
        w8.wait = def.reloadSec;
      }
      if (luck.next() < HIT) {
        const head = luck.next() < HEAD;
        const at2: Vec3 = [near.x, near.y + 1.2, near.z];
        const far = nd > def.range ? def.minMult : 1;
        m.hurt(near, a, def.damage * far * (head ? def.headMult : 1) * (1 + w8.tier * 0.85), head, 'argon', at2);
      }
    }
    // Buys an upgrade as soon as it can, the way most people do
    const cost = priceOf('overclock', w8.tier);
    if (w8.tier < 3 && a.points >= cost) {
      a.points -= cost;
      a.tier = ++w8.tier;
    }
  }
  console.log(`\n${id}, ${people} player, ${difficulty}${m.over ? ', over' : ''}`);
  console.log('round\tsec\tcount\tmax\tfirst\ttail\thurt\tdowns\tmoved\tpoints\tjob');
  for (const l of [...lines, ...ends]) console.log(l);
}
