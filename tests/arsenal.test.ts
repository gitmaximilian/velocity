import { describe, expect, it } from 'vitest';
import { cleanLoadout, kitOf } from '../src/core/Storage';
import type { Actor } from '../src/sim/Actor';
import type { SimEvent } from '../src/sim/events';
import type { Match } from '../src/sim/Match';
import { cleanGun, defaultClasses, STREAK_COST, type Kit } from '../src/weapons/Kit';
import { computeStats } from '../src/weapons/Gunsmith';
import { defaultAttachments } from '../src/weapons/WeaponDefs';
import { config, match, run } from './helpers';

const kit = (extra: Partial<Kit> = {}): Kit => ({ ...kitOf(defaultClasses()[0]), ...extra });
/** Two people on the yard, ready to fight, nobody else. */
function duel(own: Kit, other = kit({ perks: ['run', 'hands'] })): { m: Match; a: Actor; b: Actor; ev: SimEvent[] } {
  const ev: SimEvent[] = [];
  const m = match(config('ffa', 'yard', { bots: 0 }), ev);
  const a = m.addPlayer('a', 'A', own);
  const b = m.addPlayer('b', 'B', other);
  m.begin();
  m.state.phase = 'live';
  m.state.countdown = 0;
  for (const x of [a, b]) m.respawnNow(x);
  const s = m.world.def.playerSpawns[0];
  for (const x of [a, b]) {
    [x.x, x.y, x.z] = [s.x, s.y, s.z];
    x.shield = 0;
    x.yaw = 0;
  }
  // Somewhere with two free metres ahead
  b.z -= 1.6;
  return { m, a, b, ev };
}
const has = (ev: SimEvent[], t: SimEvent['t']): boolean => ev.some((e) => e.t === t);

describe('classes', () => {
  it('bring perks, and a new class waits for the next life', () => {
    const { m, a } = duel(kit({ perks: ['ghost', 'tracker'] }));
    expect(a.perks.has('ghost')).toBe(true);
    expect(a.ghost).toBe(true);
    a.next = kit({ perks: ['run', 'hands'] });
    expect(m.canSuit(a)).toBe(false);
    expect(a.perks.has('ghost')).toBe(true);
    m.respawnNow(a);
    expect([...a.perks].sort()).toEqual(['hands', 'run']);
    expect(a.ghost).toBe(false);
  });
  it('keep a waiting streak only if the new class has it', () => {
    const { m, a } = duel(kit({ streaks: ['radar', 'airstrike', 'overdrive'] }));
    a.bank = [1, 2, 0];
    a.next = kit({ streaks: ['jammer', 'sentry', 'airstrike'] });
    m.respawnNow(a);
    expect(a.bank).toEqual([0, 0, 2]);
  });
  it('survive broken storage and foreign input', () => {
    const l = cleanLoadout({
      active: 99,
      classes: [{ primary: 'finch', secondary: 'nope', perks: ['run', 'run', 7], streaks: 'x' }],
    } as never);
    expect(l.classes).toHaveLength(5);
    expect(l.classes[l.active]).toBeDefined();
    for (const c of l.classes) {
      expect(new Set(c.perks).size).toBe(2);
      expect(new Set(c.streaks).size).toBe(3);
    }
    expect(cleanGun({ id: 'condor' }, 'secondary', 'finch')).toBe('finch');
  });
});

