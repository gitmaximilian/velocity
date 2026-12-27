import type { Pt } from './Mesher';
import { BRASS, CHALK, INK, METAL, POLY, STEEL, TRITIUM, type Gun, type Spec } from './Gun';

/** Frame, slide and magazine shared by the self-loading pistols. */
function pistol(g: Gun, l: number, slide: Pt[], name: string, o: { guard?: Pt[]; mag: number; p: typeof POLY; w: number }): Spec['grip'] {
  g.prof(
    POLY,
    [
      [-0.05, 0.024],
      [-0.052, 0.008, 0.006],
      [0.02, 0.002, 0.004],
      [l - 0.01, 0.004, 0.004],
      [l - 0.004, 0.024],
    ],
    o.w - 0.003,
    { bevel: 0.003 }
  );
  g.prof(o.p, slide, o.w, { bevel: 0.0045, steps: 2, into: g.bolt });
  g.slots(-0.05, -0.012, 0.038, 0.02, o.w / 2, 6, 0.002, INK, g.bolt);
  g.prof(
    INK,
    [
      [0.03, 0.034],
      [0.03, 0.05],
      [0.066, 0.05],
      [0.066, 0.034],
    ],
    0.004,
    { x: o.w / 2 - 0.0015, bevel: 0, into: g.bolt }
  );
  g.box(METAL, -o.w / 2, 0.018, 0.012, 0.003, 0.004, 0.034);
  g.disc(METAL, -1, 0.012, -0.004, 0.0165, 0.004);
  g.print(name, 0.08, 0.014, (o.w - 0.003) / 2, 0.006, CHALK);
  g.guardBow(0.016, 0.004, 0.058, 0.036, POLY, 0.012);
  const grip = g.grip(-0.014, 0.006, 0.26, POLY, 0.1);
  // The magazine follows the lean of the grip, its floor plate closes it
  const d = 0.106 + Math.max(o.mag, 0.004) * g.magLen;
  g.box(POLY, 0, 0.006 - d / 2, -0.014 - 0.133 * d, 0.021, d - 0.004, 0.034, { rx: -0.26, into: g.mag });
  g.box(o.p, 0, 0.006 - d, -0.014 - 0.266 * d + 0.002, 0.029, 0.011, 0.047, { rx: -0.26, into: g.mag });
  return grip;
}

/** Service pistol. */
export function finch(g: Gun): Spec {
  const grip = pistol(
    g,
    0.15,
    [
      [-0.058, 0.022],
      [-0.058, 0.05, 0.005],
      [0.14, 0.05, 0.004],
      [0.148, 0.04, 0.004],
      [0.148, 0.022],
    ],
    'P-18',
    { mag: 0, p: g.skin, w: 0.027 }
  );
  g.slots(0.1, 0.138, 0.04, 0.012, 0.0135, 3, 0.003, METAL, g.bolt);
  return {
    kind: 'pistol',
    bore: 0.037,
    top: 0.051,
    rail: null,
    barrel: [0.12, 0.151, 0.0066],
    grip,
    fore: [-0.02, -0.045, 0.034, 0.05],
    mag: [-0.03, -0.1],
    sight: -0.025,
    iron: [-0.046, 0.132, 0.008],
    eject: [0.016, 0.046, 0.05],
    throw: 0.034,
  };
}

/** Long, quiet and flat: the silencer is part of the gun and closes flush with the slide. */
export function nightjar(g: Gun): Spec {
  Object.assign(g, { a: { ...g.a, muzzle: 'none' } });
  const w = 0.029;
  const grip = pistol(
    g,
    0.215,
    [
      [-0.062, 0.022],
      [-0.066, 0.034, 0.004],
      [-0.054, 0.053, 0.005],
      [0.106, 0.053, 0.002],
      [0.098, 0.022],
    ],
    'N-1',
    { mag: 0.012, p: g.skin, w }
  );
  g.prof(
    INK,
    [
      [0.101, 0.02],
      [0.109, 0.053, 0.002],
      [0.222, 0.053, 0.007],
      [0.23, 0.044, 0.004],
      [0.224, 0.02, 0.005],
    ],
    w,
    { bevel: 0.0045, steps: 2 }
  );
  // One line of light along each side, a clean cut above it
  for (const s of [-1, 1]) g.box(TRITIUM, (s * w) / 2, 0.034, 0.166, 0.0012, 0.0018, 0.088, { bevel: 0 });
  g.slots(0.13, 0.205, 0.045, 0.004, w / 2, 5, 0.0015, METAL);
  return {
    kind: 'pistol',
    bore: 0.037,
    top: 0.0535,
    rail: null,
    barrel: [0.12, 0.231, 0.0066],
    grip,
    fore: [-0.02, -0.045, 0.034, 0.05],
    mag: [-0.03, -0.1],
    sight: -0.025,
    iron: [-0.046, 0.21, 0.008],
    eject: [0.016, 0.046, 0.05],
    throw: 0.034,
  };
}

