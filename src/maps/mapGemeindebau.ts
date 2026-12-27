import type { MapBlockDef, MapDefinition } from './MapTypes';
import { STOREY_H } from './UrbanKit';

// Gemeindebau: a real 1970s Viennese housing court at 1:1 scale.
// Building footprints come from OpenStreetMap (© OpenStreetMap contributors, ODbL), rotated by 22.9° so every
// wing is axis-aligned. +x runs east along the street, +z runs south. The first player spawn is the photo viewpoint.
const F1 = STOREY_H; // first floor
const F2 = STOREY_H * 2;
const ROOF = STOREY_H * 4;

type Material = MapBlockDef['material'];

function span(
  minX: number, maxX: number, y0: number, y1: number, minZ: number, maxZ: number,
  material: Material, extra: Partial<MapBlockDef> = {}
): MapBlockDef {
  return {
    x: (minX + maxX) / 2, y: (y0 + y1) / 2, z: (minZ + maxZ) / 2,
    w: maxX - minX, h: y1 - y0, d: maxZ - minZ, material, vaultable: false, ...extra,
  };
}

const flat = (minX: number, maxX: number, top: number, minZ: number, maxZ: number, material: Material): MapBlockDef =>
  span(minX, maxX, 0, top, minZ, maxZ, material, { collidable: false, minimap: false });

const border = (minX: number, maxX: number, minZ: number, maxZ: number): MapBlockDef =>
  span(minX, maxX, 0, 16, minZ, maxZ, 'concrete', { visible: false, minimap: false });

const hedge = (minX: number, maxX: number, minZ: number, maxZ: number, h = 1.25): MapBlockDef =>
  span(minX, maxX, 0, h, minZ, maxZ, 'hedge', { vaultable: true });

const backdrop = (minX: number, maxX: number, minZ: number, maxZ: number, h = ROOF + 0.4): MapBlockDef =>
  span(minX, maxX, 0, h, minZ, maxZ, 'plaster_white', { collidable: false, minimap: false });

/** Wall along z at a fixed x. Openings leave a sill (0 = door) and always reach the ceiling. */
function wallZ(x: number, y0: number, y1: number, from: number, to: number, openings: [number, number, number][]): MapBlockDef[] {
  const out: MapBlockDef[] = [];
  let cursor = from;
  for (const [a, b, sill] of openings) {
    out.push(span(x - 0.17, x + 0.17, y0, y1, cursor, a, 'plaster_white'));
    if (sill > 0) out.push(span(x - 0.17, x + 0.17, y0, y0 + sill, a, b, 'plaster_white', { vaultable: true }));
    cursor = b;
  }
  out.push(span(x - 0.17, x + 0.17, y0, y1, cursor, to, 'plaster_white'));
  return out;
}

