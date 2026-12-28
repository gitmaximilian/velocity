/**
 * Parts that every body is made of. Pure numbers, so it can run in a worker.
 * Bodies stand with the arms spread a little: feet at 0, facing -z, metres.
 */
import type { BossKind, ZombieKind } from '../../sim/Actor';
import { ball, block, carve, crease, limb, melt, mix, noise, step, type Field, type V3 } from './clay';

export const BONES = [
  'hips',
  'chest',
  'head',
  'armL',
  'foreL',
  'handL',
  'armR',
  'foreR',
  'handR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
] as const;
export type Bone = (typeof BONES)[number];
export type Person = 'rusher' | 'flanker' | 'anchor';
/** Each boss has a body of its own. */
export type Corpse = ZombieKind | 'thrower' | 'bull' | 'caller';
export type Look = Person | Corpse;
export const PEOPLE: Person[] = ['rusher', 'flanker', 'anchor'];
export const NIGHT: Corpse[] = [
  'walker',
  'runner',
  'brute',
  'spitter',
  'bomber',
  'screamer',
  'shield',
  'leaper',
  'boss',
  'thrower',
  'bull',
  'caller',
];
export const BOSS_LOOK: Record<BossKind, Corpse> = { 0: 'boss', 1: 'thrower', 2: 'bull', 3: 'caller' };
/** The heavy ones: thick arms, wide shoulders, bigger gear. */
export const HEAVY: ReadonlySet<Look> = new Set<Look>(['brute', 'boss', 'thrower', 'bull']);

/** What a spot is made of; the colour follows later, from the team and the person. */
export const SLOTS = ['team', 'print', 'cloth', 'cloth2', 'inner', 'shoe', 'sole', 'skin', 'hair', 'strap', 'glow'] as const;
export type Slot = (typeof SLOTS)[number];
export const slot = (s: Slot): number => SLOTS.indexOf(s);

/** Joints. Shoulders and hips sit differently on every build. */
export const SPREAD = 0.52;
export const Y = { hips: 0.94, chest: 1.08, head: 1.545, shoulder: 1.432, elbow: 1.145, wrist: 0.9, thigh: 0.92, knee: 0.49, ankle: 0.085 };
export const FRAME: Record<Look, { shoulder: number; hip: number }> = {
  rusher: { shoulder: 0.158, hip: 0.088 },
  flanker: { shoulder: 0.18, hip: 0.09 },
  anchor: { shoulder: 0.2, hip: 0.1 },
  walker: { shoulder: 0.172, hip: 0.088 },
  runner: { shoulder: 0.166, hip: 0.086 },
  brute: { shoulder: 0.25, hip: 0.112 },
  spitter: { shoulder: 0.18, hip: 0.092 },
  bomber: { shoulder: 0.19, hip: 0.094 },
  screamer: { shoulder: 0.158, hip: 0.086 },
  shield: { shoulder: 0.2, hip: 0.098 },
  leaper: { shoulder: 0.17, hip: 0.088 },
  boss: { shoulder: 0.258, hip: 0.108 },
  thrower: { shoulder: 0.272, hip: 0.116 },
  bull: { shoulder: 0.28, hip: 0.112 },
  caller: { shoulder: 0.196, hip: 0.094 },
};

/** Slope from neck to shoulder. */
export const yokeOf = (x: number, y: number, z: number, S: number, r: number): number =>
  limb(abs(x), y, z, [0.035, 1.478, 0.018], [S * 0.92, 1.43, 0.004], r, r * 0.92);

export type Bind = (x: number, y: number, z: number, put: (b: Bone, w: number) => void) => void;
export interface Piece {
  f: Field;
  lo: V3;
  hi: V3;
  cell: number;
  /**
   * Material, or two of them: the second lies where the distance is below 0. A second distance darkens for trims.
   * Distances instead of blends, so that the border can be drawn sharp however wide the net is.
   */
  paint: (x: number, y: number, z: number) => [Slot, Slot, number, number?] | Slot;
  bind: Bind;
  /** Sheet: u, v from 0 to 1 and strength. */
  print?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => V3;
}

