import * as THREE from 'three';
import type { Paint } from '../../maps/Baker';
import { FIRST_BOW, placeOf, type Bow, type PartId, type Tip } from '../../weapons/BowDefs';
import { BRASS, BRIGHT, INK, METAL, type Gun, type Spec } from './Gun';
import { GRAPHITE, RUBBER } from './kit';
import { skin, turned, type Pt, type V3 } from './Mesher';

/**
 * Nocturne. Everything is the same above and below the arrow and left and right of it. Grip, limbs and head each have three
 * shapes that are told apart from a distance, all share the same points for hands and string.
 */
export const BOW = {
  /** Distance of the riser, and of the nock while the string rests. */
  riser: 0.19,
  nock: 0.02,
  /** How far a full draw goes back, and by how much the limbs give. */
  draw: 0.27,
  give: 0.3,
  /** Where a limb turns, and where the string hangs on it. */
  hinge: [0.125, 0.19] as [y: number, f: number],
  tip: [0.375, 0.02] as [y: number, f: number],
};
/** What each head shines like, in the hand and in the air. */
export const TIP_COLOR: Record<Tip, number> = { gust: 0xeaf4ff, toll: 0xffb84a, briar: 0xff2f55 };

const STONE: Paint = { c: 0xf1efe9, r: 0.34, m: 0.02 };
const CRIMSON: Paint = { c: 0xb3122f, r: 0.26, m: 0.2 };
const EMBER: Paint = { c: 0xe0193f, r: 0.4, glow: 0.8 };
const STRING: Paint = { c: 0xf7e6ea, r: 0.5, glow: 0.35 };
const both = [1, -1] as const;

/** Flat blade that follows a line in the side view. Points are distance, height, width and thickness. */
function blade(g: Gun, p: Paint, line: [f: number, y: number, w: number, t: number][], s: number, into = g.b, x = 0): void {
  const ring = line.map(([f, y, w, t], i): V3[] => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nf, ny] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    const at = (u: number, v: number): V3 => [x + u * w * 0.5, s * (y + ny * v * t * 0.5), -(f + nf * v * t * 0.5)];
    return [at(1, 0.35), at(0.72, 1), at(-0.72, 1), at(-1, 0.35), at(-1, -0.35), at(-0.72, -1), at(0.72, -1), at(1, -0.35)];
  });
  skin(into, p, ring, false);
}
/** Points on a curve through its corners. */
const curve = (pts: [number, number][], n: number): [number, number][] =>
  new THREE.SplineCurve(pts.map(([a, b]) => new THREE.Vector2(a, b))).getPoints(n).map((q) => [q.x, q.y]);
const hoop = (g: Gun, p: Paint, x: number, y: number, f: number, r: number, w: number, t: number, into = g.b): void =>
  turned(
    into,
    p,
    x,
    y,
    [
      [f - w / 2, r - t],
      [f - w / 2, r - t * 0.3],
      [f - w * 0.25, r],
      [f + w * 0.25, r],
      [f + w / 2, r - t * 0.3],
      [f + w / 2, r - t],
      [f - w / 2, r - t],
    ],
    g.fine ? 28 : 10,
    false
  );

