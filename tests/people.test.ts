import { describe, expect, it } from 'vitest';
import { cast, ball } from '../src/view/people/clay';
import { BONES, NIGHT, PEOPLE, SLOTS } from '../src/view/people/parts';
import { GEAR } from '../src/view/people/gear';
import { sculpt } from '../src/view/people/sculpt';

describe('people', () => {
  it('lays a closed net over a ball, facing outwards', () => {
    const n = cast((x, y, z) => ball(x, y, z, 0, 0, 0, 0.1), [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.02);
    for (let i = 0; i < n.pos.length; i += 3) {
      const r = Math.hypot(n.pos[i], n.pos[i + 1], n.pos[i + 2]);
      expect(Math.abs(r - 0.1)).toBeLessThan(0.002);
      expect((n.pos[i] * n.nor[i] + n.pos[i + 1] * n.nor[i + 1] + n.pos[i + 2] * n.nor[i + 2]) / r).toBeGreaterThan(0.98);
    }
    // Every edge of a closed net belongs to two triangles that run through it in opposite directions
    const edges = new Set<string>();
    for (let i = 0; i < n.idx.length; i += 3) for (let j = 0; j < 3; j++) edges.add(`${n.idx[i + j]}>${n.idx[i + ((j + 1) % 3)]}`);
    for (const e of edges) expect(edges.has(e.split('>').reverse().join('>'))).toBe(true);
  });
  it.each([...PEOPLE, ...NIGHT])('%s is as tall as a person, hangs on its bones and stays within the budget', (who) => {
    const b = sculpt(who, 2);
    const n = b.shade.length;
    expect(b.idx.length / 3).toBeLessThan(16000);
    let top = 0;
    let low = 1;
    for (let i = 0; i < n; i++) {
      const y = b.pos[i * 3 + 1];
      top = Math.max(top, y);
      low = Math.min(low, y);
      expect(b.weight[i * 4] + b.weight[i * 4 + 1] + b.weight[i * 4 + 2] + b.weight[i * 4 + 3]).toBe(255);
      expect(b.bone[i * 4]).toBeLessThan(BONES.length);
      expect(b.slots[i * 4]).toBeLessThan(SLOTS.length);
      expect(Number.isFinite(b.nor[i * 3])).toBe(true);
    }
    expect(top).toBeGreaterThan(1.76);
    expect(top).toBeLessThan(1.92);
    expect(Math.abs(low)).toBeLessThan(0.02);
    expect(Math.max(...b.idx)).toBeLessThan(n);
  });
  it.each(GEAR)('%s hangs on bones and stays small enough for a crowd', (what) => {
    const b = sculpt(what, 2);
    const n = b.shade.length;
    expect(n).toBeGreaterThan(100);
    expect(b.idx.length / 3).toBeLessThan(8000);
    for (let i = 0; i < n; i++) {
      expect(b.weight[i * 4] + b.weight[i * 4 + 1] + b.weight[i * 4 + 2] + b.weight[i * 4 + 3]).toBe(255);
      expect(Number.isFinite(b.nor[i * 3])).toBe(true);
    }
  });
});
