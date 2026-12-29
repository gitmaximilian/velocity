import type { Paint } from '../../maps/Baker';
import { BRIGHT, CHALK, FOG, INK, METAL, STEEL, type Gun, type Spec } from './Gun';
import { band, bow, cover, ergo, GRAPHITE, NIGHT, RUBBER, topRound } from './kit';
import type { Pt } from './Mesher';
import { boltHandle } from './precision';

/** The bonus series: dark service guns of a later decade. Heavy shells over an open frame, one small loud mark each. */
const ACID: Paint = { c: 0xd8f21c, r: 0.42 };
const RUBY: Paint = { c: 0xff2442, r: 0.4 };
const MINT: Paint = { c: 0x25d9a8, r: 0.4 };
const LIGHT: Paint = { c: 0x4dffc8, r: 0.4, glow: 1.6 };
const IRON: Paint = { c: 0x23282d, r: 0.42, m: 0.45 };

/** Magazine through the grip: a steel body, a coloured line, a rubber foot. */
function gripMag(g: Gun, f: number, y: number, lean: number, len: number, w: number, line: Paint): void {
  const k = Math.tan(lean);
  const at = (d: number, off: number, r?: number): Pt => [f - d * k + off, y - d, r];
  g.prof(IRON, [at(0.01, -0.017), at(len, -0.017, 0.002), at(len, 0.018, 0.002), at(0.01, 0.018)], w, {
    bevel: 0.003,
    steps: 2,
    into: g.mag,
  });
  if (g.fine)
    for (let d = 0.114; d < len - 0.014; d += 0.0105)
      g.sides(INK, [at(d, -0.01), at(d + 0.0045, -0.01), at(d + 0.0045, 0.011), at(d, 0.011)], w / 2 + 0.0006, 0.001, {
        bevel: 0,
        into: g.mag,
      });
  g.prof(line, [at(len - 0.008, -0.0178), at(len - 0.004, -0.0178), at(len - 0.004, 0.0188), at(len - 0.008, 0.0188)], w + 0.0014, {
    bevel: 0.0006,
    into: g.mag,
  });
  g.prof(
    RUBBER,
    [at(len - 0.002, -0.021), at(len + 0.011, -0.021, 0.004), at(len + 0.011, 0.023, 0.005), at(len - 0.002, 0.021)],
    w + 0.006,
    {
      bevel: 0.003,
      steps: 2,
      into: g.mag,
    }
  );
}

/** Hole that leans, for ribs and vents. */
const leaning = (f: number, l: number, y0: number, y1: number, k = 0.012, r = 0.003): Pt[] => [
  [f, y0, r],
  [f + l, y0, r],
  [f + l + k, y1, r],
  [f + k, y1, r],
];

