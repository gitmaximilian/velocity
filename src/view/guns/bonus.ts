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
  // Frame of the stock: it starts at the foot of the grip and climbs to the shoulder
  g.prof(
    GRAPHITE,
    [
      [-0.04, 0.018, 0.004],
      [-0.052, -0.112, 0.006],
      [-0.076, -0.112, 0.008],
      [-0.13, -0.05, 0.016],
      [-0.222, -0.046, 0.006],
      [-0.222, 0.024, 0.006],
    ],
    0.034,
    {
      bevel: 0.006,
      steps: 2,
      holes: [
        [
          [-0.07, 0.0, 0.006],
          [-0.083, -0.082, 0.006],
          [-0.122, -0.036, 0.014],
          [-0.158, -0.03, 0.008],
          [-0.158, 0.0, 0.006],
        ],
      ],
    }
  );
  cover(
    g,
    NIGHT,
    [
      [-0.214, -0.038, 0.004],
      [-0.214, 0.004, 0.004],
      [-0.172, 0.004, 0.004],
      [-0.172, -0.038, 0.004],
    ],
    0.017,
    0.0035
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
  // Tall block around the barrel, eight sides, a loud seam behind it
  g.loft(
    IRON,
    [
      [0.238, 0.022, 0.064, 0.078],
      [0.286, 0.022, 0.064, 0.078],
      [0.294, 0.022, 0.056, 0.07],
    ],
    0.019,
    1
  );
  g.loft(
    ACID,
    [
      [0.2335, 0.022, 0.0605, 0.0745],
      [0.2385, 0.022, 0.0605, 0.0745],
    ],
    0.018,
    1
  );
  // Its face: a dark dish with a ring of bolts
  g.turn(
    INK,
    0,
    0.026,
    [
      [0.292, 0.0245],
      [0.2965, 0.0245],
      [0.298, 0.022],
    ],
    24
  );
  if (g.fine)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.tube(STEEL, Math.cos(a) * 0.0188, 0.026 + Math.sin(a) * 0.0188, 0.297, 0.302, 0.0032, 6);
    }
  for (const y of [0.034, 0.012])
    g.sides(
      INK,
      [
        [0.25, y - 0.0025],
        [0.25, y + 0.0025],
        [0.272, y + 0.0025],
        [0.272, y - 0.0025],
      ],
      0.0322,
      0.001,
      { bevel: 0 }
    );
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
  const grip = ergo(g, -0.02, -0.012, lean, GRAPHITE, 0.1, RUBBER, 0.042);
  gripMag(g, -0.021, -0.012, lean, 0.17 * g.magLen, 0.025, ACID);
  topRound(g, -0.018, -0.01, 0.032, 0.0045);
  return {
    kind: 'pistol',
    bore: 0.026,
    top: 0.0998,
    rail: [-0.046, 0.256],
    barrel: [0.294, 0.35, 0.0112],
    grip,
    fore: [0.16, -0.002, 0.046, 0.04],
    mag: [-0.034, -0.14],
    sight: 0.0,
    iron: [-0.034, 0.244, 0.03],
    eject: [0.03, 0.042, 0.05],
    throw: 0.036,
  };
}

