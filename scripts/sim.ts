import { writeFileSync, mkdirSync } from 'node:fs';
import type { ModeId, PlayableMapId, Vec3 } from '../src/core/types';
import { getMap, PLAYABLE } from '../src/maps';
import { World } from '../src/maps/World';
import { createMode } from '../src/modes';
import { Match } from '../src/sim/Match';

/** Bots only, no graphics. Prints standstill, kills and hot spots, and writes a heat map per map. */
const minutes = Number(process.argv[2] ?? 10);
const mode = (process.argv[3] ?? 'tdm') as ModeId;
const only = process.argv[4] as PlayableMapId | undefined;
mkdirSync('docs/heatmaps', { recursive: true });
for (const id of only ? [only] : PLAYABLE) {
  const def = getMap(id);
  const w = new World();
  w.load(def);
  const cfg = { mapId: id, mode, difficulty: 'mercenary' as const, bots: 7, time: 'day' as const, seed: 42 };
  const m = new Match(cfg, w, createMode(mode), true, (e) => {
    if (e.t === 'kill' && e.w === 'train') trains++;
    if (e.t === 'kill' && e.w === 'fall') falls++;
  });
  let trains = 0;
  let falls = 0;
  m.begin();
  const visits = new Map<string, number>();
  const t0 = performance.now();
  const N = minutes * 3600;
  for (let i = 0; i < N; i++) {
    m.tick(1 / 60);
    if (m.over) {
      m.over = false;
      m.state.phase = 'live';
      m.state.teams = [0, 0];
      m.state.timeLeft = 600;
      for (const a of m.actors.values()) a.score = a.level = 0;
    }
    if (i % 12 === 0)
      for (const a of m.actors.values())
        if (a.alive) {
          const k = `${Math.round(a.x)},${Math.round(a.z)}`;
          visits.set(k, (visits.get(k) ?? 0) + 1);
        }
  }
  const ms = performance.now() - t0;
  let idle = 0;
  let alive = 0;
  for (const b of m.bots.values()) {
    idle += b.idleTime;
    alive += b.aliveTime;
  }
  const spots = new Map<string, number>();
  for (const d of m.deathsAt) {
    const k = `${Math.round(d[0] / 8)},${Math.round(d[1] / 3.5)},${Math.round(d[2] / 8)}`;
    spots.set(k, (spots.get(k) ?? 0) + 1);
  }
  const top = Math.max(0, ...spots.values()) / Math.max(1, m.deathsAt.length);
  const by = { rusher: 0, flanker: 0, anchor: 0 };
  let shots = 0;
  let hits = 0;
  for (const b of m.bots.values()) {
    by[b.persona] += b.a.kills;
    shots += b.a.shots;
    hits += b.a.hits;
  }
  console.log(
    `${id.padEnd(12)} still ${((idle / alive) * 100).toFixed(2)} %  deaths ${m.deathsAt.length}  hottest 8 m cell ${(top * 100).toFixed(1)} %  hit rate ${((hits / shots) * 100).toFixed(0)} %  kills r/f/a ${by.rusher}/${by.flanker}/${by.anchor}  train ${trains} fall ${falls}  ${(ms / N).toFixed(3)} ms/tick`
  );
  writeFileSync(`docs/heatmaps/${id}.svg`, svg(def, visits, m.deathsAt));
}

function svg(def: ReturnType<typeof getMap>, visits: Map<string, number>, deaths: Vec3[]): string {
  const b = def.bounds;
  const S = 10;
  const X = (x: number) => ((x - b.minX) * S).toFixed(1);
  const Z = (z: number) => ((z - b.minZ) * S).toFixed(1);
  const max = Math.max(...visits.values());
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${(b.maxX - b.minX) * S} ${(b.maxZ - b.minZ) * S}"><rect width="100%" height="100%" fill="#14202b"/>`,
  ];
  for (const k of def.blocks)
    if (k.minimap !== false && k.collidable !== false)
      out.push(
        `<rect x="${X(k.x - k.w / 2)}" y="${Z(k.z - k.d / 2)}" width="${k.w * S}" height="${k.d * S}" fill="#8fa1ae" opacity=".35"/>`
      );
  for (const [k, n] of visits) {
    const [x, z] = k.split(',').map(Number);
    out.push(
      `<rect x="${X(x - 0.5)}" y="${Z(z - 0.5)}" width="${S}" height="${S}" fill="#2f5bff" opacity="${(Math.sqrt(n / max) * 0.7).toFixed(2)}"/>`
    );
  }
  for (const d of deaths) out.push(`<circle cx="${X(d[0])}" cy="${Z(d[2])}" r="5" fill="#ff4b1f" opacity=".5"/>`);
  return out.join('') + '</svg>\n';
}
