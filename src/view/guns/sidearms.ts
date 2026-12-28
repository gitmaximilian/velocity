import { BRASS, BRIGHT, CHALK, FOG, INK, METAL, STEEL, type Gun, type Spec } from './Gun';
import { band, cover, GRAPHITE, NIGHT, RUBBER, SIGNAL, topRound } from './kit';
import type { Paint } from '../../maps/Baker';
import type { Pt } from './Mesher';

/** Frame and barrel of the revolver. */
export const NICKEL: Paint = { c: 0x7d868e, r: 0.27, m: 0.62 };
const VIOLET: Paint = { c: 0x8a5cff, r: 0.4 };

interface PistolShape {
  frame: Paint;
  panel: Paint;
  /** Front end of the frame. */
  f1: number;
  /** Lean and length of the grip. */
  lean?: number;
  len?: number;
  /** How far the magazine reaches out below. */
  mag?: number;
  foot: Paint;
  w?: number;
  square?: boolean;
}

/** Frame, bow, grip with panels and magazine. The slide is up to each pistol. */
function frame(g: Gun, o: PistolShape): [number, number, number] {
  const w = o.w ?? 0.0275;
  const lean = o.lean ?? 0.27;
  const len = o.len ?? 0.112;
  const k = Math.tan(lean);
  const at = (d: number, off: number, r?: number): Pt => [-0.018 - d * k + off, 0.012 - d, r];
  g.prof(
    o.frame,
    [
      [-0.062, 0.0245, 0.003],
      [-0.066, 0.017, 0.004],
      at(0.012, -0.031, 0.01),
      at(0.03, -0.0245, 0.016),
      at(0.066, -0.0285, 0.03),
      at(len, -0.0245, 0.006),
      at(len + 0.003, 0.0265, 0.005),
      at(0.076, 0.0225, 0.014),
      at(0.05, 0.0265, 0.012),
      at(0.028, 0.0245, 0.012),
      [0.022, 0.004, 0.004],
      [o.f1 - 0.01, 0.003, 0.006],
      [o.f1, 0.012, 0.004],
      [o.f1, 0.0245, 0.002],
    ],
    w,
    { bevel: 0.0078, steps: 4 }
  );
  // Bow, squared in front like on a duty pistol
  const h = 0.036;
  g.prof(
    o.frame,
    [
      [0.012, 0.016],
      [0.01, -h * 0.62, 0.008],
      [0.022, -h, 0.012],
      [0.066, -h, 0.008],
      [0.076, -h * 0.6, 0.006],
      [0.074, 0.016],
    ],
    0.0135,
    {
      bevel: 0.0024,
      steps: 2,
      holes: [
        [
          [0.0165, 0.001],
          [0.0155, -h * 0.55, 0.008],
          [0.025, -h + 0.0062, 0.008],
          [0.0625, -h + 0.0062, 0.006],
          [0.0698, -h * 0.55, 0.006],
          [0.0685, 0.001],
        ],
      ],
    }
  );
  g.blade(0.044, 0.004, INK);
  if (g.fine) {
    g.sides(
      o.panel,
      [
        at(0.03, 0.0165, 0.006),
        at(0.052, 0.0185, 0.008),
        at(len - 0.01, 0.018, 0.005),
        at(len - 0.008, -0.0175, 0.005),
        at(0.066, -0.021, 0.01),
        at(0.032, -0.0165, 0.006),
      ],
      w / 2 + 0.0011,
      0.003,
      { bevel: 0.0008 }
    );
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 4; j++) {
        const d = 0.038 + i * 0.0074;
        if (d > len - 0.014) break;
        const c = -0.018 - d * k + (j - 1.5) * 0.0072 + (i % 2 ? 0.0018 : -0.0018);
        for (const s of [-1, 1])
          g.box(o.panel, s * (w / 2 + 0.0012), 0.012 - d, c, 0.0016, 0.0034, 0.0034, { rx: Math.PI / 4, bevel: 0.0007 });
      }
    // Slide stop, magazine button, takedown lever, rail in front
    for (const s of [-1, 1]) g.box(METAL, s * (w / 2 + 0.0006), 0.0165, 0.012, 0.0022, 0.0044, 0.026, { bevel: 0.0008 });
    g.disc(METAL, -1, 0.007, -0.004, w / 2 + 0.0018, 0.0048, 14);
    g.pin(-0.044, 0.014, w / 2 - 0.0006, 0.0026, STEEL);
    g.pin(0.05, 0.0125, w / 2 - 0.0002, 0.0026, STEEL);
    for (let i = 0; i < 3; i++)
      if (0.094 + i * 0.011 < o.f1 - 0.004) g.box(INK, 0, 0.0036, 0.094 + i * 0.011, w * 0.8, 0.0028, 0.0045, { bevel: 0.0004 });
    g.print(String(2100 + Math.round(o.f1 * 9000)), 0.108, 0.0145, w / 2 - 0.0001, 0.0036, FOG, 1);
  }
  // Magazine
  const d = len + Math.max(o.mag ?? 0, 0.003) + (g.magLen - 1) * 0.07;
  const c = at(d, 0);
  g.prof(GRAPHITE, [at(0.03, 0.014), at(d, 0.016), at(d, -0.017), at(0.03, -0.015)], 0.0212, { bevel: 0.003, into: g.mag });
  if (g.fine && d > len + 0.02)
    for (let i = 0; i * 0.0082 < d - len - 0.012; i++)
      for (const s of [-1, 1])
        g.box(BRASS, s * 0.0099, 0.012 - len - 0.009 - i * 0.0082, at(len + 0.009 + i * 0.0082, 0)[0], 0.0024, 0.0044, 0.019, {
          rx: 0.18,
          bevel: 0.0008,
          into: g.mag,
        });
  g.box(o.foot, 0, c[1] - 0.0055, c[0] + 0.002, w + 0.0015, 0.012, 0.0535, { rx: 0.1, bevel: 0.0042, into: g.mag });
  topRound(g, at(0.0, 0)[0] + 0.004, 0.0165, 0.034, 0.0046);
  return [-0.018, 0.006, lean];
}

