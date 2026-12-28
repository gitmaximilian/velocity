import { ball, block, carve, limb, melt, noise, step, type Field, type V3 } from './clay';
import {
  armBox,
  armField,
  bindArms,
  bindHead,
  bindTop,
  drag,
  FRAME,
  gather,
  headField,
  headPiece,
  legs,
  on,
  sheet,
  shoes,
  toArm,
  tube,
  yokeOf,
  type Bind,
  type Corpse,
  type Face,
  type Piece,
  type Slot,
} from './parts';

const { max, min, abs, sqrt, sin, cos, PI } = Math;

/** Open hand with long fingers, bent like a rake. */
function clawField(k: number): Field {
  const F = [-0.034, -0.012, 0.011, 0.032];
  return (x, y, z) => {
    let d = block(x, y, z, 0, 0.862, -0.001, 0.0125 * k, 0.038, 0.037 * k, 0.011);
    d = melt(d, limb(x, y, z, [0, 0.93, 0], [0, 0.885, 0], 0.024 * k, 0.023 * k), 0.03);
    d = melt(d, limb(x, y, z, [-0.002, 0.88, -0.03 * k], [-0.018, 0.845, -0.062 * k], 0.0125 * k, 0.0095 * k), 0.014);
    d = melt(d, limb(x, y, z, [-0.018, 0.845, -0.062 * k], [-0.038, 0.815, -0.058 * k], 0.009 * k, 0.005 * k), 0.005);
    for (let i = 0; i < 4; i++) {
      const c = F[i] * k;
      const l = [0.92, 1.04, 1, 0.82][i];
      const a: V3 = [0.002, 0.828, c];
      const b: V3 = [0.004, 0.828 - 0.042 * l, c * 1.25];
      const e: V3 = [-0.01, 0.828 - 0.074 * l, c * 1.38];
      const g: V3 = [-0.034, 0.828 - 0.092 * l, c * 1.42];
      let f = limb(x, y, z, a, b, 0.0098 * k, 0.0082 * k);
      f = min(f, limb(x, y, z, b, e, 0.0088 * k, 0.0072 * k));
      f = min(f, limb(x, y, z, e, g, 0.0074 * k, 0.0025));
      d = melt(d, f, 0.006);
    }
    return d;
  };
}

interface Dead {
  kind: Corpse;
  face: Face;
  /** Width and depth of the ribcage, waist, belly in front, thickness of the arms and hands. */
  chest: [number, number];
  waist: [number, number];
  belly: number;
  arm: [number, number, number];
  claw: number;
  ribs: number;
  /** How far the jaw hangs open. */
  mouth: number;
  shirt?: { slot: Slot; trim: Slot; sleeve: number; hem: number; loose: number; torn: number; hood?: boolean };
  legs: Omit<Parameters<typeof legs>[0], 'hip' | 'rag'>;
  /** Height at which the left and the right trouser leg are torn off. */
  rag: [number, number];
  hair?: 'wild' | 'thin';
  extra?: (c: number, S: number) => Piece[];
}

