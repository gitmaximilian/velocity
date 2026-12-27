import { clamp } from '../core/Rng';
import { loadCustomMaps, saveCustomMaps, cleanName } from '../core/Storage';
import { NavGrid } from '../sim/NavGrid';
import { setCustomMap } from './index';
import type { MapBlockDef, MapDefinition } from './MapTypes';
import { World } from './World';

export const MATERIALS = ['concrete', 'brick', 'timber', 'steel', 'arch_white', 'sand', 'charcoal', 'signal_glut', 'grass'] as const;
export type EdMaterial = (typeof MATERIALS)[number];
export type EdKind = 'block' | 'glass' | 'ramp' | 'crate' | 'tree' | 'pad' | 'spawnA' | 'spawnB' | 'zone';
/** One thing on the plan. Position is the centre, y the underside. */
export interface EdItem {
  k: EdKind;
  x: number;
  z: number;
  y: number;
  w: number;
  d: number;
  h: number;
  /** Ramps go up towards +x, +z, -x, -z. */
  r: number;
  m: EdMaterial;
}
export interface EdMap {
  v: 1;
  name: string;
  w: number;
  d: number;
  floor: EdMaterial;
  items: EdItem[];
}
const KINDS: EdKind[] = ['block', 'glass', 'ramp', 'crate', 'tree', 'pad', 'spawnA', 'spawnB', 'zone'];
export const MAX_ITEMS = 400;

const r2 = (v: number) => Math.round(v * 100) / 100;
/** Reads a file from anywhere. Everything is checked and limited, or the file is refused. */
export function parseMap(raw: unknown): EdMap | null {
  const o = raw as Partial<EdMap> | null;
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.items) || o.items.length > MAX_ITEMS) return null;
  const num = (v: unknown, a: number, b: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? r2(clamp(v, a, b)) : d);
  const mat = (v: unknown): EdMaterial => (MATERIALS.includes(v as EdMaterial) ? (v as EdMaterial) : 'concrete');
  const items: EdItem[] = [];
  for (const i of o.items as Partial<EdItem>[]) {
    if (!i || !KINDS.includes(i.k as EdKind)) return null;
    items.push({
      k: i.k as EdKind,
      x: num(i.x, -48, 48, 0),
      z: num(i.z, -48, 48, 0),
      y: num(i.y, 0, 14, 0),
      w: num(i.w, 0.1, 60, 2),
      d: num(i.d, 0.1, 60, 2),
      h: num(i.h, 0.1, 14, 2),
      r: Math.floor(num(i.r, 0, 3, 0)),
      m: mat(i.m),
    });
  }
  return { v: 1, name: cleanName(o.name, 'Velocity'), w: num(o.w, 24, 96, 56), d: num(o.d, 24, 96, 40), floor: mat(o.floor), items };
}

export function toDefinition(e: EdMap): MapDefinition {
  const hw = e.w / 2;
  const hd = e.d / 2;
  const blocks: MapBlockDef[] = [{ x: 0, y: -0.5, z: 0, w: e.w, h: 1, d: e.d, material: e.floor }];
  const wall = (x: number, z: number, w: number, d: number) => {
    blocks.push(
      { x, y: 2, z, w, h: 4, d, material: 'arch_white', vaultable: false },
      { x, y: 9, z, w, h: 10, d, material: 'concrete', visible: false }
    );
  };
  wall(0, -hd - 0.3, e.w + 1.2, 0.6);
  wall(0, hd + 0.3, e.w + 1.2, 0.6);
  wall(-hw - 0.3, 0, 0.6, e.d);
  wall(hw + 0.3, 0, 0.6, e.d);
  const def: MapDefinition = {
    id: 'custom',
    backdrop: 'city',
    bounds: { minX: -hw, maxX: hw, minZ: -hd, maxZ: hd },
    killPlaneY: -12,
    previewCamera: { radius: Math.max(e.w, e.d) * 0.62, height: Math.max(e.w, e.d) * 0.36, lookY: 2 },
    blocks,
    ramps: [],
    props: [],
    graphics: [],
    jumpPads: [],
    playerSpawns: [],
    enemySpawns: [],
    zones: [],
    zombieStations: [],
    parcoursRings: [],
    parcoursTargets: [],
  };
  const face = (x: number, z: number) => Math.atan2(x, z);
  for (const i of e.items) {
    if (i.k === 'block') blocks.push({ x: i.x, y: i.y + i.h / 2, z: i.z, w: i.w, h: i.h, d: i.d, material: i.m });
    else if (i.k === 'glass')
      blocks.push({ x: i.x, y: i.y + i.h / 2, z: i.z, w: i.w, h: i.h, d: i.d, material: 'glass', breakable: 'glass' });
    else if (i.k === 'ramp') {
      const x = i.r % 2 === 0;
      const up = i.r < 2;
      def.ramps.push({
        minX: i.x - i.w / 2,
        maxX: i.x + i.w / 2,
        minZ: i.z - i.d / 2,
        maxZ: i.z + i.d / 2,
        axis: x ? 'x' : 'z',
        yStart: up ? i.y : i.y + i.h,
        yEnd: up ? i.y + i.h : i.y,
        material: i.m,
      });
    } else if (i.k === 'crate')
      def.props!.push({
        kind: 'crates',
        x: i.x,
        y: i.y,
        z: i.z,
        cols: clamp(Math.round(Math.max(i.w, i.d) / 1.18), 1, 6),
        rows: clamp(Math.round(i.h / 1.15), 1, 4),
        axis: i.w >= i.d ? 'x' : 'z',
      });
    else if (i.k === 'tree')
      def.props!.push({ kind: 'fir', x: i.x, z: i.z, height: clamp(i.h, 3, 9), seed: Math.abs(Math.round(i.x * 7 + i.z * 13)) + 1 });
    else if (i.k === 'pad') def.jumpPads.push({ x: i.x, y: i.y, z: i.z, radius: 1.2, boostY: 11.5, boostX: 0, boostZ: 0 });
    else if (i.k === 'spawnA') def.playerSpawns.push({ x: i.x, y: i.y + 0.1, z: i.z, yaw: face(i.x, i.z), team: 0 });
    else if (i.k === 'spawnB') def.enemySpawns.push({ x: i.x, y: i.y + 0.1, z: i.z, yaw: face(i.x, i.z), team: 1 });
    else if (i.k === 'zone')
      def.zones.push({ id: 'ABC'[def.zones.length] ?? 'C', x: i.x, y: i.y, z: i.z, r: 4 } as MapDefinition['zones'][number]);
  }
  // Parkour comes for free: once around the zones and spawns, targets on the way
  const stops = [...def.zones, ...def.playerSpawns.slice(0, 2), ...def.enemySpawns.slice(0, 2)].sort(
    (a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x)
  );
  def.parcoursRings = stops.map((s) => ({ x: s.x, y: s.y + 1.2, z: s.z }));
  def.parcoursTargets = def.zones.map((s) => ({ x: s.x, y: s.y + 2.6, z: s.z }));
  const st = def.zones.slice(0, 3);
  (['overclock', 'ammo', 'perk_plates'] as const).forEach(
    (kind, i) => st[i] && def.zombieStations.push({ kind, x: st[i].x + 1.6, y: st[i].y, z: st[i].z, yaw: 0 })
  );
  return def;
}

