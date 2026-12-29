import { describe, expect, it } from 'vitest';
import type { MapId, WeaponId } from '../src/core/types';
import { GOODS, goodOf, goodPrice, gunPrice, type GoodId, type WareId } from '../src/modes/goods';
import { type Night, PAUSE } from '../src/modes/night';
import { headStart, quote, SENTRIES } from '../src/modes/nightMarket';
import { fireRate, handSpeed, maxHpOf, tierOf } from '../src/modes/nightPerks';
import {
  aliveCap,
  BOX_COST,
  contractFor,
  countFor,
  eliteShare,
  harmAt,
  hordePace,
  jobPay,
  jobsOf,
  lineup,
  payAt,
  RULES,
  rulesFor,
  toolPower,
} from '../src/modes/nightRules';
import { readSave, restore, snapshot } from '../src/modes/nightSave';
import type { Actor, ZombieKind } from '../src/sim/Actor';
import type { ContractState, SimEvent } from '../src/sim/events';
import { healthAt } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { Rng } from '../src/core/Rng';
import { magOf, tierMult, tierShown, computeStats } from '../src/weapons/Gunsmith';
import { defaultAttachments, WEAPON_DEFS } from '../src/weapons/WeaponDefs';
import { kitOf } from '../src/core/Storage';
import { defaultClasses } from '../src/weapons/Kit';
import { config, match, run } from './helpers';

const gear = kitOf(defaultClasses()[0]);

interface Rig {
  m: Match;
  a: Actor;
  all: Actor[];
  ev: SimEvent[];
}
/** The break after round `round`: nobody around, the market open, and all the points one could want. */
function shop(round = 12, people = 1, map: MapId = 'yard', points = 1e9): Rig {
  const ev: SimEvent[] = [];
  const m = match(config('zombies', map, { bots: 0, seed: 5 }), ev);
  const all = Array.from({ length: people }, (_, i) => m.addPlayer(`p${i}`, `P${i}`, gear));
  m.begin();
  run(m, 3.2);
  quiet(m);
  m.state.round = round;
  m.state.market = true;
  for (const p of all) [p.shield, p.points] = [0, points];
  ev.length = 0;
  return { m, a: all[0], all, ev };
}
/** Stops the round, and with one that never comes also the break. */
function quiet(m: Match): void {
  const mode = m.mode as unknown as { queue: ZombieKind[]; spawnT: number };
  mode.queue = ['walker'];
  mode.spawnT = 1e9;
  for (const b of [...m.horde.brains.values()]) {
    m.horde.remove(b.a.id);
    m.actors.delete(b.a.id);
  }
}
const buy = (r: Rig, ware: string, a = r.a): boolean => {
  const had = r.ev.length;
  r.m.state.market = true;
  r.m.mode.buy!(r.m, a, ware as WareId);
  return r.ev.slice(had).some((e) => e.t === 'ware' && e.ware === ware);
};
/** A zombie on even floor, at `d` metres from the player, up and thinking of nothing. */
function put(r: Rig, d = 6, kind: ZombieKind = 'brute', side = 0): Actor {
  const { m, a } = r;
  const n = m.nav.nodes.find(
    (p, i) =>
      m.nav.open[i] &&
      [0, 1, 2, 3, 4, 5, 6, 7].every((k) =>
        m.nav.straight(p, { x: p.x + Math.cos((k * Math.PI) / 4) * 6, y: p.y, z: p.z + Math.sin((k * Math.PI) / 4) * 6 })
      )
  )!;
  [a.x, a.y, a.z] = [n.x, n.y, n.z];
  const z = m.horde.spawn(m, kind, m.state.round)!;
  const b = m.horde.brains.get(z.id)!;
  b.rise = 0;
  b.rest = 3;
  z.doing = null;
  [z.x, z.y, z.z] = [n.x + d, n.y, n.z + side];
  z.maxHp = z.hp = 1e7;
  return z;
}
const shoot = (r: Rig, z: Actor, dmg = 100, head = false, w = r.a.weapon): number => {
  const had = z.hp;
  r.m.hurt(z, r.a, dmg, head, w, [z.x, z.y + 1.2, z.z]);
  return had - z.hp;
};

