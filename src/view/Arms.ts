import * as THREE from 'three';
import { Baker, bevelBox, type Paint } from '../maps/Baker';
import { OUTFITS } from '../core/Progression';
import { detail } from './guns/forge';
import { cornered, skin, type V3 } from './guns/Mesher';

const GLOVE: Paint = { c: 0x39424b, r: 0.75, kind: 1 };
const PAD: Paint = { c: 0x59646f, r: 0.5 };
const PANEL: Paint = { c: 0xe4e8ea, r: 0.6 };
const SLEEVE: Paint = { c: 0x2d3f52, r: 0.9, kind: 1 };
const FOLD: Paint = { c: 0x243445, r: 0.95, kind: 1 };
const STRAP: Paint = { c: 0xff4b1f, r: 0.65, kind: 1 };
const WHITE: Paint = { c: 0xe4e8ea, r: 0.6 };
const GREY: Paint = { c: 0x59646f, r: 0.5 };
const BAND: Paint = { c: 0xff4b1f, r: 0.65 };
const T = new THREE.Color();
const shade = (c: number, k: number) => T.setHex(c).multiplyScalar(k).getHex();

/** Colours for all arms built from now on. */
export function dress(outfit: number): void {
  const o = OUTFITS[outfit] ?? OUTFITS[0];
  GLOVE.c = o.glove;
  PAD.c = shade(o.glove, o.glove > 0x808080 ? 0.6 : 2.4);
  SLEEVE.c = o.sleeve;
  FOLD.c = shade(o.sleeve, 0.62);
  PANEL.c = o.panel;
  STRAP.c = o.strap;
}

const P = new THREE.Vector3();
const U = new THREE.Vector3();
const V = new THREE.Vector3();
const D = new THREE.Vector3();
/** Round limb through points, thicker or thinner along the way. */
function limb(b: Baker, p: Paint, pts: V3[], r: number[], flat = 1): void {
  const n = pts.length;
  const rings: V3[][] = [];
  const ring = (i: number, k: number, push: number) => {
    const a = pts[Math.max(0, i - 1)];
    const c = pts[Math.min(n - 1, i + 1)];
    D.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
    U.set(0, 1, 0);
    if (Math.abs(D.y) > 0.9) U.set(0, 0, 1);
    V.crossVectors(D, U).normalize();
    U.crossVectors(V, D);
    rings.push(
      cornered(r[i] * 2 * k, r[i] * 2 * k * flat, r[i] * k * 0.8, 2).map(([x, y]): V3 => {
        P.set(...pts[i])
          .addScaledVector(V, x)
          .addScaledVector(U, y)
          .addScaledVector(D, push);
        return [P.x, P.y, P.z];
      })
    );
  };
  ring(0, 0.55, -r[0] * 0.7);
  for (let i = 0; i < n; i++) ring(i, 1, 0);
  ring(n - 1, 0.55, r[n - 1] * 0.7);
  skin(b, p, rings, true);
}

/** Where the right hand ends and the forearm begins. */
export const WRIST: V3 = [0.027, -0.078, 0.082];

/** The same for the left hand under something `w` wide and `h` high (half sizes). */
export const wristLeft = (w: number, h: number): V3 => [-w * 0.3, -h - 0.026, 0.066];

function finish(b: Baker): THREE.Group {
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  for (const m of g.children) m.matrixAutoUpdate = true;
  detail(g);
  return g;
}

function forearm(b: Baker, wrist: V3, reach: THREE.Vector3): void {
  const dir = reach.clone().sub(P.set(...wrist));
  const len = dir.length();
  dir.normalize();
  const at = (k: number): V3 => [wrist[0] + dir.x * k, wrist[1] + dir.y * k, wrist[2] + dir.z * k];
  limb(b, GLOVE, [at(-0.022), at(0.012), at(0.04)], [0.021, 0.0245, 0.028], 0.86);
  limb(b, STRAP, [at(0.026), at(0.038)], [0.0305, 0.0305], 0.9);
  limb(b, SLEEVE, [at(0.05), at(0.09), at(0.17), at(0.27), at(len)], [0.0315, 0.035, 0.041, 0.046, 0.049], 0.94);
  for (const k of [0.062, 0.115, 0.185]) limb(b, FOLD, [at(k), at(k + 0.005)], [0.034 + k * 0.05, 0.034 + k * 0.05], 0.94);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q).multiplyScalar(0.036);
  const c = at(0.145);
  b.geo(PANEL, bevelBox(0.036, 0.008, 0.052, 0.003), c[0] + up.x, c[1] + up.y, c[2] + up.z, { rx: e.x, ry: e.y, rz: e.z });
}
/** Forearm on its own: the wrist is the origin, the elbow lies towards +z. */
export function buildForearm(length: number): THREE.Group {
  const b = new Baker();
  forearm(b, [0, 0, 0], new THREE.Vector3(0, 0, length));
  return finish(b);
}

