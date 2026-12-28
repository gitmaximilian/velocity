import type { Trait } from '../../sim/Actor';
import { ball, block, carve, limb, melt, noise, step, type Field } from './clay';
import { armField, bindArms, FRAME, headField, on, toArm, tube, type Face, type Piece } from './parts';

const { max, min, abs, sqrt, sin, cos } = Math;

/**
 * What elites carry on top of their body. Every trait has a shape of its own, so that nobody has to know the colours:
 * plates and a helmet, spikes of ice, a second head, a ring on a pole, a cross on a pole. Fire has flames instead.
 * All of it hangs on the bones of whoever wears it. The heavy ones have a bigger set.
 */
export type Worn = Exclude<Trait, 'burning'>;
export type GearId = `${Worn}` | `${Worn}+` | 'door' | 'planks' | 'plate' | 'rubble';
export const WORN: Worn[] = ['armoured', 'frozen', 'split', 'warden', 'healer'];
export const GEAR: GearId[] = [...WORN, ...WORN.map((w) => `${w}+` as const), 'door', 'planks', 'plate', 'rubble'];

/** Shell around a trunk between two heights. */
const jacket = (w: number, d: number, thick: number): Field => {
  const t = tube(
    [
      [1.04, w * 0.98, d * 1.06, -0.004],
      [1.2, w * 1.02, d * 1.1, -0.004],
      [1.34, w * 1.1, d * 1.12, 0],
      [1.45, w * 0.95, d * 1.0, 0.008],
    ],
    2.7
  );
  return (x, y, z) => {
    const q = t(x, y, z);
    return max(q, -(q + thick));
  };
};
const bolt = (x: number, y: number, z: number, cx: number, cy: number, cz: number): number =>
  ball(x, y, z, cx, cy, cz, 0.011, 0.011, 0.012);

function armour(S: number, w: number, d: number, c: number): Piece[] {
  const shell = jacket(w, d, max(0.02, c * 1.1));
  const big = S > 0.22 ? 1.3 : 1;
  return [
    {
      // Helmet of a rider, visor gone, one deep dent
      f: (x, y, z) => {
        let q = ball(x, y, z, 0, 1.705, 0.014, 0.121, 0.136, 0.142);
        q = melt(q, ball(x, y, z, 0, 1.64, -0.075, 0.088, 0.062, 0.062), 0.05);
        q = max(q, -(q + max(0.02, c * 1.2)), 1.592 - y - z * 0.1);
        q = carve(q, block(x, y, z, 0, 1.682, -0.15, 0.084, 0.036, 0.1, 0.022), 0.008);
        return carve(q, ball(x, y, z, 0.1, 1.79, -0.05, 0.045, 0.04, 0.05), 0.02);
      },
      lo: [-0.14, 1.56, -0.16],
      hi: [0.14, 1.86, 0.18],
      cell: c * 0.75,
      paint: (x, y) => ['shoe', 'print', max(abs(x + 0.03) - 0.014, 1.74 - y)],
      bind: on('head'),
    },
    {
      // Front and back are sheets of steel from a sign, hung over the shoulders
      f: (x, y, z) => {
        let q = shell(x, y, z);
        q = max(q, abs(x) - w * 0.9, 1.06 + noise(x * 12, z > 0 ? 5 : 1, 2) * 0.05 - y, y - 1.44 + abs(x) * 0.25);
        q = max(q, 0.045 - abs(z));
        for (const h of [1.12, 1.38]) q = min(q, bolt(abs(x), y, abs(z), w * 0.74, h, d * 1.02 + 0.004));
        return min(q, max(abs(abs(x) - w * 0.55) - 0.019, shell(x, y, z) - 0.004, 1.4 - y, y - 1.47));
      },
      lo: [-w * 1.3, 1.03, -d * 1.3],
      hi: [w * 1.3, 1.5, d * 1.3],
      cell: c * 0.85,
      paint: (x, y, z) => {
        // Warning stripes run across the front, mostly scraped off
        const stripe = abs(((x * 0.7 + y * 0.7) * 8.2) % 1) - 0.5;
        const on = max(stripe * 0.12, abs(y - 1.25) - 0.055, z, (0.34 - noise(x * 20, y * 20, 3)) * 0.1);
        return ['shoe', 'team', on];
      },
      bind: on('chest'),
    },
    {
      // Plates over the shoulders and a sleeve of pipe on the forearms
      f: armField(S, (x, y, z) => {
        const o = 0.088 * big;
        let q = ball(x, y, z, 0.016, 1.42, 0, o + 0.02, 0.1, o + 0.02);
        q = max(q, -(q + max(0.02, c * 1.1)), 1.365 - y, -x - 0.035);
        const r = sqrt(x * x + z * z) - 0.061 * big;
        const pipe = max(r, -(r + max(0.018, c)), abs(y - 1.03) - 0.075);
        return min(q, pipe);
      }),
      lo: [-S - 0.42, 0.95, -0.17],
      hi: [S + 0.42, 1.6, 0.17],
      cell: c * 0.9,
      paint: (x, y, z) => ['shoe', 'strap', abs(toArm(S, x, y, z)[1] - 1.03) - 0.012],
      bind: bindArms(S),
    },
  ];
}

