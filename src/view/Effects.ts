import * as THREE from 'three';
import type { Surface, Vec3 } from '../core/types';
import type { BoomKind } from '../sim/events';
import type { CollisionWorld } from '../physics/CollisionWorld';
import { flashTexture } from './ViewModel';

const SPRITES = 1400;
const TRACERS = 96;
const CHIPS = 520;
const DECALS = 180;
const UP = new THREE.Vector3(0, 1, 0);

type SpriteKind = 'smoke' | 'spark' | 'glow' | 'flash' | 'ring' | 'flame';
const KIND: Record<SpriteKind, number> = { smoke: 0, spark: 1, glow: 2, flash: 3, ring: 4, flame: 5 };

/** Two layers of soft noise in one small picture that repeats. Smoke covers much of the screen, so it may not cost much. */
function billowTexture(): THREE.DataTexture {
  const N = 128;
  const layer = (cells: number, amp: number, out: Float32Array) => {
    const g = Float32Array.from({ length: cells * cells }, () => Math.random());
    const at = (x: number, y: number) => g[(y % cells) * cells + (x % cells)];
    const s = (t: number) => t * t * (3 - 2 * t);
    for (let i = 0; i < N * N; i++) {
      const [x, y] = [((i % N) / N) * cells, (Math.floor(i / N) / N) * cells];
      const [a, b] = [Math.floor(x), Math.floor(y)];
      const [u, v] = [s(x - a), s(y - b)];
      const top = at(a, b) * (1 - u) + at(a + 1, b) * u;
      const low = at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u;
      out[i] += (top * (1 - v) + low * v) * amp;
    }
  };
  const f = new Float32Array(N * N);
  layer(12, 0.65, f);
  layer(31, 0.35, f);
  const t = new THREE.DataTexture(
    Uint8Array.from(f, (v) => v * 255),
    N,
    N,
    THREE.RedFormat
  );
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Ring buffers on the graphics card. A burst writes a few attributes and costs nothing afterwards. */
export class Effects {
  private group = new THREE.Group();
  private sprites: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private sN = 0;
  private tracers: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private tN = 0;
  private chips: THREE.InstancedMesh;
  private chip = new Float32Array(CHIPS * 11);
  private cN = 0;
  private decals: THREE.InstancedMesh;
  private dN = 0;
  private light = new THREE.PointLight(0xffb066, 0, 16, 1.8);
  private lightT = 0;
  private lightMax = 0.05;
  private lightPow = 0;
  private time = 0;
  private dirty = { s: false, t: false };
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  public amount = 1;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const uTime = { value: 0 };
    const sg = new THREE.InstancedBufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    sg.setIndex([0, 1, 2, 0, 2, 3]);
    sg.setAttribute('p0', new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4).fill(-99), 4));
    sg.setAttribute('v0', new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4));
    sg.setAttribute('sz', new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4));
    sg.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(SPRITES * 4), 4));
    sg.instanceCount = SPRITES;
    const sm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uTime, clear: { value: 0 }, star: { value: flashTexture() }, billow: { value: billowTexture() } },
      // p0.w birth, v0.w life, sz: start size, end size, gravity, kind
      vertexShader: `attribute vec4 p0, v0, sz, col; uniform float uTime; varying vec2 vUv, vLit; varying vec4 vC; varying float vK, vT;
void main(){
  float a = uTime - p0.w, t = a / max(v0.w, .001);
  vUv = position.xy; vK = sz.w; vT = t; vC = col;
  if (t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float drag = sz.w < .5 ? (1. - exp(-a * 3.2)) / 3.2 : a;
  vec3 p = p0.xyz + v0.xyz * drag + vec3(0., -.5 * sz.z * a * a, 0.);
  float s = mix(sz.x, sz.y, sz.w < .5 ? 1. - (1. - t) * (1. - t) : t);
  vec4 mv = viewMatrix * vec4(p, 1.);
  if (sz.w > .5 && sz.w < 1.5) {
    vec3 vel = v0.xyz - vec3(0., sz.z * a, 0.);
    vec4 q = viewMatrix * vec4(p - normalize(vel) * s * (2. + length(vel) * .5), 1.);
    vec2 d = q.xy / -q.z - mv.xy / -mv.z; d = length(d) > 1e-5 ? normalize(d) : vec2(0., 1.);
    mv = mix(mv, q, position.y * .5 + .5); mv.xy += vec2(-d.y, d.x) * position.x * s;
  } else if (sz.w > 4.5) {
    // Tongues stand upright and lean with their own speed
    mv.xy += vec2(position.x * .62, position.y + .5) * s; vLit = vec2(p0.x * 3. + p0.z * 5. + v0.x, a);
  } else if (sz.w > 3.5) {
    mv = viewMatrix * vec4(p + vec3(position.x, 0., position.y) * s, 1.);
  } else {
    float r = p0.x * 7. + p0.z * 3. + (sz.w < .5 ? a * .4 : 0.); vec2 o = position.xy * s;
    vec2 w = vec2(o.x * cos(r) - o.y * sin(r), o.x * sin(r) + o.y * cos(r)); mv.xy += w;
    vLit = vec2(w.y / max(s, .001), p0.x * 3. + p0.z * 5. + v0.x * 7.);
  }
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `varying vec2 vUv, vLit; varying vec4 vC; varying float vK, vT; uniform sampler2D star, billow; uniform float clear;
void main(){
  float r = length(vUv), a; vec3 c = vC.rgb;
  if (vK < .5) { if (clear > .5) discard; 
    // Billows: noise eats into the edge as the cloud ages, light comes from above
    float b = texture2D(billow, vUv * .17 + vLit.y * .31).r;
    a = smoothstep(1., .15, r + (b - .35) * (.55 + vT * .5)); a *= vC.a * (1. - vT) * min(1., vT * 14.);
    if (a < .004) discard;
    c *= .72 + .42 * smoothstep(-.8, .8, vLit.x + (b - .5) * 1.3); gl_FragColor = vec4(c * a, a); return; }
  if (vK < 1.5) { a = (1. - abs(vUv.x)) * (1. - vT); gl_FragColor = vec4(c * a * vC.a, 0.); return; }
  if (vK < 2.5) { a = pow(max(0., 1. - r), 2.) * (1. - vT); gl_FragColor = vec4(c * a * vC.a, 0.); return; }
  if (vK > 4.5) {
    // Narrow at the top, the noise that runs upwards tears it into tongues
    float h = vUv.y * .5 + .5, b = texture2D(billow, vec2(vUv.x * .16 + vLit.x, vUv.y * .13 - vLit.y * .55 + vLit.x * 1.7)).r;
    float w = (1. - h) * sqrt(h + .04) * 2.1;
    a = smoothstep(0., .5, w - abs(vUv.x + (b - .5) * h * 1.5) - (b * .62) * (h + vT * .7)) * min(1., vT * 8.) * (1. - vT * vT);
    if (a < .01) discard;
    c = mix(c * vec3(1., .5, .4), vec3(1.5, 1.05, .45), a * a * (1. - h * .8)); gl_FragColor = vec4(c * a * vC.a, a * .35); return; }
  if (vK < 3.5) { a = texture2D(star, vUv * .5 + .5).a * (1. - vT); gl_FragColor = vec4(c * a * vC.a, 0.); return; }
  a = smoothstep(.72, .97, r) * smoothstep(1., .97, r) * (1. - vT); gl_FragColor = vec4(c * a * vC.a, 0.);
}`,
    });
    this.sprites = new THREE.Mesh(sg, sm);
    this.sprites.renderOrder = 6;

    const tg = new THREE.InstancedBufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    tg.setIndex([0, 1, 2, 0, 2, 3]);
    tg.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(TRACERS * 4).fill(-99), 4));
    tg.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(TRACERS * 4), 4));
    tg.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(TRACERS * 3), 3));
    tg.instanceCount = TRACERS;
    const tm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime },
      // a.w start time, b.w speed
      vertexShader: `attribute vec4 a, b; attribute vec3 col; uniform float uTime; varying float vX, vY; varying vec3 vC;