function corpse(o: Dead, c: number): Piece[] {
  const { shoulder: S, hip } = FRAME[o.kind];
  const [cw, cd] = o.chest;
  const [ww, wd] = o.waist;
  const trunkOf = (g: number): Field =>
    tube(
      [
        [0.9, ww * 1.06 + g, wd * 1.08 + g, 0.008],
        [1.0, ww + g, wd + g + o.belly * 0.5, 0.004 - o.belly * 0.4],
        [1.1, ww + g + o.belly * 0.3, wd + g + o.belly, -o.belly * 0.6],
        [1.2, (ww + cw) / 2 + g + o.belly * 0.1, (wd + cd) / 2 + g + o.belly * 0.3, -o.belly * 0.2],
        [1.32, cw + g, cd + g, 0],
        [1.41, cw * 0.88 + g, cd * 0.86 + g, 0.01],
        [1.475, cw * 0.56 + g, cd * 0.66 + g, 0.02],
        [1.51, 0.066 + g, 0.066 + g, 0.02],
      ],
      2.35
    );
  const bare = trunkOf(0);
  const [r0, r1, r2] = o.arm;
  const skin: Field = (x, y, z) => {
    let d = melt(bare(x, y, z), yokeOf(x, y, z, S, r0 * 0.8), 0.04);
    if (o.ribs && d < 0.03) {
      // Ribs run down towards the front, the belly under them is hollow
      const a = sin((y - abs(x) * 0.45 + z * 0.45) * 172);
      d -= a * 0.0028 * o.ribs * step(0.09, 0.02, z) * step(1.12, 1.18, y) * step(1.4, 1.34, y);
      d += 0.012 * o.ribs * step(0.09, 0.0, abs(x)) * step(-0.03, -0.08, z) * step(1.2, 1.12, y);
    }
    const a = toArm(S, x, y, z);
    let arm = limb(a[0], a[1], z, [0, 1.415, 0], [0, 1.15, 0.006], r0, r1);
    arm = melt(arm, limb(a[0], a[1], z, [0.002, 1.31, -0.006], [0.002, 1.27, -0.006], r0 * 0.98, r0 * 0.94), 0.03);
    arm = melt(arm, ball(a[0], a[1], z, 0, 1.145, 0.012, r1 * 1.06), 0.02);
    arm = melt(arm, limb(a[0], a[1], z, [0, 1.12, 0.002], [0, 0.915, 0], r1 * 0.98, r2), 0.02);
    return melt(d, arm, 0.04);
  };
  // Dead patches
  const rot: Piece['paint'] = (x, y, z) => [
    'skin',
    'inner',
    (noise(x * 15 + 4, y * 11, z * 15 + 9) * 0.72 + noise(x * 44, y * 38, z * 44) * 0.28 - 0.29) * 0.05,
  ];
  const [, hi] = armBox(S, 1.45, 0.91, r0 + 0.03);
  const deep = max(cd, wd + o.belly * 1.6) + 0.05;
  const out: Piece[] = [];
  const skull = headField(o.face);
  const head = headPiece(o.face, c * 0.55);
  out.push({
    ...head,
    f: (x, y, z) => {
      let d = skull(x, y, z);
      // Jaw hangs open, eyes lie deep
      d = melt(d, ball(x, y, z, 0, 1.588 - o.mouth * 0.4, -0.07, 0.03, 0.017 + o.mouth * 0.2, 0.03), 0.02);
      d = carve(d, ball(x, y, z, 0, 1.612 - o.mouth * 0.25, -0.1, 0.0165, 0.004 + o.mouth * 0.5, 0.03), 0.006);
      d = carve(d, ball(abs(x), y, z, 0.031, 1.683, -0.1, 0.018, 0.013, 0.015), 0.008);
      return carve(d, ball(abs(x), y, z, 0.081, 1.628, -0.045, 0.02, 0.022, 0.03), 0.02);
    },
    paint: (x, y, z) => ['skin', 'inner', sqrt(x * x + (y - 1.612 + o.mouth * 0.25) ** 2 * 1.4) - 0.0175 + step(-0.09, -0.07, z) * 0.05],
  });
  out.push({
    f: (x, y, z) => ball(abs(x), y, z, 0.0305, 1.6845, -0.0815, 0.0125),
    lo: [-0.05, 1.66, -0.1],
    hi: [0.05, 1.71, -0.062],
    cell: c * 0.4,
    paint: () => 'glow',
    bind: on('head'),
  });
  out.push({
    f: skin,
    lo: [-hi[0], 0.88, -deep],
    hi: [hi[0], 1.53, deep],
    cell: c,
    paint: rot,
    bind: bindTop(S, bare, r0),
  });
  const box = armBox(S, 0.97, 0.72, 0.1);
  out.push({
    f: armField(S, clawField(o.claw)),
    lo: [box[0][0], box[0][1], -0.11],
    hi: [box[1][0], box[1][1], 0.09],
    cell: c * 0.6,
    paint: (x, y, z) => ['skin', 'inner', toArm(S, x, y, z)[1] - 0.775 + noise(x * 30, y * 30, z * 30) * 0.02],
    bind: bindArms(S),
  });
  if (o.shirt) {
    const t = o.shirt;
    const wide = trunkOf(0.012 + t.loose);
    const g = 0.012 + t.loose * 0.8;
    const cloth: Field = (x, y, z) => {
      let d = melt(wide(x, y, z), yokeOf(x, y, z, S, r0 * 0.8 + 0.01), 0.04);
      const a = toArm(S, x, y, z);
      const v = a[1];
      let arm = limb(a[0], v, z, [0, 1.415, 0], [0, 1.15, 0.006], r0 + g, r1 + g * 1.2);
      arm = melt(arm, limb(a[0], v, z, [0, 1.15, 0.006], [0, 0.95, 0], r1 + g * 1.2, r2 + g), 0.03);
      if (arm < 0.03) arm -= gather(a[0] + (x > 0 ? 3 : 0), v, z, 24, 1) * 0.006;
      // Torn sleeve, a little longer on one side
      arm = max(arm, t.sleeve + (x > 0 ? 0.03 : -0.02) + (noise(x * 40, z * 40, 2) - 0.5) * 0.07 - v);
      d = melt(d, arm, 0.04);
      if (t.hood) {
        const ring = sqrt(x * x * 0.92 + (z - 0.012) ** 2) - 0.085 - 0.018 * step(-0.02, 0.09, z);
        const lift = y - 1.492 - 0.03 * step(-0.09, 0.06, z);
        d = melt(d, melt(sqrt(ring * ring * 1.5 + lift * lift) - 0.026, ball(x, y, z, 0, 1.405, 0.12, 0.1, 0.09, 0.034), 0.05), 0.012);
      }
      if (d < 0.03) d -= drag(x, y, z, 2) * 0.006 + gather(x, y, z, 20, 5) * 0.007 * step(1.14, 0.98, y);
      // Rags at the hem and holes that show what is under it
      d = max(d, t.hem + (noise(x * 34, z * 34, 7) - 0.35) * 0.11 - y);
      const hole = noise(x * 8 + 11, y * 7 + 3, z * 8 + 6) - (1 - t.torn);
      return carve(d, -hole * 0.16, 0.006);
    };
    out.push({
      f: cloth,
      lo: [-hi[0] - 0.02, t.hem - 0.05, -deep - 0.05],
      hi: [hi[0] + 0.02, 1.57, deep + 0.09],
      cell: c,
      paint: (x, y, z) => {
        const a = toArm(S, x, y, z);
        const stripe = max(-wide(x, y, z) + 0.01, abs(a[1] - 1.24) - 0.016);
        return [t.slot, t.trim, stripe];
      },
      bind: bindTop(S, wide, r0 + g),
      print: sheet(1.08, 1.35),
    });
  }
  out.push(
    legs(
      {
        ...o.legs,
        hip,
        rag: (x, y, z) => (x < 0 ? o.rag[0] : o.rag[1]) + (noise(x * 42, z * 42, 5) - 0.5) * 0.09 - y,
      },
      c * 1.1
    )
  );
  // Shins below the rags
  out.push({
    ...legs(
      {
        ...o.legs,
        hip,
        // Never thicker than the cloth around it
        thigh: min(0.066 * o.claw, o.legs.thigh * 0.9),
        knee: min(0.05 * o.claw, o.legs.knee * 0.86),
        calf: min(0.046 * o.claw, o.legs.calf * 0.86),
        hem: 0.032 * o.claw,
        end: 0.07,
        fold: 0,
        cargo: false,
        stripe: undefined,
        slot: 'skin',
        seat: [0.1, 0.08],
        waist: [0.08, 0.07],
      },
      c * 1.1
    ),
    paint: rot,
  });
  out.push(...shoes(hip, 0.03, 0.005, c * 0.75));
  if (o.hair) {
    const wild = o.hair === 'wild';
    out.push({
      f: (x, y, z) => {
        const s = abs(x);
        const line = y - 1.742 + step(0.02, 0.062, s) * 0.02 + step(-0.05, 0.005, z) * 0.05 + step(0, 0.07, z) * 0.07;
        const n = noise(x * 46 + 3, y * 20, z * 46);
        let d = skull(x, y, z) + 0.003 - step(-0.004, 0.02, line) * (wild ? 0.008 + n * n * 0.028 : n > 0.42 ? 0.0075 : -0.004);
        d = carve(d, ball(s, y, z, 0.086, 1.664, 0.012, 0.02, 0.04, 0.026), 0.008);
        return max(d, 1.59 - y, (-0.014 - line) * 0.7);
      },
      lo: [-0.13, 1.57, -0.15],
      hi: [0.13, 1.88, 0.17],
      cell: c * 0.65,
      paint: () => 'hair',
      bind: on('head'),
    });
  }
  if (o.extra) out.push(...o.extra(c, S));
  return out;
}

