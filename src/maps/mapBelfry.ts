import { both, withParts, type Part } from './flow';
import { border, flat, span } from './helpers';
import type { DressDef, KeepPropDef, MapBlockDef, MapDefinition, MapPropDef, MapRampDef } from './MapTypes';

// Belfry: a white mountain keep. One ring on two floors (gate, stables, wall walk, chapel, terrace) around a bell tower
// that can be crossed at its foot and over three bridges.
const X = 50;
const Z = 40;
/** Upper floor everywhere: wall walk, loft, galleries, terrace. */
const UP = 5;
const UNDER = UP - 0.5;
/** Half the width of the tower, the gallery inside, and the way up through its middle. */
const T = 10;
const SHAFT = 6;
/** Where the tower steps back, how wide it is above, and the eaves. */
const STAGE = 13;
const BELL = 7.6;
const TOP = 21.6;
const E = Math.PI / 2;

/** Lettering cut into the stone. */
const INK = '#a30f30';
const low = { vaultable: true };
const quiet = { minimap: false };
const flush = { flush: true };
/** Warm grey, so that floors do not melt into the white walls. */
const YARD = { minimap: false, tint: 0xbcb0a2 };
/** Under a roof the light is blue, so the floors there are warmer. */
const WARM = 0xcfa582;
const BOARDS = { minimap: false, flush: true, tint: 0xe2ad76 };
const DECK = { minimap: false, flush: true, tint: 0xcdc3b6 };
type Pair = readonly [number, number];
/** Wall along `axis`: from..to along it, a..b across. */
const wall = (
  axis: 'x' | 'z',
  a: number,
  b: number,
  y0: number,
  y1: number,
  pieces: readonly Pair[],
  e: Partial<MapBlockDef> = {}
): MapBlockDef[] =>
  pieces.map(([f, t]) =>
    axis === 'x'
      ? span(f, t, y0, y1, a, b, e.material ?? 'ashlar', { ...flush, ...e })
      : span(a, b, y0, y1, f, t, e.material ?? 'ashlar', { ...flush, ...e })
  );
/** Arch in an opening from..to along `axis`, `at` is the middle of the wall. */
const arch = (axis: 'x' | 'z', at: number, [f, t]: Pair, y: number, rise: number, thick = 1): MapPropDef => ({
  kind: 'arch',
  axis,
  x: axis === 'x' ? (f + t) / 2 : at,
  z: axis === 'x' ? at : (f + t) / 2,
  y,
  w: t - f,
  rise,
  t: thick,
});
/** Square pillars with an arch from each to the next, below the edge of an upper floor. */
function arcade(axis: 'x' | 'z', a: number, b: number, piers: readonly number[], back?: Pair): Part {
  const wide = 1.3;
  const at = (k: number) => piers.map((p): Pair => [p - k, p + k]);
  return {
    blocks: [
      ...wall(axis, a, b, 0, UNDER, at(wide / 2)),
      // Ribs from the pillars to the wall behind
      ...(back ? wall(axis, ...back, UNDER - 0.3, UNDER, at(0.3), { ...quiet, collidable: false }) : []),
    ],
    props: piers.slice(1).map((p, i) => arch(axis, (a + b) / 2, [piers[i] + wide / 2, p - wide / 2], UNDER, 1.7, b - a)),
  };
}
/** Low wall at the edge of an upper floor with a crimson top. */
const parapet = (axis: 'x' | 'z', a: number, b: number, pieces: readonly Pair[], y = UP): Part => ({
  blocks: [
    ...wall(axis, a, b, y, y + 0.92, pieces, low),
    ...wall(axis, a - 0.05, b + 0.05, y + 0.92, y + 1, pieces, { tone: 'main', collidable: false, minimap: false }),
  ],
});
/** Stair or slide with the masonry below it. */
const stair = (r: Omit<MapRampDef, 'material'>, material: MapRampDef['material'] = 'ashlar'): Part => ({
  ramps: [{ ...r, material }],
  props: [{ kind: 'flight', ...r }],
});
const lantern = (x: number, y: number, z: number, yaw: number, post?: number): KeepPropDef => ({ kind: 'lantern', x, y, z, yaw, post });
const cloth = (x: number, y: number, z: number, yaw: number, w: number, h: number): KeepPropDef => ({ kind: 'cloth', x, y, z, yaw, w, h });
const lancet = (x: number, y: number, z: number, yaw: number, w: number, h: number): KeepPropDef => ({
  kind: 'lancet',
  x,
  y,
  z,
  yaw,
  w,
  h,
});
const drift = (x: number, z: number, w: number, d: number, h: number, y = 0): KeepPropDef => ({ kind: 'drift', x, y, z, w, d, h });

