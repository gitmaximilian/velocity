import { both, hops, type Part, rim, runWall, withParts } from './flow';
import { border, flat, span } from './helpers';
import type { DressDef, MapBlockDef, MapDefinition, MapPropDef, MapRampDef } from './MapTypes';

// Glasshouse: a tall palm hall between two lower houses, a cellar with pumps below, a yard with a ring of water around.
const X = 46;
const Z = 37;
/** Palm hall and the houses beside it. */
const HALL = 14;
const HALL_Z = 19;
const HOUSE = 31;
const HOUSE_Z = 14;
/** Walkways under the roof, and the floor of the cellar. */
const UP = 3.6;
const LOW = -3.6;
/** Ring of water: inner and outer edge. */
const WATER = { x0: 34.5, x1: 38.5, z0: 23.5, z1: 28.5 };
const WET = -0.4;
/** Beam between the panes that break and the ones that do not. */
const BEAM = 3;
type Pair = readonly [number, number];
const M = { minimap: false };

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: MapBlockDef['material'], e = {}) =>
  span(Math.min(x0, x1), Math.max(x0, x1), y0, y1, Math.min(z0, z1), Math.max(z0, z1), m, e);

/**
 * Glazed front along `axis` with uprights at `grid`. Below the beam every pane breaks, above it the glass is fixed.
 * `doors` stay open below the beam, `high` above it. The beam goes a little past both ends.
 */
function glazed(axis: 'x' | 'z', at: number, grid: readonly number[], doors: readonly Pair[], high: readonly Pair[], top: number): Part {
  const put = (a: number, b: number, y0: number, y1: number, t: number, m: MapBlockDef['material'], e = {}) =>
    axis === 'x' ? box(a, b, y0, y1, at - t, at + t, m, e) : box(at - t, at + t, y0, y1, a, b, m, e);
  const blocks: MapBlockDef[] = [];
  const within = (list: readonly Pair[], x: number) => list.some(([a, b]) => x > a && x < b);
  let bay: number | null = null;
  grid.forEach((a, i) => {
    // An upright stands on the floor only where no door is
    const foot = within(doors, a) ? BEAM + 0.3 : 0;
    const head = within(high, a) ? BEAM + 0.02 : top - 0.02;
    if (head > foot) blocks.push(put(a - 0.11, a + 0.11, foot, head, 0.13, 'arch_white', M));
    const b = grid[i + 1];
    if (b === undefined) return;
    const mid = (a + b) / 2;
    if (within(doors, mid)) {
      if (bay !== null) blocks.push(put(bay, a, 0, 0.4, 0.22, 'arch_white', { vaultable: true }));
      bay = null;
    } else {
      bay ??= a;
      blocks.push(put(a + 0.09, b - 0.09, 0.4, BEAM, 0.04, 'glass', { breakable: 'glass', minimap: false }));
    }
    if (!within(high, mid)) blocks.push(put(a, b, BEAM + 0.02, top - 0.2, 0.042, 'glass', M));
  });
  const [from, to] = [grid[0], grid[grid.length - 1]];
  if (bay !== null) blocks.push(put(bay, to, 0, 0.4, 0.22, 'arch_white', { vaultable: true }));
  // Only paint: whoever stood on it would be out of reach
  blocks.push(put(from - 0.15, to + 0.15, BEAM, BEAM + 0.3, 0.17, 'arch_white', { tone: 'main', collidable: false, minimap: false }));
  blocks.push(put(from - 0.15, to + 0.15, top - 0.2, top, 0.19, 'arch_white', M));
  return { blocks };
}
const lawn = (x0: number, x1: number, z0: number, z1: number): MapBlockDef =>
  flat(Math.min(x0, x1), Math.max(x0, x1), 0.012, Math.min(z0, z1), Math.max(z0, z1), 'grass');
