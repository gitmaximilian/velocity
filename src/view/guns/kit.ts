import type { Paint } from '../../maps/Baker';
import { BRASS, INK, METAL, POLY, STEEL, type Gun } from './Gun';
import type { Pt } from './Mesher';

/** Parts shared by the three makers: Halden (white, cut), Orsa (steel and wood), Nox (black, round). */

/** The loud colour on everything Halden builds. */
export const SIGNAL: Paint = { c: 0xff4b1f, r: 0.45 };
export const BLUED: Paint = { c: 0x353c45, r: 0.34, m: 0.72 };
export const GRAPHITE: Paint = { c: 0x272c32, r: 0.55 };
export const RUBBER: Paint = { c: 0x1b1f24, r: 0.92 };
export const NIGHT: Paint = { c: 0x1e2227, r: 0.5, m: 0.15 };

/** Points moved along the gun. */
export const shift = (pts: Pt[], f: number, y: number): Pt[] => pts.map(([a, b, r]) => [a + f, b + y, r] as Pt);

/** Hand-shaped grip: beavertail, palm swell, finger shelf, textured panels with a border. Returns its place for the hand. */
export function ergo(
  g: Gun,
  f: number,
  y: number,
  lean = 0.32,
  p: Paint = POLY,
  len = 0.106,
  panel: Paint = RUBBER,
  w = 0.031
): [number, number, number] {
  const k = Math.tan(lean);
  const at = (d: number, off: number, r?: number): Pt => [f - d * k + off, y - d, r];
  g.prof(
    p,
    [
      at(-0.006, 0.026, 0.002),
      at(0.012, 0.0255, 0.008),
      at(0.03, 0.0225, 0.012),
      at(0.05, 0.027, 0.014),
      at(0.074, 0.0235, 0.012),
      at(len - 0.004, 0.0275, 0.006),
      at(len + 0.004, -0.0235, 0.007),
      at(0.07, -0.0275, 0.03),
      at(0.036, -0.023, 0.03),
      at(0.014, -0.0275, 0.012),
      at(-0.002, -0.041, 0.006),
      at(-0.008, -0.036, 0.003),
    ],
    w,
    { bevel: w * 0.34, steps: 4 }
  );
  g.box(INK, 0, y - len - 0.0015, f - len * k + 0.0015, w * 0.72, 0.006, 0.041, { rx: 0.14, bevel: 0.002 });
  if (g.fine) {
    g.sides(
      panel,
      [
        at(0.024, 0.013, 0.005),
        at(0.05, 0.0165, 0.006),
        at(len - 0.014, 0.0165, 0.005),
        at(len - 0.012, -0.015, 0.005),
        at(0.05, -0.0165, 0.006),
        at(0.022, -0.0135, 0.005),
      ],
      w / 2 + 0.0011,
      0.003,
      { bevel: 0.0008 }
    );
    // Rows of small studs under the fingers
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 4; j++) {
        const d = 0.031 + i * 0.0074;
        if (d > len - 0.02) break;
        const c = f - d * k + (j - 1.5) * 0.0068 + (i % 2 ? 0.0017 : -0.0017);
        for (const s of [-1, 1]) g.box(panel, s * (w / 2 + 0.0012), y - d, c, 0.0016, 0.0034, 0.0034, { rx: Math.PI / 4, bevel: 0.0007 });
      }
  }
  return [f, y, lean];
}

/** Raised cover on both sides with a screw in each corner. */
export function cover(g: Gun, p: Paint, pts: Pt[], x: number, up = 0.0014, screws: [number, number][] = []): void {
  g.sides(p, pts, x + up, up + 0.001, { bevel: Math.min(0.0009, up * 0.7) });
  for (const [f, y] of screws) g.pin(f, y, x + up, 0.0024, STEEL);
}

/** Thin painted band on both sides. */
export function band(g: Gun, p: Paint, pts: Pt[], x: number): void {
  g.sides(p, pts, x + 0.0005, 0.0012, { bevel: 0 });
}