const BELFRY: MapDefinition = {
  id: 'belfry',
  backdrop: 'alps',
  weather: { dusk: 'snow', night: 'snow' },
  clearNight: true,
  // A cold moon, a last red glow behind the peaks, and little light in between: the fires do the rest
  light: {
    night: {
      zenith: 0x060a1c,
      horizon: 0x33204a,
      sun: 0xc4d8ff,
      sunPower: 1.75,
      low: 0.62,
      hemiSky: 0x7f98d0,
      hemiGround: 0x3d3547,
      hemi: 0.95,
      env: 0.8,
      fog: 0x241c3c,
      fogNear: 28,
      fogFar: 170,
      clouds: 0.5,
    },
  },
  sun: [28, 40, 30],
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -14,
  previewCamera: { radius: 66, height: 31, lookY: 5 },
  blocks: [
    span(-X - 1, X + 1, -2, 0, -Z - 1, Z + 1, 'paving', YARD),
    // Outer wall, and what keeps everybody inside above it
    ...[-1, 1].flatMap((s) => [
      span(-X - 1, X + 1, 0, 6, Math.min(s * Z, s * (Z + 1)), Math.max(s * Z, s * (Z + 1)), 'ashlar', quiet),
      span(Math.min(s * X, s * (X + 1)), Math.max(s * X, s * (X + 1)), 0, 6, -Z, Z, 'ashlar', quiet),
      border(-X - 1, X + 1, Math.min(s * Z, s * (Z + 1)), Math.max(s * Z, s * (Z + 1)), 6, 30),
      border(Math.min(s * X, s * (X + 1)), Math.max(s * X, s * (X + 1)), -Z, Z, 6, 30),
    ]),
    // Warm tiles wherever there is a roof
    ...[
      [-X, 28, -Z, -32],
      [-X, -44, -32, 34],
      [-X, 25, 34, Z],
      [-12, 12, 26, 34],
    ].map(([a, b, c, d]): MapBlockDef => ({ ...flat(a, b, 0.02, c, d, 'terrazzo'), tint: WARM })),
    { ...flat(28, X, 0.02, -Z, -31, 'terrazzo'), tint: WARM },
    // Upper floor of the ring
    span(-X, X, UNDER, UP, -Z, -31, 'paving', DECK),
    span(-X, -43, UNDER, UP, -31, 33, 'paving', DECK),
    span(-X, 24, UNDER, UP, 33, Z, 'paving', DECK),
    span(-13, 13, UNDER, UP, 25, 33, 'paving', DECK),
    span(24, X, UNDER, UP, -2, Z, 'paving', DECK),
    span(42, X, UNDER, UP, -11, -2, 'paving', DECK),
  ],
  ramps: [],
  jumpPads: [],
  props: [
    { kind: 'crag', hx: X + 0.9, hz: Z + 0.9, depth: 34, spread: 34, seed: 7 },
    ...[-1, 1].map((s): MapPropDef => ({
      kind: 'merlons',
      x: s * (X + 0.5),
      y: 6,
      z: s > 0 ? 14.5 : 0,
      axis: 'z',
      length: s > 0 ? 49 : 80,
    })),
    { kind: 'merlons', x: X + 0.5, y: 6, z: -36, axis: 'z', length: 8 },
    { kind: 'merlons', x: 0, y: 6, z: -Z - 0.5, axis: 'x', length: 101 },
    ...[-1, 1].map((s): MapPropDef => ({ kind: 'merlons', x: s * 32.4, y: 6, z: Z + 0.5, axis: 'x', length: 36 })),
  ],
  playerSpawns: [
    { x: -46.5, y: UP + 0.1, z: -5, yaw: -E, team: 0 },
    { x: -46.5, y: UP + 0.1, z: 5, yaw: -E, team: 0 },
    { x: -46.5, y: UP + 0.1, z: 14, yaw: -E, team: 0 },
    { x: -37, y: 0.1, z: -11, yaw: -E, team: 0 },
    { x: -37, y: 0.1, z: 11, yaw: -E, team: 0 },
    { x: -34, y: 0.1, z: 29, yaw: -E, team: 0 },
  ],
  enemySpawns: [
    { x: 46.5, y: UP + 0.1, z: -6, yaw: E, team: 1 },
    { x: 46.5, y: UP + 0.1, z: 3, yaw: E, team: 1 },
    { x: 46.5, y: UP + 0.1, z: 12, yaw: E, team: 1 },
    { x: 46.5, y: UP + 0.1, z: 34, yaw: E, team: 1 },
    { x: 46, y: 0.1, z: 8, yaw: E, team: 1 },
    { x: 46, y: 0.1, z: 32, yaw: E, team: 1 },
    { x: 41, y: 0.1, z: -21, yaw: E, team: 1 },
    { x: 34, y: UP + 0.1, z: -35.5, yaw: E, team: 1 },
  ],
  zones: [
    { x: -34, y: 0, z: -23, r: 3.6 },
    { x: 0, y: 0, z: 0, r: 4 },
    { x: 37.3, y: 0, z: 20.3, r: 3.8 },
  ],
  gates: [
    { id: 'bridge_north', x: 0, y: UP, z: -9.5, w: 4.4, h: 3.4, d: 0.4, cost: 1000 },
    { id: 'bridge_west', x: -9.5, y: UP, z: 0, w: 0.4, h: 3.4, d: 4.4, cost: 1000 },
    { id: 'bridge_east', x: 9.5, y: UP, z: 0, w: 0.4, h: 3.4, d: 4.4, cost: 1250 },
  ],
  barricades: [
    { x: -24.5, y: 0, z: -8, axis: 'z', w: 3.8 },
    { x: -24.5, y: 0, z: 8, axis: 'z', w: 3.8 },
    { x: 34, y: 0, z: -11.5, axis: 'x', w: 3.8 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: UP, z: -39.4, yaw: 0 },
    { kind: 'ammo', x: -8.5, y: 0, z: 39.4, yaw: Math.PI },
    { kind: 'arsenal', x: -49.4, y: 0, z: 9.6, yaw: E },
    { kind: 'perk_plates', x: 40.4, y: 0, z: -12.5, yaw: Math.PI },
    { kind: 'perk_hands', x: 49.5, y: 0, z: 20.3, yaw: -E },
    { kind: 'perk_tempo', x: -31.1, y: UP, z: 0, yaw: E },
    { kind: 'perk_run', x: 30, y: UP, z: 39.5, yaw: Math.PI },
  ],
  owls: [
    { id: 'grip', at: [-37.4, 0, 0], r: 5, perch: [-43.1, 6.4, 0], yaw: E },
    { id: 'limbs', at: [38.5, 0, -21], r: 5, perch: [47.6, 5.4, -21], yaw: -E },
    { id: 'tip', at: [37, UP, 19], r: 5, perch: [37, UP + 3.4, 26.4], yaw: Math.PI },
  ],
  bowStand: { p: [0, 0, -7.6], yaw: 0 },
  bell: { p: [0, 18.2, 0], from: [0, UP, -7.4] },
  // One in every part of the ring, each under a ceiling
  chimes: [
    { p: [-47, 3.2, 22], drop: 1.3 },
    { p: [0, 3.2, -35.6], drop: 1.3 },
    { p: [38.2, 7.7, -21], drop: 1.7 },
    { p: [37.54, 7.1, 37.7], drop: 1.2 },
    { p: [0, 7.7, 33], drop: 1.5 },
  ],
  parcoursRings: [
    { x: 0, y: 1.4, z: 29 },
    { x: -16, y: 1.4, z: 16.4 },
    { x: -28, y: 1.4, z: 8 },
    { x: -37.4, y: 1.4, z: 0 },
    { x: -40.5, y: 4.4, z: -26 },
    { x: -28, y: UP + 1.4, z: -22 },
    { x: -15.5, y: 4.2, z: -26.6 },
    { x: 0, y: UP + 1.4, z: -20 },
    { x: 0, y: UP + 1.4, z: 9.5 },
    { x: 17, y: UP + 1.4, z: 0 },
    { x: 37, y: UP + 1.4, z: 12 },
    { x: 19.5, y: 3.4, z: 27.4 },
  ],
  parcoursTargets: [
    { x: 8, y: 1.5, z: 21 },
    { x: -34, y: 1.5, z: 20 },
    { x: -47, y: 1.5, z: -3.2 },
    { x: -28, y: UP + 1.5, z: 5 },
    { x: -20, y: 1.5, z: -24 },
    { x: 8, y: UP + 1.5, z: -36 },
    { x: 30, y: 1.5, z: -21 },
    { x: 46, y: UP + 1.5, z: -8 },
    { x: 28, y: UP + 1.5, z: 22 },
    { x: 0, y: UP + 1.5, z: 30 },
  ],
};