/** Bed in steps, planted on every one of them. */
function bed(x: number, z: number, w: number, d: number, steps: number, seed: number, tall = 0.9): Part {
  const blocks: MapBlockDef[] = [];
  const props: MapPropDef[] = [];
  for (let i = 0; i < steps; i++) {
    const [a, b] = [w / 2 - i * 0.95, d / 2 - i * 0.72];
    const y = 0.45 * (i + 1);
    blocks.push(span(x - a, x + a, i ? y - 0.45 : 0, y, z - b, z + b, 'arch_white', { vaultable: true, minimap: !i }));
    blocks.push(flat(x - a + 0.14, x + a - 0.14, y + 0.014, z - b + 0.14, z + b - 0.14, 'hedge'));
    if (i === steps - 1) props.push({ kind: 'plants', x, y, z, w: a * 2 - 0.5, d: b * 2 - 0.4, h: tall, seed });
    else
      for (const s of [-1, 1])
        props.push({ kind: 'plants', x, y, z: z + s * (b - 0.36), w: a * 2 - 0.6, d: 0.4, h: 0.45, seed: seed + 7 * i + s });
  }
  return { blocks, props };
}
type Range = [axis: 'x' | 'z', x0: number, x1: number, z0: number, z1: number, top: number];
/** Ramp from the floor at the first end to `top` at the second. */
function ramp(...[axis, x0, x1, z0, z1, top, material = 'steel']: [...Range, MapBlockDef['material']?]): MapRampDef {
  const flip = axis === 'x' ? x0 > x1 : z0 > z1;
  return {
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minZ: Math.min(z0, z1),
    maxZ: Math.max(z0, z1),
    yStart: flip ? top : 0,
    yEnd: flip ? 0 : top,
    axis,
    material,
  };
}
const sorted = (a: number, b: number): [number, number] => [Math.min(a, b), Math.max(a, b)];
/** Blocks below such a ramp, where there is no room to stand. */
function foot(...[axis, x0, x1, z0, z1, top]: Range): MapBlockDef[] {
  const at = (a: number, b: number, h: number) => a + ((b - a) * h) / top;
  const inner = (a: number, b: number): [number, number] => [a + Math.sign(b - a) * 0.1, b - Math.sign(b - a) * 0.1];
  return [0.5, 0.9, 1.3, 1.7, 2.1].map((h) => {
    const y = h - 0.33;
    return axis === 'x'
      ? box(at(x0, x1, h), at(x0, x1, h + 0.4), 0, y, ...inner(z0, z1), 'arch_white', { minimap: false })
      : box(...inner(x0, x1), 0, y, at(z0, z1, h), at(z0, z1, h + 0.4), 'arch_white', { minimap: false });
  });
}
/** The four quarters mirror each other. */
const quarters = (f: (s: -1 | 1, k: -1 | 1) => Part): Part[] => both((s) => ({ ...merge(both((k) => f(s, k))) }));
function merge(p: Part[]): Part {
  return {
    blocks: p.flatMap((q) => q.blocks ?? []),
    ramps: p.flatMap((q) => q.ramps ?? []),
    props: p.flatMap((q) => q.props ?? []),
    graphics: p.flatMap((q) => q.graphics ?? []),
    dress: p.flatMap((q) => q.dress ?? []),
    jumpPads: p.flatMap((q) => q.jumpPads ?? []),
  };
}
const face = (s: number) => (-s * Math.PI) / 2;