/** Pale shell from the port to the shoulder, a fat drum around the barrel, the rail on a bridge of its own. */
export function flurry(g: Gun): Spec {
  const S = g.skin;
  // Dark frame
  g.prof(
    NIGHT,
    [
      [-0.141, 0.004, 0.006],
      [-0.141, 0.054, 0.004],
      [0.232, 0.058, 0.004],
      [0.232, -0.004, 0.004],
      [0.11, -0.01, 0.008],
      [0.06, -0.016, 0.006],
      [-0.06, -0.016, 0.01],
    ],
    0.042,
    { bevel: 0.006, steps: 2 }
  );
  // The shell carries on into the stock without a seam
  g.prof(
    S,
    [
      [-0.2404, -0.05, 0.008],
      [-0.2432, 0.05, 0.01],
      [-0.225, 0.07, 0.014],
      [-0.12, 0.07, 0.008],
      [-0.108, 0.063, 0.004],
      [0.112, 0.063, 0.004],
      [0.124, 0.052, 0.004],
      [0.114, 0.018, 0.005],
      [0.07, 0.014, 0.004],
      [0.056, -0.002, 0.005],
      [-0.03, 0.0, 0.005],
      [-0.052, 0.018, 0.006],
      [-0.183, 0.014, 0.014],
      [-0.2096, -0.02, 0.01],
      [-0.2166, -0.05, 0.006],
    ],
    0.05,
    { bevel: 0.0085, steps: 3 }
  );
  for (const f of [-0.206, -0.156])
    g.sides(
      INK,
      [
        [f, 0.053, 0.002],
        [f + 0.03, 0.053, 0.002],
        [f + 0.033, 0.058, 0.002],
        [f + 0.003, 0.058, 0.002],
      ],
      0.0246,
      0.0012,
      { bevel: 0 }
    );
  // Strut from the grip to the shoulder
  g.prof(
    GRAPHITE,
    [
      [-0.05, 0.02, 0.004],
      [-0.05, 0.002, 0.004],
      [-0.108, -0.006, 0.02],
      [-0.1256, -0.05, 0.014],
      [-0.148, -0.062, 0.012],
      [-0.2194, -0.056, 0.006],
      [-0.2152, 0.02, 0.006],
    ],
    0.034,
    {
      bevel: 0.007,
      steps: 3,
      holes: [
        [
          [-0.1354, 0.006, 0.008],
          [-0.1452, -0.034, 0.01],
          [-0.1732, -0.034, 0.012],
          [-0.1942, 0.002, 0.01],
        ],
      ],
    }
  );
  g.pad(-0.2418, -0.052, 0.054, 0.042, 0.014);
  g.port(0.05, 0.042, 0.066, 0.02, 0.0252);
  g.print('FLURRY', -0.096, 0.036, 0.0256, 0.0084, INK);
  g.print('VX-7', 0.09, 0.0245, 0.0256, 0.005, INK);
  band(
    g,
    ACID,
    [
      [-0.034, 0.0065],
      [-0.031, 0.0115],
      [-0.017, 0.0115],
      [-0.02, 0.0065],
    ],
    0.0252
  );
  for (const [f, y] of [
    [-0.225, 0.034],
    [-0.058, 0.055],
    [0.104, 0.055],
  ])
    g.pin(f, y, 0.025, 0.003);
  g.box(ACID, -0.029, 0.052, 0.082, 0.013, 0.008, 0.017, { bevel: 0.0024, into: g.bolt });
  // Panel with bars on the front half
  cover(
    g,
    IRON,
    [
      [0.13, 0.02, 0.004],
      [0.13, 0.05, 0.004],
      [0.224, 0.05, 0.004],
      [0.224, 0.02, 0.004],
    ],
    0.021,
    0.0022
  );
  if (g.fine)
    for (let i = 0; i < 6; i++)
      for (const x of [-1, 1]) g.box(METAL, x * 0.0246, 0.035, 0.141 + i * 0.0145, 0.004, 0.022, 0.0074, { bevel: 0.0014 });
  // Hollow for the front hand
  g.prof(
    GRAPHITE,
    [
      [0.074, 0.016, 0.004],
      [0.236, 0.016, 0.004],
      [0.24, -0.03, 0.006],
      [0.222, -0.032, 0.008],
      [0.2, -0.018, 0.02],
      [0.12, -0.018, 0.02],
      [0.098, -0.03, 0.008],
      [0.074, -0.022, 0.005],
    ],
    0.045,
    { bevel: 0.007, steps: 3 }
  );
  // Drum
  g.turn(
    IRON,
    0,
    0.026,
    [
      [0.226, 0.033],
      [0.234, 0.0375],
      [0.276, 0.0375],
      [0.283, 0.033],
      [0.284, 0.014],
    ],
    g.fine ? 28 : 16
  );
  g.tube(ACID, 0, 0.026, 0.2395, 0.2425, 0.0383, g.fine ? 28 : 16);
  if (g.fine)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      g.box(INK, Math.cos(a) * 0.0373, 0.026 + Math.sin(a) * 0.0373, 0.26, 0.0014, 0.012, 0.018, { rz: a, bevel: 0.0005 });
    }
  // Bridge with the rail: it stands on two feet and reaches out over the drum
  g.prof(
    GRAPHITE,
    [
      [-0.062, 0.058, 0.003],
      [-0.066, 0.09, 0.004],
      [-0.05, 0.1, 0.003],
      [0.262, 0.1, 0.003],
      [0.29, 0.094, 0.003],
      [0.264, 0.071, 0.004],
      [0.224, 0.064, 0.003],
      [0.216, 0.056, 0.002],
    ],
    0.03,
    {
      bevel: 0.0035,
      steps: 2,
      holes: [leaning(-0.022, 0.05, 0.0705, 0.0895, 0.006), leaning(0.054, 0.118, 0.0675, 0.081, 0.004, 0.002)],
    }
  );
  g.slots(0.194, 0.254, 0.0855, 0.006, 0.0152, 3, 0.006);
  g.controls(-0.024, -0.004, 0.0214, 0.046, -0.008);
  bow(g, 0.018, -0.014, 0.058, GRAPHITE, 0.014);
  const lean = 0.2;
  const grip = ergo(g, -0.02, -0.012, lean, GRAPHITE, 0.1, RUBBER, 0.037);
  gripMag(g, -0.021, -0.012, lean, 0.17 * g.magLen, 0.025, ACID);
  topRound(g, -0.018, -0.01, 0.032, 0.0045);
  return {
    kind: 'pistol',
    bore: 0.026,
    top: 0.0998,
    rail: [-0.046, 0.256],
    barrel: [0.28, 0.336, 0.0098],
    grip,
    fore: [0.16, -0.002, 0.046, 0.04],
    mag: [-0.034, -0.14],
    sight: 0.0,
    iron: [-0.034, 0.244, 0.03],
    eject: [0.03, 0.042, 0.05],
    throw: 0.036,
  };
}