/** Runs `f` for the four sides of the tower. `put` turns a block given for the south side. */
const SIDES = [
  ['x', 1],
  ['x', -1],
  ['z', 1],
  ['z', -1],
] as const;
const DOOR = 2.2;
function tower(): Part[] {
  const sides = SIDES.map(([axis, s]): Part => {
    const [a, b] = [Math.min(s * (T - 1), s * T), Math.max(s * (T - 1), s * T)];
    const [c, d] = [Math.min(s * (BELL - 1), s * BELL), Math.max(s * (BELL - 1), s * BELL)];
    // The corners belong to the walls along x
    const end = axis === 'x' ? T : T - 1;
    const bend = axis === 'x' ? BELL : BELL - 1;
    const at = s * (T - 0.5);
    const yaw = axis === 'x' ? (s > 0 ? 0 : Math.PI) : s * E;
    const out = (u: number, y: number, far = 0): [number, number, number] => (axis === 'x' ? [u, y, s * (T + far)] : [s * (T + far), y, u]);
    const north = axis === 'x' && s < 0;
    return {
      blocks: [
        ...wall(axis, a, b, 0, STAGE, [
          [-end, -DOOR],
          [DOOR, end],
        ]),
        ...wall(axis, a, b, north ? 0 : 4, UP, [[-DOOR, DOOR]]),
        ...wall(axis, a, b, 8.4, STAGE, [[-DOOR, DOOR]]),
        // Belfry: narrower, one wide opening on every side, so that the bell is seen from afar
        ...wall(
          axis,
          c,
          d,
          STAGE,
          TOP,
          [
            [-bend, -4.4],
            [4.4, bend],
          ],
          quiet
        ),
        ...wall(axis, c, d, STAGE, STAGE + 1, [[-4.4, 4.4]], quiet),
      ],
      props: [
        ...(north ? [] : [arch(axis, at, [-DOOR, DOOR], 4, 1.5)]),
        arch(axis, at, [-DOOR, DOOR], 8.4, 1.7),
        arch(axis, s * (BELL - 0.5), [-4.4, 4.4], TOP, 3.6),
        {
          kind: 'merlons',
          x: axis === 'x' ? 0 : s * 9.8,
          y: STAGE + 0.4,
          z: axis === 'x' ? s * 9.8 : 0,
          axis,
          length: 15.6,
          h: 0.8,
          t: 0.6,
        },
        ...[-5.9, 5.9].flatMap((u): KeepPropDef[] => {
          const [x, y, z] = out(u, 11.4);
          const [lx, ly, lz] = out(Math.sign(u) * 3.1, 7, 0);
          return [cloth(x, y, z, yaw, 2.2, 5), lantern(lx, ly, lz, yaw)];
        }),
        ...(axis === 'z'
          ? [-1, 1].map((k): KeepPropDef => {
              const [x, y, z] = out(k * 3.1, 2.4);
              return lantern(x, y, z, yaw);
            })
          : []),
      ],
      dress: [
        // String courses
        ...[STAGE - 0.3].map((y): DressDef => {
          const [x, , z] = out(0, y, 0.1);
          const w = T * 2 + 0.44 - (axis === 'z' ? 0.5 : 0);
          return { k: 'box', x, y, z, w: axis === 'x' ? w : 0.3, h: 0.34, d: axis === 'x' ? 0.3 : w, c: 'main' };
        }),
      ],
    };
  });
  const ring: Pair[] = [
    [-T + 1, -SHAFT],
    [SHAFT, T - 1],
  ];
  return [
    ...sides,
    {
      blocks: [
        // Gallery around the shaft
        ...ring.map(([a, b]) => span(-T + 1, T - 1, UNDER, UP, a, b, 'timber', BOARDS)),
        ...ring.map(([a, b]) => span(a, b, UNDER, UP, -SHAFT, SHAFT, 'timber', BOARDS)),
        // Ceiling and eaves
        span(-BELL - 0.4, BELL + 0.4, TOP, TOP + 0.6, -BELL - 0.4, BELL + 0.4, 'ashlar', quiet),
        ...[-1, 1].flatMap((s) => [
          span(
            -T - 0.3,
            T + 0.3,
            STAGE,
            STAGE + 0.4,
            Math.min(s * (BELL - 1), s * (T + 0.3)),
            Math.max(s * (BELL - 1), s * (T + 0.3)),
            'ashlar',
            quiet
          ),
          span(
            Math.min(s * (BELL - 1), s * (T + 0.3)),
            Math.max(s * (BELL - 1), s * (T + 0.3)),
            STAGE,
            STAGE + 0.4,
            -BELL + 1,
            BELL - 1,
            'ashlar',
            quiet
          ),
        ]),
        ...[-1, 1].flatMap((x) =>
          [-1, 1].map((z) => span(x * 9.1 - 1, x * 9.1 + 1, STAGE + 0.4, STAGE + 2, z * 9.1 - 1, z * 9.1 + 1, 'ashlar', quiet))
        ),
        // Balcony over the south door, where both stairs meet
        span(-4, 4, UNDER, UP, T, 13.6, 'ashlar', quiet),
        { ...flat(-T + 1, T - 1, 0.02, -T + 1, T - 1, 'terrazzo'), tint: WARM },
      ],
      props: [
        ...[-1, 1].flatMap((s): MapPropDef[] => [
          { kind: 'rail', x: 0, y: UP, z: s * (SHAFT + 0.1), axis: 'x', length: 7 },
          { kind: 'rail', x: s * (SHAFT + 0.1), y: UP, z: 0, axis: 'z', length: 7 },
          cloth(s * 4.6, 4.2, -T + 1, 0, 1.7, 3.2),
          lantern(s * 2.6, 2.3, -T + 1, 0),
          lantern(s * 5.6, UP + 2.2, -T + 1, 0),
          lantern(s * 5.6, UP + 2.2, T - 1, Math.PI),
          lantern(s * 5.6, 2.3, T - 1, Math.PI),
        ]),
        { kind: 'spire', x: 0, y: TOP + 0.6, z: 0, w: BELL * 2 + 1.5, h: 17 },
        ...[-1, 1].flatMap((x) => [-1, 1].map((z): MapPropDef => ({ kind: 'spire', x: x * 9.1, y: STAGE + 2, z: z * 9.1, w: 2.4, h: 4 }))),
        { kind: 'bell', x: 0, y: 16.9, z: 0, r: 1.9, beam: 14, rope: [0, UP + 1.2, -5.75], top: TOP },
      ],
      // Updraughts: they lift onto the gallery. The push counts on every step above the pad, so a little is enough
      jumpPads: [-1, 1].flatMap((x) =>
        [-1, 1].map((z) => ({ x: x * 3.8, y: 0, z: z * 3.8, radius: 1.2, boostY: 16.2, boostX: x * 0.7, boostZ: z * 0.7 }))
      ),
    },
    parapet('x', 13.3, 13.6, [[-4, 4]]),
    ...both((s) =>
      stair({
        minX: s < 0 ? -15 : 4,
        maxX: s < 0 ? -4 : 15,
        minZ: T,
        maxZ: 13.6,
        yStart: s < 0 ? 0 : UP,
        yEnd: s < 0 ? UP : 0,
        axis: 'x',
      })
    ),
  ];
}