void main(){
  vec3 d = b.xyz - a.xyz; float L = length(d); d /= max(L, .001);
  float h = (uTime - a.w) * b.w, t0 = max(0., h - 7.), t1 = min(L, h);
  vX = position.x; vY = position.y; vC = col;
  if (t0 >= L || t1 <= t0) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 p = a.xyz + d * mix(t0, t1, position.y);
  vec3 side = normalize(cross(d, cameraPosition - p));
  p += side * position.x * (.008 + length(cameraPosition - p) * .0011);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
      fragmentShader: `varying float vX, vY; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * (1. - abs(vX)) * vY * vY, 1.); }`,
    });
    this.tracers = new THREE.Mesh(tg, tm);
    this.tracers.renderOrder = 7;

    const cg = new THREE.BoxGeometry(1, 1, 1);
    this.chips = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ roughness: 0.6 }), CHIPS);
    this.chips.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CHIPS * 3).fill(1), 3);
    this.chip.fill(0);
    const dm = new THREE.MeshBasicMaterial({
      map: holeTexture(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), dm, DECALS);
    this.decals.renderOrder = 3;
    this.clear();
    for (const o of [this.sprites, this.tracers, this.chips, this.decals]) {
      o.frustumCulled = false;
      this.group.add(o);
    }
    this.group.add(this.light);
  }

  clear(): void {
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < DECALS; i++) this.decals.setMatrixAt(i, this.m);
    for (let i = 0; i < CHIPS; i++) {
      this.chips.setMatrixAt(i, this.m);
      this.chip[i * 11 + 6] = 0;
    }
    this.decals.instanceMatrix.needsUpdate = this.chips.instanceMatrix.needsUpdate = true;
  }

  /** A thermal sight looks through smoke. */
  smoke(on: boolean): void {
    this.sprites.material.uniforms.clear.value = on ? 0 : 1;
  }
  sprite(
    kind: SpriteKind,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    color: number,
    alpha = 1,
    gravity = 0
  ): void {
    const g = this.sprites.geometry.attributes;
    const i = this.sN++ % SPRITES;
    (g.p0 as THREE.InstancedBufferAttribute).setXYZW(i, x, y, z, this.time);
    (g.v0 as THREE.InstancedBufferAttribute).setXYZW(i, vx, vy, vz, life);
    (g.sz as THREE.InstancedBufferAttribute).setXYZW(i, s0, s1, gravity, KIND[kind]);
    this.c.setHex(color);
    (g.col as THREE.InstancedBufferAttribute).setXYZW(i, this.c.r, this.c.g, this.c.b, alpha);
    this.dirty.s = true;
  }
  tracer(a: THREE.Vector3, b: Vec3, color: number, power = 3): void {
    const g = this.tracers.geometry.attributes;
    const i = this.tN++ % TRACERS;
    (g.a as THREE.InstancedBufferAttribute).setXYZW(i, a.x, a.y, a.z, this.time);
    (g.b as THREE.InstancedBufferAttribute).setXYZW(i, b[0], b[1], b[2], 260);
    this.c.setHex(color).multiplyScalar(power);
    (g.col as THREE.InstancedBufferAttribute).setXYZ(i, this.c.r, this.c.g, this.c.b);
    this.dirty.t = true;
  }
  /** Small box with physics: shells, splinters, dissolving bodies. */
  piece(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    sx: number,
    sy: number,
    sz: number,
    color: number,
    life = 1.6
  ): void {
    const i = this.cN++ % CHIPS;
    this.chip.set([x, y, z, vx, vy, vz, life, sx, sy, sz, Math.random() * 6], i * 11);
    this.chips.setColorAt(i, this.c.setHex(color));
    this.chips.instanceColor!.needsUpdate = true;
  }
  flash(x: number, y: number, z: number, power: number, life = 0.05, color = 0xffb066): void {
    if (this.lightT > 0 && power < this.lightPow * (this.lightT / this.lightMax)) return;
    this.light.color.setHex(color);
    this.light.position.set(x, y, z);
    this.lightT = this.lightMax = life;
    this.lightPow = power;
  }

  impact(p: Vec3, n: Vec3, s: Surface, by: THREE.Vector3 | null): void {
    const r = () => Math.random() - 0.5;
    const [x, y, z] = [p[0] + n[0] * 0.02, p[1] + n[1] * 0.02, p[2] + n[2] * 0.02];
    if (s === 'flesh') return;
    const dust: Record<Exclude<Surface, 'flesh'>, number> = {
      concrete: 0xb9b4aa,
      metal: 0x8d949b,
      wood: 0x9c7b52,
      glass: 0xd9eef5,
      grass: 0x6d6a43,
      tile: 0xd8d4cc,
      snow: 0xf4f8fc,
    };
    const near = !by || by.distanceToSquared(this.v.set(x, y, z)) < 2500;
    if (!near) return;
    this.sprite('smoke', x, y, z, n[0] * 1.6 + r() * 0.5, n[1] * 1.6 + 0.4, n[2] * 1.6 + r() * 0.5, 0.75, 0.05, 0.42, dust[s], 0.5);
    if (s === 'metal') {
      for (let i = 0; i < 5; i++)
        this.sprite(
          'spark',
          x,
          y,
          z,
          n[0] * 5 + r() * 7,
          n[1] * 5 + r() * 7 + 1,
          n[2] * 5 + r() * 7,
          0.22 + Math.random() * 0.2,
          0.012,
          0.004,
          0xffa84a,
          6,
          14
        );
      this.sprite('glow', x, y, z, 0, 0, 0, 0.07, 0.22, 0.1, 0xffc070, 2);
    } else {
      for (let i = 0; i < 3; i++)
        this.piece(x, y, z, n[0] * 2.4 + r() * 2.4, n[1] * 2.4 + 1.6 + r(), n[2] * 2.4 + r() * 2.4, 0.025, 0.02, 0.03, dust[s], 0.7);
    }
    if (s === 'glass' || s === 'snow') return;
    this.m.lookAt(this.v.set(n[0], n[1], n[2]), this.s.set(0, 0, 0), Math.abs(n[1]) > 0.9 ? this.s.clone().set(1, 0, 0) : UP);
    const k = 0.09 + Math.random() * 0.05;
    this.m.scale(this.s.set(k, k, k)).setPosition(x, y, z);
    this.decals.setMatrixAt(this.dN++ % DECALS, this.m);
    this.decals.instanceMatrix.needsUpdate = true;
  }
  /** Hits show as bright chips in the target's colour. No blood, readable at any distance. */
  hit(p: Vec3, color: number, head: boolean, zombie: boolean): void {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < (head ? 9 : 5) * this.amount; i++)
      this.piece(p[0], p[1], p[2], r() * 5, 1 + Math.random() * 2.6, r() * 5, 0.035, 0.035, 0.035, zombie ? 0x7a2a1e : color, 0.6);
    this.sprite('smoke', p[0], p[1], p[2], 0, 0.5, 0, 0.35, 0.06, 0.34, zombie ? 0x6a1f18 : 0xffffff, 0.35);
    if (head) this.sprite('flash', p[0], p[1], p[2], 0, 0, 0, 0.12, 0.3, 0.5, 0xffc21a, 2);
  }
  burst(p: THREE.Vector3, dir: Vec3, color: number, i: number): void {
    const r = () => Math.random() - 0.5;
    const s = 0.045 + Math.random() * 0.07;
    this.piece(
      p.x,
      p.y,
      p.z,
      dir[0] * 2.2 + r() * 3,
      1.4 + Math.random() * 3,
      dir[2] * 2.2 + r() * 3,
      s,
      s,
      s,
      i % 4 === 0 ? 0xf5f7f8 : i % 4 === 1 ? 0x2b333b : color,
      1.1 + Math.random() * 0.8
    );
  }
  muzzle(p: THREE.Vector3, quiet: boolean, big: boolean, color = 0xffc27a): void {
    if (!quiet) {
      this.sprite('flash', p.x, p.y, p.z, 0, 0, 0, 0.05, big ? 0.34 : 0.18, 0.08, color, 2.2);
      // Above the barrel, so that it lights the room and not the top of the gun
      this.flash(p.x, p.y + 0.5, p.z, big ? 20 : 11, 0.05, color === 0xffc27a ? 0xffb066 : color);
    }
    this.sprite('smoke', p.x, p.y, p.z, (Math.random() - 0.5) * 0.4, 0.5, (Math.random() - 0.5) * 0.4, 0.5, 0.03, 0.24, 0xc8ccd0, 0.12);
  }
  shell(p: THREE.Vector3, right: THREE.Vector3, shotgun: boolean): void {
    const k = 2 + Math.random() * 0.8;
    this.piece(
      p.x,
      p.y,
      p.z,
      right.x * k,
      1.7 + Math.random() * 0.6,
      right.z * k,
      0.006,
      0.006,
      shotgun ? 0.026 : 0.018,
      shotgun ? 0xb8301c : 0xd0a04a,
      0.9
    );
  }
  boom(p: Vec3, radius: number, kind: BoomKind): void {
    const r = () => Math.random() - 0.5;
    if (kind === 'spit') {
      for (let i = 0; i < 9; i++)
        this.sprite('smoke', p[0], p[1], p[2], r() * 5, Math.random() * 2, r() * 5, 0.7, 0.12, 0.6, 0x9ad23a, 0.5);
      this.flash(p[0], p[1] + 0.3, p[2], 5, 0.18, 0xb6ff3a);
      return;
    }
    if (kind === 'slam') {
      // Weight, not fire: stone and dust jump up in a ring
      for (let i = 0; i < 26 * this.amount; i++) {
        const a = (i / 26) * 6.28 + r() * 0.3;
        const v = 5 + Math.random() * 6;
        this.sprite(
          'smoke',
          p[0],
          p[1] + 0.1,
          p[2],
          Math.cos(a) * v,
          0.8,
          Math.sin(a) * v,
          0.9,
          0.3,
          1.6,
          i % 2 ? 0x9b958b : 0xcfc9bf,
          0.5
        );
        if (i % 2)
          this.piece(p[0], p[1] + 0.1, p[2], Math.cos(a) * v, 3 + Math.random() * 4, Math.sin(a) * v, 0.1, 0.07, 0.12, 0x8d8a84, 1.5);
      }
      this.flash(p[0], p[1] + 0.6, p[2], 150, 0.25, 0xff6a3a);
      return;
    }
    const k = radius / 6;
    this.sprite('glow', p[0], p[1], p[2], 0, 0, 0, 0.16, 3.4 * k, 4.6 * k, 0xffd9a0, 5);
    this.sprite('ring', p[0], p[1] + 0.12, p[2], 0, 0, 0, 0.4, 0.4, radius * 1.1, 0xffd0a0, 0.9);
    for (let i = 0; i < 16 * this.amount; i++)
      this.sprite(
        'smoke',
        p[0],
        p[1] + 0.2,
        p[2],
        r() * 12 * k,
        1 + Math.random() * 5 * k,
        r() * 12 * k,
        1.1 + Math.random() * 0.9,
        0.5 * k,
        2.4 * k,
        i % 3 ? 0x3a3734 : 0x8d8378,
        0.62
      );
    // Dust that runs away over the ground
    for (let i = 0; i < 12 * this.amount; i++) {
      const a = (i / 12) * 6.28 + r() * 0.4;
      const v = (9 + Math.random() * 4) * k;
      this.sprite('smoke', p[0], p[1] + 0.15, p[2], Math.cos(a) * v, 0.4, Math.sin(a) * v, 0.9, 0.3 * k, 1.5 * k, 0xcfc9bf, 0.42);
    }
    for (let i = 0; i < 8; i++)
      this.sprite(
        'glow',
        p[0],
        p[1] + 0.2,
        p[2],
        r() * 9 * k,
        Math.random() * 5 * k,
        r() * 9 * k,
        0.34,
        1.5 * k,
        0.4,
        i % 2 ? 0xff7a1c : 0xffb14a,
        2.4
      );
    for (let i = 0; i < 22 * this.amount; i++)
      this.sprite(
        'spark',
        p[0],
        p[1] + 0.2,
        p[2],
        r() * 26,
        Math.random() * 14,
        r() * 26,
        0.5 + Math.random() * 0.4,
        0.022,
        0.006,
        0xffa040,
        6,
        18
      );
    // The big one hangs high: whoever stands in it would only see white
    this.flash(p[0], p[1] + (kind === 'nuke' ? 7 : 0.8), p[2], kind === 'nuke' ? 900 : 260, kind === 'nuke' ? 0.7 : 0.22, 0xffa050);
  }
  /** Flash grenade: one white burst and a ring. */
  bang(p: Vec3): void {
    this.sprite('glow', p[0], p[1] + 0.2, p[2], 0, 0, 0, 0.22, 4.5, 6, 0xffffff, 7);
    this.sprite('ring', p[0], p[1] + 0.1, p[2], 0, 0, 0, 0.35, 0.3, 5, 0xffffff, 1);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * 6.28;
      const k = 4 + Math.random() * 8;
      this.sprite('spark', p[0], p[1] + 0.2, p[2], Math.cos(a) * k, Math.random() * 7, Math.sin(a) * k, 0.4, 0.018, 0.005, 0xffffff, 6, 16);
    }
    this.flash(p[0], p[1] + 0.5, p[2], 420, 0.2, 0xf4f8ff);
  }
  shatter(
    box: { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number },
    kind: 'glass' | 'panel' | 'crate',
    from: Vec3
  ): void {
    const n = Math.round((kind === 'glass' ? 16 : 13) * this.amount);
    const cx = (box.minX + box.maxX) / 2;
    const cz = (box.minZ + box.maxZ) / 2;
    let dx = cx - from[0];
    let dz = cz - from[2];
    const l = Math.hypot(dx, dz) || 1;
    dx = (dx / l) * 2.6;
    dz = (dz / l) * 2.6;
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) {
      const x = box.minX + Math.random() * (box.maxX - box.minX);
      const y = box.minY + Math.random() * (box.maxY - box.minY);
      const z = box.minZ + Math.random() * (box.maxZ - box.minZ);
      if (kind === 'glass')
        this.piece(
          x,
          y,
          z,
          dx + r() * 2,
          Math.random() * 1.2,
          dz + r() * 2,
          0.05 + Math.random() * 0.14,
          0.05 + Math.random() * 0.14,
          0.008,
          0xd4eef8,
          1.2
        );
      else
        this.piece(
          x,
          y,
          z,
          dx + r() * 3,
          1 + Math.random() * 2,
          dz + r() * 3,
          0.06 + Math.random() * 0.1,
          0.04,
          0.16 + Math.random() * 0.34,
          i % 2 ? 0xb58c58 : 0x8d6a40,
          1.7
        );
      if (i % 4 === 0) this.sprite('smoke', x, y, z, r(), 0.4, r(), 0.8, 0.1, 0.6, kind === 'glass' ? 0xe8f4f8 : 0xa08862, 0.28);
    }
  }
  dust(x: number, y: number, z: number, n: number, color = 0xb9b4aa): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      this.sprite('smoke', x, y + 0.08, z, Math.cos(a) * 1.8, 0.3, Math.sin(a) * 1.8, 0.6, 0.1, 0.5, color, 0.24);
    }
  }

  update(dt: number, col: CollisionWorld): void {
    this.time += dt;
    this.sprites.material.uniforms.uTime.value = this.time;
    this.tracers.material.uniforms.uTime.value = this.time;
    const sa = this.sprites.geometry.attributes;
    if (this.dirty.s) for (const k of ['p0', 'v0', 'sz', 'col']) sa[k].needsUpdate = true;
    const ta = this.tracers.geometry.attributes;
    if (this.dirty.t) for (const k of ['a', 'b', 'col']) ta[k].needsUpdate = true;
    this.dirty.s = this.dirty.t = false;
    this.lightT = Math.max(0, this.lightT - dt);
    this.light.intensity = this.lightPow * (this.lightT / this.lightMax);
    const c = this.chip;
    let any = false;
    for (let i = 0; i < CHIPS; i++) {
      const o = i * 11;
      if (c[o + 6] <= 0) continue;
      any = true;
      c[o + 6] -= dt;
      c[o + 4] -= 13 * dt;
      const still = Math.abs(c[o + 3]) + Math.abs(c[o + 4]) + Math.abs(c[o + 5]) < 0.35;
      const ny = c[o + 1] + c[o + 4] * dt;
      if (c[o + 4] < 0 && !still) {
        const f = col.floorBelow(c[o], c[o + 1] + 0.05, c[o + 2]);
        if (f !== null && ny < f + 0.015) {
          c[o + 1] = f + 0.016;
          c[o + 4] = Math.abs(c[o + 4]) > 1 ? c[o + 4] * -0.32 : 0;
          c[o + 3] *= 0.55;
          c[o + 5] *= 0.55;
        } else c[o + 1] = ny;
      } else if (!still) c[o + 1] = ny;
      else c[o + 4] = 0;
      c[o] += c[o + 3] * dt;
      c[o + 2] += c[o + 5] * dt;
      c[o + 10] += (Math.abs(c[o + 3]) + Math.abs(c[o + 4])) * dt * 3;
      const k = c[o + 6] <= 0 ? 0 : Math.min(1, c[o + 6] * 4);
      this.q.setFromAxisAngle(this.v.set(0.6, 0.64, 0.48), c[o + 10]);
      this.m.compose(this.v.set(c[o], c[o + 1], c[o + 2]), this.q, this.s.set(c[o + 7] * k, c[o + 8] * k, c[o + 9] * k));
      this.chips.setMatrixAt(i, this.m);
    }
    if (any) this.chips.instanceMatrix.needsUpdate = true;
  }
}

function holeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(8,8,9,.95)');
  g.addColorStop(0.24, 'rgba(14,14,15,.9)');
  g.addColorStop(0.36, 'rgba(150,146,138,.55)');
  g.addColorStop(0.6, 'rgba(70,68,64,.28)');
  g.addColorStop(1, 'rgba(60,60,60,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
