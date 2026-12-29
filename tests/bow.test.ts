import { beforeAll, describe, expect, it } from 'vitest';
import type { MapId, Vec3, WeaponId } from '../src/core/types';
import { MAPS } from '../src/maps';
import { GOODS } from '../src/modes/goods';
import { BOX_GUNS, jobsOf, Night, rollOf } from '../src/modes/night';
import { gunOf } from '../src/modes/nightMarket';
import { bellCost, bellRests, FULL, hasBow, LATE, mostOf, owlSpot, preyOf, ripe, STILL } from '../src/modes/nightOwls';
import { readSave, restore, snapshot } from '../src/modes/nightSave';
import type { Actor, Trait, ZombieKind } from '../src/sim/Actor';
import type { BowEvent, SimEvent } from '../src/sim/events';
import type { Match } from '../src/sim/Match';
import {
  BOWS,
  BOW_DEF,
  bowAt,
  bowIndex,
  bowKey,
  BRIAR,
  CHIME,
  cleanParts,
  FULL_POWER,
  PARTS,
  PLACES,
  SWEEP,
  TOLL,
  TRIAL,
  type Bow,
} from '../src/weapons/BowDefs';
import { computeStats } from '../src/weapons/Gunsmith';
import { cleanGun } from '../src/weapons/Kit';
import { defaultAttachments, FIRST_IDS, isMagic, LADDER, PRIMARY_IDS, SECONDARY_IDS, WEAPON_ORDER } from '../src/weapons/WeaponDefs';
import { makeSlot, WeaponSystem, type WeaponContext } from '../src/weapons/WeaponSystem';
import { isWonder, WONDER_IDS } from '../src/weapons/WonderDefs';
import { config, match, run } from './helpers';
import { owlYard } from './owl-map';
import { clear, clearing, crowd, put, range, tiersFor, wear, type Range } from './range';

const stats = computeStats('nocturne', defaultAttachments('nocturne'));
type Told<K extends BowEvent['k']> = Extract<BowEvent, { k: K }>;
const told = <K extends BowEvent['k']>(ev: SimEvent[], k: K): Told<K>[] =>
  ev.filter((e) => e.t === 'bow' && e.k === k) as unknown as Told<K>[];
/** Lets one arrow go at a place, fully drawn if nothing else is said. */
function loose(r: Range, bow: Bow, p: Vec3, draw = 1): void {
  const { m, a } = r;
  a.guns = [{ id: 'nocturne' }];
  a.weapon = 'nocturne';
  a.bow = bow;
  const o: Vec3 = [a.x, a.eyeY, a.z];
  const l = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
  m.fire(a, o, [[(p[0] - o[0]) / l, (p[1] - o[1]) / l, (p[2] - o[2]) / l]], stats, null, draw);
}
const chest = (z: Actor): Vec3 => [z.x, z.y + 1, z.z];
/** Never falls, but every share is still one of its real health. */
const far = (z: Actor): Actor => Object.assign(z, { hp: 1e9 });
const lost = (z: Actor): number => (1e9 - z.hp) / z.maxHp;

describe('each of the 27 is as strong as a wonder gun', () => {
  const r = range();
  for (const round of [5, 30, 100, 500])
    it(`in round ${round}, and stronger than every normal gun`, () => {
      const tier = tiersFor(round, [4])[0];
      const time = (w: WeaponId, most: number, b?: Bow) => (clear(r, round), clearing(r, w, tier, crowd(r), most, b));
      const hard = (w: WeaponId, b?: Bow) => (clear(r, round), wear(r, w, tier, 4, b));
      const slow = Math.max(...WONDER_IDS.map((w) => time(w, 6)));
      const all = BOWS.map((b) => time('nocturne', 6, b));
      // One arrow more or less is luck
      BOWS.forEach((b, i) => expect(all[i], bowKey(b)).toBeLessThan(slow + 0.6));
      expect(all.reduce((s, t) => s + t, 0) / all.length).toBeLessThan(slow);
      const last = Math.max(...all);
      for (const w of WEAPON_ORDER) expect(time(w, last + 0.1), w).toBeGreaterThan(last);

      const best = Math.max(...WEAPON_ORDER.map((w) => hard(w)));
      const least = Math.min(...WONDER_IDS.map((w) => hard(w)));
      for (const b of BOWS) {
        const d = hard('nocturne', b);
        expect(d / best, bowKey(b)).toBeGreaterThan(1.2);
        expect(d / least, bowKey(b)).toBeGreaterThan(0.8);
      }
    });
  it('never lets a boss fall to a share alone', () => {
    for (const b of BOWS) {
      clear(r, 500);
      const z = put(r, 2, 0, 'boss');
      clearing(r, 'nocturne', 0, [z], 3.5, b);
      expect(z.alive, bowKey(b)).toBe(true);
      expect(z.hp / z.maxHp, bowKey(b)).toBeLessThan(0.99);
    }
  });
});

