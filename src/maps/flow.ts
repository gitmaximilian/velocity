import { span } from './helpers';
import type { DressDef, MapBlockDef, MapDefinition, MapRampDef, Tone } from './MapTypes';

/**
 * Pieces for moving fast. Measures follow the player: a hop is 1.4 m high and carries 8 m at 12 m/s and 12 m at 18 m/s,
 * a wall run lasts a good second, a slide picks up speed downhill.
 */
export type Part = Partial<Pick<MapDefinition, 'blocks' | 'ramps' | 'props' | 'graphics' | 'dress' | 'jumpPads'>>;
type Full = Required<Part>;
type Material = MapBlockDef['material'];
type Pair = readonly [number, number];

/** Adds parts to a map. The map's own things come first, so numbers of breakable pieces stay stable. */
export function withParts(def: MapDefinition, ...parts: Part[]): MapDefinition {
  const all = <K extends keyof Full>(k: K): Full[K] => [def[k] ?? [], ...parts.map((p) => p[k] ?? [])].flat() as Full[K];
  return {
    ...def,
    blocks: all('blocks'),
    ramps: all('ramps'),
    props: all('props'),
    graphics: all('graphics'),
    dress: all('dress'),
    jumpPads: all('jumpPads'),
  };
}
/** The same for both halves, `s` is -1 and 1. */
export const both = (f: (s: -1 | 1) => Part): Part[] => [f(-1), f(1)];

/** Block with its long side along `axis`: from..to along it, a..b across. */
const along = (axis: 'x' | 'z', from: number, to: number, y0: number, y1: number, a: number, b: number, m: Material, e = {}) =>
  axis === 'x' ? span(from, to, y0, y1, a, b, m, e) : span(a, b, y0, y1, from, to, m, e);

interface WallLook {
  h: number;
  y?: number;
  thick?: number;
  c?: Tone;
  material?: Material;
  /** Distance of the uprights. */
  every?: number;
}
/** Wall in pieces along `axis`, dressed on both sides. */
export function pierced(axis: 'x' | 'z', at: number, pieces: readonly Pair[], o: WallLook): Part {
  const t = (o.thick ?? 0.8) / 2;
  const y = o.y ?? 0;
  const c = o.c ?? 'main';
  const dress: DressDef[] = [];
  const blocks: MapBlockDef[] = [];
  for (const [a, b] of pieces) {
    blocks.push(along(axis, a, b, y, y + o.h, at - t, at + t, o.material ?? 'arch_white'));
    blocks.push(
      along(axis, a, b, y + o.h, y + o.h + 0.1, at - t - 0.04, at + t + 0.04, 'arch_white', { tone: c, collidable: false, minimap: false })
    );
    for (const s of [-1, 1]) {
      const yaw = axis === 'x' ? (s > 0 ? 0 : Math.PI) : (s * Math.PI) / 2;
      const [x, z] = axis === 'x' ? [(a + b) / 2, at + s * t] : [at + s * t, (a + b) / 2];
      dress.push({ k: 'wall', x, y, z, yaw, w: b - a, h: o.h, c, every: o.every ?? 6 });
    }
  }
  return { blocks, dress };
}

/** Outer wall around ±x, ±z with lamps on the inside. */
export function rim(x: number, z: number, h: number): Part {
  const m = { minimap: false };
  return {
    blocks: [
      span(-x - 1, x + 1, 0, h, -z - 1, -z, 'arch_white', m),
      span(-x - 1, x + 1, 0, h, z, z + 1, 'arch_white', m),
      span(-x - 1, -x, 0, h, -z, z, 'arch_white', m),
      span(x, x + 1, 0, h, -z, z, 'arch_white', m),
    ],
    dress: [
      { k: 'wall', x: 0, y: 0, z: -z, yaw: 0, w: x * 2, h, c: 'main', every: 6.4, lamp: true },
      { k: 'wall', x: 0, y: 0, z, yaw: Math.PI, w: x * 2, h, c: 'main', every: 6.4, lamp: true },
      { k: 'wall', x: -x, y: 0, z: 0, yaw: Math.PI / 2, w: z * 2, h, c: 'main', every: 6.4, lamp: true },
      { k: 'wall', x, y: 0, z: 0, yaw: -Math.PI / 2, w: z * 2, h, c: 'main', every: 6.4, lamp: true },
    ],
  };
}