export interface Problem {
  key: 'ed_p_spawns' | 'ed_p_zones' | 'ed_p_reach' | 'ed_p_blocked';
  n: number;
}
/** What keeps the map from being playable. */
export function problems(e: EdMap): Problem[] {
  const out: Problem[] = [];
  const def = toDefinition(e);
  if (def.playerSpawns.length < 4 || def.enemySpawns.length < 4) out.push({ key: 'ed_p_spawns', n: 0 });
  if (def.zones.length !== 3) out.push({ key: 'ed_p_zones', n: 0 });
  const all = [...def.playerSpawns, ...def.enemySpawns];
  if (!all.length) return out;
  const w = new World();
  w.load(def);
  const stuck = all.filter((s) => !w.col.hasHeadroom(s.x, s.y + 0.1, s.z, 0.35, 1.7)).length;
  if (stuck) out.push({ key: 'ed_p_blocked', n: stuck });
  const nav = NavGrid.build(w.col, all);
  const flow = nav.flow([nav.nearest(all[0])]);
  const lost = [...all, ...def.zones].filter((p) => {
    const i = nav.nearest(p);
    const n = nav.nodes[i];
    return !n || Math.hypot(n.x - p.x, n.z - p.z) > 1.8 || Math.abs(n.y - p.y) > 1.6 || !Number.isFinite(flow.dist[i]);
  }).length;
  if (lost) out.push({ key: 'ed_p_reach', n: lost });
  return out;
}

export function loadDraft(): EdMap {
  return parseMap(loadCustomMaps().draft) ?? starter();
}
export const saveDraft = (e: EdMap): void => saveCustomMaps({ ...loadCustomMaps(), draft: e });
/** The last tested map stays in the map list. */
export function publish(e: EdMap): void {
  saveCustomMaps({ ...loadCustomMaps(), draft: e, live: e });
  setCustomMap(toDefinition(e));
}
export function restoreCustom(): boolean {
  const m = parseMap(loadCustomMaps().live);
  if (m) setCustomMap(toDefinition(m));
  return !!m;
}

/** A small symmetric arena, so nobody starts in front of an empty page. */
export function starter(): EdMap {
  const items: EdItem[] = [];
  const add = (k: EdKind, x: number, z: number, w = 1, d = 1, h = 1, y = 0, m: EdMaterial = 'concrete', r = 0) =>
    items.push({ k, x, z, y, w, d, h, r, m });
  add('block', 0, 0, 10, 10, 2.4, 0, 'brick');
  add('ramp', -8, 0, 6, 3, 2.4, 0, 'timber', 0);
  add('ramp', 8, 0, 6, 3, 2.4, 0, 'timber', 2);
  for (const s of [-1, 1]) {
    add('block', s * 14, s * 10, 8, 1, 3, 0, 'arch_white');
    add('block', s * 14, s * -10, 1, 7, 3, 0, 'arch_white');
    add('glass', 0, s * 11, 8, 0.12, 3, 0);
    add('crate', s * 8, s * 13, 3.5, 1.2, 2.3);
    add('block', s * 19, 0, 2, 5, 1.2, 0, 'timber');
    for (let i = 0; i < 4; i++) add(s < 0 ? 'spawnA' : 'spawnB', s * 25, -9 + i * 6);
    add('zone', 0, s * 15);
  }
  add('zone', 0, 0, 1, 1, 1, 2.4);
  return { v: 1, name: 'Arena', w: 56, d: 40, floor: 'concrete', items };
}