const { min, max, abs, sqrt, cos, sin, PI, pow } = Math;

/** Cross-sections from bottom to top: height, half width, half depth, middle in z. */
export type Rows = [number, number, number, number][];
/** Upright tube with changing oval sections. `box` above 2 makes it squarer. */
export function tube(rows: Rows, box = 2.3): Field {
  const N = 128;
  const y0 = rows[0][0];
  const y1 = rows[rows.length - 1][0];
  const t = new Float32Array((N + 1) * 3);
  for (let i = 0; i <= N; i++) {
    const y = mix(y0, y1, i / N);
    let r = 0;
    while (r < rows.length - 2 && rows[r + 1][0] < y) r++;
    const [a, b, c, d] = [rows[max(0, r - 1)], rows[r], rows[r + 1], rows[min(rows.length - 1, r + 2)]];
    const h = c[0] - b[0];
    const k = (y - b[0]) / h;
    for (let j = 1; j < 4; j++) {
      const m0 = ((c[j] - a[j]) / (c[0] - a[0])) * h;
      const m1 = ((d[j] - b[j]) / (d[0] - b[0])) * h;
      const k2 = k * k;
      const k3 = k2 * k;
      t[i * 3 + j - 1] = (2 * k3 - 3 * k2 + 1) * b[j] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * c[j] + (k3 - k2) * m1;
    }
  }
  return (x, y, z) => {
    const q = min(N, max(0, ((y - y0) / (y1 - y0)) * N));
    const i = min(N - 1, q | 0);
    const k = q - i;
    const o = i * 3;
    const w = mix(t[o], t[o + 3], k);
    const d = mix(t[o + 1], t[o + 4], k);
    const c = z - mix(t[o + 2], t[o + 5], k);
    const u = abs(x) / w;
    const v = abs(c) / d;
    const r = sqrt(x * x + c * c);
    const n = box === 2 ? sqrt(u * u + v * v) : pow(pow(u, box) + pow(v, box), 1 / box);
    const side = n < 1e-3 ? -min(w, d) : r * (1 - 1 / n);
    const end = max(y0 - y, y - y1);
    return side > 0 && end > 0 ? sqrt(side * side + end * end) : max(side, end);
  };
}

/** Everything that belongs to an arm is shaped hanging straight down and then spread. */
const CA = cos(SPREAD);
const SA = sin(SPREAD);
const A: V3 = [0, 0, 0];
export function toArm(shoulder: number, x: number, y: number, z: number): V3 {
  const px = abs(x) - shoulder;
  const py = y - Y.shoulder;
  A[0] = px * CA + py * SA;
  A[1] = Y.shoulder - (px * SA - py * CA);
  A[2] = z;
  return A;
}
export const armField =
  (shoulder: number, f: Field): Field =>
  (x, y, z) => {
    const a = toArm(shoulder, x, y, z);
    return f(a[0], a[1], a[2]);
  };
/** Box around both arms between two heights on the arm. */
export function armBox(shoulder: number, top: number, end: number, r: number): [V3, V3] {
  const x = shoulder + SA * (Y.shoulder - end) + r;
  return [
    [-x, Y.shoulder - CA * (Y.shoulder - end) - r, -r - 0.02],
    [x, Y.shoulder - CA * (Y.shoulder - top) + r, r + 0.02],
  ];
}

/* ---------- Which bone a spot follows ---------- */