function riser(g: Gun, kind: Bow['grip']): void {
  const R = BOW.riser;
  for (const s of both) {
    // Handle: slim where the hand closes, wide where the limb sits
    const secs: [number, number, number, number][] = [
      [0.03, R + 0.004, 0.034, 0.044],
      [0.042, R + 0.001, 0.029, 0.036],
      [0.066, R - 0.004, 0.028, 0.034],
      [0.092, R - 0.003, 0.03, 0.036],
      [0.112, R + 0.004, 0.036, 0.042],
      [0.137, R + 0.006, 0.038, 0.034],
    ];
    g.post(
      STONE,
      secs.map(([y, f, w, d]) => [y * s, f, w, d]),
      0.011,
      3
    );
    if (g.fine) for (let i = 0; i < 6; i++) g.box(RUBBER, 0, s * (0.049 + i * 0.0085), R - 0.021, 0.018, 0.0034, 0.004, { bevel: 0.001 });
    for (const x of both) g.box(CRIMSON, x * 0.0158, s * 0.082, R + 0.002, 0.002, 0.05, 0.007, { bevel: 0.0008 });
    g.box(BRASS, 0, s * 0.1215, R + 0.006, 0.041, 0.006, 0.043, { bevel: 0.002 });
  }
  // The arrow goes right through the middle, between two cheeks
  const cheek = (x: number): void =>
    g.sides(
      GRAPHITE,
      [
        [R - 0.02, -0.036, 0.004],
        [R + 0.02, -0.036, 0.004],
        [R + 0.034, 0, 0.01],
        [R + 0.02, 0.036, 0.004],
        [R - 0.02, 0.036, 0.004],
        [R - 0.03, 0, 0.01],
      ],
      x,
      0.005,
      {
        holes: [
          [
            [R - 0.01, -0.02, 0.004],
            [R + 0.012, -0.02, 0.004],
            [R + 0.021, 0, 0.006],
            [R + 0.012, 0.02, 0.004],
            [R - 0.01, 0.02, 0.004],
            [R - 0.017, 0, 0.006],
          ] as Pt[],
        ],
      }
    );
  if (kind === 'volley') {
    cheek(0.043);
    // Three lanes side by side
    for (const x of [-0.026, 0, 0.026]) {
      hoop(g, BRASS, x, 0, R + 0.016, 0.0128, 0.02, 0.003);
      hoop(g, EMBER, x, 0, R + 0.027, 0.0122, 0.003, 0.0032);
      if (g.fine) hoop(g, METAL, x, 0, R - 0.014, 0.0118, 0.01, 0.0026);
    }
    for (const s of both) g.box(STONE, 0, s * 0.026, R, 0.088, 0.018, 0.036, { bevel: 0.005 });
  } else if (kind === 'longdraw') {
    cheek(0.02);
    // Two rails to the front, held by rings
    for (const s of both) {
      g.tube(STONE, 0, s * 0.021, R - 0.01, R + 0.235, 0.0062, 14);
      g.tube(EMBER, 0, s * 0.021, R + 0.235, R + 0.243, 0.0045, 10);
      g.box(CRIMSON, 0, s * 0.03, R + 0.05, 0.012, 0.008, 0.1, { bevel: 0.002 });
    }
    for (const [i, f] of [R + 0.105, R + 0.165, R + 0.225].entries())
      hoop(g, i === 2 ? BRASS : METAL, 0, 0, f, 0.0305 - i * 0.0008, 0.011, 0.0055);
    for (const x of both) g.box(BRASS, x * 0.0205, 0, R + 0.004, 0.003, 0.014, 0.03, { bevel: 0.001 });
  } else {
    cheek(0.02);
    // A wheel around the arrow, it turns as fast as whoever carries it
    hoop(g, METAL, 0, 0, R + 0.03, 0.062, 0.016, 0.006);
    for (const s of both) g.box(STONE, 0, s * 0.052, R + 0.022, 0.022, 0.03, 0.026, { bevel: 0.004 });
    hoop(g, STONE, 0, 0, R + 0.03, 0.054, 0.02, 0.006, g.bolt);
    hoop(g, EMBER, 0, 0, R + 0.0415, 0.0525, 0.003, 0.003, g.bolt);
    hoop(g, BRASS, 0, 0, R + 0.03, 0.0165, 0.024, 0.0045, g.bolt);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const at = (r: number, f: number, k: number): V3 => [c * r - s * k, s * r + c * k, -f];
      skin(
        g.bolt,
        i % 2 ? CRIMSON : BRIGHT,
        [0.015, 0.03, 0.049].map((r) => [
          at(r, R + 0.021, -0.006 - r * 0.12),
          at(r, R + 0.0235, -0.006 - r * 0.12),
          at(r, R + 0.039, 0.006 + r * 0.12),
          at(r, R + 0.0365, 0.006 + r * 0.12),
        ]),
        false
      );
    }
  }
}

