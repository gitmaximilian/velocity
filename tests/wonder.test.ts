import { describe, expect, it, vi } from 'vitest';
import type { WeaponId, WonderId } from '../src/core/types';
import { GOODS, goodOf, goodPrice } from '../src/modes/goods';
import { BOX_GUNS, BOX_ROLL, rollOf, wonderChance, wondersLeft } from '../src/modes/night';
import { quote, WONDER_REFILL } from '../src/modes/nightMarket';
import { restore, snapshot } from '../src/modes/nightSave';
import type { SimEvent, WonderEvent } from '../src/sim/events';
import { FIRST_IDS, LADDER, PRIMARY_IDS, SECONDARY_IDS, WEAPON_DEFS, WEAPON_ORDER } from '../src/weapons/WeaponDefs';
import { computeStats, magOf } from '../src/weapons/Gunsmith';
import { defaultAttachments } from '../src/weapons/WeaponDefs';
import { ECHO, GLASS, isWonder, WIRE, WONDER_IDS } from '../src/weapons/WonderDefs';
import { cleanGun } from '../src/weapons/Kit';
import { config, match, run } from './helpers';
import { clear, clearing, crowd, put, range, stand, tiersFor, wear, type Range } from './range';

type Told<K extends WonderEvent['k']> = Extract<WonderEvent, { k: K }>;
const told = <K extends WonderEvent['k']>(ev: SimEvent[], k: K): Told<K>[] =>
  ev.filter((e) => e.t === 'wonder' && e.k === k) as unknown as Told<K>[];
/** Puts one into the hands and fires it at a place. */
function pull(r: Range, w: WonderId, p: [number, number, number]): void {
  const { m, a } = r;
  a.guns = [{ id: w }];
  a.weapon = w;
  const o: [number, number, number] = [a.x, a.eyeY, a.z];
  const l = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
  m.fire(a, o, [[(p[0] - o[0]) / l, (p[1] - o[1]) / l, (p[2] - o[2]) / l]], computeStats(w, defaultAttachments(w)), null);
}
const ROUNDS = [5, 30, 100, 500];

// Simulates every gun at every stage. That takes a while on a small machine
vi.setConfig({ testTimeout: 90000 });

describe('wonder guns are stronger than every normal gun', () => {
  const r = range();
  for (const round of ROUNDS)
    it(`clears a crowd faster in round ${round}, at the same overclocking`, () => {
      for (const tier of tiersFor(round)) {
        const time = (w: WeaponId, most: number) => (clear(r, round), clearing(r, w, tier, crowd(r), most));
        const slow = Math.max(...WONDER_IDS.map((w) => time(w, 6)));
        expect(slow).toBeLessThan(6);
        // As long as the slowest of the five needs, no other gun is through
        for (const w of WEAPON_ORDER) expect(time(w, slow + 0.1), `${w}, tier ${tier}`).toBeGreaterThan(slow);
      }
    });
  for (const round of ROUNDS)
    it(`hits a boss harder in round ${round}, at the same overclocking`, () => {
      for (const tier of tiersFor(round)) {
        const hard = (w: WeaponId) => (clear(r, round), wear(r, w, tier, 4));
        const best = Math.max(...WEAPON_ORDER.map(hard));
        for (const w of WONDER_IDS) expect(hard(w) / best, `${w}, tier ${tier}`).toBeGreaterThan(1.2);
      }
      // And it falls sooner, as long as it does not fall to a handful of bullets anyway
      for (const tier of tiersFor(round, [12, 4])) {
        const time = (w: WeaponId, most: number) => (clear(r, round), clearing(r, w, tier, [put(r, 2, 0, 'boss')], most));
        const slow = Math.max(...WONDER_IDS.map((w) => time(w, 9)));
        expect(slow).toBeLessThan(9);
        for (const w of WEAPON_ORDER) expect(time(w, slow + 0.1), `${w}, tier ${tier}`).toBeGreaterThan(slow);
      }
    });
  it('never lets a boss fall to a share alone', () => {
    for (const w of WONDER_IDS) {
      clear(r, 500);
      const z = put(r, 2, 0, 'boss');
      // A whole magazine without any overclocking, as far into the night as nobody gets
      const s = WEAPON_DEFS[w];
      clearing(r, w, 0, [z], (s.magSize * 60) / s.rpm);
      expect(z.alive, w).toBe(true);
      expect(z.hp / z.maxHp, w).toBeLessThan(0.99);
    }
  });
});