export const side = (x: number, l: Bone, r: Bone): Bone => (x < 0 ? l : r);
export function bindArm(shoulder: number, x: number, y: number, z: number, w: number, put: (b: Bone, w: number) => void): void {
  const a = toArm(shoulder, x, y, z);
  const fore = step(0.05, -0.05, a[1] - Y.elbow);
  const hand = step(0.018, -0.018, a[1] - Y.wrist);
  put(side(x, 'armL', 'armR'), w * (1 - fore));
  put(side(x, 'foreL', 'foreR'), w * fore * (1 - hand));
  put(side(x, 'handL', 'handR'), w * hand);
}
/** Torso with sleeves: `trunk` tells how far a spot is from the torso itself. */
export const bindTop =
  (shoulder: number, trunk: Field, r: number): Bind =>
  (x, y, z, put) => {
    const a = toArm(shoulder, x, y, z);
    const along = Y.shoulder - a[1];
    const own = sqrt(a[0] * a[0] + a[2] * a[2]) - r;
    const arm = step(-0.05, 0.055, along) * step(-0.035, 0.035, trunk(x, y, z) - own);
    if (arm > 0) bindArm(shoulder, x, y, z, arm, put);
    const rest = 1 - arm;
    const up = step(0.96, 1.18, y);
    // A long hem moves with the legs a little
    const hem = step(0.97, 0.83, y) * 0.4;
    put('chest', rest * up);
    put('hips', rest * (1 - up) * (1 - hem));
    put(side(x, 'thighL', 'thighR'), rest * (1 - up) * hem);
  };
export const bindArms =
  (shoulder: number): Bind =>
  (x, y, z, put) =>
    bindArm(shoulder, x, y, z, 1, put);
export const bindLegs: Bind = (x, y, z, put) => {
  const leg = step(1.0, 0.8, y);
  // One cloth over the hips, two separate legs below
  const w = 0.004 + 0.05 * step(0.75, 0.88, y);
  const right = step(-w, w, x);
  const shin = step(0.055, -0.055, y - Y.knee);
  const foot = step(0.03, -0.02, y - Y.ankle) * 0.6;
  put('hips', 1 - leg);
  for (const [k, t, s, f] of [
    [1 - right, 'thighL', 'shinL', 'footL'],
    [right, 'thighR', 'shinR', 'footR'],
  ] as const) {
    put(t, leg * k * (1 - shin));
    put(s, leg * k * shin * (1 - foot));
    put(f, leg * k * shin * foot);
  }
};
export const bindFeet: Bind = (x, y, _z, put) => {
  const f = step(0.15, 0.09, y);
  put(side(x, 'footL', 'footR'), f);
  put(side(x, 'shinL', 'shinR'), 1 - f);
};
export const bindHead: Bind = (_x, y, _z, put) => {
  const h = step(1.475, 1.575, y);
  put('head', h);
  put('chest', 1 - h);
};
export const bindSoles: Bind = (x, _y, _z, put) => put(side(x, 'footL', 'footR'), 1);
export const on =
  (b: Bone): Bind =>
  (_x, _y, _z, put) =>
    put(b, 1);

/* ---------- Shared parts ---------- */

/** Creases that run around a limb and gather at joints. */
export const gather = (x: number, y: number, z: number, turns: number, seed: number): number =>
  crease(noise(x * 9 + seed, y * turns + noise(x * 8, y * 5 + seed, z * 8) * 1.7, z * 9 - seed));
/** Long soft pulls across a panel. */
export const drag = (x: number, y: number, z: number, seed: number): number =>
  crease(noise(x * 11 + y * 6 + seed, y * 9 - x * 7, z * 10 + seed)) * 0.6 + (noise(x * 24, y * 24 + seed, z * 24) - 0.5) * 0.5;