function limb(g: Gun, kind: Bow['limbs'], s: number): void {
  const into = s > 0 ? g.swing : g.pump;
  const [y0, f0] = [BOW.hinge[0], BOW.hinge[1]];
  const [y1, f1] = BOW.tip;
  if (kind === 'skip') {
    // Two rods with a spring between them, and a ball of rubber that wants to jump
    for (const x of both)
      blade(
        g,
        STONE,
        curve(
          [
            [f0 + 0.006, y0 + 0.004],
            [f0 + 0.03, y0 + 0.07],
            [f0 - 0.03, y1 - 0.09],
            [f1 + 0.03, y1 - 0.014],
          ],
          g.fine ? 14 : 5
        ).map(([f, y], i, l) => [f, y, 0.0085 - (i / l.length) * 0.003, 0.012 - (i / l.length) * 0.005]),
        s,
        into,
        x * 0.0125
      );
    const line = curve(
      [
        [f0 + 0.006, y0 + 0.014],
        [f0 + 0.03, y0 + 0.07],
        [f0 - 0.03, y1 - 0.09],
        [f1 + 0.05, y1 - 0.034],
      ],
      8
    );
    line.forEach(([f, y], i) => {
      g.turn(
        i % 2 ? EMBER : BRASS,
        0,
        s * y,
        [
          [f - 0.0045, 0.006],
          [f - 0.002, 0.0098 - i * 0.0004],
          [f + 0.002, 0.0098 - i * 0.0004],
          [f + 0.0045, 0.006],
        ],
        12,
        into
      );
    });
    into.geo(RUBBER, new THREE.SphereGeometry(0.0165, g.fine ? 20 : 8, g.fine ? 14 : 6), 0, s * (y1 - 0.004), -(f1 + 0.026));
    hoop(g, EMBER, 0, s * (y1 - 0.004), f1 + 0.026, 0.0174, 0.004, 0.003, into);
  } else if (kind === 'homecoming') {
    // A crescent that turns round on itself at its end
    const line = curve(
      [
        [f0 + 0.006, y0 + 0.004],
        [f0 + 0.018, y0 + 0.06],
        [f0 - 0.035, y0 + 0.15],
        [f1 + 0.052, y1 - 0.016],
        [f1 + 0.03, y1 + 0.022],
        [f1 + 0.072, y1 + 0.04],
        [f1 + 0.102, y1 + 0.014],
        [f1 + 0.088, y1 - 0.014],
      ],
      g.fine ? 34 : 9
    );
    const n = line.length - 1;
    blade(
      g,
      STONE,
      line.map(([f, y], i) => [f, y, 0.036 - (i / n) * 0.024, 0.0125 - (i / n) * 0.0055]),
      s,
      into
    );
    // Inlay on the belly, so it can be seen from behind
    blade(
      g,
      CRIMSON,
      line.slice(1, Math.floor(n * 0.62)).map(([f, y], i) => [f - 0.0052 + i * 0.0001, y, 0.015 - (i / n) * 0.008, 0.005]),
      s,
      into
    );
    into.geo(EMBER, new THREE.SphereGeometry(0.0062, 12, 8), 0, s * line[n][1], -line[n][0]);
    g.box(BRASS, 0, s * (y1 - 0.014), f1 + 0.036, 0.024, 0.012, 0.02, { bevel: 0.003, into });
  } else {
    // A wing: one long feather carries the string, two shorter ones spread in front of it
    const feather = (to: [number, number], bend: number, w: number, p: Paint, x = 0): void => {
      const from: [number, number] = [f0 + 0.008, y0 + 0.002];
      const mid: [number, number] = [(from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2];
      const line = curve([from, mid, to], g.fine ? 14 : 4);
      const n = line.length - 1;
      blade(
        g,
        p,
        line.map(([f, y], i) => {
          const k = i / n;
          return [f, y, w * (0.62 + Math.sin(Math.min(1, k * 1.25) * Math.PI) * 0.5) * (1 - k * k * 0.45), 0.0085 - k * 0.004];
        }),
        s,
        into,
        x
      );
      if (g.fine)
        blade(
          g,
          EMBER,
          line.slice(2, n - 1).map(([f, y]) => [f - 0.003, y, 0.0028, 0.004]),
          s,
          into,
          x
        );
    };
    feather([f1 + 0.022, y1], 0.034, 0.03, STONE);
    feather([f1 + 0.125, y1 - 0.045], 0.03, 0.024, CRIMSON);
    feather([f1 + 0.195, y1 - 0.115], 0.018, 0.02, STONE);
    g.box(BRASS, 0, s * (y1 - 0.008), f1 + 0.022, 0.02, 0.012, 0.016, { bevel: 0.003, into });
  }
  // Clamp at the root and the hook for the string, the same on all
  g.box(METAL, 0, s * (y0 + 0.012), f0 + 0.008, 0.043, 0.02, 0.026, { bevel: 0.004, into });
  for (const x of both) g.disc(BRASS, x, f0 + 0.008, s * (y0 + 0.012), 0.0225, 0.006, 12, into);
  g.box(INK, 0, s * y1, f1 + 0.01, 0.012, 0.008, 0.026, { bevel: 0.002, into });
}

/** The three feathers of a finished bow: a crimson fan at the root of each limb, wide enough to be seen from behind. */
function plumes(g: Gun, s: number): void {
  const [y0, f0] = [BOW.hinge[0] + 0.012, BOW.hinge[1] + 0.02];
  for (const x of both)
    for (let i = 0; i < 3; i++) {
      const a = 0.5 + i * 0.38;
      const l = 0.125 - i * 0.018;
      const n = g.fine ? 8 : 3;
      const line = (from: number, w: number, t: number): [number, number, number, number][] =>
        Array.from({ length: n + 1 }, (_, k) => {
          const u = from + (k / n) * (1 - from);
          return [f0 + Math.cos(a) * l * u + u * u * 0.02, y0 + Math.sin(a) * l * u, w * (0.35 + Math.sin(u * 2.7) * 0.75), t];
        });
      blade(g, i === 1 ? STONE : CRIMSON, line(0, 0.017, 0.004), s, g.b, x * (0.021 + i * 0.004));
      blade(g, EMBER, line(0.12, 0.0036, 0.0056), s, g.b, x * (0.021 + i * 0.004));
    }
  g.box(BRASS, 0, s * y0, f0 + 0.002, 0.052, 0.014, 0.016, { bevel: 0.004 });
}

/** Head of an arrow, its point `to` in front of `f`. */
function head(g: Gun, tip: Tip, x: number, f: number, k: number, into = g.mag): void {
  const glow: Paint = { c: TIP_COLOR[tip], r: 0.4, glow: 1.3 };
  if (tip === 'gust') {
    // Three open rings that get smaller towards the point
    for (const [i, r] of [0.0165, 0.012, 0.0075].entries())
      hoop(g, i === 1 ? glow : BRIGHT, x, 0, f + (0.012 + i * 0.016) * k, r * k, 0.0045 * k, 0.0032 * k, into);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
      const at = (r: number, d: number, w: number): V3 => [
        x + (Math.cos(a) * r - Math.sin(a) * w) * k,
        (Math.sin(a) * r + Math.cos(a) * w) * k,
        -(f + d * k),
      ];
      skin(
        into,
        BRIGHT,
        [
          [at(0.0145, 0.004, -0.001), at(0.0165, 0.004, 0), at(0.0145, 0.004, 0.001)],
          [at(0.0005, 0.06, -0.0006), at(0.0025, 0.06, 0), at(0.0005, 0.06, 0.0006)],
        ],
        false
      );
    }
    return;
  }
  if (tip === 'toll') {
    // A little bell, mouth to the front
    turned(
      into,
      BRASS,
      x,
      0,
      [
        [f, 0.005 * k],
        [f + 0.004 * k, 0.0095 * k],
        [f + 0.014 * k, 0.0125 * k],
        [f + 0.032 * k, 0.0145 * k],
        [f + 0.042 * k, 0.0195 * k],
        [f + 0.045 * k, 0.0195 * k],
        [f + 0.043 * k, 0.0165 * k],
        [f + 0.03 * k, 0.011 * k],
        [f + 0.03 * k, 0],
      ],
      g.fine ? 24 : 8
    );
    hoop(g, glow, x, 0, f + 0.036 * k, 0.0172 * k, 0.0032 * k, 0.003 * k, into);
    turned(
      into,
      glow,
      x,
      0,
      [
        [f + 0.03 * k, 0.0035 * k],
        [f + 0.05 * k, 0.0055 * k],
        [f + 0.066 * k, 0.0004],
      ],
      12
    );
    return;
  }
  // A thorn with four hooks that point back
  turned(
    into,
    METAL,
    x,
    0,
    [
      [f, 0.0045 * k],
      [f + 0.012 * k, 0.0085 * k],
      [f + 0.07 * k, 0.0003],
    ],
    6
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const at = (r: number, d: number, w: number): V3 => [
      x + (Math.cos(a) * r - Math.sin(a) * w) * k,
      (Math.sin(a) * r + Math.cos(a) * w) * k,
      -(f + d * k),
    ];
    skin(
      into,
      glow,
      [
        [at(0.004, 0.03, -0.0024), at(0.0078, 0.024, 0), at(0.004, 0.03, 0.0024), at(0.003, 0.044, 0)],
        [at(0.013, 0.012, -0.0014), at(0.0152, 0.0085, 0), at(0.013, 0.012, 0.0014), at(0.0125, 0.018, 0)],
        [at(0.0195, -0.009, -0.0003), at(0.0197, -0.0095, 0), at(0.0195, -0.009, 0.0003), at(0.0193, -0.0085, 0)],
      ],
      false
    );
  }
}
/** One arrow from the nock at `f` to the front. Returns where its head begins. */
export function arrow(g: Gun, tip: Tip, x: number, f: number, long: number, k: number, into = g.mag): number {
  const end = f + long;
  g.tube(STONE, x, 0, f + 0.012, end, 0.0036 * k, 10, into);
  g.tube(EMBER, x, 0, f + 0.0935, f + 0.0985, 0.0042 * k, 10, into);
  g.tube(INK, x, 0, f - 0.004, f + 0.014, 0.0046 * k, 10, into);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const at = (r: number, d: number, w: number): V3 => [
      x + (Math.cos(a) * r - Math.sin(a) * w) * k,
      (Math.sin(a) * r + Math.cos(a) * w) * k,
      -(f + d),
    ];
    skin(
      into,
      i ? STONE : CRIMSON,
      [0.0004, -0.0004].map((w) => [at(0.003, 0.02, w), at(0.0165, 0.014, w), at(0.0165, 0.034, w), at(0.003, 0.085, w)]),
      false
    );
  }
  head(g, tip, x, end, k, into);
  return end;
}

