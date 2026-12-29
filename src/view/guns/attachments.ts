import type { Paint } from '../../maps/Baker';
import type { Pt } from './Mesher';
import { BRIGHT, INK, LENS, METAL, POLY, STEEL, TRITIUM, type Gun, type Spec } from './Gun';

/** Barrel with muzzle device. Returns the distance of the muzzle. */
/** Barrels are dark, only the worn edge shines. */
const GUNMETAL: Paint = { c: 0x4a5058, r: 0.3, m: 0.85 };

export function barrel(g: Gun, s: Spec, pistol: boolean): number {
  const { barrel: kind, muzzle } = g.a;
  const [f0, f1, r0] = s.barrel;
  const long = kind === 'short' ? 0.62 : kind === 'heavy' ? 1.16 : 1;
  const r = r0 * (kind === 'heavy' ? 1.3 : 1);
  const y = s.bore;
  let end = f0 + (f1 - f0) * long;
  const bare = muzzle === 'none' && (pistol || s.crown === false);
  g.turn(GUNMETAL, 0, y, [
    [f0 - 0.06, 0],
    [f0 - 0.06, r],
    [end - 0.001, r],
    [end, r - 0.001],
    ...(bare
      ? ([
          [end, r * 0.62],
          [end - 0.02, r * 0.62],
          [end - 0.02, 0],
        ] as [number, number][])
      : ([[end, 0]] as [number, number][])),
  ]);
  if (kind === 'heavy' && end - f0 > 0.05) {
    // Flutes
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.52;
      g.box(INK, Math.cos(a) * r * 0.93, y + Math.sin(a) * r * 0.93, (f0 + end) / 2, r * 0.42, r * 0.22, (end - f0) * 0.72, {
        rz: a + Math.PI / 2,
        bevel: 0,
      });
    }
  }
  const bore = (e: number, k: number): [number, number][] => [
    [e, k],
    [e - 0.018, k],
    [e - 0.018, 0],
  ];
  if (muzzle === 'suppressor') {
    const l = pistol ? 0.115 : 0.165;
    // As thick on a heavy barrel as on any other, or it would rise into low sights
    const R = Math.max(pistol ? 0.0145 : 0.0175, r0 * 1.75);
    const e = end + l;
    g.turn(
      POLY,
      0,
      y,
      [[end - 0.022, 0], [end - 0.022, R * 0.78], [end - 0.004, R * 0.78], [end, R], [e - 0.004, R], [e, R - 0.003], ...bore(e, r * 0.75)],
      24
    );
    for (let i = 0; i < 3; i++)
      g.turn(
        METAL,
        0,
        y,
        [
          [e - 0.018 - i * 0.008, R],
          [e - 0.017 - i * 0.008, R + 0.0006],
          [e - 0.014 - i * 0.008, R + 0.0006],
          [e - 0.013 - i * 0.008, R],
        ],
        24
      );
    g.turn(
      g.skin,
      0,
      y,
      [
        [end + 0.012, R],
        [end + 0.0125, R + 0.0005],
        [end + 0.02, R + 0.0005],
        [end + 0.0205, R],
      ],
      24
    );
    end = e;
  } else if (muzzle === 'compensator') {
    const w = r * 3;
    const e = end + 0.052;
    const c = w * 0.24;
    const outline: Pt[] = [
      [-w / 2, y - w / 2 + c],
      [-w / 2 + c, y - w / 2],
      [w / 2 - c, y - w / 2],
      [w / 2, y - w / 2 + c],
      [w / 2, y + w / 2 - c],
      [w / 2 - c, y + w / 2],
      [-w / 2 + c, y + w / 2],
      [-w / 2, y + w / 2 - c],
    ];
    g.slab(METAL, outline, end - 0.012, e, { bevel: 0.002 });
    for (let i = 0; i < 3; i++) {
      g.box(INK, 0, y + w * 0.42, end + 0.008 + i * 0.013, w * 0.5, w * 0.19, 0.006, { bevel: 0 });
      g.box(INK, 0, y + w * 0.08, end + 0.008 + i * 0.013, w * 1.02, w * 0.36, 0.005, { bevel: 0 });
    }
    g.turn(
      INK,
      0,
      y,
      [
        [e - 0.001, 0],
        [e - 0.001, r * 0.8],
        [e + 0.0004, r * 0.8],
        [e + 0.0004, 0],
      ],
      14
    );
    end = e;
  } else if (muzzle === 'brake') {
    const e = end + 0.06;
    const w = r * 3.9;
    g.turn(METAL, 0, y, [[end - 0.012, 0], [end - 0.012, r * 1.45], [e - 0.004, r * 1.45], [e, r * 1.2], ...bore(e, r * 0.75)]);
    for (let i = 0; i < 3; i++) {
      const f = end + 0.008 + i * 0.018;
      const ear: Pt[] = [
        [f - 0.002, y - r * 1.25],
        [f + 0.007, y - r * 1.25],
        [f + 0.001, y + r * 1.25],
        [f - 0.008, y + r * 1.25],
      ];
      g.prof(METAL, ear, w, { bevel: 0.0014 });
    }
    end = e;
  } else if (!bare) {
    // Bird cage: slots around a short tube
    const R = r * 1.42;
    const e = end + 0.036;
    g.turn(METAL, 0, y, [[end - 0.012, 0], [end - 0.012, R], [e - 0.002, R], [e, R - 0.002], ...bore(e, r * 0.8)]);
    if (g.fine)
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        g.box(INK, Math.cos(a) * R * 0.94, y + Math.sin(a) * R * 0.94, end + 0.018, R * 0.42, R * 0.24, 0.021, {
          rz: a + Math.PI / 2,
          bevel: 0,
        });
      }
    end = e;
  }
  return end;
}

