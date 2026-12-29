import { describe, expect, it } from 'vitest';
import { loadPick, savePick } from '../src/core/Storage';
import { MAX_BOTS, rulesOf } from '../src/modes/rules';
import { config, match } from './helpers';
import { Rig } from './rig';

describe('rules of a match', () => {
  it('are what they always were unless somebody changes them', () => {
    const usual = { ffa: [25, 600], tdm: [50, 600], domination: [150, 720], duel: [10, 420], elimination: [6, 100] } as const;
    for (const [mode, [limit, time]] of Object.entries(usual)) {
      const m = match(config(mode as 'ffa'));
      m.begin();
      expect([m.state.limit, m.state.timeLeft], mode).toEqual([limit, time]);
    }
  });
  it('reach the match', () => {
    const m = match(config('tdm', 'yard', { bots: 3, goal: 100, minutes: 20 }));
    m.addPlayer('me', 'Me');
    m.begin();
    expect(m.state.limit).toBe(100);
    expect(m.state.timeLeft).toBe(1200);
    expect(m.bots.size).toBe(3);
    const full = match(config('ffa', 'yard', { bots: MAX_BOTS }));
    full.addPlayer('me', 'Me');
    full.begin();
    expect(full.actors.size).toBe(MAX_BOTS + 1);
  });
  it('let nothing else through', () => {
    expect(rulesOf({ mode: 'tdm', bots: 1e9, goal: 1, minutes: -5 })).toEqual({ bots: MAX_BOTS, goal: 50, minutes: 10 });
    expect(rulesOf({ mode: 'tdm', bots: NaN, goal: '100' as never, minutes: null as never })).toEqual({ bots: 7, goal: 50, minutes: 10 });
    expect(rulesOf({ mode: 'ffa', bots: -3 }).bots).toBe(0);
  });
  it('reach a guest', () => {
    const rig = new Rig(0.05, 0, config('tdm', 'yard', { bots: 5, goal: 25, minutes: 5 }));
    const host = rig.add('host', true);
    const guest = rig.add('guest');
    rig.run(2);
    expect(guest.cfg).toMatchObject({ bots: 5, goal: 25, minutes: 5 });
    rig.launch(host);
    rig.run(4);
    expect(guest.match!.state.limit).toBe(25);
    expect(guest.match!.state.timeLeft).toBeLessThanOrEqual(300);
    expect(guest.match!.actors.size).toBe(6);
  });
  it('are kept for the next visit', () => {
    const box = new Map<string, string>();
    const old = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => box.get(k) ?? null,
        setItem: (k: string, v: string) => box.set(k, v),
        removeItem: (k: string) => box.delete(k),
      },
    });
    savePick(config('tdm', 'yard', { bots: 9, goal: 75, minutes: 15 }));
    expect(loadPick(true, ['yard'])).toMatchObject({ bots: 9, goal: 75, minutes: 15 });
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: old });
  });
});
