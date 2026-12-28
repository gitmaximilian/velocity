import * as THREE from 'three';

const MOST = 260;
const PARTS = 14;

/**
 * Threads of light between two points: wires, sparks, a beam of cold, the trail of a ball. All are put down anew in each frame
 * and drawn with one call. `wild` lets a thread jump about, 0 keeps it straight.
 */
export class Strands {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private n = 0;
  private c = new THREE.Color();
  private a: THREE.InstancedBufferAttribute;
  private b: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;

  constructor(parent: THREE.Object3D) {
    const g = new THREE.InstancedBufferGeometry();
    const pos: number[] = [];
    const at: number[] = [];
    for (let i = 0; i <= PARTS; i++) pos.push(-1, i / PARTS, 0, 1, i / PARTS, 0);
    for (let i = 0; i < PARTS; i++) at.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(at);
    const buf = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('a', (this.a = buf()));
    g.setAttribute('b', (this.b = buf()));
    g.setAttribute('col', (this.col = buf()));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `attribute vec4 a, b, col; uniform float uTime; varying float vX; varying vec4 vC;
float h1(float n){ return fract(sin(n * 91.345) * 47453.545) * 2. - 1.; }
float jag(float t, float s){ float i = floor(t), f = fract(t); return mix(h1(i + s), h1(i + 1. + s), f); }
void main(){
  vec3 d = b.xyz - a.xyz; float L = max(length(d), .001); d /= L;
  float y = position.y, seed = floor(uTime * 26.) * 7.13 + a.x * 3.7 + b.z * 1.9;
  vec3 u = normalize(abs(d.y) > .9 ? cross(d, vec3(1., 0., 0.)) : cross(d, vec3(0., 1., 0.))), w = cross(d, u);
  float n = clamp(L * 1.7, 3., 13.), hold = min(1., min(y, 1. - y) * 6.);
  vec3 p = mix(a.xyz, b.xyz, y) + (u * jag(y * n, seed) + w * jag(y * n, seed + 31.7)) * b.w * hold;
  vec3 eye = cameraPosition - p; float far = length(eye);
  vec3 side = cross(d, eye); side /= max(length(side), .0001);
  p += side * position.x * max(a.w, far * .0016);
  vX = position.x; vC = col; vC.rgb *= exp(-far / 120.);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
        fragmentShader: `varying float vX; varying vec4 vC;
void main(){ float r = 1. - abs(vX), a = r * r * vC.a, core = smoothstep(.62, 1., r);
gl_FragColor = vec4((vC.rgb * (.55 + core) + core * .7) * a, a * .35); }`,
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    parent.add(this.mesh);
    this.end(0);
  }
  begin(): void {
    this.n = 0;
  }
  /** `wide` is half the width in metres. */
  add(p: ArrayLike<number>, q: ArrayLike<number>, wide: number, wild: number, color: number, k: number, light = 1): void {
    if (this.n >= MOST || k <= 0.01) return;
    const i = this.n++;
    this.a.setXYZW(i, p[0], p[1], p[2], wide);
    this.b.setXYZW(i, q[0], q[1], q[2], wild);
    this.c.setHex(color).multiplyScalar(light);
    this.col.setXYZW(i, this.c.r, this.c.g, this.c.b, k);
  }
  end(time: number): void {
    this.mesh.visible = this.n > 0;
    // One without any size stays, so that the look at everything before the match also covers this
    this.mesh.geometry.instanceCount = Math.max(1, this.n);
    if (!this.n) return;
    this.mesh.material.uniforms.uTime.value = time % 1000;
    for (const x of [this.a, this.b, this.col]) x.needsUpdate = true;
  }
}