describe('what each of them does', () => {
  const r = range();
  it('Undertow pulls them into the middle and crushes them', () => {
    clear(r, 30);
    const z = put(r, 0, 5);
    const boss = put(r, 1, -2, 'boss');
    pull(r, 'undertow', [r.at[0], r.at[1], r.at[2]]);
    run(r.m, 0.55);
    const w = told(r.ev, 'whirl')[0];
    expect(w).toBeDefined();
    expect(Math.hypot(z.x - w.p[0], z.z - w.p[2])).toBeLessThan(4.2);
    expect(boss.hp).toBeLessThan(boss.maxHp);
    run(r.m, 2.5);
    expect(z.alive).toBe(false);
    run(r.m, 2);
    expect(r.m.wonders.whirls).toHaveLength(0);
  });
  it('Tramline needs two shots, and burns whoever crosses for twelve seconds', () => {
    clear(r, 30);
    pull(r, 'tramline', [r.at[0], r.at[1], r.at[2] - 5]);
    expect(told(r.ev, 'post')).toHaveLength(1);
    expect(r.m.wonders.wires).toHaveLength(0);
    pull(r, 'tramline', [r.at[0], r.at[1], r.at[2] + 5]);
    expect(r.m.wonders.wires).toHaveLength(1);
    expect(told(r.ev, 'wire')[0].a[1]).toBeCloseTo(r.at[1] + WIRE.high, 1);
    run(r.m, 8, () => stand(r));
    // Comes from the other side and has to pass
    const z = put(r, 5, 0);
    run(r.m, 3, () => stand(r));
    expect(z.alive).toBe(false);
    run(r.m, 1.2);
    expect(r.m.wonders.wires).toHaveLength(0);
    // Never more than three of one player
    for (let i = 0; i < 10; i++) pull(r, 'tramline', [r.at[0] + i * 0.4, r.at[1], r.at[2] + (i % 2 ? 4 : -4)]);
    expect(r.m.wonders.wires).toHaveLength(WIRE.most);
  });
  it('First Frost makes glass, and running through it breaks it on the next ones', () => {
    clear(r, 30);
    const [z, y] = [put(r, 0, 0), put(r, 1.8, 0.3)];
    for (let i = 0; i < 3; i++) pull(r, 'firstfrost', [z.x, z.y + 1, z.z]);
    expect(z.glass).toBeGreaterThan(0);
    const [x, hp] = [z.x, z.hp];
    run(r.m, 0.5);
    // Neither moves nor dies by itself
    expect([z.x, z.hp]).toEqual([x, hp]);
    y.glass = 0;
    [r.a.x, r.a.z, r.a.vx] = [z.x - 0.8, z.z, 3];
    run(r.m, 0.1);
    expect(z.alive).toBe(true);
    r.a.vx = 7;
    run(r.m, 0.4);
    expect(z.alive).toBe(false);
    expect(y.hp).toBeLessThan(y.maxHp);
    expect(told(r.ev, 'shatter').length).toBeGreaterThan(0);
  });
  it('First Frost lets glass go to pieces in the end, and only slows a boss', () => {
    clear(r, 30);
    const z = put(r, 0, 0);
    const boss = put(r, 0, 6, 'boss');
    for (let i = 0; i < 3; i++) pull(r, 'firstfrost', [z.x, z.y + 1, z.z]);
    for (let i = 0; i < 12; i++) pull(r, 'firstfrost', [boss.x, boss.y + 1.5, boss.z]);
    expect(boss.glass).toBe(0);
    expect(boss.frost).toBeGreaterThan(0.3);
    run(r.m, GLASS.time + 0.2, () => stand(r));
    expect(z.alive).toBe(false);
    expect(boss.alive).toBe(true);
  });
  it('Pinball grows with every hit, comes back beside the player and is free for whoever catches it', () => {
    clear(r, 30);
    for (let i = 0; i < 6; i++) put(r, i % 3, ((i / 3) | 0) * 2 - 1, 'brute').maxHp = 1e6;
    for (const b of r.m.horde.brains.values()) b.a.hp = 1e6;
    r.m.state.round = 1;
    pull(r, 'pinball', [r.at[0], r.at[1] + 1, r.at[2] - 1]);
    run(r.m, 0.5, () => stand(r));
    const hits = r.ev.flatMap((e) => (e.t === 'hurt' && e.by === 'p0' ? [e.dmg] : []));
    expect(hits.length).toBeGreaterThan(4);
    expect(hits[4]).toBeGreaterThan(hits[0] * 1.2);
    clear(r, 5);
    pull(r, 'pinball', [r.at[0], r.at[1] + 3, r.at[2]]);
    let ball = r.m.wonders.balls[0];
    run(r.m, 4.5, () => stand(r));
    ball = r.m.wonders.balls[0];
    expect(ball.state).toBe('lies');
    expect(Math.hypot(ball.p[0] - r.a.x, ball.p[2] - r.a.z)).toBeGreaterThan(1.5);
    expect(told(r.ev, 'catch')).toHaveLength(0);
    [r.a.x, r.a.z] = [ball.p[0], ball.p[2]];
    run(r.m, 0.05);
    expect(told(r.ev, 'catch')).toMatchObject([{ by: 'p0' }]);
    expect(r.m.wonders.balls).toHaveLength(0);
  });
  it('Encore sends out a ghost with the way and the shots of the last five seconds', () => {
    clear(r, 5);
    const { m, a } = r;
    a.guns = [{ id: 'encore' }, { id: 'argon' }];
    // Runs a little, and shoots with the other gun
    run(m, 6, (t) => {
      a.z = r.at[2] + Math.sin(t) * 3;
      a.hp = 1e9;
    });
    a.weapon = 'argon';
    const z = put(r, 0, 0);
    z.maxHp = z.hp = 1e6;
    m.fire(a, [a.x, a.eyeY, a.z], [[1, 0, 0]], computeStats('argon', defaultAttachments('argon')), null);
    const hp = z.hp;
    r.ev.length = 0;
    a.guns = [{ id: 'encore' }];
    pull(r, 'encore', [a.x + 5, a.eyeY, a.z + 5]);
    const g = told(r.ev, 'echo')[0];
    expect(g.track).toHaveLength(ECHO.time * ECHO.hz);
    // Just one at a time
    pull(r, 'encore', [a.x + 5, a.eyeY, a.z + 5]);
    expect(told(r.ev, 'echo')).toHaveLength(1);
    run(m, 5.2, () => stand(r));
    expect(told(r.ev, 'ghostshot')).toMatchObject([{ w: 'argon' }]);
    expect(z.hp).toBeLessThan(hp);
    expect(told(r.ev, 'wave').length).toBeGreaterThan(2);
    expect(m.wonders.echoes).toHaveLength(0);
  });
  it('pays for kills and not for every bite', () => {
    clear(r, 100);
    r.a.points = 0;
    const z = put(r, 0, 0);
    z.maxHp = z.hp = 1e9;
    for (let i = 0; i < 5; i++) pull(r, 'encore', [z.x, z.y + 1, z.z]);
    expect(z.hp).toBeLessThan(1e9);
    expect(z.alive ? r.a.points : 0).toBe(0);
  });
});