describe('what the parts do', () => {
  const r = range();
  it('Volley sends three, Longdraw goes through all of them, but only fully drawn', () => {
    const hurt = (bow: Bow, draw: number): number => {
      clear(r, 30);
      const row = Array.from({ length: 7 }, (_, i) => far(put(r, i * 1.1 - 2, 0)));
      loose(r, bow, chest(row[0]), draw);
      // Out, but not back yet
      run(r.m, 0.4, () => (r.m.arrows.flying = r.m.arrows.flying.filter((x) => !x.back)));
      return row.filter((z) => z.hp < 1e9).length;
    };
    const long: Bow = { grip: 'longdraw', limbs: 'homecoming', tip: 'briar' };
    BRIAR.most = 1;
    try {
      expect(hurt(long, 1)).toBe(7);
      expect(hurt(long, 0.6)).toBe(3);
      expect(hurt({ ...long, grip: 'volley' }, 1)).toBeLessThan(7);
    } finally {
      BRIAR.most = 8;
    }
    expect(told(r.ev, 'loose')[0].v).toHaveLength(3);
  });
  it('Skip jumps on from the floor to somebody it was not aimed at', () => {
    clear(r, 30);
    const z = far(put(r, 3, 1.5));
    loose(r, { grip: 'runner', limbs: 'skip', tip: 'toll' }, [r.at[0] - 3, r.at[1], r.at[2]]);
    run(r.m, 0.5);
    expect(told(r.ev, 'turn').length).toBeGreaterThan(0);
    expect(z.hp).toBeLessThan(1e9);
  });
  it('Homecoming comes back through them and into the hand', () => {
    // With Gust they are up in the air by then, and it still takes them along
    clear(r, 30);
    const z = far(put(r, 0, 0));
    loose(r, { grip: 'runner', limbs: 'homecoming', tip: 'gust' }, chest(z));
    const met = { out: false, back: false };
    run(r.m, 1.6, () => {
      for (const x of r.m.arrows.flying) if (x.met.has(z)) met[x.back ? 'back' : 'out'] = true;
    });
    expect(told(r.ev, 'turn')[0].back).toBe(true);
    expect(told(r.ev, 'caught')[0].by).toBe('p0');
    expect(met).toEqual({ out: true, back: true });
    expect(r.m.arrows.flying).toHaveLength(0);
  });
  it('Flock splits above their heads, one for each', () => {
    clear(r, 30);
    const foes = Array.from({ length: 6 }, (_, i) => far(put(r, (i % 3) * 1.6, i < 3 ? 1 : -1)));
    loose(r, { grip: 'runner', limbs: 'flock', tip: 'briar' }, [r.at[0], r.at[1] + 1.2, r.at[2]]);
    run(r.m, 0.6);
    const s = told(r.ev, 'split')[0];
    expect(s.v).toHaveLength(6);
    expect(s.top[1]).toBeGreaterThan(r.at[1] + 2.5);
    expect(foes.every((z) => z.hp < 1e9)).toBe(true);
  });
  it('Gust lifts them, but no boss', () => {
    clear(r, 30);
    const z = far(put(r, 0, 0));
    const boss = put(r, 1.5, 1, 'boss');
    loose(r, { grip: 'runner', limbs: 'homecoming', tip: 'gust' }, chest(z));
    let [high, big] = [0, 0];
    run(r.m, 1, () => {
      high = Math.max(high, z.y - r.at[1]);
      big = Math.max(big, boss.y - r.at[1]);
    });
    expect(high).toBeGreaterThan(0.6);
    expect(big).toBeLessThan(0.1);
    expect(boss.hp).toBeLessThan(boss.maxHp);
    expect(told(r.ev, 'gust').length).toBeGreaterThan(0);
  });
  it('Toll rings five times, and louder the more of them stand there', () => {
    const rung = (n: number): number => {
      clear(r, 30);
      const foes = Array.from({ length: n }, (_, i) => far(put(r, Math.cos(i) * 1.5, Math.sin(i) * 1.5)));
      loose(r, { grip: 'runner', limbs: 'skip', tip: 'toll' }, [r.at[0], r.at[1] + 1, r.at[2]]);
      run(r.m, 2.4);
      const rings = told(r.ev, 'ring');
      expect(rings.filter((q) => q.n === rings[0].n)).toHaveLength(TOLL.rings);
      return Math.min(...foes.map(lost));
    };
    expect(rung(9)).toBeGreaterThan(rung(2) * 1.15);
  });
  it('Briar ties up to eight, and what one suffers all suffer', () => {
    clear(r, 30);
    const foes = Array.from({ length: 10 }, (_, i) => far(put(r, (i % 4) * 0.9, Math.floor(i / 4) * 0.9)));
    loose(r, { grip: 'volley', limbs: 'homecoming', tip: 'briar' }, chest(foes[0]));
    run(r.m, 0.2);
    const b = r.m.arrows.briars[0];
    expect(b.list).toHaveLength(BRIAR.most);
    // A shot with any gun at one of them
    const before = foes.map(lost);
    r.m.hurt(b.list[0], r.a, b.list[0].maxHp * 0.4, false, 'argon', chest(b.list[0]));
    foes.forEach((z, i) => expect(lost(z) - before[i], `${i}`).toBeCloseTo(b.list.includes(z) ? 0.4 : 0, 1));
    // It ends with the time
    r.m.arrows.flying = [];
    run(r.m, BRIAR.time + 0.2);
    expect(r.m.arrows.briars).toHaveLength(0);
  });
  it('counts five with one shot, and hits harder with all feathers', () => {
    clear(r, 5);
    r.a.trials = [0, 0, 0];
    for (let i = 0; i < SWEEP + 1; i++) put(r, i * 0.8 - 2, 0).hp = 1;
    loose(r, { grip: 'longdraw', limbs: 'homecoming', tip: 'toll' }, chest(put(r, 3, 0)));
    let n = 0;
    const { mode } = r.m;
    const was = mode.sweep;
    mode.sweep = () => void n++;
    run(r.m, 1);
    mode.sweep = was;
    expect(n).toBe(1);
    const harm = (full: boolean): number => {
      clear(r, 30);
      const z = far(put(r, 0, 0));
      loose(r, { grip: 'volley', limbs: 'skip', tip: 'gust', ...(full ? { full } : {}) }, chest(z));
      run(r.m, 0.12);
      return lost(z);
    };
    expect(harm(true) / harm(false)).toBeCloseTo(FULL_POWER, 1);
    expect(bowAt(bowIndex({ ...BOWS[7], full: true }))).toEqual({ ...BOWS[7], full: true });
  });
  it('pays for kills only, as the wonder guns do', () => {
    clear(r, 30);
    const z = far(put(r, 0, 0));
    r.a.points = 0;
    loose(r, BOWS[4], chest(z));
    run(r.m, 1);
    expect(lost(z)).toBeGreaterThan(0.3);
    expect(r.a.points).toBe(0);
  });
});