export interface Sight {
  y: number;
  f: number;
  /** Half size of the glass. */
  glass: [number, number] | null;
  /** Its corners below and above. */
  round?: [number, number];
  /** Half size of a glass that enlarges. */
  lens?: [number, number];
}

/** Rounded rectangle around the axis of a sight. `r` is the corner below and above. */
const window4 = (y: number, w: number, h: number, [low, high]: [number, number], n = 7): Pt[] => {
  const out: Pt[] = [];
  const corners: [number, number, number][] = [
    [-1, -1, low],
    [1, -1, low],
    [1, 1, high],
    [-1, 1, high],
  ];
  corners.forEach(([sx, sy, r], i) => {
    for (let k = 0; k < n; k++) {
      const a = Math.PI * (1 + i / 2 + k / (n - 1) / 2);
      out.push([sx * (w - r) + Math.cos(a) * r, y + sy * (h - r) + Math.sin(a) * r]);
    }
  });
  return out;
};
/** A window whose edge has the same width everywhere. `w` and `h` are half the opening. */
function frame(g: Gun, p: Paint, y: number, w: number, h: number, r: [number, number], t: number, f0: number, f1: number): void {
  const n = g.fine ? 8 : 3;
  g.slab(p, window4(y, w + t, h + t, [r[0] + t, r[1] + t], n), f0, f1, {
    bevel: Math.min(0.0004, t * 0.3),
    holes: [window4(y, w, h, r, n)],
  });
}
/** Flat foot on the rail, the same to both sides. `w` is half its width. */
function foot(g: Gun, y: number, f0: number, f1: number, w: number, h: number): void {
  g.prof(
    POLY,
    [
      [f0, y],
      [f0 + 0.0012, y + h * 0.72, 0.002],
      [f0 + 0.005, y + h, 0.002],
      [f1 - 0.003, y + h, 0.002],
      [f1, y + h * 0.6, 0.002],
      [f1, y],
    ],
    w * 2,
    { bevel: 0.0014 }
  );
  for (const x of [-1, 1]) g.box(INK, x * w, y + h * 0.42, (f0 + f1) / 2, 0.0006, 0.0018, (f1 - f0) * 0.56, { bevel: 0 });
}