describe('the market', () => {
  it('sells every good, takes its price and counts its level', () => {
    const r = shop();
    for (const g of GOODS) {
      r.a.points = 1e9;
      const q = quote(r.m, r.a, g.id);
      // Better guns eat better ammunition
      const level = g.id === 'refill' ? 1 : 0;
      expect(q, g.id).toEqual({ price: goodPrice(g, level), level, why: null });
      expect(buy(r, g.id), g.id).toBe(true);
      expect(r.a.points, g.id).toBe(1e9 - q.price);
      if (g.id !== 'refill') expect(quote(r.m, r.a, g.id).level, g.id).toBe(1);
    }
  });
  it('asks more for every level and stops where a good ends', () => {
    const r = shop();
    for (const g of GOODS) {
      expect(goodPrice(g, 1), g.id).toBeGreaterThanOrEqual(goodPrice(g, 0));
      if (!g.max || g.id === 'gates') continue;
      for (let i = 0; i < g.max; i++) expect(buy(r, g.id), g.id).toBe(true);
      expect(quote(r.m, r.a, g.id).why, g.id).toBe('max');
      expect(buy(r, g.id)).toBe(false);
      expect(r.ev.at(-1)).toMatchObject({ t: 'deny', why: 'max' });
    }
  });
  it('sells nothing without points, too early, far from a machine, or to the dead', () => {
    const r = shop(1, 1, 'yard', 100);
    expect(quote(r.m, r.a, 'power').why).toBe('points');
    r.a.points = 1e6;
    expect(quote(r.m, r.a, 'call_gunship').why).toBe('early');
    r.m.state.market = false;
    [r.a.x, r.a.z] = [500, 500];
    expect(quote(r.m, r.a, 'power').why).toBe('place');
    const s = r.m.world.def.zombieStations[0];
    [r.a.x, r.a.y, r.a.z] = [s.x + 3, s.y, s.z];
    expect(quote(r.m, r.a, 'power').why).toBeNull();
    r.a.alive = false;
    expect(quote(r.m, r.a, 'power').why).toBe('busy');
    const points = r.a.points;
    r.m.mode.buy!(r.m, r.a, 'power');
    expect(r.a.points).toBe(points);
  });
  it('does not fall over wares nobody knows', () => {
    const r = shop();
    for (const w of ['', 'gun_', 'gun_toString', '__proto__', 'constructor', 'perk_x', 'gun_argon2']) expect(buy(r, w), w).toBe(false);
    expect(r.a.points).toBe(1e9);
  });
  it('sells every gun over the counter, with half the tiers of the old one', () => {
    const r = shop();
    const w = r.a.gunWares.get(r.a.weapon) ?? {};
    r.a.gunWares.set(r.a.weapon, { ...w, overclock: 6 });
    const id = (Object.keys(WEAPON_DEFS) as WeaponId[]).find((x) => !r.a.guns.some((g) => g.id === x))!;
    expect(quote(r.m, r.a, `gun_${id}`).price).toBe(gunPrice(id));
    expect(buy(r, `gun_${id}`)).toBe(true);
    expect(r.a.weapon).toBe(id);
    expect(r.a.guns.map((g) => g.id)).toContain(id);
    expect(r.a.guns).toHaveLength(2);
    expect(tierOf(r.a)).toBe(3);
    expect(quote(r.m, r.a, `gun_${id}`).why).toBe('owned');
  });
  it('sells the same at the machines, the next level each time', () => {
    const r = shop();
    const s = r.m.world.def.zombieStations.find((x) => x.kind === 'perk_plates')!;
    [r.a.x, r.a.y, r.a.z] = [s.x, s.y, s.z];
    r.m.state.market = false;
    for (const l of [1, 2]) {
      r.m.mode.use!(r.m, r.a, 0);
      expect(r.a.wares.perk_plates).toBe(l);
    }
    expect(r.a.points).toBe(1e9 - goodPrice(goodOf('perk_plates')!, 0) - goodPrice(goodOf('perk_plates')!, 1));
    expect(BOX_COST).toBeLessThan(gunPrice('argon'));
  });
});

