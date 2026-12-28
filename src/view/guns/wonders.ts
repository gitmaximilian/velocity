import * as THREE from 'three';
import type { Paint } from '../../maps/Baker';
import { BRASS, BRIGHT, INK, METAL, type Gun, type Spec } from './Gun';
import { band, BLUED, bow, cover, ergo, GRAPHITE, RUBBER } from './kit';
import { turned, type Pt } from './Mesher';

/**
 * The five guns of the box. Bigger than anything from the makers, each with a material of its own, and the moving part that
 * does the work is always open to see. Left and right are the same on every one of them.
 */

const PORCELAIN: Paint = { c: 0xf3f4f1, r: 0.16, m: 0.04 };
const COPPER: Paint = { c: 0xc8743c, r: 0.24, m: 0.92 };
const CHROME: Paint = { c: 0xdfe4e8, r: 0.1, m: 1 };
const shine = (c: number, glow: number): Paint => ({ c, r: 0.3, glow });

/** Outline of a ball for `turn`. */
const ball = (f: number, r: number, n = 12): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    return [f - Math.cos(a) * r, Math.sin(a) * r];
  });
/** Ring around the bore with a round edge, open in the middle. */
const hoop = (g: Gun, p: Paint, y: number, f: number, r: number, w: number, t: number, seg = 32, into = g.b): void =>
  turned(
    into,
    p,
    0,
    y,
    [
      [f - w / 2, r - t],
      [f - w / 2, r - t * 0.3],
      [f - w / 4, r],
      [f + w / 4, r],
      [f + w / 2, r - t * 0.3],
      [f + w / 2, r - t],
      [f - w / 2, r - t],
    ],
    g.fine ? seg : 10,
    false
  );
const circle = (f: number, y: number, r: number, n = 24): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [f + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);

/** Draws out everything in front of `from`. Returns where a point ends up. */
function longer(g: Gun, from: number, k: number): (f: number) => number {
  for (const b of [g.b, g.mag, g.bolt, g.pump, g.swing]) {
    const { pos, n } = b.painted();
    for (let i = 2; i < n * 3; i += 3) if (-pos[i] > from) pos[i] = -(from + (-pos[i] - from) * k);
  }
  return (f) => from + (f - from) * k;
}