export interface Face {
  /** Size of jaw, nose and brow, softness of the cheeks. */
  jaw: number;
  chin: number;
  nose: number;
  brow: number;
  cheek: number;
  neck: number;
  lips: number;
}
export function headField(p: Face): Field {
  return (x, y, z) => {
    const s = abs(x);
    let d = ball(s, y, z, 0, 1.712, 0.01, 0.076, 0.086, 0.097);
    d = melt(d, ball(s, y, z, 0, 1.668, -0.036, 0.066, 0.078, 0.062), 0.03);
    // Jaw runs from below the ear to the chin
    d = melt(d, limb(s, y, z, [0.05 * p.jaw, 1.632, -0.012], [0.017, 1.587, -0.076], 0.017, 0.016), 0.045);
    d = melt(d, ball(s, y, z, 0, 1.583, -0.081, 0.021 * p.chin, 0.015, 0.0165 * p.chin), 0.022);
    d = melt(d, ball(s, y, z, 0.044, 1.655, -0.063, 0.02, 0.0165 * p.cheek, 0.02 * p.cheek), 0.028);
    d = melt(d, limb(s, y, z, [0.012, 1.704, -0.092], [0.047, 1.703, -0.073], 0.0085 * p.brow, 0.009 * p.brow), 0.02);
    // Eyes lie in hollows, with lids over round balls
    d = carve(d, ball(s, y, z, 0.031, 1.684, -0.104, 0.0195, 0.0125, 0.016), 0.014);
    d = melt(d, ball(s, y, z, 0.031, 1.6835, -0.0785, 0.0155, 0.0125, 0.0145), 0.004);
    // Nose
    d = melt(d, limb(s, y, z, [0, 1.696, -0.094], [0, 1.659, -0.1135 - 0.003 * p.nose], 0.0066, 0.0098 * p.nose), 0.014);
    d = melt(d, ball(s, y, z, 0.0105 * p.nose, 1.655, -0.104, 0.0075 * p.nose, 0.0068, 0.0095), 0.006);
    d = carve(d, ball(s, y, z, 0.006 * p.nose, 1.6475, -0.109, 0.0035, 0.004, 0.0045), 0.004);
    // Lips
    d = melt(d, limb(s, y, z, [0, 1.6235, -0.0965], [0.017, 1.6205, -0.088], 0.0058 * p.lips, 0.0036), 0.008);
    d = melt(d, limb(s, y, z, [0, 1.6125, -0.0955], [0.014, 1.6145, -0.0885], 0.0066 * p.lips, 0.004), 0.008);
    d = carve(d, limb(s, y, z, [0, 1.6185, -0.1055], [0.0235, 1.6175, -0.089], 0.0018, 0.0016), 0.005);
    // Ears
    let e = ball(s, y + (z - 0.012) * 0.25, z, 0.0785, 1.672, 0.014, 0.0085, 0.031, 0.0185);
    e = carve(e, ball(s, y, z, 0.0875, 1.676, 0.009, 0.0065, 0.02, 0.0105), 0.005);
    d = melt(d, e, 0.008);
    // Neck with the two cords towards the collarbones
    let n = limb(s, y, z, [0, 1.42, 0.022], [0, 1.63, 0.016], 0.063 * p.neck, 0.053 * p.neck);
    n = melt(n, limb(s, y, z, [0.012, 1.46, -0.036 * p.neck], [0.056, 1.63, 0.018], 0.011, 0.012), 0.02);
    return melt(d, n, 0.022);
  };
}
/** Front of the face on the printed sheet: 20 cm wide from 1.54 m to 1.8 m. */
export const FACE = { x: 0.1, y0: 1.54, y1: 1.8 };
export const headPiece = (p: Face, cell: number): Piece => ({
  f: headField(p),
  lo: [-0.12, 1.44, -0.14],
  hi: [0.12, 1.82, 0.13],
  cell,
  paint: () => 'skin',
  bind: bindHead,
  print: (x, y, _z, _nx, _ny, nz) => [
    ((x + FACE.x) / (FACE.x * 2)) * 0.5,
    (y - FACE.y0) / (FACE.y1 - FACE.y0),
    step(-0.12, -0.42, nz) * step(1.545, 1.56, y),
  ],
});

