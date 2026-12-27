import { describe, expect, it } from 'vitest';
import { MAPS, PLAYABLE } from '../src/maps';
import { parseMap, problems, starter, toDefinition } from '../src/maps/custom';
import { NavGrid, type P3 } from '../src/sim/NavGrid';
import { world } from './helpers';
import type { MapId } from '../src/core/types';

describe.each(Object.values(MAPS).map((m) => [m.id, m] as const))('map %s', (id, def) => {
  const w = world(id as MapId);
  const nav = NavGrid.build(w.col, [...def.playerSpawns, ...def.enemySpawns]);
  const flow = nav.flow([nav.nearest(def.playerSpawns[0])]);
  const reach = (p: P3, tol: number): boolean => {
    const i = nav.nearest(p);
    const n = nav.nodes[i];
    return !!n && Math.hypot(n.x - p.x, n.z - p.z) <= tol && Math.abs(n.y - p.y) < 1.6 && Number.isFinite(flow.dist[i]);
  };
  it('connects every spawn, zone and station', () => {
    for (const s of [...def.playerSpawns, ...def.enemySpawns]) expect(reach(s, 1), `spawn ${s.x} ${s.z}`).toBe(true);
    for (const z of def.zones) expect(reach(z, 1.7), `zone ${z.x} ${z.z}`).toBe(true);
    for (const s of def.zombieStations) expect(reach(s, 2), s.kind).toBe(true);
  });
  it('has room at every spawn and ring', () => {
    for (const s of [...def.playerSpawns, ...def.enemySpawns])
      expect(w.col.hasHeadroom(s.x, s.y + 0.1, s.z, 0.35, 1.7), `${s.x} ${s.z}`).toBe(true);
    w.breakables.forEach((b) => (b.box.disabled = true));
    for (const r of def.parcoursRings) expect(w.col.hasHeadroom(r.x, r.y - 0.25, r.z, 0.25, 0.5), `ring ${r.x} ${r.z}`).toBe(true);
  });
  it('offers enough spawns for every mode', () => {
    if (!PLAYABLE.includes(id as (typeof PLAYABLE)[number])) return;
    expect(def.playerSpawns.length).toBeGreaterThanOrEqual(4);
    expect(def.enemySpawns.length).toBeGreaterThanOrEqual(4);
    expect(def.zones).toHaveLength(3);
  });
});

describe('own maps', () => {
  it('starts with a playable arena', () => {
    expect(problems(starter())).toEqual([]);
    expect(toDefinition(starter()).zones).toHaveLength(3);
  });
  it('survives export and import', () => {
    expect(parseMap(JSON.parse(JSON.stringify(starter())))).toEqual(starter());
  });
  it('refuses broken files and limits every number', () => {
    for (const bad of [
      null,
      5,
      {},
      { v: 2, items: [] },
      { v: 1, items: [{ k: 'virus' }] },
      { v: 1, items: Array(5000).fill({ k: 'block' }) },
    ])
      expect(parseMap(bad)).toBeNull();
    const m = parseMap({ v: 1, name: '<b>x</b>', w: 1e9, d: NaN, items: [{ k: 'block', x: 1e9, w: -5, h: 'a', m: 'lava' }] })!;
    expect(m.w).toBe(96);
    expect(m.items[0]).toMatchObject({ x: 48, w: 0.1, h: 2, m: 'concrete' });
  });
  it('names what is missing', () => {
    const m = starter();
    m.items = m.items.filter((i) => i.k !== 'zone' && i.k !== 'spawnA');
    expect(problems(m).map((p) => p.key)).toEqual(['ed_p_spawns', 'ed_p_zones']);
  });
});
