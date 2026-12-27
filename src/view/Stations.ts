import * as THREE from 'three';
import { Baker, bevelBox, type Paint } from '../maps/Baker';
import type { MapDefinition, ZombieStationKind } from '../maps/MapTypes';

const COLOR: Record<ZombieStationKind, number> = {
  overclock: 0xff4b1f,
  ammo: 0xffc21a,
  arsenal: 0xf5f7f8,
  perk_plates: 0x4f7bff,
  perk_hands: 0x35c46a,
  perk_tempo: 0xff8a2a,
  perk_run: 0x39c5e0,
};
const BODY: Paint = { c: 0x323d47, r: 0.45, m: 0.3 };
const DARK: Paint = { c: 0x161b20, r: 0.6 };
const TRIM: Paint = { c: 0xb9c2c9, r: 0.3, m: 0.8 };
const CRATE: Paint = { c: 0x4b5a3f, r: 0.75 };

type Bar = [x: number, y: number, w: number, h: number, turn?: number];
/** Signs drawn with bars, readable from across the yard. */
const ICON: Record<ZombieStationKind, Bar[]> = {
  overclock: [
    [-0.1, 0, 0.07, 0.36, 0.5],
    [0.1, 0, 0.07, 0.36, -0.5],
    [-0.1, -0.2, 0.07, 0.3, 0.5],
    [0.1, -0.2, 0.07, 0.3, -0.5],
  ],
  ammo: [
    [-0.13, 0, 0.08, 0.34],
    [0, 0, 0.08, 0.34],
    [0.13, 0, 0.08, 0.34],
  ],
  arsenal: [
    [0, 0.17, 0.26, 0.07],
    [0.12, 0.08, 0.07, 0.2],
    [0.04, 0, 0.18, 0.07],
    [0, -0.06, 0.07, 0.14],
    [0, -0.21, 0.08, 0.08],
  ],
  perk_plates: [
    [-0.09, 0.06, 0.16, 0.26],
    [0.09, 0.06, 0.16, 0.26],
    [0, -0.14, 0.22, 0.1],
  ],
  perk_hands: [
    [0, 0.16, 0.34, 0.07],
    [0, 0, 0.34, 0.07],
    [0, -0.16, 0.34, 0.07],
  ],
  perk_tempo: [
    [-0.07, 0.09, 0.08, 0.26, -0.5],
    [0, 0, 0.26, 0.07],
    [0.07, -0.09, 0.08, 0.26, -0.5],
  ],
  perk_run: [
    [-0.09, 0.08, 0.07, 0.25, 0.7],
    [-0.09, -0.08, 0.07, 0.25, -0.7],
    [0.1, 0.08, 0.07, 0.25, 0.7],
    [0.1, -0.08, 0.07, 0.25, -0.7],
  ],
};

/** Machines of the night shift, all from one kit. */
export function buildStations(def: MapDefinition): THREE.Group {
  const b = new Baker();
  for (const s of def.zombieStations) {
    const c = COLOR[s.kind];
    const glow: Paint = { c, glow: 2.2 };
    b.at(s.x, s.y, s.z, s.yaw, () => {
      const icon = (y: number, z: number, k = 1) => {
        for (const [x, dy, w, h, r = 0] of ICON[s.kind]) b.box(glow, x * k, y + dy * k, z, w * k, h * k, 0.03, { rz: r });
      };
      if (s.kind === 'ammo' || s.kind === 'arsenal') {
        const w = s.kind === 'ammo' ? 1.3 : 1.9;
        b.box(CRATE, 0, 0.36, 0, w, 0.62, 0.72, { bevel: 0.03 });
        b.box({ c: 0x3c4933, r: 0.8 }, 0, 0.7, -0.05, w + 0.04, 0.08, 0.78, { bevel: 0.02 });
        for (const x of [-1, 1]) {
          b.box(DARK, x * w * 0.36, 0.37, 0, 0.09, 0.66, 0.75, { bevel: 0.01 });
          b.box(TRIM, x * w * 0.36, 0.6, 0.38, 0.06, 0.12, 0.03, { bevel: 0.005 });
        }
        b.box(glow, 0, 0.75, 0.33, w * 0.94, 0.03, 0.04);
        b.box(DARK, 0, 1.45, -0.3, 0.8, 0.8, 0.07, { bevel: 0.02 });
        b.box(TRIM, 0, 0.9, -0.3, 0.07, 0.4, 0.07);
        icon(1.45, -0.25, 1.15);
        return;
      }
      const big = s.kind === 'overclock';
      const w = big ? 1.5 : 0.95;
      b.box(BODY, 0, 1.0, -0.1, w, 2.0, 0.62, { bevel: 0.05 });
      b.box(DARK, 0, 1.42, 0.2, w * 0.82, 0.86, 0.06, { bevel: 0.02 });
      icon(1.44, 0.245, big ? 1.25 : 1);
      b.box(DARK, 0, 0.62, 0.23, w * 0.82, 0.32, 0.12, { bevel: 0.03 });
      b.box(TRIM, 0, 0.76, 0.3, w * 0.82, 0.04, 0.16, { bevel: 0.01 });
      for (const x of [-1, 1]) {
        b.box(glow, x * (w / 2 - 0.03), 1.0, 0.215, 0.035, 1.84, 0.03);
        b.box(DARK, x * w * 0.36, 0.05, 0, 0.16, 0.1, 0.7, { bevel: 0.02 });
      }
      b.box(TRIM, 0, 2.03, -0.1, w * 0.7, 0.08, 0.4, { bevel: 0.02 });
      if (big) {
        // Clamp for the weapon
        b.box(TRIM, 0, 0.82, 0.38, 0.7, 0.05, 0.2, { bevel: 0.01 });
        for (const x of [-0.3, 0.3]) b.geo(TRIM, new THREE.CylinderGeometry(0.04, 0.05, 0.2, 14), x, 0.92, 0.38);
      }
    });
  }
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  return g;
}
/** Switch box that marks the current job. */
export function buildFuse(): THREE.Group {
  const b = new Baker();
  b.geo(DARK, bevelBox(0.5, 0.08, 0.5, 0.02), 0, 0.04, 0);
  b.box(BODY, 0, 0.62, 0, 0.42, 1.16, 0.3, { bevel: 0.03 });
  b.box({ c: 0xffc21a, r: 0.5 }, 0, 1.0, 0.155, 0.32, 0.26, 0.02);
  b.box(DARK, 0, 0.6, 0.165, 0.12, 0.3, 0.05, { bevel: 0.01 });
  b.box({ c: 0xff4b1f, glow: 2.5 }, 0, 0.7, 0.21, 0.06, 0.18, 0.06);
  b.box({ c: 0xffc21a, glow: 3 }, 0, 1.24, 0, 0.12, 0.08, 0.12);
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  return g;
}
