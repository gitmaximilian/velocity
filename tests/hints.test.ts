import { beforeEach, describe, expect, it, vi } from 'vitest';
import { behind, type Eye } from '../src/core/Behind';
import { HINT_LEAST, HINT_REST, HINT_TIME, HINTS, Hints, type HintId } from '../src/core/Hints';
import { cleanHints, emptyProgress, knowsNight, loadHints, saveHints } from '../src/core/Storage';
import { BRANCHES, BRANCH } from '../src/core/Workshop';
import { setLang } from '../src/i18n';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { Actor, HIT_AT, type Doing, type ZombieKind } from '../src/sim/Actor';
import { ZOMBIES } from '../src/sim/Horde';
import { fallLine, nextBranch } from '../src/ui/Night';
import { Rig } from './rig';
import { config } from './helpers';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => box.get(k) ?? null,
    setItem: (k: string, v: string) => void box.set(k, v),
    removeItem: (k: string) => void box.delete(k),
  });
});
const DT = 1 / 20;
const all = new Set<HintId>(HINTS);
/** Runs for some seconds and lists every line that appeared, in order. */
function show(hints: Hints, seconds: number, due: ReadonlySet<HintId> = all, fight = false): HintId[] {
  const out: HintId[] = [];
  let was = hints.now;
  for (let t = 0; t < seconds; t += DT) {
    const now = hints.step(DT, due, fight);
    if (now && now !== was) out.push(now);
    was = now;
  }
  return out;
}

describe('lines of the first nights', () => {
  it('shows each of them once ever, one after the other with a rest between', () => {
    const hints = new Hints(loadHints(), saveHints);
    let blank = HINT_REST;
    const seen: HintId[] = [];
    let was: HintId | null = null;
    for (let t = 0; t < 120; t += DT) {
      const now = hints.step(DT, all, false);
      if (now && now !== was) {
        // Never from one straight to the next
        expect(was).toBeNull();
        expect(blank).toBeGreaterThan(HINT_REST - 2 * DT);
        seen.push(now);
      }
      blank = now ? 0 : blank + DT;
      was = now;
    }
    expect(seen).toEqual([...HINTS]);
    // Another night, another visit
    expect(show(new Hints(loadHints(), saveHints), 60)).toEqual([]);
  });
  it('goes after a few seconds, when it is done, and when its moment is over', () => {
    const boards = new Set<HintId>(['boards']);
    const long = new Hints(new Set(), () => {});
    long.step(DT, boards, false);
    show(long, HINT_TIME - 0.5, boards);
    expect(long.now).toBe('boards');
    show(long, 1, boards);
    expect(long.now).toBeNull();

    const done = new Hints(new Set(), () => {});
    done.step(DT, boards, false);
    done.learn('boards');
    expect(done.now).toBeNull();

    const away = new Hints(new Set(), () => {});
    away.step(DT, boards, false);
    show(away, HINT_LEAST - 0.5, new Set());
    expect(away.now).toBe('boards');
    show(away, 1, new Set());
    expect(away.now).toBeNull();
  });
  it('stays silent in a fight, and leaves when one begins', () => {
    const hints = new Hints(new Set(), () => {});
    expect(show(hints, 20, all, true)).toEqual([]);
    expect(hints.step(DT, all, false)).toBe('mate');
    expect(hints.step(DT, all, true)).toBeNull();
  });
  it('says nothing about what somebody has done already', () => {
    const hints = new Hints(loadHints(), saveHints);
    hints.learn('market');
    expect(show(hints, 20, new Set(['market']))).toEqual([]);
    expect([...loadHints()]).toEqual(['market']);
  });
  it('is off for whoever knows the night', () => {
    const p = emptyProgress();
    expect(knowsNight(p)).toBe(false);
    p.maps.yard = { parcours: null, round: 4, kills: 0 };
    expect(knowsNight(p)).toBe(false);
    p.maps.yard.round = 12;
    expect(knowsNight(p)).toBe(true);
    const q = emptyProgress();
    q.history = Array.from({ length: 5 }, () => ({ d: 0, map: 'yard', mode: 'zombies', kills: 0, deaths: 1, acc: 0, top: 0, won: false }));
    expect(knowsNight(q)).toBe(true);
    const seen = new Set<HintId>();
    expect(show(new Hints(seen, () => {}, true), 60)).toEqual([]);
    expect(seen.size).toBe(0);
  });
  it('keeps only names that exist out of stored data', () => {
    for (const bad of [null, 'x', 7, {}, { boards: true }]) expect(cleanHints(bad).size).toBe(0);
    expect([...cleanHints(['boards', 'boards', 'nonsense', 3, null])]).toEqual(['boards']);
    box.set('velocity.hints.v1', '{broken');
    expect(loadHints().size).toBe(0);
  });
  it('has a text for each one, with a place for the key where there is one', () => {
    for (const lang of [en, de] as Record<string, string>[])
      for (const id of HINTS) {
        expect(lang[`hint_${id}`], id).toBeTruthy();
        expect(lang[`hint_${id}`].includes('{key}'), id).toBe(id !== 'job' && id !== 'boss');
      }
  });
});

