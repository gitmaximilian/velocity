import * as THREE from 'three';
import { tx } from '../i18n';
import { Baker, bevelBox, type GeoSink, type Paint } from '../maps/Baker';
import type { MapDefinition, ZombieStationKind } from '../maps/MapTypes';
import type { PowerupKind } from '../sim/events';

/** One colour for each machine. Light, sign, radar and display all use it. */
export const STATION_COLOR: Record<ZombieStationKind, number> = {
  overclock: 0xa86bff,
  ammo: 0xff9d2e,
  arsenal: 0xf5f7f8,
  perk_plates: 0x4f7bff,
  perk_hands: 0x35c46a,
  perk_tempo: 0xff7ec0,
  perk_run: 0x39c5e0,
};
export const POWER_COLOR: Record<PowerupKind, number> = {
  max_ammo: 0x3fd07a,
  nuke: 0xf01f45,
  double: 0xffc21a,
  instakill: 0xf5f7f8,
  forge: 0xa86bff,
  repair: 0x4f9bff,
};
export const cssColor = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;

const BODY: Paint = { c: 0xf1f4f5, r: 0.42 };
const PANEL: Paint = { c: 0x141d26, r: 0.35 };
const DARK: Paint = { c: 0x26313b, r: 0.55 };
const TRIM: Paint = { c: 0xb9c2c9, r: 0.3, m: 0.8 };

type Bar = [x: number, y: number, w: number, h: number, turn?: number];
/** Up twice: better than before. */
const RISE: Bar[] = [
  [-0.085, 0.1, 0.065, 0.27, -0.82],
  [0.085, 0.1, 0.065, 0.27, 0.82],
  [-0.085, -0.09, 0.065, 0.27, -0.82],
  [0.085, -0.09, 0.065, 0.27, 0.82],
];
const ROUNDS: Bar[] = [-0.13, 0, 0.13].flatMap((x): Bar[] => [
  [x, -0.05, 0.085, 0.24],
  [x, 0.12, 0.05, 0.08],
]);
/** Signs drawn with bars, readable from across the yard. */
const ICON: Record<ZombieStationKind, Bar[]> = {
  overclock: RISE,
  ammo: ROUNDS,
  arsenal: [
    [0.02, 0.06, 0.5, 0.09],
    [0.36, 0.075, 0.2, 0.04],
    [-0.31, 0.02, 0.16, 0.13],
    [-0.1, -0.07, 0.07, 0.17, -0.3],
    [0.12, -0.07, 0.09, 0.18, 0.18],
    [-0.02, 0.13, 0.16, 0.035],
  ],
  // A shield, a hand full of speed, a pulse, two steps ahead
  perk_plates: [
    [-0.085, 0.07, 0.15, 0.22],
    [0.085, 0.07, 0.15, 0.22],
    [-0.055, -0.12, 0.1, 0.15, 0.45],
    [0.055, -0.12, 0.1, 0.15, -0.45],
  ],
  perk_hands: [
    [0, 0.15, 0.36, 0.065],
    [0, 0.05, 0.28, 0.065],
    [0, -0.05, 0.2, 0.065],
    [0, -0.15, 0.12, 0.065],
  ],
  perk_tempo: [
    [-0.18, 0, 0.12, 0.06],
    [0.18, 0, 0.12, 0.06],
    [-0.09, 0.07, 0.06, 0.2, -0.45],
    [0, 0, 0.06, 0.34, 0.42],
    [0.09, -0.07, 0.06, 0.2, -0.45],
  ],
  perk_run: [-0.1, 0.09].flatMap((x): Bar[] => [
    [x, 0.08, 0.065, 0.25, 0.75],
    [x, -0.08, 0.065, 0.25, -0.75],
  ]),
};
const POWER_ICON: Record<PowerupKind, Bar[]> = {
  max_ammo: ROUNDS,
  nuke: [0, 1, 2, 3, 4, 5, 6, 7].map((i): Bar => {
    const a = (i * Math.PI) / 4;
    const r = i % 2 ? 0.13 : 0.16;
    return [Math.sin(a) * r, Math.cos(a) * r, 0.05, i % 2 ? 0.11 : 0.15, -a];
  }),
  double: [
    [-0.12, 0, 0.06, 0.25, 0.75],
    [-0.12, 0, 0.06, 0.25, -0.75],
    [0.1, 0.13, 0.19, 0.05],
    [0.17, 0.07, 0.05, 0.1],
    [0.1, 0, 0.19, 0.05],
    [0.03, -0.07, 0.05, 0.1],
    [0.1, -0.13, 0.19, 0.05],
  ],
  instakill: [
    [0, 0.17, 0.05, 0.13],
    [0, -0.17, 0.05, 0.13],
    [0.17, 0, 0.13, 0.05],
    [-0.17, 0, 0.13, 0.05],
    [0, 0, 0.09, 0.09, 0.785],
  ],
  repair: [
    [0, 0.12, 0.38, 0.085, 0.1],
    [0, 0, 0.38, 0.085, -0.1],
    [0, -0.12, 0.38, 0.085, 0.1],
  ],
  forge: RISE,
};
function icon(b: GeoSink, bars: Bar[], c: number, y: number, z: number, k: number, glow = 2.2): void {
  for (const [x, dy, w, h, r = 0] of bars) b.box({ c, glow }, x * k, y + dy * k, z, w * k, h * k, 0.03, { rz: r });
}

