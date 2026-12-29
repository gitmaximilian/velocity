import type { Paint } from '../../maps/Baker';
import { BRASS, BRIGHT, CHALK, INK, METAL, STEEL, type Gun, type Spec } from './Gun';
import { band, bow, cover, ergo, GRAPHITE, NIGHT, RUBBER, topRound } from './kit';
import type { Pt } from './Mesher';
import { boltHandle } from './precision';

/** The bonus series: white and graphite like the city's own brand, each with one part no other gun has and one loud colour. */
const ACID: Paint = { c: 0xd8f21c, r: 0.42 };
const RUBY: Paint = { c: 0xff2442, r: 0.4 };
const MINT: Paint = { c: 0x25d9a8, r: 0.4 };
const LIGHT: Paint = { c: 0x4dffc8, r: 0.4, glow: 2.2 };

/** Regular outline around a point, for round holes and rings. */
const round = (f: number, y: number, r: number, n = 24): Pt[] =>
  Array.from({ length: n }, (_, i): Pt => [f + Math.cos((i / n) * Math.PI * 2) * r, y + Math.sin((i / n) * Math.PI * 2) * r]);

/** All gaps: the breech runs back and forth in the open, the magazine leans far forward, the stock is one bent loop. */
export function flurry(g: Gun): Spec {
  const S = g.skin;
  // Frame around a long window
  g.prof(
    S,
    [
      [-0.13, 0.012, 0.012],
      [-0.118, 0.054, 0.012],
      [-0.09, 0.066, 0.008],
      [0.216, 0.066, 0.008],
      [0.268, 0.046, 0.01],
      [0.252, 0.004, 0.012],
      [0.17, -0.006, 0.014],
      [0.08, -0.014, 0.01],
      [-0.09, -0.012, 0.014],
    ],
    0.042,
    {
      bevel: 0.0065,
      steps: 3,
      holes: [
        [
          [0.006, 0.021, 0.006],
          [0.024, 0.053, 0.006],
          [0.194, 0.053, 0.006],
          [0.176, 0.021, 0.006],
        ],
      ],
    }
  );
  // Two rails, and the loud breech that rides on them
  for (const y of [0.0285, 0.0455]) g.tube(BRIGHT, 0, y, 0.0, 0.2, 0.0034, 12);
  g.tube(METAL, 0, 0.037, 0.12, 0.2, 0.0088, 16);
  g.prof(
    ACID,
    [
      [0.082, 0.0235, 0.004],
      [0.095, 0.0505, 0.004],
      [0.148, 0.0505, 0.004],
      [0.135, 0.0235, 0.004],
    ],
    0.034,
    { bevel: 0.004, steps: 2, into: g.bolt }
  );
  for (let i = 0; i < 3; i++)
    g.sides(
      INK,
      [
        [0.099 + i * 0.011, 0.029],
        [0.103 + i * 0.011, 0.029],
        [0.111 + i * 0.011, 0.045],
        [0.107 + i * 0.011, 0.045],
      ],
      0.0174,
      0.001,
      { bevel: 0, into: g.bolt }
    );
  g.box(STEEL, 0.021, 0.037, 0.128, 0.013, 0.008, 0.012, { bevel: 0.0025, into: g.bolt });
  // Graphite belly and tail
  cover(
    g,
    GRAPHITE,
    [
      [-0.108, 0.002, 0.006],
      [-0.1, 0.046, 0.008],
      [-0.012, 0.046, 0.006],
      [-0.03, 0.002, 0.006],
    ],
    0.021,
    0.0014,
    [
      [-0.098, 0.009],
      [-0.09, 0.039],
    ]
  );
  g.print('FLURRY', -0.062, 0.024, 0.0226, 0.0088, CHALK);
  g.print('VX-7', -0.075, 0.0135, 0.0226, 0.0046, ACID);
  g.controls(-0.022, 0.009, 0.0216, 0.052, -0.004);
  g.slots(0.196, 0.246, 0.019, 0.013, 0.0212, 3, 0.008);
  band(
    g,
    ACID,
    [
      [0.196, 0.0585],
      [0.196, 0.0625],
      [0.216, 0.0625],
      [0.227, 0.0585],
    ],
    0.021
  );
  g.pin(0.208, 0.045, 0.021, 0.004);
  // Blunt nose
  g.turn(
    METAL,
    0,
    0.037,
    [
      [0.244, 0.0165],
      [0.274, 0.0165],
      [0.279, 0.0145],
      [0.296, 0.0145],
      [0.299, 0.0115],
    ],
    28
  );
  g.tube(ACID, 0, 0.037, 0.2795, 0.2835, 0.0154, 28);
  // Shelf for the front hand with a stop
  g.prof(
    GRAPHITE,
    [
      [0.158, 0.002, 0.004],
      [0.25, 0.012, 0.004],
      [0.254, -0.038, 0.01],
      [0.238, -0.04, 0.008],
      [0.228, -0.018, 0.012],
      [0.158, -0.018, 0.008],
    ],
    0.034,
    { bevel: 0.0065, steps: 3 }
  );
  if (g.fine) for (let i = 0; i < 5; i++) g.box(INK, 0, -0.0105, 0.17 + i * 0.0115, 0.0352, 0.011, 0.0042, { rx: -0.25, bevel: 0.0008 });
  bow(g, 0.012, -0.012, 0.054, GRAPHITE, 0.013);
  const grip = ergo(g, -0.028, -0.01, 0.3, GRAPHITE, 0.1);
  // The magazine leans forward like a runner, rounds show through the side
  const len = 0.158 * g.magLen;
  const lean = 0.5;
  const at = (d: number, off: number, r?: number): Pt => [0.092 + d * lean + off, -0.01 - d, r];
  g.prof(GRAPHITE, [at(0.03, -0.021), at(0.034, 0.02), at(-0.012, 0.02), at(-0.012, -0.021)], 0.036, { bevel: 0.004, steps: 2 });
  g.prof({ c: 0x5a6872, r: 0.16 }, [at(0, -0.0165), at(len, -0.0165, 0.004), at(len - 0.012, 0.0165, 0.004), at(0, 0.0165)], 0.0245, {
    bevel: 0.004,
    steps: 3,
    into: g.mag,
  });
  if (g.fine)
    for (let i = 0; i < Math.floor((len - 0.056) / 0.0092); i++) {
      const d = 0.044 + i * 0.0092;
      for (const s of [-1, 1])
        g.box(i % 5 === 4 ? ACID : BRASS, s * 0.0118, -0.01 - d, 0.092 + d * lean, 0.0026, 0.0056, 0.022, {
          rx: 0.3,
          bevel: 0.0012,
          into: g.mag,
        });
    }
  for (const off of [-0.0165, 0.0165])
    g.prof(GRAPHITE, [at(0, off - 0.0028), at(len - 0.004, off - 0.0028), at(len - 0.004, off + 0.0028), at(0, off + 0.0028)], 0.0262, {
      bevel: 0.0015,
      into: g.mag,
    });
  g.prof(ACID, [at(len - 0.012, -0.0185), at(len - 0.006, -0.0185), at(len - 0.018, 0.0185), at(len - 0.024, 0.0185)], 0.0272, {
    bevel: 0.0012,
    into: g.mag,
  });
  g.prof(RUBBER, [at(len - 0.006, -0.02), at(len + 0.008, -0.02, 0.004), at(len - 0.004, 0.021, 0.004), at(len - 0.018, 0.021)], 0.031, {
    bevel: 0.0035,
    steps: 2,
    into: g.mag,
  });
  topRound(g, 0.09, -0.012, 0.032, 0.0045);
  // Stock: a bent loop, nothing inside
  g.prof(
    S,
    [
      [-0.12, 0.054, 0.006],
      [-0.12, 0.012, 0.01],
      [-0.17, 0.0, 0.03],
      [-0.232, -0.058, 0.014],
      [-0.268, -0.062, 0.008],
      [-0.268, 0.05, 0.01],
      [-0.25, 0.057, 0.008],
    ],
    0.03,
    {
      bevel: 0.006,
      steps: 3,
      holes: [
        [
          [-0.132, 0.042, 0.007],
          [-0.134, 0.022, 0.008],
          [-0.18, 0.011, 0.026],
          [-0.236, -0.04, 0.01],
          [-0.253, -0.04, 0.007],
          [-0.253, 0.042, 0.008],
        ],
      ],
    }
  );
  g.box(GRAPHITE, 0, 0.034, -0.12, 0.036, 0.042, 0.014, { bevel: 0.004 });
  g.pad(-0.268, -0.064, 0.053, 0.034, 0.016);
  return {
    kind: 'mag',
    bore: 0.037,
    top: 0.0655,
    rail: [-0.088, 0.206],
    barrel: [0.292, 0.342, 0.0082],
    grip,
    fore: [0.196, -0.004, 0.038, 0.042],
    mag: [0.142, -0.11],
    sight: 0.02,
    iron: [-0.075, 0.19, 0.032],
    eject: [0.026, 0.04, 0.09],
    throw: 0.05,
  };
}