/** Hand and forearm in the colours of an outfit, to look at. */
export function buildSleeve(outfit: number): THREE.Group {
  dress(outfit);
  return buildArm(1, new THREE.Vector3(WRIST[0], WRIST[1] - 0.02, WRIST[2] + 0.3), undefined, undefined, 'open');
}
/**
 * Gloved hand around something `w` wide and `h` high (half sizes) at the origin, forearm towards `reach`.
 * Right: pistol grip, index on the trigger. A `fist` holds a knife, `open` is the same with three fingers stretched,
 * `rest` holds nothing. Without `reach` it is the hand alone, for a forearm that moves by itself.
 * Left: support from below, thumb on the near side.
 */
export function buildArm(
  side: 1 | -1,
  reach: THREE.Vector3 | null,
  w = 0.022,
  h = 0.026,
  way: 'gun' | 'fist' | 'open' | 'rest' = 'gun'
): THREE.Group {
  const b = new Baker();
  let wrist: V3;
  if (side > 0) {
    for (let i = 0; i < 3; i++) {
      const y = -0.034 - i * 0.0205;
      const z = 0.008 + i * 0.0065;
      const pts: V3[] =
        way === 'rest'
          ? [
              [0.03, y + 0.004, z + 0.026],
              [0.035, y + 0.001, z - 0.018],
              [0.031, y, z - 0.044],
              [0.02, y, z - 0.064],
              [0.006, y, z - 0.077],
            ]
          : way === 'open'
            ? [
                [0.03, y + 0.004, z + 0.026],
                [0.037, y - 0.001, z - 0.02],
                [0.036, y - 0.004, z - 0.046],
                [0.028, y - 0.007, z - 0.066],
                [0.018, y - 0.009, z - 0.08],
              ]
            : [
                [0.03, y + 0.004, z + 0.026],
                [0.029, y, z - 0.018],
                [0.006, y, z - 0.032],
                [-0.02, y, z - 0.022],
                [-0.0235, y + 0.001, z - 0.001],
              ];
      limb(b, GLOVE, pts, [0.0105, 0.0105, 0.0098, 0.0092, 0.0082]);
      limb(
        b,
        PAD,
        [
          [0.031, y + 0.001, z + 0.008],
          [0.031, y, z - 0.014],
        ],
        [0.0095, 0.0095]
      );
    }
    limb(
      b,
      GLOVE,
      way === 'gun'
        ? [
            [0.029, -0.01, 0.03],
            [0.026, -0.008, -0.016],
            [0.021, -0.013, -0.04],
            [0.006, -0.016, -0.052],
          ]
        : way === 'rest'
          ? [
              [0.03, -0.0105, 0.026],
              [0.034, -0.0125, -0.026],
              [0.027, -0.0135, -0.056],
              [0.014, -0.0135, -0.074],
            ]
          : [
              [0.03, -0.0105, 0.026],
              [0.028, -0.0125, -0.02],
              [0.005, -0.0135, -0.034],
              [-0.02, -0.0135, -0.02],
            ],
      [0.0105, 0.0098, 0.009, 0.008]
    );
    limb(
      b,
      GLOVE,
      way === 'gun'
        ? [
            [0.018, -0.012, 0.05],
            [-0.012, -0.002, 0.044],
            [-0.024, -0.004, 0.02],
            [-0.024, -0.009, -0.006],
          ]
        : way === 'rest'
          ? [
              [0.014, -0.026, 0.05],
              [0.002, 0.0, 0.034],
              [-0.004, 0.012, 0.01],
              [-0.005, 0.017, -0.014],
            ]
          : [
              [0.014, -0.026, 0.05],
              [-0.01, -0.02, 0.041],
              [-0.027, -0.026, 0.018],
              [-0.0335, -0.036, -0.008],
            ],
      [0.014, 0.012, 0.0108, 0.009]
    );
    b.geo(GLOVE, bevelBox(0.027, 0.08, 0.056, 0.011), 0.026, -0.046, 0.042, { rx: 0.28 });
    // Ball of the thumb, it closes the fist behind the handle
    if (way !== 'gun')
      limb(
        b,
        GLOVE,
        [
          [0.012, -0.066, 0.056],
          [0.002, -0.046, 0.051],
          [-0.006, -0.026, 0.045],
        ],
        [0.017, 0.0185, 0.0145]
      );
    b.geo(PANEL, bevelBox(0.006, 0.042, 0.034, 0.0025), 0.0405, -0.044, 0.038, { rx: 0.28 });
    wrist = WRIST;
  } else {
    for (let i = 0; i < 4; i++) {
      const z = -0.036 + i * 0.0215;
      const pts: V3[] = [
        [-w * 0.3, -h - 0.011, z + 0.003],
        [w * 0.75, -h - 0.009, z],
        [w + 0.008, -h * 0.35, z],
        [w + 0.005, h * 0.45, z + 0.001],
      ];
      limb(b, GLOVE, pts, [0.0108, 0.0104, 0.0096, 0.0082]);
    }
    limb(
      b,
      GLOVE,
      [
        [-w * 0.7, -h - 0.004, 0.036],
        [-w - 0.011, -h * 0.4, 0.016],
        [-w - 0.01, h * 0.15, -0.012],
        [-w - 0.007, h * 0.3, -0.036],
      ],
      [0.0145, 0.0125, 0.011, 0.009]
    );
    limb(
      b,
      PAD,
      [
        [-w - 0.0125, -h * 0.2, 0.004],
        [-w - 0.012, h * 0.1, -0.01],
      ],
      [0.0102, 0.0098]
    );
    b.geo(GLOVE, bevelBox(w * 1.5 + 0.018, 0.024, 0.088, 0.0095), -w * 0.2, -h - 0.016, 0.012);
    b.geo(PANEL, bevelBox(w * 1.1 + 0.006, 0.005, 0.044, 0.002), -w * 0.2, -h - 0.029, 0.004);
    wrist = wristLeft(w, h);
  }
  if (reach) forearm(b, wrist, reach);
  return finish(b);
}

