import * as THREE from 'three';
import { lens } from './Lens';
import type { Quality } from '../core/Storage';
import type { LightPreset } from './Sky';

interface Tier {
  scale: number;
  samples: number;
  ao: boolean;
  bloom: boolean;
  shadow: number;
  span: number;
  hiRes: boolean;
}
const TIERS: Record<Exclude<Quality, 'auto'>, Tier> = {
  low: { scale: 0.75, samples: 0, ao: false, bloom: false, shadow: 1024, span: 24, hiRes: false },
  medium: { scale: 1, samples: 0, ao: false, bloom: true, shadow: 1024, span: 28, hiRes: true },
  high: { scale: 1.25, samples: 0, ao: true, bloom: true, shadow: 1536, span: 32, hiRes: true },
  ultra: { scale: 2, samples: 4, ao: true, bloom: true, shadow: 4096, span: 42, hiRes: true },
};

const QUAD = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
/** The weapon is drawn into this slice of the depth range. */
const NEAR_SLICE = '0.0605';

const AO = `
#define TAPS 7
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 inv; uniform mat4 proj; uniform vec2 px;
vec3 at(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = inv * vec4(vec3(uv, d) * 2. - 1., 1.); return p.xyz / p.w; }
float hash(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x;
  if (d0 < ${NEAR_SLICE} || d0 > .99995) { gl_FragColor = vec4(1.); return; }
  vec3 p = at(vUv);
  vec3 r = at(vUv + vec2(px.x, 0.)) - p, l = p - at(vUv - vec2(px.x, 0.));
  vec3 u = at(vUv + vec2(0., px.y)) - p, b = p - at(vUv - vec2(0., px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float a0 = hash(gl_FragCoord.xy) * 6.2832, o = 0.;
  float rad = 1.1;
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + .5) / float(TAPS);
    float a = a0 + float(i) * 2.39996;
    vec2 off = vec2(cos(a), sin(a)) * rad * k * proj[1][1] / -p.z * .5;
    off.x *= px.x / px.y;
    vec2 q = vUv + off;
    float dq = texture2D(tDepth, q).x;
    if (dq < ${NEAR_SLICE}) continue;
    vec3 v = at(q) - p;
    float vv = dot(v, v);
    o += max(0., dot(v, n) / sqrt(vv + 1e-4) - .12) * smoothstep(rad * rad, 0., vv);
  }
  gl_FragColor = vec4(clamp(1. - o / float(TAPS) * 2.6, 0., 1.));
}`;
const BLUR = `
varying vec2 vUv; uniform sampler2D tAo; uniform sampler2D tDepth; uniform vec2 px; uniform vec2 nf;
float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }
void main(){
  float z = lin(texture2D(tDepth, vUv).x), s = 0., w = 0.;
  for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
    vec2 q = vUv + (vec2(float(x), float(y)) + .5) * px;
    float k = exp(-abs(lin(texture2D(tDepth, q).x) - z) * 3.) + 1e-4;
    s += texture2D(tAo, q).x * k; w += k;
  }
  gl_FragColor = vec4(s / w);
}`;
const DOWN = `
varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float first;
vec3 s(vec2 o){ vec3 c = min(texture2D(t, vUv + o * px).rgb, vec3(24.)); if (first > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1., 2.2, l); } return c; }
void main(){ vec3 c = s(vec2(0.)) * 4. + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.)); gl_FragColor = vec4(c / 8., 1.); }`;
const UP = `
varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
void main(){ vec3 c = vec3(0.);
  c += texture2D(t, vUv + vec2(-2., 0.) * px).rgb + texture2D(t, vUv + vec2(2., 0.) * px).rgb + texture2D(t, vUv + vec2(0., 2.) * px).rgb + texture2D(t, vUv + vec2(0., -2.) * px).rgb;
  c += 2. * (texture2D(t, vUv + vec2(-1., 1.) * px).rgb + texture2D(t, vUv + vec2(1., 1.) * px).rgb + texture2D(t, vUv + vec2(-1., -1.) * px).rgb + texture2D(t, vUv + vec2(1., -1.) * px).rgb);
  gl_FragColor = vec4(c / 12., 1.); }`;
