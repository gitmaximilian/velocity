import { FEET } from '../src/audio/Audio';
import { PAINTERS } from '../src/view/GunArt';
import { GUN_SKINS, SERIES, seriesOf, skinCount } from '../src/view/GunSkins';
import { life, lifeHit, lifeShot, lifeShow, lifeTick } from '../src/view/SkinLife';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyMatch, levelOf, OUTFITS, outfitOf, refreshGoals, seriesBonus, type MatchResult } from '../src/core/Progression';
import { decodeRun, encodeRun } from '../src/core/runLink';
import {
  classOf,
  cleanLoadout,
  cleanName,
  emptyProgress,
  loadLoadout,
  loadProgress,
  loadSettings,
  sanitizeAttachments,
  saveLoadout,
  saveProgress,
} from '../src/core/Storage';
import type { WeaponAttachments, WeaponId } from '../src/core/types';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { computeStats, damageAt, timeToKill } from '../src/weapons/Gunsmith';
import { defaultClasses, cleanSkin, KNIFE_COUNT, SKIN_MAX } from '../src/weapons/Kit';
import { KNIVES } from '../src/view/Knife';
import { KNIFE_SKINS } from '../src/view/KnifeFinish';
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
      expect(sanitizeAttachments('argon', bad)).toEqual(sanitizeAttachments('argon', {}));
  });
});