/** Bridges from the tower to the loft, the wall walk and the terrace. */
function bridges(): Part[] {
  const half = 1.9;
  const west: Pair = [-24, -T];
  const east: Pair = [T, 24];
  const north: Pair = [-31, -T];
  return [
    {
      blocks: [
        span(...west, UNDER, UP, -half, half, 'ashlar', quiet),
        span(...east, UNDER, UP, -half, half, 'ashlar', quiet),
        span(-half, half, UNDER, UP, ...north, 'ashlar', quiet),
        ...[-18, 18].map((x) => span(x - 0.6, x + 0.6, 0, UNDER, -1.5, 1.5, 'ashlar')),
        ...[-17, -24].map((z) => span(-1.5, 1.5, 0, UNDER, z - 0.6, z + 0.6, 'ashlar')),
      ],
      props: [
        ...[-1, 1].flatMap((s) => [
          arch('x', 0, s < 0 ? [-24, -18.6] : [18.6, 24], UNDER, 1.6, 2.9),
          arch('x', 0, s < 0 ? [-17.4, -T] : [T, 17.4], UNDER, 1.6, 2.9),
        ]),
        arch('z', 0, [-16.4, -T], UNDER, 1.6, 2.9),
        arch('z', 0, [-23.4, -17.6], UNDER, 1.6, 2.9),
        arch('z', 0, [-31, -24.6], UNDER, 1.6, 2.9),
      ],
    },
    ...both((s) => parapet('x', s < 0 ? -half : half - 0.3, s < 0 ? -half + 0.3 : half, [west, east])),
    ...both((s) => parapet('z', s < 0 ? -half : half - 0.3, s < 0 ? -half + 0.3 : half, [north])),
  ];
}

const GATE_TOP = 9.2;
function gatehouse(): Part[] {
  return [
    {
      blocks: [
        ...wall('x', 25, 26, 0, UNDER, [
          [-9, -4],
          [4, 9],
        ]),
        // Loggia over the arch: a jump down into the yard
        ...wall('x', 25, 25.6, UP, UP + 0.92, [[-9, 9]], low),
        ...wall('x', 24.95, 25.65, UP + 0.92, UP + 1, [[-9, 9]], { tone: 'main', collidable: false, minimap: false }),
        ...wall('x', 25, 25.6, UP + 0.92, GATE_TOP, [
          [-3.55, -2.65],
          [2.65, 3.55],
        ]),
        span(-13.3, 13.3, GATE_TOP, GATE_TOP + 0.5, 24.7, Z + 1, 'ashlar', quiet),
        span(-12.6, 12.6, GATE_TOP + 0.5, GATE_TOP + 0.62, 26, Z + 0.3, 'snow', { collidable: false, minimap: false }),
        span(-13, 13, 6, GATE_TOP, Z, Z + 1, 'ashlar', quiet),
        { ...flat(-12, 12, UP + 0.02, 25.6, Z, 'timber'), tint: BOARDS.tint },
        // Tables of the watch
        ...[-1, 1].map((s) => span(s * 5.6 - 2, s * 5.6 + 2, UP + 0.86, UP + 0.98, 32.4, 33.6, 'timber', { ...low, ...quiet })),
        ...[-7, -4.2, 4.2, 7].map((x) => span(x - 0.12, x + 0.12, UP, UP + 0.86, 32.6, 33.4, 'timber', { ...low, ...quiet })),
      ],
      props: [
        arch('x', 25.5, [-4, 4], UNDER, 2.2),
        arch('x', 25.3, [-9, -3.55], GATE_TOP, 1.5, 0.6),
        arch('x', 25.3, [-2.65, 2.65], GATE_TOP, 1.5, 0.6),
        arch('x', 25.3, [3.55, 9], GATE_TOP, 1.5, 0.6),
        { kind: 'merlons', x: 0, y: GATE_TOP + 0.5, z: 25.1, axis: 'x', length: 17, t: 0.7 },
        { kind: 'merlons', x: 0, y: GATE_TOP + 0.5, z: Z + 0.6, axis: 'x', length: 26, t: 0.7 },
        cloth(0, 8.9, Z, Math.PI, 2.6, 3.2),
        ...[-1, 1].flatMap((s) => [cloth(s * 9.8, 4.2, Z, Math.PI, 1.8, 3.2), cloth(s * 6.5, 4.2, 26, 0, 1.8, 3.2)]),
        lantern(-5.4, 2.5, 25, Math.PI),
        lantern(5.4, 2.5, 25, Math.PI),
        ...[-5, 5].flatMap((x) => [lancet(x, UP + 1.1, Z, Math.PI, 1.1, 2.4), lantern(x, 2.4, Z, Math.PI)]),
      ],
      dress: [
        // The great door, shut for the winter
        { k: 'box', x: 0, y: 2.1, z: Z, w: 6.4, h: 4.2, d: 0.24, c: 'dark' },
        ...[-1, 1].flatMap((s): DressDef[] => [
          { k: 'box', x: s * 1.52, y: 2, z: Z - 0.14, w: 2.9, h: 3.8, d: 0.16, c: 'main' },
          ...[0.8, 2, 3.2].map((y): DressDef => ({ k: 'box', x: s * 1.52, y, z: Z - 0.22, w: 2.7, h: 0.16, d: 0.06, c: 'dark' })),
        ]),
        { k: 'chevrons', x: 0, y: 0, z: 21.5, yaw: 0, h: 1.8, c: 'main', n: 3, up: true, floor: true },
      ],
    },
    ...both((s) => {
      const [a, b] = [Math.min(s * 12, s * 13), Math.max(s * 12, s * 13)];
      return {
        blocks: [
          // Twin turrets
          span(Math.min(s * 9, s * 13.6), Math.max(s * 9, s * 13.6), 0, 12.4, 24, 28.6, 'ashlar'),
          ...wall('z', a, b, 0, UNDER, [
            [28.6, 29.6],
            [33, 34.2],
            [39.2, Z],
          ]),
          ...wall('z', a, b, UP, GATE_TOP, [
            [28.6, 33.9],
            [39.3, Z],
          ]),
          ...wall('z', a, b, 8.4, GATE_TOP, [[33.9, 39.3]]),
        ],
        props: [
          arch('z', s * 12.5, [29.6, 33], UNDER, 1.5),
          arch('z', s * 12.5, [34.2, 39.2], UNDER, 1.6),
          arch('z', s * 12.5, [33.9, 39.3], 8.4, 1.5),
          { kind: 'spire', x: s * 11.3, y: 12.4, z: 26.3, w: 5.3, h: 6.5 },
          { kind: 'merlons', x: s * 13, y: GATE_TOP + 0.5, z: 34.8, axis: 'z', length: 10.4, t: 0.6 },
          cloth(s * 11.3, 9.4, 24, Math.PI, 1.9, 4.2),
          lancet(s * 11.3, 10, 24, Math.PI, 0.8, 1.7),
          lancet(s * 13, 6.2, 31.2, s * E, 0.9, 1.9),
          lancet(s * 12, 6.2, 31.2, -s * E, 0.9, 1.9),
          { kind: 'pier', x: s * 5.6, y: 0, z: 33, h: UNDER, r: 0.55 },
          { kind: 'chandelier', x: s * 5.6, y: GATE_TOP, z: 33, drop: 1, r: 0.9 },
        ],
        dress: [{ k: 'box', x: s * 11.3, y: 9.76, z: 26.3, w: 4.9, h: 0.24, d: 4.9, c: 'main' }],
      };
    }),
  ];
}

