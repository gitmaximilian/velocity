import { MAPS } from '../src/maps';
import { World } from '../src/maps/World';
import { NavGrid } from '../src/sim/NavGrid';

/** Every spawn, zone and station must be reachable. */
let bad = 0;
for (const def of Object.values(MAPS)) {
  const w = new World();
  w.load(def);
  const t = performance.now();
  const nav = NavGrid.build(w.col, [...def.playerSpawns, ...def.enemySpawns]);
  const ms = performance.now() - t;
  const flow = nav.flow([nav.nearest(def.playerSpawns[0])]);
  const lost: string[] = [];
  const check = (what: string, p: { x: number; y: number; z: number }, tol = 1.7) => {
    const i = nav.nearest(p);
    const n = nav.nodes[i];
    if (!n || Math.hypot(n.x - p.x, n.z - p.z) > tol || Math.abs(n.y - p.y) > 1.6 || !Number.isFinite(flow.dist[i]))
      lost.push(`${what} (${p.x}, ${p.y.toFixed(1)}, ${p.z}) → ${n ? `${n.x.toFixed(1)}, ${n.y.toFixed(1)}, ${n.z.toFixed(1)}` : '-'}`);
  };
  def.playerSpawns.forEach((s, i) => check(`playerSpawn ${i}`, s, 1));
  def.enemySpawns.forEach((s, i) => check(`enemySpawn ${i}`, s, 1));
  def.zones.forEach((s, i) => check(`zone ${i}`, s));
  def.zombieStations.forEach((s) => check(s.kind, s, 2));
  w.breakables.forEach((b) => (b.box.disabled = true));
  def.parcoursRings.forEach((s, i) => {
    if (!w.col.hasHeadroom(s.x, s.y - 0.25, s.z, 0.25, 0.5)) lost.push(`ring ${i} in wall`);
  });
  def.parcoursTargets.forEach((s, i) => {
    if (!w.col.hasHeadroom(s.x, s.y - 0.3, s.z, 0.2, 0.6)) lost.push(`target ${i} in wall`);
  });
  bad += lost.length;
  console.log(
    `${def.id.padEnd(12)} ${String(nav.nodes.length).padStart(5)} nodes ${ms.toFixed(0).padStart(4)} ms  boxes ${w.col.boxes.length}  breakables ${w.breakables.length}`
  );
  lost.forEach((l) => console.log('   ✗ ' + l));
}
process.exit(bad ? 1 : 0);
