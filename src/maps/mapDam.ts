import { both, hops, type Part, runWall, withParts } from './flow';
import { border, flat, span } from './helpers';
import type { DressDef, MapBlockDef, MapDefinition, MapPropDef, MapRampDef } from './MapTypes';

// Dam: the crest as high road in the north, three spillways and two slopes down to the stilling basin in the south.
// Inside the wall a hall with three generators, galleries with windows between the spillways.
const X = 52;
const Z = 36;
const CREST = 10;
const MID = 5;
/** South edge of the crest road, back of the blocks between the spillways, their front, and the toe of the slopes. */
const EDGE = -21;
const BACK = -18;
const FRONT = -9;
const TOE = -3;
/** Outer ends of the hall. */
const HALL = 44;
/** Spillways from side to side: the middle one, and the one on each side. */
const MIDDLE = 6.5;
const SIDE: Pair = [20, 30];
/** Blocks with the galleries. */
const A: Pair = [MIDDLE, SIDE[0]];
const B: Pair = [SIDE[1], HALL];
/** Stilling basin. */
const POOL = { x: 36, z0: 2, z1: 20 };
const WET = -0.4;
type Pair = readonly [number, number];
type Rect = readonly [x0: number, x1: number, z0: number, z1: number];
const M = { minimap: false };
const PAINT = { collidable: false, minimap: false };

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: MapBlockDef['material'], e = {}) =>
  span(Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), m, e);
const side = (s: number, [x0, x1]: Pair): Pair => [Math.min(s * x0, s * x1), Math.max(s * x0, s * x1)];

/** Floor with holes in it, as few boxes as the holes allow. */
function floor([x0, x1, z0, z1]: Rect, y0: number, y1: number, holes: readonly Rect[], m: MapBlockDef['material'], e = {}): MapBlockDef[] {
  const xs = [...new Set([x0, x1, ...holes.flatMap((h) => [h[0], h[1]])])].filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b);
  const out: MapBlockDef[] = [];
  for (let i = 0; i + 1 < xs.length; i++) {
    const mid = (xs[i] + xs[i + 1]) / 2;
    let z = z0;
    for (const h of holes.filter((q) => q[0] < mid && q[1] > mid).sort((a, b) => a[2] - b[2])) {
      if (h[2] > z) out.push(span(xs[i], xs[i + 1], y0, y1, z, h[2], m, { ...M, ...e }));
      z = h[3];
    }
    if (z < z1) out.push(span(xs[i], xs[i + 1], y0, y1, z, z1, m, { ...M, ...e }));
  }
  return out;
}
const mirror = (s: number, [x0, x1, z0, z1]: Rect): Rect => [...side(s, [x0, x1]), z0, z1];

/** Stairs from the galleries to the crest, and the lift, both in the outer blocks. */
const STAIR: Rect = [33.8, 41, -17.6, -14.4];
const LIFT: Rect = [39.9, 43.53, -13.1, -9.5];