describe('what the goods do', () => {
  it('overclocks without end, with a magazine and looks that stay sane', () => {
    const s = computeStats('argon', defaultAttachments('argon'));
    for (let t = 0; t < 60; t++) expect(tierMult(t + 1)).toBeGreaterThan(tierMult(t));
    expect(magOf(s, 200)).toBeLessThanOrEqual(s.magSize * 4);
    expect(tierShown(40)).toBe(3);
    const r = shop();
    for (let i = 0; i < 7; i++) buy(r, 'overclock');
    expect(tierOf(r.a)).toBe(7);
    expect(r.a.tier).toBe(7);
  });
  it('burns, chills, jumps over and blows up', () => {
    const r = shop();
    const z = put(r);
    for (const k of ['fire', 'frost', 'shock', 'blast']) for (let i = 0; i < 5; i++) buy(r, `mod_${k}`);
    const near = put(r, 7.5);
    [z.x, z.z] = [near.x - 1.5, near.z];
    r.ev.length = 0;
    for (let i = 0; i < 40; i++) {
      shoot(r, z);
      run(r.m, 0.1);
      [near.x, near.y, near.z] = [z.x + 1.5, z.y, z.z];
    }
    for (const k of ['fire', 'frost', 'shock', 'blast'])
      expect(
        r.ev.some((e) => e.t === 'spark' && e.kind === k),
        k
      ).toBe(true);
    expect(z.frostT).toBeGreaterThan(0);
    expect(near.hp).toBeLessThan(1e7);
    const before = z.hp;
    run(r.m, 1.2);
    expect(z.hp).toBeLessThan(before);
  });
  it('makes training felt', () => {
    const r = shop();
    const z = put(r);
    const plain = shoot(r, z);
    buy(r, 'power');
    expect(shoot(r, z)).toBeGreaterThan(plain * 1.05);
    const hp = r.a.maxHp;
    buy(r, 'vital');
    expect(r.a.maxHp).toBe(hp + 10);
    expect(r.a.hp).toBe(r.a.maxHp);
    const pay = r.m.mode.pay!(r.m, r.a, 1000);
    buy(r, 'greed');
    expect(r.m.mode.pay!(r.m, r.a, 1000)).toBeGreaterThan(pay);
    buy(r, 'reflex');
    expect(handSpeed(r.a)).toBeGreaterThan(1);
  });
  it('makes the perks felt', () => {
    const r = shop();
    const z = put(r);
    const head = shoot(r, z, 100, true);
    buy(r, 'perk_deadeye');
    expect(shoot(r, z, 100, true)).toBeGreaterThan(head * 1.1);
    r.a.grounded = false;
    const air = shoot(r, z);
    buy(r, 'perk_hangtime');
    expect(shoot(r, z)).toBeGreaterThan(air * 1.1);
    r.a.grounded = true;
    buy(r, 'perk_plates');
    expect(r.a.maxHp).toBe(200);
    buy(r, 'perk_tempo');
    expect(fireRate(r.a)).toBeGreaterThan(1.2);
    buy(r, 'perk_magnet');
    expect(r.m.mode.reach!(r.m, r.a)).toBeGreaterThan(3);
    buy(r, 'perk_leech');
    r.a.hp = 50;
    z.hp = 1;
    shoot(r, z);
    expect(r.a.hp).toBeGreaterThan(50);
  });
  it('gives thorns back', () => {
    const r = shop();
    const z = put(r, 1);
    r.m.hurt(r.a, z, 10, false, 'zombie', [z.x, z.y, z.z]);
    expect(z.hp).toBe(1e7);
    buy(r, 'perk_thorns');
    r.m.hurt(r.a, z, 10, false, 'zombie', [z.x, z.y, z.z]);
    expect(z.hp).toBeLessThan(1e7);
  });
  it('sends them flying when somebody slides into them', () => {
    const r = shop();
    buy(r, 'perk_shove');
    const z = put(r, 1.2, 'walker');
    Object.assign(r.a, { stance: 'slide', vx: 9, vz: 0 });
    run(r.m, 0.1);
    expect(z.hp).toBeLessThan(1e7);
    const x = z.x;
    r.a.stance = 'stand';
    run(r.m, 0.4);
    expect(z.x - x).toBeGreaterThan(1);
  });
  it('lets armour take most of a hit', () => {
    const r = shop();
    const z = put(r, 1);
    buy(r, 'armour');
    const full = r.a.armour;
    r.m.hurt(r.a, z, 10, false, 'zombie', [z.x, z.y, z.z]);
    expect(full - r.a.armour).toBeGreaterThan(r.a.maxHp - r.a.hp);
  });
  it('gets up alone with a phoenix and keeps the perks', () => {
    const r = shop();
    r.m.selfRevives.add(r.a.id);
    buy(r, 'phoenix');
    buy(r, 'perk_plates');
    const z = put(r, 2);
    r.m.hurt(r.a, z, 1e6, false, 'zombie', [z.x, z.y, z.z]);
    expect(r.a.downed).toBe(true);
    run(r.m, 2.2);
    expect(r.a.mobile).toBe(true);
    expect(r.a.phoenix).toBe(0);
    expect(r.a.wares.perk_plates).toBe(1);
    expect(z.hp).toBeLessThan(1e7);
  });
  it('lays mines that wait for somebody', () => {
    const r = shop();
    const z = put(r, 6);
    buy(r, 'mines');
    const mines = r.m.arsenal.units.filter((u) => u.kind === 'mine');
    expect(mines).toHaveLength(3);
    run(r.m, 1);
    [z.x, z.y, z.z] = mines[0].p;
    run(r.m, 0.5);
    expect(z.hp).toBeLessThan(1e7);
    expect(r.m.arsenal.units.filter((u) => u.kind === 'mine').length).toBeLessThan(3);
    expect(r.a.hp).toBe(r.a.maxHp);
  });
  it('calls bought streaks through the arsenal, once each', () => {
    const r = shop();
    put(r, 6);
    expect(r.m.arsenal.call(r.a, 'radar', [r.a.x, r.a.y, r.a.z], 0)).toBe(false);
    buy(r, 'call_radar');
    expect(r.m.arsenal.call(r.a, 'radar', [r.a.x, r.a.y, r.a.z], 0)).toBe(true);
    expect(r.a.calls.radar ?? 0).toBe(0);
    expect(r.m.arsenal.sweeps).toHaveLength(1);
  });
  it('builds a base: gates, sentries that stay, fences and menders', () => {
    const r = shop();
    buy(r, 'gates');
    expect(r.m.world.gates.every((g) => g.open)).toBe(true);
    for (let i = 0; i < SENTRIES + 2; i++) expect(buy(r, 'sentry')).toBe(true);
    expect(r.m.arsenal.fixed).toHaveLength(SENTRIES);
    run(r.m, 60);
    expect(r.m.arsenal.fixed).toHaveLength(SENTRIES);
    buy(r, 'mender');
    const b = r.m.world.barricades[0];
    r.m.setPlanks(b.id, 0);
    run(r.m, 5.2);
    expect(b.planks).toBeGreaterThan(0);
    buy(r, 'fence');
    const z = put(r, 6);
    [z.x, z.y, z.z] = [b.def.x, b.def.y, b.def.z];
    r.m.setPlanks(b.id, 5);
    z.maxHp = z.hp = 1e7;
    run(r.m, 0.7);
    expect(z.hp).toBeLessThan(1e7);
  });
  it('keeps out of every other mode', () => {
    const m = match(config('tdm', 'yard', { bots: 3 }), []);
    const a = m.addPlayer('p', 'P');
    m.begin();
    run(m, 4);
    expect(m.mode.buy).toBeUndefined();
    expect([a.wares, a.guns, a.calls, a.armour, a.phoenix]).toEqual([{}, [], {}, 0, 0]);
    expect(a.maxHp).toBe(100);
  });
});