/** Moulded magazine: straight ribs, a window with the rounds behind it, a rubber foot. */
export function polyMag(
  g: Gun,
  f: number,
  y: number,
  len: number,
  depth: number,
  curve: number,
  w: number,
  o: { p?: Paint; foot?: Paint; lean?: number; window?: boolean } = {}
): void {
  const p = o.p ?? GRAPHITE;
  const lean = o.lean ?? 0;
  const mid = (t: number) => f + curve * t * t + lean * t * len;
  const strip = (a: number, b: number, t0: number, t1: number, r = 0.002): Pt[] => {
    const front: Pt[] = [];
    const back: Pt[] = [];
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const t = t0 + ((t1 - t0) * i) / n;
      const tilt = curve * t * 0.3;
      front.push([mid(t) + b, y - t * len + tilt * (b / depth) * 2, i === 0 || i === n ? r : 0]);
      back.unshift([mid(t) + a, y - t * len + tilt * (a / depth) * 2, i === 0 || i === n ? r : 0]);
    }
    return [...front, ...back];
  };
  const h = depth / 2;
  g.prof(p, strip(-h, h, 0, 1), w - 0.003, { bevel: 0.004, steps: 2, into: g.mag });
  // Two raised fields leave a groove between them
  const x = w / 2 + 0.0006;
  if (g.fine) {
    g.sides(p, strip(-h + 0.004, -h * 0.34, 0.2, 0.9), x, 0.003, { bevel: 0.0012, into: g.mag });
    g.sides(p, strip(h * 0.3, h - 0.004, 0.2, 0.9), x, 0.003, { bevel: 0.0012, into: g.mag });
    for (let i = 0; i < 5; i++) {
      const t = 0.32 + i * 0.12;
      for (const [a, b] of [
        [-h + 0.0065, -h * 0.44],
        [h * 0.4, h - 0.0065],
      ])
        g.sides(INK, strip(a, b, t, t + 0.026, 0.001), x + 0.0003, 0.001, { bevel: 0, into: g.mag });
    }
    if (o.window !== false)
      for (let i = 0; i < 7; i++) {
        const t = 0.26 + i * 0.09;
        for (const s of [-1, 1])
          g.box(BRASS, s * (w / 2 - 0.0012), y - t * len, mid(t), 0.0022, 0.0052, h * 0.5, {
            rx: curve * 2.2 * t,
            bevel: 0.0008,
            into: g.mag,
          });
      }
  }
  const turn = Math.atan((curve * 2) / len) * 0.62 + lean * 0.8;
  g.box(o.foot ?? RUBBER, 0, y - len - 0.004, mid(1) + 0.001, w + 0.006, 0.015, depth + 0.008, { rx: turn, bevel: 0.004, into: g.mag });
  if (g.fine) g.box(p, 0, y - len + 0.0055, mid(1), w + 0.003, 0.004, depth + 0.004, { rx: turn, bevel: 0.001, into: g.mag });
  topRound(g, f, y, depth);
}

/** The round waiting on top of a magazine. */
export function topRound(g: Gun, f: number, y: number, depth: number, r = 0.0052): void {
  g.turn(
    BRASS,
    0,
    y + 0.004,
    [
      [f - depth * 0.42, r],
      [f + depth * 0.1, r],
      [f + depth * 0.18, r * 0.66],
    ],
    8,
    g.mag
  );
  g.turn(
    { c: 0xb87345, r: 0.3, m: 0.85 },
    0,
    y + 0.004,
    [
      [f + depth * 0.18, r * 0.62],
      [f + depth * 0.3, r * 0.5],
      [f + depth * 0.42, r * 0.14],
    ],
    8,
    g.mag
  );
}

/** Stamped steel magazine with a deep curve: long pressed ribs, a spine on both edges, a flat floor plate. */
export function steelMag(g: Gun, f: number, y: number, len: number, depth: number, curve: number, w: number, p: Paint = BLUED): void {
  const mid = (t: number) => f + curve * t * t;
  const tiltAt = (t: number) => Math.atan((curve * 2 * t) / len);
  const line = (a: number, b: number, t0: number, t1: number): Pt[] => {
    const front: Pt[] = [];
    const back: Pt[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = t0 + ((t1 - t0) * i) / 9;
      const q = tiltAt(t);
      const at = (d: number): Pt => [mid(t) + d * Math.cos(q), y - t * len + d * Math.sin(q)];
      front.push(at(b));
      back.unshift(at(a));
    }
    return [...front, ...back];
  };
  const h = depth / 2;
  g.prof(p, line(-h, h, 0, 1), w, { bevel: 0.0035, steps: 2, into: g.mag });
  g.prof(p, line(-h - 0.0022, -h + 0.004, 0.1, 1), w * 0.5, { bevel: 0.0015, into: g.mag });
  g.prof(p, line(h - 0.004, h + 0.0022, 0.16, 1), w * 0.5, { bevel: 0.0015, into: g.mag });
  if (g.fine)
    for (const [a, b, t0] of [
      [-h * 0.72, -h * 0.4, 0.22],
      [-h * 0.12, h * 0.2, 0.3],
      [h * 0.46, h * 0.76, 0.38],
    ])
      g.sides(p, line(a, b, t0, 0.92), w / 2 + 0.0016, 0.003, { bevel: 0.0014, into: g.mag });
  const q = tiltAt(1);
  g.box(METAL, 0, y - len - 0.002, mid(1), w + 0.005, 0.006, depth + 0.006, { rx: q, bevel: 0.0016, into: g.mag });
  topRound(g, f, y, depth, 0.0058);
}

