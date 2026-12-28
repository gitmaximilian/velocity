import { beforeEach, describe, expect, it, vi } from 'vitest';
import { offers, priced, suggest, type Buyer } from '../src/core/Offer';
import { applyMatch, type MatchResult } from '../src/core/Progression';
import { cleanNight, emptyProgress, loadNight, loadPick, saveNight, savePick } from '../src/core/Storage';
import { BRANCH, BRANCHES, branchPrice, buyBranch, cleanShop, noTally, scrapOf, startOf } from '../src/core/Workshop';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { GOODS, goodPrice, gunPrice, SHELVES } from '../src/modes/goods';
import { goodIcon, shelfIcon, shopIcon } from '../src/ui/icons';
import { cash, wareLine, wareName } from '../src/ui/Market';
import { branchLine } from '../src/ui/Night';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  });
});
const buyer = (o: Partial<Buyer> = {}): Buyer => ({
  points: 5000,
  round: 5,
  wares: {},
  gun: {},
  team: {},
  weapon: 'argon',
  guns: ['argon', 'pip'],
  rebate: 0,
  ammo: 1,
  kits: 0,
  armour: 0,
  ...o,
});
const of = (id: string, b: Buyer) => offers(b).find((x) => x.id === id)!;

describe('the market', () => {
  it('shows the price that the rules take, for every level', () => {
    for (const g of GOODS)
      for (const level of [0, 1, 2, 9]) {
        if (g.max !== undefined && level >= g.max) continue;
        const w = { [g.id]: level };
        const o = of(g.id, buyer({ wares: g.gun || g.team ? {} : w, gun: g.gun ? w : {}, team: g.team ? w : {}, round: 99 }));
        expect(o.price, g.id).toBe(goodPrice(g, level));
        expect(o.level).toBe(level);
      }
    expect(of('gun_karst', buyer()).price).toBe(gunPrice('karst'));
  });
  it('knows what can be bought', () => {
    expect(of('gun_argon', buyer()).state).toBe('own');
    expect(of('perk_plates', buyer({ points: 0 })).state).toBe('poor');
    expect(of('perk_plates', buyer({ points: 1e9 })).state).toBe('ok');
    for (const g of GOODS) {
      if (g.max !== undefined) {
        const w = { [g.id]: g.max };
        expect(of(g.id, buyer({ wares: w, gun: w, team: w, points: 1e12, round: 99 })).state).toBe('full');
      }
      if ((g.from ?? 1) > 1) expect(of(g.id, buyer({ points: 1e12, round: 1 })).state).toBe('later');
    }
  });
  it('takes the discount off and keeps prices round', () => {
    expect(priced(2000, 0)).toBe(2000);
    expect(priced(2000, 0.1)).toBe(1800);
    for (const o of offers(buyer({ rebate: 0.14 }))) expect(o.price % 50).toBe(0);
  });
  it('suggests three things from different shelves, and ammunition first when it runs out', () => {
    const b = buyer({ points: 20_000 });
    const s = suggest(offers(b), b);
    expect(s).toHaveLength(3);
    expect(new Set(s.map((o) => o.shelf)).size).toBe(3);
    expect(s.every((o) => o.state === 'ok')).toBe(true);
    const dry = buyer({ points: 20_000, ammo: 0.1 });
    expect(suggest(offers(dry), dry)[0].id).toBe('refill');
    const poor = buyer({ points: 0 });
    expect(suggest(offers(poor), poor).every((o) => o.state === 'poor')).toBe(true);
  });
  it('has a name, a line and a sign for everything, in both languages', () => {
    vi.stubGlobal('document', { createElementNS: () => ({ setAttribute: () => {}, innerHTML: '' }) });
    for (const o of offers(buyer({ round: 99 }))) {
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
    expect(startOf(undefined)).toMatchObject({ points: 500, perks: 0, tier: 0, contracts: 1, luck: 1, bonus: 1 });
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