/** Slide with cuts at the back and front, a port with the barrel in it, extractor. */
function slide(
  g: Gun,
  p: Paint,
  f1: number,
  o: {
    h?: number;
    w?: number;
    y?: number;
    nose?: number;
    bevel?: number;
    steps?: number;
    back?: number;
    front?: number;
    holes?: Pt[][];
  } = {}
): void {
  const y0 = o.y ?? 0.0245;
  const h = o.h ?? 0.03;
  const w = o.w ?? 0.0265;
  const y1 = y0 + h;
  const nose = o.nose ?? 0.008;
  const into = g.bolt;
  g.prof(
    p,
    [
      [-0.064, y0, 0.001],
      [-0.066, y0 + h * 0.4, 0.003],
      [-0.062, y1, 0.004],
      [f1 - nose, y1, 0.004],
      [f1, y1 - nose, 0.004],
      [f1, y0, 0.001],
    ],
    w,
    { bevel: o.bevel ?? 0.0052, steps: o.steps ?? 3, into, holes: o.holes }
  );
  if (!g.fine) return;
  const cuts = (from: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const f = from + i * 0.0056;
      g.sides(
        INK,
        [
          [f - 0.0036, y0 + 0.0025],
          [f - 0.001, y0 + 0.0025],
          [f + 0.0036, y1 - 0.007],
          [f + 0.001, y1 - 0.007],
        ],
        w / 2 + 0.0003,
        0.001,
        { bevel: 0, into }
      );
    }
  };
  cuts(-0.053, o.back ?? 6);
  cuts(f1 - 0.032, o.front ?? 4);
  // Port on the right with the bright barrel hood
  g.prof(
    INK,
    [
      [0.03, y1 - 0.0155, 0.0015],
      [0.03, y1 + 0.0004],
      [0.074, y1 + 0.0004],
      [0.074, y1 - 0.0155, 0.0015],
    ],
    w * 0.56,
    { x: w * 0.235, bevel: 0.002, into }
  );
  g.box(BRIGHT, w * 0.235, y1 - 0.0062, 0.0525, w * 0.5, 0.0128, 0.038, { bevel: 0.0028 });
  g.box(METAL, w / 2, y1 - 0.0175, 0.0225, 0.0018, 0.0032, 0.017, { bevel: 0.0005, into });
  g.box(INK, 0, y0 + h * 0.5, -0.0655, w * 0.5, h * 0.5, 0.002, { bevel: 0.0008, into });
}