/** A bowl of glass with the marble in it, between two shells of porcelain, and a wide mouth with a spiral inside. */
export function undertow(g: Gun): Spec {
  const TEAL: Paint = { c: 0x0f6f68, r: 0.2, m: 0.25 };
  const LIGHT = shine(0x18c9b2, 0.9);
  const [Y, C, R] = [0.044, 0.118, 0.054];
  // Rear shell, tapers into the stock
  g.loft(
    PORCELAIN,
    [
      [-0.13, 0.038, 0.044, 0.062],
      [-0.06, 0.04, 0.06, 0.084],
      [0.03, Y, 0.076, 0.098],
      [0.072, Y, 0.08, 0.1],
    ],
    0.03,
    5
  );
  g.box(GRAPHITE, 0, -0.012, 0.1, 0.034, 0.024, 0.25, { bevel: 0.006 });
  hoop(g, BRASS, Y, 0.075, 0.0505, 0.012, 0.012);
  hoop(g, BRASS, Y, 0.163, 0.0505, 0.012, 0.012);
  // The bowl: four ribs around it, the marble floats in the middle
  g.b.geo('glass', new THREE.SphereGeometry(R, 26, 18), 0, Y, -C);
  for (const s of [-1, 1])
    for (const up of [-1, 1]) g.box(BRASS, s * 0.036, Y + up * 0.036, C, 0.005, 0.005, 0.092, { rz: Math.PI / 4, bevel: 0.0016 });
  g.turn(TEAL, 0, Y, ball(C, 0.031), 26, g.pump);
  for (const [f, r] of [
    [-0.0165, 0.0268],
    [0, 0.0318],
    [0.0165, 0.0268],
  ])
    hoop(g, LIGHT, Y, C + f, r, 0.0035, 0.002, 28, g.pump);
  // Barrel: the wave rolls outwards
  g.turn(
    PORCELAIN,
    0,
    Y,
    [
      [0.166, 0.03],
      [0.1687, 0.049],
      [0.1986, 0.05],
      [0.2802, 0.041],
      [0.3618, 0.039],
      [0.423, 0.045],
      [0.4638, 0.058],
      [0.4734, 0.0605],
      [0.4802, 0.058],
      [0.4734, 0.052],
      [0.4298, 0.036],
      [0.3482, 0.028],
      [0.3482, 0],
    ],
    36
  );
  for (const [f, r] of [
    [0.2476, 0.0455],
    [0.2966, 0.0415],
    [0.3455, 0.0403],
  ])
    hoop(g, TEAL, Y, f, r, 0.014, 0.004, 32);
  for (const [f, r] of [
    [0.4462, 0.0415],
    [0.4108, 0.032],
    [0.3754, 0.0265],
  ])
    hoop(g, LIGHT, Y, f, r, 0.004, 0.006, 28);
  hoop(g, BRASS, Y, 0.4706, 0.0618, 0.007, 0.006, 36);
  // The hatch the marbles go in, a flat top for the sights
  g.prof(
    TEAL,
    [
      [-0.1, 0.082, 0.004],
      [0.166, 0.09, 0.004],
      [0.166, 0.101, 0.006],
      [-0.08, 0.101, 0.01],
    ],
    0.032,
    { bevel: 0.004, steps: 2 }
  );
  g.prof(
    PORCELAIN,
    [
      [0.074, 0.0985, 0.002],
      [0.16, 0.0985, 0.002],
      [0.156, 0.1062, 0.004],
      [0.078, 0.1062, 0.004],
    ],
    0.026,
    { bevel: 0.002, into: g.swing }
  );
  // Three spare marbles in a row under the barrel are the magazine
  g.box(GRAPHITE, 0, -0.022, 0.262, 0.03, 0.012, 0.13, { bevel: 0.004, into: g.mag });
  for (let i = 0; i < 3; i++) g.turn(TEAL, 0, -0.01, ball(0.224 + i * 0.038, 0.0165, 9), 18, g.mag);
  for (let i = 0; i < 3; i++) hoop(g, LIGHT, -0.01, 0.224 + i * 0.038, 0.0169, 0.0028, 0.002, 20, g.mag);
  g.sides(
    BRASS,
    [
      [-0.085, 0.03, 0.006],
      [0.02, 0.026, 0.006],
      [0.02, 0.034, 0.003],
      [-0.085, 0.036, 0.003],
    ],
    0.0405,
    0.012
  );
  g.print('UNDERTOW', -0.05, 0.052, 0.0365, 0.0085, GRAPHITE);
  bow(g, 0.01, -0.012, 0.056, GRAPHITE, 0.015, 0.038);
  const grip = ergo(g, -0.028, -0.01, 0.3);
  // A stock like the back of a wave
  g.prof(
    PORCELAIN,
    [
      [-0.12, 0.066, 0.02],
      [-0.31, 0.066, 0.008],
      [-0.31, -0.055, 0.01],
      [-0.285, -0.055, 0.014],
      [-0.23, 0.006, 0.04],
      [-0.12, 0.008, 0.02],
    ],
    0.042,
    { bevel: 0.012, steps: 4, holes: [[...circle(-0.253, 0.03, 0.02)]] }
  );
  hoopSide(g, BRASS, -0.253, 0.03, 0.0225, 0.0216);
  g.pad(-0.311, -0.056, 0.067, 0.042, 0.02);
  return {
    kind: 'orb',
    bore: Y,
    top: 0.101,
    rail: null,
    barrel: [0.2, 0.4734, 0.012],
    crown: false,
    eject: [0, 0.1, 0.12],
    grip,
    fore: [0.265, -0.012, 0.036, 0.036],
    mag: [0.262, -0.02],
    sight: 0.02,
    iron: [-0.05, 0.14, 0.039],
    throw: 0,
    hinge: [0.1, 0.076],
  };
}
/** Ring on both side faces. */
function hoopSide(g: Gun, p: Paint, f: number, y: number, r: number, x: number, t = 0.004): void {
  g.sides(p, circle(f, y, r), x, 0.003, { bevel: 0.0008, holes: [circle(f, y, r - t)] });
}