/** Crystal: a six-sided spike from a towards b. */
function spike(x: number, y: number, z: number, a: readonly number[], b: readonly number[], r: number): number {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const l = sqrt(ux * ux + uy * uy + uz * uz);
  const [dx, dy, dz] = [ux / l, uy / l, uz / l];
  const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const t = px * dx + py * dy + pz * dz;
  // Two directions across the spike
  const h = sqrt(dx * dx + dz * dz) || 1;
  const [ex, ez] = [dz / h, -dx / h];
  const u = px * ex + pz * ez;
  const v = ((px - dx * t) * (-dy * dx)) / h + (py - dy * t) * h + ((pz - dz * t) * (-dy * dz)) / h;
  const six = max(abs(u), abs(u) * 0.5 + abs(v) * 0.866);
  const k = t / l;
  return max((six - r * min(1, (1 - k) * 2.6)) * 0.86, -t);
}
function frost(S: number, w: number, d: number, c: number): Piece[] {
  const top: [number[], number[], number][] = [
    [[S * 0.78, 1.44, 0.03], [S * 1.35, 1.74, 0.09], 0.042],
    [[S * 1.0, 1.43, -0.02], [S * 1.72, 1.6, -0.03], 0.034],
    [[-S * 0.86, 1.44, 0.02], [-S * 1.18, 1.86, 0.05], 0.05],
    [[-S * 1.05, 1.42, 0.04], [-S * 1.8, 1.55, 0.13], 0.032],
    [[-0.05, 1.42, d * 0.8], [-0.12, 1.72, d + 0.2], 0.046],
    [[0.07, 1.34, d * 0.8], [0.18, 1.55, d + 0.23], 0.04],
    [[-0.03, 1.2, d * 0.7], [-0.07, 1.32, d + 0.2], 0.036],
    [[w * 0.6, 1.3, -d * 0.7], [w * 0.95, 1.36, -d - 0.11], 0.03],
  ];
  return [
    {
      f: (x, y, z) => {
        let q = 1;
        for (const [a, b, r] of top) q = min(q, spike(x, y, z, a, b, r));
        return q;
      },
      lo: [-S * 1.85 - 0.02, 1.1, -d - 0.14],
      hi: [S * 1.76 + 0.02, 1.9, d + 0.26],
      cell: c * 0.9,
      paint: (_x, y, z) => ['print', 'glow', (noise(y * 30, z * 30, 1) - 0.36) * 0.08],
      bind: on('chest'),
    },
    {
      f: armField(S, (x, y, z) => {
        let q = 1;
        for (const [h, a, l] of [
          [1.1, 0.4, 0.15],
          [1.0, -0.5, 0.18],
          [1.05, 1.9, 0.12],
        ])
          q = min(q, spike(x, y, z, [0, h, 0], [cos(a) * l, h + 0.1, sin(a) * l], 0.027));
        return q;
      }),
      lo: [-S - 0.5, 0.9, -0.16],
      hi: [S + 0.5, 1.38, 0.18],
      cell: c * 0.9,
      paint: () => 'print',
      bind: bindArms(S),
    },
  ];
}

