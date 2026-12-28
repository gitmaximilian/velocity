import { type Field, step, melt, carve, ball, limb, block, noise } from './clay';
import {
  type Person,
  FRAME,
  yokeOf,
  type Piece,
  tube,
  toArm,
  armBox,
  bindTop,
  on,
  gather,
  drag,
  type Face,
  headField,
  headPiece,
  mask,
  shoes,
  legs,
  sheet,
  hands,
} from './parts';

const { max, min, abs, sqrt, sin, PI } = Math;
/* ---------- The three ---------- */

/** Runner: short windbreaker, leggings under shorts, hair in a tail. */
function rusher(c: number): Piece[] {
  const { shoulder: S, hip } = FRAME.rusher;
  const face: Face = { jaw: 0.72, chin: 0.72, nose: 0.8, brow: 0.55, cheek: 1.06, neck: 0.76, lips: 1.3 };
  const trunk = tube(
    [
      [1.0, 0.142, 0.108, 0.002],
      [1.03, 0.149, 0.112, 0.002],
      [1.1, 0.142, 0.107, 0],
      [1.2, 0.141, 0.108, -0.002],
      [1.3, 0.152, 0.112, -0.002],
      [1.38, 0.15, 0.102, 0.006],
      [1.44, 0.112, 0.082, 0.014],
      [1.5, 0.062, 0.066, 0.014],
    ],
    2.2
  );
  const top: Field = (x, y, z) => {
    const s = abs(x);
    let d = trunk(x, y, z);
    d = melt(d, ball(s, y, z, 0.06, 1.288, -0.07, 0.062, 0.058, 0.052), 0.05);
    d = melt(d, yokeOf(x, y, z, S, 0.043), 0.04);
    const a = toArm(S, x, y, z);
    const [u, v] = [a[0], a[1]];
    let arm = limb(u, v, z, [0, 1.42, 0], [0, 1.145, 0.006], 0.05, 0.044);
    arm = melt(arm, limb(u, v, z, [0, 1.145, 0.006], [0, 0.945, 0], 0.044, 0.036), 0.03);
    if (arm < 0.03)
      arm -= gather(u + (x > 0 ? 3 : 0), v, z, 30, 1) * (0.0025 + 0.004 * step(0.1, 0.02, abs(v - 1.14)) + 0.0045 * step(1.04, 0.96, v));
    arm = melt(arm, limb(u, v, z, [0, 0.945, 0], [0, 0.925, 0], 0.035, 0.034), 0.006);
    d = melt(d, arm, 0.045);
    if (d < 0.03) {
      // The elastic hem lets the cloth bag above it
      d -= gather(x, y, z, 26, 5) * 0.0065 * step(1.18, 1.05, y) * step(1.025, 1.04, y);
      d -= drag(x, y, z, 2) * 0.0045;
    }
    // Stand-up collar, open in front
    const col = max(
      abs(limb(x, y, z, [0, 1.46, 0.016], [0, 1.555, 0.008], 0.066, 0.063)) - 0.0045,
      y - 1.548 + step(0.02, -0.07, z) * 0.028
    );
    d = melt(d, max(col, 1.45 - y), 0.012);
    d = carve(d, block(x, y, z, 0, 1.56, -0.085, 0.004 + max(0, y - 1.49) * 0.42, 0.07, 0.05, 0.003), 0.006);
    // Zip
    return min(d, max(limb(x, y, z, [0, 1.0, -0.108], [0, 1.48, -0.064], 0.0065, 0.0055), 0));
  };
  const skull = headField(face);
  const shorts = legs(
    {
      hip,
      waist: [0.137, 0.1],
      seat: [0.156, 0.112],
      thigh: 0.09,
      knee: 0.092,
      calf: 0.093,
      hem: 0.093,
      end: 0.7,
      fold: 0.7,
      slot: 'cloth2',
      stripe: 'team',
    },
    c * 1.25
  );
  const lx = armBox(S, 1.45, 0.92, 0.08);
  return [
    headPiece(face, c * 0.55),
    // Thin running tube, pulled up to the nose
    mask(face, 0.0035, 0.0022, (x, y, z) => y - 1.667 + abs(x) * 0.1 + step(-0.03, 0.03, z) * 0.035, 'cloth', 'team', c * 0.48),
    {
      f: top,
      lo: [-lx[1][0], 0.985, -0.17],
      hi: [lx[1][0], 1.57, 0.15],
      cell: c,
      paint: (x, y, z) => {
        const a = toArm(S, x, y, z);
        const body = trunk(x, y, z) - 0.016;
        const cuff = max(-body, a[1] - 0.95);
        const yoke = max(1.335 + abs(x) * 0.28 - y, body);
        const band = max(-body, abs(a[1] - 1.27) - 0.02);
        const zip = max(abs(x) - 0.0065, z + 0.055);
        return ['team', 'print', min(yoke, band), min(cuff, y - 1.029, zip)];
      },
      bind: bindTop(S, trunk, 0.055),
      print: sheet(1.06, 1.33),
    },
    legs(
      {
        hip,
        waist: [0.128, 0.094],
        seat: [0.152, 0.106],
        thigh: 0.081,
        knee: 0.054,
        calf: 0.053,
        hem: 0.036,
        end: 0.07,
        fold: 0.22,
        slot: 'cloth',
        stripe: undefined,
      },
      c * 1.1
    ),
    shorts,
    ...shoes(hip, 0.036, 0.0, c * 0.7),
    hands(S, 0.9, 0.0, c * 0.55, 'skin', 'strap'),
    {
      // Swept back, gathered high, a tail that falls behind
      f: (x, y, z) => {
        const s = abs(x);
        // Combed back: grows out of the skin at the hairline and runs towards the tie
        const line = y - 1.742 + step(0.02, 0.062, s) * 0.022 + step(-0.05, 0.005, z) * 0.05 + step(0.0, 0.07, z) * 0.07;
        const a = Math.atan2(x, 1.75 - y + (z - 0.1) * 0.2) * 7;
        let d =
          skull(x, y, z) -
          0.0105 * step(-0.004, 0.03, line) +
          0.004 -
          (noise(a * 2.6, sqrt(x * x + (y - 1.75) ** 2) * 6, z * 5) - 0.5) * 0.006;
        d = carve(d, ball(s, y, z, 0.086, 1.664, 0.012, 0.02, 0.04, 0.026), 0.008);
        d = max(d, 1.6 - y);
        d = melt(d, ball(x, y, z, 0, 1.752, 0.112, 0.026, 0.026, 0.024), 0.014);
        let t = limb(x, y, z, [0, 1.76, 0.12], [0.004, 1.71, 0.168], 0.02, 0.031);
        t = melt(t, limb(x, y, z, [0.004, 1.71, 0.168], [-0.004, 1.6, 0.178], 0.031, 0.027), 0.02);
        t = melt(t, limb(x, y, z, [-0.004, 1.6, 0.178], [0.006, 1.5, 0.16], 0.027, 0.006), 0.02);
        t -= (noise(Math.atan2(x, z - 0.15) * 4, y * 8, 9) - 0.5) * 0.013;
        return min(d, t);
      },
      lo: [-0.1, 1.48, -0.12],
      hi: [0.1, 1.83, 0.23],
      cell: c * 0.6,
      paint: (x, y, z) => {
        const tie = max(sqrt(x * x + (y - 1.757) ** 2 + (z - 0.121) ** 2) - 0.029, 0.11 - z);
        const band = max(abs(y - 1.748 + (z + 0.05) * 0.22) - 0.0095, z - 0.095);
        return ['hair', 'team', min(tie, band)];
      },
      bind: on('head'),
    },
  ];
}

