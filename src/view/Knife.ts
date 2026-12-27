import * as THREE from 'three';

export const KNIVES = ['Karambit', 'Flip', 'Butterfly'] as const;
/** Colours along the blade, how strongly they swirl, and dark stripes or threads on top. */
export const KNIFE_SKINS: { stops: string[]; swirl: number; dark: number }[] = [
  { stops: ['#ffc233', '#ff7a3c', '#f0358c', '#8a35f2', '#3a6bff'], swirl: 0.05, dark: 0 },
  { stops: ['#073b2c', '#10e67c', '#0b6e58', '#18d6cf', '#1557d8'], swirl: 0.3, dark: 0.25 },
  { stops: ['#1b0838', '#c4145e', '#3a0f78', '#ff2f6d', '#12123a'], swirl: 0.34, dark: 0.2 },
  { stops: ['#ffcf4a', '#e08a1c', '#ffd86b', '#b8620f'], swirl: 0.12, dark: 0.75 },
  { stops: ['#c01622', '#e0202c', '#a30f1c'], swirl: 0.1, dark: 0.5 },
  { stops: ['#23272d', '#3a4048', '#1a1d22'], swirl: 0.08, dark: 0 },
];

function finish(i: number): THREE.CanvasTexture {
  const { stops, swirl, dark } = KNIFE_SKINS[i] ?? KNIFE_SKINS[0];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  const cols = stops.map((s) => new THREE.Color().setStyle(s, THREE.LinearSRGBColorSpace));
  const img = g.createImageData(256, 96);
  const col = new THREE.Color();
  for (let y = 0; y < 96; y++)
    for (let x = 0; x < 256; x++) {
      const u = x / 255;
      const v = y / 95;
      const w = Math.sin(u * 9 + Math.sin(v * 6 + u * 4) * 1.7) + Math.sin(v * 8 - u * 13 + 1.3) * 0.6;
      const p = Math.min(0.9999, Math.max(0, u + w * swirl)) * (cols.length - 1);
      col.copy(cols[Math.floor(p)]).lerp(cols[Math.floor(p) + 1], p % 1);
      const line = Math.pow(1 - Math.abs(Math.sin(u * 21 + v * 5 + Math.sin(v * 9 + u * 7))), 3);
      col.multiplyScalar(1 - dark * Math.min(1, line * 1.6));
      const o = (y * 256 + x) * 4;
      img.data[o] = col.r * 255;
      img.data[o + 1] = col.g * 255;
      img.data[o + 2] = col.b * 255;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flat part in side view: x runs towards the tip, y up. */
function plate(s: THREE.Shape, w: number, bevel: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(s, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 20,
  });
  g.translate(0, 0, -w / 2);
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  g.rotateY(Math.PI / 2);
  return new THREE.Mesh(g, m);
}

/** The knife with the middle of its handle in the origin, pointing away from the player. */
export function buildKnife(kind: number, skin: number): THREE.Group {
  const o = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ map: finish(skin), roughness: 0.24, metalness: 0.45 });
  const grip = new THREE.MeshStandardMaterial({ color: 0x15181c, roughness: 0.6, metalness: 0.1 });
  const pin = new THREE.MeshStandardMaterial({ color: 0xb9c1c9, roughness: 0.3, metalness: 0.8 });
  const blade = new THREE.Shape();
  const handle = new THREE.Shape();
  if (kind === 0) {
    blade.moveTo(0.05, 0.013).quadraticCurveTo(0.125, 0.022, 0.15, -0.058).quadraticCurveTo(0.112, -0.016, 0.05, -0.013);
    handle.moveTo(0.056, 0.014).quadraticCurveTo(0, 0.024, -0.056, 0.006);
    handle.lineTo(-0.052, -0.015).quadraticCurveTo(0, -0.004, 0.056, -0.014);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0145, 0.0042, 10, 28).rotateY(Math.PI / 2), steel);
    ring.position.set(0, -0.009, 0.072);
    o.add(ring);
  } else if (kind === 1) {
    blade.moveTo(0.055, 0.012).lineTo(0.118, 0.014).quadraticCurveTo(0.15, 0.011, 0.178, -0.004);
    blade.quadraticCurveTo(0.15, -0.016, 0.118, -0.0145).lineTo(0.055, -0.011);
    handle.moveTo(0.06, 0.0135).quadraticCurveTo(0, 0.017, -0.062, 0.009).lineTo(-0.066, -0.01);
    handle.quadraticCurveTo(-0.02, -0.008, 0.022, -0.0145).lineTo(0.06, -0.013);
  } else {
    blade
      .moveTo(0.06, 0.009)
      .lineTo(0.135, 0.0115)
      .lineTo(0.182, -0.001)
      .quadraticCurveTo(0.15, -0.0125, 0.12, -0.0115)
      .lineTo(0.06, -0.009);
    for (const s of [-1, 1]) {
      const bar = new THREE.Shape();
      bar
        .moveTo(0.064, s * 0.002)
        .lineTo(0.064, s * 0.012)
        .lineTo(-0.066, s * 0.0135)
        .lineTo(-0.07, s * 0.0035);
      for (let i = 0; i < 4; i++) bar.holes.push(new THREE.Path().absarc(0.036 - i * 0.027, s * 0.0076, 0.0026, 0, Math.PI * 2, true));
      o.add(plate(bar, 0.009, 0.0012, i2(s, grip, steel)));
    }
  }
  o.add(plate(blade, 0.0016, 0.0013, steel));
  if (kind < 2) o.add(plate(handle, 0.012, 0.0026, grip));
  for (const x of kind < 2 ? [0.044, 0, -0.04] : [0.056]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, kind < 2 ? 0.0185 : 0.013, 14).rotateZ(Math.PI / 2), pin);
    p.position.set(0, kind === 0 ? 0.004 : 0, -x);
    o.add(p);
  }
  return o;
}
/** One half of the butterfly handle carries the finish as well. */
const i2 = (s: number, a: THREE.Material, b: THREE.Material): THREE.Material => (s > 0 ? a : b);
