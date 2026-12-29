import { describe, expect, it } from 'vitest';
import { cleanLoadout, kitOf } from '../src/core/Storage';
import type { SimEvent } from '../src/sim/events';
import { arm } from '../src/modes/nightMarket';
import { defaultClasses, defaultNight, START_IDS } from '../src/weapons/Kit';
import { WEAPON_DEFS } from '../src/weapons/WeaponDefs';
import { WeaponSystem } from '../src/weapons/WeaponSystem';
import { config, match, run } from './helpers';

const kit = (gun: (typeof START_IDS)[number] = 'baron') =>
  kitOf(defaultClasses()[0], undefined, { [gun]: 2 }, { ...defaultNight(), secondary: gun, lethal: 'fire', tactical: 'smoke' });
const night = (mode: 'zombies' | 'tdm' = 'zombies', k = kit()) => {
  const ev: SimEvent[] = [];
  const m = match(config(mode, 'yard', { bots: 0, seed: 5 }), ev);
  const a = m.addPlayer('p0', 'P0', k);
  m.begin();
  run(m, 3.2);
  return { m, a, ev };
};

describe('the start of a night shift', () => {
  it('brings only the chosen pistol, not the class', () => {
    const { a } = night();
    expect(a.guns).toEqual([{ id: 'baron' }]);
    expect(a.weapon).toBe('baron');
    expect([a.kit!.lethal, a.kit!.tactical]).toEqual(['fire', 'smoke']);
    // Class parts stay at home
    expect(a.kit!.guns[0].att.optic).toBe('iron');
  });
  it('falls back to the plain pistol for whoever sends none', () => {
    expect(night('zombies', kitOf(defaultClasses()[0])).a.guns).toEqual([{ id: 'pip' }]);
  });
  it('leaves the classes of the other modes alone', () => {
    const { a } = night('tdm');
    expect(a.kit!.guns.map((g) => g.id)).toEqual(['argon', 'pip']);
    expect(a.kit!.lethal).toBe('frag');
  });
  it('puts the first new gun beside the pistol and swaps only from then on', () => {
    const { m, a } = night();
    arm(m, a, 'karst');
    expect(a.guns.map((g) => g.id)).toEqual(['baron', 'karst']);
    arm(m, a, 'argon');
    expect(a.guns.map((g) => g.id)).toEqual(['baron', 'argon']);
    a.weapon = 'baron';
    arm(m, a, 'zip');
    expect(a.guns.map((g) => g.id)).toEqual(['zip', 'argon']);
  });
  it('does the same with the guns in the hands, and Q goes back to the pistol', () => {
    const w = new WeaponSystem();
    w.equip(['pip'], {});
    w.take('karst');
    expect([w.slots.map((s) => s.id), w.slot.id]).toEqual([['pip', 'karst'], 'karst']);
    w.swapLast();
    expect(w.slot.id).toBe('pip');
    w.take('argon');
    expect(w.slots.map((s) => s.id)).toEqual(['argon', 'karst']);
  });
  it('offers only pistols, without the Nightjar', () => {
    expect(START_IDS.every((id) => WEAPON_DEFS[id].weaponClass === 'pistol')).toBe(true);
    expect(START_IDS).toContain('pip');
    expect(START_IDS).not.toContain('nightjar');
    expect(cleanLoadout({ night: { secondary: 'nightjar' } }).night.secondary).toBe('pip');
  });
  it('keeps the choice, and takes over the knife of the class for older files', () => {
    const l = cleanLoadout(null);
    l.night.secondary = 'trey';
    expect(cleanLoadout(JSON.parse(JSON.stringify(l))).night).toEqual(l.night);
    const { night: _, ...old } = l;
    old.classes[0].knife = { kind: 2, skin: 4 };
    expect(cleanLoadout(old).night.knife).toEqual({ kind: 2, skin: 4 });
  });
});