describe('the bow in the hand', () => {
  const ctx: WeaponContext = {
    stance: 'stand',
    grounded: true,
    speed: 0,
    fastHands: false,
    rapidFire: false,
    overdrive: false,
    infiniteReserve: false,
    canFire: true,
  };
  /** Holds the trigger for some seconds and lets go. Gives the draw of every shot and when it went. */
  function hold(bow: Bow, seconds: number, speed = 0, more = 0.6): [number, number][] {
    const g = new WeaponSystem();
    g.equip(['nocturne'], {});
    g.string(bow);
    g.raise = 1;
    const out: [number, number][] = [];
    for (let t = 0; t < seconds + more; t += 1 / 120) {
      const down = t < seconds;
      const s = g.update(1 / 120, { isDown: (x) => x === 'fire' && down, framePressed: (x) => x === 'fire' && t === 0 }, { ...ctx, speed });
      if (s) out.push([s.draw!, t]);
    }
    return out;
  }
  const bow = (grip: Bow['grip']): Bow => ({ grip, limbs: 'skip', tip: 'gust' });
  it('goes when the trigger comes up, the stronger the longer it was held', () => {
    const [short] = hold(bow('longdraw'), 0.3);
    const [long] = hold(bow('longdraw'), 1);
    expect(short[0]).toBeLessThan(0.6);
    expect(long).toEqual([1, expect.closeTo(1, 1)]);
    // Even a click lets one go, a weak one
    expect(hold(bow('volley'), 0.01)[0][0]).toBeLessThan(0.4);
  });
  it('draws itself for a Runner at full speed and goes as long as the trigger is held', () => {
    expect(hold(bow('runner'), 2, 7).length).toBeGreaterThan(3);
    expect(hold(bow('runner'), 2, 7)[0][0]).toBeGreaterThan(0.95);
    expect(hold(bow('runner'), 2, 0).length).toBeLessThan(hold(bow('runner'), 2, 7).length);
  });
  it('has a quiver instead of a magazine', () => {
    const g = new WeaponSystem();
    g.equip(['nocturne'], {});
    g.raise = 1;
    g.slot.mag = 1;
    let shots = 0;
    for (let i = 0; i < 600; i++) {
      if (g.update(1 / 60, { isDown: (x) => x === 'fire' && i % 60 < 50, framePressed: (x) => x === 'reload' && i === 300 }, ctx)) shots++;
      expect(g.reloading).toBe(false);
    }
    expect([shots, g.slot.mag, g.slot.reserve]).toEqual([1, 0, 0]);
    g.giveBack('nocturne');
    expect(g.slot.mag).toBe(1);
    g.refill();
    expect([g.slot.mag, g.slot.reserve]).toEqual([BOW_DEF.magSize, 0]);
    g.giveBack('nocturne');
    expect([g.slot.mag, g.slot.reserve]).toEqual([BOW_DEF.magSize, 0]);
  });
  it('is carried as fast as the knife, aims fast and makes no noise', () => {
    const s = makeSlot('nocturne').stats;
    expect([s.moveMult, s.suppressed]).toEqual([1.2, true]);
    expect(s.adsMs).toBeLessThanOrEqual(65);
  });
  it('is in no list, no box and no class', () => {
    for (const list of [WEAPON_ORDER, PRIMARY_IDS, SECONDARY_IDS, FIRST_IDS, LADDER, BOX_GUNS, WONDER_IDS])
      expect((list as WeaponId[]).includes('nocturne')).toBe(false);
    expect([isWonder('nocturne'), isMagic('nocturne'), gunOf('gun_nocturne')]).toEqual([false, true, null]);
    expect(GOODS.some((g) => (g.id as string).includes('nocturne'))).toBe(false);
    expect(cleanGun('nocturne', 'primary', 'argon')).toBe('argon');
    expect(rollOf('nocturne')).toBeLessThan(rollOf('encore'));
  });
  it('knows all 27, and nothing else', () => {
    expect(new Set(BOWS.map(bowKey)).size).toBe(27);
    BOWS.forEach((b, i) => expect([bowIndex(b), bowAt(i)]).toEqual([i, b]));
    expect(cleanParts({ grip: 'gust', limbs: 'skip', tip: 'constructor', x: 1 })).toEqual({ limbs: 'skip' });
    expect(cleanParts('nonsense')).toEqual({});
  });
});