/** Cloth pulled over nose and mouth. `edge` tells how far a spot is above the upper rim, below 0 is covered. */
export function mask(face: Face, thick: number, fold: number, edge: Field, main: Slot, rim: Slot, cell: number): Piece {
  const h = headField(face);
  return {
    f: (x, y, z) => {
      const s = abs(x);
      let d = h(x, y, z) - thick;
      if (d > 0.04) return d;
      // Stretched from the nose to the chin, so mouth and nostrils are gone
      d = melt(d, limb(x, y, z, [0, 1.66, -0.095], [0, 1.596, -0.078], 0.016 + thick, 0.02 + thick), 0.03);
      d = melt(d, ball(s, y, z, 0.022, 1.618, -0.062, 0.03 + thick, 0.032, 0.032 + thick), 0.03);
      d -= gather(x * 0.6, y - s * 0.35, z * 0.6, 34, 8) * fold * step(-0.002, -0.014, edge(x, y, z));
      return carve(d, -edge(x, y, z), 0.005);
    },
    lo: [-0.13, 1.45, -0.15],
    hi: [0.13, 1.83, 0.14],
    cell,
    paint: (x, y, z) => [main, rim, -0.0085 - edge(x, y, z)],
    bind: bindHead,
  };
}

/** Closed hand around a grip, thumb in front. The bar would run along z at half height of the palm. */
export function handField(k: number, glove: number): Field {
  const F = [-0.031, -0.0105, 0.0095, 0.028];
  return (x, y, z) => {
    let d = block(x, y, z, 0.004, 0.857, -0.002, 0.0135 * k + glove, 0.041, 0.039 * k + glove, 0.013);
    d = melt(d, limb(x, y, z, [0.002, 0.925, 0], [0.003, 0.88, 0], 0.027 * k + glove, 0.0275 * k + glove), 0.03);
    // Ball of the thumb, then the thumb across the fingers
    d = melt(d, limb(x, y, z, [-0.004, 0.878, -0.03], [-0.026, 0.85, -0.049], 0.0145 + glove, 0.0118 + glove), 0.016);
    d = melt(d, limb(x, y, z, [-0.026, 0.85, -0.049], [-0.047, 0.828, -0.041], 0.0112 + glove, 0.0092 + glove), 0.005);
    for (let i = 0; i < 4; i++) {
      const c = F[i] * k;
      const r = (i === 3 ? 0.0083 : 0.0097) * k + glove;
      const y0 = 0.818 + (i === 3 ? 0.006 : 0);
      if (abs(z - c) > 0.045) continue;
      let f = limb(x, y, z, [0.006, y0 + 0.012, c], [-0.003, y0 - 0.014, c * 0.97], r * 1.1, r);
      f = min(f, limb(x, y, z, [-0.003, y0 - 0.014, c * 0.97], [-0.033, y0 - 0.012, c * 0.95], r, r * 0.95));
      f = min(f, limb(x, y, z, [-0.033, y0 - 0.012, c * 0.95], [-0.037, y0 + 0.012, c * 0.93], r * 0.95, r * 0.88));
      d = melt(d, f, 0.005);
    }
    return d;
  };
}

