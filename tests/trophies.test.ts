import { describe, expect, it } from 'vitest';
import { offers } from '../src/core/Offer';
import { de } from '../src/i18n/de';
import { en } from '../src/i18n/en';
import { TROPHIES, type TrophyId } from '../src/modes/goods';
import { quote, sell } from '../src/modes/nightMarket';
import { readSave, restore, snapshot } from '../src/modes/nightSave';
import { choiceOf, picksOf, STORM, trophyPower } from '../src/modes/nightTrophies';
import type { Actor } from '../src/sim/Actor';
import { healthAt } from '../src/sim/Horde';
import type { Match } from '../src/sim/Match';
import { config, match, run } from './helpers';
import { Rig } from './rig';

function night(): { m: Match; a: Actor } {
  const m = match(config('zombies', 'yard', { bots: 0, seed: 5 }));
  const a = m.addPlayer('me', 'Me');
  m.begin();
  run(m, 3.2);
  m.state.round = 6;
  a.shield = 0;
  return { m, a };
}
const foe = (m: Match, a: Actor, dx = 0, kind: 'walker' | 'boss' = 'walker'): Actor => {
  const z = m.horde.spawn(m, kind, 6, [])!;
  Object.assign(z, { x: a.x + dx, y: a.y, z: a.z + 1 });
  z.plate = z.guard = 0;
  return z;
};
const have = (a: Actor, t: TrophyId) => (a.wares[`trophy_${t}`] = 1);

describe('trophies', () => {
  it('come with a fallen boss, one of three, and cost nothing', () => {
    const { m, a } = night();
    expect(picksOf(m, a)).toBe(0);
    expect(quote(m, a, 'trophy_far').why).toBe('place');
    const b = foe(m, a, 0, 'boss');
    m.hurt(b, a, 1e9, false, 'argon', [b.x, b.y + 1, b.z]);
    expect(picksOf(m, a)).toBe(1);
    const three = choiceOf(m, a);
    expect(new Set(three).size).toBe(3);
    expect(choiceOf(m, a)).toEqual(three);
    expect(
      offers(m, a)
        .filter((o) => o.shelf === 'trophies' && o.state === 'ok')
        .map((o) => o.id)
        .sort()
    ).toEqual([...three].sort());
    const points = a.points;
    // Something that was not on offer stays where it is
    const other = TROPHIES.find((g) => !three.includes(g.id))!;
    expect(sell(m, a, other.id)).toBe(false);
    expect(sell(m, a, three[1])).toBe(true);
    expect(a.points).toBe(points);
    expect(picksOf(m, a)).toBe(0);
    expect(sell(m, a, three[0])).toBe(false);
  });
  it('are all handed out in the end, each of them once', () => {
    const { m, a } = night();
    m.state.fallen = 50;
    for (let i = 0; i < TROPHIES.length; i++) expect(sell(m, a, choiceOf(m, a)[0]), String(i)).toBe(true);
    expect(choiceOf(m, a)).toEqual([]);
    expect(TROPHIES.every((g) => a.wares[g.id] === 1)).toBe(true);
  });
  it('reward a way to play', () => {
    const { m, a } = night();
    const z = foe(m, a);
    const p = (w: 'argon' | 'melee' = 'argon') => trophyPower(a, z, w);
    a.vx = a.vz = 0;
    expect(p()).toBe(1);
    have(a, 'momentum');
    expect(p()).toBe(1);
    a.vx = 14;
    expect(p()).toBeCloseTo(1.6);
    a.vx = 0;
    have(a, 'brink');
    a.hp = a.maxHp * 0.4;
    expect(p()).toBeCloseTo(1.6);
    a.hp = a.maxHp;
    have(a, 'razor');
    expect(p('melee')).toBe(4);
    expect(p()).toBe(1);
    have(a, 'far');
    z.x = a.x + 18;
    z.z = a.z;
    expect(p()).toBeCloseTo(1.3);
    expect(p('melee')).toBe(4);
  });
  it('domino takes the neighbours along, but no player and no endless chain', () => {
    const { m, a } = night();
    have(a, 'domino');
    const z = foe(m, a, 1);
    const near = foe(m, a, 2);
    const far = foe(m, a, 12);
    const [hp, was, own] = [near.hp, far.hp, a.hp];
    m.hurt(z, a, 1e9, true, 'argon', [z.x, z.y + 1, z.z]);
    expect(near.hp).toBeCloseTo(hp - healthAt(6) * 0.5, 0);
    expect(far.hp).toBe(was);
    expect(a.hp).toBe(own);
  });
  it('the storm breaks with every eighth kill', () => {
    const { m, a } = night();
    have(a, 'storm');
    const near = foe(m, a, 3);
    const hp = near.hp;
    for (let i = 1; i <= STORM; i++) {
      const z = foe(m, a, 1);
      expect(near.hp).toBe(hp);
      m.hurt(z, a, 1e9, false, 'argon', [z.x, z.y + 1, z.z]);
    }
    expect(near.hp).toBeLessThan(hp);
  });
  it('are still there when the night goes on another day', () => {
    const one = night();
    one.m.state.fallen = 2;
    expect(sell(one.m, one.a, choiceOf(one.m, one.a)[0])).toBe(true);
    const save = JSON.parse(JSON.stringify(snapshot(one.m)));
    const two = night();
    expect(restore(two.m, save)).toBe(true);
    expect(two.a.wares).toEqual(one.a.wares);
    expect(picksOf(two.m, two.a)).toBe(1);
    // A save from before there were any
    delete save.fallen;
    expect(readSave(save)?.fallen).toBeUndefined();
  });
  it('can be chosen by a guest', () => {
    const rig = new Rig(0.05, 0, config('zombies', 'yard', { bots: 0 }));
    const host = rig.add('host', true);
    const guest = rig.add('guest');
    rig.run(2);
    rig.launch(host);
    rig.run(5);
    host.match!.state.fallen = 1;
    rig.run(1);
    const me = guest.match!.actors.get('guest')!;
    const three = choiceOf(guest.match!, me);
    expect(three).toHaveLength(3);
    expect(three).toEqual(choiceOf(host.match!, host.match!.actors.get('guest')!));
    guest.buy(three[2]);
    rig.run(1);
    expect(me.wares[three[2]]).toBe(1);
    expect(picksOf(guest.match!, me)).toBe(0);
  });
  it('have a name and a line', () => {
    for (const g of TROPHIES) {
      for (const l of [de, en] as unknown as Record<string, string>[]) expect(l[`g_${g.id}`] && l[`gd_${g.id}`], g.id).toBeTruthy();
    }
  });
});
