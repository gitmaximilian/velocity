import { Rng } from '../src/core/Rng';
import type { Difficulty, PlayableMapId, Vec3 } from '../src/core/types';
import { getMap, PLAYABLE } from '../src/maps';
import { World } from '../src/maps/World';
import { createMode } from '../src/modes';
import { goodPrice, GOODS, gunPrice, shortPoints, type WareId } from '../src/modes/goods';
import { fireRate, handSpeed, loot, tierOf } from '../src/modes/nightPerks';
import { quote } from '../src/modes/nightMarket';
import type { Actor } from '../src/sim/Actor';
import { Match } from '../src/sim/Match';
import { defaultClasses } from '../src/weapons/Kit';
import { computeStats, damageAt, magOf, tierMult } from '../src/weapons/Gunsmith';
import { defaultAttachments, WEAPON_DEFS } from '../src/weapons/WeaponDefs';

/**
 * Scripted players run from place to place, shoot what they see and spend what they earn. Prints per round: length, how many
 * came, damage taken, how often somebody went down, income, what is left, what the next step of everything would cost.
 *
 *   npm run night -- 20 yard 1 decent mercenary 42
 */
interface Player {
  /** Share of shots that hit, and of those to the head. */
  hit: number;
  head: number;
  /** Metres per second when they come close. */
  pace: number;
  /** Seconds between two mistakes, and how long one lasts: caught in a corner, reloading at the wrong time. */
  slip: number;
  /** Metres at which they notice that it gets close and run. */
  wary: number;
  daze: number;
  /** Grenades, slides and shots in the air. */
  tricks: boolean;
  /** What to buy, the first ones first. */
  want: WareId[];
}
const PLAYERS: Record<string, Player> = {
  weak: { hit: 0.4, head: 0.08, pace: 5.6, slip: 5, wary: 4, daze: 1.8, tricks: false, want: ['perk_plates', 'overclock', 'armour'] },
  decent: {
    hit: 0.52,
    head: 0.15,
    pace: 6.5,
    slip: 8,
    wary: 5,
    daze: 1.7,
    tricks: false,
    want: ['perk_plates', 'overclock', 'perk_hands', 'power', 'vital', 'armour', 'mod_fire', 'perk_tempo', 'perk_leech', 'phoenix'],
  },
  great: {
    hit: 0.72,
    head: 0.42,
    pace: 8,
    slip: 14,
    wary: 8,
    daze: 1.2,
    tricks: true,
    want: [
      'greed',
      'overclock',
      'perk_plates',
      'power',
      'perk_deadeye',
      'perk_tempo',
      'perk_hands',
      'mod_shock',
      'mod_blast',
      'mod_fire',
      'mod_frost',
      'vital',
      'armour',
      'perk_leech',
      'perk_run',
      'perk_luck',
      'perk_grenadier',
      'perk_thorns',
      'sentry',
      'phoenix',
      'reflex',
    ],
  },
};
const last = Number(process.argv[2] ?? 12);
const only = process.argv[3] && process.argv[3] !== 'all' ? (process.argv[3] as PlayableMapId) : undefined;
const people = Number(process.argv[4] ?? 1);
const who = PLAYERS[process.argv[5] ?? 'decent'];
const difficulty = (process.argv[6] ?? 'mercenary') as Difficulty;
const seed = Number(process.argv[7] ?? 42);
const quiet = process.argv.includes('--short');
const DT = 1 / 60;