/** Front of the box stands at the origin of its lid, so that the lid can turn around the back edge. */
export const LID = { y: 0.66, z: -0.38 };

/** Machines of the night shift, all from one kit. */
export function drawStations(b: GeoSink, def: MapDefinition): void {
  for (const s of def.zombieStations) {
    const c = STATION_COLOR[s.kind];
    const glow: Paint = { c, glow: 1.9 };
    const name = tx(`use_${s.kind}`).split(',')[0];
    const sign = (y: number, z: number, w: number, h: number) =>
      b.text({ x: 0, y, z, yaw: 0, text: name, w, h, color: '#0f1820', lit: true });
    b.at(s.x, s.y, s.z, s.yaw, () => {
      if (s.kind === 'arsenal') {
        b.box(DARK, 0, 0.05, 0, 2.0, 0.1, 0.7, { bevel: 0.02 });
        b.box(BODY, 0, 0.36, 0.37, 2.04, 0.54, 0.06, { bevel: 0.02 });
        b.box(BODY, 0, 0.36, -0.37, 2.04, 0.54, 0.06, { bevel: 0.02 });
        for (const x of [-1, 1]) {
          b.box(BODY, x * 0.99, 0.36, 0, 0.06, 0.54, 0.72, { bevel: 0.02 });
          b.box(DARK, x * 0.72, 0.36, 0.4, 0.1, 0.56, 0.05, { bevel: 0.015 });
          b.box(TRIM, x * 0.72, 0.56, 0.43, 0.07, 0.12, 0.03, { bevel: 0.008 });
        }
        // Light from the inside, only seen once the lid is open
        b.box({ c: 0xffe9b8, glow: 1.6 }, 0, 0.2, 0, 1.9, 0.04, 0.68);
        b.box(PANEL, 0, 0.36, 0.405, 0.98, 0.42, 0.03, { bevel: 0.01 });
        icon(b, ICON.arsenal, 0xffffff, 0.34, 0.425, 0.92);
        b.box(glow, 0, 0.625, 0.402, 1.9, 0.022, 0.014);
        return;
      }
      if (s.kind === 'ammo') {
        b.box(DARK, 0, 0.05, 0, 1.3, 0.1, 0.66, { bevel: 0.02 });
        b.box(BODY, 0, 0.36, 0, 1.36, 0.54, 0.7, { bevel: 0.03 });
        b.box(PANEL, 0, 0.64, 0.02, 1.24, 0.05, 0.56);
        // Three rows of rounds, standing in the open crate
        for (let i = 0; i < 9; i++)
          for (const z of [-0.16, 0.02, 0.2]) {
            b.geo({ c: 0xd9a441, r: 0.28, m: 0.85 }, new THREE.CylinderGeometry(0.042, 0.042, 0.16, 10), (i - 4) * 0.13, 0.71, z);
            b.geo(glow, new THREE.ConeGeometry(0.036, 0.08, 10), (i - 4) * 0.13, 0.83, z);
          }
        for (const x of [-1, 1]) {
          b.box(DARK, x * 0.5, 0.36, 0, 0.09, 0.57, 0.735, { bevel: 0.012 });
          b.box(TRIM, x * 0.63, 1.1, -0.322, 0.05, 0.95, 0.05);
        }
        b.box(BODY, 0, 1.42, -0.32, 1.36, 0.78, 0.07, { bevel: 0.025 });
        b.box(PANEL, 0, 1.5, -0.28, 1.24, 0.5, 0.03, { bevel: 0.01 });
        icon(b, ICON.ammo, c, 1.5, -0.255, 1.15);
        b.box({ c, glow: 0.75 }, 0, 1.13, -0.28, 1.24, 0.18, 0.03);
        sign(1.13, -0.262, 1.1, 0.15);
        return;
      }
      if (s.kind === 'overclock') {
        // A gate for guns: two pillars, a beam and a ring in between that turns while it works
        b.box(DARK, 0, 0.05, 0, 1.7, 0.1, 0.7, { bevel: 0.02 });
        for (const x of [-1, 1]) {
          b.box(BODY, x * 0.69, 1.05, 0, 0.3, 1.9, 0.62, { bevel: 0.04 });
          b.box(glow, x * 0.535, 1.12, 0.16, 0.02, 1.5, 0.05);
          b.box(DARK, x * 0.69, 0.3, 0.315, 0.2, 0.24, 0.02);
        }
        b.box(BODY, 0, 2.13, 0, 1.7, 0.34, 0.66, { bevel: 0.04 });
        b.box({ c, glow: 0.8 }, 0, 2.13, 0.335, 1.5, 0.22, 0.02);
        sign(2.13, 0.348, 1.38, 0.18);
        b.box(PANEL, 0, 1.05, -0.24, 1.1, 1.9, 0.08);
        icon(b, ICON.overclock, c, 1.32, -0.19, 0.95);
        b.box(BODY, 0, 0.5, 0.02, 1.08, 0.12, 0.56, { bevel: 0.03 });
        b.box(DARK, 0, 0.28, -0.02, 0.9, 0.36, 0.44);
        for (const x of [-0.3, 0.3]) b.box(TRIM, x, 0.62, 0.04, 0.07, 0.14, 0.2, { bevel: 0.012 });
        return;
      }
      const w = 0.98;
      b.box(DARK, 0, 0.05, 0, w, 0.1, 0.64, { bevel: 0.02 });
      b.box(BODY, 0, 1.0, -0.03, w, 1.84, 0.56, { bevel: 0.05 });
      b.box(PANEL, 0, 1.29, 0.245, 0.76, 0.98, 0.04, { bevel: 0.02 });
      icon(b, ICON[s.kind], c, 1.32, 0.272, 1.42);
      for (const x of [-1, 1]) b.box(glow, x * 0.435, 1.0, 0.252, 0.03, 1.62, 0.02);
      // Where it comes out
      b.box(PANEL, 0, 0.5, 0.235, 0.6, 0.3, 0.05, { bevel: 0.02 });
      b.box(glow, 0, 0.64, 0.262, 0.52, 0.02, 0.014);
      b.box(TRIM, 0, 0.37, 0.29, 0.6, 0.04, 0.14, { bevel: 0.012 });
      b.box({ c, glow: 0.8 }, 0, 2.05, 0, w + 0.02, 0.28, 0.66, { bevel: 0.03 });
      sign(2.05, 0.336, 0.86, 0.2);
    });
  }
}
export function buildStations(def: MapDefinition): THREE.Group {
  const b = new Baker();
  drawStations(b, def);
  return done(b);
}
/** Lid of the weapon box, hinged at its back edge. */
export function drawLid(b: GeoSink): void {
  b.box(BODY, 0, 0.035, 0.39, 2.1, 0.09, 0.8, { bevel: 0.03 });
  b.box(PANEL, 0, -0.012, 0.39, 1.9, 0.02, 0.66);
  for (const x of [-1, 1]) b.box(DARK, x * 0.72, 0.046, 0.39, 0.1, 0.1, 0.82, { bevel: 0.015 });
  b.box({ c: 0xffffff, glow: 1.4 }, 0, 0.084, 0.39, 1.1, 0.01, 0.05);
}
export function buildLid(): THREE.Group {
  const b = new Baker();
  drawLid(b);
  return done(b);
}
/** The ring of the machine that makes guns better. */
export function buildRing(): THREE.Group {
  const b = new Baker();
  const c = STATION_COLOR.overclock;
  b.geo(TRIM, new THREE.TorusGeometry(0.44, 0.028, 10, 48), 0, 0, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    b.box({ c, glow: 2.4 }, Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0, 0.1, 0.1, 0.09, { rz: a });
  }
  return done(b);
}
/** Switch box that marks the current job. */
export function buildFuse(): THREE.Group {
  const b = new Baker();
  const c = 0xffc21a;
  b.geo(DARK, bevelBox(0.62, 0.1, 0.5, 0.02), 0, 0.05, 0);
  b.box(BODY, 0, 0.72, 0, 0.56, 1.26, 0.36, { bevel: 0.04 });
  b.box(PANEL, 0, 0.8, 0.185, 0.42, 0.84, 0.03, { bevel: 0.015 });
  // A bolt of current, the same from both ends
  for (const [x, y, r] of [
    [0.045, 1.0, -0.42],
    [-0.045, 0.82, -0.42],
  ])
    b.box({ c, glow: 2.4 }, x, y, 0.207, 0.05, 0.24, 0.02, { rz: r });
  b.box({ c, glow: 2.4 }, 0, 0.91, 0.207, 0.16, 0.045, 0.02);
  b.box(TRIM, 0, 0.52, 0.215, 0.12, 0.2, 0.04, { bevel: 0.01 });
  b.box({ c: 0xf01f45, glow: 2 }, 0, 0.58, 0.25, 0.07, 0.1, 0.06, { bevel: 0.012 });
  for (const x of [-1, 1]) b.box({ c, glow: 1.6 }, x * 0.25, 0.72, 0.182, 0.02, 1.08, 0.014);
  b.box({ c, glow: 2.6 }, 0, 1.38, 0, 0.3, 0.06, 0.2);
  return done(b);
}
/** What a zombie leaves behind: a plate with its sign on both sides. */
export function buildPower(kind: PowerupKind): THREE.Group {
  const b = new Baker();
  const c = POWER_COLOR[kind];
  const flat = { rx: Math.PI / 2 };
  b.geo(PANEL, new THREE.CylinderGeometry(0.36, 0.36, 0.06, 6), 0, 0, 0, flat);
  b.geo({ c, glow: 1.7 }, new THREE.TorusGeometry(0.37, 0.028, 6, 6), 0, 0, 0, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) b.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => icon(b, POWER_ICON[kind], c, 0, 0.04, 1.05, 2));
  return done(b);
}
function done(b: Baker): THREE.Group {
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  return g;
}
