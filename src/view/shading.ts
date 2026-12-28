import * as THREE from 'three';

/**
 * Light from the sky, cheaper than the engine does it. The soft part comes from nine numbers instead of
 * many texture reads per pixel, and rough surfaces do without a reflection nobody can see.
 */
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps
  .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
  .replace(
    'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    `if (material.roughness < .7) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
    else radiance += irradiance * RECIPROCAL_PI;`
  );

const VIEW = new THREE.PerspectiveCamera(90, 1, 0.1, 400);
const SIZE = 12;
/** Looks and up vectors of the six directions the sky is measured in. */
const SIDES: [THREE.Vector3, THREE.Vector3][] = (
  [
    [
      [1, 0, 0],
      [0, 1, 0],
    ],
    [
      [-1, 0, 0],
      [0, 1, 0],
    ],
    [
      [0, 0, 1],
      [0, 1, 0],
    ],
    [
      [0, 0, -1],
      [0, 1, 0],
    ],
    [
      [0, 1, 0],
      [0, 0, 1],
    ],
    [
      [0, -1, 0],
      [0, 0, 1],
    ],
  ] as [number, number, number][][]
).map(([d, u]) => [new THREE.Vector3(...d), new THREE.Vector3(...u)]);

/** Measures a small scene around the origin and writes its soft light into the probe. */
export function measure(gl: THREE.WebGLRenderer, scene: THREE.Scene, probe: THREE.LightProbe): void {
  const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType });
  const px = new Float32Array(SIZE * SIZE * 4);
  const c = probe.sh.zero().coefficients;
  const basis = new Array<number>(9).fill(0);
  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  let sum = 0;
  for (const [d, up] of SIDES) {
    VIEW.up.copy(up);
    VIEW.lookAt(d);
    VIEW.updateMatrixWorld();
    gl.setRenderTarget(rt);
    gl.clear();
    gl.render(scene, VIEW);
    gl.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, px);
    right.crossVectors(d, up);
    for (let y = 0; y < SIZE; y++)
      for (let x = 0; x < SIZE; x++) {
        const u = ((x + 0.5) / SIZE) * 2 - 1;
        const v = ((y + 0.5) / SIZE) * 2 - 1;
        const w = 4 / (Math.pow(1 + u * u + v * v, 1.5) * SIZE * SIZE);
        dir.copy(d).addScaledVector(right, u).addScaledVector(up, v).normalize();
        THREE.SphericalHarmonics3.getBasisAt(dir, basis);
        const i = (y * SIZE + x) * 4;
        sum += w;
        // The disc of the sun is a light of its own
        for (let k = 0; k < 9; k++) {
          c[k].x += Math.min(px[i], 3) * basis[k] * w;
          c[k].y += Math.min(px[i + 1], 3) * basis[k] * w;
          c[k].z += Math.min(px[i + 2], 3) * basis[k] * w;
        }
      }
  }
  probe.sh.scale((4 * Math.PI) / sum);
  gl.setRenderTarget(null);
  rt.dispose();
}