/** Halden's starter: white frame, dark square slide, nothing that is not needed. */
export function pip(g: Gun): Spec {
  const grip = frame(g, { frame: g.skin, panel: GRAPHITE, f1: 0.132, foot: SIGNAL });
  slide(g, GRAPHITE, 0.134);
  g.sides(
    g.skin,
    [
      [-0.022, 0.0405],
      [-0.022, 0.0425],
      [0.024, 0.0425],
      [0.024, 0.0405],
    ],
    0.0136,
    0.001,
    { bevel: 0, into: g.bolt }
  );
  g.print('PIP', 0.001, 0.0325, 0.01325, 0.0078, CHALK, -1, g.bolt);
  g.print('18', 0.001, 0.0325, 0.01325, 0.0078, CHALK, 1, g.bolt);
  band(
    g,
    SIGNAL,
    [
      [0.088, 0.0082],
      [0.0925, 0.0082],
      [0.0985, 0.021],
      [0.094, 0.021],
    ],
    0.01375
  );
  g.turn(
    METAL,
    0,
    0.0425,
    [
      [0.12, 0.0078],
      [0.1405, 0.0078],
      [0.142, 0.007],
      [0.142, 0.005],
      [0.13, 0.005],
      [0.13, 0],
    ],
    20
  );
  g.turn(
    STEEL,
    0,
    0.0305,
    [
      [0.1, 0.0052],
      [0.1355, 0.0052],
      [0.1365, 0.004],
      [0.1365, 0],
    ],
    14
  );
  return {
    kind: 'pistol',
    bore: 0.0425,
    top: 0.0545,
    rail: null,
    barrel: [0.12, 0.142, 0.0066],
    grip,
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [-0.04, -0.09],
    sight: 0.0,
    iron: [-0.046, 0.12, 0.008],
    eject: [0.016, 0.05, 0.05],
    throw: 0.034,
    crown: false,
  };
}

/** Nox's masterpiece: slim slide, long square can, violet line. Silent. */
export function nightjar(g: Gun): Spec {
  const S = g.skin;
  const grip = frame(g, { frame: S, panel: RUBBER, f1: 0.138, foot: NIGHT, lean: 0.23, len: 0.114, w: 0.0268 });
  slide(g, NIGHT, 0.14, { h: 0.0285, w: 0.0252, bevel: 0.0066, steps: 5, front: 0, back: 7 });
  g.box(INK, 0, 0.0535, 0.085, 0.0085, 0.0012, 0.06, { bevel: 0, into: g.bolt });
  g.prof(
    STEEL,
    [
      [-0.068, 0.03],
      [-0.074, 0.044, 0.003],
      [-0.08, 0.05, 0.003],
      [-0.074, 0.053, 0.003],
      [-0.064, 0.046],
      [-0.06, 0.032],
    ],
    0.0085,
    { bevel: 0.002, steps: 2 }
  );
  g.print('NIGHTJAR', -0.004, 0.0385, 0.0126, 0.0052, FOG, -1, g.bolt);
  g.print('N-1', 0.004, 0.0315, 0.0126, 0.0052, FOG, 1, g.bolt);
  // The can
  const y = 0.0395;
  g.turn(
    METAL,
    0,
    y,
    [
      [0.136, 0.0085],
      [0.143, 0.0085],
      [0.144, 0.0108],
      [0.152, 0.0108],
    ],
    24
  );
  g.loft(
    NIGHT,
    [
      [0.15, y, 0.0265, 0.0275],
      [0.154, y, 0.029, 0.03],
      [0.292, y, 0.029, 0.03],
      [0.297, y, 0.0255, 0.0265],
    ],
    0.0082,
    5
  );
  if (g.fine) {
    for (let i = 0; i < 7; i++)
      g.sides(
        INK,
        [
          [0.176 + i * 0.0135, y - 0.0052, 0.0012],
          [0.1795 + i * 0.0135, y - 0.0052, 0.0012],
          [0.1835 + i * 0.0135, y + 0.0052, 0.0012],
          [0.18 + i * 0.0135, y + 0.0052, 0.0012],
        ],
        0.01475,
        0.001,
        { bevel: 0 }
      );
    g.loft(
      VIOLET,
      [
        [0.1605, y, 0.0296, 0.0306],
        [0.1645, y, 0.0296, 0.0306],
      ],
      0.0084,
      5
    );
    g.turn(
      INK,
      0,
      y,
      [
        [0.2965, 0.0068],
        [0.2975, 0.0068],
        [0.2975, 0],
      ],
      20
    );
  }
  return {
    kind: 'pistol',
    bore: y,
    top: 0.053,
    rail: null,
    barrel: [0.12, 0.2975, 0.0066],
    grip,
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [-0.04, -0.09],
    sight: 0.0,
    iron: [-0.046, 0.126, 0.008],
    eject: [0.016, 0.048, 0.05],
    throw: 0.034,
    crown: false,
  };
}