/** A tram car in front of the hands: lacquer, a row of lit windows, two copper rails on porcelain and a coil of wire below. */
export function tramline(g: Gun): Spec {
  const RED: Paint = { c: 0xd6321f, r: 0.18, m: 0.08 };
  const CREAM: Paint = { c: 0xf6eedb, r: 0.22, m: 0.03 };
  const LAMP = shine(0xffb648, 0.8);
  const SPARK = shine(0xff6a3c, 2);
  const Y = 0.05;
  // The car
  g.prof(
    RED,
    [
      [-0.124, 0.034, 0.008],
      [-0.116, -0.006, 0.014],
      [0.196, -0.006, 0.014],
      [0.206, 0.034, 0.006],
    ],
    0.062,
    { bevel: 0.009, steps: 3 }
  );
  g.prof(
    CREAM,
    [
      [-0.124, 0.032, 0.003],
      [0.206, 0.032, 0.003],
      [0.194, 0.09, 0.016],
      [-0.108, 0.09, 0.016],
    ],
    0.0605,
    { bevel: 0.01, steps: 3 }
  );
  for (let i = 0; i < 6; i++) {
    const f = -0.076 + i * 0.047;
    const pane: Pt[] = [
      [f - 0.0185, 0.048, 0.004],
      [f + 0.0185, 0.048, 0.004],
      [f + 0.0185, 0.073, 0.005],
      [f - 0.0185, 0.073, 0.005],
    ];
    g.sides(LAMP, pane, 0.0308, 0.004, { bevel: 0 });
    g.sides(INK, [...pane.map(([a, b, r]): Pt => [f + (a - f) * 1.14, 0.0605 + (b - 0.0605) * 1.2, r])], 0.0312, 0.003, {
      bevel: 0.0006,
      holes: [pane],
    });
  }
  band(
    g,
    BRASS,
    [
      [-0.12, 0.0325],
      [0.203, 0.0325],
      [0.203, 0.036],
      [-0.12, 0.036],
    ],
    0.031
  );
  g.box(GRAPHITE, 0, 0.0925, 0.043, 0.036, 0.009, 0.27, { bevel: 0.0035 });
  g.print('TRAMLINE', -0.04, 0.012, 0.0311, 0.0115, CREAM);
  g.print('2', 0.176, 0.012, 0.0311, 0.016, CREAM);
  // Rails: copper on porcelain, open to the front where the spark jumps
  for (const s of [-1, 1]) {
    const x = s * 0.0225;
    g.tube(COPPER, x, Y, 0.2, 0.485, 0.0068, 16);
    for (const f of [0.24, 0.33, 0.42]) {
      g.turn(
        PORCELAIN,
        x,
        Y,
        [-1.5, -0.5, 0.5, 1.5].flatMap((k): [number, number][] => [
          [f + k * 0.011 - 0.0048, 0.0085],
          [f + k * 0.011 - 0.002, 0.0148],
          [f + k * 0.011 + 0.002, 0.0148],
          [f + k * 0.011 + 0.0048, 0.0085],
        ]),
        20
      );
      g.box(BLUED, 0, Y, f, 0.022, 0.007, 0.03, { bevel: 0.002 });
    }
    g.turn(COPPER, x, Y, ball(0.492, 0.0125), 20);
    g.turn(SPARK, x, Y, ball(0.503, 0.0055, 8), 12);
  }
  // Keel under the rails, for the hand
  g.prof(
    RED,
    [
      [0.2, 0.026, 0.004],
      [0.44, 0.026, 0.01],
      [0.424, 0.004, 0.012],
      [0.2, -0.006, 0.006],
    ],
    0.04,
    { bevel: 0.009, steps: 3 }
  );
  for (let i = 0; i < 6; i++) g.box(RUBBER, 0, -0.0015 + i * 0.0015, 0.236 + i * 0.026, 0.034, 0.006, 0.013, { bevel: 0.0024 });
  // The spool lies across, so its turns can be seen from both sides
  const [sf, sy] = [0.09, -0.046];
  g.box(GRAPHITE, 0, -0.012, sf, 0.03, 0.02, 0.05, { bevel: 0.004, into: g.mag });
  for (const s of [-1, 1]) {
    g.disc(CREAM, s, sf, sy, 0.0285, 0.043, 30, g.mag, 0.006);
    g.disc(RED, s, sf, sy, 0.0296, 0.026, 26, g.mag, 0.003);
    g.disc(BRASS, s, sf, sy, 0.0308, 0.0085, 16, g.mag, 0.003);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.disc(INK, s, sf + Math.cos(a) * 0.0345, sy + Math.sin(a) * 0.0345, 0.029, 0.0042, 10, g.mag, 0.002);
    }
  }
  for (let i = 0; i < 7; i++) g.disc(COPPER, 1, sf, sy, 0.0225 - i * 0.0064, 0.0375 - (i % 2) * 0.0012, 26, g.mag, 0.0062);
  bow(g, 0.004, -0.004, 0.05, GRAPHITE, 0.015, 0.036);
  const grip = ergo(g, -0.034, -0.004, 0.3);
  // Stock: a bent copper pipe with a red shoulder
  for (const y of [0.066, 0.02]) g.tube(COPPER, 0, y, -0.292, -0.11, 0.0088, 16);
  g.prof(
    RED,
    [
      [-0.31, 0.084, 0.008],
      [-0.276, 0.084, 0.012],
      [-0.268, 0.02, 0.02],
      [-0.284, -0.044, 0.012],
      [-0.31, -0.044, 0.006],
    ],
    0.04,
    { bevel: 0.009, steps: 3 }
  );
  g.box(CREAM, 0, 0.043, -0.2, 0.024, 0.03, 0.05, { bevel: 0.006 });
  g.pad(-0.311, -0.046, 0.084, 0.04, 0.018);
  return {
    kind: 'spool',
    bore: Y,
    top: 0.0965,
    rail: null,
    barrel: [0.2, 0.505, 0.0035],
    crown: false,
    eject: [0, 0.05, 0.2],
    grip,
    fore: [0.31, 0.008, 0.042, 0.034],
    mag: [sf, -0.03],
    sight: 0.02,
    iron: [-0.06, 0.16, 0.036],
    throw: 0,
  };
}