/** Two sheets of hair that hang down beside the neck and over the back. */
const tube2 = (s: number, y: number, z: number, low: number): number => {
  const back = ball(s, y, z, 0, 1.4, 0.085 + low * 0.03, 0.12, 0.38, 0.045);
  const front = limb(s, y, z, [0.082, 1.7, -0.02], [0.1, 1.12, -0.09], 0.032, 0.016);
  return melt(back, front, 0.05);
};

/** Upright can between two heights with a rounded rim. */
const can = (x: number, y: number, z: number, cx: number, cz: number, r: number, y0: number, y1: number): number => {
  const a = sqrt((x - cx) ** 2 + (z - cz) ** 2) - r + 0.012;
  const b = max(y0 - y, y - y1) + 0.012;
  return sqrt(max(a, 0) ** 2 + max(b, 0) ** 2) + min(max(a, b), 0) - 0.012;
};

const GAUNT: Face = { jaw: 0.86, chin: 0.92, nose: 0.86, brow: 1.2, cheek: 0.95, neck: 0.78, lips: 0.5 };
const HEAVY: Face = { jaw: 1.35, chin: 1.35, nose: 1.2, brow: 1.5, cheek: 1.1, neck: 1.5, lips: 0.7 };

/** Cloth that hangs over both legs moves with them, but stays in one piece. */
const bindSkirt: Bind = (x, y, _z, put) => {
  const leg = step(0.98, 0.72, y) * 0.8;
  const right = step(-0.1, 0.1, x);
  const shin = step(0.55, 0.3, y) * 0.7;
  put('hips', 1 - leg);
  put('thighL', leg * (1 - right) * (1 - shin));
  put('thighR', leg * right * (1 - shin));
  put('shinL', leg * (1 - right) * shin);
  put('shinR', leg * right * shin);
};
/** Skirt or the tails of a coat, hollow, with a torn hem. `gap` opens it in front. */
function skirt(rows: Parameters<typeof tube>[0], hem: number, rag: number, gap: number, slot: Slot, c: number): Piece {
  const body = tube(rows, 2.1);
  // Thicker than a cell of the net, or it tears where nobody tore it
  const thick = max(0.02, c * 2.1);
  const wide = max(...rows.map((r) => r[1]));
  return {
    f: (x, y, z) => {
      let d = body(x, y, z);
      // Folds fall straight down and grow towards the hem
      const a = Math.atan2(x, z);
      const k = step(0.98, 0.6, y);
      if (d < 0.06) d -= (sin(a * 9 + noise(x * 5, y * 3, z * 5) * 5) * 0.012 + noise(x * 16, y * 7, z * 16) * 0.01) * k;
      d = max(d, -(d + thick));
      if (gap && z < -0.03) d = max(d, gap * step(0.98, 0.7, y) - abs(x));
      return max(d, hem + (noise(x * 22, z * 22, 3) - 0.4) * rag - y);
    },
    lo: [-wide - 0.05, hem - rag * 0.5, -wide - 0.05],
    hi: [wide + 0.05, rows[rows.length - 1][0] + 0.02, wide + 0.05],
    cell: c * 1.25,
    paint: (x, y, z) => [slot, 'inner', (noise(x * 9 + 2, y * 6, z * 9 + 4) - 0.26) * 0.09],
    bind: bindSkirt,
  };
}

