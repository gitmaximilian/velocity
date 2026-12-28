import * as THREE from 'three';
import { heat } from '../maps/Materials';

export type LensKind = 'mid' | 'thermal' | 'scope';
const KINDS: LensKind[] = ['mid', 'thermal', 'scope'];

const VERT = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `
uniform sampler2D t; uniform float on; uniform vec2 size; varying vec2 vP;
// Line of a given width with a soft edge of one pixel
float line(float d, float w){ float f = fwidth(d); return 1. - smoothstep(w - f * .5, w + f * .5, abs(d)); }
float disc(vec2 p, float r){ float d = length(p), f = fwidth(d); return 1. - smoothstep(r - f, r + f, d); }
void main(){
  vec2 p = vP / size.y;
  #if KIND == 1
    vec2 b = abs(vP) - size + size.y * .16;
    float edge = 1. - length(max(b, 0.)) / (size.y * .16);
  #else
    float edge = (1. - length(p)) * 8.;
  #endif
  if (edge < 0.) discard;
  vec3 dark = mix(vec3(.012, .02, .03), vec3(.05, .1, .14), smoothstep(-.8, 1., p.x + p.y));
  vec3 col = texture2D(t, vP / size * .5 + .5).rgb;
  #if KIND == 1
    float l = dot(col, vec3(.3, .55, .15));
    float hot = min(col.r, col.b) - col.g * 4.;
    vec3 c = mix(vec3(.004, .009, .014), vec3(.1, .15, .18), pow(clamp(l, 0., 1.), .8)) * (.93 + .07 * sin(gl_FragCoord.y * 1.6));
    if (hot > 4.) c = mix(vec3(.95, .16, .02), vec3(1., .9, .62), smoothstep(9.5, 15., hot));
    float cross = max(line(p.x, .006) * step(abs(p.y), .13), line(p.y, .006) * step(abs(p.x), .13));
    col = mix(c, vec3(1., .54, .02), cross * step(.03, length(p)));
    col = mix(col, vec3(1.5, .8, .05), disc(p, .009));
  #elif KIND == 2
    float gap = step(.05, length(p));
    float thin = max(line(p.x, .0035), line(p.y, .0035)) * gap;
    float post = max(line(p.x, .013) * step(.62, abs(p.y)), line(p.y, .013) * step(.62, abs(p.x)));
    float marks = 0.;
    for (int i = 1; i < 5; i++) marks = max(marks, line(p.y + float(i) * .12, .003) * step(abs(p.x), .022));
    col = mix(col, vec3(.004, .006, .008), max(max(thin, post), marks));
    col = mix(col, vec3(2.2, .1, .06), disc(p, .0085));
  #else
    float ring = line(length(p) - .15, .005) * step(-.07, p.y + .0);
    float down = line(p.x, .005) * step(p.y, -.07) * step(-.34, p.y);
    col = mix(col, vec3(.004, .006, .008), max(ring, down));
    col = mix(col, vec3(2.2, .1, .06), disc(p, .011));
  #endif
  // The rim of the glass, no black tube
  col *= mix(.35, 1., smoothstep(0., .45, edge));
  gl_FragColor = vec4(mix(dark, col, on), 1.);
}`;

/** The picture inside a magnifying sight. The world around it stays as it is. */
class Lens {
  private camera = new THREE.PerspectiveCamera(10, 1, 0.3, 400);
  private target: THREE.WebGLRenderTarget | null = null;
  private map: { value: THREE.Texture | null } = { value: null };
  private on = { value: 0 };
  private mats = KINDS.map(
    (_, i) =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        defines: { KIND: i },
        uniforms: { t: this.map, on: this.on, size: { value: new THREE.Vector2(1, 1) } },
      })
  );
  /** Set every frame by the hands: which sight, how much of it is up, half its height as a share of the picture. */
  public kind: LensKind = 'scope';
  public up = 0;
  public share = 0.5;
  /** Tangent of half the angle that the unmagnified picture shows, and the magnification. */
  public tan = 1;
  public zoom = 5;
  /** Things a thermal sight looks through. */
  public hide: (gone: boolean) => void = () => {};

  mesh(kind: LensKind, w: number, h: number): THREE.Mesh {
    const m = this.mats[KINDS.indexOf(kind)];
    m.uniforms.size.value.set(w, h);
    return new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), m);
  }
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, height: number, samples: number): void {
    this.on.value = this.up;
    if (this.up <= 0) return;
    const size = this.mats[KINDS.indexOf(this.kind)].uniforms.size.value as THREE.Vector2;
    const h = Math.max(64, Math.ceil((height * this.share) / 32) * 32);
    const w = Math.round((h * size.x) / size.y);
    if (!this.target || this.target.width !== w || this.target.height !== h || this.target.samples !== samples) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
      this.map.value = this.target.texture;
    }
    const c = this.camera;
    c.aspect = w / h;
    c.fov = (Math.atan((this.tan * this.share) / this.zoom) * 360) / Math.PI;
    c.far = cam.far;
    c.updateProjectionMatrix();
    cam.updateMatrixWorld();
    cam.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    const thermal = this.kind === 'thermal';
    // The hands and the gun hang on the camera, they are not part of what the sight sees
    const shown = cam.children.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    if (thermal) {
      heat.uHeat.value = 1;
      this.hide(true);
    }
    gl.setRenderTarget(this.target);
    gl.render(scene, c);
    if (thermal) {
      heat.uHeat.value = 0;
      this.hide(false);
    }
    for (const o of shown) o.visible = true;
  }
}
export const lens = new Lens();