/** Looks along -z, 90 degrees wide. */
const eye: Eye = { x: 0, y: 0, z: 0, yaw: 0, half: Math.PI / 4 };
/** A zombie at an angle clockwise from straight ahead, that looks at the eye. */
function foe(angle: number, dist = 1.1, o: { kind?: ZombieKind; doing?: Doing | null; t?: number; turn?: number } = {}): Actor {
  const a = new Actor(`z${angle}`, 'zombie');
  a.zombie = o.kind ?? 'walker';
  a.alive = true;
  a.x = Math.sin(angle) * dist;
  a.z = -Math.cos(angle) * dist;
  a.yaw = Math.atan2(a.x, a.z) + (o.turn ?? 0);
  a.doing = o.doing === undefined ? 'swing' : o.doing;
  a.attackT = o.t ?? HIT_AT + 0.3;
  return a;
}
const free = () => true;
const sees = (...list: Actor[]) => behind(eye, list, null, free);

describe('a blow from behind', () => {
  it('warns of threats outside the picture, and only of those', () => {
    for (const angle of [Math.PI, Math.PI / 2, -Math.PI / 2, 2.4, -2.4]) expect(sees(foe(angle)), `${angle}`).not.toBeNull();
    for (const angle of [0, 0.5, -0.5, 0.8]) expect(sees(foe(angle)), `${angle}`).toBeNull();
    expect(sees()).toBeNull();
  });
  it('waits for the raised arm and ends with the blow', () => {
    expect(sees(foe(Math.PI, 1.1, { doing: null }))).toBeNull();
    expect(sees(foe(Math.PI, 1.1, { doing: 'board' }))).toBeNull();
    expect(sees(foe(Math.PI, 1.1, { t: HIT_AT }))).toBeNull();
  });
  it('leaves out who is too far, on another floor, behind a wall, dead or busy with somebody else', () => {
    expect(sees(foe(Math.PI, ZOMBIES.walker.reach + 1))).toBeNull();
    const up = foe(Math.PI);
    up.y = 3;
    expect(sees(up)).toBeNull();
    expect(behind(eye, [foe(Math.PI)], null, () => false)).toBeNull();
    const dead = foe(Math.PI);
    dead.alive = false;
    expect(sees(dead)).toBeNull();
    expect(sees(foe(Math.PI, 1.1, { turn: Math.PI }))).toBeNull();
  });
  it('picks the first blow, and stays with it', () => {
    const [soon, late] = [foe(Math.PI, 1.1, { t: HIT_AT + 0.1 }), foe(2, 1.1, { t: HIT_AT + 0.4 })];
    expect(sees(late, soon)).toBe(soon);
    expect(behind(eye, [soon, late], late, free)).toBe(late);
    late.attackT = 0;
    expect(behind(eye, [soon, late], late, free)).toBe(soon);
  });
  it('knows the wave of a boss from further away', () => {
    expect(sees(foe(Math.PI, 7, { kind: 'boss', doing: 'slam' }))).not.toBeNull();
    expect(sees(foe(Math.PI, 7, { kind: 'boss' }))).toBeNull();
  });
  it('reaches guests in time', () => {
    const rig = new Rig(0.08, 0.05, config('zombies', 'yard', { bots: 0, seed: 5 }));
    const host = rig.add('host', true);
    const guest = rig.add('guest');
    rig.run(3);
    const m = rig.launch(host);
    rig.run(4);
    // One walker, right behind the guest
    Object.assign(m.mode, { spawnT: 1e9, queue: ['walker'] });
    for (const b of [...m.horde.brains.values()]) m.kill(b.a, null, 'blast', false, [0, 1, 0]);
    const there = m.actors.get('guest')!;
    const me = guest.match!.actors.get('guest')!;
    const p = m.world.def.playerSpawns[0];
    const z = m.horde.spawn(m, 'walker', 1)!;
    Object.assign(m.horde.brains.get(z.id)!, { rise: 0, rest: 1 });
    Object.assign(z, { x: p.x, y: p.y, z: p.z + 1, doing: null });
    let warned = -1;
    let hurt = -1;
    let f = 0;
    rig.run(4, () => {
      f++;
      for (const a of [there, me]) Object.assign(a, { x: p.x, y: p.y, z: p.z, alive: true, downed: false, maxHp: 1e6, shield: 0 });
      if (behind({ x: p.x, y: p.y, z: p.z, yaw: 0, half: 0.8 }, guest.match!.actors.values(), null, free) && warned < 0) warned = f;
      if (there.damagedBy.has(z.id) && hurt < 0) hurt = f;
    });
    expect(hurt).toBeGreaterThan(0);
    expect(warned).toBeGreaterThan(0);
    // A tenth of a second at least, although the line takes most of that
    expect(hurt - warned).toBeGreaterThan(6);
  });
});

describe('the last page', () => {
  it('says in one sentence what it was', () => {
    setLang('de');
    expect(fallLine({ by: 'runner', round: 7 })).toBe('Ein Läufer hat dich in Runde 7 erwischt.');
    expect(fallLine({ by: 'boss_0', round: 5 })).toBe('Der Vorarbeiter hat dich in Runde 5 erwischt.');
    setLang('en');
    expect(fallLine({ by: 'shield', round: 12 })).toBe('A shield bearer took you down in round 12.');
    expect(fallLine({ by: 'boss_2', round: 15 })).toBe('The digger took you down in round 15.');
    for (const by of ['self', 'fall', 'other'] as const) expect(fallLine({ by, round: 3 })).toMatch(/round 3\.$/);
  });
  it('names the cheapest branch and what is missing for it', () => {
    expect(nextBranch({ scrap: 12, shop: {} })).toEqual({ b: 'purse', missing: 18 });
    expect(nextBranch({ scrap: 30, shop: {} })).toEqual({ b: 'purse', missing: 0 });
    const full = Object.fromEntries(BRANCHES.map((b) => [b, BRANCH[b].max ?? 500]));
    expect(nextBranch({ scrap: 1e6, shop: full })).toBeNull();
  });
});