/** A ring with a column of light standing in it, and a fork in front that lets a turning core shine out. */
export function lumen(g: Gun): Spec {
  const S = g.skin;
  const [cf, cy] = [0.126, 0.002];
  // Back half
  g.prof(
    S,
    [
      [-0.12, 0.006, 0.014],
      [-0.128, 0.044, 0.014],
      [-0.1, 0.06, 0.01],
      [0.12, 0.06, 0.01],
      [0.12, 0.05],
      [0.086, 0.034, 0.02],
      [0.074, -0.012, 0.008],
      [-0.08, -0.012, 0.016],
    ],
    0.042,
    { bevel: 0.0085, steps: 4 }
  );
  // The ring, darker inside
  g.prof(S, round(cf, cy, 0.0575), 0.044, { bevel: 0.0045, steps: 3, holes: [round(cf, cy, 0.0385)] });
  g.prof(NIGHT, round(cf, cy, 0.0395), 0.034, { bevel: 0.0008, holes: [round(cf, cy, 0.0355)] });
  g.sides(MINT, round(cf, cy, 0.046), 0.0224, 0.002, { bevel: 0, holes: [round(cf, cy, 0.0438)] });
  if (g.fine)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      for (const s of [-1, 1]) g.disc(INK, s, cf + Math.cos(a) * 0.0496, cy + Math.sin(a) * 0.0496, 0.0224, 0.0013, 8);
    }
  // Clamps that hold the column
  g.post(
    METAL,
    [
      [cy + 0.041, cf, 0.056, 0.03],
      [cy + 0.034, cf, 0.056, 0.03],
      [cy + 0.0305, cf, 0.051, 0.025],
    ],
    0.0122,
    5
  );
  // The cell: glass, light, foot with a handle
  const more = (g.magLen - 1) * 0.05;
  const low = cy - 0.031;
  g.post(
    LIGHT,
    [
      [low, cf, 0.052, 0.024],
      [cy + 0.031, cf, 0.052, 0.024],
    ],
    0.0115,
    5,
    g.cell
  );
  for (const y of [-0.0155, 0, 0.0155])
    g.post(
      NIGHT,
      [
        [cy + y - 0.0011, cf, 0.0536, 0.0256],
        [cy + y + 0.0011, cf, 0.0536, 0.0256],
      ],
      0.0122,
      5,
      g.mag
    );
  g.post(
    GRAPHITE,
    [
      [low + 0.0005, cf, 0.0555, 0.028],
      [low - 0.02, cf, 0.0555, 0.028],
      [low - 0.027, cf, 0.04, 0.042],
      [low - 0.048 - more, cf, 0.036, 0.042],
      [low - 0.053 - more, cf, 0.03, 0.036],
    ],
    0.0115,
    4,
    g.mag
  );
  g.box(MINT, 0, low - 0.032, cf, 0.0412, 0.0032, 0.028, { bevel: 0.0008, into: g.mag });
  // Fork: a thin prong above, a full one below for the hand
  g.prof(
    S,
    [
      [0.15, 0.047, 0.004],
      [0.13, 0.06, 0.004],
      [0.306, 0.06, 0.008],
      [0.334, 0.05, 0.004],
      [0.33, 0.047, 0.003],
      [0.29, 0.049, 0.01],
    ],
    0.034,
    { bevel: 0.0045, steps: 3 }
  );
  g.prof(
    S,
    [
      [0.166, 0.014, 0.004],
      [0.32, 0.012, 0.01],
      [0.334, 0.002, 0.006],
      [0.31, -0.024, 0.012],
      [0.17, -0.03, 0.012],
    ],
    0.04,
    { bevel: 0.009, steps: 4 }
  );
  cover(
    g,
    GRAPHITE,
    [
      [0.188, -0.022, 0.006],
      [0.188, 0.002, 0.006],
      [0.302, 0.002, 0.006],
      [0.3, -0.018, 0.006],
    ],
    0.02,
    0.0014
  );
  g.slots(0.196, 0.292, -0.009, 0.01, 0.0218, 7, 0.005);
  for (const f of [0.196, 0.308]) {
    g.turn(
      METAL,
      0,
      0.032,
      [
        [f - 0.007, 0.0145],
        [f - 0.005, 0.0168],
        [f + 0.005, 0.0168],
        [f + 0.007, 0.0145],
      ],
      26
    );
    g.tube(MINT, 0, 0.032, f - 0.0012, f + 0.0012, 0.0174, 26);
  }
  // The core that turns
  g.tube(NIGHT, 0, 0.032, 0.18, 0.32, 0.0062, 14);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    g.box(LIGHT, Math.cos(a) * 0.0086, 0.032 + Math.sin(a) * 0.0086, 0.252, 0.0036, 0.006, 0.096, { rz: a, bevel: 0.0012, into: g.coil });
  }
  g.turn(
    METAL,
    0,
    0.032,
    [
      [0.314, 0.0125],
      [0.338, 0.0105],
      [0.344, 0.0088],
    ],
    24
  );
  // Tail, lettering, controls
  cover(
    g,
    GRAPHITE,
    [
      [-0.106, 0.012, 0.008],
      [-0.11, 0.04, 0.008],
      [-0.034, 0.04, 0.006],
      [-0.024, 0.012, 0.006],
    ],
    0.021,
    0.0014
  );
  g.print('LUMEN', -0.068, 0.026, 0.0226, 0.0092, CHALK);
  g.print('VX-1', 0.04, 0.042, 0.0212, 0.0062, GRAPHITE);
  g.controls(-0.012, 0.006, 0.0212, 0.05, 0.004);
  g.box(METAL, -0.022, 0.049, 0.03, 0.01, 0.009, 0.02, { bevel: 0.0025, into: g.bolt });
  bow(g, 0.008, -0.01, 0.056, GRAPHITE, 0.013);
  const grip = ergo(g, -0.03, -0.01, 0.27, GRAPHITE, 0.1);
  // Stock: a crescent
  g.prof(
    S,
    [
      [-0.11, 0.05, 0.008],
      [-0.112, 0.012, 0.012],
      [-0.176, 0.006, 0.03],
      [-0.222, -0.05, 0.02],
      [-0.254, -0.064, 0.008],
      [-0.262, 0.0, 0.03],
      [-0.25, 0.05, 0.012],
    ],
    0.032,
    {
      bevel: 0.0085,
      steps: 4,
      holes: [
        [
          [-0.15, 0.034, 0.008],
          [-0.154, 0.024, 0.008],
          [-0.19, 0.016, 0.024],
          [-0.228, -0.026, 0.012],
          [-0.24, -0.024, 0.008],
          [-0.24, 0.034, 0.01],
        ],
      ],
    }
  );
  g.pad(-0.254, -0.064, 0.05, 0.034, 0.018);
  return {
    kind: 'mag',
    bore: 0.032,
    top: 0.0595,
    rail: [-0.095, 0.29],
    barrel: [0.338, 0.362, 0.0074],
    grip,
    fore: [0.25, -0.008, 0.042, 0.042],
    mag: [cf, -0.075],
    sight: 0.02,
    iron: [-0.08, 0.27, 0.032],
    eject: [0.026, 0.045, 0.03],
    throw: 0.018,
    crown: false,
    cell: low,
  };
}

