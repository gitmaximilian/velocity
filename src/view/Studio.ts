import * as THREE from 'three';

/** White room behind the gun in the class editor. It hangs on the camera and covers the map. */
export class Studio {
  public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly far = 6;

  constructor() {
    const m = new THREE.ShaderMaterial({
      depthFunc: THREE.AlwaysDepth,
      uniforms: { at: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) }, aspect: { value: 1.78 } },
      vertexShader:
        'varying vec2 p; uniform float aspect; void main(){ p = position.xy * 2. * vec2(aspect, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec2 p; uniform vec2 at; uniform vec2 size;
        // Slanted like everything in the interface
        float band(float x, float a, float b, float s){ return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
        void main(){
          vec2 q = p - at;
          float x = q.x - q.y * .4;
          vec3 c = mix(vec3(.5, .57, .64), vec3(.86, .9, .93), exp(-dot(q * vec2(.62, .95), q * vec2(.62, .95))));
          // Sunlight through tall windows
          float w = band(x, -.98, -.42, .012) + band(x, -.34, .34, .012) + band(x, .42, .98, .012);
          c += vec3(.13, .115, .085) * w * smoothstep(-1.3, .5, q.y);
          vec2 s = (q - vec2(.05, -size.y * .62 - .05)) / vec2(size.x * .92, .085 + size.y * .16);
          c *= 1. - .24 * exp(-dot(s, s) * 1.7);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.position.z = -this.far;
    // Nearer than the whole map, farther than the gun
    this.mesh.onBeforeRender = (r) => r.getContext().depthRange(0.07, 0.07);
    this.mesh.onAfterRender = (r) => r.getContext().depthRange(0, 1);
  }
  /** `x`, `y` is the middle of the gun and `w`, `h` half its size, all in half heights of the picture. */
  fit(cam: THREE.PerspectiveCamera, x: number, y: number, w: number, h: number): void {
    const t = 2 * this.far * Math.tan((cam.fov * Math.PI) / 360);
    this.mesh.scale.set(t * cam.aspect, t, 1);
    const u = this.mesh.material.uniforms;
    u.aspect.value = cam.aspect;
    u.at.value.set(x, y);
    u.size.value.set(w, h);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