const DAM: MapDefinition = {
  id: 'dam',
  backdrop: 'valley',
  sun: [-20, 42, 34],
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -12,
  previewCamera: { radius: 56, height: 28, lookY: 4 },
  blocks: [
    // Ground: hall, toe and valley, with the basin let in
    span(-HALL, HALL, -1, 0, -Z, FRONT, 'terrazzo', M),
    ...floor([-X - 1, X + 1, FRONT, Z + 1], -1, 0, [[-POOL.x, POOL.x, POOL.z0, POOL.z1]], 'paving'),
    span(-POOL.x, POOL.x, -0.9, WET, POOL.z0, POOL.z1, 'tile', { tint: 0x3fb3b0, minimap: false }),
    span(-POOL.x + 0.02, POOL.x - 0.02, -0.17, -0.15, POOL.z0 + 0.02, POOL.z1 - 0.02, 'glass', PAINT),
    // Crest road on top of the hall
    span(-X, X, CREST - 0.2, CREST, -Z, EDGE, 'floor_tile', M),
    span(-HALL, HALL, CREST - 1, CREST - 0.2, -Z, EDGE, 'arch_white', M),
    span(-HALL, HALL, 0, CREST - 1, -Z, -34, 'arch_white', M),
    // Towards the lake
    span(-X, X, CREST, CREST + 1.1, -Z, -Z + 0.5, 'arch_white', { trim: 'main', minimap: false }),
    // Nobody stands on the railings
    border(-X, X, -Z, -Z + 0.5, CREST + 1, 34),
    border(-X, X, Z - 0.4, Z, 1, 34),
    border(-X - 1, X + 1, -Z - 1, -Z, 0, 34),
    border(-X - 1, X + 1, Z, Z + 1, 0, 34),
    border(-X - 1, -X, -Z, Z, 0, 34),
    border(X, X + 1, -Z, Z, 0, 34),
    // Railing towards the valley
    span(-X, X, 0, 1, Z - 0.4, Z, 'arch_white', { trim: 'main', minimap: false }),
    span(-X, X, 1.02, 2.5, Z - 0.24, Z - 0.16, 'glass', M),
    // Gate tower in the middle of the crest
    span(-3.4, 3.4, CREST, CREST + 5, -31.6, -26.6, 'arch_white', { trim: 'main' }),
    span(-3.9, 3.9, CREST + 5, CREST + 5.4, -32.1, -26.1, 'arch_white', { tone: 'main', minimap: false }),
    // Balcony on the lake side of the hall
    span(-12.5, 12.5, MID - 0.3, MID, -34, -30.5, 'steel', M),
    // Balcony along the galleries
    span(-HALL + 0.02, HALL - 0.02, MID - 0.4, MID, -21.5, BACK, 'terrazzo', M),
    // Back of the middle spillway
    span(-MIDDLE - 0.3, MIDDLE + 0.3, 0, 7.7, BACK, BACK + 0.4, 'arch_white', M),
    // Deck in the valley
    span(-8, 8, 3.2, 3.5, 24.6, 30.6, 'steel', { trim: 'main' }),
    ...[-7.6, 7.6].flatMap((x) => [25, 30.2].map((z) => span(x - 0.2, x + 0.2, 0, 3.2, z - 0.2, z + 0.2, 'arch_white', M))),
    // Teeth that break the water
    ...[-27, -18, -9, 0, 9, 18, 27].map((x) => span(x - 1.3, x + 1.3, WET, 0.8, 7, 8.3, 'arch_white', { vaultable: true, trim: 'main' })),
    ...[-22.5, -13.5, -4.5, 4.5, 13.5, 22.5].map((x) =>
      span(x - 1.3, x + 1.3, WET, 0.8, 12.6, 13.9, 'arch_white', { vaultable: true, trim: 'main' })
    ),
  ],
  ramps: [slope(-MIDDLE, MIDDLE)],
  props: [
    { kind: 'floodlight_tower', x: -50.6, y: 0, z: 34, yaw: Math.PI * 0.75, height: 12 },
    { kind: 'light_strip', x: 0, y: 8.8, z: -23.6, axis: 'x', length: 16 },
    { kind: 'floodlight_tower', x: 50.6, y: 0, z: 34, yaw: -Math.PI * 0.75, height: 12 },
    { kind: 'chute', minX: -MIDDLE, maxX: MIDDLE, minZ: EDGE, maxZ: TOE, y: CREST, solidFrom: BACK, water: true },
    ...[-24, 0, 24].map((x): MapPropDef => ({ kind: 'turbine', x, y: 0, z: -26, top: 9 })),
    { kind: 'rail', x: 0, y: MID, z: -30.55, axis: 'x', length: 18.8 },
    { kind: 'rail', x: 0, y: MID, z: -21.45, axis: 'x', length: 18.8 },
    { kind: 'rail', x: 0, y: 3.5, z: 24.7, axis: 'x', length: 9 },
  ],
  graphics: [
    { x: 0, y: CREST + 3.1, z: -26.58, yaw: 0, text: 'DAM', w: 5.6, h: 2.8, color: '#14202b' },
    { x: 0, y: 6.4, z: -33.98, yaw: 0, text: 'TURBINE HALL', w: 15, h: 1.7, color: '#14202b' },
  ],
  dress: [
    { k: 'paint', x: 0, y: CREST + 3.1, z: -26.6, yaw: 0, w: 5.4, h: 3, c: 'main', skew: 0.25 },
    { k: 'paint', x: 0, y: 2.6, z: -34, yaw: 0, w: 14, h: 0.5, c: 'main' },
    { k: 'paint', x: 0, y: 2.4, z: BACK, yaw: Math.PI, w: 11, h: 3.6, c: 'main', skew: 0.35 },
    ...[-1, 1].flatMap((k): DressDef[] => [
      { k: 'stripes', x: 0, y: 0, z: -26 + k * 4.1, yaw: 0, w: 8.6, h: 0.5, c: 'main', n: 12, floor: true },
      { k: 'stripes', x: k * 4.1, y: 0, z: -26, yaw: Math.PI / 2, w: 7, h: 0.5, c: 'main', n: 10, floor: true },
    ]),
    { k: 'stripes', x: 0, y: CREST, z: EDGE - 0.6, yaw: 0, w: 12.4, h: 0.8, c: 'route', n: 14, floor: true },
    { k: 'stripes', x: 0, y: 0, z: TOE + 1, yaw: 0, w: 12.4, h: 0.8, c: 'main', n: 14, floor: true },
    { k: 'stripes', x: 0, y: 0, z: 20.7, yaw: 0, w: 70, h: 0.6, c: 'main', n: 60, floor: true },
  ],
  zones: [
    { x: -13.25, y: MID, z: -13.5, r: 3.6 },
    { x: 0, y: WET, z: 10.4, r: 4 },
    { x: 13.25, y: MID, z: -13.5, r: 3.6 },
  ],
  gates: [-1, 1].map((s) => ({
    id: s < 0 ? 'hall_west' : 'hall_east',
    x: s * 35.75,
    y: 0,
    z: FRONT - 0.25,
    w: 3.5,
    h: 3.6,
    d: 0.36,
    cost: 1000,
  })),
  barricades: [-1, 1].flatMap((s) => [10.15, 16.35].map((x) => ({ x: s * x, y: 0, z: FRONT - 0.25, axis: 'x' as const, w: 3.46 }))),
  movers: [-1, 1].map((s) => ({
    kind: 'lift' as const,
    x: (s * (LIFT[0] + LIFT[1])) / 2,
    y: -0.2,
    z: (LIFT[2] + LIFT[3]) / 2,
    w: 3.3,
    h: 0.24,
    d: 3.3,
    tx: (s * (LIFT[0] + LIFT[1])) / 2,
    ty: CREST - 0.22,
    tz: (LIFT[2] + LIFT[3]) / 2,
    travel: 6,
    rest: 3.5,
  })),
  jumpPads: [-1, 1].map((s) => ({ x: s * 13.25, y: 0, z: -5.2, radius: 1.35, boostY: 24, boostX: 0, boostZ: -0.8 })),
  playerSpawns: [
    { x: -49, y: CREST + 0.1, z: -24, yaw: -Math.PI / 2, team: 0 },
    { x: -49, y: CREST + 0.1, z: -28, yaw: -Math.PI / 2, team: 0 },
    { x: -49, y: CREST + 0.1, z: -32, yaw: -Math.PI / 2, team: 0 },
    { x: -48, y: 0.1, z: 14, yaw: -Math.PI / 2, team: 0 },
    { x: -48, y: 0.1, z: 28, yaw: -Math.PI / 2, team: 0 },
    { x: -40, y: 0.1, z: -26, yaw: -Math.PI / 2, team: 0 },
  ],
  enemySpawns: [
    { x: 49, y: CREST + 0.1, z: -24, yaw: Math.PI / 2, team: 1 },
    { x: 49, y: CREST + 0.1, z: -28, yaw: Math.PI / 2, team: 1 },
    { x: 49, y: CREST + 0.1, z: -32, yaw: Math.PI / 2, team: 1 },
    { x: 48, y: 0.1, z: 14, yaw: Math.PI / 2, team: 1 },
    { x: 48, y: 0.1, z: 28, yaw: Math.PI / 2, team: 1 },
    { x: 40, y: 0.1, z: -26, yaw: Math.PI / 2, team: 1 },
    { x: 0, y: 0.1, z: 32, yaw: 0, team: 1 },
    { x: 33, y: MID + 0.1, z: -11.4, yaw: Math.PI / 2, team: 1 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: 0, z: -33.6, yaw: 0 },
    { kind: 'ammo', x: -16, y: 0, z: -33.5, yaw: 0 },
    { kind: 'arsenal', x: 0, y: CREST, z: -26, yaw: 0 },
    { kind: 'perk_plates', x: -7.4, y: MID, z: -13.4, yaw: Math.PI / 2 },
    { kind: 'perk_hands', x: 7.4, y: MID, z: -13.4, yaw: -Math.PI / 2 },
    { kind: 'perk_tempo', x: -25, y: 0, z: 35, yaw: Math.PI },
    { kind: 'perk_run', x: 25, y: 0, z: 35, yaw: Math.PI },
  ],
  parcoursRings: [
    { x: -40, y: CREST + 1.4, z: -23 },
    { x: -25, y: CREST + 1.4, z: -25 },
    { x: -25, y: 6.6, z: -12.5 },
    { x: -25, y: 1.6, z: 0 },
    { x: -13.2, y: 1.6, z: 10.4 },
    { x: 0, y: 5, z: 27.6 },
    { x: 24, y: 1.6, z: 27.6 },
    { x: 42, y: 1.6, z: 9 },
    { x: 48, y: 5.4, z: -10 },
    { x: 25, y: CREST + 1.4, z: -25 },
    { x: 0, y: 6.6, z: -12.5 },
    { x: 10.15, y: 1.6, z: -9.2 },
    { x: 11, y: MID + 1.4, z: -26 },
    { x: -11, y: MID + 1.4, z: -26 },
    { x: -13.25, y: MID + 1.4, z: -12 },
  ],
  parcoursTargets: [
    { x: -34, y: CREST + 1.6, z: -12 },
    { x: -13, y: CREST + 1.6, z: -11 },
    { x: 13, y: CREST + 1.6, z: -11 },
    { x: 34, y: CREST + 1.6, z: -12 },
    { x: -13.2, y: MID + 1.5, z: -16 },
    { x: 13.2, y: MID + 1.5, z: -16 },
    { x: -14, y: 1.6, z: -26 },
    { x: 14, y: 1.6, z: -26 },
    { x: 0, y: 1.6, z: 16.6 },
    { x: 0, y: 1.6, z: 27.6 },
  ],
};