/** Free wall to run along. Arrows on both faces show that it is one. */
export function runWall(axis: 'x' | 'z', at: number, from: number, to: number, o: Partial<WallLook> = {}): Part {
  const h = o.h ?? 4.4;
  const y = o.y ?? 0;
  const thick = o.thick ?? 0.7;
  const t = thick / 2 + 0.005;
  const dress: DressDef[] = [];
  const n = Math.max(1, Math.round((to - from) / 9));
  for (let i = 0; i < n; i++) {
    const u = from + ((i + 0.5) / n) * (to - from);
    for (const s of [-1, 1])
      dress.push(
        axis === 'x'
          ? { k: 'chevrons', x: u, y: y + h * 0.52, z: at + s * t, yaw: s > 0 ? 0 : Math.PI, h: 1.5, c: o.c ?? 'main', n: 3 }
          : { k: 'chevrons', x: at + s * t, y: y + h * 0.52, z: u, yaw: (s * Math.PI) / 2, h: 1.5, c: o.c ?? 'main', n: 3 }
      );
  }
  const wall = pierced(axis, at, [[from, to]], { ...o, h, thick, every: 99 });
  return { blocks: wall.blocks, dress: [...wall.dress!, ...dress] };
}

/** Row of platforms with gaps to jump. `y` is the top. */
export function hops(
  axis: 'x' | 'z',
  at: number,
  wide: number,
  y: number,
  pieces: readonly Pair[],
  o: { foot?: number; material?: Material; tone?: Tone; paint?: Tone } = {}
): Part {
  const foot = o.foot ?? 0;
  return {
    blocks: pieces.flatMap(([a, b]) => [
      along(axis, a, b, foot, y, at - wide / 2, at + wide / 2, o.material ?? 'arch_white', {
        vaultable: true,
        trim: o.tone ?? 'main',
        tone: o.paint,
      }),
    ]),
  };
}

/** High start at the end of a map (`s` side) with a slope to slide down at full speed towards the middle. */
export function launch(
  s: -1 | 1,
  o: { x: number; back: number; foot: number; z: number; y: number; material?: Material; at?: number }
): Part {
  const [a, b] = [Math.min(s * o.x, s * o.back), Math.max(s * o.x, s * o.back)];
  const c = o.at ?? 0;
  const ramp: MapRampDef = {
    minX: Math.min(s * o.foot, s * o.x),
    maxX: Math.max(s * o.foot, s * o.x),
    minZ: c - o.z,
    maxZ: c + o.z,
    yStart: s < 0 ? o.y : 0,
    yEnd: s < 0 ? 0 : o.y,
    axis: 'x',
    material: o.material ?? 'charcoal',
  };
  return {
    blocks: [
      span(a, b, 0, o.y, c - o.z, c + o.z, 'floor_tile'),
      ...[-1, 1].map((k) =>
        span(a, b, o.y - 0.16, o.y + 0.02, c + k * o.z - 0.08, c + k * o.z + 0.08, 'arch_white', {
          tone: 'main',
          collidable: false,
          minimap: false,
        })
      ),
      // Cheeks close the slope at the sides
      ...[-1, 1].map((k) =>
        span(ramp.minX, ramp.maxX, 0, 0.5, c + (k > 0 ? o.z : -o.z - 0.3), c + (k > 0 ? o.z + 0.3 : -o.z), 'arch_white', {
          vaultable: true,
        })
      ),
    ],
    ramps: [ramp],
    dress: [
      { k: 'chevrons', x: s * (o.x + 1.6), y: o.y + 0.01, z: c, yaw: s < 0 ? 0 : Math.PI, h: 2.2, c: 'main', n: 3, floor: true },
      { k: 'stripes', x: s * (o.foot - 1.2), y: 0, z: c, yaw: (s * Math.PI) / 2, w: o.z * 2, h: 0.8, c: 'main', n: 12, floor: true },
    ],
  };
}
