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
    zenith: 0x1a66cf,
    horizon: 0xdcebf4,
    ground: 0xcfd0d0,
    sun: 0xffeacb,
    sunPower: 3.6,
    low: 1,
    hemiSky: 0xc3d6f0,
    hemiGround: 0xd2d1d0,
    hemi: 0.86,
    env: 0.58,
    fog: 0xd6e5ee,
    fogNear: 55,
    fogFar: 330,
    clouds: 0.4,
    exposure: 1.0,
    night: 0,
    shadowTint: [0.965, 1.0, 1.045],
    lightTint: [1.025, 1.01, 0.975],
  },
  dusk: {
    zenith: 0x24499a,
    horizon: 0xffb27c,
    ground: 0x978a90,
    sun: 0xffa45e,
    sunPower: 4.0,
    low: 0.36,
    hemiSky: 0x9db4e6,
    hemiGround: 0xa9999e,
    hemi: 0.92,
    env: 0.58,
    fog: 0xe2b797,
    fogNear: 42,
    fogFar: 240,
    clouds: 0.5,
    exposure: 1.02,
    night: 0.55,
    shadowTint: [0.93, 0.99, 1.09],
    lightTint: [1.05, 1.0, 0.94],
  },
  night: {
    zenith: 0x070e26,
    horizon: 0x24375e,
    ground: 0x15181f,
    sun: 0xc6d6f4,
    sunPower: 1.35,
    low: 0.8,
    hemiSky: 0x97a8cc,
    hemiGround: 0x55525a,
    hemi: 1.05,
    env: 1.0,
    fog: 0x1d2a44,
    fogNear: 35,
    fogFar: 200,
    clouds: 0.4,
    exposure: 1.3,
    night: 1,
    shadowTint: [0.96, 0.99, 1.06],
    lightTint: [1.03, 1.0, 0.97],
  },
};

const VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;
const FRAG = `
varying vec3 vDir; uniform vec3 zenith, horizon, ground, sunCol, sunDir, town; uniform float aurora; uniform float clouds, stars, time, power;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec3 d = normalize(vDir);
  float up = max(d.y, 0.);
  vec3 c = mix(horizon, zenith, 1. - exp(-up * 3.4));
  // The city lights the haze above its roofs in the colour of the map
  c += town * exp(-up * 7.);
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
    // Bright where the sun shines through, in the shade of themselves where they are thick
    vec3 lit = horizon * 1.06 + sunCol * (.12 + .3 * pow(s, 4.)) * power + town * .35;
    c = mix(c, mix(lit, mix(horizon, zenith, .45), smoothstep(.55, .95, f) * .5), m * .75);
    disc *= 1. - m;
    if (aurora > 0.) {
      // Two curtains of light over the mountains: sharp below, fading upwards
      vec2 a = d.xz / (d.y + .35);
      float fold = n(a * 1.6 + time * .02) * 1.7 + a.x * .55 - a.y * .8;
      float w = fract(fold), veil = smoothstep(0., .1, w) * pow(1. - w, 3.);
      veil *= (.55 + .45 * n(vec2(fold * 16., time * .15))) * smoothstep(.06, .3, d.y) * smoothstep(.95, .5, d.y);
      c += mix(vec3(.12, .75, .6), town * 5., smoothstep(.12, .55, d.y)) * veil * aurora;
    }
  }
  c += sunCol * disc * (stars > .5 ? 1.2 : 14.);
  gl_FragColor = vec4(c, 1.);
}`;

/** Takes colour out, keeps the brightness. */
function soften(c: THREE.Color, k: number): void {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  // What is lost in blue comes back as light
  c.lerp(new THREE.Color(l, l, l).multiplyScalar(1.15), k);
}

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
          town: { value: new THREE.Color() },
          aurora: { value: 0 },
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

  /** Northern lights, 0 is none. */
  set aurora(k: number) {
    this.mesh.material.uniforms.aurora.value = k;
  }
  private base = { zenith: new THREE.Color(), horizon: new THREE.Color() };
  /** Colours the sky without baking its reflections anew. */
  tint(c: THREE.Color, k: number): void {
    const u = this.mesh.material.uniforms;
    u.zenith.value.copy(this.base.zenith).lerp(c.clone().multiplyScalar(0.12), k);
    u.horizon.value.copy(this.base.horizon).lerp(c.clone().multiplyScalar(0.62), k);
  }
  /** Sets colours and bakes reflections from the same sky. `town` is the light of the city, `floor` what the ground throws back. */
  apply(p: LightPreset, sunDir: THREE.Vector3, overcast: boolean, indoor: boolean, town: THREE.Color, floor: THREE.Color): THREE.Texture {
    const u = this.mesh.material.uniforms;
    const grey = (c: number, k: number) => {
      const col = new THREE.Color(c);
      const l = col.r * 0.3 + col.g * 0.5 + col.b * 0.2;
      return col.lerp(new THREE.Color(l * 0.94, l, l * 1.12), k);
    };
    const k = overcast ? 0.92 : 0;
    u.zenith.value.copy(grey(p.zenith, k));
    u.horizon.value.copy(grey(p.horizon, k)).multiplyScalar(overcast ? 0.62 : 1);
    this.base.zenith.copy(u.zenith.value);
    this.base.horizon.copy(u.horizon.value);
    u.ground.value.setHex(p.ground);
    u.town.value.copy(town);
    u.sunCol.value.setHex(p.sun);
    u.sunDir.value.copy(sunDir).normalize();
    u.clouds.value = overcast ? 0.95 : p.clouds;
    u.stars.value = p.night >= 1 ? 1 : 0;
    u.power.value = overcast ? 0.1 : p.night >= 1 ? 0.35 : 1;
    const s = new THREE.Scene();
    if (indoor) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(20, 8, 20), new THREE.MeshBasicMaterial({ color: 0xc0c2c2, side: THREE.BackSide }));
      s.add(box);
      for (const x of [-6, 0, 6]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 7.7, 7.1) }));
        l.position.set(x, 3.8, 0);
        s.add(l);
      }
    } else {
      s.add(this.mesh.clone());
    }
    // White walls light each other, so the shade of a white city is far less blue than the sky above it
    if (!indoor) {
      soften(u.zenith.value, 0.45);
      soften(u.horizon.value, 0.3);
      u.ground.value.copy(floor);
    }
    measure(this.renderer, s, this.probe);
    u.zenith.value.copy(this.base.zenith);
    u.horizon.value.copy(this.base.horizon);
    u.ground.value.setHex(p.ground);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(s, 0.02, 0.1, 300);
    return this.env.texture;
  }
}