describe('falling', () => {
  it('costs a level of every perk, and dying half of the rest and of the tiers', () => {
    const r = shop(12, 2);
    buy(r, 'gun_karst');
    for (let i = 0; i < 4; i++) for (const w of ['perk_plates', 'overclock', 'power']) buy(r, w);
    const z = put(r, 1);
    r.m.hurt(r.a, z, 1e6, false, 'zombie', [z.x, z.y, z.z]);
    expect(r.a.downed).toBe(true);
    expect(r.a.wares).toMatchObject({ perk_plates: 3, power: 4 });
    expect(tierOf(r.a)).toBe(4);
    r.m.kill(r.a, z, 'zombie', false, [0, 1, 0]);
    if (r.a.alive) r.m.kill(r.a, z, 'zombie', false, [0, 1, 0]);
    expect(r.a.alive).toBe(false);
    expect(r.a.wares).toMatchObject({ perk_plates: 2, power: 4 });
    expect(tierOf(r.a)).toBe(2);
    r.m.respawnNow(r.a);
    expect(r.a.maxHp).toBe(maxHpOf(r.a));
    expect(r.a.guns).toHaveLength(2);
  });
});

describe('a night without end', () => {
  it('stays what it was for the first five rounds', () => {
    for (let n = 1; n <= 5; n++) {
      expect(harmAt(n)).toBe(1);
      expect(healthAt(n)).toBe(90 + n * 38);
      expect(eliteShare(n)).toBe(0);
      expect(hordePace(n)).toBeCloseTo(1 + (n - 1) * 0.0125);
    }
  });
  it.each([20, 100, 500, 2000])('has sound numbers in round %i', (n) => {
    const l = lineup(n, 4, new Rng(3));
    expect(l.kinds.length).toBeLessThanOrEqual(countFor(n, 4) * 1.5 + 2);
    expect(aliveCap(n, 4)).toBeLessThanOrEqual(28);
    expect(hordePace(n, ['sprint'])).toBeLessThan(1.4);
    for (const x of [healthAt(n), harmAt(n), toolPower(n), payAt(n / 5), jobPay(n / 5)]) expect(Number.isFinite(x)).toBe(true);
    expect(healthAt(n + 1) / healthAt(n)).toBeCloseTo(1.07);
  });
  it('mixes rules that go together, and never the same twice in a row', () => {
    const rng = new Rng(9);
    let last: string[] = [];
    const seen = new Set<string>();
    for (let n = 1; n < 400; n++) {
      const l = rulesFor(n, rng, last);
      expect(new Set(l).size).toBe(l.length);
      expect(l.length).toBeLessThanOrEqual(3);
      expect(l.some((r) => last.includes(r))).toBe(false);
      expect(l.includes('swarm') && l.includes('fragile')).toBe(false);
      for (const r of (last = l)) seen.add(r);
    }
    expect([...seen].sort()).toEqual([...RULES].sort());
  });
  it('has other jobs in every shift, and always the same ones for a seed', () => {
    expect(jobsOf(5, 3, 3)).toEqual(jobsOf(5, 3, 3));
    const all = new Set(Array.from({ length: 12 }, (_, s) => JSON.stringify(jobsOf(5, s + 1, 3))));
    expect(all.size).toBeGreaterThan(5);
    for (let s = 0; s < 40; s++)
      expect(
        jobsOf(5, s, 3)
          .slice(-2)
          .map((j) => j.key)
      ).toEqual(['boss', 'extract']);
  });
  it('stays for another shift when the next round begins, and pays more', () => {
    const r = shop(5);
    const q = r.m.state.quest!;
    const mode = r.m.mode as Night;
    mode.jobs.start(r.m, jobsOf(5, 0, 3).length - 1);
    expect(r.m.state.quest!.key).toBe('extract');
    const pay = mode.pay(r.m, r.a, 1000);
    mode.round(r.m, 6);
    expect(r.m.state.shift).toBe(1);
    expect(r.ev.some((e) => e.t === 'banner' && e.key === 'stay' && e.n === 1)).toBe(true);
    expect(r.m.state.quest!.key).not.toBe('extract');
    r.m.state.rules = [];
    expect(mode.pay(r.m, r.a, 1000)).toBe(Math.round(pay * 1.15));
    expect(q).toBeDefined();
  });
  it('waits 25 seconds, or until everybody is ready', () => {
    const r = shop(2, 2);
    (r.m.mode as unknown as { queue: string[] }).queue = [];
    run(r.m, 0.2);
    expect(r.m.state.market).toBe(true);
    run(r.m, 5);
    r.m.mode.ready!(r.m, r.all[0], true);
    run(r.m, 3);
    expect(r.m.state.ready).toEqual(['p0']);
    expect(r.m.state.round).toBe(2);
    expect(r.m.state.waitNext).toBeLessThan(PAUSE - 7);
    r.m.mode.ready!(r.m, r.all[1], true);
    run(r.m, 1.7);
    expect(r.m.state.round).toBe(3);
    expect(r.m.state.market).toBe(false);
    expect(r.m.state.ready).toEqual([]);
  });
  it('plays round 100 and 500 in no time and with small messages', () => {
    for (const n of [100, 500]) {
      const r = shop(n, 4);
      for (const p of r.all) p.maxHp = p.hp = 1e9;
      (r.m.mode as Night).round(r.m, n);
      r.ev.length = 0;
      const at = performance.now();
      run(r.m, 20);
      // Far below the 8 ms that a step has, even on a busy machine
      expect((performance.now() - at) / (20 * 120)).toBeLessThan(6);
      expect(r.m.horde.brains.size).toBeGreaterThan(20);
      expect(JSON.stringify(r.ev).length / 20).toBeLessThan(20_000);
      expect(JSON.stringify(r.m.state).length).toBeLessThan(2000);
      for (const { a } of r.m.horde.brains.values()) expect(Number.isFinite(a.hp) && a.hp > 0).toBe(true);
    }
  });
});

