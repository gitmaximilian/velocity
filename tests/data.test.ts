import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMatch, levelOf, refreshGoals, type MatchResult } from '../src/core/Progression';
import { cleanName, emptyProgress, loadLoadout, loadProgress, loadSettings, sanitizeAttachments } from '../src/core/Storage';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { computeStats, damageAt, timeToKill } from '../src/weapons/Gunsmith';
import { defaultAttachments, WEAPON_DEFS, WEAPON_ORDER } from '../src/weapons/WeaponDefs';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => box.set(k, v),
    removeItem: (k: string) => box.delete(k),
    get length() {
      return box.size;
    },
    key: (i: number) => [...box.keys()][i] ?? null,
  });
});

describe('texts', () => {
  it('has every text in both languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
  });
  it('uses the same placeholders in both languages', () => {
    const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    for (const k of Object.keys(de) as (keyof typeof de)[]) expect(holes(en[k]), k).toEqual(holes(de[k]));
  });
});

describe('weapons', () => {
  it('kills in a fair time up close', () => {
    for (const id of WEAPON_ORDER) {
      const s = computeStats(id, defaultAttachments(id));
      const ms = timeToKill(s, 8) * 1000;
      expect(ms, id).toBeLessThan(WEAPON_DEFS[id].weaponClass === 'pistol' ? 750 : 1000);
      expect(damageAt(s, 5, true)).toBeGreaterThan(damageAt(s, 5, false));
      expect(damageAt(s, 80, false)).toBeLessThanOrEqual(damageAt(s, 5, false));
    }
  });
  it('drops attachments that do not exist', () => {
    for (const bad of [null, 7, { optic: 'hack', muzzle: {} }])
      expect(sanitizeAttachments('kestrel', bad)).toEqual(sanitizeAttachments('kestrel', {}));
  });
});

describe('saved data', () => {
  it('starts clean after broken data', () => {
    for (const k of ['velocity.settings', 'velocity.progress', 'velocity.loadout', 'velocity.settings.v2', 'velocity.progress.v2'])
      box.set(k, '{"xp":"NaN","sensitivity":-1e9,');
    expect(loadSettings().sensitivity).toBeGreaterThan(0);
    expect(loadProgress().xp).toBe(0);
    expect(WEAPON_DEFS[loadLoadout().primary]).toBeDefined();
  });
  it('cleans names', () => {
    expect(cleanName('  <img src=x>  '.repeat(4)).length).toBeLessThanOrEqual(16);
    expect(cleanName('', 'Gast')).toBe('Gast');
  });
});

describe('progress', () => {
  const r: MatchResult = {
    map: 'yard',
    mode: 'tdm',
    kills: 12,
    deaths: 4,
    assists: 3,
    heads: 5,
    shots: 100,
    hits: 40,
    won: true,
    seconds: 300,
    bestStreak: 5,
    topSpeed: 60,
    round: 0,
    slideKills: 1,
    airKills: 0,
    weaponKills: { kestrel: 30 },
  };
  it('rewards a match and unlocks camos', () => {
    const p = emptyProgress();
    refreshGoals(p);
    const w = applyMatch(p, r);
    expect(w.xp).toBeGreaterThan(200);
    expect(p.xp).toBeGreaterThanOrEqual(w.xp);
    expect(w.camos).toContainEqual({ id: 'kestrel', tier: 1 });
  });
  it('levels up without gaps', () => {
    let last = 1;
    for (let xp = 0; xp < 60_000; xp += 50) {
      const l = levelOf(xp).level;
      expect(l - last).toBeLessThanOrEqual(1);
      expect(l).toBeGreaterThanOrEqual(last);
      last = l;
    }
    expect(last).toBeGreaterThan(8);
  });
});
