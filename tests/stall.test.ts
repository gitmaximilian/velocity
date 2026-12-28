import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EFFECT, offers, suggest } from '../src/core/Offer';
import { applyMatch, type MatchResult } from '../src/core/Progression';
import { cleanNight, emptyProgress, loadNight, loadPick, saveNight, savePick } from '../src/core/Storage';
import { BRANCH, BRANCHES, branchPrice, buyBranch, cleanShop, headOf, noTally, scrapOf, startOf } from '../src/core/Workshop';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { GOODS, SHELVES, type GoodId, type WareId } from '../src/modes/goods';
import { headStart, sell } from '../src/modes/nightMarket';
import { fireRate, grenadeCap, greedOf, handSpeed, loot, maxHpOf, powerOf, reachOf, tierOf } from '../src/modes/nightPerks';
import { RULES } from '../src/modes/nightRules';
import type { Actor } from '../src/sim/Actor';
import { ZOMBIES } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { goodIcon, shelfIcon, shopIcon } from '../src/ui/icons';
import { cash, wareLine, wareName } from '../src/ui/Market';
import { branchLine } from '../src/ui/Night';
import { config, match } from './helpers';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  });
});
/** A night in its break, where the market is open everywhere. */
function stall(points = 5000, round = 5): { m: Match; a: Actor } {
  const m = match(config('zombies', 'yard', { bots: 0, seed: 5 }));
  const a = m.addPlayer('p', 'P');
  m.begin();
  Object.assign(m.state, { phase: 'live', round, market: true, waitNext: 20 });
  a.points = points;
  return { m, a };
}
const of = (id: string, { m, a }: { m: Match; a: Actor }) => offers(m, a).find((x) => x.id === id)!;

