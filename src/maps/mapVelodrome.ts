import { both, pierced, runWall, withParts, type Part } from './flow';
import { span } from './helpers';
import type { DressDef, GraphicDef, MapBlockDef, MapDefinition, MapPropDef, MapRampDef, MaterialTag, Tone } from './MapTypes';
import { bankedRamps, crownBlocks, type Oval } from './oval';

const X = 48;
const Z = 38;
/** Upper edge of the track, and with it the floor of the promenade. */
const EDGE = 4.2;
/** Bridge, gallery and booth. */
const DECK = 7.6;
/** Roofs in the infield, floor of the tunnel, and the roof over the stands. */
const ROOF = 3.6;
const DOWN = -3.6;
const TOP = 12.4;
export const TRACK: Oval = { ax: 15, az: 5, r0: 21.6, r1: 28, rise: EDGE };
const PALE = 0xe9dcc6;
const INK = '#14202b';
const PINK = '#e0218a';
const WHITE = '#f5f7f8';

type Material = MapBlockDef['material'];
type Extra = Partial<MapBlockDef>;
const HIDE = { minimap: false };
const BODY = { minimap: false, collidable: false };
/** Block on side `s` of the x axis, measured from the middle outwards. */
const wing = (s: number, a: number, b: number, y0: number, y1: number, z0: number, z1: number, m: Material, e: Extra = {}) =>
  span(Math.min(s * a, s * b), Math.max(s * a, s * b), y0, y1, z0, z1, m, e);
/** The same for side `k` of the z axis. */
const lane = (k: number, x0: number, x1: number, y0: number, y1: number, a: number, b: number, m: Material, e: Extra = {}) =>
  span(x0, x1, y0, y1, Math.min(k * a, k * b), Math.max(k * a, k * b), m, e);
/** Block in one of the four corners. */
const quarter = (s: number, k: number, x: [number, number], y0: number, y1: number, z: [number, number], m: Material, e: Extra = {}) =>
  span(
    Math.min(s * x[0], s * x[1]),
    Math.max(s * x[0], s * x[1]),
    y0,
    y1,
    Math.min(k * z[0], k * z[1]),
    Math.max(k * z[0], k * z[1]),
    m,
    e
  );
const four = (f: (s: -1 | 1, k: -1 | 1) => Part): Part[] => both((s) => ({ ...withAll(both((k) => f(s, k))) }));
function withAll(parts: Part[]): Part {
  const all = <K extends keyof Part>(k: K) => parts.flatMap((p) => (p[k] ?? []) as unknown[]) as unknown as NonNullable<Part[K]>;
  return {
    blocks: all('blocks'),
    ramps: all('ramps'),
    props: all('props'),
    graphics: all('graphics'),
    dress: all('dress'),
    jumpPads: all('jumpPads'),
  };
}

/** Way up along x: `foot` and `top` are measured from the middle outwards, on side `s`. */
const climbX = (s: number, foot: number, top: number, y0: number, y1: number, z0: number, z1: number, material: Material): MapRampDef => {
  const [a, b] = [s * foot, s * top];
  return {
    minX: Math.min(a, b),
    maxX: Math.max(a, b),
    minZ: z0,
    maxZ: z1,
    yStart: a < b ? y0 : y1,
    yEnd: a < b ? y1 : y0,
    axis: 'x',
    material,
  };
};
const climbZ = (k: number, foot: number, top: number, y0: number, y1: number, x0: number, x1: number, material: Material): MapRampDef => {
  const [a, b] = [k * foot, k * top];
  return {
    minX: x0,
    maxX: x1,
    minZ: Math.min(a, b),
    maxZ: Math.max(a, b),
    yStart: a < b ? y0 : y1,
    yEnd: a < b ? y1 : y0,
    axis: 'z',
    material,
  };
};

/** Lines and fields of the track, from the foot to the upper edge, in metres up the slope as seen from above. */
const LINES: [number, Tone | MaterialTag, number?][] = [
  [0, 'main'],
  [0.9, 'white'],
  [1, 'wood', PALE],
  [2.1, 'dark'],
  [2.2, 'wood', PALE],
  [2.9, 'main'],
  [3.02, 'wood', PALE],
  [4.6, 'white'],
  [4.72, 'wood', PALE],
  [5.8, 'main'],
  [6.4, 'white'],
];
const { ax, az, r0, r1 } = TRACK;
const track: DressDef[] = LINES.slice(0, -1).map(([from, fill, tint], i) => {
  const to = LINES[i + 1][0];
  const k = EDGE / (r1 - r0);
  return { k: 'band', x: 0, y: from * k, z: 0, ax, az, r0: r0 + from, r1: r0 + to, rise: (to - from) * k, fill, tint };
});