/** Shell around a barrel, eight sides, with rounded windows that show the inside. */
export function shroud(
  g: Gun,
  p: Paint,
  f0: number,
  f1: number,
  y0: number,
  y1: number,
  w: number,
  o: { windows?: number; slant?: number; nose?: number; row?: number; roof?: boolean } = {}
): void {
  const h = y1 - y0;
  const c = h * 0.27;
  const nose = o.nose ?? 0.014;
  const slant = o.slant ?? 0.007;
  const n = o.windows ?? 3;
  const m = (y0 + y1) / 2;
  const wh = o.row ?? h * 0.23;
  const from = f0 + 0.016;
  const step = (f1 - f0 - 0.026 - nose * 0.6) / Math.max(1, n);
  const holes = Array.from({ length: n }, (_, i): Pt[] => {
    const a = from + step * i;
    const b = a + step - 0.012;
    return [
      [a - slant / 2, m - wh / 2, wh * 0.45],
      [b - slant / 2, m - wh / 2, wh * 0.45],
      [b + slant / 2, m + wh / 2, wh * 0.45],
      [a + slant / 2, m + wh / 2, wh * 0.45],
    ];
  });
  g.sides(
    p,
    [
      [f0, y0 + c],
      [f0, y1 - c],
      [f1, y1 - c, 0.002],
      [f1 - nose, y0 + c, 0.002],
    ],
    w / 2,
    0.0042,
    { holes, bevel: 0.0016 }
  );
  const lid = (s: 1 | -1, a: number, b: number, e: number): void => {
    const o0 = s > 0 ? y1 : y0;
    const o1 = s > 0 ? y1 - c : y0 + c;
    g.slab(
      p,
      [
        [-w / 2, o1],
        [-w / 2 + c * 0.92, o0],
        [w / 2 - c * 0.92, o0],
        [w / 2, o1],
        [w / 2 - 0.0046, o1],
        [w / 2 - c * 0.92 - 0.002, o0 - s * 0.0046],
        [-w / 2 + c * 0.92 + 0.002, o0 - s * 0.0046],
        [-w / 2 + 0.0046, o1],
      ],
      a,
      b - e,
      { bevel: 0.0012 }
    );
  };
  if (o.roof !== false) lid(1, f0, f1, 0);
  lid(-1, f0, f1, nose);
}

/** Bow around the trigger, open or squared. */
export function bow(g: Gun, f: number, y: number, l = 0.066, p: Paint = POLY, w = 0.012, h = 0.036): void {
  g.guardBow(f, y, l, h, p, w);
}

/** Muzzle device with side ports, sits on the end of the barrel as part of the gun. */
export function brake(g: Gun, y: number, f0: number, l: number, r: number, p: Paint = METAL, ports = 3): void {
  g.turn(p, 0, y, [
    [f0, r * 0.72],
    [f0 + 0.004, r],
    [f0 + l - 0.003, r],
    [f0 + l, r * 0.86],
    [f0 + l, r * 0.45],
    [f0 + l - 0.02, r * 0.45],
    [f0 + l - 0.02, 0],
  ]);
  if (!g.fine) return;
  const s = (l - 0.014) / ports;
  for (let i = 0; i < ports; i++)
    for (const x of [-1, 1])
      g.box(INK, x * r * 0.93, y, f0 + 0.009 + s * (i + 0.5), r * 0.24, r * 0.95, s * 0.55, { rx: -0.25, bevel: 0.0006 });
}

/** Folding front and rear sights are attachments; this is the block the gas goes through. */
export function gasBlock(g: Gun, y: number, f: number, r: number, h: number, p: Paint = METAL): void {
  g.prof(
    p,
    [
      [f - 0.014, y - r * 1.5, 0.003],
      [f - 0.014, y + h * 0.5, 0.003],
      [f - 0.008, y + h, 0.003],
      [f + 0.008, y + h, 0.003],
      [f + 0.014, y + h * 0.5, 0.003],
      [f + 0.014, y - r * 1.5, 0.003],
    ],
    r * 2.5,
    { bevel: 0.002 }
  );
}
