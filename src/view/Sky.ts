import * as THREE from 'three';
import type { TimeOfDay } from '../core/types';
import { measure } from './shading';

export interface LightPreset {
  zenith: number;
  horizon: number;
  ground: number;
  sun: number;
  sunPower: number;
  /** Elevation factor, 1 keeps the map's own sun position. */
  low: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  env: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  clouds: number;
  exposure: number;
  night: number;
  /** Shadow and highlight tint of the final grade. */
  shadowTint: [number, number, number];
  lightTint: [number, number, number];
}

export const LIGHT: Record<TimeOfDay, LightPreset> = {
  day: {
    zenith: 0x1f6fd0,
    horizon: 0xd3e8f7,
    ground: 0xb9c3cb,
    sun: 0xfff0d8,
    sunPower: 3.5,
    low: 1,
    hemiSky: 0xb4cff2,
    hemiGround: 0xb9c4d2,
    hemi: 0.95,
    env: 0.55,
    fog: 0xcfe3f2,
    fogNear: 45,
    fogFar: 250,
    clouds: 0.35,
    exposure: 1.0,
    night: 0,
    shadowTint: [0.95, 1.0, 1.07],
    lightTint: [1.03, 1.01, 0.97],
  },
  dusk: {
    zenith: 0x34459c,
    horizon: 0xffc9a0,
    ground: 0x8c8299,
    sun: 0xffbe85,
    sunPower: 3.3,
    low: 0.36,
    hemiSky: 0x9fa6ea,
    hemiGround: 0x9a86a4,
    hemi: 1.0,
    env: 0.6,
    fog: 0xdcb6b8,
    fogNear: 40,
    fogFar: 230,
    clouds: 0.5,
    exposure: 1.02,
    night: 0.55,
    shadowTint: [0.95, 0.97, 1.1],
    lightTint: [1.05, 1.0, 0.95],
  },
  night: {
    zenith: 0x081230,
    horizon: 0x2f4f8c,
    ground: 0x111a2c,
    sun: 0xaecbff,
    sunPower: 1.3,
    low: 0.8,
    hemiSky: 0x7fa2e6,
    hemiGround: 0x3e4a66,
    hemi: 1.15,
    env: 1.1,
    fog: 0x1f3460,
    fogNear: 35,
    fogFar: 190,
    clouds: 0.4,
    exposure: 1.3,
    night: 1,
    shadowTint: [0.92, 0.98, 1.12],
    lightTint: [1.03, 1.0, 0.98],
  },
};

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const FRAG = `
varying vec3 vDir; uniform vec3 zenith, horizon, ground, sunCol, sunDir; uniform float clouds, stars, time, power;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.);
  vec3 c = mix(horizon, zenith, 1. - exp(-up * 3.4));
  c = mix(c, ground, smoothstep(0., -.12, d.y));
  float s = max(dot(d, sunDir), 0.);
  c += sunCol * (pow(s, 5.) * .12 + pow(s, 60.) * .32) * power;
  float disc = smoothstep(.9994, .9997, s);
  if (d.y > .01) {
    // Thin, drawn-out streaks high up instead of heaps of cloud
    vec2 uv = d.xz / (d.y + .22); uv = vec2(uv.x * .9 + uv.y * .5, uv.y * 2.6 - uv.x * 1.3) * 1.1 + time * .004;
    float f = n(uv) * .5 + n(uv * 2.1 + 3.7) * .3 + n(uv * 5.3 + 1.9) * .2;
    float m = smoothstep(1. - clouds, 1.45 - clouds, f + .12) * smoothstep(.02, .3, d.y);
    if (stars > 0.) c += stars * step(.9978, h(floor(d.xz / (d.y + .2) * 190.))) * (1. - m) * .8;
    c = mix(c, horizon * 1.04 + sunCol * .12 * power, m * .7);
    disc *= 1. - m;
  }
  c += sunCol * disc * (stars > .5 ? 1.2 : 14.);
  gl_FragColor = vec4(c, 1.);
}`;

export class Sky {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;

  /** The soft light of the sky. */
  public readonly probe = new THREE.LightProbe();

  constructor(private renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(100, 32, 24),
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenith: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          ground: { value: new THREE.Color() },
          sunCol: { value: new THREE.Color() },
          sunDir: { value: new THREE.Vector3() },
          clouds: { value: 0.5 },
          stars: { value: 0 },
          time: { value: 0 },
          power: { value: 1 },
        },
      })
    );
    this.mesh.frustumCulled = false;
    // After everything solid, so that only the free pixels are painted
    this.mesh.renderOrder = 5;
  }

  private base = { zenith: new THREE.Color(), horizon: new THREE.Color() };
  /** Colours the sky without baking its reflections anew. */
  tint(c: THREE.Color, k: number): void {
    const u = this.mesh.material.uniforms;
    u.zenith.value.copy(this.base.zenith).lerp(c.clone().multiplyScalar(0.12), k);
    u.horizon.value.copy(this.base.horizon).lerp(c.clone().multiplyScalar(0.62), k);
  }
  /** Sets colours and bakes reflections from the same sky. */
  apply(p: LightPreset, sunDir: THREE.Vector3, overcast: boolean, indoor: boolean): THREE.Texture {
    const u = this.mesh.material.uniforms;
    const grey = (c: number, k: number) => {
      const col = new THREE.Color(c);
      const l = col.r * 0.3 + col.g * 0.5 + col.b * 0.2;
      return col.lerp(new THREE.Color(l, l, l * 1.04), k);
    };
    const k = overcast ? 0.75 : 0;
    u.zenith.value.copy(grey(p.zenith, k));
    u.horizon.value.copy(grey(p.horizon, k)).multiplyScalar(overcast ? 0.75 : 1);
    this.base.zenith.copy(u.zenith.value);
    this.base.horizon.copy(u.horizon.value);
    u.ground.value.setHex(p.ground);
    u.sunCol.value.setHex(p.sun);
    u.sunDir.value.copy(sunDir).normalize();
    u.clouds.value = overcast ? 0.95 : p.clouds;
    u.stars.value = p.night >= 1 ? 1 : 0;
    u.power.value = overcast ? 0.1 : p.night >= 1 ? 0.35 : 1;
    const s = new THREE.Scene();
    if (indoor) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0x9fb2b8, side: THREE.BackSide }));
      s.add(box);
      for (const x of [-6, 0, 6]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 8) }));
        l.position.set(x, 3.8, 0);
        s.add(l);
      }
    } else {
      s.add(this.mesh.clone());
    }
    measure(this.renderer, s, this.probe);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(s, 0.02, 0.1, 300);
    return this.env.texture;
  }
}