/** Slope from the crest down to the toe. */
function slope(x0: number, x1: number, material: MapBlockDef['material'] = 'arch_white'): MapRampDef {
  return { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: EDGE, maxZ: TOE, yStart: CREST, yEnd: 0, axis: 'z', material };
}
/** Stairs along x: up from `x0` to `x1`. */
function stairs(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): MapRampDef {
  const flip = x0 > x1;
  return {
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minZ: z0,
    maxZ: z1,
    yStart: flip ? y1 : y0,
    yEnd: flip ? y0 : y1,
    axis: 'x',
    material: 'steel',
  };
}
/** Fills the wedge below such stairs, where there is no room to stand. */
function wedge(x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): MapBlockDef[] {
  const at = (h: number) => x0 + ((x1 - x0) * h) / (y1 - y0);
  return [0.5, 0.9, 1.3, 1.7, 2.1].map((h) => box(at(h), at(h + 0.4), y0, y0 + h - 0.33, z0 + 0.1, z1 - 0.1, 'arch_white', M));
}

/** Front of a block between two spillways: doors below, windows above. */
function front(s: number, [x0, x1]: Pair, walls: readonly Pair[], closed = 0): Part {
  const n = Math.round((x1 - x0) / 3.4);
  const w = (x1 - x0) / n;
  const [z0, z1] = [FRONT - 0.5, FRONT];
  const post = (x: number, y0: number, y1: number) => box(s * (x - 0.14), s * (x + 0.14), y0, y1, z0 + 0.06, z1 - 0.06, 'arch_white', M);
  return {
    blocks: [
      ...walls.map(([a, b]) => box(s * a, s * b, 0, 3.6, z0, z1, 'arch_white')),
      box(s * x0, s * x1, 3.6, MID - 0.4, z0, z1, 'arch_white', M),
      box(s * x0, s * x1, MID - 0.4, MID, z0, z1, 'arch_white', M),
      box(s * x0, s * x1, MID, MID + 0.9, z0, z1, 'arch_white', { vaultable: true, minimap: false }),
      ...Array.from({ length: n + 1 }, (_, i) => post(Math.min(x1 - 0.14, Math.max(x0 + 0.14, x0 + i * w)), MID + 0.88, 8.24)),
      ...Array.from({ length: n - closed }, (_, i) =>
        box(s * (x0 + i * w + 0.14), s * (x0 + (i + 1) * w - 0.14), MID + 0.9, 8.2, FRONT - 0.29, FRONT - 0.21, 'glass', {
          breakable: 'glass',
          minimap: false,
        })
      ),
      // Behind the lift there is wall instead of a window: nobody gets to a sill there
      ...(closed ? [box(s * (x1 - closed * w), s * (x1 - 0.02), MID + 0.9, 8.2, z0 - 0.03, z1 + 0.02, 'arch_white', M)] : []),
    ],
    dress: [
      // Bands of colour: sill of the windows and edge of the crest
      { k: 'box', x: (s * (x0 + x1)) / 2, y: MID - 0.2, z: FRONT + 0.03, w: x1 - x0 - 0.02, h: 0.34, d: 0.12, c: 'main' },
      { k: 'box', x: (s * (x0 + x1)) / 2, y: CREST - 0.16, z: FRONT + 0.03, w: x1 - x0 - 0.02, h: 0.3, d: 0.14, c: 'main' },
    ],
  };
}