/** Hoodie, cargo trousers, short textured hair. */
function flanker(c: number): Piece[] {
  const { shoulder: S, hip } = FRAME.flanker;
  const face: Face = { jaw: 1.02, chin: 1.02, nose: 1.04, brow: 1.02, cheek: 0.98, neck: 1, lips: 1 };
  const trunk = tube(
    [
      [0.865, 0.176, 0.138, 0.014],
      [0.9, 0.181, 0.143, 0.014],
      [0.97, 0.188, 0.148, 0.009],
      [1.08, 0.18, 0.137, 0.002],
      [1.2, 0.182, 0.132, -0.002],
      [1.32, 0.187, 0.132, -0.002],
      [1.4, 0.17, 0.116, 0.008],
      [1.46, 0.122, 0.092, 0.018],
      [1.5, 0.078, 0.076, 0.018],
    ],
    2.35
  );
  const top: Field = (x, y, z) => {
    let d = trunk(x, y, z);
    const s = abs(x);
    d = melt(d, ball(s, y, z, 0.075, 1.32, -0.085, 0.085, 0.06, 0.045), 0.05);
    d = melt(d, yokeOf(x, y, z, S, 0.054), 0.045);
    const a = toArm(S, x, y, z);
    const [u, v] = [a[0], a[1]];
    let arm = limb(u, v, z, [0, 1.41, 0], [0, 1.145, 0.006], 0.064, 0.057);
    arm = melt(arm, limb(u, v, z, [0, 1.145, 0.006], [0, 0.96, 0], 0.057, 0.05), 0.03);
    if (arm < 0.035)
      arm -=
        gather(u + (x > 0 ? 3 : 0), v, z, 25, 1) *
          (0.003 + 0.0065 * step(0.11, 0.02, abs(v - 1.14)) + 0.0075 * step(1.06, 0.98, v) * step(0.955, 0.97, v)) +
        step(1.05, 0.97, v) * 0.003;
    arm = melt(arm, limb(u, v, z, [0, 0.955, 0], [0, 0.915, 0], 0.038, 0.036), 0.01);
    d = melt(d, arm, 0.05);
    if (d < 0.035) {
      d -= gather(x, y, z, 22, 5) * 0.0085 * step(1.12, 0.96, y) * step(0.905, 0.925, y);
      d -= drag(x, y, z, 2) * 0.0055 * step(0.9, 0.93, y);
    }
    // Pouch on the belly
    const p = max(block(x, y, z, 0, 1.0, -0.12, 0.118, 0.068, 0.045, 0.01), (s - 0.066 - (1.068 - y) * 0.62) * 0.8);
    if (z < 0) d = melt(d, max(p, trunk(x, y, z) - 0.013), 0.005);
    // Hood lies on the shoulders like a thick collar and hangs down behind
    const ring = sqrt(x * x * 0.92 + (z - 0.012) * (z - 0.012)) - 0.083 - 0.018 * step(-0.02, 0.09, z);
    const lift = y - 1.492 - 0.03 * step(-0.09, 0.06, z);
    let hood = sqrt(ring * ring * 1.5 + lift * lift) - 0.026 - 0.01 * step(-0.02, 0.08, z);
    hood = melt(hood, ball(x, y, z, 0, 1.405, 0.13, 0.105, 0.09, 0.034), 0.05);
    hood -= drag(x, y, z, 11) * 0.006;
    d = melt(d, hood, 0.012);
    return d;
  };
  const skull = headField(face);
  const lx = armBox(S, 1.45, 0.91, 0.09);
  return [
    headPiece(face, c * 0.55),
    // Scarf, loose around the neck and up over the nose
    mask(face, 0.0075, 0.006, (x, y, z) => y - 1.671 + abs(x) * 0.22 + step(-0.03, 0.05, z) * 0.05, 'strap', 'print', c * 0.5),
    {
      f: top,
      lo: [-lx[1][0], 0.85, -0.18],
      hi: [lx[1][0], 1.57, 0.2],
      cell: c,
      paint: (x, y, z) => {
        const a = toArm(S, x, y, z);
        const body = trunk(x, y, z) - 0.02;
        const rib = min(max(-body, a[1] - 0.958), y - 0.903);
        const bands = max(-body, abs(abs(a[1] - 1.24) - 0.026) - 0.013);
        return ['team', 'print', bands, rib];
      },
      bind: bindTop(S, trunk, 0.066),
      print: sheet(1.09, 1.36),
    },
    {
      f: (x, y, z) => {
        const s = abs(x);
        const d = limb(s, y, z, [0.034, 1.475, -0.098], [0.036, 1.4, -0.139], 0.0042, 0.0042);
        return min(d, limb(s, y, z, [0.036, 1.4, -0.139], [0.038, 1.315, -0.146], 0.0042, 0.0055));
      },
      lo: [-0.05, 1.3, -0.16],
      hi: [0.05, 1.485, -0.085],
      cell: c * 0.4,
      paint: () => 'print',
      bind: on('chest'),
    },
    legs(
      {
        hip,
        waist: [0.155, 0.112],
        seat: [0.168, 0.12],
        thigh: 0.099,
        knee: 0.079,
        calf: 0.074,
        hem: 0.056,
        end: 0.095,
        fold: 1,
        cargo: true,
        slot: 'cloth',
      },
      c * 1.1
    ),
    ...shoes(hip, 0.034, 0.012, c * 0.7),
    hands(S, 1, 0.0016, c * 0.55, 'strap', 'strap'),
    {
      f: (x, y, z) => {
        const s = abs(x);
        // Cropped sides that fade out, a full textured top pushed forward
        const line = y - 1.747 + step(0.03, 0.066, s) * 0.012 + step(-0.055, -0.01, z) * 0.045 + step(-0.01, 0.075, z) * 0.062;
        const t = step(1.722, 1.776, y) * step(-0.004, 0.022, line);
        const n = noise(x * 52 + z * 22, y * 34, z * 40) * 0.65 + noise(x * 110, y * 80, z * 84) * 0.35;
        let d = skull(x, y, z) + 0.0035 - 0.0065 * step(-0.012, 0.012, line) - t * (0.012 + n * 0.021);
        d = carve(d, ball(s, y, z, 0.086, 1.666, 0.012, 0.02, 0.037, 0.024), 0.006);
        return max(d, 1.59 - y);
      },
      lo: [-0.11, 1.585, -0.14],
      hi: [0.11, 1.86, 0.14],
      cell: c * 0.6,
      paint: () => 'hair',
      bind: on('head'),
    },
  ];
}

