import { dot, line, ring, shape, type P2, type Sheet } from './GunArt';

/**
 * Eight skins that fit every gun and every knife. Besides the colours they paint two more sheets in the same place:
 * `m` says what the surface is made of (red metal, green roughness, blue height), `l` where it lives (green) and gives every
 * line or cell a number of its own (blue).
 */
export interface Series extends Sheet {
  m: CanvasRenderingContext2D;
  l: CanvasRenderingContext2D;
}
const n8 = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
/** Metal, roughness, height. The middle height is 0.5. */
const mat = (metal: number, rough: number, height = 0.5): string => `rgb(${n8(metal)} ${n8(rough)} ${n8(height)})`;
const live = (glow: number, vary = 0): string => `rgb(0 ${n8(glow)} ${n8(vary)})`;
type Ink = [color: string, matter: string, life?: string];

function ground(s: Series, stops: string[], matter: string, lives = live(0), up = false): void {
  const g = up ? s.c.createLinearGradient(0, 0, 0, s.h) : s.c.createLinearGradient(0, 0, s.w, s.h * 0.3);
  stops.forEach((v, i) => g.addColorStop(i / Math.max(1, stops.length - 1), v));
  for (const [c, f] of [
    [s.c, g],
    [s.m, matter],
    [s.l, lives],
  ] as const) {
    c.fillStyle = f;
    c.fillRect(-1, -1, s.w + 2, s.h + 2);
  }
}
const each = (s: Series, [color, matter, lives = live(0)]: Ink, f: (c: CanvasRenderingContext2D, ink: string) => void): void => {
  f(s.c, color);
  f(s.m, matter);
  f(s.l, lives);
};
const area = (s: Series, pts: P2[], ink: Ink): void => each(s, ink, (c, v) => shape(c, pts, v));
const path = (s: Series, pts: P2[], width: number, ink: Ink): void => each(s, ink, (c, v) => line(c, pts, v, width, 'butt'));
const spot = (s: Series, x: number, y: number, r: number, ink: Ink): void => each(s, ink, (c, v) => dot(c, x, y, r, v));
const circle = (s: Series, x: number, y: number, r: number, w: number, ink: Ink): void => each(s, ink, (c, v) => ring(c, x, y, r, v, w));
/** Carbon cloth, 2 mm twill. */
function twill(s: Series, x0: number, x1: number): void {
  for (let j = 0, y = 0; y < s.h; j++, y += 2)
    for (let i = 0, x = x0; x < x1; i++, x += 2) {
      s.c.fillStyle = (i + j) % 4 < 2 ? 'rgb(255 255 255 / .06)' : 'rgb(0 0 0 / .3)';
      s.c.fillRect(x, y, 2, 2);
    }
}

