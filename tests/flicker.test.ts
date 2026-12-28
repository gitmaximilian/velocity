import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/maps';
import type { MapId } from '../src/core/types';
import { facesOf } from './faces';

// Two different surfaces in one plane take turns in front of each other: the picture flickers as soon as one moves.
// Set one of them back by a centimetre or two, or let it end where the other begins.
const say = (c: { at: number[]; n: number[]; area: number; gap: number; a: string; b: string }) =>
  `(${c.at.join(', ')}) facing (${c.n.join(', ')}), ${c.area.toFixed(3)} m², ${(c.gap * 1000).toFixed(1)} mm apart: ${c.a} | ${c.b}`;

const ALL = Object.values(MAPS) as { id: MapId }[];

describe('graphics of the maps', () => {
  for (const map of ALL)
    for (const night of [false, true]) {
      const name = `${map.id}${night ? ' in the night shift' : ''}`;
      it(`${name}: no two surfaces share a place`, () => {
        const { sink, world, def } = facesOf(map.id, night);
        expect(sink.clashes(def, world).map(say)).toEqual([]);
      });
    }

  it('finds surfaces that do share a place', () => {
    const { sink, world, def } = facesOf('academy', false);
    const { x, y, z } = def.playerSpawns[0];
    const before = sink.clashes(def, world).length;
    sink.box({ c: 0xff0000, r: 1 }, x, y + 1, z, 1, 1, 1);
    sink.box({ c: 0x00ff00, r: 1 }, x + 0.5, y + 1, z, 1, 1, 1);
    expect(sink.clashes(def, world).length).toBeGreaterThan(before);
  });

  for (const map of ALL)
    it(`${map.id}: lettering lies on something and nothing covers it`, () => {
      const { sink, def } = facesOf(map.id, true);
      const own = new Set((def.graphics ?? []).map((g) => g.text));
      expect(sink.lostTexts().filter((t) => own.has(t.text))).toEqual([]);
    });
});