/** The rules belong to the fields, not to one map: a copy of the yard has them as well. */
let map: MapId = 'custom';
function use(id: MapId): void {
  owlYard();
  map = id;
}
/** A night on the map with owls, live and with nobody around. */
function night(ev: SimEvent[] = [], seed = 5): { m: Match; a: Actor; ev: SimEvent[] } {
  const m = match(config('zombies', map, { bots: 0, seed }), ev);
  const a = m.addPlayer('p0', 'P0');
  m.begin();
  run(m, 3.2);
  Object.assign(m.mode as object, { queue: ['walker'], spawnT: 1e9, drops: 99 });
  for (const b of [...m.horde.brains.values()]) {
    m.horde.remove(b.a.id);
    m.actors.delete(b.a.id);
  }
  a.maxHp = a.hp = 1e9;
  ev.length = 0;
  return { m, a, ev };
}
/** Lets one die in front of an owl. */
function feed(m: Match, n: number, kind: ZombieKind = 'walker', traits: Trait[] = [], dx = 0): void {
  const z = m.horde.spawn(m, kind, 5, traits, kind === 'boss' ? 0 : undefined)!;
  const { at } = m.world.def.owls![n];
  [z.x, z.y, z.z] = [at[0] + dx, at[1], at[2]];
  m.horde.brains.get(z.id)!.rise = 0;
  m.kill(z, m.people()[0], 'argon', false, [0, 0, 1]);
}
const stand = (a: Actor, p: Vec3): void => void ([a.x, a.y, a.z] = p);
const press = (m: Match, a: Actor): void => {
  m.use(a, true, 1 / 60);
  m.use(a, false, 1 / 60);
};
function part(m: Match, a: Actor, n: number, kind: ZombieKind, traits: Trait[] = []): void {
  for (let i = 0; i < FULL; i++) feed(m, n, kind, traits);
  stand(a, m.world.def.owls![n].at);
  press(m, a);
}

