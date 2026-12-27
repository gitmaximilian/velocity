import { border, flat, span } from './helpers';
import type { MapDefinition, MapPropDef } from './MapTypes';

// Terminus: an underground station. Trains cross the middle on a fixed timetable and do not brake for anyone.
const TRACK = -1.25;
const MEZZ = 4.3;
const CEIL = 8.2;
const columns: MapPropDef[] = [-22, -14, 14, 22].flatMap((x) =>
  [-6.2, 6.2].map((z): MapPropDef => ({ kind: 'column', x, y: 0, z, height: CEIL, r: 0.48 }))
);

export const MAP_METRO: MapDefinition = {
  id: 'metro',
  backdrop: 'none',
  indoor: true,
  bounds: { minX: -30, maxX: 30, minZ: -17, maxZ: 17 },
  killPlaneY: -10,
  previewCamera: { radius: 24, height: 5.4, lookY: 1.4 },
  blocks: [
    // Platforms and track bed
    span(-30, 30, -2, 0, 4, 17.4, 'terrazzo', { minimap: false, vaultable: true }),
    span(-30, 30, -2, 0, -17.4, -4, 'terrazzo', { minimap: false, vaultable: true }),
    span(-70, 70, -2, TRACK, -4, 4, 'concrete', { minimap: false }),
    ...[-2.9, -1.2, 1.2, 2.9].map((z) =>
      span(-70, 70, TRACK, TRACK + 0.14, z - 0.05, z + 0.05, 'steel', { collidable: false, minimap: false })
    ),
    ...[-1, 1].map((s) =>
      span(-30, 30, 0, 0.02, s < 0 ? -4.7 : 4.4, s < 0 ? -4.4 : 4.7, 'arch_white', { tone: 'main', collidable: false, minimap: false })
    ),
    // Shell
    span(-31, 31, CEIL, CEIL + 0.6, -18, 18, 'arch_white', { minimap: false }),
    span(-31, 31, -2, CEIL, 17, 18, 'tile'),
    span(-31, 31, -2, CEIL, -18, -17, 'tile'),
    ...[-1, 1].flatMap((s) => {
      const [a, b] = s < 0 ? [-31, -30] : [30, 31];
      return [
        span(a, b, -2, CEIL, 4, 17, 'tile'),
        span(a, b, -2, CEIL, -17, -4, 'tile'),
        span(a, b, 2.9, CEIL, -4, 4, 'tile_dark'),
        // Tunnel tubes behind the portals
        span(s < 0 ? -70 : 31, s < 0 ? -31 : 70, -2, 3.4, 4, 4.4, 'concrete', { minimap: false }),
        span(s < 0 ? -70 : 31, s < 0 ? -31 : 70, -2, 3.4, -4.4, -4, 'concrete', { minimap: false }),
        span(s < 0 ? -70 : 31, s < 0 ? -31 : 70, 3.1, 3.5, -4.4, 4.4, 'concrete', { minimap: false }),
        border(a, b, -4, 4, -2, 3),
      ];
    }),
    // Service passages behind the platforms, three doors each
    ...[-1, 1].flatMap((s) => {
      const [a, b] = s < 0 ? [-13.2, -12.9] : [12.9, 13.2];
      return [
        span(-30, -23, 0, 3.6, a, b, 'tile_dark'),
        span(-20, -2, 0, 3.6, a, b, 'tile_dark'),
        span(2, 20, 0, 3.6, a, b, 'tile_dark'),
        span(23, 30, 0, 3.6, a, b, 'tile_dark'),
        span(-30, 30, 3.6, 3.85, s < 0 ? -17 : 12.9, s < 0 ? -12.9 : 17, 'concrete', { minimap: false }),
        span(-20, -2, 1.1, 1.8, s < 0 ? -12.9 : 12.86, s < 0 ? -12.86 : 12.9, 'arch_white', { collidable: false, minimap: false }),
        span(2, 20, 1.1, 1.8, s < 0 ? -12.9 : 12.86, s < 0 ? -12.86 : 12.9, 'arch_white', { collidable: false, minimap: false }),
      ];
    }),
    // Mezzanine across the tracks
    span(-7, 7, MEZZ - 0.35, MEZZ, -12.9, 12.9, 'terrazzo', { minimap: false }),
    ...[-1, 1].flatMap((s) => [
      span(s < 0 ? -7 : 6.84, s < 0 ? -6.84 : 7, MEZZ, MEZZ + 1.1, -8.6, 8.6, 'glass', { breakable: 'glass', minimap: false }),
    ]),
    // Ticket hall: kiosk with shop windows
    span(-2.4, 2.4, MEZZ, MEZZ + 2.6, -0.1, 0.1, 'tile_dark', { minimap: false }),
    span(-2.4, -2.28, MEZZ, MEZZ + 2.6, -2.6, 2.6, 'glass', { breakable: 'glass', minimap: false }),
    span(2.28, 2.4, MEZZ, MEZZ + 2.6, -2.6, 2.6, 'glass', { breakable: 'glass', minimap: false }),
    span(-2.6, 2.6, MEZZ + 2.6, MEZZ + 2.8, -2.8, 2.8, 'charcoal', { minimap: false }),
    // Advertising walls on the platforms
    ...[
      [-18, 8.6],
      [18, 8.6],
      [-18, -8.6],
      [18, -8.6],
    ].map(([x, z]) => span(x - 1.8, x + 1.8, 0, 2.3, z - 0.08, z + 0.08, 'glass', { breakable: 'panel' })),
    flat(-7, 7, 0.012, 9.6, 12.9, 'paving'),
    flat(-7, 7, 0.012, -12.9, -9.6, 'paving'),
  ],
  ramps: [
    { minX: 7, maxX: 16, minZ: 9.4, maxZ: 12.6, yStart: MEZZ, yEnd: 0, axis: 'x', material: 'steel' },
    { minX: -16, maxX: -7, minZ: 9.4, maxZ: 12.6, yStart: 0, yEnd: MEZZ, axis: 'x', material: 'steel' },
    { minX: 7, maxX: 16, minZ: -12.6, maxZ: -9.4, yStart: MEZZ, yEnd: 0, axis: 'x', material: 'steel' },
    { minX: -16, maxX: -7, minZ: -12.6, maxZ: -9.4, yStart: 0, yEnd: MEZZ, axis: 'x', material: 'steel' },
  ],
  props: [
    ...columns,
    ...[-20, 0, 20].flatMap((x): MapPropDef[] => [
      { kind: 'light_strip', x, y: CEIL - 0.3, z: 7.4, axis: 'x', length: 12 },
      { kind: 'light_strip', x, y: CEIL - 0.3, z: -7.4, axis: 'x', length: 12 },
    ]),
    { kind: 'light_strip', x: 0, y: CEIL - 0.3, z: 0, axis: 'x', length: 10 },
    { kind: 'light_strip', x: 0, y: 3.5, z: 15, axis: 'x', length: 40 },
    { kind: 'light_strip', x: 0, y: 3.5, z: -15, axis: 'x', length: 40 },
    { kind: 'bench', x: -10, z: 7, yaw: Math.PI },
    { kind: 'bench', x: 10, z: 7, yaw: Math.PI },
    { kind: 'bench', x: -10, z: -7, yaw: 0 },
    { kind: 'bench', x: 10, z: -7, yaw: 0 },
    { kind: 'counter', x: 0, y: MEZZ, z: 6.4, axis: 'x', length: 4.4 },
    { kind: 'counter', x: 0, y: MEZZ, z: -6.4, axis: 'x', length: 4.4 },
    { kind: 'counter', x: 0, y: 0, z: 8.2, axis: 'x', length: 4 },
    { kind: 'counter', x: 0, y: 0, z: -8.2, axis: 'x', length: 4 },
    { kind: 'crates', x: -26.4, y: 0, z: 6.6, cols: 2, rows: 2, axis: 'z' },
    { kind: 'crates', x: 26.4, y: 0, z: -6.6, cols: 2, rows: 2, axis: 'z' },
    { kind: 'crates', x: 8, y: 0, z: 15.4, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: -8, y: 0, z: -15.4, cols: 3, rows: 2, axis: 'x' },
    { kind: 'jersey_barrier', x: -24, y: 0, z: -6.4, axis: 'z', length: 3.6 },
    { kind: 'jersey_barrier', x: 24, y: 0, z: 6.4, axis: 'z', length: 3.6 },
  ],
  graphics: [
    { x: -30.0, y: 5.4, z: 9.5, yaw: Math.PI / 2, text: 'T1', w: 6, h: 3.6, color: '#0f9a68' },
    { x: 30.0, y: 5.4, z: -9.5, yaw: -Math.PI / 2, text: 'T1', w: 6, h: 3.6, color: '#0f9a68' },
    ...[
      [-18, 8.51, Math.PI],
      [18, 8.51, Math.PI],
      [-18, -8.51, 0],
      [18, -8.51, 0],
    ].map(([x, z, yaw]) => ({
      x,
      y: 1.3,
      z,
      yaw,
      text: 'VELOCITY',
      sub: 'LIVE TONIGHT',
      w: 3.3,
      h: 1.9,
      color: '#f5f7f8',
      bg: '#0f9a68',
      lit: true,
    })),
    { x: 0, y: 6.1, z: 16.98, yaw: Math.PI, text: 'TERMINUS', w: 14, h: 1.9, color: '#f5f7f8', bg: '#14202b', lit: true },
    { x: 0, y: 6.1, z: -16.98, yaw: 0, text: 'TERMINUS', w: 14, h: 1.9, color: '#f5f7f8', bg: '#14202b', lit: true },
    { x: -26.5, y: 0.02, z: 10.6, yaw: Math.PI / 2, floor: true, text: 'A', w: 3, h: 3.4, color: '#14202b' },
    { x: 26.5, y: 0.02, z: -10.6, yaw: -Math.PI / 2, floor: true, text: 'B', w: 3, h: 3.4, color: '#14202b' },
  ],
  dress: [
    { k: 'paint', x: -20, y: 5.6, z: 17, yaw: Math.PI, w: 12, h: 3.2, c: 'main', skew: 0.35 },
    { k: 'paint', x: 20, y: 5.6, z: 17, yaw: Math.PI, w: 12, h: 3.2, c: 'main', skew: 0.35 },
    { k: 'paint', x: -20, y: 5.6, z: -17, yaw: 0, w: 12, h: 3.2, c: 'main', skew: 0.35 },
    { k: 'paint', x: 20, y: 5.6, z: -17, yaw: 0, w: 12, h: 3.2, c: 'main', skew: 0.35 },
    { k: 'chevrons', x: -11, y: 1.45, z: 12.85, yaw: Math.PI, h: 0.5, c: 'main', n: 5 },
    { k: 'chevrons', x: 11, y: 1.45, z: -12.85, yaw: 0, h: 0.5, c: 'main', n: 5 },
    { k: 'box', x: 0, y: 8, z: 13.6, w: 60, h: 0.4, d: 0.5, c: 'white' },
    { k: 'box', x: 0, y: 8, z: -13.6, w: 60, h: 0.4, d: 0.5, c: 'white' },
    { k: 'pipe', x: 0, y: 7.7, z: 11, axis: 'x', length: 60, r: 0.14, c: 'main' },
    { k: 'pipe', x: 0, y: 7.7, z: -11, axis: 'x', length: 60, r: 0.14, c: 'main' },
  ],
  movers: [
    { kind: 'train', x: -52, y: TRACK, z: 2.05, w: 30, h: 3.7, d: 2.7, tx: 52, ty: TRACK, tz: 2.05, travel: 5.2, rest: 13, deadly: true },
    { kind: 'train', x: 52, y: TRACK, z: -2.05, w: 30, h: 3.7, d: 2.7, tx: -52, ty: TRACK, tz: -2.05, travel: 5.6, rest: 17, deadly: true },
  ],
  jumpPads: [
    { x: -26.5, y: 0, z: 10.4, radius: 1.25, boostY: 11.6, boostX: 0, boostZ: -9 },
    { x: 26.5, y: 0, z: -10.4, radius: 1.25, boostY: 11.6, boostX: 0, boostZ: 9 },
  ],
  playerSpawns: [
    { x: -27.5, y: 0.1, z: 13.8, yaw: -Math.PI / 2, team: 0 },
    { x: -25, y: 0.1, z: 15.4, yaw: -Math.PI / 2, team: 0 },
    { x: -28, y: 0.1, z: 7, yaw: -Math.PI / 2, team: 0 },
    { x: -20, y: 0.1, z: 11, yaw: -Math.PI / 2, team: 0 },
  ],
  enemySpawns: [
    { x: 27.5, y: 0.1, z: -13.8, yaw: Math.PI / 2, team: 1 },
    { x: 25, y: 0.1, z: -15.4, yaw: Math.PI / 2, team: 1 },
    { x: 28, y: 0.1, z: -7, yaw: Math.PI / 2, team: 1 },
    { x: 20, y: 0.1, z: -11, yaw: Math.PI / 2, team: 1 },
    { x: 26, y: 0.1, z: 15.2, yaw: Math.PI / 2, team: 1 },
    { x: -26, y: 0.1, z: -15.2, yaw: -Math.PI / 2, team: 1 },
  ],
  zones: [
    { x: -18, y: 0, z: 10.8, r: 3.2 },
    { x: 0, y: MEZZ, z: 0, r: 4.4 },
    { x: 18, y: 0, z: -10.8, r: 3.2 },
  ],
  gates: [
    { id: 'hall_ne', x: 7.1, y: MEZZ, z: 11, w: 0.3, h: 3.2, d: 4, cost: 1000 },
    { id: 'hall_nw', x: -7.1, y: MEZZ, z: 11, w: 0.3, h: 3.2, d: 4, cost: 1000 },
    { id: 'hall_se', x: 7.1, y: MEZZ, z: -11, w: 0.3, h: 3.2, d: 4, cost: 1000 },
    { id: 'hall_sw', x: -7.1, y: MEZZ, z: -11, w: 0.3, h: 3.2, d: 4, cost: 1000 },
  ],
  barricades: [
    { x: 0, y: 0, z: 13.05, axis: 'x', w: 4 },
    { x: 0, y: 0, z: -13.05, axis: 'x', w: 4 },
    { x: 21.5, y: 0, z: 13.05, axis: 'x', w: 3 },
    { x: -21.5, y: 0, z: -13.05, axis: 'x', w: 3 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: MEZZ, z: 11.6, yaw: Math.PI },
    { kind: 'ammo', x: -12, y: 0, z: 16.2, yaw: Math.PI },
    { kind: 'arsenal', x: 12, y: 0, z: -16.2, yaw: 0 },
    { kind: 'perk_plates', x: -29.2, y: 0, z: 9.4, yaw: Math.PI / 2 },
    { kind: 'perk_hands', x: 29.2, y: 0, z: -9.4, yaw: -Math.PI / 2 },
    { kind: 'perk_tempo', x: -29.2, y: 0, z: -9.4, yaw: Math.PI / 2 },
    { kind: 'perk_run', x: 29.2, y: 0, z: 9.4, yaw: -Math.PI / 2 },
  ],
  parcoursRings: [
    { x: -14, y: 1.4, z: 8 },
    { x: -11.5, y: 3.6, z: 11 },
    { x: 0, y: MEZZ + 1.4, z: 9 },
    { x: 4.6, y: MEZZ + 1.4, z: 0 },
    { x: 0, y: MEZZ + 1.4, z: -9 },
    { x: 11.5, y: 3.6, z: -11 },
    { x: 21.5, y: 1.4, z: -13 },
    { x: 0, y: 1.4, z: -15 },
    { x: -21.5, y: 1.4, z: -13 },
    { x: -16, y: 0.2, z: 0 },
    { x: 16, y: 0.2, z: 0 },
    { x: 21.5, y: 1.4, z: 13 },
  ],
  parcoursTargets: [
    { x: -18, y: 1.5, z: 11.8 },
    { x: 0, y: 1.5, z: 11.6 },
    { x: 18, y: 1.5, z: 11.6 },
    { x: 0, y: MEZZ + 1.5, z: -11.8 },
    { x: -5.5, y: MEZZ + 1.5, z: 0 },
    { x: 26, y: 1.5, z: -11 },
    { x: 8, y: 1.5, z: -11.8 },
    { x: -26, y: 1.5, z: -11 },
    { x: -12, y: 1.5, z: 16 },
    { x: 28, y: 1.5, z: 15 },
  ],
};