/** The rail on a high carrying bridge, slanted ribs below it, a wedge of a front, a deep stock. Magazine in a raked grip. */
export function lumen(g: Gun): Spec {
  const S = g.skin;
  const bore = 0.032;
  // Body and stock are one long plate
  g.prof(
    S,
    [
      [-0.3, -0.044, 0.006],
      [-0.304, 0.05, 0.008],
      [-0.286, 0.06, 0.006],
      [-0.12, 0.06, 0.006],
      [0.2, 0.06, 0.004],
      [0.21, 0.05, 0.003],
      [0.176, 0.004, 0.006],
      [0.06, -0.008, 0.006],
      [-0.09, -0.012, 0.012],
      [-0.206, -0.006, 0.014],
      [-0.232, -0.04, 0.008],
      [-0.25, -0.046, 0.005],
    ],
    0.046,
    {
      bevel: 0.0055,
      steps: 2,
      holes: [
        leaning(-0.004, 0.022, 0.014, 0.05, 0.016),
        leaning(0.034, 0.022, 0.014, 0.05, 0.016),
        leaning(0.072, 0.03, 0.014, 0.05, 0.016),
      ],
    }
  );
  // What runs behind the ribs
  g.tube(IRON, 0, bore, -0.03, 0.2, 0.011, 18);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    g.box(LIGHT, Math.cos(a) * 0.0114, bore + Math.sin(a) * 0.0114, 0.055, 0.0018, 0.0026, 0.13, { rz: a, bevel: 0.0006, into: g.coil });
  }
  // Panels: one on the body, one along the stock
  cover(
    g,
    GRAPHITE,
    [
      [-0.108, 0.01, 0.005],
      [-0.1, 0.05, 0.005],
      [-0.034, 0.05, 0.005],
      [-0.042, 0.01, 0.005],
    ],
    0.023,
    0.0022,
    [
      [-0.095, 0.0425],
      [-0.0495, 0.0165],
    ]
  );
  g.print('LUMEN', -0.07, 0.03, 0.0262, 0.0084, FOG);
  g.print('VX-1', -0.252, 0.0, 0.0236, 0.0056, FOG);
  g.sides(
    INK,
    [
      [-0.2, 0.012, 0.003],
      [-0.196, 0.018, 0.003],
      [-0.128, 0.018, 0.003],
      [-0.132, 0.012, 0.003],
    ],
    0.0236,
    0.001,
    { bevel: 0 }
  );
  g.box(MINT, 0, 0.0015, 0.024, 0.0472, 0.0032, 0.024, { bevel: 0.0006 });
  g.box(METAL, -0.028, 0.055, 0.012, 0.012, 0.007, 0.02, { bevel: 0.0024, into: g.bolt });
  // Cheek rest and lower corner of the stock
  g.prof(
    RUBBER,
    [
      [-0.292, 0.054, 0.004],
      [-0.284, 0.071, 0.005],
      [-0.172, 0.071, 0.006],
      [-0.15, 0.056, 0.004],
    ],
    0.038,
    { bevel: 0.007, steps: 3 }
  );
  g.prof(
    GRAPHITE,
    [
      [-0.3, -0.05, 0.004],
      [-0.3, -0.018, 0.004],
      [-0.238, -0.018, 0.005],
      [-0.222, -0.03, 0.005],
      [-0.236, -0.052, 0.006],
    ],
    0.05,
    {
      bevel: 0.005,
      steps: 2,
    }
  );
  g.pad(-0.302, -0.05, 0.053, 0.042, 0.014);
  // Bridge
  g.prof(
    GRAPHITE,
    [
      [-0.076, 0.054, 0.003],
      [-0.036, 0.095, 0.005],
      [0.19, 0.095, 0.004],
      [0.216, 0.084, 0.004],
      [0.22, 0.05, 0.004],
    ],
    0.029,
    {
      bevel: 0.0036,
      steps: 2,
      holes: [
        [
          [-0.036, 0.0645, 0.003],
          [-0.02, 0.083, 0.004],
          [0.06, 0.083, 0.004],
          [0.054, 0.0645, 0.003],
        ],
        [
          [0.07, 0.0645, 0.003],
          [0.076, 0.083, 0.004],
          [0.17, 0.083, 0.004],
          [0.182, 0.0645, 0.003],
        ],
      ],
    }
  );
  // Wedge around the barrel, wide below
  g.prof(
    IRON,
    [
      [0.118, 0.004, 0.004],
      [0.142, 0.052, 0.005],
      [0.224, 0.056, 0.005],
      [0.24, 0.046, 0.004],
      [0.262, -0.026, 0.005],
      [0.25, -0.034, 0.005],
      [0.124, -0.03, 0.007],
    ],
    0.05,
    { bevel: 0.0075, steps: 3 }
  );
  for (const y of [0.034, 0.018])
    g.sides(
      INK,
      [
        [0.156, y, 0.002],
        [0.158, y + 0.006, 0.002],
        [0.186, y + 0.006, 0.002],
        [0.184, y, 0.002],
      ],
      0.0252,
      0.001,
      { bevel: 0 }
    );
  g.slots(0.14, 0.236, -0.0135, 0.016, 0.0252, 6, 0.006);
  g.box(FOG, 0, -0.0345, 0.186, 0.022, 0.006, 0.1, { bevel: 0.002 });
  // Long bare barrel with a collar
  g.turn(
    STEEL,
    0,
    bore,
    [
      [0.24, 0.0125],
      [0.33, 0.0112],
      [0.332, 0.0145],
      [0.35, 0.0145],
      [0.353, 0.0115],
    ],
    24
  );
  g.controls(-0.028, -0.002, 0.0232, 0.044, -0.004);
  bow(g, 0.01, -0.01, 0.062, GRAPHITE, 0.014);
  const lean = 0.42;
  const grip = ergo(g, -0.034, -0.01, lean, GRAPHITE, 0.1, RUBBER, 0.036);
  gripMag(g, -0.035, -0.01, lean, 0.166 * g.magLen, 0.0245, MINT);
  topRound(g, -0.03, -0.008, 0.032, 0.0042);
  return {
    kind: 'pistol',
    bore,
    top: 0.0948,
    rail: [-0.03, 0.184],
    barrel: [0.35, 0.378, 0.0084],
    grip,
    fore: [0.186, -0.004, 0.05, 0.05],
    mag: [-0.07, -0.13],
    sight: 0.0,
    iron: [-0.02, 0.174, 0.03],
    eject: [0.028, 0.045, 0.0],
    throw: 0.018,
  };
}