describe.each<MapId>(['custom', 'belfry'])('owls, stand and bell, %s', (id) => {
  beforeAll(() => use(id));

  it('lets the kind that was most decide', () => {
    expect([mostOf([0, 0, 0]), mostOf([3, 2, 0]), mostOf([3, 3, 1]), mostOf([2, 2, 2]), mostOf([0, 0, 1])]).toEqual([
      'fast',
      'fast',
      'heavy',
      'elite',
      'elite',
    ]);
    const z = (zombie: ZombieKind, traits: Trait[] = []) => preyOf({ zombie, traits } as unknown as Actor);
    expect([z('walker'), z('runner'), z('leaper'), z('brute'), z('shield'), z('boss'), z('walker', ['burning'])]).toEqual([
      null,
      'fast',
      'fast',
      'heavy',
      'heavy',
      'heavy',
      'elite',
    ]);
  });
  it('swallows eight inside its circle and nobody outside', () => {
    const { m, a, ev } = night();
    feed(m, 0, 'runner', [], 5.4);
    expect(m.state.owls![0].k).toBe(0);
    for (let i = 0; i < FULL - 1; i++) feed(m, 0, i < 2 ? 'brute' : 'walker');
    expect(m.state.owls![0]).toMatchObject({ k: 7, fed: [0, 2, 0], n: 0 });
    feed(m, 0);
    expect(m.state.owls![0]).toMatchObject({ k: 0, part: 'longdraw', by: [], n: 1 });
    expect(ev.filter((e) => e.t === 'owl' && e.k === 'eat')).toHaveLength(8);
    // Nothing more until somebody takes it
    feed(m, 0);
    expect(m.state.owls![0].k).toBe(0);
    stand(a, m.world.def.owls![0].at);
    expect(owlSpot(m, a)).toEqual({ what: 'pellet', n: 0, part: 'longdraw' });
    press(m, a);
    expect(a.parts).toEqual({ grip: 'longdraw' });
    expect(m.state.owls![0].part).toBeUndefined();
    feed(m, 0);
    expect(m.state.owls![0].k).toBe(1);
  });
  it('puts the bow together at the stand, keeps the other gun, and changes parts later', () => {
    const { m, a, ev } = night();
    a.guns = [{ id: 'argon' }, { id: 'pip' }];
    a.weapon = 'argon';
    const at = m.world.def.bowStand!.p;
    part(m, a, 0, 'runner');
    part(m, a, 1, 'brute');
    stand(a, at);
    press(m, a);
    expect(hasBow(a)).toBe(false);
    expect(ev.at(-1)).toMatchObject({ t: 'deny', why: 'parts' });
    part(m, a, 2, 'walker', ['burning']);
    stand(a, at);
    press(m, a);
    expect(a.guns.map((g) => g.id)).toEqual(['nocturne', 'pip']);
    expect([a.weapon, a.bow, a.parts]).toEqual(['nocturne', { grip: 'volley', limbs: 'homecoming', tip: 'briar' }, {}]);
    expect(ev.some((e) => e.t === 'grant' && e.weapon === 'nocturne')).toBe(true);
    // There is one bow for everybody, not two
    a.weapon = 'pip';
    press(m, a);
    expect(a.guns.map((g) => g.id)).toEqual(['nocturne', 'pip']);
    a.gunWares.set('nocturne', { overclock: 4 });
    part(m, a, 0, 'boss');
    expect(a.bow!.grip).toBe('volley');
    stand(a, at);
    press(m, a);
    expect(a.bow).toEqual({ grip: 'longdraw', limbs: 'homecoming', tip: 'briar' });
    expect([a.guns.length, a.gunWares.get('nocturne')!.overclock]).toEqual([2, 4]);
    // Given away for another gun, it waits at the stand
    a.guns[0] = { id: 'karst' };
    a.weapon = 'karst';
    press(m, a);
    expect(a.guns[0].id).toBe('nocturne');
  });
  it('can make every part of the table', () => {
    const { m, a } = night();
    PLACES.forEach((k, n) => {
      part(m, a, n, 'leaper');
      expect(a.parts[k]).toBe(PARTS[k].fast);
      part(m, a, n, 'shield');
      expect(a.parts[k]).toBe(PARTS[k].heavy);
      part(m, a, n, 'runner', ['frozen']);
      expect(a.parts[k]).toBe(PARTS[k].elite);
    });
  });
  it('gives everybody one of the same pellet', () => {
    const { m, a } = night();
    const b = m.addPlayer('p1', 'P1');
    m.respawnNow(b);
    part(m, a, 1, 'runner');
    const o = m.state.owls![1];
    expect([o.part, o.by]).toEqual(['skip', ['p0']]);
    press(m, a);
    stand(b, m.world.def.owls![1].at);
    press(m, b);
    expect(b.parts).toEqual({ limbs: 'skip' });
    expect(o.part).toBeUndefined();
    // Whoever leaves keeps nobody waiting
    part(m, a, 1, 'brute');
    m.removeActor('p1');
    run(m, 0.1);
    expect(o.part).toBeUndefined();
  });
  it('asks for the owls instead of the fuses in the first shift only', () => {
    expect(jobsOf(5, 0, 3, 3).map((j) => j.key)).toEqual(['owl', 'owl', 'owl', 'bow', 'hold', 'boss', 'extract']);
    expect(jobsOf(5, 1, 3, 3)).toEqual(jobsOf(5, 1, 3));
    expect(jobsOf(5, 0, 3).map((j) => j.key)).toEqual(['fuse', 'fuse', 'fuse', 'hold', 'boss', 'extract']);
    const { m, a } = night();
    const q = () => m.state.quest!;
    const first = m.world.def.owls!.findIndex((o) => o.at[0] === q().at![0] && o.at[2] === q().at![2]);
    expect([q().key, first >= 0]).toEqual(['owl', true]);
    for (let i = 0; i < 4; i++) feed(m, first);
    run(m, 0.05);
    expect([q().step, q().k]).toEqual([0, 0.5]);
    for (let i = 0; i < 4; i++) feed(m, first);
    run(m, 0.05);
    expect([q().step, q().k]).toEqual([0, 1]);
    // The others in any order, whoever is ahead of the list does not have to do it twice
    for (const n of [0, 1, 2]) if (n !== first) part(m, a, n, 'walker');
    stand(a, m.world.def.owls![first].at);
    press(m, a);
    run(m, 0.1);
    expect([q().key, q().at]).toEqual(['bow', m.world.def.bowStand!.p]);
    stand(a, m.world.def.bowStand!.p);
    press(m, a);
    run(m, 0.05);
    expect(q().key).toBe('hold');
  });
  it('rings the bell for points, once every two rounds, and nobody moves for four seconds', () => {
    const { m, a, ev } = night();
    const z = m.horde.spawn(m, 'runner', 5, [])!;
    m.horde.brains.get(z.id)!.rise = 0;
    run(m, 0.5);
    stand(a, m.world.def.bell!.from);
    a.points = bellCost(m) - 1;
    press(m, a);
    expect(m.still).toBe(false);
    expect(ev.at(-1)).toMatchObject({ t: 'deny', why: 'points' });
    a.points = bellCost(m) + 50;
    press(m, a);
    expect([m.still, a.points]).toEqual([true, 50]);
    const was = [z.x, z.y, z.z];
    run(m, STILL - 0.2);
    expect([z.x, z.y, z.z]).toEqual(was);
    // It can be hurt all the same
    m.hurt(z, a, 5, false, 'argon', chest(z));
    expect(z.hp).toBeLessThan(z.maxHp);
    run(m, 1);
    expect(m.still).toBe(false);
    expect([z.x, z.z]).not.toEqual([was[0], was[2]]);
    a.points = 1e6;
    for (const [round, on] of [
      [1, false],
      [2, false],
      [3, true],
    ] as const) {
      m.state.round = round;
      m.state.bell!.t = 0;
      m.state.bell!.round ||= 1;
      stand(a, m.world.def.bell!.from);
      expect(bellRests(m) > 0).toBe(!on);
      press(m, a);
      expect(m.still, `${round}`).toBe(on);
    }
  });
  /** Somebody with a finished bow, and nobody else around. */
  const archer = (bow: Bow = BOWS[4]) => {
    const n = night();
    n.a.guns = [{ id: 'nocturne' }];
    n.a.weapon = 'nocturne';
    n.a.bow = bow;
    return n;
  };
  it('gives a feather for all small bells at once, hit by real arrows', () => {
    const { m, a, ev } = archer();
    const bells = m.world.def.chimes!;
    const shoot = (n: number) => {
      const { p } = bells[n];
      m.fire(a, [p[0] - 1.6, p[1] - 0.4, p[2]], [[0.97, 0.2425, 0]], stats, null, 1);
      for (let i = 0; i < 6; i++) m.arrows.update(1 / 60);
      m.arrows.clear();
    };
    for (let n = 0; n < bells.length - 1; n++) shoot(n);
    expect(ev.filter((e) => e.t === 'owl' && e.k === 'chime')).toHaveLength(bells.length - 1);
    expect(a.trials[0]).toBe(0);
    // One falls silent before the last one is hit
    m.state.chimes![0] = 0;
    shoot(bells.length - 1);
    expect(a.trials[0]).toBe(0);
    shoot(0);
    expect(a.trials[0]).toBe(TRIAL.chimes);
    expect(m.state.chimes!.every((t) => t === 0)).toBe(true);
    // They fall silent alone
    shoot(1);
    expect(m.state.chimes![1]).toBe(CHIME.time);
  });
  it('gives a feather for kills off the ground, and only with the bow', () => {
    const { m, a } = archer();
    const fell = (w: WeaponId, grounded: boolean) => {
      const z = m.horde.spawn(m, 'walker', 1, [])!;
      a.grounded = grounded;
      m.hurt(z, a, z.maxHp * 2, false, w, [z.x, z.y + 1, z.z]);
    };
    fell('nocturne', true);
    fell('argon', false);
    expect(a.trials[1]).toBe(0);
    for (let i = 0; i < TRIAL.air + 3; i++) fell('nocturne', false);
    expect(a.trials[1]).toBe(TRIAL.air);
  });
  it('sets the feathers at the stand, and the bell strikes thirteen once a night', () => {
    const { m, a, ev } = archer();
    a.trials = [TRIAL.chimes, TRIAL.air, TRIAL.sweep - 1];
    stand(a, m.world.def.bowStand!.p);
    press(m, a);
    expect([ripe(a), a.bow!.full]).toEqual([false, undefined]);
    m.mode.sweep!(m, a.id);
    expect(ripe(a)).toBe(true);
    press(m, a);
    expect(a.bow).toEqual({ ...BOWS[4], full: true });
    expect(m.state.bell).toMatchObject({ round: 0, struck: true });
    expect(m.still).toBe(true);
    expect(m.state.effects!.double).toBeGreaterThan(LATE - 1);
    expect(ev.filter((e) => e.t === 'owl' && e.k === 'thirteen')).toHaveLength(1);
    // Other parts keep the feathers, and nothing strikes again
    a.parts = { tip: 'gust' };
    press(m, a);
    expect(a.bow).toEqual({ ...BOWS[4], tip: 'gust', full: true });
    expect(ev.filter((e) => e.t === 'owl' && e.k === 'thirteen')).toHaveLength(1);
    // And a saved run has all of it
    const save = readSave(JSON.parse(JSON.stringify(snapshot(m))), [map])!;
    expect([save.me.bow, save.me.trials, save.struck]).toEqual([a.bow, a.trials, true]);
  });
  it('does nothing on a map without owls, and nothing in another mode', () => {
    const m = match(config('zombies', 'yard', { bots: 0 }));
    const a = m.addPlayer('p0', 'P0');
    m.begin();
    run(m, 4);
    expect([m.state.owls, m.state.bell, m.still, owlSpot(m, a)]).toEqual([undefined, undefined, false, null]);
    const d = match(config('ffa', map, { bots: 3 }));
    d.addPlayer('p0', 'P0');
    d.begin();
    run(d, 6);
    expect([d.state.owls, d.state.bell]).toEqual([undefined, undefined]);
    expect([...d.actors.values()].every((x) => x.weapon !== 'nocturne')).toBe(true);
    expect(MAPS.yard.owls).toBeUndefined();
  });
});