describe('the market', () => {
  it('shows the price that is really taken, for the first levels of everything', () => {
    const n = stall(1e9, 99);
    const floor = n.m.nav.nodes.filter((_, i) => n.m.nav.open[i]);
    for (const id of [...GOODS.map((g) => g.id), 'gun_karst'] as WareId[]) {
      n.a.grenades = 0;
      for (let i = 0; i < 3; i++) {
        // Mines and sentries need floor around them, and one place only has so much of it
        const p = floor[(i * 60) % floor.length];
        n.a.revive(p.x, p.y, p.z, 0);
        const o = of(id, n);
        if (o.state !== 'ok') break;
        const before = n.a.points;
        expect(sell(n.m, n.a, id), id).toBe(true);
        expect(before - n.a.points, id).toBe(o.price);
        if (!o.spent && o.shelf !== 'guns') expect(of(id, n).level, id).toBe(o.level + 1);
      }
    }
  });
  it('knows what can be bought', () => {
    expect(of(`gun_${stall().a.weapon}`, stall()).state).toBe('own');
    expect(of('perk_plates', stall(0)).state).toBe('poor');
    expect(of('perk_plates', stall(1e9)).state).toBe('ok');
    const full = stall(1e9, 99);
    full.a.wares.perk_plates = 5;
    expect(of('perk_plates', full).state).toBe('full');
    expect(of('call_gunship', stall(1e9, 2))).toMatchObject({ state: 'later', from: 10 });
  });
  it('takes the discount of the workshop off', () => {
    const n = stall();
    const { price } = of('power', n);
    n.m.state.terms = { cheaper: startOf({ rebate: 5 }).rebate };
    expect(of('power', n).price).toBe(Math.round(price * 0.9));
  });
  it('says what the goods really do', () => {
    const { m, a } = stall();
    const at = (id: GoodId, n: number) => {
      a.wares = { [id]: n };
      return EFFECT[id]!(n, 5);
    };
    for (const n of [1, 2, 3]) {
      expect(100 + at('perk_plates', n)).toBe(maxHpOf(a));
      expect(1 + at('perk_hands', n) / 100).toBeCloseTo(handSpeed(a));
      expect(1 + at('perk_tempo', n) / 100).toBeCloseTo(fireRate(a));
      expect(at('perk_magnet', n)).toBeCloseTo(reachOf(a));
      expect(at('perk_scavenger', n) / 100).toBeCloseTo(loot(a));
      expect(at('perk_grenadier', n)).toBe(grenadeCap(a));
      expect(100 + at('vital', n)).toBe(maxHpOf(a));
      expect(Math.abs(1 + at('power', n) / 100 - powerOf(a))).toBeLessThan(0.006);
      expect(Math.abs(1 + at('greed', n) / 100 - greedOf(a))).toBeLessThan(0.006);
      expect(1 + at('reflex', n) / 100).toBeCloseTo(handSpeed(a));
    }
    a.armour = 0;
    a.points = 1e6;
    expect(sell(m, a, 'armour')).toBe(true);
    expect(a.armour).toBe(EFFECT.armour!(1, m.state.round));
  });
  it('suggests three things from different shelves, and ammunition first when it runs out', () => {
    const { m, a } = stall(20_000);
    const s = suggest(offers(m, a), a, 1);
    expect(s).toHaveLength(3);
    expect(new Set(s.map((o) => o.shelf)).size).toBe(3);
    expect(s.every((o) => o.state === 'ok')).toBe(true);
    expect(suggest(offers(m, a), a, 0.1)[0].id).toBe('refill');
    a.points = 0;
    expect(suggest(offers(m, a), a, 1).every((o) => o.state === 'poor')).toBe(true);
  });
  it('has a name, a line and a sign for everything, in both languages', () => {
    vi.stubGlobal('document', { createElementNS: () => ({ setAttribute: () => {}, innerHTML: '' }) });
    const { m, a } = stall(5000, 99);
    for (const o of offers(m, a)) {
      expect(wareName(o.id), o.id).not.toMatch(/_/);
      expect(wareLine(o), o.id).not.toMatch(/_|\{|undefined|NaN/);
    }
    for (const lang of [en, de] as Record<string, string>[]) {
      for (const g of GOODS) expect(lang[`g_${g.id}`] && lang[`gd_${g.id}`], g.id).toBeTruthy();
      for (const s of SHELVES) expect(lang[`sh_${s}`]).toBeTruthy();
      for (const b of BRANCHES) expect(lang[`w_${b}`] && lang[`wd_${b}`]).toBeTruthy();
    }
    for (const g of GOODS) expect(goodIcon(g.id)).toBeTruthy();
    for (const s of SHELVES) expect(shelfIcon(s)).toBeTruthy();
    for (const b of BRANCHES) expect(shopIcon(b)).toBeTruthy();
  });
  it('writes large sums short', () => {
    expect(cash(999)).toBe('999');
    expect(cash(99_999)).toBe('99,999');
    expect(cash(184_000)).toMatch(/^184\s?k$/);
    expect(cash(1_284_500).length).toBeLessThan(6);
  });
});

describe('the workshop', () => {
  it('gets more expensive with every level and ends where it should', () => {
    for (const b of BRANCHES) {
      const { max } = BRANCH[b];
      let last = 0;
      for (let n = 0; n < Math.min(max ?? 60, 60); n++) {
        const p = branchPrice(b, n)!;
        expect(p, `${b} ${n}`).toBeGreaterThanOrEqual(last);
        last = p;
      }
      if (max !== undefined) expect(branchPrice(b, max)).toBeNull();
    }
    expect(BRANCHES.filter((b) => BRANCH[b].max === undefined)).toEqual(['craft']);
  });
  it('sells one level at a time and only for enough scrap', () => {
    const cost = branchPrice('purse', 0)!;
    expect(buyBranch(cost - 1, {}, 'purse')).toBeNull();
    const shop = {};
    expect(buyBranch(cost + 7, shop, 'purse')).toEqual({ scrap: 7, shop: { purse: 1 } });
    expect(shop).toEqual({});
    expect(buyBranch(1e9, { contract: 1 }, 'contract')).toBeNull();
  });
  it('keeps levels from others within what can be built', () => {
    expect(cleanShop(null)).toEqual({});
    expect(cleanShop({ purse: 1e9, rebate: -3, luck: 'x', craft: 2.9, gun: NaN, foo: 4 })).toEqual({ purse: BRANCH.purse.max, craft: 2 });
    expect(startOf({ rebate: 99 }).rebate).toBeLessThanOrEqual(0.2);
    expect(startOf(undefined)).toMatchObject({ points: 500, perks: 0, tier: 0, contracts: 1, luck: 0, bonus: 1 });
  });
  it('pays more for later rounds and shifts, and nothing for nothing', () => {
    expect(scrapOf(noTally())).toEqual({ total: 0, parts: [] });
    const pay = (rounds: number, shifts = 0) => scrapOf({ ...noTally(), rounds, shifts }).total;
    expect(pay(20) - pay(19)).toBeGreaterThan(pay(2) - pay(1));
    expect(pay(0, 2) - pay(0, 1)).toBeGreaterThan(pay(0, 1));
    const all = scrapOf({ rounds: 12, bosses: 2, contracts: 3, shifts: 1 });
    expect(all.parts.reduce((s, [, n]) => s + n, 0)).toBe(all.total);
  });
  it('says what the next level brings', () => {
    expect(branchLine('purse', 0)).toBe('Begin with 750 points');
    expect(branchLine('purse', 1)).toBe('Begin with 750 → 1,000 points');
    expect(branchLine('luck', BRANCH.luck.max!)).not.toContain('→');
  });
});

describe('the start of a run', () => {
  it('begins with what was built, and only with that', () => {
    const n = stall(500, 1);
    headStart(
      n.m,
      n.a,
      headOf({ purse: 2, perk: 2, gun: 1, rebate: 5, pause: 2, contract: 1, luck: 3 }, () => 0)
    );
    expect(n.a.points).toBe(1000);
    expect(Object.values(n.a.wares)).toEqual([1, 1]);
    expect(tierOf(n.a)).toBe(1);
    expect(n.m.state.terms).toEqual({ cheaper: 0.1, rest: 6, luck: 3, second: true });
    const plain = stall(500, 1);
    headStart(
      plain.m,
      plain.a,
      headOf(undefined, () => 0)
    );
    expect(plain.a).toMatchObject({ points: 500, wares: {} });
    expect(tierOf(plain.a)).toBe(0);
  });
  it('pays more for every level of craft', () => {
    const { m, a } = stall();
    const plain = m.mode.pay!(m, a, 1000);
    a.kit = { ...a.kit!, shop: { craft: 10 } };
    expect(m.mode.pay!(m, a, 1000)).toBe(Math.round(plain * 1.2));
  });
});

describe('what stays after a night shift', () => {
  const run = {
    cfg: { mapId: 'yard', mode: 'zombies', difficulty: 'veteran', bots: 0, time: 'night', seed: 5 },
    round: 27,
    at: 1000,
    tally: { rounds: 26, bosses: 5, contracts: 4, shifts: 2 },
    earned: 90_000,
    data: { a: 1 },
  };
  it('comes back the way it was stored', () => {
    const book = { scrap: 40, shop: { purse: 2 }, runs: { yard: run } } as ReturnType<typeof loadNight>;
    saveNight(book);
    expect(loadNight()).toEqual(book);
  });
  it('forgets broken runs and numbers, and nothing else', () => {
    expect(cleanNight('x')).toEqual({ scrap: 0, shop: {}, runs: {} });
    const c = cleanNight({
      scrap: -5,
      shop: { purse: 3 },
      runs: { yard: run, metro: run, summit: null, skydeck: { ...run, cfg: { ...run.cfg, mapId: 'skydeck' }, data: null } },
    });
    expect(c.scrap).toBe(0);
    expect(c.shop).toEqual({ purse: 3 });
    expect(Object.keys(c.runs)).toEqual(['yard']);
    // Nobody finished more shifts than rounds
    const t = cleanNight({ runs: { yard: { ...run, tally: { rounds: 1e9, bosses: 'x', contracts: 2, shifts: 1e9 } } } }).runs.yard!.tally;
    expect(t).toEqual({ rounds: 27, bosses: 0, contracts: 2, shifts: 27 });
  });
  it('starts new players with the night shift and leaves the choice of others alone', () => {
    const maps = ['gemeindebau', 'yard'] as const;
    expect(loadPick(false, maps)).toMatchObject({ mode: 'zombies', time: 'night' });
    expect(loadPick(true, maps)).toMatchObject({ mode: 'tdm', time: 'day' });
    savePick({ mapId: 'yard', mode: 'duel', difficulty: 'recruit', bots: 1, time: 'dusk', seed: 9 });
    expect(loadPick(false, maps)).toMatchObject({ mapId: 'yard', mode: 'duel', difficulty: 'recruit', time: 'dusk' });
    box.set('velocity.pick.v1', JSON.stringify({ mapId: 'nowhere', mode: 'tutorial', difficulty: 7 }));
    expect(loadPick(false, maps)).toMatchObject({ mapId: 'gemeindebau', mode: 'zombies', difficulty: 'mercenary' });
  });
  it('keeps the best round, shifts and points of each map', () => {
    const p = emptyProgress();
    const r = (round: number, shift: number, points: number): MatchResult => ({
      map: 'yard',
      mode: 'zombies',
      kills: 1,
      deaths: 1,
      assists: 0,
      heads: 0,
      shots: 1,
      hits: 1,
      won: false,
      seconds: 60,
      bestStreak: 1,
      topSpeed: 10,
      slideKills: 0,
      airKills: 0,
      weaponKills: {},
      round,
      shift,
      points,
    });
    expect(applyMatch(p, r(9, 1, 4000)).records).not.toContain('points');
    expect(applyMatch(p, r(7, 2, 5000.5)).records).toEqual(expect.arrayContaining(['shift', 'points']));
    expect(p.maps.yard).toMatchObject({ round: 9, shift: 2, points: 5000 });
  });
});

describe('names in the night', () => {
  it('has one for every kind, trait and boss, in both languages', () => {
    for (const lang of [en, de] as Record<string, string>[]) {
      for (const k of Object.keys(ZOMBIES)) if (k !== 'boss') expect(lang[`z_${k}`], k).toBeTruthy();
      for (const x of ['armoured', 'burning', 'frozen', 'split', 'warden', 'healer']) expect(lang[`tr_${x}`], x).toBeTruthy();
      expect(new Set(['boss_name', 'boss_1', 'boss_2', 'boss_3'].map((k) => lang[k])).size).toBe(4);
      for (const r of RULES) expect(lang[`mu_${r}`], r).toBeTruthy();
    }
  });
});