/** Bare aluminium with cooling plates, a bottle of cold under the barrel and a crown of ice that turns. */
export function firstfrost(g: Gun): Spec {
  const ALU: Paint = { c: 0xc9d2d8, r: 0.3, m: 0.85 };
  const ICE: Paint = { c: 0x9fdcf5, r: 0.06, m: 0.1, glow: 0.12 };
  const COLD = shine(0x4cc4f5, 1);
  const NAVY: Paint = { c: 0x1d3550, r: 0.4, m: 0.2 };
  const Y = 0.046;
  g.prof(
    ALU,
    [
      [-0.116, 0.014, 0.008],
      [-0.108, 0.086, 0.012],
      [0.156, 0.086, 0.006],
      [0.17, 0.066, 0.006],
      [0.17, 0.008, 0.008],
      [0.13, -0.012, 0.008],
      [-0.07, -0.012, 0.012],
    ],
    0.056,
    { bevel: 0.008, steps: 3 }
  );
  cover(
    g,
    NAVY,
    [
      [-0.094, 0.026, 0.006],
      [0.02, 0.026, 0.01],
      [0.044, 0.05, 0.01],
      [0.146, 0.05, 0.005],
      [0.146, 0.072, 0.005],
      [-0.094, 0.072, 0.008],
    ],
    0.028,
    0.0016,
    [
      [-0.084, 0.063],
      [0.136, 0.063],
    ]
  );
  g.print('FIRST FROST', -0.016, 0.06, 0.0297, 0.0085, ICE);
  // Gauge: how cold it is inside
  for (let i = 0; i < 5; i++)
    g.sides(
      i < 4 ? COLD : ICE,
      [
        [-0.07 + i * 0.016, 0.037, 0.001],
        [-0.06 + i * 0.016, 0.037, 0.001],
        [-0.056 + i * 0.016, 0.046, 0.001],
        [-0.066 + i * 0.016, 0.046, 0.001],
      ],
      0.0301,
      0.002,
      { bevel: 0 }
    );
  g.box(ALU, 0, 0.0885, 0.02, 0.028, 0.009, 0.24, { bevel: 0.003 });
  // Barrel: glass pipe through a stack of plates that grow towards the front
  g.tube(COLD, 0, Y, 0.166, 0.4, 0.0125, 20);
  for (let i = 0; i < 11; i++) {
    const r = 0.0275 + Math.sin((i / 10) * Math.PI) * 0.0075 + i * 0.0006;
    hoop(g, i === 0 || i === 10 ? NAVY : ALU, Y, 0.186 + i * 0.0165, r, i === 0 || i === 10 ? 0.01 : 0.0058, r - 0.012, 30);
  }
  for (const s of [-1, 1]) g.tube(BRIGHT, s * 0.0215, Y - 0.0215, 0.16, 0.372, 0.004, 12);
  // The crown
  hoop(g, NAVY, Y, 0.382, 0.0385, 0.02, 0.022, 32, g.swing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const long = i % 2 ? 0.074 : 0.05;
    const [x, y] = [Math.cos(a) * 0.0305, Y + Math.sin(a) * 0.0305];
    g.turn(
      ICE,
      x,
      y,
      [
        [0.386, 0],
        [0.386, 0.0062],
        [0.386 + long * 0.35, 0.0085],
        [0.386 + long, 0.0004],
      ],
      6,
      g.swing
    );
  }
  g.turn(COLD, 0, Y, ball(0.398, 0.0135, 9), 18);
  const to = longer(g, 0.17, 1.17);
  // The bottle, screwed in from below at a slant
  const [bf, by] = [0.252, -0.034];
  g.box(NAVY, 0, -0.004, 0.19, 0.036, 0.022, 0.05, { bevel: 0.005 });
  g.turn(
    ICE,
    0,
    by,
    [
      [0.2, 0],
      [0.2, 0.014],
      [0.212, 0.0275],
      [0.226, 0.03],
      [0.292, 0.03],
      [0.308, 0.024],
      [0.313, 0],
    ],
    28,
    g.mag
  );
  hoop(g, ALU, by, 0.2, 0.0205, 0.024, 0.02, 24, g.mag);
  hoop(g, NAVY, by, 0.2345, 0.0308, 0.004, 0.003, 28, g.mag);
  hoop(g, NAVY, by, 0.284, 0.0308, 0.004, 0.003, 28, g.mag);
  hoop(g, COLD, by, 0.259, 0.0306, 0.02, 0.002, 28, g.mag);
  g.box(NAVY, 0, -0.022, 0.176, 0.03, 0.046, 0.026, { bevel: 0.005 });
  bow(g, 0.006, -0.01, 0.054, NAVY, 0.015, 0.038);
  const grip = ergo(g, -0.032, -0.008, 0.3, NAVY);
  // Skeleton stock cut like a splinter
  g.prof(
    ALU,
    [
      [-0.1, 0.078, 0.01],
      [-0.316, 0.078, 0.004],
      [-0.316, -0.05, 0.004],
      [-0.29, -0.05, 0.004],
      [-0.1, 0.02, 0.01],
    ],
    0.03,
    {
      bevel: 0.0045,
      steps: 2,
      holes: [
        [
          [-0.15, 0.062, 0.006],
          [-0.294, 0.062, 0.004],
          [-0.294, -0.022, 0.004],
          [-0.15, 0.03, 0.006],
        ],
      ],
    }
  );
  g.pad(-0.317, -0.052, 0.08, 0.034, 0.018);
  return {
    kind: 'flask',
    bore: Y,
    top: 0.093,
    rail: null,
    barrel: [0.2, to(0.412), 0.006],
    crown: false,
    eject: [0, 0.05, 0.2],
    grip,
    fore: [bf, by, 0.06, 0.06],
    mag: [bf, by],
    sight: 0.02,
    iron: [-0.06, 0.13, 0.036],
    throw: 0,
    hinge: [Y, to(0.38)],
  };
}

