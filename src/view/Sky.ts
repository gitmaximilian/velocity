import * as THREE from 'three';
import type { TimeOfDay } from '../core/types';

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
    zenith: 0x2f6fc4,
    horizon: 0xc4d9ea,
    ground: 0x8f8d86,
    sun: 0xffe9c8,
    sunPower: 3.5,
    low: 1,
    hemiSky: 0xbcd6f5,
    hemiGround: 0x8b8172,
    hemi: 0.55,
    env: 0.55,
    fog: 0xc2d4e2,
    fogNear: 60,
    fogFar: 260,
    clouds: 0.5,
    exposure: 1.0,
    night: 0,
    shadowTint: [0.96, 1.0, 1.06],
    lightTint: [1.04, 1.01, 0.96],
  },
  dusk: {
    zenith: 0x2b3f74,
    horizon: 0xeba878,
    ground: 0x4c4348,
    sun: 0xff9a52,
    sunPower: 3.1,
    low: 0.34,
    hemiSky: 0x9aa6d6,
    hemiGround: 0x7d6455,
    hemi: 0.85,
    env: 0.75,
    fog: 0xc99a86,
    fogNear: 45,
    fogFar: 230,
    clouds: 0.62,
    exposure: 1.05,
    night: 0.55,
    shadowTint: [0.93, 0.97, 1.12],
    lightTint: [1.08, 1.0, 0.92],
  },
  night: {
    zenith: 0x070d1c,
    horizon: 0x24375a,
    ground: 0x0b1019,
    sun: 0x9fbdf0,
    sunPower: 1.15,
    low: 0.8,
    hemiSky: 0x86a2d2,
    hemiGround: 0x3a4252,
    hemi: 1.25,
    env: 1.15,
    fog: 0x17233a,
    fogNear: 30,
    fogFar: 170,
    clouds: 0.55,
    exposure: 1.32,
    night: 1,
    shadowTint: [0.9, 0.98, 1.14],
    lightTint: [1.03, 1.0, 0.97],
  },
};

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const FRAG = `
varying vec3 vDir; uniform vec3 zenith, horizon, ground, sunCol, sunDir; uniform float clouds, stars, time, power;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=n(p)*a; p=p*2.03+1.7; a*=.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.);
  vec3 c = mix(horizon, zenith, pow(up, .48));
  c = mix(c, ground, smoothstep(0., -.12, d.y));
  float s = max(dot(d, sunDir), 0.);
  c += sunCol * (pow(s, 6.) * .16 + pow(s, 48.) * .3) * power;
  float disc = smoothstep(.9994, .9997, s);
  if (d.y > .01) {
    vec2 uv = d.xz / (d.y + .16) * 1.35 + time * .004;
    float f = fbm(uv);
    float m = smoothstep(1. - clouds, 1.25 - clouds, f + .12) * smoothstep(.01, .16, d.y);
    float lit = clamp(fbm(uv + sunDir.xz * .16) - f + .5, 0., 1.);
    vec3 cc = mix(horizon * 1.08 + sunCol * .22 * power, mix(zenith, horizon, .6) * .72, lit);
    if (stars > 0.) c += stars * step(.9975, h(floor(d.xz / (d.y + .2) * 190.))) * (1. - m) * .8;
    c = mix(c, cc, m * .86);
    disc *= 1. - m;
  }
  c += sunCol * disc * (stars > .5 ? 1.2 : 14.);
  gl_FragColor = vec4(c, 1.);
}`;

export class Sky {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;

  constructor(renderer: THREE.WebGLRenderer) {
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
    this.mesh.renderOrder = -10;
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
    u.ground.value.setHex(p.ground);
    u.sunCol.value.setHex(p.sun);
    u.sunDir.value.copy(sunDir).normalize();
    u.clouds.value = overcast ? 0.95 : p.clouds;
    u.stars.value = p.night >= 1 ? 1 : 0;
    u.power.value = overcast ? 0.1 : p.night >= 1 ? 0.35 : 1;
    const s = new THREE.Scene();
    if (indoor) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0x39424a, side: THREE.BackSide }));
      s.add(box);
      for (const x of [-6, 0, 6]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 8) }));
        l.position.set(x, 3.8, 0);
        s.add(l);
      }
    } else {
      s.add(this.mesh.clone());
    }
    this.env?.dispose();
    this.env = this.pmrem.fromScene(s, 0.02, 0.1, 300);
    return this.env.texture;
  }
}