const TWIN: Face = { jaw: 0.95, chin: 0.9, nose: 0.9, brow: 1.3, cheek: 0.9, neck: 0.95, lips: 0.5 };
/** Somebody else is still in there: a second head beside the first and a third arm out of the chest. */
function twin(S: number, _w: number, d: number, c: number): Piece[] {
  const head = headField(TWIN);
  // Smaller, tilted outwards, looking up
  const cs = cos(0.62);
  const sn = sin(0.62);
  const local = (x: number, y: number): [number, number] => {
    const px = x - S * 0.62;
    const py = y - 1.43;
    return [(px * cs - py * sn) / 0.84, (px * sn + py * cs) / 0.84 + 1.46];
  };
  const face: Field = (x, y, z) => {
    const [u, v] = local(x, y);
    const w = (z + 0.02) / 0.84;
    let q = head(u, v, w);
    q = carve(q, ball(u, v, w, 0, 1.6, -0.1, 0.022, 0.026, 0.035), 0.008);
    return carve(q, ball(abs(u), v, w, 0.031, 1.683, -0.1, 0.018, 0.014, 0.018), 0.008) * 0.84;
  };
  const at = -d * 0.75;
  return [
    {
      f: (x, y, z) => melt(face(x, y, z), ball(x, y, z, S * 0.62, 1.42, 0, 0.09, 0.075, 0.085), 0.05),
      lo: [S * 0.1, 1.34, -0.16],
      hi: [S * 0.62 + 0.32, 1.78, 0.15],
      cell: c * 0.8,
      paint: (x, y, z) => ['skin', 'inner', (noise(x * 24, y * 24, z * 24) - 0.27) * 0.06],
      bind: on('chest'),
    },
    {
      f: (x, y, z) => {
        const [u, v] = local(x, y);
        return ball(abs(u), v, (z + 0.02) / 0.84, 0.0305, 1.6845, -0.084, 0.0135) * 0.84;
      },
      lo: [S * 0.3, 1.5, -0.16],
      hi: [S * 0.62 + 0.3, 1.78, -0.02],
      cell: c * 0.4,
      paint: () => 'glow',
      bind: on('chest'),
    },
    {
      // The arm, thin, with an open hand that reaches out
      f: (x, y, z) => {
        let q = limb(x, y, z, [-0.05, 1.27, at], [-0.13, 1.17, at - 0.17], 0.043, 0.032);
        q = melt(q, limb(x, y, z, [-0.13, 1.17, at - 0.17], [-0.06, 1.25, at - 0.38], 0.031, 0.02), 0.02);
        q = melt(q, ball(x, y, z, -0.05, 1.26, at - 0.41, 0.028, 0.022, 0.03), 0.02);
        for (let i = 0; i < 4; i++) {
          const o = (i - 1.5) * 0.018;
          q = melt(q, limb(x, y, z, [-0.05 + o, 1.265, at - 0.43], [-0.045 + o * 2.4, 1.3 - abs(o) * 0.4, at - 0.5], 0.009, 0.005), 0.006);
        }
        return q;
      },
      lo: [-0.2, 1.08, at - 0.53],
      hi: [0.04, 1.35, at + 0.08],
      cell: c * 0.7,
      paint: (x, y, z) => ['skin', 'inner', (noise(x * 24, y * 24, z * 24) - 0.27) * 0.06],
      bind: on('chest'),
    },
    {
      // Where the two are grown together it glows
      f: (x, y, z) => {
        const u = x - 0.02 - sin(y * 26) * 0.012 - (y - 1.2) * 0.32;
        return ball(u, y, z, 0, 1.28, at - 0.012, 0.014, 0.17, 0.04);
      },
      lo: [-0.06, 1.1, at - 0.07],
      hi: [0.14, 1.46, at + 0.05],
      cell: c * 0.6,
      paint: () => 'glow',
      bind: on('chest'),
    },
  ];
}