/** Lacquer, chrome and lamps: the balls wait in a lane along the side, a spring at the back throws them. */
export function pinball(g: Gun): Spec {
  const PINK: Paint = { c: 0xd92c82, r: 0.14, m: 0.12 };
  const DEEP: Paint = { c: 0x2a1433, r: 0.35, m: 0.1 };
  const LAMPS = [0xffb800, 0xff2f8e, 0x1fb8f0].map((c) => shine(c, 0.8));
  const Y = 0.046;
  g.prof(
    PINK,
    [
      [-0.108, 0.02, 0.012],
      [-0.1, 0.084, 0.022],
      [0.2, 0.084, 0.012],
      [0.236, 0.062, 0.016],
      [0.236, 0.018, 0.012],
      [0.17, -0.012, 0.02],
      [-0.07, -0.012, 0.016],
    ],
    0.062,
    { bevel: 0.0125, steps: 4 }
  );
  // The table on both sides: dark field, chrome frame, three bumpers that light up
  const field: Pt[] = [
    [-0.07, 0.008, 0.012],
    [0.17, 0.008, 0.014],
    [0.216, 0.03, 0.012],
    [0.216, 0.054, 0.01],
    [0.19, 0.07, 0.012],
    [-0.07, 0.07, 0.012],
  ];
  g.sides(DEEP, field, 0.0312, 0.004, { bevel: 0 });
  g.sides(
    CHROME,
    field.map(([f, y, r]): Pt => [0.073 + (f - 0.073) * 1.032, 0.039 + (y - 0.039) * 1.13, r]),
    0.033,
    0.004,
    {
      bevel: 0.001,
      holes: [field],
    }
  );
  for (const [i, [f, y]] of [
    [0.008, 0.048],
    [0.062, 0.03],
    [0.116, 0.048],
  ].entries())
    for (const s of [-1, 1]) {
      g.disc(CHROME, s, f, y, 0.0345, 0.0165, 26, g.b, 0.004);
      g.disc(LAMPS[i], s, f, y, 0.0362, 0.0122, 24, g.b, 0.003);
      g.disc(PORCELAIN, s, f, y, 0.0374, 0.0062, 18, g.b, 0.003);
    }
  for (const s of [-1, 1]) {
    g.box(CHROME, s * 0.0332, 0.022, 0.176, 0.003, 0.0055, 0.034, { rx: -0.42, bevel: 0.0015 });
    g.box(CHROME, s * 0.0332, 0.057, 0.176, 0.003, 0.0055, 0.034, { rx: 0.42, bevel: 0.0015 });
  }
  g.print('PINBALL', -0.04, 0.0225, 0.0315, 0.0098, PORCELAIN);
  // The lane: chrome balls between two rails below the barrel
  g.box(DEEP, 0, -0.018, 0.17, 0.03, 0.012, 0.15, { bevel: 0.003 });
  for (let i = 0; i < 4; i++) g.turn(CHROME, 0, -0.034, ball(0.122 + i * 0.033, 0.0158, 10), 20, g.mag);
  for (const s of [-1, 1]) g.tube(CHROME, s * 0.0185, -0.036, 0.094, 0.248, 0.0032, 10);
  for (const f of [0.097, 0.245]) g.box(CHROME, 0, -0.028, f, 0.042, 0.022, 0.006, { bevel: 0.002 });
  // Barrel with rubber rings like the posts of a table
  g.tube(CHROME, 0, Y, 0.23, 0.36, 0.0245, 28);
  for (const [i, f] of [0.254, 0.284, 0.314].entries()) hoop(g, i === 1 ? LAMPS[1] : RUBBER, Y, f, 0.0295, 0.011, 0.006, 28);
  g.turn(
    PINK,
    0,
    Y,
    [
      [0.334, 0.024],
      [0.338, 0.034],
      [0.368, 0.037],
      [0.374, 0.034],
      [0.372, 0.0255],
      [0.34, 0.0235],
      [0.34, 0],
    ],
    32
  );
  hoop(g, LAMPS[0], Y, 0.362, 0.0262, 0.005, 0.004, 28);
  const to = longer(g, 0.248, 1.8);
  g.box(CHROME, 0, 0.0855, 0.06, 0.024, 0.008, 0.25, { bevel: 0.003 });
  // Plunger with its spring
  g.tube(CHROME, 0, Y, -0.168, -0.09, 0.0062, 14, g.bolt);
  g.turn(LAMPS[1], 0, Y, ball(-0.176, 0.0145), 22, g.bolt);
  for (let i = 0; i < 6; i++) hoop(g, METAL, Y, -0.112 - i * 0.0082, 0.0112, 0.0036, 0.004, 18);
  bow(g, 0.006, -0.01, 0.054, DEEP, 0.015, 0.038);
  const grip = ergo(g, -0.032, -0.008, 0.3, DEEP);
  // Two chrome arms leave room for the plunger
  for (const s of [-1, 1]) g.tube(CHROME, s * 0.0225, 0.032, -0.29, -0.09, 0.0068, 14);
  g.prof(
    PINK,
    [
      [-0.312, 0.074, 0.012],
      [-0.268, 0.074, 0.016],
      [-0.262, 0.01, 0.02],
      [-0.284, -0.052, 0.012],
      [-0.312, -0.052, 0.008],
    ],
    0.058,
    { bevel: 0.0125, steps: 4 }
  );
  g.pad(-0.313, -0.054, 0.076, 0.054, 0.018);
  return {
    kind: 'plunger',
    bore: Y,
    top: 0.0895,
    rail: null,
    barrel: [0.25, to(0.372), 0.014],
    crown: false,
    eject: [0, 0.05, 0.2],
    grip,
    fore: [0.185, -0.032, 0.042, 0.04],
    mag: [0.17, -0.036],
    sight: 0.02,
    iron: [-0.055, 0.15, 0.036],
    throw: 0.055,
  };
}