/** Built like a pen: a feather for a stock, an open truss under a needle of a barrel, a split nib at the end. */
export function quill(g: Gun): Spec {
  const S = g.skin;
  g.loft(
    NIGHT,
    [
      [-0.112, 0.041, 0.031, 0.039],
      [0.196, 0.041, 0.031, 0.039],
    ],
    0.011,
    4
  );
  g.prof(
    INK,
    [
      [0.026, 0.036, 0.005],
      [0.026, 0.054, 0.005],
      [0.104, 0.054, 0.005],
      [0.104, 0.036, 0.005],
    ],
    0.004,
    { x: 0.0142, bevel: 0 }
  );
  boltHandle(g, -0.044, 0.043, 0.0096, 0.0105, RUBY);
  // Chassis from the grip to the front, the last third is only struts
  const strut = (a: number, b: number, up: boolean): Pt[] =>
    up
      ? [
          [a, 0.0, 0.003],
          [b, 0.0, 0.003],
          [(a + b) / 2, 0.022, 0.003],
        ]
      : [
          [a, 0.023, 0.003],
          [b, 0.023, 0.003],
          [(a + b) / 2, 0.001, 0.003],
        ];
  g.prof(
    S,
    [
      [-0.112, 0.03, 0.006],
      [-0.1, -0.004, 0.012],
      [-0.03, -0.014, 0.012],
      [0.054, -0.014, 0.006],
      [0.13, -0.014, 0.01],
      [0.2, -0.01, 0.02],
      [0.312, -0.007, 0.004],
      [0.306, 0.031, 0.004],
    ],
    0.038,
    { bevel: 0.0065, steps: 3 }
  );
  g.prof(
    S,
    [
      [0.3, -0.0075, 0.002],
      [0.46, -0.0055, 0.02],
      [0.508, 0.022, 0.006],
      [0.504, 0.031, 0.004],
      [0.3, 0.031, 0.002],
    ],
    0.03,
    {
      bevel: 0.0024,
      steps: 2,
      holes: [
        strut(0.318, 0.35, true),
        strut(0.341, 0.373, false),
        strut(0.364, 0.396, true),
        strut(0.387, 0.419, false),
        strut(0.41, 0.442, true),
        strut(0.433, 0.465, false),
      ],
    }
  );
  g.box(RUBY, 0, 0.0115, 0.386, 0.005, 0.0045, 0.16, { bevel: 0.001 });
  cover(
    g,
    GRAPHITE,
    [
      [0.186, -0.001, 0.006],
      [0.192, 0.02, 0.006],
      [0.298, 0.021, 0.006],
      [0.292, 0.003, 0.006],
    ],
    0.019,
    0.0014
  );
  g.print('QUILL', 0.244, 0.0112, 0.0206, 0.0098, CHALK);
  g.pin(-0.084, 0.012, 0.019, 0.0042);
  g.pin(0.052, 0.012, 0.019, 0.0042);
  // The feather: one calm edge above, a swept one below, slits between the barbs
  const barb = (f: number, l: number): Pt[] => [
    [f, 0.022, 0.0028],
    [f + 0.0095, 0.022, 0.0028],
    [f + 0.0095 - l * 0.62, 0.022 - l, 0.0028],
    [f - l * 0.62, 0.022 - l, 0.0028],
  ];
  g.prof(
    S,
    [
      [-0.1, 0.044, 0.008],
      [-0.1, 0.002, 0.014],
      [-0.158, -0.008, 0.05],
      [-0.27, -0.054, 0.04],
      [-0.338, -0.078, 0.008],
      [-0.35, -0.07, 0.006],
      [-0.35, 0.03, 0.01],
      [-0.33, 0.044, 0.012],
    ],
    0.034,
    {
      bevel: 0.0042,
      steps: 3,
      holes: [barb(-0.146, 0.016), barb(-0.174, 0.029), barb(-0.202, 0.043), barb(-0.23, 0.056), barb(-0.258, 0.069), barb(-0.286, 0.073)],
    }
  );
  g.sides(
    RUBY,
    [
      [-0.336, 0.0285],
      [-0.336, 0.0325],
      [-0.12, 0.0325],
      [-0.112, 0.0285],
    ],
    0.0175,
    0.0012,
    { bevel: 0 }
  );
  g.box(RUBBER, 0, 0.0455, -0.25, 0.028, 0.01, 0.11, { bevel: 0.004 });
  g.pad(-0.35, -0.076, 0.04, 0.036, 0.018);
  bow(g, 0.0, -0.012, 0.054, GRAPHITE, 0.012, 0.034);
  const grip = ergo(g, -0.046, -0.01, 0.2, GRAPHITE, 0.1);
  // Barrel root, then the nib
  g.turn(
    METAL,
    0,
    0.043,
    [
      [0.19, 0.0145],
      [0.226, 0.0135],
      [0.25, 0.0105],
      [0.27, 0.0092],
    ],
    26
  );
  for (const f of [0.312, 0.482]) g.box(GRAPHITE, 0, 0.0365, f, 0.02, 0.02, 0.014, { bevel: 0.003 });
  g.tube(RUBY, 0, 0.043, 0.706, 0.711, 0.0104, 22);
  g.loft(
    BRIGHT,
    [
      [0.711, 0.043, 0.0215, 0.0215],
      [0.738, 0.043, 0.027, 0.0225],
      [0.8, 0.043, 0.0145, 0.0165],
    ],
    0.0075,
    4
  );
  g.box(INK, 0, 0.043, 0.772, 0.0012, 0.0235, 0.05, { bevel: 0 });
  g.box(INK, 0, 0.043, 0.772, 0.0262, 0.0036, 0.042, { bevel: 0.001 });
  for (const s of [-1, 1]) g.disc(INK, s, 0.746, 0.043, 0.0134, 0.0046, 14);
  // Small clear magazine
  const l = 0.056 * g.magLen;
  g.box(GRAPHITE, 0, -0.012, 0.088, 0.0345, 0.012, 0.082, { bevel: 0.003 });
  g.prof(
    { c: 0x5a6872, r: 0.16 },
    [
      [0.054, -0.006],
      [0.058, -0.012 - l, 0.005],
      [0.126, -0.012 - l, 0.005],
      [0.122, -0.006],
    ],
    0.0265,
    { bevel: 0.004, steps: 3, into: g.mag }
  );
  if (g.fine)
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        g.box(BRASS, s * 0.0128, -0.026 - i * 0.0125, 0.081, 0.0026, 0.0086, 0.04, { bevel: 0.0011, into: g.mag });
        g.box({ c: 0xb87345, r: 0.3, m: 0.85 }, s * 0.0127, -0.026 - i * 0.0125, 0.109, 0.0024, 0.0058, 0.014, {
          bevel: 0.0011,
          into: g.mag,
        });
      }
  g.box(RUBBER, 0, -0.016 - l, 0.092, 0.032, 0.011, 0.078, { bevel: 0.0035, into: g.mag });
  g.box(RUBY, 0, -0.0095 - l, 0.092, 0.0276, 0.0026, 0.07, { bevel: 0.0008, into: g.mag });
  return {
    kind: 'bolt',
    bore: 0.043,
    top: 0.0602,
    rail: [-0.1, 0.18],
    barrel: [0.26, 0.801, 0.0078],
    grip,
    fore: [0.25, 0.006, 0.041, 0.044],
    mag: [0.09, -0.05],
    sight: 0.0,
    iron: [-0.08, 0.16, 0.034],
    eject: [0.024, 0.045, 0.066],
    throw: 0,
    crown: false,
  };
}
