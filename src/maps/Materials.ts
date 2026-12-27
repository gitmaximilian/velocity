import * as THREE from 'three';
import type { Surface } from '../core/types';
import type { MaterialTag } from './MapTypes';

type Px = [r: number, g: number, b: number, height: number, rough: number];
interface Recipe {
  /** Metres covered by one repeat. */
  size: number;
  bump: number;
  metal?: number;
  px: (u: number, v: number) => Px;
}

const P = new Uint8Array(512);
{
  let a = 1337;
  for (let i = 0; i < 256; i++) P[i] = i;
  for (let i = 255; i > 0; i--) {
    a = (a * 1103515245 + 12345) & 0x7fffffff;
    const j = a % (i + 1);
    const t = P[i];
    P[i] = P[j];
    P[j] = t;
  }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
}
const hash = (x: number, y: number) => P[P[x & 255] + (y & 255)] / 255;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Tileable value noise with `f` cells across the texture. */
function noise(u: number, v: number, f: number, seed = 0): number {
  const x = u * f;
  const y = v * f;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const w = (i: number, j: number) => hash(((((x0 + i) % f) + f) % f) + seed * 17, ((((y0 + j) % f) + f) % f) + seed * 31);
  const a = w(0, 0) + (w(1, 0) - w(0, 0)) * fx;
  const b = w(0, 1) + (w(1, 1) - w(0, 1)) * fx;
  return a + (b - a) * fy;
}
function fbm(u: number, v: number, f: number, oct = 4, seed = 0): number {
  let s = 0;
  let a = 0.5;
  for (let o = 0; o < oct; o++) {
    s += noise(u, v, f << o, seed + o) * a;
    a *= 0.5;
  }
  return s / (1 - Math.pow(0.5, oct));
}
/** 0 on a joint, 1 inside the panel. */
function joint(t: number, n: number, w: number): number {
  const f = (t * n) % 1;
  const d = Math.min(f, 1 - f) / n;
  return Math.min(1, d / w);
}
const mix = (c: number[], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];

function stucco(c: number[], seed: number): Recipe {
  return {
    size: 3,
    bump: 1.1,
    px: (u, v) => {
      const g = fbm(u, v, 24, 3, seed);
      const s = fbm(u, v, 3, 3, seed + 5);
      return [...mix(c, 0.9 + s * 0.12 + (g - 0.5) * 0.06), g * 0.5, 0.88];
    },
  };
}
function bricks(
  cols: number,
  rows: number,
  size: number,
  base: number[],
  grout: number[],
  gw: number,
  vary: number,
  rough: number,
  bump: number,
  offset = 0.5
): Recipe {
  return {
    size,
    bump,
    px: (u, v) => {
      const row = Math.floor(v * rows);
      const uu = (u + (row % 2) * (offset / cols)) % 1;
      const col = Math.floor(uu * cols);
      const j = Math.min(joint(uu, cols, gw), joint(v, rows, gw));
      const n = fbm(u, v, 16, 3, 2);
      if (j < 0.6) return [...mix(grout, 0.85 + n * 0.3), 0, 0.95];
      return [...mix(base, 1 - vary / 2 + hash(col + 3, row + 9) * vary + (n - 0.5) * 0.14), 0.7 + 0.3 * j + n * 0.12, rough];
    },
  };
}
function planks(n: number, size: number, base: number[], rough: number): Recipe {
  return {
    size,
    bump: 1.4,
    px: (u, v) => {
      const row = Math.floor(v * n);
      const j = joint(v, n, 0.006);
      const grain = noise(u, v, 4, row) * 0.5 + noise((u * 0.12 + 0.3) % 1, v, 96, 4) * 0.5;
      return [...mix(base, (0.78 + hash(row, 7) * 0.22 + (grain - 0.5) * 0.3) * (0.45 + 0.55 * j)), j * 0.8 + grain * 0.25, rough];
    },
  };
}