export const MAP_DAM = withParts(
  DAM,
  ...both((s) =>
    front(s, A, [
      [6.5, 8.3],
      [12, 14.5],
      [18.2, 20],
    ])
  ),
  ...both((s) =>
    front(
      s,
      B,
      [
        [30, 34],
        [37.5, 44],
      ],
      1
    )
  ),
  ...both((s): Part => {
    const holes = [mirror(s, STAIR), mirror(s, LIFT)];
    const roofs = [
      { r: mirror(s, [...A, EDGE, FRONT]), holes: [] },
      { r: mirror(s, [...B, EDGE, FRONT]), holes },
    ];
    const pier = (x: number, from = BACK) => box(s * x, s * (x + 0.5), 0, 8.2, from, FRONT - 0.5, 'arch_white', M);
    const yaw = (-s * Math.PI) / 2;
    return {
      blocks: [
        // Blocks between the spillways: roof as part of the crest, floor of the galleries, side walls
        ...roofs.flatMap((q) => [
          ...floor(q.r, CREST - 0.2, CREST, q.holes, 'floor_tile'),
          ...floor(q.r, 8.2, CREST - 0.2, q.holes, 'arch_white'),
        ]),
        ...floor(mirror(s, [A[0] + 0.02, A[1] - 0.02, BACK, FRONT - 0.5]), MID - 0.4, MID, [], 'terrazzo'),
        ...floor(mirror(s, [B[0] + 0.02, B[1] - 0.02, BACK, FRONT - 0.5]), MID - 0.4, MID, [mirror(s, LIFT)], 'terrazzo'),
        pier(A[0]),
        pier(A[1] - 0.5),
        pier(B[0]),
        pier(B[1] - 0.5, EDGE),
        // Back of the side spillway
        box(s * (SIDE[0] - 0.3), s * (SIDE[1] + 0.3), 0, 7.7, BACK, BACK + 0.4, 'arch_white', M),
        // Solid ground below the end of the crest
        box(s * HALL, s * X, 0, CREST - 0.2, -Z, EDGE, 'arch_white', M),
        // Bridges across the hall, landing of the stairs
        box(s * 9.5, s * 12.5, MID - 0.3, MID, -30.5, -21.5, 'steel', M),
        box(s * 40.5, s * HALL, MID - 0.3, MID, -34, -21.5, 'steel', M),
        // Retaining walls at the sides
        box(s * X, s * (X + 1), 0, CREST + 4.4, -Z, TOE, 'arch_white', M),
        box(s * X, s * (X + 1), 0, 7, TOE, Z, 'arch_white', M),
        box(s * (X - 0.2), s * X, 1.6, 5.6, 11, 22, 'arch_white', { ...PAINT, tone: 'main' }),
        // Parapets that leave the best places to jump open
        box(s * 6.5, s * 9.6, CREST, CREST + 0.9, FRONT - 0.4, FRONT, 'arch_white', { vaultable: true, minimap: false }),
        box(s * 16.9, s * 20, CREST, CREST + 0.9, FRONT - 0.4, FRONT, 'arch_white', { vaultable: true, minimap: false }),
        box(s * 30, s * 44, CREST, CREST + 0.9, FRONT - 0.4, FRONT, 'arch_white', { vaultable: true, minimap: false }),
        // Houses on the crest: no line of sight from one end to the other
        box(s * 22.6, s * 27.4, CREST, CREST + 4.2, -35.5, -31.6, 'arch_white', { trim: 'main' }),
        box(s * 11.6, s * 14.9, CREST, CREST + 4.2, -26.2, -22.9, 'arch_white', { tone: 'main', trim: 'dark' }),
        // Hoist above the side spillway
        ...[20.4, 29.6].map((x) => box(s * (x - 0.3), s * (x + 0.3), CREST, CREST + 4.2, -21.8, -21.2, 'arch_white', M)),
        box(s * 19.8, s * 30.2, CREST + 4.2, CREST + 5, -22, -21, 'arch_white', { tone: 'main', minimap: false }),
        // Columns below the balcony
        ...[14.5, 27, 35.6].map((x) => box(s * (x - 0.22), s * (x + 0.22), 0, MID - 0.4, -21.3, -20.86, 'arch_white', M)),
        box(s * 40.6, s * 41, 0, MID - 0.3, -30.7, -30.3, 'arch_white', M),
        // Stairs
        ...wedge(s * 31.4, s * 40.5, -33.9, -30.9, 0, MID),
        ...wedge(s * 16, s * 8, 26, 29.2, 0, 3.5),
        ...wedge(s * 32, s * 41, -17.5, -14.5, MID, CREST),
      ],
      ramps: [
        slope(s * SIDE[0], s * SIDE[1]),
        slope(s * HALL, s * X, 'charcoal'),
        stairs(s * 31.4, s * 40.5, -33.9, -30.9, 0, MID),
        stairs(s * 32, s * 41, -17.5, -14.5, MID, CREST),
        { ...stairs(s * 16, s * 8, 26, 29.2, 0, 3.5), material: 'steel' },
      ],
      props: [
        { kind: 'chute', minX: side(s, SIDE)[0], maxX: side(s, SIDE)[1], minZ: EDGE, maxZ: TOE, y: CREST, solidFrom: BACK, water: true },
        {
          kind: 'chute',
          minX: side(s, [HALL, X])[0],
          maxX: side(s, [HALL, X])[1],
          minZ: EDGE,
          maxZ: TOE,
          y: CREST,
          solidFrom: EDGE,
          water: false,
        },
        { kind: 'rail', x: s * 26.6, y: MID, z: -21.45, axis: 'x', length: 27.6 },
        { kind: 'rail', x: s * 37.4, y: CREST, z: -14.35, axis: 'x', length: 7.2 },
        { kind: 'rail', x: s * 33.76, y: CREST, z: -16, axis: 'z', length: 3.2 },
        { kind: 'culvert', x: s * 24, y: 0, z: 27.6, axis: 'x', length: 9.6 },
        { kind: 'culvert', x: s * 42, y: 0, z: 9, axis: 'z', length: 9.6 },
        { kind: 'crates', x: s * 39, y: 0, z: 29, cols: 3, rows: 2, axis: 'z' },
        { kind: 'counter', x: s * 13.25, y: MID, z: -15.9, axis: 'x', length: 4.4 },
        { kind: 'crates', x: s * 14, y: 0, z: -13.6, cols: 2, rows: 2, axis: 'x' },
        { kind: 'jersey_barrier', x: s * 36, y: CREST, z: -28.4, axis: 'z', length: 3.8 },
        { kind: 'jersey_barrier', x: s * 48, y: 0, z: 21, axis: 'x', length: 3.8 },
        { kind: 'jersey_barrier', x: s * 25, y: 0, z: -0.6, axis: 'x', length: 3.8 },
      ],
      dress: [
        { k: 'wall', x: s * X, y: 0, z: (TOE + Z) / 2, yaw, w: Z - TOE, h: 7, c: 'main', every: 6.4, lamp: true },
        { k: 'wall', x: s * X, y: CREST, z: (-Z + EDGE) / 2, yaw, w: EDGE + Z, h: 4.4, c: 'main', every: 5, lamp: true },
        { k: 'chevrons', x: s * 40, y: CREST, z: -33.4, yaw: s < 0 ? 0 : Math.PI, h: 2, c: 'main', n: 4, floor: true },
        { k: 'chevrons', x: s * 18.6, y: CREST, z: -28.8, yaw: s < 0 ? 0 : Math.PI, h: 2, c: 'main', n: 4, floor: true },
        { k: 'chevrons', x: s * 48, y: 0, z: TOE + 2.4, yaw: -Math.PI / 2, h: 2, c: 'main', n: 3, floor: true },
        { k: 'stripes', x: s * 25, y: CREST, z: EDGE - 0.6, yaw: 0, w: 9, h: 0.8, c: 'route', n: 10, floor: true },
        { k: 'stripes', x: s * 13.25, y: CREST, z: FRONT - 0.5, yaw: 0, w: 7, h: 0.6, c: 'route', n: 9, floor: true },
        { k: 'stripes', x: s * 25, y: 0, z: TOE + 1, yaw: 0, w: 9, h: 0.8, c: 'main', n: 10, floor: true },
        { k: 'stripes', x: s * 40.6, y: 0, z: -9.6 + 1.2, yaw: 0, w: 6, h: 0.8, c: 'main', n: 7, floor: true },
        // Lights of the hall and the galleries
        { k: 'box', x: s * 22, y: 8.94, z: -30, w: 30, h: 0.06, d: 0.3, c: 'lamp' },
        { k: 'box', x: s * 13.25, y: 8.14, z: -13.4, w: 11, h: 0.06, d: 0.24, c: 'lamp' },
        { k: 'box', x: s * 13.25, y: 4.54, z: -13.4, w: 11, h: 0.06, d: 0.24, c: 'lamp' },
        { k: 'box', x: s * 34, y: 4.54, z: -13, w: 6, h: 0.06, d: 0.24, c: 'lamp' },
        // Colour in the hall: a band along the lake side, fields behind the spillways, frames around the generators
        { k: 'paint', x: s * 22, y: 2.6, z: -34, yaw: 0, w: 17, h: 0.5, c: 'main' },
        { k: 'stripes', x: s * 25, y: 2.3, z: BACK, yaw: Math.PI, w: 9, h: 3.4, c: 'main', n: 7 },
        ...[-1, 1].flatMap((k): DressDef[] => [
          { k: 'stripes', x: s * 24, y: 0, z: -26 + k * 4.1, yaw: 0, w: 8.6, h: 0.5, c: 'main', n: 12, floor: true },
          { k: 'stripes', x: s * 24 + k * 4.1, y: 0, z: -26, yaw: Math.PI / 2, w: 7, h: 0.5, c: 'main', n: 10, floor: true },
        ]),
        { k: 'chevrons', x: s * 36, y: 0, z: -24, yaw: s < 0 ? 0 : Math.PI, h: 2, c: 'main', n: 4, floor: true },
        { k: 'chevrons', x: s * 12, y: 0, z: -19.6, yaw: s < 0 ? 0 : Math.PI, h: 1.6, c: 'main', n: 4, floor: true },
        // Galleries
        { k: 'paint', x: s * 7, y: MID + 1.7, z: -13.4, yaw: (s * Math.PI) / 2, w: 6, h: 2.2, c: 'main', skew: 0.35 },
        { k: 'stripes', x: s * 19.5, y: MID + 1.7, z: -13.4, yaw, w: 6, h: 2.2, c: 'main', n: 6 },
        { k: 'chevrons', x: s * 25, y: MID, z: -19.8, yaw: s < 0 ? 0 : Math.PI, h: 1.5, c: 'main', n: 4, floor: true },
        { k: 'planter', x: s * 31.9, y: MID, z: -9.84, axis: 'x', length: 2.4 },
        // Crest road: edge lines and green
        { k: 'paint', x: s * 27, y: CREST, z: -30.4, yaw: 0, w: 34, h: 0.22, c: 'main', floor: true },
        { k: 'paint', x: s * 27, y: CREST, z: -23, yaw: 0, w: 22, h: 0.22, c: 'main', floor: true },
        ...[8, 18.5, 32.5, 42].map((x): DressDef => ({ k: 'planter', x: s * x, y: CREST, z: FRONT - 0.7, axis: 'x', length: 2.6 })),
        ...[9, 16, 33].map((x): DressDef => ({ k: 'planter', x: s * x, y: CREST, z: -35.2, axis: 'x', length: 3.4 })),
        // Pipes along the lake side
        { k: 'pipe', axis: 'x', x: s * 21.8, y: 5.6, z: -33.3, length: 18, r: 0.42, c: 'main' },
        { k: 'pipe', axis: 'x', x: s * 21.8, y: 6.9, z: -33.5, length: 18, r: 0.26, c: 'white' },
        { k: 'camera', x: s * 3.4, y: CREST + 4.2, z: -28.6, yaw: (s * Math.PI) / 2 },
      ],
      graphics: [
        { x: s * 13.25, y: 9.1, z: FRONT + 0.01, yaw: 0, text: s < 0 ? 'GALLERY WEST' : 'GALLERY EAST', w: 11.6, h: 1.1, color: '#14202b' },
        { x: s * 37, y: 9.1, z: FRONT + 0.01, yaw: 0, text: s < 0 ? 'LIFT WEST' : 'LIFT EAST', w: 9, h: 1.1, color: '#14202b' },
        { x: s * (X - 0.22), y: 3.6, z: 16.5, yaw, text: s < 0 ? 'WEST' : 'EAST', w: 8, h: 2.6, color: '#14202b' },
      ],
    };
  }),
  // Lane along the valley: one hop after the other, walls to run along beside the deck
  hops('x', 32.9, 2.6, 1, [
    [-20.5, -14],
    [-9, -2.6],
    [2.6, 9],
    [14, 20.5],
  ]),
  ...both((s) => runWall('x', 22.6, s * 24 - 5, s * 24 + 5, { h: 4.2, thick: 0.6 })),
  { blocks: [-1, 1].map((s) => flat(s * 25 - 3, s * 25 + 3, 0.012, 33.2, 35.4, 'grass')) }
);