function stables(): Part[] {
  const doors: Pair[] = [
    [-9.9, -6.1],
    [-1.9, 1.9],
    [6.1, 9.9],
  ];
  const solid: Pair[] = [
    [-15, -9.9],
    [-6.1, -1.9],
    [1.9, 6.1],
    [9.9, 15],
  ];
  return [
    {
      blocks: [
        ...wall('z', -32, -31, 0, UNDER, solid),
        ...wall('z', -25, -24, 0, UNDER, solid),
        span(-32, -24, UNDER, UP, -15, 15, 'timber', BOARDS),
        // Loft: hatches towards the court, open at both ends
        ...wall(
          'z',
          -32,
          -31.7,
          UP,
          8,
          [
            [-15, -9.8],
            [-6.2, 6.2],
            [9.8, 15],
          ],
          { material: 'timber', ...quiet }
        ),
        ...wall(
          'z',
          -24.3,
          -24,
          UP,
          8,
          [
            [-15, -1.9],
            [1.9, 15],
          ],
          { material: 'timber', ...quiet }
        ),
        ...[-15, 14.7].flatMap((z) =>
          wall(
            'x',
            z,
            z + 0.3,
            UP,
            8,
            [
              [-31.7, -30.5],
              [-25.5, -24.3],
            ],
            { material: 'timber', ...quiet }
          )
        ),
        span(-32.2, -23.8, 8, 8.3, -15.2, 15.2, 'timber', quiet),
        // Bridge from the loft to the wall walk
        span(-30.5, -25.5, UNDER, UP, -31, -15, 'ashlar', quiet),
        // Pillar of the owl, part of the wall walk
        span(-44, -42.4, 0, 6.2, -1, 1, 'ashlar'),
        span(-44.15, -42.25, 6.2, 6.4, -1.15, 1.15, 'ashlar', { tone: 'main', minimap: false }),
        // Stalls
        ...[-12.8, -6.4, 0, 6.4, 12.8].map((z) => span(-X, -46, 0, 1.5, z - 0.1, z + 0.1, 'timber', { vaultable: true, minimap: false })),
      ],
      props: [
        ...[-31.5, -24.5].flatMap((x) => doors.map((d) => arch('z', x, d, UNDER, 1.5))),
        { kind: 'saddle', minX: -32.2, maxX: -23.8, minZ: -15.2, maxZ: 15.2, y: 8.3, h: 3.6, axis: 'z' },
        { kind: 'pier', x: -29.6, y: 0, z: -23, h: UNDER, r: 0.4 },
        { kind: 'pier', x: -26.4, y: 0, z: -23, h: UNDER, r: 0.4 },
        { kind: 'hay', x: -30.2, y: 0, z: 4, axis: 'z' },
        { kind: 'hay', x: -25.8, y: 0, z: -4, axis: 'z' },
        { kind: 'hay', x: -30.2, y: 0, z: -12.4, axis: 'z', rows: 1 },
        { kind: 'hay', x: -25.2, y: UP, z: 10, axis: 'z' },
        { kind: 'hay', x: -30.9, y: UP, z: -12.4, axis: 'z', rows: 1 },
        { kind: 'hay', x: -48.6, y: 0, z: -9.6, axis: 'z', rows: 1 },
        { kind: 'hay', x: -48.6, y: 0, z: 3.2, axis: 'z', rows: 1 },
        ...[-4, 4].flatMap((z) => [lantern(-24, 3, z, E), lantern(-32, 3, z, -E)]),
        ...[-4, 4].map((z) => lantern(-28, 6.9, z, E)),
        ...[-1, 1].map((s) => cloth(-32, 7.8, s * 3.6, -E, 1.8, 2.6)),
        ...[-9.6, -3.2, 3.2, 9.6].map((z) => lancet(-X, 1.7, z, E, 0.9, 1.9)),
      ],
    },
    parapet('z', -30.5, -30.2, [[-31, -15]]),
    parapet('z', -25.8, -25.5, [[-31, -15]]),
    stair({ minX: -30.5, maxX: -25.5, minZ: 15, maxZ: 27, yStart: UP, yEnd: 0, axis: 'z' }, 'timber'),
    arcade('z', -44, -43, [-30.3, -25.6, -19.2, -12.8, -6.4], [-X, -44]),
    arcade('z', -44, -43, [6.4, 12.8, 19.2, 25.6, 32.3], [-X, -44]),
    { props: [arch('z', -43.5, [-5.75, -1], UNDER, 1.7), arch('z', -43.5, [1, 5.75], UNDER, 1.7)] },
    parapet('z', -43.3, -43, [
      [-19, -1],
      [1, 21],
    ]),
  ];
}