const GLASSHOUSE: MapDefinition = {
  id: 'glasshouse',
  backdrop: 'court',
  sun: [24, 44, 30],
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -12,
  previewCamera: { radius: 52, height: 26, lookY: 3 },
  blocks: [
    // Floor of the hall, thin above the cellar, with two wells in it
    span(-HALL, HALL, -0.4, 0, -7.1, 7.1, 'terrazzo', M),
    ...[-1, 1].flatMap((k) => [
      box(-HALL, -2, -0.4, 0, k * 7.1, k * 10.1, 'terrazzo', M),
      box(2, HALL, -0.4, 0, k * 7.1, k * 10.1, 'terrazzo', M),
      box(-HALL, HALL, -0.4, 0, k * 10.1, k * 12.5, 'terrazzo', M),
      box(-HALL, HALL, -1, 0, k * 12.5, k * HALL_Z, 'terrazzo', M),
      // Yard next to the hall, and the lane beyond the water
      box(-HALL, HALL, -1, 0, k * HALL_Z, k * WATER.z0, 'paving', M),
      box(-X - 1, X + 1, -1, 0, k * WATER.z1, k * (Z + 1), 'paving', M),
      box(-WATER.x1, WATER.x1, -0.9, WET, k * WATER.z0, k * WATER.z1, 'tile', { tint: 0x63c3c0, minimap: false }),
      // Cellar
      box(-HALL - 0.5, HALL + 0.5, LOW, -0.4, k * 12.47, k * 13, 'concrete', M),
    ]),
    span(-HOUSE + 7.5, HOUSE - 7.5, LOW - 0.5, LOW, -13, 13, 'concrete', M),
    ...[-1, 1].flatMap((s) => [
      box(s * 23, s * HOUSE, -1, 0, -2.2, 2.2, 'terrazzo', M),
      box(s * HOUSE, s * WATER.x0, -1, 0, -HOUSE_Z, HOUSE_Z, 'paving', M),
      box(s * WATER.x1, s * (X + 1), -1, 0, -WATER.z1, WATER.z1, 'paving', M),
      box(s * WATER.x0, s * WATER.x1, -0.9, WET, -WATER.z0, WATER.z0, 'tile', { tint: 0x63c3c0, minimap: false }),
    ]),
  ],
  ramps: [],
  props: [
    { kind: 'light_strip', x: -25.5, y: 6.2, z: 0, axis: 'z', length: 6 },
    { kind: 'light_strip', x: 0, y: 8.7, z: 0, axis: 'z', length: 8 },
    { kind: 'light_strip', x: 25.5, y: 6.2, z: 0, axis: 'z', length: 6 },
  ],
  zones: [
    { x: -29, y: 0, z: 0, r: 3.6 },
    { x: 0, y: 0, z: 0, r: 4 },
    { x: 29, y: 0, z: 0, r: 3.6 },
  ],
  gates: [
    { id: 'walk_west', x: -HALL, y: UP, z: 0, w: 0.34, h: 2.7, d: 3.74, cost: 1000 },
    { id: 'walk_east', x: HALL, y: UP, z: 0, w: 0.34, h: 2.7, d: 3.74, cost: 1000 },
  ],
  barricades: [-1, 1].flatMap((s) => [-1, 1].map((k) => ({ x: s * 28.25, y: 0, z: k * HOUSE_Z, axis: 'x' as const, w: 2.86 }))),
  jumpPads: [-1, 1].map((k) => ({ x: 0, y: LOW, z: k * 8.8, radius: 1.3, boostY: 21.5, boostX: 0, boostZ: -k * 0.65 })),
  playerSpawns: [
    { x: -44, y: UP + 0.1, z: 0, yaw: -Math.PI / 2, team: 0 },
    { x: -44, y: UP + 0.1, z: -4, yaw: -Math.PI / 2, team: 0 },
    { x: -44, y: UP + 0.1, z: 4, yaw: -Math.PI / 2, team: 0 },
    { x: -42, y: 0.1, z: -26, yaw: -Math.PI / 2, team: 0 },
    { x: -42, y: 0.1, z: 26, yaw: -Math.PI / 2, team: 0 },
    { x: -33, y: 0.1, z: 18, yaw: -Math.PI / 2, team: 0 },
  ],
  enemySpawns: [
    { x: 44, y: UP + 0.1, z: 0, yaw: Math.PI / 2, team: 1 },
    { x: 44, y: UP + 0.1, z: -4, yaw: Math.PI / 2, team: 1 },
    { x: 44, y: UP + 0.1, z: 4, yaw: Math.PI / 2, team: 1 },
    { x: 42, y: 0.1, z: -26, yaw: Math.PI / 2, team: 1 },
    { x: 42, y: 0.1, z: 26, yaw: Math.PI / 2, team: 1 },
    { x: 33, y: 0.1, z: -18, yaw: Math.PI / 2, team: 1 },
    { x: -6, y: 0.1, z: -34, yaw: Math.PI, team: 1 },
    { x: 6, y: 0.1, z: 34, yaw: 0, team: 1 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: LOW, z: -1.4, yaw: 0 },
    { kind: 'ammo', x: -7.4, y: 0, z: -18.2, yaw: 0 },
    { kind: 'arsenal', x: 7.4, y: 0, z: 18.2, yaw: Math.PI },
    { kind: 'perk_plates', x: -30.4, y: 0, z: 6.6, yaw: Math.PI / 2 },
    { kind: 'perk_hands', x: 30.4, y: 0, z: -6.6, yaw: -Math.PI / 2 },
    { kind: 'perk_tempo', x: 25.5, y: UP, z: 13.3, yaw: Math.PI },
    { kind: 'perk_run', x: -16.5, y: 0, z: 36.4, yaw: Math.PI },
  ],
  parcoursRings: [
    { x: -36.5, y: UP + 1.4, z: 0 },
    { x: -25.5, y: UP + 1.4, z: 8 },
    { x: -20, y: 2.9, z: 12.3 },
    { x: -28.2, y: 1.5, z: 14.2 },
    { x: -8.8, y: 2.3, z: 26 },
    { x: 8.8, y: 2.3, z: 26 },
    { x: 0, y: 1.5, z: 18.8 },
    { x: 0, y: 1.6, z: 8.6 },
    { x: 0, y: UP + 1.4, z: 5.2 },
    { x: 14, y: UP + 1.4, z: 0 },
    { x: 18.6, y: 0.4, z: 0 },
    { x: 0, y: LOW + 1.4, z: 4 },
    { x: -18.6, y: 0.4, z: 0 },
  ],
  parcoursTargets: [
    { x: -32.6, y: 1.5, z: 8 },
    { x: -16, y: 1.5, z: 9.6 },
    { x: -20, y: 1.5, z: 21 },
    { x: 3.6, y: 1.5, z: 32 },
    { x: 20, y: 1.5, z: 21 },
    { x: 6.8, y: 3.4, z: 13.8 },
    { x: 0, y: 1.6, z: 0 },
    { x: 25.5, y: UP + 1.5, z: -8 },
    { x: 9, y: LOW + 1.6, z: 0 },
    { x: -9, y: LOW + 1.6, z: 0 },
  ],
};

