import * as THREE from 'three';
import type { MapDefinition } from '../maps/MapTypes';
import type { CollisionWorld } from '../physics/CollisionWorld';

/** Length of a cell of light, and how far from its wall or floor it lies. */
const CELL = 0.5;
const OFF = 0.025;

/**
 * Warm light on the wall and the floor around every small flame. A real light costs time in every pixel of the picture, this is
 * one flat mesh. A cell is left out where there is nothing for it to lie on.
 */
export function lampGlow(def: MapDefinition, col: CollisionWorld): THREE.Mesh | null {
  const pos: number[] = [];
  const lit: number[] = [];
  type P = [number, number, number];
  /** A round patch of radius `r` around `c`. `u` and `v` span it, `n` points away from what it lies on. */
  const patch = (c: P, u: P, v: P, n: P, r: number, k: number, from = -r): void => {
    const at = (a: number, b: number): P => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, c[2] + u[2] * a + v[2] * b];
    const lies = (a: number, b: number): boolean => {
      const [x, y, z] = at(a, b);
      const h = col.raycast(x + n[0] * 0.3, y + n[1] * 0.3, z + n[2] * 0.3, -n[0], -n[1], -n[2], 0.4);
      return !!h && Math.abs(h.t - 0.3) < 0.07;
    };
    const power = (a: number, b: number): number => k * Math.max(0, 1 - Math.hypot(a, b) / r) ** 2;
    for (let a = -r; a < r - 0.01; a += CELL)
      for (let b = from; b < r - 0.01; b += CELL) {
        const [m, o] = [a + CELL / 2, b + CELL / 2];
        if (Math.hypot(m, o) > r || !lies(m, o)) continue;
        const q = [
          [a, b],
          [a + CELL, b],
          [a + CELL, b + CELL],
          [a, b + CELL],
        ];
        for (const i of [0, 1, 2, 0, 2, 3]) {
          const p = at(q[i][0], q[i][1]);
          pos.push(p[0] + n[0] * OFF, p[1] + n[1] * OFF, p[2] + n[2] * OFF);
          lit.push(power(q[i][0], q[i][1]));
        }
      }
  };
  const floor = (x: number, y: number, z: number, r: number, k: number, yaw = 0, half = false): void => {
    const y0 = col.floorBelow(x, y, z, 12);
    if (y0 === null) return;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    patch([x, y0, z], [c, 0, -s], [s, 0, c], [0, 1, 0], r, k, half ? 0 : -r);
  };
  for (const p of def.props ?? []) {
    if (p.kind === 'lantern' && !p.post) {
      const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      patch([p.x, p.y + 0.25, p.z], [c, 0, -s], [0, 1, 0], [s, 0, c], 2.5, 0.85);
      floor(p.x + s * 0.02, p.y, p.z + c * 0.02, 3, 0.5, p.yaw, true);
    } else if (p.kind === 'lantern') floor(p.x + 0.3, p.y + p.post! + 0.6, p.z + 0.3, 4, 0.7);
    else if (p.kind === 'brazier') floor(p.x + 0.6, p.y + 1.5, p.z, 5, 0.9);
    else if (p.kind === 'chandelier') floor(p.x, p.y - p.drop - 0.3, p.z, 5, 0.6);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('lit', new THREE.Float32BufferAttribute(lit, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { k: { value: 0 } },
    vertexShader: `attribute float lit; varying float l; void main(){ l = lit; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float k; varying float l; void main(){ gl_FragColor = vec4(vec3(1., .47, .15) * l * k, 1.); }`,
  });
  m.userData.own = true;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 1;
  return mesh;
}