/** Big revolver with a heavy barrel weight. */
export function raven(g: Gun): Spec {
  const S = g.skin;
  g.prof(
    S,
    [
      [-0.05, 0.046, 0.012],
      [-0.052, 0.01, 0.01],
      [0.0, 0.0, 0.006],
      [0.1, 0.002, 0.004],
      [0.1, 0.064, 0.003],
      [-0.03, 0.064, 0.012],
    ],
    0.022,
    {
      bevel: 0.004,
      holes: [
        [
          [0.012, 0.012, 0.002],
          [0.012, 0.056, 0.002],
          [0.076, 0.056, 0.002],
          [0.076, 0.012, 0.002],
        ],
      ],
    }
  );
  g.prof(
    S,
    [
      [0.096, 0.064],
      [0.096, 0.008, 0.004],
      [0.2, 0.014, 0.01],
      [0.232, 0.03, 0.01],
      [0.232, 0.06, 0.004],
      [0.22, 0.064],
    ],
    0.021,
    { bevel: 0.004 }
  );
  g.slots(0.112, 0.218, 0.057, 0.006, 0.0105, 5, 0.002);
  g.tube(METAL, 0, 0.033, 0.014, 0.074, 0.0235, 24, g.mag);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    g.tube(BRASS, Math.cos(a) * 0.0145, 0.033 + Math.sin(a) * 0.0145, 0.0115, 0.0145, 0.0062, 10, g.mag);
    g.box(INK, Math.cos(a + 0.52) * 0.0225, 0.033 + Math.sin(a + 0.52) * 0.0225, 0.054, 0.008, 0.004, 0.036, {
      rz: a + 0.52 + Math.PI / 2,
      bevel: 0.001,
      into: g.mag,
    });
  }
  g.box(STEEL, 0, 0.062, -0.046, 0.008, 0.022, 0.012, { rx: -0.5, into: g.bolt });
  g.print('RV-6', 0.16, 0.036, 0.0106, 0.009, INK);
  g.guardBow(0.006, 0.002, 0.062, 0.038, METAL);
  const grip = g.grip(-0.026, 0.01, 0.42);
  return {
    kind: 'cylinder',
    bore: 0.047,
    top: 0.064,
    rail: null,
    barrel: [0.21, 0.236, 0.0072],
    grip,
    fore: [-0.03, -0.045, 0.034, 0.05],
    mag: [0.044, 0.03],
    sight: 0.0,
    iron: [-0.02, 0.22, 0.009],
    eject: [0.02, 0.05, 0.03],
    throw: 0.006,
    hinge: [0.008, 0.044],
  };
}

/** Machine pistol: vented slide, long magazine, hook in front. */
export function fang(g: Gun): Spec {
  const grip = pistol(
    g,
    0.18,
    [
      [-0.062, 0.022],
      [-0.062, 0.052, 0.005],
      [0.15, 0.052, 0.004],
      [0.158, 0.022],
    ],
    'FG-18',
    { mag: 0.045, p: g.skin, w: 0.029 }
  );
  g.slots(0.09, 0.15, 0.04, 0.014, 0.0145, 4, 0.004, STEEL, g.bolt);
  g.prof(
    POLY,
    [
      [0.12, 0.008],
      [0.124, -0.03, 0.006],
      [0.144, -0.032, 0.006],
      [0.172, 0.02],
      [0.172, 0.052, 0.004],
      [0.16, 0.052],
      [0.158, 0.012],
    ],
    0.027,
    { bevel: 0.004 }
  );
  g.prof(
    METAL,
    [
      [-0.052, 0.012],
      [-0.052, 0.02],
      [-0.09, 0.032, 0.004],
      [-0.096, 0.026, 0.004],
    ],
    0.018
  );
  return {
    kind: 'pistol',
    bore: 0.038,
    top: 0.053,
    rail: null,
    barrel: [0.13, 0.184, 0.0068],
    grip,
    fore: [-0.02, -0.045, 0.034, 0.05],
    mag: [-0.03, -0.11],
    sight: -0.025,
    iron: [-0.05, 0.142, 0.008],
    eject: [0.018, 0.047, 0.05],
    throw: 0.034,
  };
}

/** Burst pistol: tall square nose and cobalt slide. */
export function jay(g: Gun): Spec {
  const grip = pistol(
    g,
    0.165,
    [
      [-0.058, 0.022],
      [-0.066, 0.054, 0.004],
      [0.128, 0.054, 0.003],
      [0.15, 0.038, 0.004],
      [0.15, 0.022],
    ],
    'JB-3',
    { mag: 0.01, p: g.skin, w: 0.028 }
  );
  g.prof(
    CHALK,
    [
      [0.084, 0.022],
      [0.076, -0.006, 0.004],
      [0.15, -0.006, 0.006],
      [0.166, 0.01, 0.004],
      [0.166, 0.034],
      [0.153, 0.034],
      [0.153, 0.022],
    ],
    0.03,
    { bevel: 0.004 }
  );
  for (let i = 0; i < 3; i++)
    g.sides(
      INK,
      [
        [0.1 + i * 0.014, 0.0],
        [0.106 + i * 0.014, 0.0],
        [0.112 + i * 0.014, 0.016],
        [0.106 + i * 0.014, 0.016],
      ],
      0.0154,
      0.002,
      { bevel: 0 }
    );
  return {
    kind: 'pistol',
    bore: 0.036,
    top: 0.055,
    rail: null,
    barrel: [0.12, 0.172, 0.0066],
    grip,
    fore: [-0.02, -0.045, 0.034, 0.05],
    mag: [-0.03, -0.1],
    sight: -0.025,
    iron: [-0.05, 0.12, 0.008],
    eject: [0.017, 0.048, 0.05],
    throw: 0.034,
  };
}