const VELODROME: MapDefinition = {
  id: 'velodrome',
  backdrop: 'city',
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -14,
  sun: [18, 46, 20],
  previewCamera: { radius: 34, height: 15, lookY: 2.4 },
  blocks: [
    // Infield, open where the three ways out of the tunnel arrive
    span(-37.5, 37.5, -0.4, 0, -27.5, -12.2, 'floor_tile', HIDE),
    ...both((s) => ({
      blocks: [wing(s, 2.2, 37.5, -0.4, 0, -12.2, -5, 'floor_tile', HIDE), wing(s, 27.2, 37.5, -0.4, 0, -2.4, 2.4, 'floor_tile', HIDE)],
    })).flatMap((p) => p.blocks!),
    span(-37.5, 37.5, -0.4, 0, -5, -2.4, 'floor_tile', HIDE),
    span(-20, 20, -0.4, 0, -2.4, 2.4, 'floor_tile', HIDE),
    span(-37.5, 37.5, -0.4, 0, 2.4, 27.5, 'floor_tile', HIDE),
    // Tunnel: a hall under the podium and a corridor to both sides
    span(-20.4, 20.4, DOWN - 0.4, DOWN, -5.2, 5.2, 'concrete', HIDE),
    span(-9.3, 9.3, DOWN - 0.4, -0.4, 5, 5.3, 'tile', HIDE),
    ...[-1, 1].flatMap((s) => [
      wing(s, 2.2, 9.3, DOWN - 0.4, -0.4, -5.3, -5, 'tile', HIDE),
      wing(s, 2.2, 2.5, DOWN - 0.4, -0.4, -12.2, -5.3, 'tile', HIDE),
      ...[-1, 1].flatMap((k) => [
        quarter(s, k, [9, 9.3], DOWN - 0.4, -0.4, [2.7, 5], 'tile', HIDE),
        quarter(s, k, [9, 27.2], DOWN - 0.4, -0.4, [2.4, 2.7], 'tile', HIDE),
      ]),
    ]),
    // Podium
    span(-1.3, 1.3, 0, 1.3, -1.4, 1.4, 'arch_white', { vaultable: true, trim: 'main' }),
    ...[-1, 1].map((s) => wing(s, 1.3, 3.9, 0, 0.8, -1.4, 1.4, 'arch_white', { vaultable: true, trim: 'main' })),
    // Bridge with the booth in the middle
    ...[-1, 1].flatMap((k) => [
      lane(k, -1.8, 1.8, DECK - 0.3, DECK, 5, 35.8, 'floor_tile', HIDE),
      lane(k, -4, -1.3, DECK, DECK + 2.8, 4.75, 5, 'arch_white', HIDE),
      lane(k, 1.3, 4, DECK, DECK + 2.8, 4.75, 5, 'arch_white', HIDE),
      lane(k, -1.3, 1.3, DECK + 2.5, DECK + 2.8, 4.75, 5, 'arch_white', { tone: 'main', minimap: false }),
    ]),
    span(-4, 4, DECK - 0.3, DECK, -5, 5, 'floor_tile'),
    span(-4.3, 4.3, DECK + 2.8, DECK + 3.1, -5.3, 5.3, 'arch_white', { trim: 'main', minimap: false }),
    ...[-1, 1].flatMap((s) => [
      wing(s, 3.75, 4, DECK, DECK + 0.95, -4.75, 4.75, 'arch_white', { vaultable: true, minimap: false }),
      wing(s, 3.82, 3.93, DECK + 0.95, DECK + 2.8, -4.75, 4.75, 'glass', { breakable: 'glass', minimap: false }),
    ]),
  ],
  ramps: [
    ...bankedRamps(TRACK, 'wood'),
    climbX(-1, 20, 27.2, DOWN, 0, -2.4, 2.4, 'steel'),
    climbX(1, 20, 27.2, DOWN, 0, -2.4, 2.4, 'steel'),
    climbZ(-1, 5, 12.2, DOWN, 0, -2.2, 2.2, 'steel'),
  ],
  props: [],
  graphics: [],
  dress: [
    ...track,
    { k: 'band', x: 0, y: EDGE, z: 0, ax, az, r0: r1, r1: r1 + 0.45, rise: 0, fill: 'white' },
    { k: 'surround', x: 0, y: EDGE, z: 0, ax, az, r: r1 + 0.45, w: X * 2 + 0.4, d: Z * 2 + 0.4, fill: 'floor_tile' },
  ],
  jumpPads: [],
  playerSpawns: [
    { x: -45.6, y: EDGE + 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -45.6, y: EDGE + 0.1, z: -5, yaw: -Math.PI * 0.5, team: 0 },
    { x: -45.6, y: EDGE + 0.1, z: 5, yaw: -Math.PI * 0.5, team: 0 },
    { x: -45, y: EDGE + 0.1, z: -17, yaw: -Math.PI * 0.6, team: 0 },
    { x: -45, y: EDGE + 0.1, z: 17, yaw: -Math.PI * 0.4, team: 0 },
    { x: -33, y: 0.1, z: -5, yaw: -Math.PI * 0.5, team: 0 },
  ],
  enemySpawns: [
    { x: 45.6, y: EDGE + 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 45.6, y: EDGE + 0.1, z: 5, yaw: Math.PI * 0.5, team: 1 },
    { x: 45.6, y: EDGE + 0.1, z: -5, yaw: Math.PI * 0.5, team: 1 },
    { x: 45, y: EDGE + 0.1, z: 17, yaw: Math.PI * 0.4, team: 1 },
    { x: 45, y: EDGE + 0.1, z: -17, yaw: Math.PI * 0.6, team: 1 },
    { x: 33, y: 0.1, z: 5, yaw: Math.PI * 0.5, team: 1 },
    { x: 8, y: ROOF + 0.1, z: -19, yaw: 0, team: 1 },
    { x: -8, y: ROOF + 0.1, z: 19, yaw: Math.PI, team: 1 },
  ],
  zones: [
    { x: -26, y: 0, z: 9.5, r: 3.6 },
    { x: 0, y: 1.3, z: 0, r: 4.6 },
    { x: 26, y: 0, z: -9.5, r: 3.6 },
  ],
  gates: [
    { id: 'booth_north', x: 0, y: DECK, z: -4.88, w: 2.6, h: 2.5, d: 0.3, cost: 1000 },
    { id: 'booth_south', x: 0, y: DECK, z: 4.88, w: 2.6, h: 2.5, d: 0.3, cost: 1000 },
  ],
  barricades: [
    { x: -5.5, y: 0, z: 13.15, axis: 'x', w: 2.6 },
    { x: 5.5, y: 0, z: 13.15, axis: 'x', w: 2.6 },
    { x: 0, y: 0, z: 21.85, axis: 'x', w: 2.6 },
  ],
  zombieStations: [
    { kind: 'overclock', x: -2.75, y: DECK, z: -4.3, yaw: 0 },
    { kind: 'ammo', x: -9.75, y: 0, z: -18.6, yaw: 0 },
    { kind: 'arsenal', x: 0, y: DOWN, z: 4.4, yaw: Math.PI },
    { kind: 'perk_plates', x: -47.5, y: EDGE, z: 11, yaw: Math.PI / 2 },
    { kind: 'perk_hands', x: 47.5, y: EDGE, z: -11, yaw: -Math.PI / 2 },
    { kind: 'perk_tempo', x: 9.75, y: 0, z: -18.6, yaw: 0 },
    { kind: 'perk_run', x: 0, y: 0, z: 15.4, yaw: 0 },
  ],
  parcoursRings: [
    { x: -38.5, y: 2.8, z: 0 },
    { x: -32.7, y: 3.7, z: 22.7 },
    { x: 0, y: 3.4, z: 29.6 },
    { x: 32.7, y: 3.7, z: 22.7 },
    { x: 38.5, y: 2.8, z: 0 },
    { x: 23.6, y: -0.3, z: 0 },
    { x: 0, y: DOWN + 1.4, z: 2 },
    { x: 0, y: -0.3, z: -8.6 },
    { x: 16.6, y: 3.4, z: -19 },
    { x: 0, y: ROOF + 1.4, z: -21.2 },
    { x: -16.6, y: 3.4, z: -19 },
    { x: -30, y: 1.4, z: -9 },
  ],
  parcoursTargets: [
    { x: -45.6, y: EDGE + 1.4, z: 12 },
    { x: -20, y: 1.4, z: 12 },
    { x: 0, y: 2.7, z: 0 },
    { x: 20, y: 1.4, z: 12 },
    { x: 45.6, y: EDGE + 1.4, z: 12 },
    { x: 30, y: 1.4, z: 0 },
    { x: 7, y: DOWN + 1.4, z: 0 },
    { x: -7, y: DOWN + 1.4, z: 0 },
    { x: 0, y: DECK + 1.4, z: -24 },
    { x: -24, y: 1.4, z: -14 },
  ],
};