/** The map of a night network: bundles of lines that only turn by 45 degrees. */
function route(s: Series): void {
  const { r } = s;
  ground(s, ['#101a33', '#0a1122', '#16244a'], mat(0.9, 0.36));
  const bundle = (y0: number, turns: [number, number][], n: number, first: number): void => {
    for (let k = 0; k < n; k++) {
      const bright = k === first;
      const off = (k - (n - 1) / 2) * 4.4;
      let y = y0 + off;
      const pts: P2[] = [[-4, y]];
      for (const [x, d] of turns) {
        // Parallel lines meet the bend one after the other
        const at = x * s.w - off * 0.414 * Math.sign(d);
        pts.push([at, y]);
        y += d;
        pts.push([at + Math.abs(d), y]);
      }
      pts.push([s.w + 4, y]);
      const vary = r.next();
      path(s, pts, bright ? 3.1 : 2.3, ['#050912', mat(0.4, 0.5, 0.15)]);
      path(s, pts, bright ? 1.7 : 1, [bright ? '#2ff0cf' : '#6f83ad', mat(0.7, 0.3, 0.35), live(bright ? 1 : 0.1, vary)]);
      const stops = pts.filter((_, i) => i && i < pts.length - 1 && i % 2 === 0);
      if (bright)
        for (const [x, q] of stops) {
          spot(s, x + 7, q, 3.4, ['#050912', mat(0.4, 0.5, 0.2)]);
          spot(s, x + 7, q, 2.5, ['#f3f7ff', mat(0.2, 0.3, 0.7)]);
        }
    }
  };
  const m = s.y;
  bundle(m - 20, [[0.14, 10], [0.46, -12], [0.74, 11]], 3, 1); // prettier-ignore
  bundle(m + 6, [[0.24, -9], [0.4, 16], [0.62, -15], [0.85, 8]], 4, 2); // prettier-ignore
  bundle(m + 44, [[0.12, 14], [0.36, -13], [0.56, 12]], 3, 0); // prettier-ignore
  bundle(m + 88, [[0.2, -12], [0.42, 12], [0.6, -10]], 3, 1); // prettier-ignore
}
/** Bright metal poured over a dark gun, held by a loud edge. The metal itself comes from the shader. */
function melt(s: Series): void {
  const { r } = s;
  ground(s, ['#15181d', '#1d2127'], mat(0.1, 0.42));
  twill(s, 0, s.w);
  const m = s.y;
  const edge: P2[] = [];
  for (let x = -6; x < s.w + 14;) {
    const w = r.range(20, 36);
    const deep = m + r.range(8, 20) + (r.chance(0.4) ? r.range(20, 62) : 0);
    const neck = m - r.range(2, 10);
    edge.push([x, neck], [x + w * 0.16, deep - 4], [x + w * 0.4, deep], [x + w * 0.64, deep - 4], [x + w * 0.8, neck]);
    x += w;
  }
  const pour = (grow: number, ink: Ink): void =>
    each(s, ink, (c, v) => {
      c.beginPath();
      c.moveTo(-10, -10);
      c.lineTo(-10, edge[0][1]);
      for (let i = 0; i < edge.length - 1; i++) {
        const [a, b] = [edge[i], edge[i + 1]];
        c.quadraticCurveTo(a[0], a[1] + grow, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + grow);
      }
      c.lineTo(s.w + 10, m);
      c.lineTo(s.w + 10, -10);
      c.closePath();
      c.fillStyle = v;
      c.fill();
    });
  pour(3.2, ['#ff4b1f', mat(0, 0.3, 0.35)]);
  pour(0, ['#c9d2dc', mat(1, 0.14, 0.85), live(1)]);
}
/** White ceramic and a row of arrows that gets denser towards the muzzle. */
function pulse(s: Series): void {
  ground(s, ['#dfe3e4', '#f6f7f5', '#eceeed'], mat(0, 0.2));
  const m = s.y;
  const H = s.h * 1.2;
  const arrow = (x: number, w: number, ink: Ink, k = 0.55): void =>
    area(
      s,
      [
        [x - H * k, m - 6 - H],
        [x, m - 6],
        [x - H * k, m - 6 + H],
        [x - H * k + w, m - 6 + H],
        [x + w, m - 6],
        [x - H * k + w, m - 6 - H],
      ],
      ink
    );
  const black: Ink = ['#14171b', mat(0.15, 0.44, 0.4)];
  // The block behind the hand, then lanes and arrows
  arrow(s.w * 0.02, s.w * 0.13, black);
  arrow(s.w * 0.165, 2.2, ['#ff5a1f', mat(0, 0.3), live(1)]);
  const from = s.w * 0.4;
  const n = 11;
  for (let i = 0, x = from; i < n; i++) {
    const gap = (s.w * 1.02 - from) / n;
    const w = 3 + (gap - 5) * (0.18 + 0.7 * (i / n));
    arrow(x, w + 3, black);
    arrow(x + w * 0.5, 2.6, ['#ff5a1f', mat(0, 0.3, 0.2), live(1)]);
    x += gap;
  }
  for (let i = 0; i < 3; i++)
    path(s, [[s.w * 0.17, m + 14 + i * 4], [s.w * 0.4 - 10 + i * 4, m + 14 + i * 4]], 1, ['#b9c0c4', mat(0.9, 0.3, 0.25)]); // prettier-ignore
}
/** Cut facets under a pearl coat, the seams are dark metal. */
function pearl(s: Series): void {
  const { r } = s;
  ground(s, ['#3a2f66', '#1d5a66'], mat(0.55, 0.2), live(1));
  const G = 38;
  const [nx, ny] = [Math.ceil(s.w / G) + 2, Math.ceil(s.h / (G * 0.8)) + 2];
  const at = Array.from({ length: ny }, (_, j) =>
    Array.from({ length: nx }, (_, i): P2 => [
      (i - 0.5 + (j % 2) * 0.5 + r.range(-0.24, 0.24)) * G,
      (j - 0.5 + r.range(-0.24, 0.24)) * G * 0.8,
    ])
  );
  for (let j = 0; j + 1 < ny; j++)
    for (let i = 0; i + 1 < nx; i++) {
      const [a, b, c, d] = [at[j][i], at[j][i + 1], at[j + 1][i], at[j + 1][i + 1]];
      for (const tri of j % 2
        ? [
            [a, b, d],
            [a, d, c],
          ]
        : [
            [a, b, c],
            [b, d, c],
          ]) {
        // prettier-ignore
        area(s, tri, ['#46407a', mat(r.range(0.4, 0.75), r.range(0.12, 0.24), r.range(0.35, 0.65)), live(1, r.next())]);
        for (const [c2, v] of [
          [s.c, '#1a1c2c'],
          [s.m, mat(0.9, 0.3, 0.2)],
          [s.l, live(0)],
        ] as const)
          line(c2, [...tri, tri[0]], v, 0.7);
      }
    }
}
/** Night sky with the great circles of long flights in gold. */
function dust(s: Series): void {
  const { r } = s;
  ground(s, ['#0b0a2a', '#241259', '#0d1c4d', '#08081c'], mat(0.25, 0.16), live(1));
  const m = s.y;
  const gold: Ink = ['#f2c877', mat(1, 0.26, 0.7)];
  const towns: P2[] = Array.from({ length: 7 }, (_, i) => [((i + r.range(0.25, 0.75)) / 7) * s.w, m + r.range(-16, 34)]);
  const flight = (a: P2, b: P2, high: number, w: number): void => {
    const pts = Array.from({ length: 25 }, (_, i): P2 => {
      const k = i / 24;
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * high];
    });
    path(s, pts, w, gold);
  };
  towns.forEach((a, i) => {
    if (towns[i + 1]) flight(a, towns[i + 1], r.range(10, 22), 0.9);
    if (towns[i + 2]) flight(a, towns[i + 2], -r.range(16, 40), 0.55);
  });
  for (const [x, y] of towns) {
    circle(s, x, y, 3.2, 0.8, gold);
    spot(s, x, y, 1.3, gold);
  }
}
/** Dark glass triangles in a metal frame. */
function cells(s: Series): void {
  const { r } = s;
  ground(s, ['#4a5058', '#2e3339'], mat(0.9, 0.34, 0.65));
  const G = 17;
  const H = G * 0.866;
  for (let j = -1; j * H < s.h; j++)
    for (let i = -1; i * G * 0.5 < s.w; i++) {
      const up = (i + j) % 2 === 0;
      const x = i * G * 0.5;
      const y = j * H;
      const mid: P2 = [x + G / 2, y + (up ? H * 0.667 : H * 0.333)];
      const tri: P2[] = up
        ? [[x, y + H], [x + G, y + H], [x + G / 2, y]] // prettier-ignore
        : [[x, y], [x + G, y], [x + G / 2, y + H]]; // prettier-ignore
      const shrink = (k: number): P2[] => tri.map(([u, v]) => [mid[0] + (u - mid[0]) * k, mid[1] + (v - mid[1]) * k]);
      const deep = r.chance(0.12);
      area(s, shrink(0.84), ['#0b0d10', mat(0, 0.24, 0.2)]);
      area(s, shrink(0.7), [deep ? '#3b4a10' : '#171b1f', mat(0, 0.16, 0.3), live(1, r.next())]);
    }
}
/** Titanium that got hot at the chamber: rings of heat colour, turned on a lathe. */
function heat(s: Series): void {
  const warm = ['#6f747b', '#8f8878', '#c49a4e', '#b0623f', '#8a3b7a', '#4a43b8', '#2f7fd0', '#58b6cc', '#8fa3ab', '#6f747b'];
  const at: P2 = [s.x + 26, s.y - 6];
  const far = Math.hypot(Math.max(at[0], s.w - at[0]), s.h);
  ground(s, ['#6f747b'], mat(1, 0.27));
  const g = s.c.createRadialGradient(at[0], at[1], 4, at[0], at[1], Math.min(far, s.w * 0.74));
  warm.forEach((v, i) => g.addColorStop(i / (warm.length - 1), v));
  s.c.fillStyle = g;
  s.c.fillRect(0, 0, s.w, s.h);
  for (let q = 9, i = 0; q < far; q += i % 5 === 4 ? 6.4 : 2.6, i++) {
    ring(s.c, at[0], at[1], q, i % 5 ? 'rgb(0 0 0 / .13)' : 'rgb(255 255 255 / .3)', i % 5 ? 0.6 : 0.9);
    ring(s.m, at[0], at[1], q, mat(1, i % 5 ? 0.36 : 0.18, i % 5 ? 0.4 : 0.15), 0.8);
  }
  circle(s, at[0], at[1], 7, 1.4, ['#f1f4f6', mat(1, 0.16, 0.8)]);
}
/** Lanes of a banked track: pearl, two lacquers, carbon in between, gold on every edge. */
function bank(s: Series): void {
  ground(s, ['#efe9db', '#fbf8f0', '#e9e2d2'], mat(0.12, 0.2));
  const at: P2 = [s.x + s.w * 0.1, s.y - s.w * 0.62];
  const near = s.w * 0.62;
  const lane = (from: number, to: number, ink: Ink): void => circle(s, at[0], at[1], near + (from + to) / 2, to - from, ink);
  const gold: Ink = ['#d9ab52', mat(1, 0.24, 0.72)];
  const cobalt: Ink = ['#1d45d8', mat(0.45, 0.18)];
  const flare: Ink = ['#ff4b1f', mat(0.1, 0.18)];
  const carbon: Ink = ['#1a1d22', mat(0.2, 0.4, 0.42)];
  lane(-near * 0.5, -34, carbon);
  lane(-30, -25, flare);
  lane(-4, 13, cobalt);
  lane(15, 18.5, flare);
  lane(48, 300, cobalt);
  lane(41, 46, carbon);
  for (const q of [-34, -4, 14, 48, 74, 79]) lane(q - 0.6, q + 0.6, gold);
  // The second bend comes from below and crosses at the shoulder
  const low: P2 = [s.w * 0.02, s.y + s.w * 0.36];
  circle(s, low[0], low[1], s.w * 0.36, 15, flare);
  for (const k of [-7.5, 7.5]) circle(s, low[0], low[1], s.w * 0.36 + k, 1.2, gold);
}

export const SERIES_PAINTERS = { route, melt, pulse, pearl, dust, cells, heat, bank };
