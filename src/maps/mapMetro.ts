import { both, hops, runWall, withParts } from './flow';
import { border, flat, span } from './helpers';
import type { MapBlockDef, MapDefinition, MapPropDef } from './MapTypes';

// Terminus: an underground station. Trains cross the middle on a fixed timetable and do not brake for anyone.
const TRACK = -1.25;
const MEZZ = 4.3;
const CEIL = 8.2;
/** Half length of the hall, and outer wall of the two running tunnels beside it. */
const X = 49;
const Z = 29;
const FAR = 90;
/** Doors between the service passages and the running tunnels. */
const DOORS = [-37, -17, 0, 17, 37];
const columns: MapPropDef[] = [-22, -14, 14, 22].flatMap((x) =>
  [-6.2, 6.2].map((z): MapPropDef => ({ kind: 'column', x, y: 0, z, height: CEIL, r: 0.48 }))
);

const TERMINUS: MapDefinition = {
  id: 'metro',
  backdrop: 'none',
  indoor: true,
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -10,
  previewCamera: { radius: 24, height: 5.4, lookY: 1.4 },
  blocks: [
    // Platforms and track bed
    span(-X, X, -2, 0, 4, Z + 0.4, 'terrazzo', { minimap: false, vaultable: true }),
    span(-X, X, -2, 0, -Z - 0.4, -4, 'terrazzo', { minimap: false, vaultable: true }),
    span(-FAR, FAR, -2, TRACK, -4, 4, 'concrete', { minimap: false }),
    ...[-2.9, -1.2, 1.2, 2.9].map((z) =>
      span(-FAR, FAR, TRACK, TRACK + 0.14, z - 0.05, z + 0.05, 'steel', { collidable: false, minimap: false })
    ),
    ...[-1, 1].map((s) =>
      span(-X, X, 0, 0.02, s < 0 ? -4.7 : 4.4, s < 0 ? -4.4 : 4.7, 'arch_white', { tone: 'main', collidable: false, minimap: false })
    ),
    // Shell
    span(-X - 1, X + 1, CEIL, CEIL + 0.6, -18, 18, 'arch_white', { minimap: false }),
    ...[-1, 1].flatMap((s): MapBlockDef[] => {
      const [a, b] = s < 0 ? [-18, -17] : [17, 18];
      const [c, d] = s < 0 ? [-Z - 1, -Z] : [Z, Z + 1];
      const edges = [-X - 1, ...DOORS.flatMap((x) => [x - 2.6, x + 2.6]), X + 1];
      return [
        ...DOORS.concat(0).map((_, i) => span(edges[i * 2], edges[i * 2 + 1], -2, 3.6, a, b, 'tile')),
        span(-X - 1, X + 1, 3.6, CEIL, a, b, 'tile', { minimap: false }),
        ...DOORS.map((x) => span(x - 2.7, x + 2.7, 3.4, 3.62, a - 0.06, b + 0.06, 'arch_white', { tone: 'main', minimap: false })),
        // Running tunnel
        span(-X - 1, X + 1, -2, 6, c, d, 'tile'),
        span(-X - 1, X + 1, 5.6, 6.1, s < 0 ? -Z - 1 : 18, s < 0 ? -18 : Z + 1, 'concrete', { minimap: false }),
      ];
    }),
    ...[-1, 1].flatMap((s) => {
      const [a, b] = s < 0 ? [-X - 1, -X] : [X, X + 1];
      const tube = (y0: number, y1: number, z0: number, z1: number) =>
        span(s < 0 ? -FAR : X + 1, s < 0 ? -X - 1 : FAR, y0, y1, z0, z1, 'concrete', { minimap: false });
      return [
        span(a, b, -2, CEIL, 4, Z, 'tile'),
        span(a, b, -2, CEIL, -Z, -4, 'tile'),
        span(a, b, 2.9, CEIL, -4, 4, 'tile_dark'),
        // Tunnel tubes behind the portals
        tube(-2, 3.4, 4, 4.4),
        tube(-2, 3.4, -4.4, -4),
        tube(3.1, 3.5, -4.4, 4.4),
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
    // Below the stairs: closed where nobody could stand
    ...[-1, 1].flatMap((s) =>
      [-1, 1].flatMap((k) =>
        [
          [11.4, 12.4, 1.66],
          [12.4, 13.6, 1.1],
          [13.6, 14.8, 0.52],
        ].map(([a, b, h]) =>
          span(Math.min(s * a, s * b), Math.max(s * a, s * b), 0, h, k > 0 ? 9.45 : -12.55, k > 0 ? 12.55 : -9.45, 'charcoal', {
            minimap: false,
          })
        )
      )
    ),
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
    ...[-36, -20, 0, 20, 36].flatMap((x): MapPropDef[] => [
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
    { x: -X, y: 6.3, z: 10.4, yaw: Math.PI / 2, text: 'T1', w: 6, h: 3.6, color: '#0f9a68' },
    { x: X, y: 6.3, z: -10.4, yaw: -Math.PI / 2, text: 'T1', w: 6, h: 3.6, color: '#0f9a68' },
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
    { k: 'box', x: 0, y: 8, z: 13.6, w: X * 2, h: 0.4, d: 0.5, c: 'white' },
    { k: 'box', x: 0, y: 8, z: -13.6, w: X * 2, h: 0.4, d: 0.5, c: 'white' },
    { k: 'pipe', x: 0, y: 7.7, z: 11, axis: 'x', length: X * 2, r: 0.14, c: 'main' },
    { k: 'pipe', x: 0, y: 7.7, z: -11, axis: 'x', length: X * 2, r: 0.14, c: 'main' },
  ],
  movers: [
    { kind: 'train', x: -68, y: TRACK, z: 2.05, w: 30, h: 3.7, d: 2.7, tx: 68, ty: TRACK, tz: 2.05, travel: 6.8, rest: 13, deadly: true },
    { kind: 'train', x: 68, y: TRACK, z: -2.05, w: 30, h: 3.7, d: 2.7, tx: -68, ty: TRACK, tz: -2.05, travel: 7.2, rest: 17, deadly: true },
  ],
  jumpPads: [
    { x: -26.5, y: 0, z: 10.4, radius: 1.25, boostY: 11.6, boostX: 0, boostZ: -9 },
    { x: 26.5, y: 0, z: -10.4, radius: 1.25, boostY: 11.6, boostX: 0, boostZ: 9 },
  ],
  playerSpawns: [
    { x: -46.5, y: MEZZ + 0.1, z: 8, yaw: Math.PI * -0.5, team: 0 },
    { x: -46.5, y: MEZZ + 0.1, z: 10.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -46.5, y: MEZZ + 0.1, z: -8, yaw: Math.PI * -0.5, team: 0 },
    { x: -46.5, y: MEZZ + 0.1, z: -10.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -46, y: 0.1, z: 22.5, yaw: Math.PI * -0.5, team: 0 },
    { x: -28, y: 0.1, z: 7, yaw: Math.PI * -0.5, team: 0 },
  ],
  enemySpawns: [
    { x: 46.5, y: MEZZ + 0.1, z: -8, yaw: Math.PI * 0.5, team: 1 },
    { x: 46.5, y: MEZZ + 0.1, z: -10.4, yaw: Math.PI * 0.5, team: 1 },
    { x: 46.5, y: MEZZ + 0.1, z: 8, yaw: Math.PI * 0.5, team: 1 },
    { x: 46.5, y: MEZZ + 0.1, z: 10.4, yaw: Math.PI * 0.5, team: 1 },
    { x: 46, y: 0.1, z: -22.5, yaw: Math.PI * 0.5, team: 1 },
    { x: 28, y: 0.1, z: -7, yaw: Math.PI * 0.5, team: 1 },
    { x: -26, y: 0.1, z: -15.2, yaw: Math.PI * -0.5, team: 1 },
    { x: 26, y: 0.1, z: 15.2, yaw: Math.PI * 0.5, team: 1 },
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
    { kind: 'ammo', x: -9, y: 0, z: 16.2, yaw: Math.PI },
    { kind: 'arsenal', x: 9, y: 0, z: -16.2, yaw: 0 },
    { kind: 'perk_plates', x: -20, y: 0, z: 27.9, yaw: Math.PI },
    { kind: 'perk_hands', x: 20, y: 0, z: -27.9, yaw: 0 },
    { kind: 'perk_tempo', x: -20, y: 0, z: -27.9, yaw: 0 },
    { kind: 'perk_run', x: 20, y: 0, z: 27.9, yaw: Math.PI },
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

export const MAP_METRO = withParts(
  TERMINUS,
  // Escalators from the street at all four corners: high start, long slope down onto the platform
  ...both((s) => ({
    blocks: both((k) => ({
      blocks: [
        span(Math.min(s * 44, s * X), Math.max(s * 44, s * X), 0, MEZZ, k > 0 ? 6 : -12.8, k > 0 ? 12.8 : -6, 'terrazzo'),
        ...[5.85, 12.95].map((z) =>
          span(Math.min(s * 33.4, s * 44), Math.max(s * 33.4, s * 44), 0, 0.5, k * z - 0.15, k * z + 0.15, 'arch_white', {
            tone: 'main',
            vaultable: true,
          })
        ),
        // The hall of the passage goes on past the old end wall
        span(Math.min(s * 23, s * 30), Math.max(s * 23, s * 30), 3.86, 3.9, k > 0 ? 12.9 : -17, k > 0 ? 17 : -12.9, 'arch_white', {
          collidable: false,
          minimap: false,
        }),
      ],
    })).flatMap((p) => p.blocks!),
    ramps: both((k) => ({
      ramps: [
        {
          minX: Math.min(s * 33.4, s * 44),
          maxX: Math.max(s * 33.4, s * 44),
          minZ: k > 0 ? 6 : -12.8,
          maxZ: k > 0 ? 12.8 : -6,
          yStart: s < 0 ? MEZZ : 0,
          yEnd: s < 0 ? 0 : MEZZ,
          axis: 'x',
          material: 'steel',
        },
      ],
    })).flatMap((p) => p.ramps!),
    graphics: [
      { x: s * X, y: 6.3, z: s * 10.4, yaw: (-s * Math.PI) / 2, text: 'STREET', w: 6, h: 1.6, color: '#0f9a68' },
      ...DOORS.filter((x) => x).map((x) => ({
        x,
        y: 4.5,
        z: s * 18.02,
        yaw: s > 0 ? 0 : Math.PI,
        text: 'PLATFORM',
        w: 4.6,
        h: 1,
        color: '#f5f7f8',
        bg: '#0f9a68',
        lit: true,
      })),
      { x: 0, y: 3.4, z: s * (Z - 0.02), yaw: s > 0 ? Math.PI : 0, text: 'EXPRESS', w: 16, h: 2.6, color: '#0f9a68' },
    ],
    props: [-36, -18, 0, 18, 36].map((x): MapPropDef => ({ kind: 'light_strip', x, y: 5.45, z: s * 23.5, axis: 'x', length: 13 })),
    dress: [
      ...[-38, -28, 28, 38].map((x) => ({
        k: 'chevrons' as const,
        x,
        y: 3,
        z: s * Z,
        yaw: s > 0 ? Math.PI : 0,
        h: 1.8,
        c: 'main' as const,
        n: 5,
      })),
      { k: 'paint', x: 0, y: 0, z: s * 19.6, yaw: 0, w: X * 2, h: 0.2, c: 'main', floor: true },
      { k: 'paint', x: 0, y: 0, z: s * 27.4, yaw: 0, w: X * 2, h: 0.2, c: 'main', floor: true },
      { k: 'pipe', x: 0, y: 5.2, z: s * 28.3, axis: 'x', length: X * 2, r: 0.16, c: 'main' },
      { k: 'pipe', x: 0, y: 5.2, z: s * 18.8, axis: 'x', length: X * 2, r: 0.16, c: 'steel' },
    ],
  })),
  // North tunnel: trolleys one hop apart. South tunnel: a wall on alternating sides
  hops(
    'x',
    -22.5,
    2.8,
    0.95,
    [
      [-34, -28],
      [-13, -6],
      [6, 13],
      [28, 34],
    ],
    { paint: 'main', tone: 'dark' }
  ),
  runWall('x', 20.6, -34, -22, { h: 3.6, thick: 0.4 }),
  runWall('x', 24, -9, 9, { h: 3.6, thick: 0.4 }),
  runWall('x', 20.6, 22, 34, { h: 3.6, thick: 0.4 }),
  // Second track of each tunnel: walls over the gaps of the trolleys, trolleys beside the gaps of the walls
  ...both((s) => runWall('x', -25.6, s * 20.5 - 5.5, s * 20.5 + 5.5, { h: 3.6, thick: 0.4 })),
  hops(
    'x',
    26.6,
    2.2,
    0.95,
    [
      [-32, -25],
      [-17.5, -12],
      [12, 17.5],
      [25, 32],
    ],
    { paint: 'main', tone: 'dark' }
  )
);