/** Row of gaps in a wall: the pieces that are left between `from` and `to`. */
const between = (from: number, to: number, gaps: [number, number][]): [number, number][] => {
  const edges = [from, ...gaps.flat(), to];
  return Array.from({ length: gaps.length + 1 }, (_, i) => [edges[i * 2], edges[i * 2 + 1]]);
};
const facing = (k: number) => (k < 0 ? 0 : Math.PI);
/** Boards of the sponsors, all of them made up. Low enough to vault. */
const board = (x: number, z: number, axis: 'x' | 'z', text: string): Part => {
  const l = 2.2;
  const [w, d] = axis === 'x' ? [l, 0.2] : [0.2, l];
  return {
    blocks: [span(x - w, x + w, 0, 1.15, z - d, z + d, 'arch_white', { vaultable: true, tone: 'main', trim: 'white' })],
    graphics: [-1, 1].map((e) => ({
      x: x + (axis === 'x' ? 0 : e * 0.23),
      y: 0.62,
      z: z + (axis === 'x' ? e * 0.23 : 0),
      yaw: axis === 'x' ? (e > 0 ? 0 : Math.PI) : (e * Math.PI) / 2,
      text,
      w: 3.9,
      h: 0.6,
      color: WHITE,
    })),
  };
};

/** After dark only three lamps throw real light, spread evenly over the list. These are the ones above `spots`. */
function lampsFirst(def: MapDefinition, spots: [number, number, number][]): MapDefinition {
  const props = def.props ?? [];
  const strips = props.filter((p) => p.kind === 'light_strip');
  const chosen = spots.map(([x, y, z]) => strips.reduce((a, b) => (off(a, x, y, z) < off(b, x, y, z) ? a : b)));
  const list = strips.filter((p) => !chosen.includes(p));
  chosen.forEach((p, i) => list.splice(Math.floor(((i + 0.5) * strips.length) / chosen.length), 0, p));
  return { ...def, props: [...props.filter((p) => p.kind !== 'light_strip'), ...list] };
}
const off = (p: { x: number; y: number; z: number }, x: number, y: number, z: number) => Math.hypot(p.x - x, p.y - y, p.z - z);

