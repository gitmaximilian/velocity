import * as THREE from 'three';
import { heat } from '../maps/Materials';

const COLUMNS = 28;
const GROUND = 110;

/**
 * Light without lamps: columns that fade upwards, and discs and rings on the floor.
 * Everything is put down anew in each frame and drawn with two calls, however much there is.
 */
export class Beams {
  private columns: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private ground: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private look: THREE.InstancedBufferAttribute;
  private nc = 0;
  private ng = 0;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();
  private v = new THREE.Vector3();

  constructor(parent: THREE.Object3D) {
    const tube = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true).translate(0, 0.5, 0);
    this.columns = mesh(tube, COLUMNS, VERT_COLUMN, FRAG_COLUMN);
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(GROUND), 1);
    quad.setAttribute('look', this.look);
    this.ground = mesh(quad, GROUND, VERT_GROUND, FRAG_GROUND);
    parent.add(this.columns, this.ground);
    this.end();
  }
  begin(): void {
    this.nc = this.ng = 0;
  }
  column(x: number, y: number, z: number, r: number, h: number, color: number, a: number): void {
    if (this.nc >= COLUMNS || a <= 0.004) return;
    this.m.makeScale(r, h, r).setPosition(x, y, z);
    this.columns.setMatrixAt(this.nc, this.m);
    this.columns.setColorAt(this.nc++, this.c.setHex(color).multiplyScalar(a));
  }
  /** Soft pool of light. */
  disc(x: number, y: number, z: number, r: number, color: number, a: number): void {
    this.flat(x, y, z, r, 0, color, a);
  }
  /** `w` is the width of the line as a share of the radius. */
  ring(x: number, y: number, z: number, r: number, w: number, color: number, a: number): void {
    this.flat(x, y, z, r, Math.max(0.01, w), color, a);
  }
  /** Straight lane from a point along `yaw`. `k` is how much of it has filled up. */
  lane(x: number, y: number, z: number, yaw: number, long: number, half: number, color: number, a: number, k: number): void {
    if (this.ng >= GROUND || a <= 0.004) return;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    this.m
      .makeRotationY(yaw)
      .scale(this.v.set(half, 1, long / 2))
      .setPosition(x - (s * long) / 2, y + 0.04, z - (c * long) / 2);
    this.ground.setMatrixAt(this.ng, this.m);
    this.look.setX(this.ng, -1 - Math.min(1, Math.max(0, k)));
    this.ground.setColorAt(this.ng++, this.c.setHex(color).multiplyScalar(a));
  }
  private flat(x: number, y: number, z: number, r: number, w: number, color: number, a: number): void {
    if (this.ng >= GROUND || a <= 0.004 || r <= 0) return;
    this.m.makeScale(r, 1, r).setPosition(x, y + 0.035, z);
    this.ground.setMatrixAt(this.ng, this.m);
    this.look.setX(this.ng, w);
    this.ground.setColorAt(this.ng++, this.c.setHex(color).multiplyScalar(a));
  }
  end(): void {
    for (const [o, n] of [
      [this.columns, this.nc],
      [this.ground, this.ng],
    ] as const) {
      o.count = n;
      o.visible = n > 0;
      o.instanceMatrix.needsUpdate = true;
      if (o.instanceColor) o.instanceColor.needsUpdate = true;
    }
    this.look.needsUpdate = true;
  }
}

function mesh(g: THREE.BufferGeometry, n: number, vertexShader: string, fragmentShader: string) {
  const o = new THREE.InstancedMesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uHeat: heat.uHeat },
      vertexShader,
      fragmentShader,
    }),
    n
  );
  o.setColorAt(0, new THREE.Color(0));
  o.frustumCulled = false;
  o.renderOrder = 4;
  return o;
}
const VERT_COLUMN = `varying float h; varying float side; varying vec3 c;
void main(){ h = position.y; c = instanceColor;
vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.);
vec3 n = normalize(mat3(modelViewMatrix) * vec3(position.x, 0., position.z));
side = abs(dot(n, normalize(mv.xyz)));
c *= exp(mv.z / 110.) * mix(.3, 1., smoothstep(1.5, 7., -mv.z));
gl_Position = projectionMatrix * mv; }`;
// Seen edge on the wall of the tube is long, there it has to fade or the column gets hard borders
const FRAG_COLUMN = `varying float h; varying float side; varying vec3 c;
void main(){ float k = 1. - h; gl_FragColor = vec4(c * k * k * smoothstep(0., .85, side), 1.); }`;
const VERT_GROUND = `attribute float look; varying vec2 p; varying float w; varying vec3 c;
void main(){ p = position.xz; w = look; c = instanceColor;
gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`;
// Red means danger, a thermal sight shows that as well
const FRAG_GROUND = `uniform float uHeat; varying vec2 p; varying float w; varying vec3 c;
void main(){ float r = length(p); float a;
if (w <= -1.) {
  // Arrows run along a lane, its edges are lines
  float on = (1. - p.y) * .5, side = abs(p.x), e = fwidth(p.x) + .01;
  float line = smoothstep(.9 - e, .9, side), arrow = step(.5, fract(on * 9. + side * .28 - 0.1));
  a = (line + .16 + .5 * arrow * (1. - line) * step(on, -w - 1.)) * smoothstep(1., .82, on);
}
else if (w <= 0.) { a = max(0., 1. - r); a *= a; }
else { float e = fwidth(r) + .004; a = smoothstep(1., 1. - e, r) * (smoothstep(1. - w - e, 1. - w, r) + .16 * smoothstep(1. - w * 5., 1. - w, r)); }
gl_FragColor = vec4(c * a * (1. + 7. * uHeat * step(c.b * 2., c.r)), 1.); }`;