/** Pole on the back, with the box that feeds what is on top. */
function pole(d: number, top: number, c: number, more: Field, lo: Piece['lo'], hi: Piece['hi'], paint: Piece['paint']): Piece[] {
  const z0 = d + 0.055;
  return [
    {
      f: (x, y, z) => {
        let q = block(x, y, z, 0, 1.24, z0, 0.105, 0.145, 0.055, 0.016);
        q = min(q, limb(x, y, z, [0, 1.3, z0 + 0.03], [0, top, z0 + 0.05], max(0.014, c * 0.7), max(0.012, c * 0.7)));
        // Belts over the shoulders, a cable that sags
        q = min(q, limb(x, y, z, [0.07, 1.36, z0 + 0.05], [0.09, 1.56, z0 + 0.12], max(0.008, c * 0.6), max(0.008, c * 0.6)));
        return min(q, limb(x, y, z, [0.09, 1.56, z0 + 0.12], [0.01, 1.74, z0 + 0.06], max(0.008, c * 0.6), max(0.008, c * 0.6)));
      },
      lo: [-0.14, 1.06, d - 0.02],
      hi: [0.14, top + 0.03, z0 + 0.17],
      cell: c * 0.85,
      paint: (x, y, z) => (y < 1.4 ? ['strap', 'glow', max(abs(x) - 0.06, abs(y - 1.33) - 0.012, z0 + 0.03 - z)] : 'shoe'),
      bind: on('chest'),
    },
    { f: more, lo, hi, cell: c * 0.85, paint, bind: on('chest') },
  ];
}
/** A street lamp in the shape of a ring, held over everybody. */
function lamp(_S: number, _w: number, d: number, c: number): Piece[] {
  const [y0, z0] = [2.1, d + 0.1 - 0.16];
  const r = max(0.026, c);
  return pole(
    d,
    2.08,
    c,
    (x, y, z) => {
      const flat = sqrt(x * x + (z - z0) ** 2);
      const ring = sqrt((flat - 0.27) ** 2 + (y - y0) ** 2) - r;
      // Four spokes to the pole
      const spoke = max(sqrt(min(abs(x), abs(z - z0)) ** 2 + (y - y0 - 0.012) ** 2) - max(0.009, c * 0.6), flat - 0.27);
      return min(ring, spoke);
    },
    [-0.33, y0 - 0.06, z0 - 0.33],
    [0.33, y0 + 0.06, z0 + 0.33],
    (x, _y, z) => ['shoe', 'glow', 0.245 - sqrt(x * x + (z - z0) ** 2)]
  );
}
/** Sign of a pharmacy, torn from its wall. */
function cross(_S: number, _w: number, d: number, c: number): Piece[] {
  const [y0, z0] = [2.06, d + 0.12];
  const plus = (x: number, y: number, a: number, b: number): number =>
    min(max(abs(x) - a, abs(y - y0) - b), max(abs(x) - b, abs(y - y0) - a));
  return pole(
    d,
    1.95,
    c,
    (x, y, z) => {
      const q = max(plus(x, y, 0.21, 0.077), abs(z - z0) - max(0.03, c));
      return q;
    },
    [-0.24, y0 - 0.24, z0 - 0.07],
    [0.24, y0 + 0.24, z0 + 0.07],
    (x, y) => ['shoe', 'glow', plus(x, y, 0.186, 0.054)]
  );
}

/* ---------- The riot shield: a car door, planks and a road sign, wired together. Middle at 0, front towards -z ---------- */