/** Everything the eye looks through. */
export function optic(g: Gun, s: Spec, pistol: boolean): Sight {
  const kind = g.a.optic;
  const f = s.sight;
  const base = s.top + (s.rail ? 0.0086 : 0);
  if (kind === 'iron') return irons(g, s, pistol);
  if (!s.rail) g.box(POLY, 0, s.top + 0.002, f, 0.0215, 0.006, pistol ? 0.044 : 0.07, { bevel: 0.0015 });
  const seat = s.rail ? base : s.top + 0.004;
  // Half the width of the gun right below: no sight is wider than what it sits on
  const half = Math.min(0.0195, Math.max(0.0118, g.halfWidth(f - 0.05, f + 0.03, s.top - 0.016, s.top + 0.002)));
  if (kind === 'lv' || kind === 'lvt') {
    // Open to the top: a low cradle, two slim posts and a small emitter, the dot floats between them.
    // Never wider than the gun it sits on
    const h = Math.min(0.0165, Math.max(0.0105, g.halfWidth(f - 0.05, f + 0.03, s.top - 0.016, s.top + 0.002)));
    const y = seat + 0.0095 + h * 0.62;
    g.box(POLY, 0, seat + 0.0015, f + 0.004, h * 2 - 0.002, 0.003, 0.034, { bevel: 0.001 });
    if (kind === 'lvt') {
      // The same window with a hair of a frame all around, the screen sits in it. The dot is its middle
      const [w, v] = [h - 0.0011, Math.min(0.0115, h * 0.8)];
      g.slab(
        METAL,
        [
          [-h, seat + 0.002, 0.0015],
          [h, seat + 0.002, 0.0015],
          [h, y + v + 0.0011, 0.0032],
          [-h, y + v + 0.0011, 0.0032],
        ],
        f - 0.004,
        f + 0.0005,
        {
          bevel: 0.0004,
          holes: [
            [
              [-w, y - v, 0.0024],
              [w, y - v, 0.0024],
              [w, y + v, 0.0024],
              [-w, y + v, 0.0024],
            ],
          ],
        }
      );
      // Sensor below the window, hidden from the eye
      g.box(INK, 0, seat + 0.0048, f + 0.007, h * 1.2, 0.0046, 0.013, { bevel: 0.0011 });
      g.box(LENS, 0, seat + 0.0049, f + 0.0138, h * 0.9, 0.0026, 0.0008, { bevel: 0 });
      return { y, f: f - 0.001, glass: [w + 0.0003, v + 0.0003] };
    }
    g.slab(
      METAL,
      [
        [-h, seat + 0.002, 0.0015],
        [h, seat + 0.002, 0.0015],
        [h, seat + 0.008],
        [h - 0.002, seat + 0.008],
        [h - 0.0045, seat + 0.0045, 0.002],
        [0.0045 - h, seat + 0.0045, 0.002],
        [0.002 - h, seat + 0.008],
        [-h, seat + 0.008],
      ],
      f - 0.005,
      f + 0.002,
      { bevel: 0.0006 }
    );
    const top = y + 0.0025;
    for (const q of [-1, 1])
      g.box(METAL, q * (h - 0.0009), (seat + 0.006 + top) / 2, f - 0.0015, 0.0018, top - seat - 0.006, 0.006, { bevel: 0.0007 });
    g.box(INK, 0, seat + 0.0062, f + 0.007, h * 0.85, 0.0055, 0.01, { bevel: 0.0011 });
    g.box(LENS, 0, seat + 0.0067, f + 0.0018, h * 0.5, 0.0026, 0.0008, { bevel: 0 });
    return { y, f: f - 0.002, glass: [h - 0.002, 0.009] };
  }
  if (kind === 'thermal') {
    // A closed box with a wide lens in front and a small screen behind. The box ends where the screen does
    const w = Math.max(0.0165, half);
    const h = w * 0.86;
    const y = seat + 0.0072 + h;
    g.loft(
      POLY,
      [
        [f - 0.05, y, w * 2 - 0.0012, h * 2 - 0.0012],
        [f - 0.045, y, w * 2, h * 2],
        [f + 0.026, y, w * 2, h * 2],
        [f + 0.044, y, w * 1.84, h * 1.84],
      ],
      w * 0.2,
      4
    );
    foot(g, seat, f - 0.034, f + 0.03, w * 0.72, 0.0084);
    const R = h * 0.8;
    g.turn(
      METAL,
      0,
      y,
      [
        [f + 0.043, R],
        [f + 0.048, R],
        [f + 0.048, R - 0.0013],
        [f + 0.0455, R - 0.0013],
      ],
      32
    );
    g.turn(
      LENS,
      0,
      y,
      [
        [f + 0.0455, R - 0.0013],
        [f + 0.0468, 0],
      ],
      32
    );
    for (const x of [-1, 1]) g.box(g.skin, x * w, y, f - 0.01, 0.0008, 0.003, 0.044, { bevel: 0.0002 });
    return { y, f: f - 0.05, glass: null, lens: [w - 0.0016, h - 0.0016] };
  }
  if (kind === 'reflex') {
    // A hair of a frame, the same all around, on a flat foot
    const t = 0.0013;
    const w = Math.min(0.0168, half - t);
    const h = w * 0.82;
    const round: [number, number] = [w * 0.24, w * 0.5];
    const y = seat + 0.0082 + h;
    foot(g, seat, f - 0.017, f + 0.017, w * 0.72, 0.0066);
    frame(g, METAL, y, w, h, round, t, f + 0.005, f + 0.0105);
    // The lamp that draws the point, in the middle and below the window
    g.box(INK, 0, seat + 0.0072, f - 0.009, w * 0.46, 0.0022, 0.009, { bevel: 0.0008 });
    g.box(LENS, 0, seat + 0.0074, f - 0.0043, w * 0.32, 0.0012, 0.0008, { bevel: 0 });
    return { y, f: f + 0.0078, glass: [w, h], round };
  }
  if (kind === 'holo') {
    // Wider than high, with an even hood one finger deep
    const t = 0.0015;
    const w = half - t;
    const h = w * 0.7;
    const round: [number, number] = [w * 0.17, w * 0.17];
    const y = seat + 0.0098 + h;
    foot(g, seat, f - 0.03, f + 0.026, w * 0.72, 0.0082);
    frame(g, METAL, y, w, h, round, t, f + 0.002, f + 0.015);
    g.box(INK, 0, seat + 0.0086, f - 0.016, w * 0.56, 0.0024, 0.016, { bevel: 0.0009 });
    g.box(LENS, 0, seat + 0.0088, f - 0.0077, w * 0.4, 0.0013, 0.0008, { bevel: 0 });
    for (const x of [-1, 1]) g.box(g.skin, x * (w + t + 0.0001), y, f + 0.0085, 0.0008, h * 0.9, 0.0046, { bevel: 0.0002 });
    return { y, f: f + 0.0085, glass: [w, h], round };
  }
  const big = kind === 'scope';
  const R = big ? 0.0132 : 0.0142;
  const y = seat + (big ? 0.0345 : 0.0295);
  const c = f + (big ? 0.03 : 0);
  if (big)
    g.turn(
      POLY,
      0,
      y,
      [
        [c - 0.145, 0],
        [c - 0.145, 0.0201],
        [c - 0.144, 0.0208],
        [c - 0.112, 0.0205],
        [c - 0.102, 0.0178],
        [c - 0.088, R],
        [c + 0.062, R],
        [c + 0.09, 0.0204],
        [c + 0.168, 0.0204],
        [c + 0.17, 0.019],
        [c + 0.162, 0.0182],
        [c + 0.162, 0],
      ],
      g.fine ? 56 : 26
    );
  else {
    g.turn(
      POLY,
      0,
      y,
      [
        [c - 0.062, 0],
        [c - 0.062, 0.0181],
        [c - 0.061, 0.0188],
        [c - 0.042, 0.0185],
        [c - 0.036, 0.0163],
        [c - 0.032, R],
        [c + 0.022, R],
        [c + 0.034, 0.0178],
        [c + 0.062, 0.0178],
        [c + 0.064, 0.0166],
        [c + 0.056, 0.0157],
        [c + 0.056, 0],
      ],
      g.fine ? 56 : 24
    );
    g.loft(
      POLY,
      [
        [c - 0.03, y - 0.011, 0.024, 0.026],
        [c + 0.024, y - 0.011, 0.024, 0.026],
      ],
      0.006,
      2
    );
  }
  const back = c - (big ? 0.145 : 0.062);
  const front = c + (big ? 0.162 : 0.056);
  g.turn(
    LENS,
    0,
    y,
    [
      [back - 0.0006, 0],
      [back - 0.0004, 0.015],
      [back + 0.001, 0.015],
    ],
    24
  );
  g.turn(
    LENS,
    0,
    y,
    [
      [front - 0.001, big ? 0.0175 : 0.0152],
      [front + 0.0006, big ? 0.0175 : 0.0152],
      [front + 0.0014, 0],
    ],
    24
  );
  // One low cap on top and one on each side, coloured ring
  const t = big ? c - 0.012 : c - 0.004;
  g.post(
    METAL,
    [
      [y + R - 0.002, t, 0.018, 0.018],
      [y + R + 0.006, t, 0.018, 0.018],
      [y + R + 0.0062, t, 0.0155, 0.0155],
      [y + R + 0.0095, t, 0.0155, 0.0155],
      [y + R + 0.0105, t, 0.0142, 0.0142],
    ],
    0.0092,
    4
  );
  for (const s of [1, -1]) g.disc(METAL, s, t, y, R + 0.0068, big ? 0.0082 : 0.0074, 16, g.b, 0.016);
  g.turn(
    g.skin,
    0,
    y,
    big
      ? [
          [c + 0.154, 0.0203],
          [c + 0.1545, 0.0208],
          [c + 0.1595, 0.0208],
          [c + 0.16, 0.0203],
        ]
      : [
          [c + 0.052, 0.0177],
          [c + 0.0525, 0.0182],
          [c + 0.0575, 0.0182],
          [c + 0.058, 0.0177],
        ],
    24
  );
  if (big) {
    for (const k of [-0.055, 0.035]) {
      g.loft(
        METAL,
        [
          [c + k - 0.009, y - 0.001, 0.0332, 0.032],
          [c + k + 0.009, y - 0.001, 0.0332, 0.032],
        ],
        0.011,
        1
      );
      g.box(METAL, 0, (y + seat) / 2 - 0.006, c + k, 0.024, y - seat - 0.008, 0.018, { bevel: 0.002 });
      for (const x of [-1, 1]) g.box(BRIGHT, x * 0.0146, y + 0.014, c + k, 0.003, 0.004, 0.004, { bevel: 0.0008 });
    }
    g.box(INK, 0, y, c - 0.112, 0.0395, 0.005, 0.01, { bevel: 0.002 });
  } else {
    g.box(METAL, 0, seat + 0.0095, c - 0.002, 0.018, 0.012, 0.05, { bevel: 0.002 });
    foot(g, seat, c - 0.034, c + 0.03, 0.0122, 0.0078);
  }
  return { y, f: back, glass: null, lens: big ? [0.0197, 0.0197] : [0.0177, 0.0177] };
}