const RECIPES: Record<Exclude<MaterialTag, 'signal_glut' | 'glass'>, Recipe> = {
  concrete: {
    size: 4.8,
    bump: 1.3,
    px: (u, v) => {
      const j = Math.min(joint(u, 2, 0.0022), joint(v, 2, 0.0022));
      const n = fbm(u, v, 5, 5, 1);
      const fine = fbm(u, v, 48, 2, 8);
      const pu = ((u * 4 + 0.5) % 1) - 0.5;
      const pv = ((v * 4 + 0.5) % 1) - 0.5;
      const hole = Math.hypot(pu, pv) < 0.022 ? 0 : 1;
      const k = (0.84 + n * 0.24 + (fine - 0.5) * 0.08) * (0.72 + 0.28 * j) * (0.6 + 0.4 * hole);
      return [...mix([154, 153, 149], k), j * 0.5 * hole + 0.3 + fine * 0.16, 0.82 + n * 0.1];
    },
  },
  arch_white: {
    size: 4,
    bump: 0.9,
    px: (u, v) => {
      const j = Math.min(joint(u, 2, 0.0016), joint(v, 1, 0.0016));
      const n = fbm(u, v, 6, 4, 3);
      const f = noise(u, v, 90, 2);
      return [...mix([226, 226, 221], (0.93 + n * 0.08) * (0.7 + 0.3 * j)), j * 0.6 + f * 0.08, 0.62 + n * 0.14];
    },
  },
  charcoal: {
    size: 2.4,
    bump: 0.9,
    metal: 0.35,
    px: (u, v) => {
      const j = Math.min(joint(u, 2, 0.002), joint(v, 2, 0.002));
      const n = fbm(u, v, 8, 4, 6);
      const scr = noise(u, v, 128, 3) > 0.94 ? 0.12 : 0;
      return [...mix([62, 68, 75], (0.88 + n * 0.24 + scr) * (0.6 + 0.4 * j)), j * 0.7 + n * 0.06, 0.5 + n * 0.22];
    },
  },
  slate_navy: stucco([44, 66, 96], 9),
  sand: {
    size: 2.4,
    bump: 1.6,
    px: (u, v) => {
      const n = fbm(u, v, 7, 5, 11);
      return [...mix([201, 180, 141], 0.86 + n * 0.26), n, 0.96];
    },
  },
  floor_tile: {
    size: 6,
    bump: 0.9,
    px: (u, v) => {
      const j = Math.min(joint(u, 2, 0.0018), joint(v, 2, 0.0018));
      const n = fbm(u, v, 4, 5, 13);
      const grit = noise(u, v, 128, 7);
      const stain = Math.max(0, fbm(u, v, 3, 3, 19) - 0.56) * 1.6;
      return [
        ...mix([148, 149, 148], (0.86 + n * 0.22 + (grit - 0.5) * 0.1 - stain * 0.5) * (0.62 + 0.38 * j)),
        j * 0.5 + grit * 0.22,
        0.78 + n * 0.14 - stain * 0.5,
      ];
    },
  },
  plaster_white: stucco([232, 230, 222], 21),
  plaster_beige: stucco([228, 215, 186], 23),
  raw_block: bricks(4, 8, 2, [182, 176, 160], [140, 135, 124], 0.006, 0.16, 0.94, 2),
  brick: bricks(8, 16, 2, [148, 76, 58], [168, 160, 148], 0.004, 0.34, 0.9, 2),
  tile: bricks(10, 20, 1.5, [214, 226, 224], [122, 130, 130], 0.0035, 0.06, 0.16, 1.4),
  tile_dark: bricks(10, 20, 1.5, [38, 82, 92], [28, 38, 42], 0.0035, 0.1, 0.18, 1.4),
  asphalt: {
    size: 4,
    bump: 1.5,
    px: (u, v) => {
      const g = noise(u, v, 128, 1);
      const n = fbm(u, v, 4, 4, 15);
      const c = Math.abs(fbm(u, v, 5, 4, 29) - 0.5) < 0.007 ? 0.62 : 1;
      return [...mix([98, 98, 98], (0.78 + n * 0.22 + (g - 0.5) * 0.34) * c), g * 0.8 * c, 0.9];
    },
  },
  paving: bricks(5, 5, 2, [172, 167, 157], [112, 108, 100], 0.005, 0.1, 0.9, 1.3, 0),
  terrazzo: {
    size: 2.4,
    bump: 0.5,
    px: (u, v) => {
      const j = Math.min(joint(u, 3, 0.0018), joint(v, 3, 0.0018));
      const a = noise(u, v, 64, 4);
      const chip = a > 0.74 ? 1.16 : a < 0.24 ? 0.72 : 1;
      return [
        ...mix([176, 172, 164], chip * (0.96 + noise(u, v, 40, 9) * 0.08) * (0.6 + 0.4 * j)),
        j * 0.5,
        0.28 + noise(u, v, 6, 3) * 0.12,
      ];
    },
  },
  grass: {
    size: 3,
    bump: 2.4,
    px: (u, v) => {
      const n = fbm(u, v, 6, 3, 31);
      const b = noise(u, v, 100, 5) * 0.6 + noise(u, v, 60, 6) * 0.4;
      const k = 0.56 + b * 0.62;
      const dry = Math.max(0, n - 0.5) * 0.9;
      return [(84 + dry * 90) * k, (118 + dry * 26) * k, (52 + dry * 26) * k, b, 0.98];
    },
  },
  hedge: {
    size: 1.4,
    bump: 3,
    px: (u, v) => {
      const a = noise(u, v, 26, 3);
      const b = noise(u, v, 52, 5);
      const k = 0.35 + a * 0.6 + b * 0.35;
      return [62 * k, 96 * k, 42 * k, a * 0.7 + b * 0.3, 0.95];
    },
  },
  wood: planks(8, 1.6, [198, 154, 100], 0.78),
  timber: planks(10, 1.8, [104, 66, 42], 0.7),
  steel: {
    size: 1.2,
    bump: 1.6,
    metal: 0.8,
    px: (u, v) => {
      const gx = ((u * 12) % 1) - 0.5;
      const gy = ((v * 12) % 1) - 0.5;
      const flip = (Math.floor(u * 12) + Math.floor(v * 12)) % 2 ? 1 : -1;
      const a = (gx + gy * flip) * 0.707;
      const b = (gx - gy * flip) * 0.707;
      const lug = Math.abs(a) < 0.34 && Math.abs(b) < 0.09 ? 1 : 0;
      const n = fbm(u, v, 6, 3, 41);
      return [...mix([146, 150, 154], 0.8 + n * 0.24 + lug * 0.12), lug * 0.8, 0.42 + n * 0.2];
    },
  },
  corrugated: {
    size: 1.24,
    bump: 5,
    metal: 0.25,
    px: (u, v) => {
      const f = (u * 4) % 1;
      const h = Math.min(1, Math.max(0, (Math.abs(f - 0.5) - 0.17) * 9));
      const n = fbm(u, v, 5, 4, 43);
      const rust = Math.max(0, fbm(u, v, 9, 3, 47) - 0.66) * 2.4;
      const k = 0.86 + n * 0.16 + h * 0.06;
      return [255 * k * (1 - rust * 0.3), 255 * k * (1 - rust * 0.7), 255 * k * (1 - rust), h, 0.5 + n * 0.2 + rust * 0.4];
    },
  },
  snow: {
    size: 5,
    bump: 1.6,
    px: (u, v) => {
      const n = fbm(u, v, 4, 5, 51);
      return [226 + n * 22, 233 + n * 18, 242 + n * 12, n, 0.7 + noise(u, v, 90, 4) * 0.2];
    },
  },
  rock: {
    size: 4,
    bump: 4,
    px: (u, v) => {
      const n = fbm(u, v, 4, 5, 53);
      const r = 1 - Math.abs(fbm(u, v, 6, 4, 57) * 2 - 1);
      return [...mix([128, 126, 124], 0.55 + n * 0.4 + r * 0.22), r * 0.6 + n * 0.6, 0.95];
    },
  },
};