function wallWalk(): Part[] {
  const piers = [-40.3, -34.1, -27.9, -21.7, -15.5, -9.3, -3.1, 3.1, 9.3, 15.5, 21.7];
  return [
    arcade('x', -32, -31, piers, [-Z, -32]),
    { props: [arch('x', -31.5, [22.35, 27], UNDER, 1.7), arch('x', -31.5, [-43, -40.95], UNDER, 0.9)] },
    parapet('x', -31.3, -31, [
      [-38, -30.5],
      [-25.5, -18],
      [-13, -1.9],
      [1.9, 13],
      [18, 27],
    ]),
    stair({ minX: -43, maxX: -38, minZ: -31, maxZ: -19, yStart: UP, yEnd: 0, axis: 'z' }),
    // Slides into the yard
    ...both((s) => stair({ minX: s < 0 ? -18 : 13, maxX: s < 0 ? -13 : 18, minZ: -31, maxZ: -18, yStart: UP, yEnd: 0, axis: 'z' }, 'snow')),
    {
      props: [
        ...[-37.2, -24.8, -12.4, 0, 12.4, 24.8, 37.2].map((x) => lancet(x, 1.5, -Z, 0, 1.2, 2.5)),
        ...[-27.9, -9.3, 9.3, 21.7].map((x) => lantern(x, 2.6, -31, 0)),
        ...[-31, -18.6, -6.2, 6.2, 18.6, 31].map((x) => lantern(x, 2.6, -Z, 0)),
        { kind: 'barrel', x: -22.6, y: 0, z: -39.3 },
        { kind: 'barrel', x: -21.6, y: 0, z: -39.4 },
        { kind: 'barrel', x: 8.6, y: 0, z: -39.4 },
        drift(-34, -39.6, 9, 2.2, 0.5, UP),
        drift(6, -39.7, 7, 1.8, 0.4, UP),
        drift(30, -39.6, 8, 2.4, 0.5, UP),
        drift(-49.6, -24, 2.2, 8, 0.45, UP),
        drift(-49.7, 24, 1.8, 7, 0.4, UP),
        drift(-22, 39.7, 7, 1.8, 0.4, UP),
        { kind: 'hay', x: -14, y: UP, z: -39.3, axis: 'x', rows: 1 },
        { kind: 'hay', x: 14, y: UP, z: -39.3, axis: 'x', rows: 1 },
        { kind: 'crates', x: 21, y: UP, z: -38.8, cols: 3, rows: 2, axis: 'x' },
        { kind: 'crates', x: -24, y: UP, z: -38.8, cols: 3, rows: 2, axis: 'x' },
      ],
    },
    // The same on the south side, left and right of the gatehouse
    arcade('x', 33, 34, [-36.8, -30.6, -24.2, -15.5], [34, Z]),
    { props: [arch('x', 33.5, [-43, -37.45], UNDER, 1.7), arch('x', 33.5, [13, 23.35], UNDER, 1.7)] },
    parapet('x', 33, 33.3, [
      [-38, -22],
      [-17, -13],
      [13, 17],
      [22, 24],
    ]),
    stair({ minX: -43, maxX: -38, minZ: 21, maxZ: 33, yStart: 0, yEnd: UP, axis: 'z' }),
    ...both((s) => stair({ minX: s < 0 ? -22 : 17, maxX: s < 0 ? -17 : 22, minZ: 21, maxZ: 33, yStart: 0, yEnd: UP, axis: 'z' }, 'snow')),
    {
      props: [
        ...[-46, -33.7, -20, 19].map((x) => lancet(x, 1.5, Z, Math.PI, 1.2, 2.5)),
        ...[-40, -27, -16].map((x) => lantern(x, 2.6, Z, Math.PI)),
        { kind: 'barrel', x: -29.6, y: 0, z: 39.4 },
        { kind: 'barrel', x: -28.6, y: 0, z: 39.3 },
        { kind: 'crates', x: -31, y: UP, z: 38.6, cols: 3, rows: 2, axis: 'x' },
      ],
    },
  ];
}

const CEIL = 10;
function chapel(): Part[] {
  const upper: Pair[] = [
    [31, 35.4],
    [41, 45.4],
  ];
  return [
    {
      blocks: [
        ...wall('z', 27, 28, 0, CEIL, [
          [-31, -23.6],
          [-18.4, -11],
        ]),
        ...wall('z', 27, 28, UNDER, CEIL, [[-23.6, -18.4]]),
        // North: two doors on each floor
        ...wall('x', -31, -30, 0, CEIL, [
          [28, 31],
          [35.4, 41],
          [45.4, X],
        ]),
        ...wall('x', -31, -30, 4, UP, upper),
        ...wall('x', -31, -30, 8.4, CEIL, upper),
        // South: a door to the court, one above to the wall walk
        ...wall('x', -12, -11, 0, CEIL, [
          [28, 32.1],
          [35.9, 43.5],
          [48.5, X],
        ]),
        ...wall('x', -12, -11, 4, CEIL, [[32.1, 35.9]]),
        ...wall('x', -12, -11, 0, UP, [[43.5, 48.5]]),
        ...wall('x', -12, -11, 8.4, CEIL, [[43.5, 48.5]]),
        span(X, X + 1, 6, CEIL, -31, -11, 'ashlar', quiet),
        span(27, X + 1, CEIL, CEIL + 0.3, -31, -11, 'timber', quiet),
        // Galleries on three sides of the nave
        span(28, X, UNDER, UP, -30, -26, 'timber', BOARDS),
        span(28, X, UNDER, UP, -16, -12, 'timber', BOARDS),
        span(28, 31, UNDER, UP, -26, -16, 'timber', BOARDS),
        { ...flat(28, X, 0.02, -30, -12, 'terrazzo'), tint: WARM },
        // Altar stone with the owl on it
        span(45.9, 49.3, 0, 0.4, -23, -19, 'ashlar', quiet),
        span(46.6, 48.6, 0.4, 5.2, -22, -20, 'ashlar'),
        span(46.45, 48.75, 5.2, 5.4, -22.15, -19.85, 'ashlar', { tone: 'main', minimap: false }),
      ],
      props: [
        arch('z', 27.5, [-23.6, -18.4], UNDER, 2.4),
        ...upper.flatMap((u) => [arch('x', -30.5, u, 4, 1.5), arch('x', -30.5, u, 8.4, 1.7)]),
        arch('x', -11.5, [32.1, 35.9], 4, 1.5),
        arch('x', -11.5, [43.5, 48.5], 8.4, 1.7),
        ...[-26.4, -15.6].flatMap((z) => [30.9, 38.2, 45.4].map((x): MapPropDef => ({ kind: 'pier', x, y: 0, z, h: UNDER, r: 0.36 }))),
        { kind: 'rail', x: 40.5, y: UP, z: -26.1, axis: 'x', length: 19 },
        { kind: 'rail', x: 40.5, y: UP, z: -15.9, axis: 'x', length: 19 },
        { kind: 'rail', x: 30.9, y: UP, z: -21, axis: 'z', length: 10.2 },
        { kind: 'saddle', minX: 27, maxX: X + 1, minZ: -31, maxZ: -11, y: CEIL + 0.3, h: 6.4, axis: 'x' },
        // Windows: a tall group behind the altar, pairs along the nave, three over the door
        ...[-23.4, -21, -18.6].map((z) => lancet(X, 5.7, z, -E, 1.3, z === -21 ? 4 : 3.3)),
        ...[-24.2, -21, -17.8].map((z) => lancet(27, 5.6, z, -E, 1.4, z === -21 ? 3.9 : 3.2)),
        ...[-28.4, -13.6].map((z) => lancet(27, 1.8, z, -E, 1, 2.6)),
        ...[38.2, 48].map((x) => lancet(x, 5.9, -30, 0, 1.2, 3)),
        ...[31, 38.2].map((x) => lancet(x, 5.9, -12, Math.PI, 1.2, 3)),
        ...[31, 34, 39.6].map((x) => lancet(x, 5.9, -11, 0, 1.2, 3)),
        cloth(28, 9.4, -26.6, E, 1.8, 3.4),
        cloth(28, 9.4, -15.4, E, 1.8, 3.4),
        cloth(27, 4.6, -25.4, -E, 1.7, 3.2),
        cloth(27, 4.6, -16.6, -E, 1.7, 3.2),
        lantern(27, 2.6, -24, -E),
        lantern(27, 2.6, -18, -E),
        ...[37, 48].map((x) => lantern(x, 2.5, -30, 0)),
        ...[30, 38].map((x) => lantern(x, 2.5, -12, Math.PI)),
        lantern(37.4, 2.5, -11, 0),
        ...[33, 43.4].map((x): MapPropDef => ({ kind: 'chandelier', x, y: CEIL - 0.6, z: -21, drop: 1.7, r: 1 })),
      ],
      dress: [
        // Trusses under the roof
        ...[33, 38.2, 43.4].map((x): DressDef => ({ k: 'box', x, y: CEIL - 0.35, z: -21, w: 0.36, h: 0.5, d: 17.96, c: 'dark' })),
      ],
    },
  ];
}