const FINAL = `
varying vec2 vUv; uniform sampler2D tScene; uniform sampler2D tAo; uniform sampler2D tBloom;
uniform float fxaa, ao, bloom, exposure, hurt, grey, speed, aspect; uniform vec3 shadowTint, lightTint; uniform vec2 px;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float luma(vec3 c){ c = c / (1. + c); return dot(c, vec3(.299, .587, .114)); }
vec3 fold(vec3 c){ return c / (1. + max(c.r, max(c.g, c.b))); }
/** Smooths edges along their direction. Bright light is folded first, so that lamps do not eat their surroundings. */
vec3 smoothEdge(vec3 m){
  float a = luma(texture2D(tScene, vUv + vec2(-.75, -.75) * px).rgb), b = luma(texture2D(tScene, vUv + vec2(.75, -.75) * px).rgb);
  float c = luma(texture2D(tScene, vUv + vec2(-.75, .75) * px).rgb), d = luma(texture2D(tScene, vUv + vec2(.75, .75) * px).rgb), e = luma(m);
  float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  if (hi - lo < max(.024, hi * .11)) return m;
  vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03, .004)), -7., 7.) * px;
  vec3 p = fold(texture2D(tScene, vUv - dir / 6.).rgb) + fold(texture2D(tScene, vUv + dir / 6.).rgb);
  vec3 q = p * .25 + .25 * (fold(texture2D(tScene, vUv - dir * .5).rgb) + fold(texture2D(tScene, vUv + dir * .5).rgb));
  float l = luma(q / max(1. - max(q.r, max(q.g, q.b)), .02));
  q = l < lo || l > hi ? p * .5 : q;
  return q / max(1. - max(q.r, max(q.g, q.b)), .02);
}
void main(){
  vec2 c = vUv - .5;
  float r2 = dot(c, c);
  vec3 col;
  float ca = (speed * .0035 + hurt * .004) * r2 * 4.;
  if (ca > .0002) col = vec3(texture2D(tScene, vUv + c * ca).r, texture2D(tScene, vUv).g, texture2D(tScene, vUv - c * ca).b);
  else col = texture2D(tScene, vUv).rgb;
  // Light sharpening gives textures bite without halos on bright edges
  vec3 n = texture2D(tScene, vUv + vec2(px.x, 0.)).rgb + texture2D(tScene, vUv - vec2(px.x, 0.)).rgb + texture2D(tScene, vUv + vec2(0., px.y)).rgb + texture2D(tScene, vUv - vec2(0., px.y)).rgb;
  vec3 diff = col - n * .25;
  if (fxaa > .5) col = smoothEdge(col);
  col = max(vec3(0.), col + clamp(diff, -.06, .06) * .55);
  if (ao > 0.) col *= mix(1., texture2D(tAo, vUv).x, ao);
  if (bloom > 0.) col += texture2D(tBloom, vUv).rgb * bloom;
  col = aces(col * exposure * .82);
  float l = dot(col, vec3(.2126, .7152, .0722));
  col *= mix(shadowTint, lightTint, smoothstep(0., .8, l));
  col = mix(vec3(l), col, 1.1 - grey);
  col = mix(col, col * col * (3. - 2. * col), .28);
  col *= 1. - r2 * (.34 + grey * .5);
  col = mix(col, vec3(.72, .06, .02), hurt * smoothstep(.12, .6, r2) * .55);
  col = clamp(col, 0., 1.);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col));
  gl_FragColor = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const LEVELS = 4;

/** Draws the scene once in high range, then occlusion, glow and the final grade. */
export class Renderer {
  public readonly gl: THREE.WebGLRenderer;
  public tier: Tier = TIERS.high;
  public level: Exclude<Quality, 'auto'> = 'high';
  public scale = 1;
  public dynamic = true;
  /** Nobody chose a quality by hand, so it may follow the rate of the screen. */
  public auto = false;
  /** The finest quality was too much for this screen. Stays so until the page is loaded again. */
  private eased = false;
  public fx = { hurt: 0, grey: 0, speed: 0 };
  public stats = { calls: 0, tris: 0, fps: 60, ms: 16 };
  private target!: THREE.WebGLRenderTarget;
  private ao!: THREE.WebGLRenderTarget;
  private ao2!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mAo = this.mat(AO, { tDepth: null, inv: new THREE.Matrix4(), proj: new THREE.Matrix4(), px: new THREE.Vector2() });
  private mBlur = this.mat(BLUR, { tAo: null, tDepth: null, px: new THREE.Vector2(), nf: new THREE.Vector2() });
  private mDown = this.mat(DOWN, { t: null, px: new THREE.Vector2(), first: 0 });
  private mUp = this.mat(UP, { t: null, px: new THREE.Vector2() }, THREE.AdditiveBlending);
  private mFinal = this.mat(FINAL, {
    tScene: null,
    tAo: null,
    tBloom: null,
    fxaa: 0,
    ao: 0,
    bloom: 0,
    exposure: 1,
    hurt: 0,
    grey: 0,
    speed: 0,
    aspect: 1,
    shadowTint: new THREE.Vector3(1, 1, 1),
    lightTint: new THREE.Vector3(1, 1, 1),
    px: new THREE.Vector2(),
  });
  /** Frames per second to hold. 0 follows the screen. */
  public goal = 0;
  /** Shortest usual frame: what the screen can show. */
  private beat = 1000 / 60;
  private seen: number[] = [];
  private frame = 0;
  private late = 0;
  private slow = 0;
  private fast = 0;
  private ceiling = 1;
  private ceilingT = 0;
  public onTier?: (t: Tier) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.autoUpdate = false;
    this.gl.toneMapping = THREE.NoToneMapping;
    this.gl.info.autoReset = false;
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.setQuality('high');
  }
  private mat(frag: string, u: Record<string, unknown>, blending: THREE.Blending = THREE.NoBlending): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: QUAD,
      fragmentShader: frag,
      depthTest: false,
      depthWrite: false,
      blending,
      transparent: blending !== THREE.NoBlending,
      uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])),
    });
  }

  setQuality(q: Exclude<Quality, 'auto'>): void {
    this.level = q;
    this.tier = TIERS[q];
    // The softer edge costs 1.5 ms at 1440p
    this.gl.shadowMap.type = q === 'ultra' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.scale = 1;
    this.ceiling = 1;
    this.late = this.slow = this.fast = 0;
    this.frame = 0;
    this.resize();
    this.onTier?.(this.tier);
  }
  best(): Exclude<Quality, 'auto'> {
    const q = Renderer.guess(this.gl);
    return this.eased && q === 'ultra' ? 'high' : q;
  }
  /** A guess from the graphics chip; dynamic resolution corrects the rest. */
  static guess(gl: THREE.WebGLRenderer): Exclude<Quality, 'auto'> {
    const c = gl.getContext();
    const ext = c.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? c.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '').toLowerCase();
    if (/swiftshader|llvmpipe|software|basic render/.test(name)) return 'low';
    if (matchMedia('(pointer: coarse)').matches) return 'low';
    if (/rtx|radeon rx|m\d (pro|max|ultra)/.test(name)) return 'ultra';
    if (/apple|gtx|radeon|arc/.test(name)) return 'high';
    return 'medium';
  }

  resize(): void {
    const c = this.gl.domElement;
    const w = c.clientWidth || innerWidth;
    const h = c.clientHeight || innerHeight;
    const pr = Math.min(devicePixelRatio || 1, 2);
    // The last pass reads every pixel many times. A little above the size of the scene is enough for it
    this.gl.setPixelRatio(Math.min(pr, Math.max(1, this.tier.scale * 1.2)));
    this.gl.setSize(w, h, false);
    const k = Math.min(pr, this.tier.scale) * this.scale;
    const W = Math.max(2, Math.round(w * k));
    const H = Math.max(2, Math.round(h * k));
    if (this.target && this.target.width === W && this.target.height === H && this.target.samples === this.tier.samples) return;
    for (const t of [this.target, this.ao, this.ao2, ...this.mips]) t?.dispose();
    this.target?.depthTexture?.dispose();
    this.target = new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType,
      samples: this.tier.samples,
      depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType),
    });
    const half = { type: THREE.UnsignedByteType, format: THREE.RedFormat, depthBuffer: false };
    const [aw, ah] = [Math.max(2, Math.round(W / 3)), Math.max(2, Math.round(H / 3))];
    this.ao = new THREE.WebGLRenderTarget(aw, ah, half);
    this.ao2 = new THREE.WebGLRenderTarget(aw, ah, half);
    this.mips = Array.from(
      { length: LEVELS },
      (_, i) =>
        new THREE.WebGLRenderTarget(Math.max(2, W >> (i + 2)), Math.max(2, H >> (i + 2)), {
          type: THREE.HalfFloatType,
          format: THREE.RGBFormat,
          internalFormat: 'R11F_G11F_B10F',
          depthBuffer: false,
        })
    );
  }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = m;
    // Clearing tells the graphics card that it need not fetch the old picture first
    this.gl.autoClear = m.blending === THREE.NoBlending;
    this.gl.setRenderTarget(to);
    this.gl.render(this.quadScene, this.quadCam);
  }

  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, light: LightPreset): void {
    const gl = this.gl;
    gl.info.reset();
    gl.autoClear = true;
    // Shadows and glow take turns: nobody sees it, and every frame has the same amount of work
    const even = this.frame++ % 2 === 0;
    const all = this.level === 'ultra' || this.frame < 3;
    if (all || even) gl.shadowMap.needsUpdate = true;
    lens.render(gl, scene, cam, this.target.width, this.target.height, this.tier.samples);
    gl.setRenderTarget(this.target);
    gl.render(scene, cam);
    this.stats.calls = gl.info.render.calls;
    this.stats.tris = gl.info.render.triangles;
    const { width: W, height: H } = this.target;
    if (this.tier.ao) {
      const u = this.mAo.uniforms;
      u.tDepth.value = this.target.depthTexture;
      u.inv.value.copy(cam.projectionMatrixInverse);
      u.proj.value.copy(cam.projectionMatrix);
      u.px.value.set(3 / W, 3 / H);
      this.pass(this.mAo, this.ao);
      const b = this.mBlur.uniforms;
      b.tAo.value = this.ao.texture;
      b.tDepth.value = this.target.depthTexture;
      b.px.value.set(3 / W, 3 / H);
      b.nf.value.set(cam.near, cam.far);
      this.pass(this.mBlur, this.ao2);
    }
    if (this.tier.bloom && (all || !even)) {
      let src: THREE.WebGLRenderTarget = this.target;
      this.mips.forEach((m, i) => {
        this.mDown.uniforms.t.value = src.texture;
        const step = i === 0 ? 2 : 1;
        this.mDown.uniforms.px.value.set(step / src.width, step / src.height);
        this.mDown.uniforms.first.value = i === 0 ? 1 : 0;
        this.pass(this.mDown, m);
        src = m;
      });
      for (let i = LEVELS - 1; i > 0; i--) {
        this.mUp.uniforms.t.value = this.mips[i].texture;
        this.mUp.uniforms.px.value.set(0.7 / this.mips[i].width, 0.7 / this.mips[i].height);
        this.pass(this.mUp, this.mips[i - 1]);
      }
    }
    const f = this.mFinal.uniforms;
    f.tScene.value = this.target.texture;
    f.tAo.value = this.ao2.texture;
    f.tBloom.value = this.mips[0].texture;
    f.fxaa.value = this.tier.samples ? 0 : 1;
    f.ao.value = this.tier.ao ? 0.85 : 0;
    f.bloom.value = this.tier.bloom ? 0.16 : 0;
    f.exposure.value = light.exposure;
    f.shadowTint.value.fromArray(light.shadowTint);
    f.lightTint.value.fromArray(light.lightTint);
    f.hurt.value = this.fx.hurt;
    f.grey.value = this.fx.grey;
    f.speed.value = this.fx.speed;
    f.aspect.value = W / H;
    f.px.value.set(1 / W, 1 / H);
    this.pass(this.mFinal, null);
    gl.autoClear = true;
  }

  /**
   * Compiles every shader and draws everything once, hidden things too, while the loading screen is up.
   * Shaders depend on where they draw to, so the scene's own target has to be set.
   */
  async warm(scene: THREE.Scene, cam: THREE.PerspectiveCamera, light: LightPreset, extra: THREE.Object3D[]): Promise<void> {
    const gl = this.gl;
    // What already has its place, like the gun in the hands, stays there
    const loose = extra.filter((o) => !o.parent);
    for (const o of loose) cam.add(o);
    gl.setRenderTarget(this.target);
    const done = gl.compileAsync(scene, cam);
    gl.setRenderTarget(null);
    await done.catch(() => undefined);
    const back: (() => void)[] = [];
    scene.traverse((o) => {
      const { visible, frustumCulled } = o;
      const lamp = o instanceof THREE.Light;
      if ((visible || lamp) && !frustumCulled) return;
      back.push(() => {
        o.visible = visible;
        o.frustumCulled = frustumCulled;
      });
      // A lamp more would mean other shaders
      if (!lamp) o.visible = true;
      o.frustumCulled = false;
    });
    this.frame = 0;
    this.render(scene, cam, light);
    for (const f of back) f();
    for (const o of loose) cam.remove(o);
    this.frame = 0;
    this.render(scene, cam, light);
    // Waits until the graphics card is really through
    gl.getContext().readPixels(0, 0, 1, 1, 6408, 5121, new Uint8Array(4));
  }

  /** Keeps the frame time by giving up sharpness first, in small steps. */
  adapt(dt: number): void {
    const ms = dt * 1000;
    if (ms > 200) return;
    this.stats.ms += (ms - this.stats.ms) * 0.06;
    this.stats.fps = 1000 / this.stats.ms;
    // The fastest tenth of the last frames tells the rate of the screen
    this.seen.push(ms);
    if (this.seen.length >= 90) {
      const fast = this.seen.sort((a, b) => a - b)[9];
      this.beat = Math.min(17, Math.max(4, fast < this.beat ? fast : this.beat + (fast - this.beat) * 0.05));
      this.seen = [];
    }
    if (!this.dynamic) return;
    this.ceilingT -= dt;
    if (this.ceilingT <= 0) this.ceiling = 1;
    const quick = this.beat < 7.5;
    // 144 is what counts on a fast screen, also on one that could show 240
    const want = Math.max(this.beat, this.goal > 0 ? 1000 / this.goal : quick ? 6.9 : 0);
    // The average hides single late frames, but the eye sees them. Three within a few seconds mean the card has no reserve
    this.late = Math.max(0, this.late - dt * 0.4) + (ms > want * 1.4 ? 1 : 0);
    if (this.late > 2.2 && this.scale > 0.76) {
      this.scale = Math.max(0.76, this.scale - 0.12);
      this.ceiling = this.scale;
      this.ceilingT = 180;
      this.late = this.slow = this.fast = 0;
      this.resize();
      return;
    }
    this.slow = this.stats.ms > want * (quick ? 1.04 : 1.1) ? this.slow + dt : 0;
    this.fast = this.stats.ms < want * 1.03 ? this.fast + dt : 0;
    // Above 80 pictures a second sharpness is worth more than the last few of them. Not on a fast screen: that one was
    // bought for its rate, so it gets at least 144
    const floor = this.stats.ms > (quick ? 6.95 : 12.5) ? 0.55 : 0.75;
    // Four samples per pixel and the finest shadows go before the picture gets blurred
    if (quick && this.auto && this.level === 'ultra' && this.slow > 0.7 && this.scale < 0.9) {
      this.eased = true;
      return this.setQuality('high');
    }
    if (this.slow > 0.7 && this.scale > floor) {
      this.scale = Math.max(floor, this.scale - 0.09);
      // Remember where it got slow, so the picture does not pump
      this.ceiling = this.scale + 0.02;
      this.ceilingT = 40;
      this.slow = 0;
      this.resize();
    } else if (this.fast > 5 && this.scale < this.ceiling) {
      this.scale = Math.min(this.ceiling, this.scale + 0.09);
      this.fast = 0;
      this.resize();
    }
  }
}