/** Rear ring and front post, or notch and blade on pistols. */
function irons(g: Gun, s: Spec, pistol: boolean): Sight {
  const [rear, front, h] = s.iron;
  const y = s.top + h;
  if (pistol) {
    // The slide carries them, so they move with it
    // Barrels that tip open take the front one along
    const tip = s.kind === 'break' ? g.swing : s.kind === 'pistol' ? g.bolt : g.b;
    const into = s.kind === 'pistol' ? g.bolt : g.b;
    g.slab(
      INK,
      [
        [-0.0115, s.top - 0.002],
        [0.0115, s.top - 0.002],
        [0.0105, y, 0.0012],
        [0.0034, y],
        [0.0034, y - 0.0062],
        [-0.0034, y - 0.0062],
        [-0.0034, y],
        [-0.0105, y, 0.0012],
      ],
      rear - 0.005,
      rear + 0.005,
      { bevel: 0.0008, into }
    );
    for (const x of [-1, 1]) g.slab(TRITIUM, ring6(x * 0.0067, y - 0.0033, 0.0014), rear - 0.0054, rear - 0.0049, { bevel: 0, into });
    g.prof(
      INK,
      [
        [front - 0.009, s.top - 0.002],
        [front - 0.0045, y, 0.0012],
        [front + 0.0045, y, 0.0012],
        [front + 0.0065, s.top - 0.002],
      ],
      0.0042,
      { bevel: 0.0006, into: tip }
    );
    g.slab(TRITIUM, ring6(0, y - 0.0034, 0.0015), front - 0.0082, front - 0.0055, { bevel: 0, into: tip });
    return { y, f: rear, glass: null };
  }
  const onRail = s.rail && rear > s.rail[0] - 0.01;
  const b = s.top + (onRail ? 0.0086 : 0);
  // Folding rear sight: base, arm, thin ring
  g.box(METAL, 0, b + 0.0035, rear, 0.024, 0.008, 0.026, { bevel: 0.002 });
  g.disc(STEEL, 1, rear - 0.004, b + 0.005, 0.0148, 0.0042, 10);
  const R = 0.0086;
  const arm: Pt[] = [
    [-0.0085, b + 0.004],
    [0.0085, b + 0.004],
    [0.0062, y - R - 0.0015, 0.002],
    [R + 0.0028, y - 0.004, 0.005],
    [R + 0.0028, y + 0.005, 0.006],
    [0.0045, y + R + 0.0028, 0.005],
    [-0.0045, y + R + 0.0028, 0.005],
    [-R - 0.0028, y + 0.005, 0.006],
    [-R - 0.0028, y - 0.004, 0.005],
    [-0.0062, y - R - 0.0015, 0.002],
  ];
  const n = 16;
  const hole: Pt[] = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * R, y + Math.sin((i / n) * Math.PI * 2) * R]);
  g.slab(METAL, arm, rear - 0.0035, rear + 0.0035, { bevel: 0.0012, holes: [hole] });
  // Front post between two ears
  const fb = s.rail && front < s.rail[1] ? s.top + 0.0086 : s.bore + s.barrel[2] * 0.7;
  g.prof(
    METAL,
    [
      [front - 0.014, fb - 0.001],
      [front - 0.01, fb + 0.008, 0.003],
      [front + 0.01, fb + 0.008, 0.003],
      [front + 0.014, fb - 0.001],
    ],
    0.02,
    { bevel: 0.0018 }
  );
  g.slab(
    METAL,
    [
      [-0.0085, fb + 0.004],
      [0.0085, fb + 0.004],
      [0.0125, y - 0.004, 0.004],
      [0.0118, y + 0.009, 0.002],
      [0.0092, y + 0.008, 0.002],
      [0.0098, y - 0.003, 0.004],
      [0.0055, y - 0.0105, 0.004],
      [-0.0055, y - 0.0105, 0.004],
      [-0.0098, y - 0.003, 0.004],
      [-0.0092, y + 0.008, 0.002],
      [-0.0118, y + 0.009, 0.002],
      [-0.0125, y - 0.004, 0.004],
    ],
    front - 0.004,
    front + 0.004,
    { bevel: 0.0008 }
  );
  g.slab(
    INK,
    [
      [-0.0021, y - 0.012],
      [0.0021, y - 0.012],
      [0.0013, y],
      [-0.0013, y],
    ],
    front - 0.002,
    front + 0.002,
    { bevel: 0 }
  );
  g.slab(TRITIUM, ring6(0, y - 0.0016, 0.0013), front - 0.0026, front - 0.0019, { bevel: 0 });
  return { y, f: rear, glass: null };
}
const ring6 = (x: number, y: number, r: number): Pt[] =>
  Array.from({ length: 8 }, (_, i) => [x + Math.cos((i / 8) * Math.PI * 2) * r, y + Math.sin((i / 8) * Math.PI * 2) * r]);