const PARTS = withParts(
  VELODROME,
  { blocks: crownBlocks(TRACK, X + 1, Z + 1, 0, EDGE, 'floor_tile') },
  // Body of the promenade, just below the floor that follows the oval
  ...both((k) => ({ blocks: [lane(k, -X, X, EDGE - 0.5, EDGE - 0.02, 33.6, Z, 'floor_tile', BODY)] })),
  ...both((s) => ({ blocks: [wing(s, 43.6, X, EDGE - 0.5, EDGE - 0.02, -33.6, 33.6, 'floor_tile', BODY)] })),
  ...four((s, k) => ({
    blocks: [
      quarter(s, k, [35.6, 43.6], EDGE - 0.5, EDGE - 0.02, [25.6, 33.6], 'floor_tile', BODY),
      quarter(s, k, [30.8, 35.6], EDGE - 0.5, EDGE - 0.02, [30, 33.6], 'floor_tile', BODY),
    ],
  })),
  // Hall: white walls along the straights, glass behind the bends, a roof over the seats and the sky over the infield
  ...both((k) => ({
    blocks: [
      lane(k, -X - 0.8, X + 0.8, EDGE - 0.6, TOP, Z, Z + 0.8, 'arch_white', HIDE),
      lane(k, -X - 0.8, X + 0.8, TOP, TOP + 0.5, 30, Z + 0.8, 'arch_white', HIDE),
      lane(k, -X + 9.8, X - 9.8, TOP - 0.3, TOP + 0.7, 29.7, 30, 'arch_white', { tone: 'main', minimap: false }),
      // Gallery behind the stands, with the bridge between its two halves
      lane(k, -45.5, 45.5, DECK - 0.3, DECK, 35.8, Z, 'floor_tile', HIDE),
    ],
    graphics: [
      { x: 0, y: 10.2, z: k * (Z - 0.085), yaw: facing(k), text: 'VELODROME', w: 26, h: 3, color: PINK, lit: true },
      ...[-1, 1].map((s): GraphicDef => ({
        x: s * 30,
        y: 10.1,
        z: k * (Z - 0.085),
        yaw: facing(k),
        text: s * k < 0 ? 'FINAL LAP' : 'FULL SPEED',
        w: 10,
        h: 1.6,
        color: WHITE,
      })),
    ],
    dress: [
      ...[-1, 1].map((s): DressDef => ({
        k: 'paint',
        x: s * 30,
        y: 10.1,
        z: k * (Z - 0.05),
        yaw: facing(k),
        w: 14,
        h: 2.8,
        c: 'main',
        skew: 0.35,
      })),
      { k: 'truss', x: 0, y: TOP + 0.2, z: k * 11, axis: 'x', length: 76, spots: 12 },
    ],
    props: [
      ...[-36, -18, 0, 18, 36].map((x): MapPropDef => ({ kind: 'light_strip', x, y: TOP - 0.1, z: k * 34, axis: 'x', length: 12 })),
      ...[-22, -9, 9, 22].map((x): MapPropDef => ({ kind: 'column', x, y: EDGE, z: k * 36, height: DECK - 0.3 - EDGE, r: 0.24 })),
      ...[-1, 1].flatMap((s): MapPropDef[] => [
        { kind: 'rail', x: s * 9.6, y: DECK, z: k * 35.86, axis: 'x', length: 15.6 },
        { kind: 'rail', x: s * 25.9, y: DECK, z: k * 35.86, axis: 'x', length: 9.8 },
      ]),
    ],
  })),
  ...both((s) => ({
    blocks: [
      wing(s, X, X + 0.8, EDGE - 0.6, EDGE + 1.1, -Z, Z, 'arch_white', HIDE),
      wing(s, X, X + 0.8, TOP - 1.2, TOP, -Z, Z, 'arch_white', HIDE),
      ...Array.from({ length: 11 }, (_, i) => {
        const z = (i - 5) * 7.52;
        return wing(s, X + 0.1, X + 0.7, EDGE + 1.1, TOP - 1.2, z - 0.2, z + 0.2, 'arch_white', HIDE);
      }),
      ...Array.from({ length: 10 }, (_, i) => {
        const z = (i - 4.5) * 7.52;
        return wing(s, X + 0.35, X + 0.45, EDGE + 1.1, TOP - 1.2, z - 3.56, z + 3.56, 'glass', HIDE);
      }),
      wing(s, 38.5, X + 0.8, TOP, TOP + 0.5, -30, 30, 'arch_white', HIDE),
      wing(s, 38.2, 38.5, TOP - 0.3, TOP + 0.7, -30, 30, 'arch_white', { tone: 'main', minimap: false }),
    ],
    props: [-24, 0, 24].map((z): MapPropDef => ({ kind: 'light_strip', x: s * 43.5, y: TOP - 0.1, z, axis: 'z', length: 14 })),
  })),
  // Walls to run along at the crown of both bends and beside the long straights
  ...both((s) => runWall('z', s * 43.3, -9, 9, { y: EDGE, h: 3.2, thick: 0.4 })),
  ...four((s, k) => runWall('x', k * 33.3, s < 0 ? -14 : 5, s < 0 ? -5 : 14, { y: EDGE, h: 2.7, thick: 0.4 })),
  // Stands: seven rows of seats and a stair that ends on the gallery
  ...four((s, k) => {
    const z0 = 30.6;
    const row = (35.8 - z0) / 7;
    const rise = (DECK - EDGE) / 8;
    const blocks: MapBlockDef[] = [];
    const dress: DressDef[] = [];
    for (let i = 0; i < 7; i++)
      for (const x of [
        [31, 36.1],
        [38.9, 44],
      ] as [number, number][]) {
        blocks.push(
          quarter(s, k, x, EDGE, EDGE + rise * (i + 1), [z0 + i * row, z0 + (i + 1) * row], 'arch_white', { vaultable: true, ...HIDE })
        );
        const seats = 6;
        for (let n = 0; n < seats; n++) {
          const at = s * (x[0] + ((n + 0.5) / seats) * (x[1] - x[0]));
          const y = EDGE + rise * (i + 1);
          const c: Tone = i > 4 ? 'deep' : (n + i) % 4 === 0 ? 'light' : 'main';
          dress.push({ k: 'box', x: at, y: y + 0.05, z: k * (z0 + (i + 0.6) * row), w: 0.64, h: 0.07, d: 0.38, c, bevel: 0 });
          dress.push({ k: 'box', x: at, y: y + 0.21, z: k * (z0 + (i + 0.89) * row), w: 0.64, h: 0.32, d: 0.06, c, bevel: 0 });
        }
      }
    const x0 = Math.min(s * 36.2, s * 38.8);
    return { blocks, dress, ramps: [climbZ(k, 30.2, 35.8, EDGE, DECK, x0, x0 + 2.6, 'charcoal')] };
  }),
  // Pits in the north, workshop in the south, each with a roof one gets onto from both ends and from the bridge
  ...both((s) => ({
    ramps: [
      climbX(s, 20.2, 13, 0, ROOF, -20.6, -17.6, 'charcoal'),
      climbX(s, 18.2, 11, 0, ROOF, 18.4, 21.4, 'charcoal'),
      ...[-1, 1].map((k) => climbZ(k, 20.6, 12.6, ROOF, DECK, Math.min(s * 1.8, s * 4.2), Math.max(s * 1.8, s * 4.2), 'charcoal')),
    ],
    blocks: [-1, 1].map((k) => quarter(s, k, [1.8, 4.2], DECK - 0.3, DECK, [11, 12.6], 'floor_tile', HIDE)),
    props: [-1, 1].flatMap((k): MapPropDef[] => [
      { kind: 'rail', x: s * 1.75, y: DECK, z: k * 24.2, axis: 'z', length: 22.8 },
      { kind: 'rail', x: s * 1.75, y: DECK, z: k * 7.95, axis: 'z', length: 5.7 },
      { kind: 'rail', x: s * 4.15, y: DECK, z: k * 11.8, axis: 'z', length: 1.5 },
      { kind: 'column', x: s * 1.4, y: 0, z: k * 25.4, height: DECK - 0.3, r: 0.26 },
      { kind: 'column', x: s * 3.3, y: 0, z: k * 4.2, height: DECK - 0.3, r: 0.3 },
    ]),
  })),
  {
    blocks: [span(-13, 13, ROOF - 0.3, ROOF, -22, -16, 'arch_white', { trim: 'main' })],
    props: [
      ...[-12.7, -6.5, 0, 6.5, 12.7].map((x): MapPropDef => ({ kind: 'column', x, y: 0, z: -16.35, height: ROOF - 0.3, r: 0.2 })),
      { kind: 'light_strip', x: 0, y: ROOF - 0.4, z: -18.2, axis: 'x', length: 24 },
    ],
  },
  pierced(
    'x',
    -21.85,
    between(-13, 13, [
      [-10.95, -8.55],
      [-4.45, -2.05],
      [2.05, 4.45],
      [8.55, 10.95],
    ]),
    { h: ROOF - 0.3, thick: 0.3, every: 99 }
  ),
  {
    blocks: [-6.5, 0, 6.5].map((x) => span(x - 0.12, x + 0.12, 0, ROOF - 0.3, -21.7, -18, 'arch_white')),
    dress: [-6.5, 0, 6.5].flatMap((x) =>
      [-1, 1].map((e): DressDef => ({ k: 'bike', x: x + e * 0.34, y: 1.35, z: -19.9, yaw: (e * Math.PI) / 2, c: e > 0 ? 'main' : 'deep' }))
    ),
  },
  {
    blocks: [
      span(-11, 11, ROOF - 0.3, ROOF, 13, 22, 'arch_white', { trim: 'main' }),
      ...[-1, 1].flatMap((s) => [
        wing(s, 10.7, 11, 0, ROOF - 0.3, 13, 14, 'arch_white'),
        wing(s, 10.7, 11, 0, ROOF - 0.3, 16.6, 22, 'arch_white'),
        wing(s, 10.7, 11, 2.7, ROOF - 0.3, 14, 16.6, 'arch_white', { tone: 'main', minimap: false }),
        wing(s, 6.9, 10.7, 0, 0.95, 13, 13.3, 'arch_white', { vaultable: true }),
        wing(s, 6.9, 10.7, 2.7, ROOF - 0.3, 13, 13.3, 'arch_white', HIDE),
        wing(s, 7.1, 10.7, 0.95, 2.7, 13.1, 13.2, 'glass', { breakable: 'glass', minimap: false }),
        wing(s, 4.1, 6.9, 2.7, ROOF - 0.3, 13, 13.3, 'arch_white', { tone: 'main', minimap: false }),
        wing(s, 1.4, 10.7, 0, ROOF - 0.3, 21.7, 22, 'arch_white'),
      ]),
      span(-4.1, 4.1, 0, ROOF - 0.3, 13, 13.3, 'arch_white'),
      span(-1.4, 1.4, 2.7, ROOF - 0.3, 21.7, 22, 'arch_white', { tone: 'main', minimap: false }),
    ],
    props: [
      { kind: 'counter', x: -7, y: 0, z: 17.6, axis: 'x', length: 4 },
      { kind: 'counter', x: 7, y: 0, z: 17.6, axis: 'x', length: 4 },
      { kind: 'light_strip', x: 0, y: ROOF - 0.4, z: 17.5, axis: 'x', length: 18 },
    ],
    graphics: [
      { x: 0, y: 2.2, z: 12.96, yaw: Math.PI, text: 'WORKSHOP', w: 7, h: 1.2, color: PINK, lit: true },
      { x: 0, y: 1.2, z: 12.96, yaw: Math.PI, text: 'WHEELS / CHAINS / GLUE', w: 6, h: 0.42, color: INK, slant: false },
    ],
    dress: [
      ...[-1, 1].map((e): DressDef => ({ k: 'paint', x: e * 6.05, y: 0.62, z: 21.7, yaw: Math.PI, w: 9, h: 0.5, c: 'main' })),
      ...[-8.4, -5.4, 5.4, 8.4].map((x): DressDef => ({
        k: 'bike',
        x,
        y: 1.3,
        z: 21.62,
        yaw: Math.PI,
        c: Math.abs(x) > 6 ? 'main' : 'deep',
      })),
    ],
  },
  // Roofs stay white inside their coloured edge
  {
    blocks: [
      span(-12.8, 12.8, ROOF, ROOF + 0.03, -21.8, -16.2, 'floor_tile', BODY),
      span(-10.8, 10.8, ROOF, ROOF + 0.03, 13.2, 21.8, 'floor_tile', BODY),
      span(-4.1, 4.1, DECK + 3.1, DECK + 3.13, -5.1, 5.1, 'arch_white', BODY),
    ],
  },
  // Board of the pits and the lap counter on top of the booth
  {
    blocks: [span(-13, 13, 2.7, ROOF - 0.3, -16.12, -16, 'arch_white', { tone: 'main', minimap: false })],
    graphics: [
      ...[-9.75, -3.25, 3.25, 9.75].map((x, i): GraphicDef => ({
        x,
        y: 3,
        z: -15.96,
        yaw: 0,
        text: `PIT ${i + 1}`,
        w: 3,
        h: 0.5,
        color: WHITE,
      })),
      { x: 0, y: 0.03, z: 8.6, yaw: 0, floor: true, text: 'VELODROME', w: 15, h: 2.6, color: PINK },
      ...[-1, 1].flatMap((k): GraphicDef[] => [
        ...[-1, 1].map((e): GraphicDef => ({
          x: e * 14.6,
          y: DOWN + 1.8,
          z: k * 2.37,
          yaw: facing(k),
          text: 'TO THE TRACK',
          w: 6,
          h: 0.8,
          color: PINK,
        })),
        ...[-2.6, 0, 2.6].map((x): GraphicDef => ({
          x,
          y: x ? 0.42 : 0.66,
          z: k * 1.43,
          yaw: k > 0 ? 0 : Math.PI,
          text: x === 0 ? '1' : x * k < 0 ? '2' : '3',
          w: 1,
          h: x ? 0.5 : 0.8,
          color: PINK,
        })),
      ]),
    ],
    props: [-1, 1].flatMap((s): MapPropDef[] => [
      { kind: 'counter', x: s * 3.2, y: DECK, z: 0, axis: 'z', length: 4 },
      { kind: 'light_strip', x: s * 2, y: DECK + 2.7, z: 0, axis: 'z', length: 7 },
      { kind: 'motorbike', x: s * 1.25, z: -19.7, yaw: 0, color: s < 0 ? 0xf5f7f8 : 0xe0218a },
    ]),
    dress: [
      ...[-1, 1].flatMap((e): DressDef[] => [
        { k: 'screen', x: e * 4.16, y: DECK + 4.1, z: 0, yaw: (e * Math.PI) / 2, w: 9, h: 1.5, text: 'LAST LAP', sub: 'VELOCITY LIVE' },
        { k: 'screen', x: 0, y: DECK + 4.1, z: e * 5.16, yaw: e > 0 ? 0 : Math.PI, w: 7.4, h: 1.5, text: 'LAST LAP', sub: 'VELOCITY LIVE' },
      ]),
      // Desks of the two commentators
      ...[-1, 1].flatMap((e): DressDef[] =>
        [-1.1, 0, 1.1].flatMap((z): DressDef[] => [
          { k: 'box', x: e * 3.3, y: DECK + 1.36, z, w: 0.05, h: 0.42, d: 0.76, c: 'dark' },
          { k: 'box', x: e * 3.265, y: DECK + 1.36, z, w: 0.02, h: 0.34, d: 0.68, c: 'main', bevel: 0 },
          { k: 'box', x: e * 3.34, y: DECK + 1.12, z, w: 0.06, h: 0.1, d: 0.06, c: 'steel', bevel: 0 },
        ])
      ),
      // Warm-up lane around the infield
      { k: 'band', x: 0, y: 0.03, z: 0, ax, az, r0: 19.3, r1: 19.45, rise: 0, fill: 'main' },
      { k: 'band', x: 0, y: 0.03, z: 0, ax, az, r0: 20.9, r1: r0, rise: 0, fill: 'light' },
      ...[-1, 1].flatMap((e): DressDef[] => [
        { k: 'chevrons', x: e * 31, y: 0, z: 0, yaw: e < 0 ? 0 : Math.PI, h: 2.2, c: 'main', n: 4, floor: true },
        { k: 'chevrons', x: e * 15.4, y: 0, z: 0, yaw: e < 0 ? 0 : Math.PI, h: 2.2, c: 'main', n: 4, floor: true },
        { k: 'stripes', x: 0, y: 0, z: e * 24.3, yaw: 0, w: 24, h: 0.6, c: 'main', n: 24, floor: true },
      ]),
    ],
  },
  ...both((s) => ({
    dress: [
      { k: 'wall', x: s * X, y: EDGE, z: 0, yaw: (-s * Math.PI) / 2, w: Z * 2, h: 1.1, c: 'main', every: 7.52 },
      ...[
        [5.2, 10.9],
        [12.7, 35.7],
      ].flatMap(([a, b]) =>
        [-1, 1].map((k): DressDef => ({ k: 'box', x: s * 1.8, y: DECK - 0.16, z: (k * (a + b)) / 2, w: 0.08, h: 0.2, d: b - a, c: 'main' }))
      ),
      // Tunnel: one coloured line leads through it, arrows on the floor point to the ways up
      { k: 'chevrons', x: s * 14.6, y: DOWN, z: 0, yaw: s > 0 ? 0 : Math.PI, h: 1.8, c: 'main', n: 4, floor: true },
      ...[-1, 1].flatMap((k): DressDef[] => [
        { k: 'paint', x: s * 14.6, y: DOWN + 0.62, z: k * 2.4, yaw: facing(k), w: 10.6, h: 0.5, c: 'main' },
        { k: 'paint', x: s * 9, y: DOWN + 0.62, z: k * 3.85, yaw: (-s * Math.PI) / 2, w: 2.2, h: 0.5, c: 'main' },
        { k: 'bike', x: s * 5.6, y: DOWN + 1.45, z: k * 4.94, yaw: facing(k), c: k < 0 ? 'main' : 'deep' },
        { k: 'paint', x: s * 5.6, y: DOWN + 0.62, z: k * 5, yaw: facing(k), w: 6.4, h: 0.5, c: 'main' },
      ]),
      { k: 'chevrons', x: s * 14, y: 0, z: s * 15.4, yaw: s < 0 ? 0 : Math.PI, h: 1.4, c: 'main', n: 3, floor: true },
    ],
    props: [-1, 1].map((k): MapPropDef => ({ kind: 'column', x: s * 6.4, y: DOWN, z: k * 2.2, height: -0.4 - DOWN, r: 0.28 })),
  })),
  ...both((k) => ({
    dress: [
      { k: 'wall', x: 0, y: EDGE, z: k * Z, yaw: facing(k), w: X * 2, h: DECK - 0.32 - EDGE, c: 'main', every: 8 },
      ...[-20, -4, 4, 20].map((x): DressDef => ({
        k: 'chevrons',
        x,
        y: EDGE + 1.6,
        z: k * (Z - 0.05),
        yaw: facing(k),
        h: 1.4,
        c: 'main',
        n: 5,
      })),
    ],
  })),
  // Low walls around the openings of the tunnel
  ...both((s) => ({
    blocks: [
      ...[-1, 1].map((k) => quarter(s, k, [19.7, 27.2], 0, 0.95, [2.4, 2.7], 'arch_white', { vaultable: true, trim: 'main' })),
      wing(s, 19.7, 20, 0, 0.95, -2.4, 2.4, 'arch_white', { vaultable: true, trim: 'main' }),
      wing(s, 2.2, 2.5, 0, 0.95, -12.2, -4.7, 'arch_white', { vaultable: true, trim: 'main' }),
    ],
    props: [
      { kind: 'light_strip', x: s * 14.5, y: -0.5, z: 0, axis: 'x', length: 9 },
      { kind: 'light_strip', x: s * 4.5, y: -0.5, z: 0, axis: 'z', length: 8 },
    ],
  })),
  { blocks: [span(-2.2, 2.2, 0, 0.95, -5, -4.7, 'arch_white', { vaultable: true, trim: 'main' })] },
  board(-16.5, 9.6, 'x', 'KOI SHOES'),
  board(16.5, 9.6, 'x', 'NINE LIVES'),
  board(-16.5, -9.6, 'x', 'BIG JUMP'),
  board(16.5, -9.6, 'x', 'PLUM AIR'),
  board(-32, 11, 'z', 'HEXA'),
  board(32, -11, 'z', 'HEXA'),
  {
    props: [
      ...[-1, 1].flatMap((s): MapPropDef[] => [
        { kind: 'crates', x: s * 24.4, y: 0, z: -17.6, cols: 2, rows: 2, axis: 'z' },
        { kind: 'crates', x: s * 23.4, y: 0, z: 17.4, cols: 2, rows: 2, axis: 'z' },
        { kind: 'jersey_barrier', x: s * 11.4, y: 0, z: 4.6, axis: 'z', length: 3.6 },
        { kind: 'jersey_barrier', x: s * 11.4, y: 0, z: -4.6, axis: 'z', length: 3.6 },
      ]),
    ],
    jumpPads: four((s, k) => ({
      jumpPads: [{ x: s * 19.2, y: EDGE, z: k * 34, radius: 1.1, boostY: 13.6, boostX: 0, boostZ: k * 0.3 }],
    })).flatMap((p) => p.jumpPads!),
  }
);

export const MAP_VELODROME = lampsFirst(PARTS, [
  [-14.5, -0.5, 0],
  [0, 3.2, -18],
  [14.5, -0.5, 0],
]);