export const SURFACE_OF: Record<MaterialTag, Surface> = {
  concrete: 'concrete',
  arch_white: 'concrete',
  charcoal: 'metal',
  slate_navy: 'concrete',
  sand: 'grass',
  glass: 'glass',
  signal_glut: 'concrete',
  floor_tile: 'concrete',
  plaster_white: 'concrete',
  plaster_beige: 'concrete',
  raw_block: 'concrete',
  asphalt: 'concrete',
  paving: 'concrete',
  grass: 'grass',
  hedge: 'grass',
  wood: 'wood',
  brick: 'concrete',
  tile: 'tile',
  tile_dark: 'tile',
  terrazzo: 'tile',
  timber: 'wood',
  steel: 'metal',
  corrugated: 'metal',
  snow: 'snow',
  rock: 'concrete',
};
/** Flat tints for the minimap and as a fallback. */
export const TINT_OF: Record<MaterialTag, number> = {
  concrete: 0x9a9995,
  arch_white: 0xe2e2dd,
  charcoal: 0x3e444b,
  slate_navy: 0x2c4260,
  sand: 0xc9b48d,
  glass: 0x9fc4d6,
  signal_glut: 0xff4b1f,
  floor_tile: 0x949594,
  plaster_white: 0xe8e6de,
  plaster_beige: 0xe4d7ba,
  raw_block: 0xb6b0a0,
  asphalt: 0x626262,
  paving: 0xaca79d,
  grass: 0x54763a,
  hedge: 0x3e602a,
  wood: 0xc69a64,
  brick: 0x944c3a,
  tile: 0xd6e2e0,
  tile_dark: 0x26525c,
  terrazzo: 0xb0aca4,
  timber: 0x68422a,
  steel: 0x92969a,
  corrugated: 0xffffff,
  snow: 0xeaf0f8,
  rock: 0x807e7c,
};