function terrace(): Part[] {
  const hedge = (x0: number, x1: number, z0: number, z1: number): MapBlockDef =>
    span(x0, x1, UP, UP + 1, z0, z1, 'hedge', { ...low, ...quiet });
  const [cx, cz] = [37, 19];
  return [
    arcade('z', 24, 25, [-1.35, 4.8, 11, 17.2, 23.4, 29.6, 34.2]),
    { props: [arch('z', 24.5, [34.85, Z], UNDER, 1.7)] },
    {
      blocks: [
        { ...flat(25, X, 0.02, -1, Z, 'terrazzo'), tint: WARM },
        // Ribs of the vault
        ...[33, 41.6].map((x) => span(x - 0.3, x + 0.3, UNDER - 0.35, UNDER, -1, Z, 'ashlar', { ...quiet, collidable: false })),
        ...[4.8, 11, 17.2, 23.4, 29.6, 35.2].map((z) =>
          span(25, X, UNDER - 0.28, UNDER, z - 0.25, z + 0.25, 'ashlar', { ...quiet, collidable: false })
        ),
        // Pergola in front of the south wall
        ...[31, 35, 39, 43].flatMap((x) => [36, 39.4].map((z) => span(x - 0.2, x + 0.2, UP, UP + 3, z - 0.2, z + 0.2, 'ashlar', quiet))),
        ...[36, 39.4].map((z) => span(30.3, 43.7, UP + 3, UP + 3.3, z - 0.14, z + 0.14, 'timber', quiet)),
        ...Array.from({ length: 12 }, (_, i) =>
          span(31 + i * 1.09 - 0.09, 31 + i * 1.09 + 0.09, UP + 3.3, UP + 3.5, 35.4, 39.9, 'timber', { ...quiet, collidable: false })
        ),
        // North side of the vault, behind the stair
        ...wall('x', -2, -1, 0, UNDER, [
          [30, 42],
          [49.2, X],
        ]),
        span(42, 43, 0, UNDER, -6.9, -5.7, 'ashlar'),
        // Beds around the ring of the owl, open towards all four sides
        ...[-1, 1].flatMap((sx) =>
          [-1, 1].flatMap((sz) => {
            const [a, b] = [cx + sx * 3, cx + sx * 8];
            const [c, d] = [cz + sz * 8, cz + sz * 3];
            return [
              hedge(Math.min(a, b), Math.max(a, b), Math.min(c, c - sz * 0.9), Math.max(c, c - sz * 0.9)),
              hedge(Math.min(b, b - sx * 0.9), Math.max(b, b - sx * 0.9), Math.min(c - sz * 0.9, d), Math.max(c - sz * 0.9, d)),
            ];
          })
        ),
        ...[-1, 1].flatMap((sx) =>
          [-1, 1].map((sz) => {
            const [a, b, c, d] = [cx + sx * 3.1, cx + sx * 7.1, cz + sz * 7.1, cz + sz * 3.1];
            return flat(Math.min(a, b), Math.max(a, b), UP + 0.03, Math.min(c, d), Math.max(c, d), 'snow');
          })
        ),
        // Plinth of the owl
        span(cx - 1, cx + 1, UP, UP + 3.2, 25.4, 27.4, 'ashlar'),
        span(cx - 1.15, cx + 1.15, UP + 3.2, UP + 3.4, 25.25, 27.55, 'ashlar', { tone: 'main', minimap: false }),
        // Benches of stone
        ...[4.2, 33.4].map((z) => span(cx - 2.4, cx + 2.4, UP, UP + 0.5, z - 0.35, z + 0.35, 'ashlar', { ...low, ...quiet })),
      ],
      props: [
        arch('x', -1.5, [25, 30], UNDER, 1.7),
        arch('x', -1.5, [42, 49.2], UNDER, 1.7),
        arch('z', 42.5, [-11, -6.9], UNDER, 1.5),
        ...[33, 41.6].flatMap((x) => [4.8, 11, 17.2, 23.4, 29.6].map((z): MapPropDef => ({ kind: 'pier', x, y: 0, z, h: UNDER, r: 0.42 }))),
        ...[33, 41.6].map((x): MapPropDef => ({ kind: 'pier', x, y: 0, z: 35.2, h: UNDER, r: 0.42 })),
        ...[4.8, 11, 17.2, 23.4, 29.6].map((z) => lancet(X, 1.6, z, -E, 1.2, 2.4)),
        ...[8, 14.2, 26.5].map((z) => lantern(X, 3, z, -E)),
        ...[4.8, 11, 17.2, 23.4, 29.6].flatMap((z) => [lantern(24, 2.8, z, -E), lantern(25, 2.6, z, E)]),
        ...[31, 40].map((x) => lantern(x, 2.6, Z, Math.PI)),
        ...[28, 46].map((x) => lancet(x, 1.5, Z, Math.PI, 1.2, 2.5)),
        ...[33, 39].map((x) => lantern(x, 2.6, -1, 0)),
        ...[1.6, 8, 14.2, 26.5, 32.8].map((z): MapPropDef => ({ kind: 'cask', x: 48.5, y: 0, z, yaw: -E, r: 1.15 })),
        ...[16.6, 23.8].map((z): MapPropDef => ({ kind: 'barrel', x: 49.4, y: 0, z })),
        { kind: 'crates', x: 29, y: 0, z: 14, cols: 3, rows: 2, axis: 'z' },
        { kind: 'crates', x: 45.4, y: 0, z: 25, cols: 2, rows: 2, axis: 'x' },
        ...[-1, 1].flatMap((sx) =>
          [-1, 1].map((sz): MapPropDef => ({ kind: 'topiary', x: cx + sx * 9.6, y: UP, z: cz + sz * 9.6, h: 2.6 }))
        ),
        ...[-1, 1].map((sx) => lantern(cx + sx * 1.7, UP + 0.2, 33.4 + 0.9, Math.PI, 2.6)),
        ...[-1, 1].map((sx) => lantern(cx + sx * 1.7, UP, 4.2 - 0.9, 0, 2.6)),
        drift(48.6, 10, 2.4, 9, 0.35, UP),
        drift(48.8, 28, 2, 7, 0.3, UP),
        drift(44, 39.2, 8, 1.8, 0.3, UP),
      ],
    },
    parapet('z', 24, 24.3, [
      [-2, -1.9],
      [1.9, 33],
    ]),
    parapet('x', -2, -1.7, [[24.3, 42]]),
    parapet('z', 42, 42.3, [[-11, -6.5]]),
    stair({ minX: 30, maxX: 42, minZ: -6.5, maxZ: -2, yStart: 0, yEnd: UP, axis: 'x' }),
  ];
}

