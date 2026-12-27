import * as THREE from 'three';
import { Baker, bevelBox, type Paint } from '../maps/Baker';

const GLOVE: Paint = { c: 0x20252b, r: 0.8 };
const PAD: Paint = { c: 0x3b434b, r: 0.6 };
const SLEEVE: Paint = { c: 0x33434f, r: 0.95 };
const CUFF: Paint = { c: 0xff4b1f, r: 0.7 };

function capsule(b: Baker, p: Paint, r: number, l: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): void {
  b.geo(p, new THREE.CapsuleGeometry(r, l, 4, 10), x, y, z, { rx, ry, rz });
}

/** Gloved hand closed around something along -z, forearm reaching back and down. */
export function buildArm(side: 1 | -1, reach: THREE.Vector3): THREE.Group {
  const b = new Baker();
  if (side > 0) {
    // Right hand on the pistol grip: three fingers wrap to the left, index along the guard
    b.geo(GLOVE, bevelBox(0.03, 0.082, 0.056, 0.012), 0.024, -0.05, 0.034, { rx: 0.28 });
    for (let i = 0; i < 3; i++) {
      capsule(b, GLOVE, 0.0095, 0.036, 0.006, -0.03 - i * 0.021, -0.006 + i * 0.007, 0, 0.25, Math.PI / 2);
      capsule(b, GLOVE, 0.0085, 0.02, -0.02, -0.03 - i * 0.021, 0.008 + i * 0.007, Math.PI / 2, 0, 0);
    }
    capsule(b, GLOVE, 0.009, 0.05, 0.022, -0.006, -0.03, Math.PI / 2, 0.08, 0);
    capsule(b, GLOVE, 0.011, 0.036, -0.012, 0.002, 0.026, Math.PI / 2, -0.3, 0);
    b.geo(PAD, bevelBox(0.008, 0.044, 0.04, 0.003), 0.042, -0.046, 0.038, { rx: 0.28 });
  } else {
    // Left hand below the fore-end, thumb on the near side
    b.geo(GLOVE, bevelBox(0.05, 0.026, 0.086, 0.011), -0.004, -0.024, 0.004);
    for (let i = 0; i < 4; i++) {
      capsule(b, GLOVE, 0.0095, 0.026, 0.028, -0.008, -0.034 + i * 0.022, 0, 0, 0.12);
      capsule(b, GLOVE, 0.0085, 0.014, 0.022, 0.014, -0.034 + i * 0.022, 0, 0, 0.7);
    }
    capsule(b, GLOVE, 0.0115, 0.04, -0.03, 0.0, -0.008, 0.9, 0, -0.1);
    b.geo(PAD, bevelBox(0.03, 0.007, 0.05, 0.002), -0.004, -0.039, 0.004);
  }
  const wrist = new THREE.Vector3(side > 0 ? 0.03 : -0.01, side > 0 ? -0.082 : -0.034, side > 0 ? 0.072 : 0.058);
  const dir = reach.clone().sub(wrist);
  const len = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ');
  const put = (p: Paint, r0: number, r1: number, a: number, c: number) => {
    const m = wrist.clone().addScaledVector(dir, (a + c) / 2 / len);
    b.geo(p, new THREE.CylinderGeometry(r1, r0, c - a, 14), m.x, m.y, m.z, { rx: e.x, ry: e.y, rz: e.z });
  };
  put(GLOVE, 0.024, 0.03, -0.02, 0.03);
  put(CUFF, 0.032, 0.033, 0.03, 0.042);
  put(SLEEVE, 0.033, 0.04, 0.04, 0.2);
  put(SLEEVE, 0.04, 0.043, 0.2, len);
  // Folds and a plate break up the plain sleeve
  put({ c: 0x293640, r: 0.95 }, 0.0365, 0.037, 0.075, 0.081);
  put({ c: 0x293640, r: 0.95 }, 0.0395, 0.04, 0.135, 0.142);
  const pl = wrist.clone().addScaledVector(dir, 0.11 / len);
  b.geo(PAD, bevelBox(0.04, 0.085, 0.02, 0.006), pl.x, pl.y + 0.026, pl.z - 0.012, { rx: e.x, ry: e.y, rz: e.z });
  const g = new THREE.Group();
  b.flush(g, false, () => new THREE.MeshBasicMaterial());
  g.traverse((m) => (m.matrixAutoUpdate = true));
  return g;
}
