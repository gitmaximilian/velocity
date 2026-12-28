import * as THREE from 'three';
import { heat, worldUniforms } from '../maps/Materials';

export type LensKind = 'mid' | 'thermal' | 'scope' | 'lvt';
const KINDS: LensKind[] = ['mid', 'thermal', 'scope'];

// Bars and warnings are written much brighter than anything else while the heat is on, so they keep their colour
const SIGNAL = `
vec3 signal(vec3 c, vec3 s){
  float hi = max(s.r, max(s.g, s.b));
  return mix(c, s / max(hi, .001) * .8, smoothstep(1., 3., hi - min(s.r, min(s.g, s.b))));
}`;
const VERT = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG = `${SIGNAL}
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
    else c = signal(c, col);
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

// The open thermal sight: a window that shows the same world at the same place, pixel by pixel
const VERT_WINDOW = 'varying vec2 vP; void main(){ vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const FRAG_WINDOW = `${SIGNAL}
uniform sampler2D t; uniform float on, uNight; uniform vec4 rect; uniform vec2 texel; varying vec2 vP;
void main(){
  vec2 at = gl_FragCoord.xy - rect.xy;
  float k = on * step(0., min(at.x, at.y)) * step(0., min(rect.z - at.x, rect.w - at.y));
  // Tinted glass while nobody aims
  vec3 col = vec3(.012, .05, .06);
  float hot = 0.;
  if (k > 0.) {
    vec3 s = texture2D(t, at * texel).rgb;
    hot = smoothstep(1., 6., min(s.r, s.b) - s.g * 4.);
    float l = mix(dot(s, vec3(.3, .55, .15)), s.g, step(.001, hot));
    // Cool and dark by day, but at night there still has to be a floor to walk on
    vec3 c = mix(vec3(.003, .009, .014), vec3(.12, .2, .24), l / (l + mix(.85, .28, uNight)));
    vec3 warm = mix(mix(vec3(.8, .06, .01), vec3(1., .36, .03), smoothstep(8.4, 12., s.r)), vec3(1., .86, .46), smoothstep(11., 16.4, s.r));
    warm *= mix(1., .86, uNight);
    c = mix(signal(c, s), warm, hot);
    col = mix(col, c, k);
  }
  float a = mix(.3, 1., k);
  float r = length(vP), f = fwidth(r);
  if (gl_FrontFacing) {
    // On a glowing body the point is a deeper red with a thin dark edge
    hot *= k;
    col *= 1. - .65 * hot * (1. - smoothstep(1.4 - f * .5, 1.4 + f * .5, r));
    float point = mix(.7, .85, hot) * (1. - smoothstep(1. - f * .5, 1. + f * .5, r));
    a = point + a * (1. - point);
    col = mix(col, mix(vec3(1.7, .07, .05), vec3(.9, .01, .01), hot), point / a);
  }
  gl_FragColor = vec4(col, a);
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
  private eye = new THREE.PerspectiveCamera();
  private crop = new THREE.Matrix4();
  private both = new THREE.Matrix4();
  private cone = new THREE.Frustum();
  private v = new THREE.Vector3();
  private small: THREE.WebGLRenderTarget | null = null;
  private smallMap: { value: THREE.Texture | null } = { value: null };
  private clear = new THREE.ShaderMaterial({
    vertexShader: VERT_WINDOW,
    fragmentShader: FRAG_WINDOW,
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      t: this.smallMap,
      on: { value: 0 },
      uNight: worldUniforms.uNight,
      rect: { value: new THREE.Vector4() },
      texel: { value: new THREE.Vector2() },
    },
  });
  /** The window in the hands, if the gun has one. */
  public pane: THREE.Mesh | null = null;
  /** Set every frame by the hands: which sight, how much of it is up, half its height as a share of the picture. */
  public kind: LensKind = 'scope';
  public up = 0;
  public share = 0.5;
  /** Tangent of half the angle that the unmagnified picture shows, and the magnification. */
  public tan = 1;
  public zoom = 5;
  /** Things a thermal sight looks through. */
  public hide: (gone: boolean) => void = () => {};
  /** Leaves out bodies beside the narrow view, null brings them back. */
  public crowd: (f: THREE.Frustum | null) => void = () => {};

  mesh(kind: LensKind, w: number, h: number): THREE.Mesh {
    const m = this.mats[KINDS.indexOf(kind)];
    m.uniforms.size.value.set(w, h);
    return new THREE.Mesh(new THREE.PlaneGeometry(w * 2, h * 2), m);
  }
  /** Window without magnification. `dot` is the radius of the point in its middle. */
  window(w: number, h: number, dot: number): THREE.Mesh {
    const g = new THREE.PlaneGeometry(w * 2, h * 2);
    const { position: p, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / dot, p.getY(i) / dot);
    return new THREE.Mesh(g, this.clear);
  }
  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, width: number, height: number, samples: number): void {
    const open = this.kind === 'lvt';
    this.on.value = open ? 0 : this.up;
    this.clear.uniforms.on.value = 0;
    this.clear.depthWrite = false;
    if (this.up <= 0) return;
    cam.updateMatrixWorld();
    if (open) {
      if (!this.fit(cam, width, height, samples)) return;
      this.see(gl, scene, cam, this.eye, this.small!, this.smallMap, true);
      this.clear.uniforms.on.value = this.up;
      // Tells the shading of corners that the world ends here
      this.clear.depthWrite = true;
      return;
    }
    const size = this.mats[KINDS.indexOf(this.kind)].uniforms.size.value as THREE.Vector2;
    const h = Math.max(64, Math.ceil((height * this.share) / 32) * 32);
    const w = Math.round((h * size.x) / size.y);
    if (!this.target || this.target.width !== w || this.target.height !== h || this.target.samples !== samples) {
      this.target?.dispose();
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    }
    const c = this.camera;
    c.aspect = w / h;
    c.fov = (Math.atan((this.tan * this.share) / this.zoom) * 360) / Math.PI;
    c.far = cam.far;
    c.updateProjectionMatrix();
    this.see(gl, scene, cam, c, this.target, this.map, this.kind === 'thermal');
  }
  /** Cuts the piece behind the window out of the big picture, on the same grid of pixels. */
  private fit(cam: THREE.PerspectiveCamera, W: number, H: number, samples: number): boolean {
    if (!this.pane) return false;
    const p = this.pane.geometry.attributes.position;
    let [x0, x1, y0, y1] = [W, 0, H, 0];
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(this.pane.matrixWorld).project(cam);
      if (this.v.z > 1) return false;
      const [x, y] = [(this.v.x * 0.5 + 0.5) * W, (this.v.y * 0.5 + 0.5) * H];
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
    [x0, y0] = [Math.max(0, Math.floor(x0) - 1), Math.max(0, Math.floor(y0) - 1)];
    const [w, h] = [Math.min(W, Math.ceil(x1) + 1) - x0, Math.min(H, Math.ceil(y1) + 1) - y0];
    if (w < 2 || h < 2) return false;
    let t = this.small;
    // Grows in steps, so that a swaying gun does not ask for new memory all the time
    if (!t || t.width < w || t.height < h || t.width * t.height > w * h * 6 + 65536 || t.samples !== samples) {
      t?.dispose();
      const up = (n: number) => Math.ceil((n * 1.15) / 64) * 64;
      t = this.small = new THREE.WebGLRenderTarget(up(w), up(h), { type: THREE.HalfFloatType, samples });
      t.scissorTest = true;
    }
    t.viewport.set(0, 0, w, h);
    t.scissor.set(0, 0, w, h);
    const u = this.clear.uniforms;
    u.rect.value.set(x0, y0, w, h);
    u.texel.value.set(1 / t.width, 1 / t.height);
    const [sx, sy] = [W / w, H / h];
    const [cx, cy] = [((x0 + w / 2) / W) * 2 - 1, ((y0 + h / 2) / H) * 2 - 1];
    const m = this.eye.projectionMatrix;
    m.multiplyMatrices(this.crop.set(sx, 0, 0, -cx * sx, 0, sy, 0, -cy * sy, 0, 0, 1, 0, 0, 0, 0, 1), cam.projectionMatrix);
    this.eye.projectionMatrixInverse.copy(m).invert();
    return true;
  }
  private see(
    gl: THREE.WebGLRenderer,
    scene: THREE.Scene,
    cam: THREE.PerspectiveCamera,
    c: THREE.PerspectiveCamera,
    to: THREE.WebGLRenderTarget,
    map: { value: THREE.Texture | null },
    thermal: boolean
  ): void {
    cam.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    this.crowd(this.cone.setFromProjectionMatrix(this.both.multiplyMatrices(c.projectionMatrix, cam.matrixWorldInverse)));
    // The shadows wait for the big picture, which has everybody in it
    const { needsUpdate } = gl.shadowMap;
    gl.shadowMap.needsUpdate = false;
    // The hands and the gun hang on the camera, they are not part of what the sight sees
    const shown = cam.children.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    if (thermal) {
      heat.uHeat.value = 1;
      this.hide(true);
    }
    // A gun with the same sight may lie around in the world, and no picture can be drawn into itself
    map.value = null;
    gl.setRenderTarget(to);
    gl.render(scene, c);
    map.value = to.texture;
    gl.shadowMap.needsUpdate = needsUpdate;
    this.crowd(null);
    if (thermal) {
      heat.uHeat.value = 0;
      this.hide(false);
    }
    for (const o of shown) o.visible = true;
  }
}
export const lens = new Lens();