describe.each<MapId>(['custom', 'belfry'])('a saved run with a bow, %s', (id) => {
  beforeAll(() => use(id));
  const fresh = (): Match => {
    const m = match(config('zombies', map, { bots: 0, seed: 5 }));
    m.addPlayer('p0', 'P0');
    m.begin();
    return m;
  };
  it('keeps the bow, loose parts, the owls and the bell', () => {
    const { m, a } = night();
    part(m, a, 0, 'brute');
    part(m, a, 1, 'runner', ['burning']);
    part(m, a, 2, 'brute');
    stand(a, m.world.def.bowStand!.p);
    press(m, a);
    part(m, a, 2, 'runner', ['frozen']);
    for (let i = 0; i < 3; i++) feed(m, 0, 'runner');
    for (let i = 0; i < FULL; i++) feed(m, 1, 'runner');
    m.state.bell = { round: 1, t: 2 };
    a.gunWares.set('nocturne', { overclock: 6 });
    const save = snapshot(m)!;
    const n = fresh();
    expect(n.mode).toBeInstanceOf(Night);
    expect(restore(n, JSON.parse(JSON.stringify(save)))).toBe(true);
    const b = n.people()[0];
    expect([b.bow, b.parts, b.weapon, b.tier]).toEqual([
      { grip: 'longdraw', limbs: 'flock', tip: 'toll' },
      { tip: 'briar' },
      'nocturne',
      6,
    ]);
    expect(n.state.owls!.map((o) => [o.k, o.fed, o.part])).toEqual([
      [3, [3, 0, 0], undefined],
      [0, [0, 0, 0], 'skip'],
      [0, [0, 0, 0], undefined],
    ]);
    expect([n.state.bell, n.state.quest!.step]).toEqual([{ round: 1, t: 0 }, m.state.quest!.step]);
  });
  it('is readable with nonsense inside, and old ones stay readable', () => {
    const { m, a } = night();
    a.guns = [{ id: 'nocturne' }];
    const save = JSON.parse(JSON.stringify(snapshot(m))) as Record<string, unknown> & { me: Record<string, unknown> };
    save.me.bow = { grip: 'gust', limbs: 7 };
    save.me.parts = [1, 2];
    save.owls = [{ k: 99, fed: ['x', -3, 1e9], part: 'nuke' }, null, 3, 4, 5];
    save.bell = 'loud';
    const r = readSave(save, [map])!;
    expect(r.me.bow).toEqual(BOWS[0]);
    expect(r.me.parts).toBeUndefined();
    expect(r.owls).toEqual([
      { k: 7, fed: [0, 0, 8], n: 0 },
      { k: 0, fed: [0, 0, 0], n: 0 },
      { k: 0, fed: [0, 0, 0], n: 0 },
    ]);
    expect(r.bell).toBe(0);
    delete save.owls;
    delete save.bell;
    delete save.me.bow;
    save.me.guns = [{ id: 'argon' }];
    const old = readSave(save, [map])!;
    expect([old.owls, old.bell, old.me.bow]).toEqual([undefined, undefined, undefined]);
    expect(restore(fresh(), save)).toBe(true);
    // A part that belongs to another owl is no part
    save.owls = [{ k: 0, fed: [], n: 1, part: 'gust' }];
    const n = fresh();
    restore(n, save);
    expect(n.state.owls![0].part).toBeUndefined();
  });
});