for (const id of only ? [only] : PLAYABLE) {
  const w = new World();
  w.load(getMap(id));
  const ends: string[] = [];
  let hurt = 0;
  let downs = 0;
  let bytes = 0;
  const m = new Match({ mapId: id, mode: 'zombies', difficulty, bots: 0, time: 'night', seed }, w, createMode('zombies'), true, (e) => {
    bytes += JSON.stringify(e).length;
    if (e.t === 'hurt' && e.id.startsWith('p')) {
      hurt += e.dmg;
      if (process.env.LOG)
        console.log(
          m.clock.toFixed(1),
          'hurt',
          e.dmg.toFixed(0),
          e.by,
          m.state.quest?.key,
          JSON.stringify([...gun.values()].map((g) => [g.mag, +g.daze.toFixed(1)])),
          [...m.horde.brains.values()].filter((b) => Math.hypot(b.a.x - team[0].x, b.a.z - team[0].z) < 3).length
        );
    }
    if (e.t === 'banner' && e.key === 'downed') downs++;
    if (e.t === 'kill' && e.id.startsWith('p')) ends.push(`${e.id} gone in round ${m.state.round}: ${e.w}`);
    if (e.t === 'kill' && e.by.startsWith('p')) {
      const g = gun.get(m.actors.get(e.by)!);
      if (g) g.reserve = Math.min(g.reserve + g.cap * loot(m.actors.get(e.by)!), g.cap * 6);
    }
    if (e.t === 'grant' && (e.what === 'refill' || e.what === 'ammo' || e.what === 'overclock')) {
      const g = gun.get(m.actors.get(e.id)!);
      if (g) g.reserve = g.cap * 5;
    }
  });
  // The script does not look out for trains
  for (const x of w.movers) x.def = { ...x.def, deadly: false };
  const luck = new Rng(seed);
  const [c] = defaultClasses();
  const kit = {
    guns: [
      { id: c.primary, att: defaultAttachments(c.primary) },
      { id: c.secondary, att: defaultAttachments(c.secondary) },
    ],
    lethal: c.lethal,
    tactical: c.tactical,
    perks: c.perks,
    streaks: c.streaks,
  };
  const team = Array.from({ length: people }, (_, i) => m.addPlayer(`p${i}`, `P${i}`, kit));
  const goal = new Map<Actor, { flow: ReturnType<typeof m.nav.flow>; t: number }>();
  const gun = new Map(team.map((a) => [a, { mag: 30, cap: 30, reserve: 150, wait: 0, slip: 5, daze: 0, nade: 0, x: 0, z: 0, still: 0 }]));
  m.begin();
  const row = { t: 0, n: 0, max: 0, bought: 0, earned: 0, bytes: 0, ms: 0 };
  let round = 0;
  if (!quiet) console.log('\nround\tsec\tcount\tmax\thurt\tdowns\tearned\tleft\tbought\tbuild\tnext\tshift\tkB/s\tms');
  const born = new Set<string>();
  const points = () => team.reduce((s, a) => s + a.points, 0);
  let had = points();
  for (let i = 0; m.state.round <= last && !m.over && i < 60 * 60 * 600; i++) {
    const at = performance.now();
    m.tick(DT);
    row.ms += performance.now() - at;
    const s = m.state;
    if (s.round !== round) {
      if (round && !quiet) console.log(print(round));
      round = s.round;
      Object.assign(row, { t: 0, n: 0, max: 0, bought: 0, earned: 0, ms: 0 });
      bytes = hurt = downs = 0;
    }
    row.t += DT;
    const now = points();
    row.earned += Math.max(0, now - had);
    had = now;
    const live = [...m.horde.brains.values()].map((b) => b.a).filter((z) => z.alive);
    row.max = Math.max(row.max, live.length);
    for (const z of live) if (!born.has(z.id)) (born.add(z.id), row.n++);
    for (const a of team) drive(a, live);
    row.earned += Math.max(0, points() - had);
    if (s.market && (s.waitNext ?? 0) < 20) {
      for (const a of team) shop(a);
      for (const a of team) m.mode.ready!(m, a, true);
    }
    had = points();
  }
  function print(r: number): string {
    const a = team[0];
    const next = Math.min(...GOODS.filter((g) => !g.max && !g.spent).map((g) => goodPrice(g, levelOf(a, g.id))));
    return [
      r,
      row.t.toFixed(0),
      row.n,
      row.max,
      hurt.toFixed(0),
      downs,
      shortPoints(row.earned / people),
      shortPoints(a.points),
      row.bought,
      `t${tierOf(a)} p${a.wares.power ?? 0} g${a.wares.greed ?? 0} v${a.wares.vital ?? 0} ${a.maxHp}hp`,
      shortPoints(next),
      m.state.shift,
      `${(bytes / 1024 / row.t).toFixed(1)}`,
      `${(row.ms / (row.t * 60)).toFixed(2)}`,
    ].join('\t');
  }
  function levelOf(a: Actor, g: string): number {
    return (g === 'overclock' ? tierOf(a) : (a.wares as Record<string, number>)[g]) ?? 0;
  }
  function shop(a: Actor): void {
    // The first thing on the list that is not far away is worth waiting for
    for (let k = 0; k < 40; k++) {
      let best: { ware: WareId; worth: number } | null = null;
      who.want.forEach((ware, i) => {
        const q = quote(m, a, ware);
        if (q.why) return;
        const worth = q.price * (1 + i * 0.12);
        if (!best || worth < best.worth) best = { ware, worth };
      });
      if (!best) break;
      const was = a.points;
      m.mode.buy!(m, a, (best as { ware: WareId }).ware);
      if (a.points === was) break;
      row.bought++;
    }
    const g = gun.get(a)!;
    if (g.reserve < g.cap * 3) m.mode.buy!(m, a, 'refill');
  }
  function drive(a: Actor, live: Actor[]): void {
    if (!a.alive || m.state.phase !== 'live') return;
    const g = gun.get(a)!;
    let near: Actor | null = null;
    let nd = 1e9;
    let close = 1e9;
    for (const z of live) {
      const d = Math.hypot(z.x - a.x, z.z - a.z);
      if (Math.abs(z.y - a.y) < 2) close = Math.min(close, d);
    }
    // Whoever is next to a gate stands half in it: what is that close can always be seen
    if (g.wait <= DT || a.grenades)
      for (const z of [...live].sort((p, q) => Math.hypot(p.x - a.x, p.z - a.z) - Math.hypot(q.x - a.x, q.z - a.z)).slice(0, 8)) {
        const d = Math.hypot(z.x - a.x, z.z - a.z);
        if (d > 38 || !((d < 2.5 && Math.abs(z.y - a.y) < 1.5) || w.col.canSee(a.x, a.eyeY, a.z, z.x, z.y + 1.2, z.z))) continue;
        [near, nd] = [z, d];
        break;
      }
    // Jobs are done when they are on the way, and everybody stays
    const q = m.state.quest;
    // Nobody stays at a job with a horde around and half the health gone
    const brave = a.hp > a.maxHp * 0.7 && close > 3.5;
    // Along the grid to a place far away from everybody
    let f = goal.get(a);
    const at = m.nav.nearest(a);
    if (!f || f.t < m.clock || (f.flow.dist[at] < 1.5 && !(q?.at && Math.hypot(a.x - q.at[0], a.z - q.at[2]) < 2.2 && brave))) {
      let best = 0;
      let bd = -1e9;
      // Behind a closed gate is no place to run to
      const way = m.nav.flow([m.nav.nearest(w.def.playerSpawns[0])]);
      for (let k = 0; k < 24; k++) {
        const n = m.rng.int(m.nav.nodes.length);
        if (way.next[n] < 0) continue;
        const p = m.nav.nodes[n];
        const d = Math.min(30, ...live.map((z) => Math.hypot(z.x - p.x, z.z - p.z))) - Math.hypot(p.x - a.x, p.z - a.z) * 0.3;
        if (d > bd) [best, bd] = [n, d];
      }
      if (q?.at && q.key !== 'extract' && brave && live.length < 6) best = m.nav.nearest({ x: q.at[0], y: q.at[1], z: q.at[2] });
      f = { flow: m.nav.flow([best]), t: m.clock + 6 };
      goal.set(a, f);
      if (f.flow.next[at] < 0) {
        // In a doorway that is shut, where only scripts get to
        let to = 0;
        let td = 1e9;
        m.nav.nodes.forEach((n, k) => {
          const d = f!.flow.next[k] < 0 ? 1e9 : Math.hypot(n.x - a.x, n.z - a.z) + Math.abs(n.y - a.y) * 3;
          if (d < td) [to, td] = [k, d];
        });
        [a.x, a.y, a.z] = [m.nav.nodes[to].x, m.nav.nodes[to].y, m.nav.nodes[to].z];
      }
    }
    const there = !!q?.at && Math.hypot(a.x - q.at[0], a.z - q.at[2]) < 2.2 && Math.abs(a.y - q.at[1]) < 2;
    const job = there && brave && (q!.key === 'fuse' || q!.key === 'hold');
    if (q?.key === 'fuse' && job) m.use(a, true, DT);
    else m.use(a, false, DT);
    // Everybody makes mistakes
    if ((g.slip -= DT) <= 0) {
      g.slip = who.slip * luck.range(0.5, 1.5);
      g.daze = who.daze;
    }
    // The first hit wakes them up, after the time anybody needs to turn around
    g.daze = a.sinceHurt < 0.1 ? Math.min(g.daze, 0.45) : g.daze - DT;
    const pace = g.daze > 0 || job ? 0 : close < who.wary ? who.pace : 3.5;
    if (!a.downed) {
      let n = at;
      for (let k = 0; k < 2; k++) {
        const o = m.nav.nodes[f.flow.next[n]];
        // Corners are not cut
        if (o && (!k || w.col.canSee(a.x, a.y + 0.6, a.z, o.x, o.y + 0.6, o.z))) n = f.flow.next[n];
      }
      const p = m.nav.nodes[n];
      // Between the levels of a place the grid may leave a script behind
      if (Math.hypot(a.x - g.x, a.z - g.z) > 0.6 || !pace) [g.x, g.z, g.still] = [a.x, a.z, 0];
      else if ((g.still += DT) > 1.2) [a.x, a.y, a.z, f.t, g.still] = [p.x, p.y, p.z, 0, 0];
      const l = Math.hypot(p.x - a.x, p.z - a.z) || 1;
      const st = Math.min(1, (pace * DT) / l);
      a.vx = ((p.x - a.x) / l) * pace;
      a.vz = ((p.z - a.z) / l) * pace;
      a.x += (p.x - a.x) * st;
      a.z += (p.z - a.z) * st;
      a.y += (p.y - a.y) * Math.min(1, st * 1.5);
    }
    const st = computeStats(a.weapon, defaultAttachments(a.weapon));
    const tier = tierOf(a);
    g.cap = magOf(st, tier);
    g.wait -= DT;
    if (who.tricks) {
      // Now and then in the air, and a grenade into a crowd
      a.grounded = Math.sin(m.clock * 1.3) < 0.5;
      const crowd = near && live.filter((z) => Math.hypot(z.x - near!.x, z.z - near!.z) < 4).length;
      if (crowd && crowd > 4 && nd > 7 && a.grenades > 0 && (g.nade -= DT) < 0) {
        g.nade = 4;
        a.grenades--;
        m.explode([near!.x, near!.y + 0.4, near!.z], 6.2, 140, a, 'frag', 0.3);
      }
    }
    if (g.wait > 0 || !near || nd > 38 || a.downed || g.daze > 0) return;
    if (--g.mag <= 0) {
      const take = Math.min(g.cap, g.reserve);
      g.reserve -= take;
      g.mag = take;
      g.wait = st.reloadSec / handSpeed(a);
      if (take > 0) return;
      // Empty: a way to the machine, or the knife
      g.wait = 4;
      if (a.points >= quote(m, a, 'refill').price) {
        a.points -= quote(m, a, 'refill').price;
        g.reserve = g.cap * 5;
      } else if (nd < 2.4) m.hurt(near, a, 160, false, 'melee', [near.x, near.y + 1, near.z]);
      return;
    }
    g.wait = 60 / (st.rpm * fireRate(a));
    if (luck.next() > who.hit) return;
    const head = luck.next() < who.head;
    m.hurt(near, a, damageAt(st, nd, head) * tierMult(tier) * WEAPON_DEFS[a.weapon].pellets, head, a.weapon, [
      near.x,
      near.y + 1.2,
      near.z,
    ] as Vec3);
  }
  const head = `${id}, ${people} ${process.argv[5] ?? 'decent'}, ${difficulty}, seed ${seed}: ${m.over ? `over in round ${m.state.round}` : `still there in round ${m.state.round}`} after ${(m.clock / 60).toFixed(0)} min, shift ${m.state.shift}`;
  console.log(head);
  if (!quiet) for (const l of ends) console.log(l);
}
if (process.argv.includes('--prices'))
  for (const g of GOODS) console.log(g.id, [0, 1, 2, 5, 10, 20].map((l) => shortPoints(goodPrice(g, l))).join(' '), gunPrice('argon'));