/** Trainers: upper, tongue, laces and a thick curved sole. Toes point out a little. */
export function toFoot(hip: number, x: number, z: number): [number, number] {
  const a = abs(x) - hip - 0.004;
  return [a * 0.99 + z * 0.14, z * 0.99 - a * 0.14];
}
/** Outline of the sole seen from above, below 0 inside. */
export function outline(u: number, z: number, grow: number): number {
  const t = min(1, max(0, (0.092 - z) / 0.27));
  const w = 0.031 + 0.0165 * sin(min(1, t * 1.18) * PI * 0.93 - 0.35) + 0.006 * step(0.35, 0.75, t) + grow;
  const mid = 0.005 * step(0.3, 0.9, t);
  const dz = z > 0.062 ? z - 0.062 : z < -0.15 ? -0.15 - z : 0;
  return sqrt((u - mid) * (u - mid) + dz * dz) - w;
}
export function soleField(hip: number, thick: number): Field {
  return (x, y, z) => {
    const [u, w] = toFoot(hip, x, z);
    const rise = 0.016 * step(-0.1, -0.19, w) + 0.006 * step(0.06, 0.1, w);
    const top = thick + 0.013 * step(-0.02, 0.08, w) + rise * 0.7;
    const o = outline(u, w, 0.004 + 0.003 * cos((y / thick) * 5));
    const h = max(y - top, rise - y);
    const r = 0.008;
    const a = o + r;
    const b = h + r;
    return sqrt(max(a, 0) ** 2 + max(b, 0) ** 2) + min(max(a, b), 0) - r;
  };
}
export function shoeField(hip: number, thick: number, high: number): Field {
  return (x, y, z) => {
    const [u, w] = toFoot(hip, x, z);
    const t = y - thick;
    // Toe box, instep, heel cup and collar
    let d = ball(u, t, w, 0.004, 0.004, -0.118, 0.0465, 0.053, 0.077);
    d = melt(d, limb(u, t, w, [0.003, 0.03, -0.085], [0, 0.066, 0.0], 0.037, 0.04), 0.035);
    d = melt(d, ball(u, t, w, 0, 0.03, 0.045, 0.036, 0.052, 0.045), 0.03);
    d = melt(d, limb(u, t, w, [0, 0.05, 0.022], [0, 0.07 + high, 0.02], 0.041, 0.043), 0.022);
    d = carve(d, limb(u, t, w, [0, 0.1 + high, 0.02], [0, 0.2 + high, 0.02], 0.035, 0.035), 0.008);
    // Laces lie across the instep
    for (let i = 0; i < 4; i++) {
      const q = i / 3;
      const lz = mix(-0.095, -0.034, q);
      const ly = mix(0.056, 0.092, q);
      d = min(d, limb(abs(u - 0.003), t, w, [0, ly + 0.0025, lz], [0.019, ly - 0.008, lz + 0.003], 0.0042, 0.0036));
    }
    return max(d, -t - 0.004);
  };
}
export function shoes(hip: number, thick: number, high: number, cell: number): Piece[] {
  const x = hip + 0.085;
  return [
    {
      f: soleField(hip, thick),
      lo: [-x, -0.01, -0.21],
      hi: [x, 0.07, 0.12],
      cell,
      paint: (px, y, z) => {
        const [, w] = toFoot(hip, px, z);
        return ['sole', 'team', max(abs(y - thick * 0.62 - 0.05 * max(0, w)) - 0.0055, -0.035 - w)];
      },
      bind: bindSoles,
    },
    {
      f: shoeField(hip, thick, high),
      lo: [-x, 0.02, -0.21],
      hi: [x, thick + 0.12 + high, 0.12],
      cell,
      paint: (px, y, z) => {
        const [u, w] = toFoot(hip, px, z);
        const t = y - thick;
        // Heel tab and a swept panel in the colour of the team
        const heel = max(0.057 - w, 0.025 - t);
        const sweep = max(abs(t - 0.03 - (w + 0.03) * 0.42) - 0.0075, 0.022 - abs(u), -0.068 - w);
        return ['shoe', 'team', min(heel, sweep)];
      },
      bind: bindFeet,
    },
  ];
}

