import { describe, expect, it } from 'vitest';
import { Blade, type Press } from '../src/weapons/Blade';
import { WeaponSystem, type WeaponContext } from '../src/weapons/WeaponSystem';
import { config } from './helpers';
import { Rig } from './rig';

const OFF: Press = { down: false, now: false };
const TAP: Press = { down: true, now: true };
const DT = 1 / 120;
const ctx = { stance: 'stand', grounded: true, speed: 0, fastHands: false, rapidFire: false, canFire: true } as unknown as WeaponContext;

/** Runs guns and knife together. `keys` tells what is pressed at which step. */
function play(steps: number, keys: Record<number, string>, hold: (i: number) => boolean = () => false) {
  const g = new WeaponSystem();
  const kit = { primary: 'argon', secondary: 'pip' } as const;
  g.equip([kit.primary, kit.secondary], {});
  g.raise = 1;
  const b = new Blade();
  const out: { cuts: number[]; shot: number } = { cuts: [], shot: -1 };
  for (let i = 0; i < steps; i++) {
    const now = keys[i];
    const press = { down: now === 'fire' || hold(i), now: now === 'fire' };
    if (b.update(DT, g.knife, g.raise, true, press, OFF)) out.cuts.push(i * DT);
    const s = g.update(DT, { isDown: (a) => a === 'fire' && press.down, framePressed: (a) => a === now }, ctx);
    if (s && out.shot < 0) out.shot = i * DT;
  }
  return out;
}

describe('a quick cut in between', () => {
  it('draw, cut and shoot again take less than half a second', () => {
    // 3, click right after it, back with Q, then the trigger
    const r = play(120, { 0: 'slot3', 3: 'fire', 14: 'swap' }, (i) => i > 16);
    expect(r.cuts).toHaveLength(1);
    expect(r.cuts[0]).toBeLessThan(0.09);
    expect(r.shot).toBeGreaterThan(0);
    expect(r.shot).toBeLessThan(0.45);
  });
  it('does not lose a click that comes too early, and does not keep it forever', () => {
    const b = new Blade();
    expect(b.update(DT, true, 0.05, true, TAP, OFF)).toBeNull();
    expect(b.update(DT, true, 0.5, true, OFF, OFF)).toBe('light');
    const late = new Blade();
    late.update(DT, true, 0.05, true, OFF, TAP);
    expect(late.update(1, true, 1, true, OFF, OFF)).toBeNull();
  });
  it('putting it away and out again never cuts faster', () => {
    const b = new Blade();
    expect(b.update(DT, true, 1, true, TAP, OFF)).toBe('light');
    b.update(0.1, false, 1, true, OFF, OFF);
    expect(b.update(0.1, true, 1, true, TAP, OFF)).toBeNull();
    expect(b.update(0.3, true, 1, true, { down: true, now: false }, OFF)).toBe('light');
  });
  it('counts as a knife for a guest who has just drawn it', () => {
    const rig = new Rig(0.05, 0, config('tdm', 'yard', { bots: 0 }));
    const host = rig.add('host', true);
    const guest = rig.add('guest');
    rig.run(2);
    rig.launch(host);
    rig.run(5);
    const a = host.match!.actors.get('guest')!;
    expect(a.blade).toBe(false);
    let blade = false;
    const old = host.match!.arsenal.swing.bind(host.match!.arsenal);
    host.match!.arsenal.swing = (x, h) => {
      blade = x.blade;
      old(x, h);
    };
    guest.swing(false, true);
    rig.run(0.3);
    expect(blade).toBe(true);
  });
});