/** Orsa's hand cannon: a heavy frame, six deep chambers, a vented rib and a walnut grip. */
export function baron(g: Gun): Spec {
  const W = g.skin;
  const M = NICKEL;
  // Frame around the cylinder
  g.prof(
    M,
    [
      [-0.05, 0.062, 0.014],
      [-0.058, 0.026, 0.012],
      [-0.044, 0.002, 0.01],
      [0.0, -0.006, 0.008],
      [0.096, -0.004, 0.006],
      [0.104, 0.006, 0.004],
      [0.104, 0.074, 0.003],
      [-0.024, 0.074, 0.014],
    ],
    0.026,
    {
      bevel: 0.0055,
      steps: 3,
      holes: [
        [
          [0.013, 0.006, 0.003],
          [0.013, 0.0635, 0.003],
          [0.079, 0.0635, 0.003],
          [0.079, 0.006, 0.003],
        ],
      ],
    }
  );
  cover(
    g,
    M,
    [
      [-0.044, 0.02, 0.01],
      [-0.04, 0.05, 0.01],
      [-0.022, 0.06, 0.008],
      [0.004, 0.058, 0.006],
      [0.004, 0.012, 0.006],
      [-0.034, 0.01, 0.008],
    ],
    0.013,
    0.0013,
    [
      [-0.034, 0.026],
      [-0.004, 0.018],
    ]
  );
  // Round barrel, slim lug under it, vented rib on top
  g.turn(
    M,
    0,
    0.0506,
    [
      [0.1, 0.0165],
      [0.104, 0.0165],
      [0.112, 0.0142],
      [0.222, 0.0134],
      [0.2255, 0.0148],
      [0.236, 0.0148],
      [0.238, 0.0134],
      [0.238, 0.0076],
      [0.224, 0.0076],
      [0.224, 0],
    ],
    30
  );
  g.prof(
    M,
    [
      [0.1, 0.046],
      [0.1, 0.004, 0.004],
      [0.128, 0.006, 0.008],
      [0.2, 0.017, 0.012],
      [0.219, 0.03, 0.008],
      [0.222, 0.046],
    ],
    0.0185,
    { bevel: 0.0062, steps: 5 }
  );
  g.prof(
    M,
    [
      [0.012, 0.068],
      [0.012, 0.0785, 0.002],
      [0.232, 0.0785, 0.002],
      [0.232, 0.062],
    ],
    0.0105,
    { bevel: 0.0012 }
  );
  g.slots(0.112, 0.222, 0.0705, 0.0058, 0.0055, 6, 0.002);
  if (g.fine) for (let i = 0; i < 22; i++) g.box(INK, 0, 0.079, 0.02 + i * 0.0092, 0.0085, 0.0008, 0.003, { bevel: 0 });
  g.print('BARON', 0.15, 0.0265, 0.0093, 0.0086, INK);
  // Cylinder
  const y = 0.035;
  g.turn(
    M,
    0,
    y,
    [
      [0.015, 0.0225],
      [0.017, 0.0252],
      [0.066, 0.0252],
      [0.076, 0.0222],
      [0.077, 0.02],
      [0.077, 0],
    ],
    36,
    g.mag
  );
  g.turn(
    STEEL,
    0,
    y,
    [
      [0.0135, 0],
      [0.0135, 0.0225],
      [0.0152, 0.0225],
    ],
    36,
    g.mag
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 2;
    const [cx, cy] = [Math.cos(a) * 0.0156, y + Math.sin(a) * 0.0156];
    g.turn(
      BRASS,
      cx,
      cy,
      [
        [0.0118, 0],
        [0.0118, 0.0066],
        [0.0138, 0.0066],
      ],
      16,
      g.mag
    );
    g.turn(
      METAL,
      cx,
      cy,
      [
        [0.0113, 0],
        [0.0113, 0.0024],
        [0.012, 0.0024],
      ],
      10,
      g.mag
    );
    g.turn(
      INK,
      cx,
      cy,
      [
        [0.0768, 0.0058],
        [0.0776, 0.0058],
        [0.0776, 0],
      ],
      14,
      g.mag
    );
    const b = a + Math.PI / 6;
    g.box(INK, Math.cos(b) * 0.0248, y + Math.sin(b) * 0.0248, 0.056, 0.0088, 0.0034, 0.042, {
      rz: b + Math.PI / 2,
      bevel: 0.0014,
      into: g.mag,
    });
    g.box(INK, Math.cos(b) * 0.0249, y + Math.sin(b) * 0.0249, 0.0235, 0.0052, 0.0018, 0.006, {
      rz: b + Math.PI / 2,
      bevel: 0.0005,
      into: g.mag,
    });
  }
  g.tube(STEEL, 0, 0.0185, 0.084, 0.196, 0.0042, 14);
  // Hammer with a wide spur, just below the notch of the rear sight
  g.prof(
    BRIGHT,
    [
      [-0.042, 0.048],
      [-0.05, 0.0655, 0.006],
      [-0.072, 0.0782, 0.004],
      [-0.068, 0.0837, 0.003],
      [-0.044, 0.0765, 0.01],
      [-0.03, 0.056],
    ],
    0.0092,
    { bevel: 0.0024, steps: 2, into: g.bolt }
  );
  g.box(BRIGHT, 0, 0.0805, -0.063, 0.0145, 0.005, 0.014, { rx: -0.55, bevel: 0.002, into: g.bolt });
  g.guardBow(0.006, -0.003, 0.066, 0.038, M, 0.013);
  // Walnut grip with a flare at the bottom and a gold medal
  const k = (d: number, o: number, r: number): Pt => [-0.03 - d * 0.42 + o, 0.024 - d, r];
  g.prof(
    W,
    [
      k(-0.012, -0.006, 0.01),
      k(-0.004, 0.022, 0.01),
      k(0.03, 0.022, 0.014),
      k(0.052, 0.027, 0.014),
      k(0.084, 0.0225, 0.02),
      k(0.13, 0.034, 0.008),
      k(0.137, -0.026, 0.01),
      k(0.09, -0.028, 0.04),
      k(0.04, -0.0225, 0.03),
      k(0.008, -0.03, 0.012),
    ],
    0.0365,
    { bevel: 0.0135, steps: 5 }
  );
  if (g.fine)
    for (const s of [-1, 1]) {
      g.disc(BRASS, s, -0.044, -0.006, 0.0188, 0.0062, 20);
      for (let i = 0; i < 9; i++)
        for (const q of [0.5, -0.5])
          g.box(INK, s * 0.0183, -0.034 - i * 0.0068, -0.053 - i * 0.0029, 0.0008, 0.0011, 0.031, { rx: q, bevel: 0 });
    }
  return {
    kind: 'cylinder',
    bore: 0.0506,
    top: 0.0785,
    rail: null,
    barrel: [0.2, 0.237, 0.0074],
    grip: [-0.036, 0.006, 0.4],
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [0.046, 0.035],
    sight: 0.0,
    iron: [-0.018, 0.216, 0.0135],
    eject: [0.02, 0.05, 0.03],
    throw: 0.006,
    hinge: [0.006, 0.046],
    crown: false,
  };
}