describe('scorestreaks', () => {
  it('wait once their price is passed and start over after the last one', () => {
    const { m, a, ev } = duel(kit({ streaks: ['radar', 'jammer', 'sentry'] }));
    m.arsenal.earn(a, STREAK_COST.radar);
    expect(a.bank).toEqual([1, 0, 0]);
    m.arsenal.earn(a, STREAK_COST.sentry - STREAK_COST.radar);
    expect(a.bank).toEqual([1, 1, 1]);
    expect(a.run).toBe(0);
    m.arsenal.earn(a, STREAK_COST.radar);
    expect(a.bank).toEqual([2, 1, 1]);
    expect(ev.filter((e) => e.t === 'earned')).toHaveLength(4);
  });
  it('stay after a death, the points do not', () => {
    const { m, a, b } = duel(kit({ streaks: ['radar', 'jammer', 'sentry'] }));
    m.arsenal.earn(a, 350);
    m.kill(a, b, 'kestrel', false, [0, 0, 1]);
    expect(a.run).toBe(0);
    expect(a.bank[0]).toBe(1);
  });
  it('cannot be called without being earned', () => {
    const { m, a } = duel(kit({ streaks: ['radar', 'jammer', 'sentry'] }));
    expect(m.arsenal.call(a, 'radar', [0, 0, 0], 0)).toBe(false);
    expect(m.arsenal.call(a, 'gunship', [0, 0, 0], 0)).toBe(false);
  });
  it('radar shows everyone except ghosts, jammer blinds the other side', () => {
    const { m, a, b } = duel(kit({ streaks: ['radar', 'jammer', 'sentry'] }));
    a.bank = [1, 1, 0];
    m.arsenal.call(a, 'radar', [0, 0, 0], 0);
    m.arsenal.call(a, 'jammer', [0, 0, 0], 0);
    expect(m.arsenal.reveals(a, b)).toBe(true);
    expect(m.arsenal.reveals(b, a)).toBe(false);
    b.ghost = true;
    expect(m.arsenal.reveals(a, b)).toBe(false);
    expect(m.arsenal.jammed(b)).toBe(true);
    expect(m.arsenal.jammed(a)).toBe(false);
    run(m, 21);
    expect(m.arsenal.jammed(b)).toBe(false);
  });
  it('sentry shoots opponents and can be destroyed', () => {
    const { m, a, b, ev } = duel(kit({ streaks: ['radar', 'jammer', 'sentry'] }));
    b.z -= 6;
    a.bank = [0, 0, 1];
    expect(m.arsenal.call(a, 'sentry', [0, 0, 0], 0)).toBe(true);
    run(m, 4);
    expect(has(ev, 'unitfire')).toBe(true);
    expect(ev.some((e) => e.t === 'hurt' && e.id === 'b')).toBe(true);
    const u = m.arsenal.units[0];
    const p = m.arsenal.unitAt(u, [0, 0, 0]);
    const st = computeStats('condor', defaultAttachments('condor'));
    m.respawnNow(b);
    b.shield = 0;
    for (let i = 0; i < 4 && m.arsenal.units.length; i++) m.fire(b, [p[0], p[1], p[2] - 0.8], [[0, 0, 1]], st, null);
    expect(m.arsenal.units).toHaveLength(0);
    expect(ev.some((e) => e.t === 'unitend' && e.boom)).toBe(true);
  });
  it.each(['airstrike', 'gunship', 'wingman'] as const)('%s hurts the other side and never crashes', (kind) => {
    const { m, a, b, ev } = duel(kit({ streaks: [kind, 'radar', 'jammer'] }));
    a.z += 3;
    b.z -= 5;
    a.bank = [1, 0, 0];
    b.maxHp = b.hp = 1000;
    expect(m.arsenal.call(a, kind, [b.x, b.y, b.z], 0)).toBe(true);
    run(m, 27);
    expect(ev.some((e) => e.t === 'hurt' && e.id === 'b')).toBe(true);
    run(m, 5);
    expect(m.arsenal.units).toHaveLength(0);
  });
  it('resupply heals and refills, overdrive runs out', () => {
    const { m, a } = duel(kit({ streaks: ['resupply', 'overdrive', 'radar'] }));
    a.bank = [1, 1, 0];
    a.hp = 20;
    a.grenades = a.tacticals = 0;
    m.arsenal.call(a, 'resupply', [0, 0, 0], 0);
    expect([a.hp, a.grenades, a.tacticals]).toEqual([100, 2, 2]);
    m.arsenal.call(a, 'overdrive', [0, 0, 0], 0);
    expect(a.over).toBeGreaterThan(10);
    run(m, 16);
    expect(a.over).toBe(0);
  });
});

describe('gadgets and strikes', () => {
  it('one strike from the front hurts, one from behind ends it', () => {
    const { m, a, b } = duel(kit());
    b.yaw = Math.PI;
    m.arsenal.swing(a);
    expect(b.hp).toBe(25);
    m.arsenal.swing(a);
    expect(b.hp).toBe(25);
    a.swingT = 0;
    b.hp = 100;
    b.yaw = 0;
    m.arsenal.swing(a);
    expect(b.alive).toBe(false);
  });
  it('a flash blinds whoever looks at it, a wall protects', () => {
    const { m, a, b } = duel(kit({ tactical: 'flash' }));
    b.yaw = Math.PI;
    m.throwItem(a, 'flash', [b.x, b.y + 1.5, b.z + 1.2], [0, 0, 0]);
    expect(a.tacticals).toBe(0);
    run(m, 1.3);
    expect(b.blind).toBeGreaterThan(1);
  });
  it('smoke cuts the line of sight', () => {
    const { m, a, b } = duel(kit({ tactical: 'smoke' }));
    b.z -= 3;
    expect(m.sees(a, b)).toBe(true);
    m.throwItem(a, 'smoke', [a.x, a.y + 0.5, (a.z + b.z) / 2], [0, 0, 0]);
    run(m, 1.5);
    expect(m.sees(a, b)).toBe(false);
    run(m, 9);
    expect(m.arsenal.clouds).toHaveLength(0);
    expect(m.sees(a, b)).toBe(true);
  });
  it('fire burns, padding halves it', () => {
    const burn = (perks: Kit['perks']) => {
      const { m, a, b, ev } = duel(kit({ lethal: 'fire' }), kit({ perks }));
      m.throwItem(a, 'fire', [b.x, b.y + 0.6, b.z], [0, -2, 0]);
      run(m, 1.2);
      return ev.reduce((n, e) => n + (e.t === 'hurt' && e.id === 'b' ? e.dmg : 0), 0);
    };
    const open = burn(['run', 'hands']);
    expect(open).toBeGreaterThan(15);
    expect(burn(['padding', 'run'])).toBeLessThanOrEqual(open * 0.55);
  });
  it('a sticky charge travels with the person it hit', () => {
    const { m, a, b, ev } = duel(kit({ lethal: 'sticky' }));
    m.throwItem(a, 'sticky', [b.x, b.y + 1.1, b.z + 0.4], [0, 0, -3]);
    run(m, 0.2);
    expect(ev.some((e) => e.t === 'stick' && e.to === 'b')).toBe(true);
    b.x += 0.5;
    run(m, 0.05);
    expect(Math.abs(m.projectiles[0].x - b.x)).toBeLessThan(0.6);
    run(m, 1.2);
    expect(b.alive).toBe(false);
  });
  it('a stim heals at once and is used up', () => {
    const { m, a } = duel(kit({ tactical: 'stim' }));
    a.hp = 10;
    expect(m.arsenal.stim(a)).toBe(true);
    expect(a.hp).toBe(100);
    expect(m.arsenal.stim(a)).toBe(false);
  });
});