const DEAD: Record<Corpse, Dead> = {
  // Wore a number once, lost it
  walker: {
    kind: 'walker',
    face: GAUNT,
    chest: [0.158, 0.103],
    waist: [0.128, 0.086],
    belly: 0,
    arm: [0.046, 0.037, 0.027],
    claw: 1,
    ribs: 1,
    mouth: 0.022,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.1, hem: 0.93, loose: 0.01, torn: 0.34 },
    legs: {
      waist: [0.146, 0.106],
      seat: [0.158, 0.114],
      thigh: 0.086,
      knee: 0.068,
      calf: 0.062,
      hem: 0.054,
      end: 0.08,
      fold: 1,
      slot: 'cloth',
    },
    rag: [0.12, 0.42],
    hair: 'thin',
  },
  // All sinew: shorts, bare chest, hair on end
  runner: {
    kind: 'runner',
    face: { ...GAUNT, jaw: 0.8 },
    chest: [0.15, 0.1],
    waist: [0.112, 0.078],
    belly: -0.006,
    arm: [0.046, 0.034, 0.025],
    claw: 1.08,
    ribs: 1.5,
    mouth: 0.03,
    legs: {
      waist: [0.13, 0.096],
      seat: [0.148, 0.108],
      thigh: 0.088,
      knee: 0.08,
      calf: 0.08,
      hem: 0.08,
      end: 0.5,
      fold: 0.8,
      slot: 'team',
      stripe: 'print',
    },
    rag: [0.6, 0.55],
    hair: 'wild',
  },
  // Stagehand grown out of his dungarees
  brute: {
    kind: 'brute',
    face: HEAVY,
    chest: [0.232, 0.17],
    waist: [0.2, 0.15],
    belly: 0.03,
    arm: [0.092, 0.074, 0.05],
    claw: 1.5,
    ribs: 0,
    mouth: 0.014,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.33, hem: 0.95, loose: 0.006, torn: 0.3 },
    legs: {
      waist: [0.205, 0.17],
      seat: [0.215, 0.165],
      thigh: 0.128,
      knee: 0.1,
      calf: 0.09,
      hem: 0.075,
      end: 0.09,
      fold: 1,
      slot: 'cloth',
      cargo: true,
    },
    rag: [0.16, 0.14],
  },
  // Swollen, the throat and the back full of glowing stuff
  spitter: {
    kind: 'spitter',
    face: { ...GAUNT, neck: 1.25 },
    chest: [0.17, 0.12],
    waist: [0.15, 0.11],
    belly: 0.05,
    arm: [0.05, 0.042, 0.03],
    claw: 1.05,
    ribs: 0,
    mouth: 0.034,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.28, hem: 1.16, loose: 0.006, torn: 0.4 },
    legs: {
      waist: [0.158, 0.13],
      seat: [0.17, 0.125],
      thigh: 0.094,
      knee: 0.074,
      calf: 0.068,
      hem: 0.056,
      end: 0.08,
      fold: 1,
      slot: 'cloth',
    },
    rag: [0.3, 0.13],
    extra: (c) => [
      {
        f: (x, y, z) => {
          let d = 1;
          for (const [a, b, e, r] of [
            [0.045, 1.38, 0.115, 0.05],
            [-0.06, 1.33, 0.105, 0.056],
            [0.02, 1.27, 0.115, 0.045],
            [0.075, 1.27, 0.09, 0.036],
            [-0.03, 1.43, 0.1, 0.036],
            [-0.035, 1.2, 0.095, 0.034],
            [0.004, 1.522, -0.042, 0.04],
            [0.036, 1.55, -0.03, 0.022],
          ])
            d = melt(d, ball(x, y, z, a, b, e, r), 0.012);
          return d;
        },
        lo: [-0.14, 1.14, -0.1],
        hi: [0.14, 1.58, 0.19],
        cell: c * 0.8,
        paint: () => 'glow',
        bind: (x, y, z, put) => (z < 0 ? bindHead(x, y, z, put) : put('chest', 1)),
      },
    ],
  },
  // Carries what it is going to do
  bomber: {
    kind: 'bomber',
    face: { ...GAUNT, jaw: 1 },
    chest: [0.176, 0.122],
    waist: [0.15, 0.108],
    belly: 0.01,
    arm: [0.056, 0.045, 0.033],
    claw: 1.08,
    ribs: 0,
    mouth: 0.024,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.02, hem: 0.92, loose: 0.014, torn: 0.24, hood: true },
    legs: {
      waist: [0.16, 0.12],
      seat: [0.17, 0.124],
      thigh: 0.098,
      knee: 0.078,
      calf: 0.072,
      hem: 0.058,
      end: 0.085,
      fold: 1,
      slot: 'cloth',
    },
    rag: [0.12, 0.2],
    extra: (c) => [
      {
        f: (x, y, z) => {
          const s = abs(x);
          let d = can(s, y, z, 0.078, 0.215, 0.07, 1.06, 1.5);
          d = min(d, can(s, y, z, 0.078, 0.215, 0.025, 1.5, 1.535));
          for (const h of [1.15, 1.41]) d = min(d, block(x, y, z, 0, h, 0.2, 0.16, 0.014, 0.075, 0.008));
          // Straps over the shoulders and around the chest
          return d;
        },
        lo: [-0.18, 1.04, 0.1],
        hi: [0.18, 1.55, 0.3],
        cell: c * 0.8,
        paint: (x, y) =>
          abs(y - 1.15) < 0.02 || abs(y - 1.41) < 0.02 || y > 1.505
            ? 'strap'
            : ['shoe', 'glow', abs(y - 1.28) - 0.036 + (abs(x) < 0.02 ? 0.05 : 0)],
        bind: on('chest'),
      },
    ],
  },
  // Sang once. The jaw never closed again
  screamer: {
    kind: 'screamer',
    face: { ...GAUNT, jaw: 0.74, chin: 0.8, neck: 0.72, cheek: 0.8 },
    chest: [0.138, 0.094],
    waist: [0.108, 0.078],
    belly: -0.004,
    arm: [0.038, 0.031, 0.023],
    claw: 1.02,
    ribs: 0.8,
    mouth: 0.052,
    shirt: { slot: 'team', trim: 'team', sleeve: 1.3, hem: 0.94, loose: 0.004, torn: 0.26 },
    legs: {
      waist: [0.13, 0.096],
      seat: [0.148, 0.108],
      thigh: 0.07,
      knee: 0.055,
      calf: 0.05,
      hem: 0.044,
      end: 0.3,
      fold: 0.4,
      slot: 'cloth',
    },
    rag: [0.4, 0.55],
    extra: (c) => [
      skirt(
        [
          [0.36, 0.27, 0.235, 0.02],
          [0.62, 0.222, 0.188, 0.016],
          [0.86, 0.178, 0.142, 0.012],
          [1.0, 0.128, 0.1, 0.006],
        ],
        0.46,
        0.24,
        0,
        'team',
        c
      ),
      {
        // Hair down to the elbows, parted over the face
        f: (x, y, z) => {
          const s = abs(x);
          let d = ball(s, y, z, 0, 1.722, 0.02, 0.09, 0.094, 0.108);
          const low = step(1.62, 1.1, y);
          const fall = tube2(s, y, z, low);
          d = melt(d, fall, 0.03);
          d += (noise(x * 60, y * 7, z * 60) - 0.5) * 0.026 * step(1.76, 1.6, y);
          // The face looks out through a gap
          d = carve(d, block(s, y, z, 0, 1.63, -0.13, 0.043 - low * 0.01, 0.092, 0.1, 0.03), 0.014);
          return max(d, 1.06 + noise(x * 50, z * 50, 1) * 0.24 - y);
        },
        lo: [-0.17, 1.06, -0.16],
        hi: [0.17, 1.84, 0.2],
        cell: c * 0.75,
        paint: () => 'hair',
        bind: (_x, y, _z, put) => {
          const h = step(1.36, 1.6, y);
          put('head', h);
          put('chest', 1 - h);
        },
      },
      {
        // Something in the throat glows with every breath
        f: (x, y, z) => ball(x, y, z, 0, 1.592, -0.062, 0.016, 0.026, 0.02),
        lo: [-0.03, 1.55, -0.1],
        hi: [0.03, 1.63, -0.03],
        cell: c * 0.45,
        paint: () => 'glow',
        bind: on('head'),
      },
    ],
  },
  // Guard of a gate that is long gone, still in his vest
  shield: {
    kind: 'shield',
    face: { ...HEAVY, neck: 1.2, jaw: 1.15 },
    chest: [0.186, 0.13],
    waist: [0.162, 0.118],
    belly: 0.018,
    arm: [0.064, 0.05, 0.037],
    claw: 1.15,
    ribs: 0,
    mouth: 0.018,
    shirt: { slot: 'cloth2', trim: 'cloth2', sleeve: 1.02, hem: 0.93, loose: 0.01, torn: 0.24 },
    legs: {
      waist: [0.172, 0.132],
      seat: [0.182, 0.13],
      thigh: 0.106,
      knee: 0.084,
      calf: 0.078,
      hem: 0.064,
      end: 0.09,
      fold: 1,
      slot: 'cloth',
      cargo: true,
    },
    rag: [0.13, 0.12],
    extra: (c) => {
      const vest = tube(
        [
          [0.98, 0.196, 0.152, -0.002],
          [1.12, 0.196, 0.158, -0.004],
          [1.3, 0.212, 0.158, 0],
          [1.42, 0.198, 0.142, 0.01],
          [1.49, 0.12, 0.105, 0.018],
        ],
        2.5
      );
      return [
        {
          f: (x, y, z) => {
            let d = vest(x, y, z) - gather(x, y, z, 18, 4) * 0.006;
            d = max(d, -(d + max(0.018, c * 1.8)));
            // Arm holes, open in front, a torn corner
            d = carve(d, ball(abs(x), y, z, 0.225, 1.36, 0, 0.075, 0.13, 0.12), 0.01);
            d = max(d, z < 0 ? 0.022 + 0.05 * step(1.25, 1.0, y) + (noise(y * 30, 1, 2) - 0.5) * 0.02 - abs(x) : -1);
            return max(d, 0.99 + (noise(x * 26, z * 26, 9) - 0.3) * 0.12 - y, -(0.1 - sqrt(x * x + (y - 1.5) ** 2)));
          },
          lo: [-0.24, 0.96, -0.2],
          hi: [0.24, 1.52, 0.2],
          cell: c,
          paint: (_x, y) => ['team', 'print', min(abs(y - 1.1), abs(y - 1.24)) - 0.02],
          bind: bindTop(0.24, () => -1, 0.05),
        },
        {
          // Cap with a short brim, pulled down
          f: (x, y, z) => {
            let d = ball(x, y, z, 0, 1.735, 0.012, 0.09, 0.076, 0.108);
            d = max(d, 1.722 + (z + 0.02) * -0.06 - y);
            const brim = sqrt(x * x * 1.1 + (z + 0.055) ** 2) - 0.088;
            return melt(d, max(brim, abs(y - 1.724 - z * 0.12) - 0.007, z + 0.03), 0.01);
          },
          lo: [-0.12, 1.69, -0.17],
          hi: [0.12, 1.83, 0.14],
          cell: c * 0.7,
          paint: () => 'strap',
          bind: on('head'),
        },
      ];
    },
  },
  // All legs and forearms, wrapped where the skin gave way
  leaper: {
    kind: 'leaper',
    face: { ...GAUNT, jaw: 0.9, brow: 1.4 },
    chest: [0.154, 0.108],
    waist: [0.106, 0.076],
    belly: -0.01,
    arm: [0.046, 0.045, 0.034],
    claw: 1.32,
    ribs: 1.7,
    mouth: 0.034,
    legs: {
      waist: [0.124, 0.092],
      seat: [0.148, 0.112],
      thigh: 0.098,
      knee: 0.066,
      calf: 0.07,
      hem: 0.048,
      end: 0.16,
      fold: 0.5,
      slot: 'cloth',
      stripe: 'print',
    },
    rag: [0.36, 0.2],
    hair: 'thin',
    extra: (c, S) => [
      {
        // Bandages around forearms and hands, one end loose
        f: armField(S, (x, y, z) => {
          const r = 0.048 - 0.012 * step(1.12, 0.92, y) + 0.0035 * sin(y * 210 + z * 50 + x * 40);
          return max(sqrt(x * x + z * z) - r, abs(y - 1.02) - 0.115);
        }),
        lo: [-S - 0.33, 0.95, -0.075],
        hi: [S + 0.33, 1.3, 0.075],
        cell: c * 0.7,
        paint: (x, y, z) => ['print', 'inner', (noise(x * 24, y * 24, z * 24) - 0.3) * 0.05],
        bind: bindArms(S),
      },
      {
        // Spine and shoulder blades push through the skin
        f: (x, y, z) => {
          let d = 1;
          for (let i = 0; i < 6; i++)
            d = min(d, limb(x, y, z, [0, 1.44 - i * 0.062, 0.085 - i * 0.004], [0, 1.455 - i * 0.062, 0.142 - i * 0.008], 0.017, 0.006));
          return melt(d, limb(abs(x), y, z, [0.05, 1.42, 0.09], [0.1, 1.28, 0.1], 0.016, 0.012), 0.02);
        },
        lo: [-0.13, 1.08, 0.04],
        hi: [0.13, 1.49, 0.17],
        cell: c * 0.75,
        paint: (_x, _y, z) => ['skin', 'glow', 0.118 - z],
        bind: on('chest'),
      },
      {
        // What is left of a singlet
        f: (x, y, z) => {
          const t = tube([
            [1.02, 0.118, 0.088, 0],
            [1.2, 0.142, 0.106, 0],
            [1.34, 0.17, 0.124, 0],
            [1.44, 0.13, 0.11, 0.01],
            [1.49, 0.09, 0.09, 0.018],
          ])(x, y, z);
          let d = max(t - drag(x, y, z, 5) * 0.004, -(t + max(0.016, c * 1.8)));
          d = max(d, 1.06 + noise(x * 30, z * 30, 4) * 0.22 - y);
          d = carve(d, ball(abs(x), y, z, 0.19, 1.36, 0, 0.085, 0.13, 0.13), 0.01);
          return carve(d, -(noise(x * 9 + 7, y * 8, z * 9) - 0.62) * 0.2, 0.006);
        },
        lo: [-0.2, 1.04, -0.15],
        hi: [0.2, 1.5, 0.15],
        cell: c,
        paint: () => 'team',
        bind: on('chest'),
      },
    ],
  },
  // Carried stones for a living, now he throws them
  thrower: {
    kind: 'thrower',
    face: { ...HEAVY, jaw: 1.45, neck: 1.7 },
    chest: [0.246, 0.18],
    waist: [0.22, 0.17],
    belly: 0.055,
    arm: [0.1, 0.09, 0.07],
    claw: 1.75,
    ribs: 0,
    mouth: 0.016,
    legs: {
      waist: [0.23, 0.195],
      seat: [0.232, 0.18],
      thigh: 0.136,
      knee: 0.108,
      calf: 0.1,
      hem: 0.084,
      end: 0.09,
      fold: 1,
      slot: 'cloth',
      cargo: true,
    },
    rag: [0.13, 0.17],
    extra: (c, S) => [
      {
        // Bib and one strap of the dungarees, the other one is torn
        f: (x, y, z) => {
          const t = tube([
            [0.84, 0.238, 0.19, -0.002],
            [0.95, 0.252, 0.236, -0.02],
            [1.08, 0.25, 0.246, -0.026],
            [1.24, 0.258, 0.22, -0.012],
            [1.36, 0.262, 0.196, 0],
            [1.46, 0.2, 0.16, 0.01],
            [1.53, 0.12, 0.11, 0.02],
          ])(x, y, z);
          let d = max(t - drag(x, y, z, 3) * 0.006, -(t + max(0.02, c * 2)));
          const bib = max(abs(x) - 0.135, y - 1.3);
          const strap = max(abs(x - 0.12 + (y - 1.3) * 0.12) - 0.026, y - 1.6);
          d = max(d, min(z < 0 ? bib : max(abs(x) - 0.09, y - 1.2), strap, y - 1.04));
          return d;
        },
        lo: [-0.3, 0.86, -0.31],
        hi: [0.3, 1.56, 0.26],
        cell: c,
        paint: (x, y, z) => ['cloth', 'glow', z < -0.12 ? sqrt((x - 0.105) ** 2 + (y - 1.27) ** 2) - 0.016 : 1],
        bind: bindTop(S, () => -1, 0.06),
      },
      {
        // Forearms and one shoulder have grown over with concrete
        f: (x, y, z) => {
          const a = toArm(S, x, y, z);
          const n = noise(x * 17, y * 17, z * 17);
          let d = max(limb(a[0], a[1], z, [0, 1.14, 0], [0, 0.94, 0], 0.112, 0.094) + n * 0.03, 0.9 - a[1]);
          if (x > 0) d = min(d, ball(a[0], a[1], z, -0.01, 1.43, 0, 0.135, 0.12, 0.135) + n * 0.045);
          // Broken edges, no smooth clay
          return d + (abs(((x * 23 + y * 31 + z * 19) % 1) - 0.5) - 0.25) * 0.014;
        },
        lo: [-S - 0.36, 0.95, -0.17],
        hi: [S + 0.36, 1.62, 0.17],
        cell: c,
        paint: (x, y, z) => ['print', 'inner', abs(noise(x * 13 + 3, y * 13, z * 13) - 0.5) * 0.16 - 0.004],
        bind: bindArms(S),
      },
      {
        // Bars of steel stick out of the back
        f: (x, y, z) => {
          let d = 1;
          for (const [u, v, w, h] of [
            [-0.1, 1.38, -0.2, 1.74],
            [0.02, 1.4, 0.05, 1.8],
            [0.12, 1.34, 0.27, 1.66],
            [-0.04, 1.24, -0.13, 1.5],
          ])
            d = min(d, limb(x, y, z, [u, v, 0.12], [w, h, 0.32], 0.0125, 0.0125));
          return d;
        },
        lo: [-0.24, 1.2, 0.08],
        hi: [0.31, 1.83, 0.36],
        cell: min(c * 0.75, 0.018),
        paint: () => 'inner',
        bind: on('chest'),
      },
    ],
  },
  // Ran through every line there was. Still in his pads
  bull: {
    kind: 'bull',
    face: { ...HEAVY, jaw: 1.5, neck: 1.95, brow: 1.7 },
    chest: [0.254, 0.182],
    waist: [0.176, 0.132],
    belly: 0,
    arm: [0.104, 0.08, 0.056],
    claw: 1.45,
    ribs: 0.5,
    mouth: 0.022,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.31, hem: 0.98, loose: 0.008, torn: 0.3 },
    legs: {
      waist: [0.19, 0.146],
      seat: [0.208, 0.156],
      thigh: 0.134,
      knee: 0.1,
      calf: 0.094,
      hem: 0.08,
      end: 0.3,
      fold: 0.7,
      slot: 'cloth',
      stripe: 'print',
    },
    rag: [0.34, 0.38],
    extra: (c, S) => [
      {
        // Shoulder pads: two scratched shells with a gap for the neck
        f: (x, y, z) => {
          const s = abs(x);
          let d = ball(s, y, z, S * 0.98, 1.455, 0.002, 0.165, 0.112, 0.168);
          d = max(d, -(d + max(0.024, c * 1.2)), 1.43 - (s - S) * 0.35 - y);
          d = min(d, max(ball(s, y, z, S * 0.55, 1.47, 0.002, 0.15, 0.082, 0.19), 1.45 - y));
          return carve(d, limb(x, y, z, [0, 1.4, 0.0], [0, 1.7, -0.02], 0.125, 0.14), 0.012);
        },
        lo: [-S - 0.19, 1.34, -0.21],
        hi: [S + 0.19, 1.59, 0.21],
        cell: c * 0.85,
        paint: (x, y, z) => ['print', 'team', min(abs(abs(x) - S * 1.02) - 0.02, (noise(x * 21, y * 21, z * 21) - 0.27) * 0.06)],
        bind: (x, _y, _z, put) => {
          const k = step(S * 0.8, S * 1.25, abs(x)) * 0.4;
          put('chest', 1 - k);
          put(x < 0 ? 'armL' : 'armR', k);
        },
      },
      {
        // Horns of bone, low and forward
        f: (x, y, z) => {
          const s = abs(x);
          let d = limb(s, y, z, [0.055, 1.745, -0.03], [0.142, 1.772, -0.06], 0.03, 0.025);
          d = melt(d, limb(s, y, z, [0.142, 1.772, -0.06], [0.176, 1.796, -0.15], 0.025, 0.016), 0.012);
          d = melt(d, limb(s, y, z, [0.176, 1.796, -0.15], [0.15, 1.835, -0.235], 0.016, 0.003), 0.008);
          d = melt(d, ball(s, y, z, 0, 1.745, -0.07, 0.075, 0.03, 0.035), 0.02);
          return d - noise(x * 40, y * 40, z * 40) * 0.003;
        },
        lo: [-0.22, 1.69, -0.26],
        hi: [0.22, 1.86, 0.02],
        cell: c * 0.65,
        paint: (_x, _y, z) => ['sole', 'glow', z + 0.185],
        bind: on('head'),
      },
    ],
  },
  // Led an orchestra. Whoever hears him gets up
  caller: {
    kind: 'caller',
    face: { ...GAUNT, jaw: 0.8, chin: 1.15, nose: 1.2, brow: 1.4 },
    chest: [0.168, 0.112],
    waist: [0.128, 0.09],
    belly: -0.004,
    arm: [0.05, 0.04, 0.03],
    claw: 1.62,
    ribs: 1,
    mouth: 0.026,
    shirt: { slot: 'team', trim: 'team', sleeve: 0.99, hem: 0.95, loose: 0.012, torn: 0.2 },
    legs: {
      waist: [0.146, 0.106],
      seat: [0.158, 0.114],
      thigh: 0.084,
      knee: 0.066,
      calf: 0.058,
      hem: 0.052,
      end: 0.08,
      fold: 0.8,
      slot: 'cloth',
    },
    rag: [0.11, 0.1],
    hair: 'wild',
    extra: (c) => [
      skirt(
        [
          [0.16, 0.3, 0.27, 0.07],
          [0.5, 0.24, 0.215, 0.045],
          [0.8, 0.192, 0.162, 0.024],
          [1.02, 0.148, 0.112, 0.004],
        ],
        0.24,
        0.26,
        0.13,
        'team',
        c
      ),
      {
        // Collar turned up to the ears
        f: (x, y, z) => {
          const r = 0.098 + (y - 1.46) * 0.34 + (noise(x * 14, y * 5, z * 14) - 0.5) * 0.02;
          let d = abs(sqrt(x * x * 0.9 + (z - 0.02) ** 2) - r) - max(0.008, c * 0.55);
          d = max(d, y - 1.665 - z * 0.45 + (noise(x * 30, 2, z * 30) - 0.5) * 0.03, 1.42 - y);
          return z < 0 ? max(d, 0.045 + (y - 1.45) * 0.3 - abs(x)) : d;
        },
        lo: [-0.2, 1.41, -0.17],
        hi: [0.2, 1.76, 0.22],
        cell: c * 0.8,
        paint: () => ['team', 'inner', 1],
        bind: on('chest'),
      },
      {
        // White shirt front with what glows behind the ribs
        f: (x, y, z) => {
          const v = 0.02 + (y - 1.02) * 0.17;
          return max(ball(x, y, z, 0, 1.24, -0.02, 0.15, 0.27, 0.117), abs(x) - v, z + 0.03);
        },
        lo: [-0.11, 1.0, -0.16],
        hi: [0.11, 1.48, -0.02],
        cell: c * 0.8,
        paint: (x, y) => {
          const rib = max(abs(((y * 24 + abs(x) * 5) % 1) - 0.5) * 0.04 - 0.0065, abs(y - 1.3) - 0.085);
          return ['print', 'glow', rib];
        },
        bind: on('chest'),
      },
    ],
  },
  // Champion of a season nobody talks about
  boss: {
    kind: 'boss',
    face: { ...HEAVY, jaw: 1.25 },
    chest: [0.24, 0.165],
    waist: [0.175, 0.125],
    belly: 0,
    arm: [0.086, 0.07, 0.052],
    claw: 1.6,
    ribs: 0.8,
    mouth: 0.026,
    shirt: { slot: 'team', trim: 'print', sleeve: 1.24, hem: 0.9, loose: 0.012, torn: 0.33, hood: true },
    legs: {
      waist: [0.19, 0.145],
      seat: [0.198, 0.145],
      thigh: 0.12,
      knee: 0.094,
      calf: 0.086,
      hem: 0.07,
      end: 0.09,
      fold: 1,
      slot: 'cloth',
      stripe: 'print',
    },
    rag: [0.14, 0.2],
    extra: (c, S) => [
      {
        // Crown and spines grown out of the bone
        f: (x, y, z) => {
          const s = abs(x);
          let d = 1;
          for (let i = 0; i < 4; i++) {
            const a = 0.25 + i * 0.62;
            const [u, w] = [sin(a), -cos(a)];
            d = min(d, limb(s, y, z, [u * 0.07, 1.76, 0.014 + w * 0.088], [u * 0.112, 1.87 - i * 0.012, 0.016 + w * 0.125], 0.0165, 0.003));
          }
          for (let i = 0; i < 3; i++)
            d = min(
              d,
              limb(s, y, z, [S * 0.75 + i * 0.03, 1.47 - i * 0.022, 0.03], [S * 0.86 + i * 0.075, 1.63 - i * 0.055, 0.075], 0.026, 0.003)
            );
          for (let i = 0; i < 4; i++)
            d = min(d, limb(x, y, z, [0, 1.42 - i * 0.09, 0.14], [0, 1.47 - i * 0.09, 0.275 - i * 0.022], 0.027, 0.003));
          return d;
        },
        lo: [-S - 0.2, 1.08, -0.15],
        hi: [S + 0.2, 1.9, 0.3],
        cell: c * 0.75,
        paint: (x, y) => ['shoe', 'glow', y > 1.7 ? 1.83 - y : abs(x) < 0.05 ? 1 : 1.58 - y],
        bind: (x, y, _z, put) => put(y > 1.68 && abs(x) < 0.15 ? 'head' : 'chest', 1),
      },
      {
        // The heart shows through the chest
        f: (x, y, z) => ball(x, y, z, 0, 1.31, -0.158, 0.066, 0.066, 0.05) + abs(sin(Math.atan2(x, y - 1.31) * 3 + PI)) * 0.012,
        lo: [-0.085, 1.225, -0.225],
        hi: [0.085, 1.395, -0.08],
        cell: c * 0.6,
        paint: () => 'glow',
        bind: on('chest'),
      },
    ],
  },
};

export const UNDEAD = Object.fromEntries((Object.keys(DEAD) as Corpse[]).map((k) => [k, (c: number) => corpse(DEAD[k], c)])) as Record<
  Corpse,
  (cell: number) => Piece[]
>;