export const worldUniforms = {
  uNight: { value: 0 },
  uWet: { value: 0 },
  uTime: { value: 0 },
  uSnow: { value: 0 },
};

function bake(r: Recipe, size: number): { map: THREE.DataTexture; normal: THREE.DataTexture; rough: THREE.DataTexture } {
  const n = size * size;
  const col = new Uint8Array(n * 4);
  const h = new Float32Array(n);
  const rm = new Uint8Array(n * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const p = r.px(x / size, y / size);
      col[i * 4] = Math.min(255, Math.max(0, p[0]));
      col[i * 4 + 1] = Math.min(255, Math.max(0, p[1]));
      col[i * 4 + 2] = Math.min(255, Math.max(0, p[2]));
      col[i * 4 + 3] = 255;
      h[i] = p[3];
      rm[i * 4 + 1] = Math.min(255, Math.max(0, p[4] * 255));
      rm[i * 4 + 3] = 255;
    }
  }
  const nm = new Uint8Array(n * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)]) * r.bump;
      const dy = (h[((y + 1) % size) * size + x] - h[((y + size - 1) % size) * size + x]) * r.bump;
      const inv = 1 / Math.hypot(dx, dy, 1);
      nm[i * 4] = (-dx * inv * 0.5 + 0.5) * 255;
      nm[i * 4 + 1] = (-dy * inv * 0.5 + 0.5) * 255;
      nm[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
      nm[i * 4 + 3] = 255;
    }
  }
  const tex = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => {
    const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(col, true), normal: tex(nm, false), rough: tex(rm, false) };
}

/** Large-scale colour drift and wet or snowy ground, so repeats do not show. */
function weather(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);'
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWPos; varying vec3 vWNrm; uniform float uWet;
float vh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vh(i),vh(i+vec2(1,0)),f.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),f.x),f.y); }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
vec2 mp = abs(vWNrm.y) > .5 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y);
float macro = vn(mp * .17) * .6 + vn(mp * .61 + 7.) * .4;
diffuseColor.rgb *= .86 + macro * .26;
float up = clamp(vWNrm.y, 0., 1.);
float puddle = uWet * up * smoothstep(.46, .66, vn(vWPos.xz * .33) * .7 + vn(vWPos.xz * 1.1) * .3);
diffuseColor.rgb *= 1. - uWet * .28 - puddle * .22;`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, roughnessFactor * .62, uWet);
roughnessFactor = mix(roughnessFactor, .06, puddle);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
normal = normalize(mix(normal, nonPerturbedNormal, puddle * .9));`
      );
  };
}

const cache = new Map<MaterialTag, THREE.MeshStandardMaterial>();

export function tileSize(tag: MaterialTag): number {
  return tag === 'signal_glut' || tag === 'glass' ? 2 : RECIPES[tag].size;
}

export function surfaceMaterial(tag: Exclude<MaterialTag, 'signal_glut' | 'glass'>, hiRes = true): THREE.MeshStandardMaterial {
  let m = cache.get(tag);
  if (m) return m;
  const r = RECIPES[tag];
  const t = bake(r, hiRes ? 512 : 256);
  m = new THREE.MeshStandardMaterial({
    map: t.map,
    normalMap: t.normal,
    roughnessMap: t.rough,
    roughness: 1,
    metalness: r.metal ?? 0,
    vertexColors: true,
  });
  weather(m);
  cache.set(tag, m);
  return m;
}

let glass: THREE.MeshStandardMaterial | null = null;
export function glassMaterial(): THREE.MeshStandardMaterial {
  glass ??= new THREE.MeshStandardMaterial({
    color: 0xcfe6ee,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    envMapIntensity: 1.8,
  });
  return glass;
}

/** One material for everything that is painted: colour, roughness, metal and glow come per vertex. */
export function paintMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surf;\nvarying vec4 vSurf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSurf;\nuniform float uNight;\nuniform float uWet;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSurf.x, vSurf.x * .6, uWet);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vSurf.z + uNight * vSurf.w);');
  };
  m.customProgramCacheKey = () => 'paint';
  return m;
}
let worldPaint: THREE.MeshStandardMaterial | null = null;
export const sharedPaint = (): THREE.MeshStandardMaterial => (worldPaint ??= paintMaterial());