describe('saved data', () => {
  it('starts clean after broken data', () => {
    for (const k of ['velocity.settings', 'velocity.progress', 'velocity.loadout', 'velocity.settings.v2', 'velocity.progress.v2'])
      box.set(k, '{"xp":"NaN","sensitivity":-1e9,');
    expect(loadSettings().sensitivity).toBeGreaterThan(0);
    expect(loadProgress().xp).toBe(0);
    expect(WEAPON_DEFS[classOf(loadLoadout()).primary]).toBeDefined();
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
    weaponKills: { argon: 30 },
  };
  it('pays more for every win in a row and starts again after a loss', () => {
    const p = emptyProgress();
    const part = (x: Partial<MatchResult>) => applyMatch(p, { ...r, ...x }).parts.find(([k]) => k === 'series')?.[1] ?? 0;
    expect(part({})).toBe(0);
    const second = part({});
    const third = part({});
    expect(second).toBeGreaterThan(0);
    expect(third).toBeGreaterThan(second);
    // A run against the clock has nothing to do with it
    part({ mode: 'parcours', won: false });
    expect(p.series).toBe(3);
    part({ won: false });
    expect(p.series).toBe(0);
    expect(part({})).toBe(0);
    expect(seriesBonus(50)).toBe(0.5);
  });
  it('adds up what it shows', () => {
    const w = applyMatch(emptyProgress(), r);
    expect(w.parts.reduce((n, [, x]) => n + x, 0)).toBe(w.xp);
  });
  it('hands out outfits with the levels and never before', () => {
    const p = emptyProgress();
    expect(outfitOf(p)).toBe(0);
    p.outfit = 1;
    expect(outfitOf(p)).toBe(0);
    let got: number[] = [];
    for (let i = 0; i < 20 && !got.length; i++) got = applyMatch(p, r).outfits;
    expect(got).toEqual([1]);
    expect(outfitOf(p)).toBe(1);
    p.outfit = 99;
    expect(outfitOf(p)).toBe(0);
    expect(OUTFITS[0].level).toBe(1);
  });
  it('reports a record only when there was something to beat', () => {
    const p = emptyProgress();
    expect(applyMatch(p, r).records).toEqual([]);
    expect(applyMatch(p, r).records).toEqual([]);
    expect(applyMatch(p, { ...r, kills: 20, bestStreak: 9 }).records).toEqual(['map', 'streak']);
  });
  it('rewards a match and counts what every gun did', () => {
    const p = emptyProgress();
    refreshGoals(p);
    const w = applyMatch(p, r);
    expect(w.xp).toBeGreaterThan(200);
    expect(p.xp).toBeGreaterThanOrEqual(w.xp);
    expect(p.mastery.argon).toBe(r.weaponKills.argon);
    expect(p.skins).toEqual({});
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

describe('shared runs', () => {
  const path = Array.from({ length: 450 }, (_, i) => [Math.round(Math.sin(i / 20) * 2000) / 100, 0.05, Math.round(i * 8) / 100]).flat();
  const run = { map: 'yard' as const, name: 'Max. 1', time: 45.2, path };
  it('come back the same from a short link', async () => {
    const code = await encodeRun(run);
    expect(code.length).toBeLessThan(2500);
    expect(await decodeRun(code)).toEqual(run);
  });
  it('refuse damaged or hostile links', async () => {
    const code = await encodeRun(run);
    for (const bad of [
      '',
      '1.yard.4520',
      code.replace('yard', 'custom'),
      code.replace('4520', '-1'),
      code.slice(0, -40),
      code.replace(/^1/, '2'),
    ])
      expect(await decodeRun(bad)).toBeNull();
  });
});

describe('parts', () => {
  const build = (id: WeaponId, p: Partial<WeaponAttachments>) => computeStats(id, { ...defaultAttachments(id), ...p });
  it('offers every sight on every gun, one of them without zoom', () => {
    for (const id of WEAPON_ORDER)
      for (const optic of ['iron', 'lv', 'lvt', 'reflex', 'holo', 'mid', 'thermal', 'scope'] as const) {
        expect(sanitizeAttachments(id, { optic }).optic).toBe(optic);
        expect(build(id, { optic }).zoom).toBe(
          { iron: 1.1, lv: 1, lvt: 1, reflex: 1.2, holo: 1.4, mid: 2.6, thermal: 2, scope: 5.5 }[optic]
        );
      }
  });
  it('makes a sniper rifle quicker with a small sight', () => {
    expect(build('monarch', { optic: 'lv' }).adsMs).toBeLessThan(build('monarch', { optic: 'scope' }).adsMs - 10);
  });
  it('aims almost at once with every gun, heavy parts included', () => {
    for (const id of WEAPON_ORDER) {
      expect(build(id, {}).adsMs).toBeLessThanOrEqual(130);
      expect(build(id, { optic: 'scope', muzzle: 'suppressor', barrel: 'heavy', magazine: 'extended' }).adsMs).toBeLessThanOrEqual(165);
    }
  });
  it('asks a little more time for the open thermal sight than for the plain dot, on every gun', () => {
    for (const id of WEAPON_ORDER) {
      const [dot, warm] = [build(id, { optic: 'lv' }), build(id, { optic: 'lvt' })];
      expect(warm.adsMs).toBeGreaterThan(dot.adsMs);
      expect(warm.adsMs).toBeGreaterThanOrEqual(35);
      expect(warm.adsMs).toBeLessThanOrEqual(130);
      expect(warm.moveMult).toBeLessThan(dot.moveMult);
      // Bots carry the standard parts, so they never get it
      expect(defaultAttachments(id).optic).not.toBe('lvt');
    }
  });
  it('lets a built sidearm keep up with a rifle in the open and move faster', () => {
    const gun = build('pip', { optic: 'lv', barrel: 'heavy', trigger: 'light', magazine: 'extended', muzzle: 'compensator' });
    const rifle = build('argon', {});
    expect(timeToKill(gun, 35)).toBeLessThan(timeToKill(rifle, 35) * 1.05);
    expect(gun.moveMult).toBeGreaterThan(rifle.moveMult);
    expect(gun.magSize).toBeGreaterThan(24);
  });
  it('gives every kind of gun a distance where it is the best one', () => {
    const best = (cls: string, d: number) =>
      Math.min(...WEAPON_ORDER.filter((id) => WEAPON_DEFS[id].weaponClass === cls).map((id) => timeToKill(build(id, {}), d)));
    expect(best('smg', 8)).toBeLessThan(best('ar', 8));
    expect(best('ar', 20)).toBeLessThan(best('smg', 20));
    expect(best('ar', 20)).toBeLessThan(best('lmg', 20));
    expect(best('dmr', 45)).toBeLessThan(best('ar', 45));
  });
  it('allows a class of two different sidearms and never the same one twice', () => {
    const l = cleanLoadout({
      active: 0,
      classes: [
        { primary: 'pip', secondary: 'pip' },
        { primary: 'baron', secondary: 'trey' },
      ],
    });
    expect(l.classes[0].primary).toBe('pip');
    expect(l.classes[0].secondary).not.toBe('pip');
    expect([l.classes[1].primary, l.classes[1].secondary]).toEqual(['baron', 'trey']);
  });
});

describe('a knife for each class', () => {
  const knives = () => loadLoadout().classes.map((c) => c.knife);
  const same = (kind: number, skin: number) => Array.from({ length: 5 }, () => ({ kind, skin }));
  const old = () => defaultClasses().map(({ knife: _, ...c }) => c);

  it('knows how many models and finishes there are', () => {
    expect(KNIFE_COUNT).toEqual({ kind: KNIVES.length, skin: KNIFE_SKINS.length });
  });
  it('gives new players five different ones', () => {
    expect(new Set(knives().map((k) => `${k.kind}.${k.skin}`)).size).toBe(5);
    expect(new Set(knives().map((k) => k.kind)).size).toBe(KNIVES.length);
    expect(cleanLoadout(null).classes.map((c) => c.knife)).toEqual(knives());
  });
  it('hands the one knife of an old save to every class and leaves the rest alone', () => {
    box.set('velocity.classes.v1', JSON.stringify({ active: 2, classes: old().map((c) => ({ ...c, name: 'Mine', primary: 'hush' })) }));
    box.set('velocity.progress.v1', JSON.stringify({ xp: 500, knife: { kind: 2, skin: 6 } }));
    const l = loadLoadout();
    expect(l.classes.map((c) => c.knife)).toEqual(same(2, 6));
    expect([l.active, l.classes[3].name, l.classes[3].primary]).toEqual([2, 'Mine', 'hush']);
    // Each class has its own copy
    l.classes[0].knife.kind = 1;
    expect(l.classes[1].knife.kind).toBe(2);
  });
  it('keeps the old knife when only the progress is saved afterwards', () => {
    box.set('velocity.classes.v1', JSON.stringify({ active: 0, classes: old() }));
    box.set('velocity.progress.v1', JSON.stringify({ xp: 500, knife: { kind: 1, skin: 4 } }));
    loadLoadout();
    const p = loadProgress();
    expect(p.xp).toBe(500);
    saveProgress(p);
    expect(box.get('velocity.progress.v1')).not.toContain('knife');
    expect(knives()).toEqual(same(1, 4));
  });
  it('takes the old knife over without stored classes and with the single loadout before them', () => {
    box.set('velocity.progress.v1', JSON.stringify({ knife: { kind: 2, skin: 3 } }));
    expect(knives()).toEqual(same(2, 3));
    box.delete('velocity.classes.v1');
    box.set('velocity.loadout.v2', JSON.stringify({ primary: 'hush', secondary: 'pip', book: {} }));
    expect(knives()).toEqual(same(2, 3));
    expect(loadLoadout().classes[0].primary).toBe('hush');
  });
  it('replaces broken values only', () => {
    const d = defaultClasses().map((c) => c.knife);
    const bad = [{ kind: 9, skin: 2 }, { kind: 1, skin: -1 }, { kind: '2', skin: 1.5 }, 'karambit', null];
    const l = cleanLoadout({ classes: bad.map((knife) => ({ knife })) });
    expect(l.classes.map((c) => c.knife)).toEqual([{ kind: d[0].kind, skin: 2 }, { kind: 1, skin: d[1].skin }, d[2], d[3], d[4]]);
    box.set('velocity.progress.v1', JSON.stringify({ knife: { kind: 7, skin: 5 } }));
    expect(knives()).toEqual(same(0, 5));
  });
  it('keeps a choice for each class, whatever an old save still says', () => {
    box.set('velocity.progress.v1', JSON.stringify({ knife: { kind: 0, skin: 0 } }));
    const l = loadLoadout();
    l.classes[1].knife = { kind: 2, skin: 8 };
    l.classes[4].knife.skin = 7;
    saveLoadout(l);
    const none = { kind: 0, skin: 0 };
    expect(knives()).toEqual([none, { kind: 2, skin: 8 }, none, none, { kind: 0, skin: 7 }]);
  });
});

describe('skins', () => {
  it('gives every gun five of its own with names nobody else has', () => {
    const names = WEAPON_ORDER.flatMap((id) => {
      expect(GUN_SKINS[id]).toHaveLength(5);
      return GUN_SKINS[id].map(([name, art, colors]) => {
        expect(PAINTERS[art]).toBeTypeOf('function');
        for (const c of colors) expect(c).toMatch(/^#[0-9a-f]{6}$/);
        return name;
      });
    });
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('the series of skins', () => {
  it('fits every gun and every knife and has a name in both languages', () => {
    for (const id of WEAPON_ORDER) {
      expect(skinCount(id)).toBe(SKIN_MAX);
      for (let i = 1; i <= SKIN_MAX; i++) expect(GUN_SKINS[id][i - 1]?.[0] ?? seriesOf(id, i)?.id).toBeTruthy();
    }
    expect(KNIFE_SKINS.filter((k) => k.series).map((k) => k.series)).toEqual(SERIES);
    for (const words of [de, en] as unknown as Record<string, string>[]) {
      const names = KNIFE_SKINS.map((k, i) => words[k.series ? `series_${k.series.id}` : `skin_${i}`]);
      for (const n of names) expect(n).toBeTruthy();
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it('moves on its own, answers to shots and hits, and slows down while aiming', () => {
    const t = life.uLifeT.value;
    lifeTick(0.5, 0, false);
    const free = life.uLifeT.value - t;
    lifeTick(0.5, 1, false);
    expect(life.uLifeT.value - t - free).toBeLessThan(free / 2);
    lifeShot();
    expect(life.uShot.value).toBe(0);
    for (let i = 0; i < 10; i++) lifeHit();
    for (let i = 0; i < 60; i++) lifeTick(1 / 60, 0, false);
    expect(life.uStreak.value).toBeGreaterThan(0.9);
  });
  it('stands still with reduced motion', () => {
    lifeTick(0.1, 0, true);
    const was = Object.values(life).map((u) => u.value);
    for (const f of [() => lifeTick(1, 0, true), () => (lifeShot(), lifeTick(1, 0, true)), () => lifeShow(3, true)]) {
      f();
      expect(Object.values(life).map((u) => u.value)).toEqual(was);
    }
  });
  it('takes only numbers of skins from others', () => {
    expect([1, SKIN_MAX].map(cleanSkin)).toEqual([1, SKIN_MAX]);
    for (const v of [0, -1, SKIN_MAX + 1, 1.5, '3', null, undefined, NaN]) expect(cleanSkin(v)).toBe(0);
  });
});

describe('footsteps', () => {
  const level = (feet: keyof typeof FEET, d: number) =>
    d > FEET[feet].reach
      ? 0
      : (FEET[feet].gain * FEET[feet].ref) / (FEET[feet].ref + 1.15 * (Math.max(d, FEET[feet].ref) - FEET[feet].ref));
  it('an opponent stands out from the own side at every distance', () => {
    for (let d = 1; d < 38; d++) expect(level('foe', d)).toBeGreaterThan(level('ally', d) * 2);
  });
  it('an opponent at fifteen metres is louder than your own feet', () => {
    expect(level('foe', 15)).toBeGreaterThan(FEET.own.gain);
  });
});