describe('where they come from', () => {
  it('from no list, no market and no class', () => {
    for (const list of [WEAPON_ORDER, PRIMARY_IDS, SECONDARY_IDS, FIRST_IDS, LADDER, BOX_GUNS]) expect(list.filter(isWonder)).toEqual([]);
    expect(GOODS.some((g) => WONDER_IDS.some((w) => (g.id as string).includes(w)))).toBe(false);
    const r = range();
    r.m.state.market = true;
    r.a.points = 1e9;
    for (const id of WONDER_IDS) {
      expect(cleanGun(id, 'primary', 'argon')).toBe('argon');
      expect(quote(r.m, r.a, `gun_${id}`).why).toBe('place');
      r.m.mode.buy!(r.m, r.a, `gun_${id}`);
      expect(r.a.weapon).not.toBe(id);
    }
    expect(r.a.points).toBe(1e9);
  });
  it('out of the box from round five on, more likely with every roll and with the charm', () => {
    expect(wonderChance(4, 50, 3)).toBe(0);
    expect(wonderChance(5, 0, 0)).toBeCloseTo(0.04);
    expect(wonderChance(5, 5, 0)).toBeGreaterThan(wonderChance(5, 4, 0));
    expect(wonderChance(5, 0, 2)).toBeGreaterThan(wonderChance(5, 0, 1));
    const r = range();
    const { m, a } = r;
    const st = m.world.def.zombieStations.find((s) => s.kind === 'arsenal')!;
    const rolls = (round: number, n: number): string[] => {
      m.state.round = round;
      const out: string[] = [];
      for (let i = 0; i < n; i++) {
        [a.x, a.y, a.z, a.points, a.shield] = [st.x, st.y, st.z, 1e6, 9];
        m.mode.use!(m, a, 0);
        const b = m.state.box!;
        out.push(b.w);
        if (isWonder(b.w)) expect([b.skin, m.state.dry![a.id]]).toEqual([0, 0]);
        m.state.box = undefined;
      }
      return out;
    };
    expect(rolls(4, 300).some(isWonder)).toBe(false);
    const got = rolls(5, 1500).filter(isWonder);
    expect(new Set(got).size).toBe(5);
    // With what a dry spell adds
    expect(got.length / 1500).toBeGreaterThan(0.05);
    expect(got.length / 1500).toBeLessThan(0.14);
  });
  it('one of each: what somebody holds is not in the box', () => {
    expect(wondersLeft(['argon', 'pinball', 'encore'])).toEqual(['undertow', 'tramline', 'firstfrost']);
    const m = match(config('zombies', 'yard', { bots: 0, seed: 3 }));
    const [a, b] = [m.addPlayer('a', 'A'), m.addPlayer('b', 'B')];
    m.begin();
    run(m, 3.2);
    m.state.round = 9;
    b.guns = [{ id: 'undertow' }, { id: 'pinball' }];
    const st = m.world.def.zombieStations.find((s) => s.kind === 'arsenal')!;
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      [a.x, a.y, a.z, a.points] = [st.x, st.y, st.z, 1e6];
      m.mode.use!(m, a, 0);
      seen.add(m.state.box!.w);
      m.state.box = undefined;
    }
    expect(WONDER_IDS.filter((w) => seen.has(w))).toEqual(['tramline', 'firstfrost', 'encore']);
  });
  it('rolls longer, keeps half of the tiers, and is refilled for four times the price', () => {
    const r = range();
    const { m, a } = r;
    expect(rollOf('encore')).toBeGreaterThan(BOX_ROLL + 1);
    const st = m.world.def.zombieStations.find((s) => s.kind === 'arsenal')!;
    a.gunWares.set(a.weapon, { overclock: 6 });
    [a.x, a.y, a.z] = [st.x, st.y, st.z];
    const at = m.world.def.zombieStations.indexOf(st);
    m.state.box = { at, by: a.id, w: 'encore', skin: 0, t: BOX_ROLL + 0.2 };
    m.mode.use!(m, a, 0);
    expect(a.weapon).not.toBe('encore');
    m.state.box!.t = rollOf('encore');
    m.mode.use!(m, a, 0);
    expect(a.weapon).toBe('encore');
    expect(a.tier).toBe(3);
    m.state.market = true;
    expect(quote(m, a, 'refill').price).toBe(goodPrice(goodOf('refill')!, 3) * WONDER_REFILL);
    const s = computeStats('encore', defaultAttachments('encore'));
    expect(magOf(s, 50)).toBe(magOf(s, 0));
  });
  it('stays with whoever goes on with a saved run', () => {
    const m = match(config('zombies', 'yard', { bots: 0, seed: 5 }));
    const a = m.addPlayer('p', 'P');
    m.begin();
    run(m, 3.2);
    a.guns = [{ id: 'pinball', skin: 0 }, { id: 'argon' }];
    a.weapon = 'pinball';
    a.gunWares.set('pinball', { overclock: 4, refill: 4 });
    m.state.dry = { p: 7 };
    const save = JSON.parse(JSON.stringify(snapshot(m)));
    const n = match(config('zombies', 'yard', { bots: 0, seed: 5 }));
    const b = n.addPlayer('p', 'P');
    n.begin();
    expect(restore(n, save)).toBe(true);
    expect(b).toMatchObject({ weapon: 'pinball', tier: 4 });
    expect(b.guns.map((g) => g.id)).toEqual(['pinball', 'argon']);
    expect(n.state.dry).toEqual({ p: 7 });
  });
  it('aims as quickly as the others', () => {
    const slow = Math.max(...WEAPON_ORDER.map((id) => WEAPON_DEFS[id].adsMs));
    for (const id of WONDER_IDS) expect(WEAPON_DEFS[id].adsMs, id).toBeLessThanOrEqual(Math.min(80, slow));
  });
});