/** A tape machine with a brass horn: two reels on each side turn whenever it remembers. */
export function encore(g: Gun): Spec {
  const BLACK: Paint = { c: 0x22201f, r: 0.22, m: 0.08 };
  const WALNUT: Paint = { c: 0x7a4a28, r: 0.4, kind: 2 };
  const AMBER = shine(0xff9c1a, 0.8);
  const TAPE: Paint = { c: 0x4a3227, r: 0.35, m: 0.2 };
  const Y = 0.042;
  g.prof(
    BLACK,
    [
      [-0.112, 0.006, 0.012],
      [-0.112, 0.092, 0.014],
      [0.19, 0.092, 0.014],
      [0.19, -0.004, 0.014],
      [0.17, -0.014, 0.012],
      [-0.08, -0.014, 0.014],
    ],
    0.056,
    { bevel: 0.0075, steps: 3 }
  );
  g.sides(
    { c: 0xd9d4c8, r: 0.32, m: 0.55 },
    [
      [-0.098, 0.012, 0.008],
      [0.178, 0.012, 0.008],
      [0.178, 0.082, 0.008],
      [-0.098, 0.082, 0.008],
    ],
    0.0292,
    0.003
  );
  const REELS: [number, number, typeof g.b][] = [
    [-0.04, 0.052, g.pump],
    [0.12, 0.052, g.swing],
  ];
  for (const [f, y, into] of REELS)
    for (const s of [-1, 1]) {
      g.disc(TAPE, s, f, y, 0.0318, 0.0235, 30, into, 0.0026);
      g.sides(CHROME, circle(f, y, 0.0325, 30), 0.0342, 0.0016, {
        bevel: 0.0004,
        into,
        holes: [0, 1, 2].map((i) => {
          const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
          return circle(f + Math.cos(a) * 0.0185, y + Math.sin(a) * 0.0185, 0.0092, 14);
        }),
      });
      g.disc(AMBER, s, f, y, 0.0356, 0.0068, 18, into, 0.003);
      g.disc(INK, s, f, y, 0.0362, 0.0028, 6, into, 0.002);
    }
  // Between the reels: head, tape and a needle that glows
  g.sides(
    TAPE,
    [
      [-0.04, 0.0195],
      [0.12, 0.0195],
      [0.12, 0.0225],
      [-0.04, 0.0225],
    ],
    0.0302,
    0.002,
    { bevel: 0 }
  );
  g.sides(
    AMBER,
    [
      [0.018, 0.05, 0.004],
      [0.062, 0.05, 0.004],
      [0.062, 0.072, 0.004],
      [0.018, 0.072, 0.004],
    ],
    0.0304,
    0.002,
    { bevel: 0 }
  );
  for (const [i, h] of [0.006, 0.012, 0.016, 0.01, 0.005].entries())
    for (const s of [-1, 1]) g.box(BLACK, s * 0.0306, 0.0535 + h / 2, 0.024 + i * 0.008, 0.001, h, 0.0038, { bevel: 0 });
  g.print('ENCORE', 0.04, 0.036, 0.0293, 0.0085, BLACK);
  for (let i = 0; i < 3; i++) g.box(i === 1 ? AMBER : BLACK, 0, 0.0945, 0.02 + i * 0.026, 0.026, 0.006, 0.018, { bevel: 0.0022 });
  for (const f of [-0.06, 0.13]) g.box(BLACK, 0, 0.0935, f, 0.024, 0.008, 0.08, { bevel: 0.003 });
  // The horn
  g.turn(
    BRASS,
    0,
    Y,
    [
      [0.186, 0.012],
      [0.188, 0.026],
      [0.204, 0.026],
      [0.212, 0.0185],
      [0.28, 0.0195],
      [0.33, 0.0245],
      [0.37, 0.034],
      [0.4, 0.0475],
      [0.413, 0.0583],
      [0.4165, 0.0592],
      [0.418, 0.057],
      [0.404, 0.047],
      [0.374, 0.0305],
      [0.334, 0.021],
      [0.3, 0.015],
      [0.3, 0],
    ],
    40
  );
  hoop(g, AMBER, Y, 0.378, 0.0315, 0.0045, 0.006, 32);
  hoop(g, BLACK, Y, 0.236, 0.0235, 0.012, 0.008, 28);
  const to = longer(g, 0.212, 1.36);
  // Walnut under the horn, for the hand
  g.prof(
    WALNUT,
    [
      [0.186, 0.02, 0.006],
      [0.372, 0.02, 0.012],
      [0.352, -0.008, 0.014],
      [0.186, -0.014, 0.008],
    ],
    0.042,
    { bevel: 0.01, steps: 4 }
  );
  // Cassette, goes in from below
  g.prof(
    AMBER,
    [
      [0.062, -0.046, 0.003],
      [0.146, -0.046, 0.003],
      [0.146, -0.036, 0.002],
      [0.062, -0.036, 0.002],
    ],
    0.0302,
    { bevel: 0.001, into: g.mag }
  );
  g.prof(
    { c: 0xefe6d2, r: 0.4 },
    [
      [0.058, -0.074, 0.006],
      [0.15, -0.074, 0.006],
      [0.15, 0.004, 0.003],
      [0.058, 0.004, 0.003],
    ],
    0.0285,
    { bevel: 0.003, steps: 2, into: g.mag }
  );
  for (const f of [0.082, 0.126]) for (const s of [-1, 1]) g.disc(BLACK, s, f, -0.056, 0.0154, 0.0088, 18, g.mag, 0.003);
  bow(g, 0.004, -0.012, 0.048, BLACK, 0.015, 0.036);
  const grip = ergo(g, -0.034, -0.01, 0.3, BLACK);
  g.prof(
    WALNUT,
    [
      [-0.108, 0.078, 0.01],
      [-0.31, 0.074, 0.008],
      [-0.31, -0.05, 0.008],
      [-0.27, -0.046, 0.024],
      [-0.2, 0.012, 0.05],
      [-0.108, 0.014, 0.01],
    ],
    0.042,
    { bevel: 0.012, steps: 4 }
  );
  band(
    g,
    BRASS,
    [
      [-0.286, 0.07],
      [-0.28, 0.07],
      [-0.28, -0.044],
      [-0.286, -0.044],
    ],
    0.021
  );
  g.pad(-0.311, -0.052, 0.076, 0.042, 0.018);
  return {
    kind: 'tape',
    bore: Y,
    top: 0.0965,
    rail: null,
    barrel: [0.24, to(0.41), 0.01],
    crown: false,
    eject: [0, 0.05, 0.2],
    grip,
    fore: [0.27, 0.0, 0.044, 0.038],
    mag: [0.104, -0.04],
    sight: 0.02,
    iron: [-0.06, 0.15, 0.038],
    throw: 0,
    hinge: [0.052, 0.12],
  };
}