/** Grip, stop or laser. Returns the laser window. */
export function underbarrel(g: Gun, s: Spec, pistol: boolean): [number, number, number] | null {
  const kind = g.a.underbarrel;
  const [f, y] = pistol ? [0.095, s.bore - 0.018] : [s.fore[0], s.fore[1] - s.fore[3] / 2];
  if (kind === 'laser') {
    const [x, ly, lf] = pistol ? [0, y - 0.0095, f] : [s.fore[2] / 2 + 0.009, s.fore[1] + 0.012, s.fore[0] + 0.075];
    g.box(POLY, x, ly, lf, 0.021, 0.018, 0.052, { bevel: 0.0035 });
    g.box(METAL, x, ly, lf - 0.01, 0.0216, 0.008, 0.012, { bevel: 0.001 });
    g.turn(
      METAL,
      x,
      ly,
      [
        [lf + 0.024, 0.0068],
        [lf + 0.03, 0.0068],
        [lf + 0.03, 0.0045],
        [lf + 0.0275, 0.0045],
        [lf + 0.0275, 0],
      ],
      14
    );
    g.turn(
      TRITIUM,
      x,
      ly,
      [
        [lf + 0.0276, 0.003],
        [lf + 0.0282, 0],
      ],
      10
    );
    if (!pistol) g.box(POLY, s.fore[2] / 2, ly, lf, 0.008, 0.012, 0.03, { bevel: 0.0015 });
    return [x, ly, -(lf + 0.031)];
  }
  if (pistol || kind === 'none') return null;
  g.box(METAL, 0, y - 0.002, f, 0.023, 0.008, 0.044, { bevel: 0.002 });
  if (kind === 'vertical') {
    g.post(
      POLY,
      [
        [y - 0.004, f, 0.026, 0.032],
        [y - 0.014, f, 0.024, 0.027],
        [y - 0.04, f, 0.027, 0.029],
        [y - 0.068, f, 0.026, 0.028],
        [y - 0.076, f, 0.028, 0.031],
        [y - 0.08, f, 0.025, 0.028],
      ],
      0.011,
      3
    );
    for (let i = 0; i < 4; i++)
      g.post(
        INK,
        [
          [y - 0.026 - i * 0.009, f, 0.0272, 0.0292],
          [y - 0.029 - i * 0.009, f, 0.0276, 0.0296],
          [y - 0.032 - i * 0.009, f, 0.0272, 0.0292],
        ],
        0.011,
        3
      );
  } else {
    g.prof(
      POLY,
      [
        [f + 0.052, y - 0.002, 0.003],
        [f - 0.03, y - 0.002, 0.004],
        [f - 0.042, y - 0.036, 0.006],
        [f - 0.026, y - 0.046, 0.008],
        [f - 0.006, y - 0.04, 0.014],
        [f + 0.056, y - 0.01, 0.004],
      ],
      0.025,
      { bevel: 0.005, steps: 2 }
    );
    g.slots(f - 0.012, f + 0.03, y - 0.014, 0.008, 0.0125, 3, 0.004);
  }
  return null;
}