describe('contracts', () => {
  const offer = (r: Rig, c: Partial<ContractState>): ContractState =>
    (r.m.state.contract = { key: 'heads', k: 0, need: 2, prize: 700, ...c } as ContractState);
  const fell = (r: Rig, head: boolean, w = r.a.weapon): void => {
    const z = put(r, 5, 'walker');
    z.hp = 1;
    shoot(r, z, 100, head, w);
  };
  it('comes from the second round on and always can be done', () => {
    const rng = new Rng(4);
    expect(contractFor(1, 0, 1, 8, 3, rng)).toBeUndefined();
    let n = 0;
    for (let i = 2; i < 300; i++) {
      const c = contractFor(i, 2, 1, countFor(i, 1), 3, rng);
      if (!c) continue;
      n++;
      expect(c.prize).toBeGreaterThan(0);
      if (c.key !== 'fast') expect(c.need).toBeLessThanOrEqual(countFor(i, 1));
    }
    expect(n).toBeGreaterThan(100);
  });
  it('counts what it asks for and pays everybody once', () => {
    const r = shop(4, 2);
    r.m.state.rules = [];
    const c = offer(r, {});
    fell(r, false);
    expect(c.k).toBe(0);
    fell(r, true);
    const had = r.all[1].points;
    fell(r, true);
    expect(c.done).toBe(true);
    expect(r.all[1].points).toBe(had + 700);
    fell(r, true);
    expect(r.all[1].points).toBe(had + 700);
    expect(r.ev.some((e) => e.t === 'banner' && e.key === 'contract_done')).toBe(true);
  });
  it('knows air, slide and hand', () => {
    const r = shop(4);
    offer(r, { key: 'air' });
    r.a.grounded = false;
    fell(r, false);
    expect(r.m.state.contract!.k).toBe(1);
    offer(r, { key: 'slide' });
    r.a.grounded = true;
    fell(r, false);
    r.a.stance = 'slide';
    fell(r, false);
    expect(r.m.state.contract!.k).toBe(1);
    offer(r, { key: 'knife' });
    fell(r, false, 'melee' as never);
    expect(r.m.state.contract!.k).toBe(1);
  });
  it('is lost with the first scratch, or when time runs out', () => {
    const r = shop(4);
    offer(r, { key: 'untouched', need: 1 });
    const z = put(r, 5);
    r.m.hurt(r.a, z, 5, false, 'zombie', [0, 0, 0]);
    expect(r.m.state.contract!.failed).toBe(true);
    offer(r, { key: 'fast', need: 1 });
    run(r.m, 1.2);
    expect(r.m.state.contract!.failed).toBe(true);
  });
});