/** Nox's machine pistol: compensator in front, long magazine, a hook for the second hand. */
export function stitch(g: Gun): Spec {
  const S = g.skin;
  const grip = frame(g, { frame: S, panel: RUBBER, f1: 0.146, foot: VIOLET, mag: 0.052, lean: 0.22 });
  const holes = Array.from({ length: 2 }, (_, i): Pt[] => [
    [0.096 + i * 0.024, 0.037, 0.0022],
    [0.11 + i * 0.024, 0.037, 0.0022],
    [0.1125 + i * 0.024, 0.045, 0.0022],
    [0.0985 + i * 0.024, 0.045, 0.0022],
  ]);
  slide(g, NIGHT, 0.148, { front: 0, holes, bevel: 0.0024, steps: 2 });
  g.tube(BRIGHT, 0, 0.0415, 0.08, 0.15, 0.0078, 18);
  g.print('STITCH', 0.0, 0.034, 0.01325, 0.0066, FOG, 0, g.bolt);
  // Compensator
  g.prof(
    S,
    [
      [0.15, 0.008, 0.003],
      [0.15, 0.0545, 0.004],
      [0.188, 0.0545, 0.004],
      [0.196, 0.046, 0.004],
      [0.196, 0.026, 0.004],
      [0.182, 0.008, 0.005],
    ],
    0.029,
    { bevel: 0.006, steps: 4 }
  );
  for (let i = 0; i < 2; i++) {
    g.box(INK, 0, 0.0545, 0.164 + i * 0.014, 0.017, 0.002, 0.007, { bevel: 0.0006 });
    g.sides(
      INK,
      [
        [0.157 + i * 0.014, 0.036, 0.002],
        [0.164 + i * 0.014, 0.036, 0.002],
        [0.167 + i * 0.014, 0.049, 0.002],
        [0.16 + i * 0.014, 0.049, 0.002],
      ],
      0.0149,
      0.001,
      { bevel: 0 }
    );
  }
  g.turn(
    INK,
    0,
    0.0415,
    [
      [0.1955, 0.0072],
      [0.1968, 0.0072],
      [0.1968, 0],
    ],
    18
  );
  g.sides(
    VIOLET,
    [
      [0.156, 0.015],
      [0.156, 0.018],
      [0.182, 0.018],
      [0.18, 0.015],
    ],
    0.0148,
    0.001,
    { bevel: 0 }
  );
  // Hook
  g.prof(
    S,
    [
      [0.108, 0.008],
      [0.112, -0.034, 0.008],
      [0.106, -0.052, 0.006],
      [0.128, -0.056, 0.008],
      [0.136, -0.03, 0.01],
      [0.142, 0.008],
    ],
    0.021,
    { bevel: 0.0068, steps: 4 }
  );
  g.box(METAL, 0, 0.0295, -0.069, 0.006, 0.006, 0.008, { bevel: 0.002, into: g.bolt });
  return {
    kind: 'pistol',
    bore: 0.0415,
    top: 0.0545,
    rail: null,
    barrel: [0.14, 0.1965, 0.0068],
    grip,
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [-0.04, -0.09],
    sight: 0.0,
    iron: [-0.05, 0.136, 0.008],
    eject: [0.016, 0.05, 0.05],
    throw: 0.034,
    crown: false,
  };
}