/** Broad and calm: quilted vest over a sweater, heavy trousers, beanie and balaclava. */
function anchor(c: number): Piece[] {
  const { shoulder: S, hip } = FRAME.anchor;
  const face: Face = { jaw: 1.16, chin: 1.2, nose: 1.14, brow: 1.16, cheek: 1, neck: 1.2, lips: 1 };
  const trunk = tube(
    [
      [0.94, 0.197, 0.152, 0.012],
      [1.0, 0.202, 0.158, 0.006],
      [1.1, 0.2, 0.158, -0.004],
      [1.22, 0.206, 0.158, -0.004],
      [1.34, 0.214, 0.153, 0],
      [1.42, 0.193, 0.13, 0.01],
      [1.48, 0.135, 0.1, 0.018],
      [1.52, 0.094, 0.088, 0.018],
    ],
    2.5
  );
  const vest: Field = (x, y, z) => {
    let d = melt(trunk(x, y, z), yokeOf(x, y, z, S, 0.062), 0.045);
    // Quilted rows: full in the middle, pulled in at the seams
    const row = abs(sin(((y - 0.955 + noise(x * 7, y * 5, z * 7) * 0.012) / 0.082) * PI));
    if (d < 0.05) d -= sqrt(row) * 0.019 - 0.008 + drag(x, y, z, 6) * 0.004;
    const a = toArm(S, x, y, z);
    // Arm holes
    d = carve(d, limb(a[0], a[1], z, [0.018, 1.43, 0], [0.1, 1.2, 0], 0.07, 0.07), 0.02);
    const col = abs(limb(x, y, z, [0, 1.47, 0.018], [0, 1.585, 0.012], 0.088, 0.082)) - 0.011;
    d = melt(d, max(col - 0.003 * sqrt(abs(sin((y - 1.49) * 78))), 1.47 - y, y - 1.572 + step(0.03, -0.07, z) * 0.022), 0.012);
    return min(d, max(limb(x, y, z, [0, 0.96, -0.153], [0, 1.45, -0.108], 0.0085, 0.0085), 0));
  };
  const shirt: Field = (x, y, z) => {
    let d = melt(trunk(x, y, z) + 0.022, yokeOf(x, y, z, S, 0.054), 0.045);
    const a = toArm(S, x, y, z);
    const [u, v] = [a[0], a[1]];
    let arm = limb(u, v, z, [-0.004, 1.41, 0], [0, 1.145, 0.006], 0.073, 0.064);
    arm = melt(arm, limb(u, v, z, [0, 1.3, 0], [0, 1.25, 0], 0.069, 0.069), 0.03);
    arm = melt(arm, limb(u, v, z, [0, 1.145, 0.006], [0, 0.965, 0], 0.064, 0.053), 0.03);
    if (arm < 0.035)
      arm -=
        gather(u + (x > 0 ? 3 : 0), v, z, 25, 1) *
        (0.003 + 0.006 * step(0.11, 0.02, abs(v - 1.14)) + 0.007 * step(1.06, 0.98, v) * step(0.955, 0.97, v));
    arm = melt(arm, limb(u, v, z, [0, 0.96, 0], [0, 0.915, 0], 0.043, 0.041), 0.01);
    d = melt(d, arm, 0.05);
    return max(d, 0.925 - y);
  };
  const lx = armBox(S, 1.45, 0.91, 0.095);
  return [
    headPiece(face, c * 0.55),
    // Balaclava with one opening for the eyes
    mask(
      face,
      0.005,
      0.002,
      (x, y, z) => -max(sqrt(max(0, abs(x) - 0.036) ** 2 + (y - 1.687) ** 2) - 0.0205, z + 0.03),
      'strap',
      'strap',
      c * 0.48
    ),
    {
      f: shirt,
      lo: [-lx[1][0], 0.86, -0.16],
      hi: [lx[1][0], 1.52, 0.16],
      cell: c * 1.1,
      paint: (x, y, z) => {
        const a = toArm(S, x, y, z);
        return ['inner', 'team', max(-trunk(x, y, z), min(a[1] - 0.958, abs(a[1] - 1.2) - 0.02))];
      },
      bind: bindTop(S, trunk, 0.07),
    },
    {
      f: vest,
      lo: [-0.26, 0.925, -0.2],
      hi: [0.26, 1.6, 0.2],
      cell: c,
      paint: (x, y, z) => {
        // One quilted row in white, seam to seam
        return ['team', 'print', abs(y - 1.406) - 0.041, max(abs(x) - 0.0085, z + 0.075)];
      },
      bind: bindTop(S, trunk, 0.02),
      print: sheet(1.04, 1.36),
    },
    legs(
      {
        hip,
        waist: [0.172, 0.128],
        seat: [0.186, 0.134],
        thigh: 0.111,
        knee: 0.089,
        calf: 0.083,
        hem: 0.064,
        end: 0.115,
        fold: 0.9,
        slot: 'cloth',
      },
      c * 1.1
    ),
    ...shoes(hip, 0.04, 0.045, c * 0.7),
    hands(S, 1.1, 0.0016, c * 0.55, 'strap', 'strap'),
    {
      f: (x, y, z) => {
        // Beanie with a turned-up edge
        const tilt = y - 1.718 - (0.014 - z) * 0.1;
        let d = ball(x, y, z, 0, 1.725, 0.014, 0.0915, 0.106, 0.109);
        d = melt(d, ball(x, y, z, 0, 1.79, 0.03, 0.05, 0.034, 0.056), 0.03) - drag(x, y, z, 5) * 0.004 * step(1.765, 1.8, y);
        d = max(d, -tilt);
        const edge = max(ball(x, y, z, 0, 1.728, 0.014, 0.0965, 0.133, 0.1145), abs(tilt - 0.021) - 0.0225);
        return melt(d, edge, 0.004) - 0.001 * sin(Math.atan2(x, z) * 46) * step(0.06, 0.04, tilt);
      },
      lo: [-0.11, 1.68, -0.12],
      hi: [0.11, 1.85, 0.14],
      cell: c * 0.6,
      paint: () => 'team',
      bind: on('head'),
    },
  ];
}

export const CREW: Record<Person, (cell: number) => Piece[]> = { rusher, flanker, anchor };