/** What the left hand throws or uses. */
export function buildItem(kind: 'frag' | 'sticky' | 'fire' | 'flash' | 'smoke' | 'stim'): THREE.Group {
  const b = new Baker();
  const cyl = (p: Paint, r: number, y0: number, y1: number, r1 = r) =>
    b.geo(p, new THREE.CylinderGeometry(r1, r, y1 - y0, 18), 0, (y0 + y1) / 2, 0);
  const body: Paint = { c: 0x2d353d, r: 0.55, m: 0.2 };
  if (kind === 'frag') {
    b.geo(body, new THREE.SphereGeometry(0.031, 18, 12), 0, 0, 0);
    cyl(BAND, 0.0316, -0.004, 0.004);
    cyl(GREY, 0.012, 0.026, 0.046);
  } else if (kind === 'sticky') {
    cyl(body, 0.036, -0.012, 0.01, 0.031);
    cyl({ c: 0xff4b1f, glow: 1.5 }, 0.012, 0.01, 0.014);
  } else if (kind === 'fire') {
    cyl({ c: 0xffa52a, r: 0.12, glow: 0.2 }, 0.026, -0.05, 0.025);
    cyl({ c: 0xffa52a, r: 0.12 }, 0.026, 0.025, 0.045, 0.011);
    cyl(WHITE, 0.0115, 0.045, 0.07);
  } else if (kind === 'stim') {
    cyl(WHITE, 0.013, -0.045, 0.03);
    cyl({ c: 0x36d39a, glow: 1.1 }, 0.0135, -0.018, 0.012);
    cyl(GREY, 0.009, 0.03, 0.045);
    cyl(GREY, 0.0025, -0.066, -0.045);
  } else {
    cyl(kind === 'flash' ? WHITE : body, 0.0215, -0.045, 0.036);
    cyl(kind === 'flash' ? { c: 0x2f5bff, r: 0.5 } : WHITE, 0.022, 0.008, 0.02);
    cyl(GREY, 0.012, 0.036, 0.052);
  }
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  for (const m of g.children) m.matrixAutoUpdate = true;
  detail(g);
  return g;
}