describe('saving a run alone', () => {
  /** Somebody with something of everything, at the start of round 13. */
  function rich(): Rig {
    const r = shop();
    for (const w of [
      'overclock',
      'overclock',
      'mod_fire',
      'power',
      'perk_plates',
      'phoenix',
      'call_radar',
      'gates',
      'sentry',
      'mender',
      'mines',
    ])
      expect(buy(r, w), w).toBe(true);
    r.a.points = 4321;
    r.m.state.shift = 1;
    (r.m.mode as Night).jobs.start(r.m, 2);
    (r.m.mode as Night).round(r.m, 13);
    return r;
  }
  function next(raw: unknown): { m: Match; ok: boolean; a: Actor } {
    const m = match(config('zombies', 'yard', { bots: 0, seed: 5 }), []);
    const a = m.addPlayer('p0', 'P0', gear);
    m.begin();
    return { m, a, ok: restore(m, raw) };
  }
  it('goes on where it was', () => {
    const r = rich();
    const save = JSON.parse(JSON.stringify(snapshot(r.m)));
    const { m, a, ok } = next(save);
    expect(ok).toBe(true);
    expect(snapshot(r.m)).toEqual(save);
    run(m, 3.2);
    expect(m.state).toMatchObject({ round: 13, shift: 1, team: r.m.state.team });
    expect(m.state.quest).toMatchObject({ key: r.m.state.quest!.key, step: 2 });
    expect(a).toMatchObject({ points: 4321, wares: r.a.wares, guns: r.a.guns, phoenix: 1, calls: { radar: 1 }, maxHp: r.a.maxHp });
    expect([...a.gunWares]).toEqual([...r.a.gunWares]);
    expect(m.arsenal.fixed).toHaveLength(1);
    expect(m.arsenal.units.filter((u) => u.kind === 'mine')).toHaveLength(3);
    expect(m.world.gates.every((g) => g.open)).toBe(true);
    // And can be saved again
    expect(snapshot(m)).toMatchObject({ round: 13, shift: 1, me: { points: 4321 } });
  });
  it('is only for one player, on the machine that decides, while it runs', () => {
    expect(snapshot(shop(3, 2).m)).toBeNull();
    const r = shop();
    r.m.over = true;
    expect(snapshot(r.m)).toBeNull();
    expect(snapshot(match(config('tdm'), []))).toBeNull();
  });
  it('refuses what is no save', () => {
    const good = snapshot(rich().m)!;
    for (const bad of [
      null,
      undefined,
      1,
      'x',
      [],
      {},
      { ...good, v: 2 },
      { ...good, map: 'x' },
      { ...good, round: 'a' },
      { ...good, round: NaN },
    ])
      expect(readSave(bad)).toBeNull();
    expect(readSave({ ...good, me: { ...good.me, guns: [{ id: 'constructor' }] } })).toBeNull();
    expect(next({ ...good, map: 'metro' }).ok).toBe(false);
  });
  it('never falls over broken data, whatever is broken', () => {
    const good = snapshot(rich().m)! as unknown as Record<string, unknown>;
    const junk = [null, undefined, -1, Infinity, NaN, 'x', [], {}, [null], [{}], { a: 1 }, true, 1e300];
    const paths: string[][] = [...Object.keys(good).map((k) => [k]), ...Object.keys(good.me as object).map((k) => ['me', k])];
    for (const p of paths)
      for (const j of junk) {
        const c = JSON.parse(JSON.stringify(good));
        if (p.length === 1) c[p[0]] = j;
        else c.me[p[1]] = j;
        const s = readSave(c);
        if (!s) continue;
        expect(s.me.guns.length).toBeGreaterThan(0);
        for (const n of [s.round, s.shift, s.me.points, s.me.armour, s.me.kills]) expect(Number.isFinite(n) && n >= 0, p.join()).toBe(true);
      }
    const c = JSON.parse(JSON.stringify(good));
    c.me.wares = { power: 1e12, perk_plates: 99, constructor: 4, gates: 1 };
    c.sentries = [{ p: [1e9, 0, 0] }, { p: 'x' }, ...Array(30).fill({ p: [0, 1, 0], yaw: 0 })];
    const { m, a, ok } = next(c);
    expect(ok).toBe(true);
    expect(a.wares.perk_plates).toBe(5);
    expect(Object.keys(a.wares).sort()).toEqual(['perk_plates', 'power']);
    expect(m.arsenal.fixed.length).toBeLessThanOrEqual(SENTRIES);
    run(m, 6);
    expect(m.horde.brains.size).toBeGreaterThan(0);
  });
  it('begins a new run with what the workshop gives', () => {
    const m = match(config('zombies', 'yard', { bots: 0 }), []);
    const a = m.addPlayer('p0', 'P0', gear);
    m.begin();
    const wares: Partial<Record<GoodId, number>> = { perk_plates: 1 };
    headStart(m, a, { points: 500, wares, tier: 1, cheaper: 0.1, rest: 10 });
    run(m, 3.2);
    expect(a.points).toBe(1000);
    expect(a.maxHp).toBe(200);
    expect(tierOf(a)).toBe(1);
    m.state.market = true;
    expect(quote(m, a, 'power').price).toBe(Math.round(goodPrice(goodOf('power')!, 0) * 0.9));
  });
});