export const MAP_GEMEINDEBAU: MapDefinition = {
  id: 'gemeindebau',
  name: 'Gemeindebau',
  subtitle: 'Wiener Wohnhof · Sackgasse, Baugerüst, Kellergang & Rohbau',
  accentTag: 'WIEN / 1:1',
  credit: 'Grundriss © OpenStreetMap-Mitwirkende',
  environment: 'vienna',
  zombiePathing: true,
  bounds: { minX: -31, maxX: 37, minZ: -27, maxZ: 36 },
  killPlaneY: -12,
  previewCamera: { radius: 40, height: 25, lookY: 2 },
  blocks: [
    // Ground: one collision slab, everything above it is a thin decal
    span(-100, 110, -1, 0, -100, 100, 'grass', { minimap: false }),
    flat(-27, 105, 0.02, -17, -4, 'asphalt'),
    flat(-27, -9, 0.021, -4, 6, 'asphalt'),
    // Kerbs and footpaths
    flat(-31, 105, 0.03, -18.2, -17, 'paving'),
    flat(-9, 105, 0.03, -4, -2.6, 'paving'),
    flat(-31, -27, 0.03, -22, 36, 'paving'),
    flat(-15.2, -12.8, 0.03, -22, -18.2, 'paving'),
    flat(3.8, 6.2, 0.03, -22, -18.2, 'paving'),
    flat(-20, 13.4, 0.03, -26.5, -22, 'paving'),
    flat(-27, 3.6, 0.028, 11.6, 14, 'paving'),
    flat(-8.6, -6.4, 0.026, -2.6, 11.6, 'paving'),
    flat(-1.2, 1.2, 0.026, 14, 34, 'paving'),
    flat(3.6, 28, 0.026, 18.5, 22.5, 'paving'),
    flat(17.4, 19.4, 0.024, -2.6, 18.5, 'paving'),
    flat(-1.2, 28, 0.024, 32.4, 34.4, 'paving'),
    flat(26, 28, 0.022, -2.6, 34.4, 'paving'),
    // Sandpit
    flat(-22, -17, 0.04, 23, 28, 'sand'),

    // West wing
    span(-42.5, -31, 0, ROOF + 0.4, -27, 60, 'plaster_white'),
    // North wing: solid upper floors above a walkable ground-floor corridor
    span(-27, 13.4, F1 - 0.3, ROOF + 0.4, -33, -22, 'plaster_beige'),
    span(-27, 13.4, 0, F1 - 0.3, -33, -26.5, 'plaster_beige'),
    span(-31, -20, 0, F1 - 0.3, -26.5, -22, 'plaster_beige'),
    span(-31, -27, F1 - 0.3, ROOF + 0.4, -26.5, -22.6, 'plaster_beige', { minimap: false }),
    span(-20, -15.3, 0, F1 - 0.3, -22.4, -22, 'plaster_beige'),
    span(-12.7, 3.7, 0, F1 - 0.3, -22.4, -22, 'plaster_beige'),
    span(6.3, 13.4, 0, F1 - 0.3, -22.4, -22, 'plaster_beige'),
    // Corridor cover: storage cage and bike racks
    span(-6.4, -4.4, 0, 1.1, -26.5, -25, 'wood', { vaultable: true }),
    span(9, 10.2, 0, 2.6, -24.4, -22.4, 'raw_block'),

    // South wing, ground floor split by a passage
    span(3.6, 15.5, 0, F1 - 0.2, 9.3, 18.5, 'plaster_white'),
    span(3.6, 15.5, 0, F1 - 0.2, 22.5, 31.4, 'plaster_white'),
    span(3.6, 15.5, F1 - 0.2, F1, 9.3, 31.4, 'concrete', { minimap: false }),
    // First floor is gutted for renovation: windows are big enough to dive through
    ...wallZ(3.77, F1, F2 + 0.1, 9.3, 31.4, [[11, 14, 0.8], [17.5, 20.5, 0.8], [26, 29, 0.8]]),
    ...wallZ(15.33, F1, F2 + 0.1, 9.3, 31.4, [[12, 15, 0.8], [20, 24, 0]]),
    span(3.94, 7, F1, F2 + 0.1, 9.3, 9.64, 'plaster_white'),
    span(7, 12, F1, F1 + 0.8, 9.3, 9.64, 'plaster_white', { vaultable: true }),
    span(12, 15.16, F1, F2 + 0.1, 9.3, 9.64, 'plaster_white'),
    span(3.94, 15.16, F1, F2 + 0.1, 31.06, 31.4, 'plaster_white'),
    span(3.94, 8.8, F1, F2 + 0.1, 16.3, 16.6, 'raw_block', { minimap: false }),
    span(11, 15.16, F1, F2 + 0.1, 25.2, 25.5, 'raw_block', { minimap: false }),
    span(6.2, 7.6, F1, F1 + 1, 22.6, 24, 'raw_block', { vaultable: true, minimap: false }),
    span(3.6, 15.5, F2 + 0.1, ROOF + 0.4, 9.3, 31.4, 'plaster_white', { minimap: false }),

    // Scaffold decks on the west wing, lined up with its stair towers
    span(-31, -28.5, F1 - 0.12, F1, -6, 10, 'wood', { minimap: false }),
    span(-31, -28.5, F2 - 0.12, F2, -18, -12, 'wood', { minimap: false }),
    span(-28.62, -28.5, F2, F2 + 1.05, -18, -13, 'wood', { vaultable: true, minimap: false }),
    // Landing on the east side of the south wing
    span(15.5, 18.3, F1 - 0.12, F1, 18.5, 25, 'wood', { minimap: false }),

    // Hedges
    hedge(-26, -16.2, -20.4, -19), hedge(-11.8, 2.8, -20.4, -19), hedge(7.2, 13.4, -20.4, -19),
    hedge(-26, -10, 14.6, 15.8), hedge(-7.2, -2.2, 14.6, 15.8),
    hedge(-5.6, 2.6, -1.6, -0.4), hedge(28.6, 34, 14, 15.2), hedge(22.8, 27.4, 24.6, 25.8),
    // Boundary hedge and fences, with tall invisible colliders so nobody bunnyhops out of the court
    hedge(13.4, 37, -27.6, -26.4, 2), hedge(-31, 37, 36, 37.2, 2),
    border(13.4, 38, -28, -27), border(-31, 38, 36, 37), border(37, 38, -28, 37),

    // Backdrop at the surveyed positions: rear wing, far wing, next south wing, car deck
    backdrop(5, 17, -62, -36), backdrop(21, 60, -80, -69),
    backdrop(3.6, 15.5, 41, 73),
    span(43, 74, 0, 3.4, -2, 50, 'concrete', { collidable: false, minimap: false }),
    flat(43, 74, 3.42, -2, 50, 'asphalt'),
  ],
  ramps: [
    { minX: -31, maxX: -28.5, minZ: 10, maxZ: 16.5, yStart: F1, yEnd: 0, axis: 'z', material: 'wood' },
    { minX: -31, maxX: -28.5, minZ: -12, maxZ: -6, yStart: F2, yEnd: F1, axis: 'z', material: 'wood' },
    { minX: 15.7, maxX: 18.3, minZ: 12, maxZ: 18.5, yStart: 0, yEnd: F1, axis: 'z', material: 'wood' },
  ],
  props: [
    // Facades
    { kind: 'facade', side: '+x', plane: -31, from: -22, to: 60, bays: 'WLLWSWLLWWLLWSWLLWWLLWSWLLW', parapet: 'white' },
    { kind: 'facade', side: '+z', plane: -22, from: -26, to: 13.4, bays: 'WLWWLWWLWWLWW', firstStorey: 1, parapet: 'brick' },
    { kind: 'facade', side: '+x', plane: 13.4, from: -33, to: -22, bays: '.W.', firstStorey: 1 },
    { kind: 'facade', side: '-x', plane: 3.6, from: 9.3, to: 31.4, bays: 'WLLWLLW', firstStorey: 2, parapet: 'green' },
    { kind: 'facade', side: '+x', plane: 15.5, from: 9.3, to: 31.4, bays: 'WWLWLWW', firstStorey: 2, parapet: 'green' },
    { kind: 'facade', side: '-z', plane: 9.3, from: 3.6, to: 15.5, bays: '.WW.', firstStorey: 2 },
    { kind: 'facade', side: '+z', plane: 31.4, from: 3.6, to: 15.5, bays: '.W..', firstStorey: 1 },
    { kind: 'facade', side: '+z', plane: -36, from: 5, to: 17, bays: '.WW.' },
    { kind: 'facade', side: '+x', plane: 17, from: -62, to: -36, bays: 'WLLWSWLLW', parapet: 'white' },
    { kind: 'facade', side: '+z', plane: -69, from: 21, to: 60, bays: 'WLLWSWLLWWLLW', parapet: 'green' },
    { kind: 'facade', side: '-z', plane: 41, from: 3.6, to: 15.5, bays: '.WW.' },
    { kind: 'facade', side: '-x', plane: 3.6, from: 41, to: 73, bays: 'WLLWSWLLWW', parapet: 'green' },
    { kind: 'scaffold', minX: -30.9, maxX: -28.45, minZ: -18, maxZ: 10, height: ROOF },
    { kind: 'scaffold', minX: 15.7, maxX: 18.3, minZ: 18.5, maxZ: 25, height: F2 + 1.2 },

    // Five cars nose-in at the end of the cul-de-sac, parallel parking along the north kerb
    { kind: 'car', x: -24.6, z: -15.2, yaw: Math.PI / 2, body: 'hatch', color: 0xeeeeec },
    { kind: 'car', x: -24.4, z: -12.5, yaw: Math.PI / 2, body: 'estate', color: 0xc9ccce },
    { kind: 'car', x: -24.6, z: -7.4, yaw: Math.PI / 2, body: 'hatch', color: 0xa8987e },
    { kind: 'car', x: -24.4, z: -4.7, yaw: Math.PI / 2, body: 'estate', color: 0x2b3038 },
    { kind: 'car', x: -24.6, z: -2.0, yaw: Math.PI / 2, body: 'hatch', color: 0x12696b },
    { kind: 'car', x: -8.4, z: -15.8, yaw: Math.PI / 2, body: 'estate', color: 0x15171a },
    { kind: 'car', x: -2.6, z: -15.8, yaw: Math.PI / 2, body: 'hatch', color: 0x22262b },
    { kind: 'car', x: 12.6, z: -15.8, yaw: Math.PI / 2, body: 'estate', color: 0x7d1f22 },
    { kind: 'car', x: 25.2, z: -15.8, yaw: Math.PI / 2, body: 'hatch', color: 0x8fa3b5 },
    { kind: 'car', x: 13.2, z: -5.4, yaw: -Math.PI / 2, body: 'van', color: 0xf1f1ee },
    { kind: 'motorbike', x: -18.2, z: -16, yaw: 0, color: 0x1c1d20 },
    { kind: 'motorbike', x: -17.1, z: -16, yaw: 0, color: 0xe9e9e6 },
    { kind: 'motorbike', x: -16.0, z: -16, yaw: 0, color: 0x8f1d1d },
    { kind: 'skip', x: 1.6, z: -5.6, axis: 'x' },

    // Photo foreground: pine on the lawn, blue hydrant, signs, lamp
    { kind: 'pine', x: 22.4, z: -0.6, height: 13.5, seed: 4 },
    { kind: 'hydrant', x: 25.2, z: -3.5 },
    { kind: 'no_stopping_sign', x: 23.4, z: -3.4, yaw: Math.PI / 2 },
    { kind: 'no_stopping_sign', x: 9.4, z: -17.6, yaw: Math.PI / 2 },
    { kind: 'street_lamp', x: -12, z: -17.6, yaw: 0 },
    { kind: 'street_lamp', x: 21.4, z: -17.6, yaw: 0 },
    { kind: 'street_lamp', x: -9.4, z: 8, yaw: -Math.PI / 2 },
    { kind: 'pine', x: -13.4, z: 18.4, height: 11.5, seed: 9 },
    { kind: 'pine', x: 31.4, z: 11, height: 12.5, seed: 15 },
    { kind: 'pine', x: -30, z: 52, height: 13, seed: 21 },
    { kind: 'pine', x: 24, z: -36, height: 14, seed: 27 },
    { kind: 'pine', x: 33, z: 44, height: 12, seed: 33 },
    { kind: 'bush', x: 21.4, z: 1.8, radius: 1.3, seed: 3 },
    { kind: 'bush', x: 1.4, z: 9, radius: 1.2, seed: 5 },
    { kind: 'bush', x: 35.4, z: -24, radius: 1.8, seed: 6 },
    { kind: 'bush', x: 35.2, z: 19, radius: 1.6, seed: 8 },
    { kind: 'bush', x: -26, z: 34.4, radius: 1.6, seed: 10 },
    { kind: 'bush', x: 13.6, z: 34.8, radius: 1.2, seed: 12 },

    // Court life
    { kind: 'iso_container', x: -17, y: 0, z: 9, axis: 'x', theme: 'navy', openThrough: true },
    { kind: 'bins', x: -1.4, z: 3, count: 4 },
    { kind: 'carpet_bar', x: -4, z: 8.6, axis: 'x' },
    { kind: 'bench', x: -10.6, z: 17, yaw: 0 },
    { kind: 'bench', x: 24, z: 9, yaw: Math.PI },
    { kind: 'swing', x: -7, z: 23 },
    { kind: 'hvac_cluster', x: 31.6, y: 0, z: 25 },
    { kind: 'site_fence', x: 37, z: 4.5, axis: 'z', length: 63 },
    { kind: 'site_fence', x: -18.6, z: 6.6, axis: 'x', length: 7 },
  ],
  jumpPads: [
    // Playground trampoline, throws you at the gutted first floor
    { x: -4.6, y: 0, z: 27.5, radius: 1.35, boostY: 14.4, boostX: 7, boostZ: 0 },
  ],
  playerSpawns: [
    { x: 32, y: 0.1, z: -7.4, yaw: Math.PI * 0.5, team: 0 },
    { x: 33, y: 0.1, z: -12, yaw: Math.PI * 0.5, team: 0 },
    { x: 32, y: 0.1, z: 4, yaw: Math.PI * 0.5, team: 0 },
    { x: 24, y: 0.1, z: -22.5, yaw: Math.PI * 0.5, team: 0 },
  ],
  enemySpawns: [
    { x: -20, y: 0.1, z: -9.5, yaw: -Math.PI * 0.5, team: 1 },
    { x: -19, y: 0.1, z: 1.5, yaw: -Math.PI * 0.5, team: 1 },
    { x: -26, y: 0.1, z: 19.5, yaw: -Math.PI * 0.5, team: 1 },
    { x: -11, y: 0.1, z: 32.5, yaw: -Math.PI * 0.5, team: 1 },
    { x: 7, y: F1 + 0.1, z: 28.5, yaw: 0, team: 1 },
    { x: 24, y: 0.1, z: 32, yaw: 0, team: 1 },
  ],
  navNodes: [
    { id: 0, x: 32, y: 0, z: -10, neighbors: [1, 23] },
    { id: 1, x: 20, y: 0, z: -10, neighbors: [0, 2, 10, 23] },
    { id: 2, x: 6, y: 0, z: -11, neighbors: [1, 3, 8, 30] },
    { id: 3, x: -6, y: 0, z: -11, neighbors: [2, 4, 5, 18] },
    { id: 4, x: -18.5, y: 0, z: -10, neighbors: [3, 5, 11] },
    { id: 5, x: -14, y: 0, z: -19, neighbors: [3, 4, 6] },
    { id: 6, x: -14, y: 0, z: -24.2, neighbors: [5, 7] },
    { id: 7, x: 5, y: 0, z: -24.4, neighbors: [6, 8, 9] },
    { id: 8, x: 5, y: 0, z: -19, neighbors: [7, 2] },
    { id: 9, x: 16, y: 0, z: -25.4, neighbors: [7, 10] },
    { id: 10, x: 18.8, y: 0, z: -20, neighbors: [9, 1] },
    { id: 11, x: -24, y: 0, z: 3.5, neighbors: [4, 16] },
    { id: 12, x: -29.7, y: 0, z: 18.6, neighbors: [16, 13] },
    { id: 13, x: -29.7, y: F1, z: 8.5, neighbors: [12, 14] },
    { id: 14, x: -29.7, y: F1, z: -5, neighbors: [13, 15] },
    { id: 15, x: -29.7, y: F2, z: -15, neighbors: [14], isSniperSpot: true },
    { id: 16, x: -26.6, y: 0, z: 12.8, neighbors: [11, 12, 17, 20] },
    { id: 17, x: -8.4, y: 0, z: 12.8, neighbors: [16, 18, 21, 19] },
    { id: 18, x: -7.5, y: 0, z: 1, neighbors: [3, 17] },
    { id: 19, x: -1.6, y: 0, z: 33.2, neighbors: [17, 20, 21, 24] },
    { id: 20, x: -24.5, y: 0, z: 31.5, neighbors: [16, 19] },
    { id: 21, x: 0, y: 0, z: 20.5, neighbors: [17, 19, 22] },
    { id: 22, x: 20.5, y: 0, z: 20.5, neighbors: [21, 23, 24, 25] },
    { id: 23, x: 26.8, y: 0, z: 5, neighbors: [0, 1, 22, 25] },
    { id: 24, x: 22, y: 0, z: 33.2, neighbors: [22, 19] },
    { id: 25, x: 17, y: 0, z: 9.6, neighbors: [22, 23, 26, 30] },
    { id: 26, x: 17, y: F1, z: 21.5, neighbors: [25, 27] },
    { id: 27, x: 11.5, y: F1, z: 21.8, neighbors: [26, 28, 29] },
    { id: 28, x: 9.8, y: F1, z: 12, neighbors: [27], isSniperSpot: true },
    { id: 29, x: 5.6, y: F1, z: 28, neighbors: [27], isSniperSpot: true },
    { id: 30, x: 8, y: 0, z: 1, neighbors: [2, 25] },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 9, y: F1, z: 30.2, yaw: Math.PI },
    { kind: 'ammo_crate', x: -1, y: 0, z: -25.9, yaw: 0 },
    { kind: 'armory', x: -30.3, y: 0, z: -9, yaw: Math.PI * 0.5 },
    { kind: 'perk_jugger', x: -30.3, y: 0, z: 24, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 36, y: 0, z: 30, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: 9.5, y: 0, z: 8.7, yaw: Math.PI },
    { kind: 'perk_staminup', x: 36, y: 0, z: -20, yaw: -Math.PI * 0.5 },
  ],
  parcoursRings: [
    { x: 22, y: 1.5, z: -10 },
    { x: 6, y: 1.5, z: -11 },
    { x: 5, y: 1.4, z: -21 },
    { x: -5, y: 1.4, z: -23.7 },
    { x: -14, y: 1.4, z: -21 },
    { x: -29.7, y: 7.0, z: -15 },
    { x: -29.7, y: 4.2, z: 2 },
    { x: -17, y: 1.4, z: 9 },
    { x: -7, y: 1.5, z: 20 },
    { x: 3.8, y: 4.9, z: 27.5 },
    { x: 9.5, y: 4.8, z: 9.5 },
    { x: 26.8, y: 1.5, z: 5 },
  ],
  parcoursTargets: [
    { x: 16, y: 1.4, z: -12.5 },
    { x: 0.5, y: 1.4, z: -17.6 },
    { x: -9, y: 1.4, z: -25.2 },
    { x: -20.5, y: 1.4, z: -15.5 },
    { x: -29.7, y: 7.2, z: -17 },
    { x: -22.5, y: 1.4, z: 9 },
    { x: -19.5, y: 1.4, z: 25.5 },
    { x: 1.5, y: 1.4, z: 29 },
    { x: 13.5, y: 4.3, z: 18 },
    { x: 23, y: 1.4, z: 6 },
  ],
};