/** Halden's burst pistol: a tall white slide with windows, the loud barrel shines through. */
export function trey(g: Gun): Spec {
  const S = g.skin;
  const grip = frame(g, { frame: GRAPHITE, panel: RUBBER, f1: 0.15, foot: SIGNAL, mag: 0.008, lean: 0.29 });
  const holes = Array.from({ length: 3 }, (_, i): Pt[] => [
    [0.084 + i * 0.0195, 0.0375, 0.003],
    [0.0945 + i * 0.0195, 0.0375, 0.003],
    [0.0985 + i * 0.0195, 0.0495, 0.003],
    [0.088 + i * 0.0195, 0.0495, 0.003],
  ]);
  slide(g, S, 0.152, { h: 0.0335, w: 0.028, nose: 0.012, bevel: 0.0026, steps: 2, front: 0, holes });
  g.tube(SIGNAL, 0, 0.0435, 0.076, 0.15, 0.0088, 20);
  g.print('TREY', -0.002, 0.0345, 0.014, 0.0084, GRAPHITE, 0, g.bolt);
  g.sides(
    INK,
    [
      [-0.022, 0.049],
      [-0.022, 0.0505],
      [0.02, 0.0505],
      [0.02, 0.049],
    ],
    0.0143,
    0.001,
    { bevel: 0, into: g.bolt }
  );
  g.turn(
    METAL,
    0,
    0.0435,
    [
      [0.146, 0.0082],
      [0.166, 0.0082],
      [0.168, 0.0072],
      [0.168, 0.005],
      [0.155, 0.005],
      [0.155, 0],
    ],
    20
  );
  // Light under the barrel, one block with the frame
  g.prof(
    GRAPHITE,
    [
      [0.084, 0.006, 0.002],
      [0.086, -0.014, 0.005],
      [0.142, -0.014, 0.005],
      [0.15, -0.004, 0.004],
      [0.15, 0.006, 0.002],
    ],
    0.0245,
    { bevel: 0.0055, steps: 3 }
  );
  g.turn(
    METAL,
    0,
    -0.004,
    [
      [0.146, 0.0096],
      [0.153, 0.0096],
      [0.153, 0.0076],
      [0.151, 0.0076],
      [0.151, 0],
    ],
    20
  );
  g.disc(SIGNAL, 1, 0.098, -0.004, 0.0128, 0.0036, 12);
  g.disc(SIGNAL, -1, 0.098, -0.004, 0.0128, 0.0036, 12);
  return {
    kind: 'pistol',
    bore: 0.0435,
    top: 0.058,
    rail: null,
    barrel: [0.14, 0.168, 0.0066],
    grip,
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [-0.04, -0.09],
    sight: 0.0,
    iron: [-0.05, 0.13, 0.008],
    eject: [0.017, 0.053, 0.05],
    throw: 0.034,
    crown: false,
  };
}