/** A long barrel with ribs that wind around it, a stepped block of a receiver, a stock with daylight in it. */
export function quill(g: Gun): Spec {
  const S = g.skin;
  const bore = 0.0425;
  // Receiver
  g.prof(
    IRON,
    [
      [-0.12, 0.026, 0.003],
      [-0.12, 0.054, 0.006],
      [-0.1, 0.062, 0.004],
      [0.19, 0.062, 0.004],
      [0.21, 0.05, 0.004],
      [0.21, 0.026, 0.003],
    ],
    0.034,
    { bevel: 0.006, steps: 2 }
  );
  g.prof(
    INK,
    [
      [0.02, 0.038, 0.005],
      [0.02, 0.055, 0.005],
      [0.1, 0.055, 0.005],
      [0.1, 0.038, 0.005],
    ],
    0.004,
    { x: 0.0162, bevel: 0 }
  );
  boltHandle(g, -0.05, bore, 0.0096, 0.0105, IRON);
  // Chassis, stepped at the magazine and cut away in front of it
  g.prof(
    S,
    [
      [-0.128, 0.034, 0.005],
      [-0.12, -0.008, 0.01],
      [-0.04, -0.017, 0.01],
      [0.048, -0.017, 0.004],
      [0.056, -0.03, 0.004],
      [0.142, -0.034, 0.005],
      [0.158, -0.02, 0.006],
      [0.262, -0.014, 0.006],
      [0.318, 0.018, 0.006],
      [0.312, 0.034, 0.004],
    ],
    0.052,
    { bevel: 0.006, steps: 2, holes: g.slotHoles(0.178, 0.29, 0.014, 0.013, 4, 0.01) }
  );
  cover(
    g,
    GRAPHITE,
    [
      [-0.108, 0.002, 0.004],
      [-0.112, 0.026, 0.004],
      [0.03, 0.026, 0.004],
      [0.044, 0.008, 0.004],
      [0.03, -0.006, 0.004],
      [-0.04, -0.006, 0.006],
    ],
    0.026,
    0.002,
    [
      [-0.1, 0.02],
      [0.03, 0.02],
    ]
  );
  g.print('QUILL', -0.036, 0.0105, 0.0282, 0.0088, FOG);
  g.print('VX-3', 0.098, 0.0125, 0.0264, 0.0058, FOG);
  for (const f of [0.056, 0.142]) g.pin(f, 0.026, 0.0262, 0.0032);
  // Bare metal keel under the barrel, drilled
  const hole = (f: number): Pt[] => [
    [f - 0.0105, 0.0035, 0.004],
    [f + 0.0055, 0.0035, 0.004],
    [f + 0.0105, 0.0135, 0.004],
    [f - 0.0055, 0.0135, 0.004],
  ];
  for (const s of [-1, 1])
    g.prof(
      BRIGHT,
      [
        [0.268, -0.006, 0.004],
        [0.268, 0.021, 0.004],
        [0.452, 0.025, 0.006],
        [0.468, 0.013, 0.004],
        [0.44, -0.004, 0.006],
      ],
      0.005,
      { x: s * 0.0135, bevel: 0.0014, holes: [0.342, 0.37, 0.398, 0.426].map(hole) }
    );
  g.box(IRON, 0, 0.0285, 0.444, 0.024, 0.02, 0.018, { bevel: 0.003 });
  g.box(RUBY, 0, 0.0235, 0.3165, 0.0534, 0.003, 0.012, { bevel: 0.0006 });
  // Ribs wound around the barrel
  const [from, to, ribs] = [0.232, 0.688, g.fine ? 4 : 2];
  const n = g.fine ? 40 : 16;
  const r = 0.0119;
  const step = (to - from) / n;
  const turn = (Math.PI * 2 * 1.6) / n;
  g.tube(IRON, 0, bore, 0.2, 0.7, 0.0112, 20);
  for (let k = 0; k < ribs; k++)
    for (let i = 0; i < n; i++) {
      const a = (k / ribs) * Math.PI * 2 + i * turn;
      const slope = Math.atan((turn * r) / step);
      // The box lies on top of the barrel first, then turns around it
      g.box(STEEL, Math.cos(a) * r, bore + Math.sin(a) * r, from + (i + 0.5) * step, 0.0046, 0.0064, step * 1.12, {
        rz: a,
        rx: -slope,
        bevel: 0.0012,
      });
    }
  g.turn(
    IRON,
    0,
    bore,
    [
      [0.2, 0.0165],
      [0.222, 0.0165],
      [0.232, 0.013],
      [0.238, 0.013],
    ],
    24
  );
  g.tube(IRON, 0, bore, 0.684, 0.7, 0.0148, 22);
  g.tube(RUBY, 0, bore, 0.7, 0.7035, 0.0132, 22);
  // Square brake with two chambers
  g.prof(
    IRON,
    [
      [0.7035, 0.031, 0.003],
      [0.7035, 0.059, 0.003],
      [0.772, 0.057, 0.004],
      [0.786, 0.051, 0.003],
      [0.786, 0.039, 0.003],
      [0.772, 0.033, 0.004],
    ],
    0.031,
    { bevel: 0.0035, steps: 2 }
  );
  for (const f of [0.727, 0.756])
    g.sides(
      INK,
      [
        [f - 0.008, 0.037, 0.002],
        [f - 0.004, 0.053, 0.002],
        [f + 0.01, 0.053, 0.002],
        [f + 0.006, 0.037, 0.002],
      ],
      0.0158,
      0.001,
      { bevel: 0 }
    );
  // Stock: spine, cheek rest, a butt that slides on two rods
  g.prof(
    S,
    [
      [-0.11, 0.05, 0.004],
      [-0.112, -0.004, 0.008],
      [-0.17, -0.008, 0.02],
      [-0.212, -0.036, 0.006],
      [-0.23, -0.034, 0.004],
      [-0.23, 0.048, 0.006],
    ],
    0.042,
    {
      bevel: 0.005,
      steps: 2,
      holes: [
        [
          [-0.134, 0.032, 0.004],
          [-0.138, 0.014, 0.005],
          [-0.18, 0.008, 0.012],
          [-0.212, -0.012, 0.005],
          [-0.212, 0.032, 0.005],
        ],
      ],
    }
  );
  g.prof(
    GRAPHITE,
    [
      [-0.226, 0.046, 0.004],
      [-0.232, 0.064, 0.005],
      [-0.142, 0.064, 0.006],
      [-0.128, 0.046, 0.004],
    ],
    0.03,
    { bevel: 0.0055, steps: 2 }
  );
  for (const y of [0.034, -0.016]) g.tube(STEEL, 0, y, -0.27, -0.226, 0.0052, 14);
  g.prof(
    S,
    [
      [-0.262, 0.05, 0.005],
      [-0.258, -0.026, 0.008],
      [-0.286, -0.066, 0.006],
      [-0.314, -0.068, 0.004],
      [-0.314, 0.052, 0.006],
    ],
    0.044,
    {
      bevel: 0.005,
      steps: 2,
      holes: [
        [
          [-0.276, 0.03, 0.004],
          [-0.274, -0.014, 0.005],
          [-0.298, -0.044, 0.004],
          [-0.298, 0.03, 0.004],
        ],
      ],
    }
  );
  g.pad(-0.314, -0.069, 0.051, 0.042, 0.016);
  bow(g, -0.002, -0.013, 0.054, GRAPHITE, 0.012, 0.034);
  const grip = ergo(g, -0.05, -0.012, 0.22, GRAPHITE, 0.1);
  // Box magazine in the step
  const l = 0.052 * g.magLen;
  g.prof(
    IRON,
    [
      [0.063, -0.02],
      [0.066, -0.03 - l, 0.004],
      [0.138, -0.026 - l, 0.004],
      [0.135, -0.02],
    ],
    0.029,
    { bevel: 0.003, steps: 2, into: g.mag }
  );
  if (g.fine)
    for (let i = 0; i < 4; i++)
      g.sides(
        INK,
        [
          [0.074 + i * 0.0155, -0.038],
          [0.074 + i * 0.0155, -0.024 - l],
          [0.081 + i * 0.0155, -0.024 - l],
          [0.081 + i * 0.0155, -0.038],
        ],
        0.0149,
        0.001,
        { bevel: 0, into: g.mag }
      );
  g.box(RUBBER, 0, -0.031 - l, 0.102, 0.034, 0.009, 0.078, { rx: -0.055, bevel: 0.003, into: g.mag });
  g.print('4', 0.128, -0.0235, 0.0264, 0.0056, CHALK);
  return {
    kind: 'bolt',
    bore,
    top: 0.0618,
    rail: [-0.1, 0.19],
    barrel: [0.26, 0.787, 0.0078],
    grip,
    fore: [0.232, 0.0, 0.053, 0.042],
    mag: [0.1, -0.06],
    sight: 0.0,
    iron: [-0.08, 0.17, 0.034],
    eject: [0.024, 0.047, 0.06],
    throw: 0,
    crown: false,
  };
}