export interface Legs {
  hip: number;
  /** Waist, seat, thigh, knee, calf, hem: radius of the cloth. */
  waist: [number, number];
  seat: [number, number];
  thigh: number;
  knee: number;
  calf: number;
  hem: number;
  end: number;
  fold: number;
  cargo?: boolean;
  slot: Slot;
  stripe?: Slot;
  /** Cuts the cloth off where it is above 0. */
  rag?: Field;
}
export function legs(o: Legs, cell: number): Piece {
  const trunk = tube([
    [0.86, o.seat[0] * 0.9, o.seat[1] * 0.92, 0.014],
    [0.91, o.seat[0], o.seat[1], 0.014],
    [0.97, mix(o.seat[0], o.waist[0], 0.45), mix(o.seat[1], o.waist[1], 0.4), 0.01],
    [1.04, o.waist[0], o.waist[1], 0.002],
  ]);
  const h = o.hip;
  const f: Field = (x, y, z) => {
    const s = abs(x);
    let d = limb(s, y, z, [h * 0.98, 0.86, 0.008], [h, 0.5, 0], o.thigh, o.knee);
    d = melt(d, limb(s, y, z, [h, 0.5, 0], [h, 0.33, 0.016], o.knee, o.calf), 0.03);
    d = melt(d, limb(s, y, z, [h, 0.33, 0.016], [h + 0.002, o.end + 0.02, 0.018], o.calf, o.hem), 0.03);
    d = melt(d, trunk(x, y, z), 0.05);
    // Wide trousers must not grow together between the legs
    if (s < 0.05 && y < 0.83) d = carve(d, max(s - 0.0095, y - 0.79), 0.012);
    // Seat
    d = melt(d, ball(s, y, z, 0.06, 0.885, 0.055, 0.075, 0.075, 0.062), 0.05);
    if (o.cargo) {
      const p = block(s, y, z, h + 0.075, 0.645, 0.01, 0.02, 0.078, 0.062, 0.012);
      d = melt(d, p, 0.006);
      d = min(d, block(s, y, z, h + 0.081, 0.712, 0.01, 0.0195, 0.021, 0.0655, 0.006));
    }
    // Cloth gathers above the shoe, behind the knee and from the crotch
    const k = o.fold;
    if (k && d < 0.03) {
      const low = step(0.34, 0.12, y);
      const knee = step(0.13, 0.02, abs(y - 0.5));
      const top = step(0.7, 0.86, y) * step(0.99, 0.9, y);
      d -= gather(x, y, z, 34, 3) * k * (0.0085 * low + 0.006 * knee * (z > 0 ? 1 : 0.6));
      d -= drag(x, y, z, 7) * k * (0.0025 + 0.0045 * top);
      d -= low * k * 0.004;
    }
    return max(d, o.end - y, o.rag ? o.rag(x, y, z) : -1);
  };
  const r = max(o.seat[0], h + o.thigh) + 0.03;
  return {
    f,
    lo: [-r, o.end - 0.015, -0.16],
    hi: [r, 1.06, 0.17],
    cell,
    paint: (x, y, z) => {
      if (!o.stripe) return o.slot;
      const s = abs(x) - h;
      return [o.slot, o.stripe, max(abs(z - 0.008) - 0.014, 0.025 - s)];
    },
    bind: bindLegs,
  };
}

/** Printed sheet for torso: front on the lower right quarter, back above it. Heights from y0 to y1, 30 cm wide. */
export const TORSO = { x: 0.15 };
export function sheet(y0: number, y1: number): NonNullable<Piece['print']> {
  return (x, y, _z, _nx, _ny, nz) => {
    const back = nz > 0;
    const u = 0.5 + ((back ? x : -x) + TORSO.x) / (TORSO.x * 2) / 2;
    const v = (y - y0) / (y1 - y0);
    const w = step(0.35, 0.55, abs(nz)) * step(-0.02, 0.02, v) * step(1.02, 0.98, v) * step(0.15, 0.145, abs(x));
    return [min(1, max(0.5, u)), (back ? 0.5 : 0) + min(1, max(0, v)) * 0.5, w];
  };
}

export function hands(S: number, k: number, glove: number, cell: number, main: Slot, cuff: Slot): Piece {
  const [lo, hi] = armBox(S, 0.96, 0.78, 0.075);
  const f = handField(k, glove);
  return {
    f: armField(S, f),
    lo: [lo[0], lo[1], -0.085],
    hi: [hi[0], hi[1], 0.07],
    cell,
    paint: (x, y, z) => {
      const a = toArm(S, x, y, z);
      return [main, cuff, 0.907 - a[1]];
    },
    bind: bindArms(S),
  };
}