const bend = (x: number): number => x * x * 0.42;
function door(c: number): Piece[] {
  const thick = max(0.022, c * 1.1);
  return [
    {
      f: (x, y, z) => {
        const w = z - bend(x);
        let q = max(abs(x) - 0.43, abs(y + 0.03) - 0.62, abs(w) - thick, y - 0.53 - (0.43 - abs(x)) * 0.5 - (x > 0 ? 0 : 0.02));
        // Window with bars, a crease along the side, bullet holes at the edge
        q = carve(q, max(abs(x) - 0.32, abs(y - 0.4) - 0.095), 0.02);
        q = melt(q, max(abs(y - 0.12 + x * 0.05) - 0.012, abs(x) - 0.4, abs(w + thick) - 0.012), 0.03);
        for (const u of [-0.2, 0, 0.2]) q = min(q, max(sqrt((x - u) ** 2 + (w + 0.012) ** 2) - max(0.011, c * 0.6), abs(y - 0.4) - 0.14));
        return q;
      },
      lo: [-0.46, -0.68, -0.07],
      hi: [0.46, 0.64, 0.14],
      cell: c,
      paint: (x, y, z) => ['team', 'shoe', min((noise(x * 11, y * 13, z * 9) - 0.27) * 0.08, 0.425 - max(abs(x), abs(y + 0.03) - 0.19))],
      bind: on('chest'),
    },
  ];
}
function planks(c: number): Piece[] {
  return [
    {
      f: (x, y, z) => {
        const w = z - bend(x) + 0.045;
        let q = 1;
        for (const [h, tilt, l] of [
          [-0.12, 0.09, 0.49],
          [-0.36, -0.06, 0.46],
        ]) {
          const v = y - h - x * tilt;
          q = min(
            q,
            max(abs(v) - 0.074 - noise(x * 6, h * 9, 1) * 0.01, abs(w) - max(0.017, c * 0.9), abs(x) - l + noise(y * 40, 3, h) * 0.05)
          );
        }
        return q;
      },
      lo: [-0.5, -0.5, -0.1],
      hi: [0.5, 0.03, 0.1],
      cell: c,
      paint: (x, y, z) => ['cloth', 'inner', abs(((y * 26 + noise(x * 3, y * 40, z) * 1.4) % 1) - 0.5) * 0.02 - 0.0016],
      bind: on('chest'),
    },
  ];
}
function plate(c: number): Piece[] {
  return [
    {
      // Round sign, white with a dark red rim, no letters
      f: (x, y, z) => {
        const w = z - bend(x) + 0.08 + (x - 0.1) * 0.06;
        const r = sqrt((x - 0.12) ** 2 + (y - 0.13) ** 2);
        const q = max(r - 0.225, abs(w) - max(0.012, c * 0.8));
        return carve(q, ball(x, y, z, 0.3, 0.27, -0.06, 0.05, 0.04, 0.08), 0.01);
      },
      lo: [-0.12, -0.12, -0.14],
      hi: [0.37, 0.38, 0.04],
      cell: c * 0.85,
      paint: (x, y) => ['print', 'inner', max(0.158 - sqrt((x - 0.12) ** 2 + (y - 0.13) ** 2), (0.25 - noise(x * 18, y * 18, 4)) * 0.1)],
      bind: on('chest'),
    },
  ];
}
/** Piece of a wall with its steel still in it. About a metre across, middle at 0. */
function rubble(c: number): Piece[] {
  return [
    {
      f: (x, y, z) => {
        let q = max(
          abs(x * 0.9 + y * 0.3) - 0.26,
          abs(y * 0.95 - x * 0.2 + z * 0.2) - 0.2,
          abs(z - y * 0.25) - 0.24,
          abs(x + z) * 0.7 - 0.27,
          abs(x - z + y) * 0.6 - 0.27
        );
        q += (noise(x * 9, y * 9, z * 9) - 0.5) * 0.07 + (noise(x * 26, y * 26, z * 26) - 0.5) * 0.022;
        q = min(q * 0.8, limb(x, y, z, [-0.1, 0.05, 0], [-0.44, 0.17, 0.1], max(0.013, c * 0.7), max(0.013, c * 0.7)));
        return min(q, limb(x, y, z, [0.1, 0, 0.1], [0.4, 0.2, 0.2], max(0.013, c * 0.7), max(0.013, c * 0.7)));
      },
      lo: [-0.47, -0.36, -0.4],
      hi: [0.47, 0.36, 0.4],
      cell: c * 1.2,
      paint: (x, y, z) => ['shoe', 'inner', step(0.26, 0.34, abs(x)) * -0.04 + 0.02 + (noise(x * 12, y * 12, z * 12) - 0.3) * 0.03],
      bind: on('chest'),
    },
  ];
}

const SLIM = [FRAME.walker.shoulder + 0.006, 0.176, 0.122] as const;
const WIDE = [FRAME.boss.shoulder, 0.25, 0.186] as const;
const SET: Record<Worn, (S: number, w: number, d: number, c: number) => Piece[]> = {
  armoured: armour,
  frozen: frost,
  split: twin,
  warden: lamp,
  healer: cross,
};
export const MADE = {
  ...Object.fromEntries(
    WORN.flatMap((w) => [
      [w, (c: number) => SET[w](...SLIM, c)],
      [`${w}+`, (c: number) => SET[w](...WIDE, c)],
    ])
  ),
  door,
  planks,
  plate,
  rubble,
} as Record<GearId, (cell: number) => Piece[]>;