export function nocturne(g: Gun): Spec {
  const bow = g.bow ?? FIRST_BOW;
  const R = BOW.riser;
  riser(g, bow.grip);
  for (const s of both) limb(g, bow.limbs, s);
  if (bow.full) for (const s of both) plumes(g, s);
  const long = bow.grip === 'longdraw' ? 0.6 : 0.5;
  if (bow.grip === 'volley') for (const x of [-0.026, 0, 0.026]) arrow(g, bow.tip, x, BOW.nock, x ? long - 0.03 : long, 0.72);
  else arrow(g, bow.tip, 0, BOW.nock, long, bow.grip === 'longdraw' ? 1.35 : 1.05);
  if (g.fine)
    // One metre each, the hands stretch them
    for (const b of g.string)
      turned(
        b,
        STRING,
        0,
        0,
        [
          [0, 0.0013],
          [1, 0.0013],
        ],
        6,
        false
      );
  else for (const s of both) g.box(STRING, 0, s * BOW.tip[0] * 0.5, BOW.nock, 0.0036, BOW.tip[0], 0.0036, { bevel: 0 });
  return {
    kind: 'bow',
    bore: 0,
    top: 0.05,
    rail: null,
    barrel: [R, BOW.nock + long + 0.05, 0.004],
    grip: [BOW.nock, 0.024, 0],
    fore: [R - 0.003, -0.024, 0.028, 0.036],
    mag: [BOW.nock, 0],
    sight: R,
    iron: [R, R, 0],
    eject: [0, 0, R],
    throw: 0,
    hinge: BOW.hinge,
    crown: false,
  };
}

/** One part alone, around its own middle, to lie in front of an owl or to hang on the stand. */
export function drawPart(g: Gun, part: PartId): void {
  const place = placeOf(part);
  if (place === 'grip') riser(g, part as Bow['grip']);
  else if (place === 'limbs') for (const s of both) limb(g, part as Bow['limbs'], s);
  else arrow(g, part as Tip, 0, BOW.nock, 0.5, 1.5);
}
