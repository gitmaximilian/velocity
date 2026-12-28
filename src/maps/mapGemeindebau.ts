import type { MapBlockDef, MapDefinition } from './MapTypes';
import { border, flat, span } from './helpers';
import { STOREY_H } from './UrbanKit';

// Vienna Court: a 1970s Viennese housing court at 1:1 scale.
// Building footprints come from OpenStreetMap (© OpenStreetMap contributors, ODbL), rotated by 22.9° so every
// wing is axis-aligned. +x runs east along the street, +z runs south. The first player spawn is the photo viewpoint.
const F1 = STOREY_H; // first floor
const F2 = STOREY_H * 2;
const ROOF = STOREY_H * 4;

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
  backdrop: 'court',
  credit: 'Floor plan © OpenStreetMap contributors',
  bounds: { minX: -31, maxX: 37, minZ: -33, maxZ: 36 },
  killPlaneY: -12,
  previewCamera: { radius: 40, height: 25, lookY: 2 },
  blocks: [
    // Ground: one collision slab, everything above it is a thin decal
    span(-100, 110, -1, 0, -22.5, 100, 'grass', { minimap: false }),
    span(-100, 110, -1, 0, -100, -33, 'grass', { minimap: false }),
    span(-100, -12, -1, 0, -33, -22.5, 'grass', { minimap: false }),
    span(10, 110, -1, 0, -33, -22.5, 'grass', { minimap: false }),
    span(-12, -6, -1, 0, -33, -26.5, 'concrete', { minimap: false }),
    span(4, 10, -1, 0, -33, -26.5, 'concrete', { minimap: false }),
    span(-12, -6, -1, 0, -25, -22.5, 'concrete', { minimap: false }),
    span(4, 10, -1, 0, -25, -22.5, 'concrete', { minimap: false }),
    // Cellar below the north wing, one ramp at each end
    span(-6, 4, -0.3, 0, -33, -22.5, 'concrete', { minimap: false }),
    span(-12.4, 10.4, -3.2, -2.9, -33.4, -22.1, 'concrete', { minimap: false }),
    span(-6.3, 4.3, -2.9, -0.3, -33.4, -32.98, 'raw_block', { minimap: false }),
    span(-6.3, 4.3, -2.9, -0.3, -22.52, -22.1, 'raw_block', { minimap: false }),
    span(-6.3, -5.98, -2.9, -0.3, -33, -26.52, 'raw_block', { minimap: false }),
    span(-6.3, -5.98, -2.9, -0.3, -24.98, -22.5, 'raw_block', { minimap: false }),
    span(3.98, 4.3, -2.9, -0.3, -33, -26.52, 'raw_block', { minimap: false }),
    span(3.98, 4.3, -2.9, -0.3, -24.98, -22.5, 'raw_block', { minimap: false }),
    span(-12, -6.3, -2.9, -1, -26.7, -26.5, 'raw_block', { minimap: false }),
    span(-12, -6.3, -2.9, -1, -25, -24.8, 'raw_block', { minimap: false }),
    span(4.3, 10, -2.9, -1, -26.7, -26.5, 'raw_block', { minimap: false }),
    span(4.3, 10, -2.9, -1, -25, -24.8, 'raw_block', { minimap: false }),
    // Storage compartments of slats
    span(-3.4, -3.26, -2.9, -0.7, -33, -29.4, 'wood', { breakable: 'panel', minimap: false }),
    span(-0.4, -0.26, -2.9, -0.7, -33, -29.4, 'wood', { breakable: 'panel', minimap: false }),
    span(-3.3, -0.9, -2.9, -0.7, -29.4, -29.26, 'wood', { breakable: 'panel', minimap: false }),
    flat(-27, 105, 0.02, -17, -4, 'asphalt'),
    flat(-27, -9, 0.021, -4, 6, 'asphalt'),
    // Kerbs and footpaths
    flat(-31, 105, 0.03, -18.2, -17, 'paving'),
    flat(-9, 105, 0.03, -4, -2.6, 'paving'),
    flat(-31, -27, 0.03, -22, 36, 'paving'),
    flat(-15.2, -12.8, 0.03, -22.2, -18.2, 'paving'),
    flat(3.8, 6.2, 0.03, -22.2, -18.2, 'paving'),
    flat(-20, 13.38, 0.03, -25, -22.02, 'paving'),
    flat(-20, -12, 0.03, -26.5, -25, 'paving'),
    flat(-6, 4, 0.03, -26.5, -25, 'paving'),
    flat(10, 13.4, 0.03, -26.5, -25, 'paving'),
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
    span(-9.4, -7.4, 0, 1.1, -23.8, -22.4, 'wood', { vaultable: true }),
    span(9, 10.2, 0, 2.6, -24.4, -22.4, 'raw_block'),

    // South wing, ground floor split by a passage
    span(3.6, 15.5, 0, F1 - 0.2, 9.3, 18.5, 'plaster_white'),
    span(3.6, 15.5, 0, F1 - 0.2, 22.5, 31.4, 'plaster_white'),
    span(3.6, 15.5, F1 - 0.2, F1, 9.3, 31.4, 'concrete', { minimap: false }),
    // First floor is gutted for renovation: windows are big enough to dive through
    ...wallZ(3.77, F1, F2 + 0.1, 9.3, 31.4, [
      [11, 14, 0.8],
      [17.5, 20.5, 0.8],
      [26, 29, 0.8],
    ]),
    ...wallZ(15.33, F1, F2 + 0.1, 9.3, 31.4, [
      [12, 15, 0.8],
      [20, 24, 0],
    ]),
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

    // Roof of the south wing: low parapet, chimneys for cover
    span(3.6, 15.5, ROOF + 0.4, ROOF + 1.3, 9.3, 9.6, 'plaster_white', { vaultable: true, minimap: false }),
    span(3.6, 15.5, ROOF + 0.4, ROOF + 1.3, 31.1, 31.4, 'plaster_white', { vaultable: true, minimap: false }),
    span(3.6, 3.9, ROOF + 0.4, ROOF + 1.3, 9.6, 31.1, 'plaster_white', { vaultable: true, minimap: false }),
    span(15.2, 15.5, ROOF + 0.4, ROOF + 1.3, 9.6, 26, 'plaster_white', { vaultable: true, minimap: false }),
    span(8.4, 10.6, ROOF + 0.4, ROOF + 2.4, 13, 14.2, 'brick', { minimap: false }),
    span(8.4, 10.6, ROOF + 0.4, ROOF + 2.4, 22, 23.2, 'brick', { minimap: false }),
    // Drywall and glazing of the building site
    span(8.8, 11, F1, F2 + 0.1, 16.38, 16.52, 'wood', { breakable: 'panel', minimap: false }),
    span(8.4, 11, F1, F2 + 0.1, 25.28, 25.42, 'wood', { breakable: 'panel', minimap: false }),
    span(3.7, 3.82, F1 + 0.8, F2 + 0.1, 11, 14, 'glass', { breakable: 'glass', minimap: false }),
    span(3.7, 3.82, F1 + 0.8, F2 + 0.1, 17.5, 20.5, 'glass', { breakable: 'glass', minimap: false }),
    span(7, 12, F1 + 0.8, F2 + 0.1, 9.4, 9.52, 'glass', { breakable: 'glass', minimap: false }),

    // Hedges
    hedge(-26, -16.2, -20.4, -19),
    hedge(-11.8, 2.8, -20.4, -19),
    hedge(7.2, 13.4, -20.4, -19),
    hedge(-26, -10, 14.6, 15.8),
    hedge(-7.2, -2.2, 14.6, 15.8),
    hedge(-5.6, 2.6, -1.6, -0.4),
    hedge(28.6, 34, 14, 15.2),
    hedge(22.8, 27.4, 24.6, 25.8),
    // Boundary hedge and fences, with tall invisible colliders so nobody bunnyhops out of the court
    hedge(13.4, 37, -27.6, -26.4, 2),
    hedge(-31, 37, 36, 37.2, 2),
    border(13.4, 38, -28, -27),
    border(-31, 13.4, -34.4, -33.4, -3),
    border(-31, 38, 36, 37),
    border(37, 38, -28, 37),

    // Backdrop at the surveyed positions: rear wing, far wing, next south wing, car deck
    backdrop(5, 17, -62, -36),
    backdrop(21, 60, -80, -69),
    backdrop(3.6, 15.5, 41, 73),
    span(43, 74, 0, 3.4, -2, 50, 'concrete', { collidable: false, minimap: false }),
    flat(43.02, 73.98, 3.42, -1.98, 49.98, 'asphalt'),
  ],
  ramps: [
    { minX: -12, maxX: -6, minZ: -26.5, maxZ: -25, yStart: 0, yEnd: -2.9, axis: 'x', material: 'concrete' },
    { minX: 4, maxX: 10, minZ: -26.5, maxZ: -25, yStart: -2.9, yEnd: 0, axis: 'x', material: 'concrete' },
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
    { kind: 'light_strip', x: -1, y: -0.42, z: -27.4, axis: 'x', length: 5 },
    { kind: 'crates', x: 2.6, y: -2.9, z: -30.6, cols: 2, rows: 2, axis: 'z' },
    { kind: 'crates', x: 21, y: 0, z: 14.4, cols: 3, rows: 2, axis: 'x' },
    { kind: 'site_fence', x: -18.6, z: 6.6, axis: 'x', length: 7 },
  ],
  dress: [
    // Brick-red fields on the cream gables, numbers for the three wings
    { k: 'paint', x: 13.4, y: 8, z: -24.4, yaw: Math.PI / 2, w: 3, h: 7, c: 'main', skew: 0.12 },
    { k: 'paint', x: -9, y: 1.3, z: -22, yaw: 0, w: 7, h: 2.2, c: 'main', skew: 0.35 },
    { k: 'paint', x: 9.55, y: 1.35, z: 31.4, yaw: 0, w: 11, h: 2.3, c: 'main', skew: 0.2 },
    { k: 'paint', x: 3.6, y: 1.35, z: 13.8, yaw: -Math.PI / 2, w: 7.4, h: 2.3, c: 'main', skew: 0.35 },
    { k: 'stripes', x: 3.6, y: 1.35, z: 27, yaw: -Math.PI / 2, w: 6, h: 2.3, c: 'main', n: 6 },
    { k: 'stripes', x: 24, y: 0.02, z: -10, yaw: Math.PI / 2, w: 11, h: 1.6, c: 'white', n: 9, floor: true },
  ],
  graphics: [
    { x: 13.43, y: 8, z: -24.4, yaw: Math.PI / 2, text: 'A', w: 2.6, h: 2.8 },
    { x: -9, y: 1.3, z: -21.97, yaw: 0, text: 'VIENNA COURT', w: 6, h: 1.1 },
    { x: 9.55, y: 1.35, z: 31.43, yaw: 0, text: 'VELOCITY', w: 8, h: 1.5 },
    { x: 3.57, y: 1.35, z: 13.8, yaw: -Math.PI / 2, text: 'COURT B', w: 6, h: 1.3 },
  ],
  // Dusk brings the rain
  weather: { dusk: 'rain' },
  sun: [20, 52, 38],
  movers: [
    // Builders' hoist up to the roof of the south wing
    { kind: 'lift', x: 17.1, y: -0.2, z: 27.6, w: 2.8, h: 0.24, d: 2.8, tx: 17.1, ty: ROOF + 0.18, tz: 27.6, travel: 9, rest: 5 },
  ],
  zones: [
    { x: -17, y: 0, z: -8, r: 3.8 },
    { x: 9.6, y: 0, z: 20.5, r: 3.6 },
    { x: 26.5, y: 0, z: 8, r: 3.8 },
  ],
  gates: [
    { id: 'shell', x: 15.33, y: F1, z: 22, w: 0.34, h: 2.9, d: 4, cost: 1250 },
    { id: 'cellar_west', x: -6, y: -2.9, z: -25.75, w: 0.3, h: 2.6, d: 1.5, cost: 750 },
    { id: 'cellar_east', x: 4, y: -2.9, z: -25.75, w: 0.3, h: 2.6, d: 1.5, cost: 750 },
  ],
  barricades: [
    { x: -14, y: 0, z: -22.2, axis: 'x', w: 2.6 },
    { x: 5, y: 0, z: -22.2, axis: 'x', w: 2.6 },
    { x: 3.7, y: 0, z: 20.5, axis: 'z', w: 4 },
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
  zombieStations: [
    { kind: 'overclock', x: 9, y: F1, z: 30.2, yaw: Math.PI },
    { kind: 'ammo', x: -1, y: 0, z: -25.9, yaw: 0 },
    { kind: 'arsenal', x: -30.3, y: 0, z: -9, yaw: Math.PI * 0.5 },
    { kind: 'perk_plates', x: -30.3, y: 0, z: 24, yaw: Math.PI * 0.5 },
    { kind: 'perk_hands', x: 36, y: 0, z: 30, yaw: -Math.PI * 0.5 },
    { kind: 'perk_tempo', x: 9.5, y: 0, z: 8.7, yaw: Math.PI },
    { kind: 'perk_run', x: 36, y: 0, z: -20, yaw: -Math.PI * 0.5 },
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