export const MAP_GLASSHOUSE = withParts(
  GLASSHOUSE,
  rim(X, Z, 6.2),
  // Nobody gets over the outer wall
  ...both((s) => ({
    blocks: [border(...sorted(s * X, s * (X + 1)), -Z - 1, Z + 1, 6.2, 34), border(-X, X, ...sorted(s * Z, s * (Z + 1)), 6.2, 34)],
  })),
  // Fronts of the hall, and the walls between the houses
  ...both((k) => glazed('x', k * HALL_Z, [-14, -10.5, -7, -3.5, 0, 3.5, 7, 10.5, 14], [[-3.5, 3.5]], [], 9.5)),
  ...both((s) => glazed('z', s * HALL, [-18.8, -14, -10.3, -6.6, -2, 2, 6.6, 10.3, 14, 18.8], [[-6.6, 6.6]], [[-2, 2]], 9.5)),
  // Fronts of the two houses. The walkway leaves through the gable
  ...both((s) => glazed('z', s * HOUSE, [-14, -10.2, -6.4, -2.6, 2.6, 6.4, 10.2, 14], [[-2.6, 2.6]], [[-2.6, 2.6]], 7)),
  ...quarters((s, k) => {
    const grid = [14.35, 17.4, 20.5, 23.6, 26.7, 29.8, 30.8];
    const g = s > 0 ? grid : grid.map((x) => -x).reverse();
    return glazed('x', k * HOUSE_Z, g, [s > 0 ? [26.7, 29.8] : [-29.8, -26.7]], [], 6.98);
  }),
  {
    props: [
      {
        kind: 'gable',
        minX: -HALL - 0.3,
        maxX: HALL + 0.3,
        minZ: -HALL_Z - 0.3,
        maxZ: HALL_Z + 0.3,
        y: 9.5,
        rise: 5.2,
        axis: 'z',
        bays: 10,
      },
      ...[-1, 1].flatMap((s): MapPropDef[] =>
        [-1, 1].map((k) => ({
          kind: 'gable',
          minX: Math.min(s * (HALL + 0.2), s * (HOUSE + 0.3)),
          maxX: Math.max(s * (HALL + 0.2), s * (HOUSE + 0.3)),
          minZ: Math.min(0, k * (HOUSE_Z + 0.3)),
          maxZ: Math.max(0, k * (HOUSE_Z + 0.3)),
          y: 7,
          rise: 2.7,
          axis: 'x',
          bays: 5,
        }))
      ),
    ],
  },
  ...both((s) => ({
    blocks: [
      // Stairwell down to the cellar
      ...[-1, 1].map((k) => box(s * HALL, s * 23.5, LOW, -1, k * 2.2, k * 2.7, 'concrete', M)),
      ...[-1, 1].map((k) => box(s * (HALL - 0.03), s * (HALL + 0.5), LOW, -0.4, k * 2.7, k * 12.5, 'concrete', M)),
      // Walkway through the house, over the water and to the terrace; a second one across
      box(s * 10.8, s * 40, UP - 0.3, UP, -1.5, 1.5, 'steel', M),
      box(s * 24, s * 27, UP - 0.3, UP, -13.7, -1.5, 'steel', M),
      box(s * 24, s * 27, UP - 0.3, UP, 1.5, 13.7, 'steel', M),
      // Gallery of the hall
      box(s * 10.8, s * 13.8, UP - 0.3, UP, -6.5, -1.5, 'steel', M),
      box(s * 10.8, s * 13.8, UP - 0.3, UP, 1.5, 6.5, 'steel', M),
      // Terrace with the high start
      box(s * 40, s * X, UP - 0.3, UP, -6, 6, 'floor_tile'),
      ...[-1, 1].map((k) => box(s * 40.2, s * 40.7, 0, UP - 0.3, k * 5.2, k * 5.7, 'arch_white', { trim: 'main' })),
      box(s * (X - 0.2), s * X, 3.9, 6, -5, 5, 'arch_white', { tone: 'main', collidable: false, minimap: false }),
      // Way over the water in front of the gable
      box(s * WATER.x0, s * WATER.x1, WET, 0, -3, 3, 'paving', M),
    ],
    ramps: [{ ...ramp('x', s * HALL, s * 23, -2.2, 2.2, 0, 'charcoal'), [s < 0 ? 'yEnd' : 'yStart']: LOW }],
    props: [
      { kind: 'rail', x: s * 10.86, y: UP, z: 0, axis: 'z', length: 7.6 },
      ...[-1, 1].flatMap((k): MapPropDef[] => [
        { kind: 'rail', x: s * 18.9, y: UP, z: k * 1.44, axis: 'x', length: 9.6 },
        { kind: 'rail', x: s * 36.5, y: UP, z: k * 1.44, axis: 'x', length: 6 },
        { kind: 'jersey_barrier', x: s * 42.4, y: 0, z: k * 20, axis: 'z', length: 3.6 },
      ]),
      { kind: 'crates', x: s * 21, y: 0, z: 34.8, cols: 3, rows: 2, axis: 'x' },
      { kind: 'crates', x: s * 21, y: 0, z: -34.8, cols: 3, rows: 2, axis: 'x' },
    ],
    dress: [
      { k: 'box', x: s * 40.02, y: UP - 0.12, z: 0, w: 0.1, h: 0.3, d: 12.1, c: 'main' },
      ...[-1, 1].map((k): DressDef => ({
        k: 'chevrons',
        x: s * 43.3,
        y: UP,
        z: k * 3.6,
        yaw: k > 0 ? -Math.PI / 2 : Math.PI / 2,
        h: 2,
        c: 'main',
        n: 3,
        floor: true,
      })),
      { k: 'chevrons', x: s * 27.2, y: 0, z: 0, yaw: s < 0 ? 0 : Math.PI, h: 2, c: 'main', n: 3, floor: true },
      { k: 'paint', x: s * X, y: 3, z: 26, yaw: face(s), w: 13, h: 4.8, c: 'main', skew: 0.35 },
      { k: 'stripes', x: s * X, y: 3, z: -26, yaw: face(s), w: 13, h: 4.8, c: 'main', n: 8 },
    ],
    graphics: [{ x: s * (X - 0.22), y: 5.1, z: 0, yaw: face(s), text: s < 0 ? 'WEST' : 'EAST', w: 8, h: 1.9, color: '#2f4f0a' }],
  })),
  ...both((k) => ({
    blocks: [
      box(-10, 10, 1.2, 5.2, k * (Z - 0.2), k * Z, 'arch_white', { tone: 'main', collidable: false, minimap: false }),
      // Bridges across the hall
      box(-10.8, 10.8, UP - 0.3, UP, k * 4, k * 6.5, 'steel', M),
      // Ways over the water
      box(-3.2, 3.2, WET, 0, k * WATER.z0, k * WATER.z1, 'paving', M),
      ...[-28.2, 28.2].map((x) => box(x - 2, x + 2, WET, 0, k * WATER.z0, k * WATER.z1, 'paving', M)),
    ],
    dress: [
      ...[-1, 1].flatMap((s): DressDef[] => [
        { k: 'chevrons', x: s * 30, y: 3, z: k * Z, yaw: k > 0 ? Math.PI : 0, h: 2, c: 'main', n: 4 },
        { k: 'chevrons', x: s * 33, y: 0, z: k * 32.6, yaw: s < 0 ? 0 : Math.PI, h: 2, c: 'main', n: 4, floor: true },
      ]),
      { k: 'stripes', x: 0, y: 0, z: k * 20.4, yaw: 0, w: 6.4, h: 0.8, c: 'main', n: 8, floor: true },
    ],
    graphics: [{ x: 0, y: 3.2, z: k * (Z - 0.22), yaw: k > 0 ? Math.PI : 0, text: 'GLASSHOUSE', w: 17, h: 3, color: '#14202b' }],
    props: [{ kind: 'slide_gate', x: 0, y: 0, z: k * 32.75, axis: 'z', width: 4.4 }],
  })),
  ...quarters((s, k) => ({
    blocks: [
      // Floors around the stairwell, yard beside the house
      box(s * HALL, s * HOUSE, -1, 0, k * 2.2, k * HOUSE_Z, 'terrazzo', M),
      box(s * HALL, s * WATER.x0, -1, 0, k * HOUSE_Z, k * WATER.z0, 'paving', M),
      // Clipped hedges as cover
      box(s * 17, s * 25, 0, 1.15, k * 18.2, k * 19.4, 'hedge', { vaultable: true }),
      box(s * 5.5, s * 11, 0, 1.15, k * 35, k * Z, 'hedge', { vaultable: true }),
      // Water, seen through its surface
      box(s * 3.2, s * 26.2, -0.17, -0.15, k * (WATER.z0 + 0.02), k * (WATER.z1 - 0.02), 'glass', { collidable: false, minimap: false }),
      box(s * 30.2, s * (WATER.x1 - 0.02), -0.17, -0.15, k * WATER.z0, k * (WATER.z1 - 0.02), 'glass', {
        collidable: false,
        minimap: false,
      }),
      box(s * (WATER.x0 + 0.02), s * (WATER.x1 - 0.02), -0.17, -0.15, k * 3, k * WATER.z0, 'glass', { collidable: false, minimap: false }),
      // Feet of the ramps: nobody gets wedged in below
      ...foot('z', s * 10.8, s * 13.7, k * 14, k * 6.5, UP),
      ...foot('x', s * 16.4, s * 24, k * 11, k * 13.7, UP),
      ...foot('z', s * 40.6, s * X, k * 15, k * 6, UP),
      // Pumps
      box(s * 5.2, s * 9.6, LOW, LOW + 0.45, k * 5.5, k * 7.7, 'arch_white', { trim: 'main', vaultable: true }),
      box(s * 5.4, s * 9.4, LOW + 0.45, LOW + 1.3, k * 6, k * 7.2, 'concrete', { visible: false, vaultable: true }),
      // Lawns in front of the houses and along the outer wall
      lawn(s * 15.4, s * 33, k * 15.4, k * 22.2),
      lawn(s * 5.2, s * 39, k * 34.4, k * Z),
    ],
    ramps: [
      // Up to the gallery, up to the walkway across, up to the terrace
      ramp('z', s * 10.8, s * 13.7, k * 14, k * 6.5, UP),
      ramp('x', s * 16.4, s * 24, k * 11, k * 13.7, UP),
      ramp('z', s * 40.6, s * X, k * 15, k * 6, UP, 'charcoal'),
    ],
    dress: [
      // Hangers of the walkways
      ...[24.06, 26.94].map((x): DressDef => ({ k: 'box', x: s * x, y: 5.2, z: k * 7, w: 0.07, h: 3.5, d: 0.07, c: 'white' })),
      ...[4.06, 6.44].map((z): DressDef => ({ k: 'box', x: s * 5.4, y: 6.5, z: k * z, w: 0.07, h: 6, d: 0.07, c: 'white' })),
      // Lamps above the beds
      { k: 'box', x: s * 22.2, y: 6, z: k * 6.5, w: 7, h: 0.14, d: 0.5, c: 'white' },
      { k: 'box', x: s * 22.2, y: 5.91, z: k * 6.5, w: 6.8, h: 0.05, d: 0.34, c: 'lamp' },
      ...[19.4, 25].map((x): DressDef => ({ k: 'box', x: s * x, y: 6.55, z: k * 6.5, w: 0.05, h: 1, d: 0.05, c: 'white' })),
      // Pipes of the pumps
      { k: 'pipe', axis: 'x', x: s * 7.4, y: LOW + 0.95, z: k * 6.6, length: 3.8, r: 0.5, c: 'main' },
      ...[6.4, 8.4].map((x): DressDef => ({ k: 'pipe', axis: 'y', x: s * x, y: LOW + 2.3, z: k * 6.6, length: 1.8, r: 0.24, c: 'white' })),
      { k: 'pipe', axis: 'z', x: s * 7.4, y: LOW + 2.86, z: k * 9.1, length: 5, r: 0.17, c: 'white' },
      { k: 'pipe', axis: 'x', x: s * 7, y: LOW + 2.86, z: k * 11.7, length: 13.6, r: 0.2, c: 'main' },
      { k: 'box', x: s * 7, y: -0.45, z: k * 3, w: 9, h: 0.06, d: 0.3, c: 'lamp' },
      { k: 'chevrons', x: s * 11, y: LOW, z: k * 1.3, yaw: s < 0 ? Math.PI : 0, h: 1.1, c: 'main', n: 3, floor: true },
      // Kerb of the wells
      { k: 'box', x: s * 2.06, y: 0.03, z: k * 8.6, w: 0.14, h: 0.1, d: 3.2, c: 'route' },
      { k: 'stripes', x: s * 38.9, y: 0, z: k * 15, yaw: Math.PI / 2, w: 17, h: 0.5, c: 'main', n: 17, floor: true },
    ],
  })),
  ...quarters((s, k) => bed(s * 22.2, k * 6.6, 10.4, 3.4, 3, 40 + s * 3 + k)),
  ...quarters((s, k) => bed(s * 6.8, k * 10.4, 3.6, 4.6, 2, 60 + s * 3 + k, 1)),
  ...quarters((s, k) => ({ props: [{ kind: 'palm', x: s * 6.8, y: 0.88, z: k * 10.4, height: 7.4, seed: 5 + s + k * 2 }] })),
  // A palm in every corner of the yard
  ...quarters((s, k) => bed(s * 43.4, k * 34.4, 4, 4, 2, 80 + s * 3 + k, 0.8)),
  ...quarters((s, k) => ({ props: [{ kind: 'palm', x: s * 43.4, y: 0.88, z: k * 34.4, height: 6.4, seed: 25 + s + k * 2 }] })),
  // Lily pads: over the water at full speed
  ...both((k) =>
    hops(
      'x',
      k * 26,
      3,
      0.7,
      [
        [-23.2, -16.8],
        [-12, -5.6],
        [5.6, 12],
        [16.8, 23.2],
      ],
      { foot: WET, paint: 'main', tone: 'white' }
    )
  ),
  ...both((k) => runWall('x', k * 31.4, 6, 14, { h: 4.2, thick: 0.6 })),
  ...both((k) => runWall('x', k * 31.4, -14, -6, { h: 4.2, thick: 0.6 })),
  // A board in the middle of the hall keeps the two high starts from seeing each other
  {
    blocks: [span(-0.14, 0.14, 4.2, 6.9, -3.2, 3.2, 'arch_white', { tone: 'main', minimap: false })],
    dress: [-2.6, 2.6].map((z): DressDef => ({ k: 'box', x: 0, y: 8.2, z, w: 0.07, h: 2.7, d: 0.07, c: 'white' })),
    graphics: [-1, 1].map((s) => ({
      x: s * 0.16,
      y: 5.55,
      z: 0,
      yaw: (s * Math.PI) / 2,
      text: 'PALM HALL',
      w: 5.6,
      h: 1.6,
      color: '#14202b',
    })),
  }
);