/** Open all over: a thick barrel behind clasps, a guard that slants forward, a high bridge, a frame that ties stock and grip. */
export function lumen(g: Gun): Spec {
  const S = g.skin;
  const bore = 0.029;
  // Body and stock, with a long opening for the barrel
  g.prof(
    S,
    [
      [-0.292, -0.05, 0.005],
      [-0.298, 0.044, 0.006],
      [-0.27, 0.052, 0.006],
      [-0.12, 0.0585, 0.006],
      [0.17, 0.0605, 0.004],
      [0.172, 0.01, 0.004],
      [0.15, -0.01, 0.005],
      [-0.1, -0.014, 0.006],
      [-0.2, -0.014, 0.012],
      [-0.232, -0.046, 0.006],
    ],
    0.042,
    {
      bevel: 0.005,
      steps: 2,
      holes: [
        [
          [-0.018, 0.0095, 0.004],
          [-0.006, 0.0465, 0.004],
          [0.156, 0.0465, 0.003],
          [0.156, 0.0095, 0.003],
        ],
      ],
    }
  );
  g.tube(IRON, 0, bore, -0.03, 0.31, 0.0142, 26);
  for (const a of [0, Math.PI])
    g.box(LIGHT, Math.cos(a) * 0.0143, bore, 0.066, 0.0009, 0.0018, 0.13, { rz: a, bevel: 0.0003, into: g.coil });
  // Clasps over the opening
  for (const f of [0.018, 0.05, 0.082])
    g.sides(
      S,
      [
        [f, 0.004, 0.003],
        [f + 0.019, 0.053, 0.003],
        [f + 0.032, 0.053, 0.003],
        [f + 0.013, 0.004, 0.003],
      ],
      0.0245,
      0.0062,
      { bevel: 0.0022, steps: 2 }
    );
  for (const f of [0.018, 0.05, 0.082])
    for (const [k, y] of [
      [0.0085, 0.0095],
      [0.0238, 0.0475],
    ])
      g.pin(f + k, y, 0.0245, 0.0021, STEEL);
  g.sides(
    INK,
    [
      [-0.104, 0.0505, 0.002],
      [-0.102, 0.0545, 0.002],
      [0.002, 0.0555, 0.002],
      [0.0, 0.0515, 0.002],
    ],
    0.0214,
    0.001,
    { bevel: 0 }
  );
  // Dark shield on the body, a lighter frame around it
  g.sides(
    S,
    [
      [-0.142, -0.001, 0.005],
      [-0.124, 0.047, 0.005],
      [-0.034, 0.047, 0.005],
      [-0.052, -0.001, 0.005],
    ],
    0.0236,
    0.004,
    { bevel: 0.0018 }
  );
  g.sides(
    GRAPHITE,
    [
      [-0.133, 0.004, 0.004],
      [-0.119, 0.042, 0.004],
      [-0.043, 0.042, 0.004],
      [-0.057, 0.004, 0.004],
    ],
    0.0254,
    0.003,
    {
      bevel: 0.0014,
      steps: 2,
    }
  );
  g.print('LUMEN', -0.088, 0.0235, 0.0258, 0.0086, FOG);
  g.print('VX-1', -0.24, 0.008, 0.0214, 0.0062, FOG);
  g.sides(
    INK,
    [
      [-0.216, 0.028, 0.003],
      [-0.212, 0.036, 0.003],
      [-0.158, 0.038, 0.003],
      [-0.162, 0.03, 0.003],
    ],
    0.0214,
    0.001,
    { bevel: 0 }
  );
  // Cheek rest, lower corner, pad
  g.prof(
    GRAPHITE,
    [
      [-0.294, 0.04, 0.004],
      [-0.288, 0.064, 0.006],
      [-0.176, 0.068, 0.006],
      [-0.152, 0.052, 0.004],
    ],
    0.037,
    { bevel: 0.0065, steps: 3 }
  );
  g.prof(
    GRAPHITE,
    [
      [-0.292, -0.058, 0.004],
      [-0.294, -0.022, 0.004],
      [-0.236, -0.018, 0.005],
      [-0.214, -0.028, 0.004],
      [-0.224, -0.052, 0.005],
    ],
    0.047,
    {
      bevel: 0.0048,
      steps: 2,
    }
  );
  g.pad(-0.295, -0.057, 0.048, 0.04, 0.014);
  // Guard: roof far back, foot far forward, a corner that points at the body
  g.prof(
    GRAPHITE,
    [
      [0.128, 0.008, 0.004],
      [0.158, 0.06, 0.006],
      [0.238, 0.0635, 0.006],
      [0.25, 0.056, 0.004],
      [0.302, -0.046, 0.004],
      [0.292, -0.056, 0.004],
      [0.164, -0.048, 0.006],
      [0.152, -0.02, 0.006],
    ],
    0.054,
    { bevel: 0.008, steps: 3 }
  );
  for (const f of [0.168, 0.214]) {
    const at = (y: number, w: number): Pt => [f + (y > 0 ? 0 : 0.012) + w, y, 0.002];
    g.sides(IRON, [at(-0.043, 0), at(-0.012, 0), at(0.058, 0), at(0.058, 0.013), at(-0.012, 0.013), at(-0.043, 0.013)], 0.0294, 0.004, {
      bevel: 0.0016,
    });
    for (const [k, y] of [
      [0.0065, 0.049],
      [0.0185, -0.036],
    ])
      g.pin(f + k, y, 0.0296, 0.003, STEEL);
  }
  for (const [f, y, w] of [
    [0.187, 0.045, 0.02],
    [0.186, 0.022, 0.022],
    [0.234, 0.045, 0.012],
    [0.234, 0.022, 0.022],
  ])
    g.sides(
      INK,
      [
        [f, y - 0.0032, 0.002],
        [f + 0.002, y + 0.0032, 0.002],
        [f + w, y + 0.0032, 0.002],
        [f + w - 0.002, y - 0.0032, 0.002],
      ],
      0.0274,
      0.001,
      { bevel: 0 }
    );
  for (const s of [-1, 1]) g.tube(IRON, s * 0.0135, -0.03, 0.166, 0.286, 0.0155, 18);
  g.box(FOG, 0, -0.0575, 0.23, 0.021, 0.007, 0.104, { bevel: 0.0022 });
  if (g.fine) for (let i = 0; i < 8; i++) g.box(INK, 0, -0.0612, 0.186 + i * 0.0125, 0.0216, 0.0026, 0.0045, { bevel: 0 });
  // Barrel in front of it and a square muzzle with collars
  g.turn(
    IRON,
    0,
    bore,
    [
      [0.27, 0.0128],
      [0.356, 0.0128],
      [0.358, 0.0172],
      [0.366, 0.0172],
      [0.368, 0.0152],
      [0.374, 0.0152],
      [0.376, 0.0182],
      [0.384, 0.0182],
    ],
    26
  );
  g.prof(
    IRON,
    [
      [0.382, bore - 0.017, 0.004],
      [0.382, bore + 0.017, 0.004],
      [0.428, bore + 0.017, 0.005],
      [0.434, bore + 0.01, 0.003],
      [0.434, bore - 0.01, 0.003],
      [0.428, bore - 0.017, 0.005],
    ],
    0.034,
    {
      bevel: 0.0055,
      steps: 2,
      holes: [leaning(0.395, 0.008, bore - 0.009, bore + 0.009, 0, 0.002), leaning(0.411, 0.011, bore - 0.009, bore + 0.009, 0, 0.002)],
    }
  );
  // Bridge: tall block in front, a straight bar, a slope down to the body
  g.prof(
    GRAPHITE,
    [
      [-0.082, 0.055, 0.003],
      [-0.054, 0.09, 0.004],
      [-0.04, 0.0985, 0.003],
      [0.222, 0.0985, 0.003],
      [0.238, 0.088, 0.004],
      [0.238, 0.058, 0.003],
    ],
    0.029,
    {
      bevel: 0.0036,
      steps: 2,
      holes: [
        [
          [-0.05, 0.0655, 0.003],
          [-0.034, 0.0865, 0.004],
          [0.178, 0.0865, 0.004],
          [0.182, 0.0655, 0.003],
        ],
      ],
    }
  );
  g.prof(
    IRON,
    [
      [0.188, 0.06, 0.003],
      [0.186, 0.094, 0.004],
      [0.226, 0.094, 0.004],
      [0.244, 0.084, 0.004],
      [0.246, 0.06, 0.003],
    ],
    0.037,
    { bevel: 0.0048, steps: 2 }
  );
  g.sides(
    INK,
    [
      [0.2, 0.068, 0.002],
      [0.2, 0.084, 0.002],
      [0.209, 0.084, 0.002],
      [0.209, 0.068, 0.002],
    ],
    0.0188,
    0.001,
    { bevel: 0 }
  );
  g.sides(
    INK,
    [
      [0.217, 0.068, 0.002],
      [0.217, 0.084, 0.002],
      [0.226, 0.082, 0.002],
      [0.226, 0.068, 0.002],
    ],
    0.0188,
    0.001,
    { bevel: 0 }
  );
  g.box(METAL, 0, 0.069, 0.092, 0.016, 0.013, 0.012, { rx: 0.35, bevel: 0.003, into: g.bolt });
  g.box(MINT, 0, 0.066, -0.052, 0.031, 0.009, 0.012, { rx: -0.6, bevel: 0.002 });
  // Trigger in a wide angular frame
  g.prof(
    S,
    [
      [0.108, -0.006, 0.004],
      [0.082, -0.05, 0.005],
      [0.066, -0.058, 0.004],
      [-0.03, -0.046, 0.006],
      [-0.03, -0.006, 0.003],
    ],
    0.022,
    {
      bevel: 0.0038,
      steps: 2,
      holes: [
        [
          [0.084, -0.0125, 0.004],
          [0.067, -0.044, 0.005],
          [-0.004, -0.0365, 0.006],
          [-0.008, -0.0125, 0.004],
        ],
      ],
    }
  );
  g.blade(0.026, -0.012);
  g.controls(-0.03, -0.003, 0.0214, 0.05, -0.002);
  // Strut from the stock down to the foot of the grip
  const slot = (t: number, l: number): Pt[] => {
    const at = (d: number, o: number): Pt => [-0.176 + 0.62 * d + 0.78 * o, -0.02 - 0.78 * d + 0.62 * o, 0.0022];
    return [at(t, -0.0042), at(t, 0.0042), at(t + l, 0.0042), at(t + l, -0.0042)];
  };
  g.prof(
    S,
    [
      [-0.142, -0.008, 0.005],
      [-0.206, -0.008, 0.005],
      [-0.134, -0.112, 0.005],
      [-0.126, -0.12, 0.004],
      [-0.082, -0.112, 0.004],
      [-0.09, -0.094, 0.004],
    ],
    0.029,
    { bevel: 0.0045, steps: 2, holes: [slot(0.008, 0.018), slot(0.036, 0.034)] }
  );
  const lean = 0.42;
  const grip = ergo(g, -0.036, -0.01, lean, GRAPHITE, 0.1, RUBBER, 0.035);
  gripMag(g, -0.037, -0.01, lean, 0.17 * g.magLen, 0.0245, MINT);
  topRound(g, -0.032, -0.008, 0.032, 0.0042);
  return {
    kind: 'pistol',
    bore,
    top: 0.0983,
    rail: [-0.036, 0.218],
    barrel: [0.34, 0.434, 0.0098],
    grip,
    fore: [0.215, -0.012, 0.055, 0.056],
    mag: [-0.07, -0.13],
    sight: 0.0,
    iron: [-0.026, 0.206, 0.03],
    eject: [0.028, 0.045, -0.02],
    throw: 0.018,
    crown: false,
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
      [0.236, 0.062, 0.004],
      [0.25, 0.052, 0.004],
      [0.236, 0.026, 0.003],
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
      [0.24, -0.016, 0.006],
      [0.262, 0.012, 0.006],
      [0.258, 0.03, 0.004],
    ],
    0.052,
    { bevel: 0.006, steps: 2, holes: g.slotHoles(0.17, 0.234, 0.007, 0.011, 3, 0.008) }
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
  // Two folded legs of bare metal, drilled, with feet and a clamp at the hinge
  for (const s of [-1, 1]) {
    const x = s * 0.0245;
    g.box(IRON, x, 0.004, 0.262, 0.015, 0.03, 0.05, { bevel: 0.004 });
    g.prof(
      FOG,
      [
        [0.236, -0.012, 0.004],
        [0.236, 0.017, 0.004],
        [0.316, 0.016, 0.003],
        [0.316, -0.012, 0.003],
      ],
      0.013,
      { x, bevel: 0.003, steps: 2 }
    );
    g.prof(
      BRIGHT,
      [
        [0.31, -0.008, 0.003],
        [0.31, 0.0125, 0.003],
        [0.44, 0.0105, 0.003],
        [0.44, -0.0085, 0.003],
      ],
      0.009,
      {
        x,
        bevel: 0.0022,
        steps: 2,
        holes: [0.336, 0.36, 0.384, 0.408].map((f): Pt[] => [
          [f - 0.007, -0.0035, 0.003],
          [f + 0.007, -0.0035, 0.003],
          [f + 0.007, 0.007, 0.003],
          [f - 0.007, 0.007, 0.003],
        ]),
      }
    );
    g.prof(
      IRON,
      [
        [0.436, -0.018, 0.003],
        [0.432, 0.015, 0.003],
        [0.446, 0.015, 0.003],
        [0.456, -0.018, 0.003],
      ],
      0.013,
      { x, bevel: 0.003 }
    );
    g.disc(STEEL, s, 0.262, 0.004, 0.032, 0.0066, 14);
  }
  // Clamp where the barrel leaves the receiver
  g.prof(
    GRAPHITE,
    [
      [0.206, 0.022, 0.003],
      [0.206, 0.0605, 0.004],
      [0.244, 0.0605, 0.004],
      [0.25, 0.022, 0.003],
    ],
    0.045,
    { bevel: 0.0055, steps: 2 }
  );
  if (g.fine)
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) g.box(METAL, s * 0.0238, 0.041, 0.216 + i * 0.0115, 0.004, 0.02, 0.006, { bevel: 0.0014 });
  g.box(RUBY, 0, 0.0225, 0.176, 0.0534, 0.003, 0.03, { bevel: 0.0006 });
  // Ribs wound around the barrel
  const [from, to, ribs] = [0.232, 0.688, g.fine ? 4 : 2];
  const n = g.fine ? 40 : 16;
  const r = 0.0146;
  const step = (to - from) / n;
  const turn = (Math.PI * 2 * 1.6) / n;
  g.tube(IRON, 0, bore, 0.2, 0.7, 0.0138, 20);
  for (let k = 0; k < ribs; k++)
    for (let i = 0; i < n; i++) {
      const a = (k / ribs) * Math.PI * 2 + i * turn;
      const slope = Math.atan((turn * r) / step);
      // The box lies on top of the barrel first, then turns around it
      g.box(STEEL, Math.cos(a) * r, bore + Math.sin(a) * r, from + (i + 0.5) * step, 0.0052, 0.0082, step * 1.12, {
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
      [0.244, 0.0195],
      [0.256, 0.0195],
      [0.262, 0.0165],
      [0.27, 0.0165],
    ],
    24
  );
  g.tube(IRON, 0, bore, 0.676, 0.7, 0.0175, 22);
  g.tube(RUBY, 0, bore, 0.7, 0.7035, 0.0162, 22);
  // Heavy square brake, open on both sides
  const [y0, y1] = [bore - 0.0205, bore + 0.0185];
  g.prof(
    IRON,
    [
      [0.7035, y0, 0.004],
      [0.7035, y1, 0.004],
      [0.79, y1, 0.005],
      [0.806, y1 - 0.007, 0.004],
      [0.806, y0 + 0.007, 0.004],
      [0.79, y0, 0.005],
    ],
    0.042,
    {
      bevel: 0.0045,
      steps: 2,
      holes: [leaning(0.732, 0.016, y0 + 0.009, y1 - 0.009, 0.004), leaning(0.762, 0.022, y0 + 0.009, y1 - 0.009, 0.004)],
    }
  );
  for (let i = 0; i < 3; i++) g.box(INK, 0, y1, 0.722 + i * 0.012, 0.018, 0.0012, 0.005, { bevel: 0 });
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
          [-0.142, 0.031, 0.004],
          [-0.146, 0.013, 0.005],
          [-0.18, 0.007, 0.012],
          [-0.212, -0.012, 0.005],
          [-0.212, 0.031, 0.005],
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
    rail: [-0.1, 0.234],
    barrel: [0.26, 0.806, 0.0078],
    grip,
    fore: [0.206, 0.0, 0.053, 0.042],
    mag: [0.1, -0.06],
    sight: 0.0,
    iron: [-0.08, 0.17, 0.034],
    eject: [0.024, 0.047, 0.06],
    throw: 0,
    crown: false,
  };
}