const brazier = (x: number, z: number, y = 0): KeepPropDef => ({ kind: 'brazier', x, y, z });
const ice = (axis: 'x' | 'z', x: number, y: number, z: number, length: number): KeepPropDef => ({
  kind: 'icicles',
  axis,
  x,
  y,
  z,
  length,
  seed: Math.round(x * 7 + z * 13 + y) >>> 0,
});
/** Fires, ice under the edges, and what makes a chapel out of a hall. */
function winter(): Part[] {
  return [
    {
      props: [
        ...both2((s) => [brazier(s * 5.2, 16.6), brazier(s * 12.6, -11.4), brazier(s * 7.7, -7.7)]),
        brazier(-46.6, -36.6, UP),
        brazier(46.4, -36.6, UP),
        brazier(-46.6, 36.8, UP),
        brazier(46.4, 14, UP),
        brazier(27.6, 37, UP),
        // The west walk had no light of its own
        ...[-26, -16.5, 12.8, 22, 31].map((z) => lantern(-X, 2.6, z, E)),
        // Under the bridges, the walks and the eaves
        ...both2((s) => [ice('x', s * 14, UNDER, s * 1.9, 6), ice('x', s * 21.4, UNDER, -s * 1.9, 4)]),
        ...both2((s) => [ice('z', s * 1.9, UNDER, -14, 5), ice('z', s * 1.9, UNDER, -27.6, 5)]),
        ice('x', 0, UNDER, 13.6, 7.4),
        ice('x', 0, UNDER, 25, 7),
        ...both2((s) => [ice('x', s * 5.6, STAGE, 10.3, 7), ice('z', 10.3, STAGE, s * 5.6, 7), ice('z', -10.3, STAGE, s * 5.6, 7)]),
        ice('z', -23.8, 8, 0, 28),
        ice('z', -32.2, 8, 0, 28),
        ice('x', 39, CEIL, -10.9, 20),
        ice('z', 24, UNDER, 8, 5),
        ice('z', 24, UNDER, 20.4, 5),
        // Chapel: benches along both walls, the organ on the gallery over the door
        ...[37.2, 40].map((x): KeepPropDef => ({ kind: 'pew', x, y: 0, z: -29.4, yaw: 0, w: 2.4 })),
        ...[44.4, 47.2].map((x): KeepPropDef => ({ kind: 'pew', x, y: 0, z: -12.6, yaw: Math.PI, w: 2.4 })),
        { kind: 'organ', x: 28.45, y: UP, z: -21, yaw: E, w: 5.4, h: 4.7 },
        cloth(X, 9.6, -25.4, -E, 1.7, 3.6),
        cloth(X, 9.6, -16.6, -E, 1.7, 3.6),
      ],
      dress: [
        // One long carpet from the door to the altar
        { k: 'paint', x: 37.2, y: 0.022, z: -21, yaw: E, w: 2.6, h: 17.2, c: 'main', floor: true },
      ],
    },
  ];
}
const both2 = (f: (s: -1 | 1) => KeepPropDef[]): KeepPropDef[] => [...f(-1), ...f(1)];

/** Yard around the tower: walls to run along, low cover, light. */
function yard(): Part[] {
  const cover = (x: number, z: number, w: number, d: number, h = 1.05): MapBlockDef[] => [
    span(x - w / 2, x + w / 2, 0, h, z - d / 2, z + d / 2, 'ashlar', { vaultable: h < 2 }),
    span(x - w / 2 - 0.05, x + w / 2 + 0.05, h, h + 0.08, z - d / 2 - 0.05, z + d / 2 + 0.05, 'ashlar', {
      tone: 'main',
      collidable: false,
      minimap: false,
    }),
  ];
  return [
    {
      blocks: [...[-1, 1].flatMap((s) => [...cover(s * 8.5, 19, 4, 0.8), ...cover(s * 7, -21, 0.8, 4), ...cover(s * 22.6, -21, 0.8, 4)])],
      props: [
        lantern(-7, 0, 23.4, 0, 3),
        lantern(7, 0, 23.4, 0, 3),
        lantern(-11.6, 0, -14.6, 0, 3),
        lantern(11.6, 0, -14.6, 0, 3),
        lantern(-34.6, 0, 18, 0, 3),
        lantern(28, 0, -8.8, 0, 3),
        { kind: 'hay', x: -33.4, y: 0, z: 31.6, axis: 'x' },
        { kind: 'crates', x: -24.6, y: 0, z: 30, cols: 3, rows: 2, axis: 'z' },
        { kind: 'crates', x: -21, y: 0, z: 18.4, cols: 2, rows: 1, axis: 'x' },
        drift(-8, -10.1, 5, 2.4, 0.45),
        drift(8.4, -10.1, 4, 2, 0.35),
        drift(-23.9, -12.6, 2, 4, 0.4),
        drift(-32.1, 12.6, 2.2, 4, 0.4),
        drift(26.9, -27.6, 2.4, 6, 0.5),
        drift(-11.3, 24, 4.4, 2.2, 0.4),
        drift(11.3, 24, 4.4, 2.2, 0.4),
      ],
      graphics: [
        { x: 0, y: 10.3, z: T, yaw: 0, text: 'BELFRY', w: 6.4, h: 1.5, color: INK },
        { x: 0, y: 5.46, z: 25, yaw: Math.PI, text: 'GATE', w: 4, h: 0.76, color: INK },
        { x: -24, y: 6.5, z: -8.4, yaw: E, text: 'STABLES', w: 8, h: 1.5, color: '#f5f7f8' },
        { x: 27, y: 4.92, z: -21, yaw: -E, text: 'CHAPEL', w: 3.8, h: 0.62, color: INK },
        { x: 24, y: 5.46, z: 14, yaw: -E, text: 'TERRACE', w: 6, h: 0.76, color: INK },
        ...[-7.4, 7.4].map((x) => ({ x, y: 5.46, z: -31, yaw: 0, text: 'WALL WALK', w: 7, h: 0.76, color: INK })),
      ],
      dress: [
        // Arrows on both faces of the walls to run along
        ...[-18, 18].flatMap((x) =>
          [-1, 1].flatMap((s) =>
            [-8.2, 7.2].map((z): DressDef => ({ k: 'chevrons', x: x + s * 0.3, y: 2.2, z, yaw: s * E, h: 1.5, c: 'main', n: 3 }))
          )
        ),
        ...[-1, 1].flatMap((s): DressDef[] => [
          { k: 'chevrons', x: s * 15.5, y: 0, z: -15.6, yaw: Math.PI, h: 1.8, c: 'main', n: 2, up: true, floor: true },
          { k: 'chevrons', x: s * 14, y: 0, z: 0, yaw: 0, h: 1.8, c: 'main', n: s < 0 ? 3 : 3, floor: true },
        ]),
      ],
    },
  ];
}

export const MAP_BELFRY = withParts(
  BELFRY,
  ...tower(),
  ...bridges(),
  ...gatehouse(),
  ...stables(),
  ...wallWalk(),
  ...chapel(),
  ...terrace(),
  ...winter(),
  ...yard()
);
