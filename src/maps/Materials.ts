import * as THREE from 'three';
import type { Surface } from '../core/types';
import type { MaterialTag } from './MapTypes';

/** Written by a recipe for each texel: brightness or colour, height and roughness, all 0 to 1. */
interface Px {
  r: number;
  g: number;
  b: number;
  h: number;
  rough: number;
}
interface Recipe {
  /** Metres covered by one repeat. */
  size: number;
  bump: number;
  metal?: number;
  px: (u: number, v: number, o: Px) => void;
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
  const xa = (x0 % f) + seed * 17;
  const xb = ((x0 + 1) % f) + seed * 17;
  const ya = (y0 % f) + seed * 31;
  const yb = ((y0 + 1) % f) + seed * 31;
  const a = hash(xa, ya) + (hash(xb, ya) - hash(xa, ya)) * fx;
  const b = hash(xa, yb) + (hash(xb, yb) - hash(xa, yb)) * fx;
  return a + (b - a) * fy;
}
/** 0 on a joint, 1 inside the panel. */
function joint(t: number, n: number, w: number): number {
  const f = (t * n) % 1;
  const d = Math.min(f, 1 - f) / n;
  return d >= w ? 1 : d / w;
}
/** Round holes of the formwork, four in each cast panel: 0 in the hole, 1 on the face. */
function anchor(u: number, v: number, n: number, r: number): number {
  const x = Math.abs(((u * n * 2) % 1) - 0.5) / (n * 2);
  const y = Math.abs(((v * n * 2) % 1) - 0.5) / (n * 2);
  const d = Math.hypot(x, y) / r;
  return d >= 1 ? 1 : d < 0.72 ? 0.15 : 0.15 + ((d - 0.72) / 0.28) * 0.85;
}
/** Tiny air bubbles in cast concrete. */
const pores = (u: number, v: number, f: number, seed: number): number => (noise(u, v, f, seed) > 0.93 ? 0.55 : 1);
const grey = (o: Px, k: number, h: number, rough: number) => {
  o.r = o.g = o.b = k;
  o.h = h;
  o.rough = rough;
};

/** Courses of stone or tile. Colours are only needed when the joint differs from the face. */
function courses(
  cols: number,
  rows: number,
  size: number,
  c: number[],
  grout: number[],
  w: number,
  vary: number,
  rough: number,
  offset: number
): Recipe {
  return {
    size,
    bump: 1.2,
    px: (u, v, o) => {
      const row = Math.floor(v * rows);
      const uu = (u + (row % 2) * (offset / cols)) % 1;
      const j = Math.min(joint(uu, cols, w), joint(v, rows, w));
      const k = 1 - vary / 2 + hash(Math.floor(uu * cols) + 3, row + 9) * vary;
      const t = j < 0.7 ? 0 : 1;
      o.r = t ? c[0] * k : grout[0];
      o.g = t ? c[1] * k : grout[1];
      o.b = t ? c[2] * k : grout[2];
      o.h = t ? 0.7 + 0.3 * j : 0.2;
      o.rough = t ? rough : 0.9;
    },
  };
}

type Sheet =
  | 'panel'
  | 'slab'
  | 'plaster'
  | 'stone'
  | 'brick'
  | 'ashlar'
  | 'tile'
  | 'terrazzo'
  | 'asphalt'
  | 'turf'
  | 'leaf'
  | 'ply'
  | 'boards'
  | 'tread'
  | 'ribs'
  | 'snow';

/** Calm, nearly white sheets. The colour comes from the tint, so many surfaces share one texture and one draw call. */
const SHEETS: Record<Sheet, Recipe> = {
  panel: {
    size: 4,
    bump: 0.7,
    px: (u, v, o) => {
      const j = Math.min(joint(u, 2, 0.0014), joint(v, 2, 0.0014));
      const tone = 0.965 + hash(Math.floor(u * 2) + 5, Math.floor(v * 2) + 2) * 0.035;
      const a = anchor(u, v, 2, 0.0062);
      const p = pores(u, v, 170, 6);
      const cloud = noise(u, v, 5, 11) * 0.6 + noise(u, v, 13, 4) * 0.4;
      grey(
        o,
        tone * (0.6 + 0.4 * j) * (0.8 + 0.2 * a) * (0.965 + cloud * 0.035) * (0.95 + 0.05 * p),
        j * 0.6 * (0.5 + 0.5 * a) + noise(u, v, 128, 2) * 0.035 + p * 0.03,
        0.44 + cloud * 0.16
      );
    },
  },
  slab: {
    size: 6,
    bump: 0.7,
    px: (u, v, o) => {
      const j = Math.min(joint(u, 2, 0.0014), joint(v, 2, 0.0014));
      const tone = 0.935 + hash(Math.floor(u * 2) + 1, Math.floor(v * 2) + 7) * 0.045 + noise(u, v, 5, 13) * 0.02;
      // Fine aggregate, and long polished traces where people walk
      const s = noise(u, v, 200, 8);
      const chip = s > 0.86 ? 0.955 : s < 0.12 ? 1.03 : 1;
      const walked = noise(u, v, 7, 4) * 0.6 + noise(u * 0.5, v, 24, 3) * 0.4;
      grey(o, tone * (0.6 + 0.4 * j) * chip * (0.98 + walked * 0.02), j * 0.6 + noise(u, v, 128, 7) * 0.07, 0.5 + walked * 0.34);
    },
  },
  plaster: {
    size: 3,
    bump: 0.8,
    px: (u, v, o) => {
      const g = noise(u, v, 128, 5);
      // Trowel strokes
      const t = noise(u * 0.5 + noise(u, v, 6, 2) * 0.06, v, 34, 7);
      grey(o, 0.955 + noise(u, v, 4, 9) * 0.025 + g * 0.012 + t * 0.01, g * 0.16 + noise(u, v, 60, 3) * 0.08 + t * 0.12, 0.8 + t * 0.12);
    },
  },
  stone: {
    size: 4,
    bump: 1.5,
    px: (u, v, o) => {
      const n = noise(u, v, 5, 1) * 0.6 + noise(u, v, 13, 2) * 0.4;
      grey(o, 0.9 + n * 0.1, n * 0.9 + noise(u, v, 64, 4) * 0.1, 0.9);
    },
  },
  brick: courses(8, 16, 2, [0.71, 0.33, 0.235], [0.8, 0.72, 0.64], 0.0032, 0.14, 0.86, 0.5),
  /** Cut stone in courses of half a metre: fine joints, every stone a shade of its own. */
  ashlar: {
    size: 4,
    bump: 0.9,
    px: (u, v, o) => {
      const row = Math.floor(v * 8);
      const uu = (u + (row % 2) * 0.125 + hash(row, 5) * 0.05) % 1;
      const j = Math.min(joint(uu, 4, 0.0022), joint(v, 8, 0.0022));
      const cloud = noise(u, v, 7, 3) * 0.6 + noise(u, v, 26, 9) * 0.4;
      const tone = 0.93 + hash(Math.floor(uu * 4) + 3, row + 9) * 0.055;
      const grain = noise(u, v, 128, 6);
      grey(o, tone * (0.78 + 0.22 * j) * (0.975 + cloud * 0.025), j * 0.6 + cloud * 0.2 + grain * 0.07, 0.7 + cloud * 0.16);
    },
  },
  tile: courses(4, 8, 1.6, [1, 1, 1], [0.78, 0.8, 0.8], 0.0022, 0.03, 0.16, 0.5),
  terrazzo: {
    size: 3,
    bump: 0.35,
    px: (u, v, o) => {
      const j = Math.min(joint(u, 2, 0.0014), joint(v, 2, 0.0014));
      const a = noise(u, v, 100, 4);
      const chip = a > 0.8 ? 1 : a < 0.16 ? 0.86 : 0.96;
      grey(o, chip * (0.7 + 0.3 * j), j * 0.5, 0.26 + noise(u, v, 6, 3) * 0.08);
    },
  },
  asphalt: {
    size: 4,
    bump: 0.9,
    px: (u, v, o) => {
      const g = noise(u, v, 128, 1);
      const s = noise(u, v, 210, 5);
      const stone = s > 0.8 ? 1.12 : 1;
      // Thin cracks, sealed with tar
      const w = noise(u, v, 5, 21) + noise(u, v, 17, 12) * 0.22;
      const crack = Math.abs(w - 0.62) < 0.0035 ? 0.62 : 1;
      grey(
        o,
        (0.86 + g * 0.08 + noise(u, v, 4, 15) * 0.05) * stone * crack,
        g * 0.5 * crack + (s > 0.8 ? 0.2 : 0),
        crack < 1 ? 0.5 : 0.86 - (s > 0.8 ? 0.2 : 0)
      );
    },
  },
  turf: {
    size: 8,
    bump: 1,
    px: (u, v, o) => {
      // Mown in lanes, like a pitch
      const b = noise(u, v, 128, 5) * 0.6 + noise(u, v, 90, 6) * 0.4;
      grey(o, (u < 0.5 ? 0.86 : 0.93) - 0.1 + b * 0.16, b, 0.95);
    },
  },
  leaf: {
    size: 1.4,
    bump: 2.4,
    px: (u, v, o) => {
      const a = noise(u, v, 26, 3) * 0.65 + noise(u, v, 52, 5) * 0.35;
      grey(o, 0.62 + a * 0.38, a, 0.92);
    },
  },
  ply: {
    size: 2.4,
    bump: 0.5,
    px: (u, v, o) => {
      const j = Math.min(joint(u, 2, 0.0018), joint(v, 1, 0.0018));
      const grain = noise(u * 0.25, v, 64, 4);
      grey(o, (0.93 + grain * 0.07) * (0.7 + 0.3 * j), j * 0.5 + grain * 0.06, 0.62);
    },
  },
  boards: {
    size: 1.6,
    bump: 0.9,
    px: (u, v, o) => {
      const j = joint(v, 8, 0.004);
      const row = Math.floor(v * 8);
      grey(o, (0.86 + hash(row, 7) * 0.1 + noise(u * 0.25, v, 96, 4) * 0.05) * (0.55 + 0.45 * j), j * 0.7, 0.66);
    },
  },
  tread: {
    size: 1.2,
    bump: 1.1,
    metal: 0.35,
    px: (u, v, o) => {
      const f = Math.abs(((v * 24) % 1) - 0.5) * 2;
      const rib = smooth(Math.min(1, Math.max(0, f * 2 - 0.5)));
      grey(o, 0.88 + rib * 0.12, rib * 0.7, 0.46);
    },
  },
  ribs: {
    size: 1.24,
    bump: 5,
    px: (u, _v, o) => {
      const f = (u * 4) % 1;
      const h = Math.min(1, Math.max(0, (Math.abs(f - 0.5) - 0.17) * 9));
      grey(o, 0.95 + h * 0.05, h, 0.46);
    },
  },
  snow: {
    size: 6,
    bump: 1.6,
    px: (u, v, o) => {
      const n = noise(u, v, 4, 1) * 0.7 + noise(u, v, 9, 2) * 0.3;
      grey(o, 0.96 + n * 0.04, n + noise(u, v, 110, 4) * 0.05, 0.72);
    },
  },
};

/** Which sheet a surface uses, its colour, and its own scale if it differs from the sheet. */
const LOOK: Record<Exclude<MaterialTag, 'signal_glut' | 'glass'>, { sheet: Sheet; tint: number; size?: number }> = {
  arch_white: { sheet: 'panel', tint: 0xf4f3f0 },
  charcoal: { sheet: 'panel', tint: 0x3a444f },
  slate_navy: { sheet: 'panel', tint: 0x234a86 },
  floor_tile: { sheet: 'slab', tint: 0xcccdcd },
  concrete: { sheet: 'slab', tint: 0xc8c9c8, size: 4.8 },
  paving: { sheet: 'slab', tint: 0xdddbd5, size: 2 },
  plaster_white: { sheet: 'plaster', tint: 0xf4f3ee },
  plaster_beige: { sheet: 'plaster', tint: 0xf6e7c6 },
  raw_block: { sheet: 'plaster', tint: 0xcbcac8 },
  sand: { sheet: 'plaster', tint: 0xecd9ae },
  brick: { sheet: 'brick', tint: 0xffffff },
  tile: { sheet: 'tile', tint: 0xf3f7f5 },
  tile_dark: { sheet: 'tile', tint: 0x127a58 },
  terrazzo: { sheet: 'terrazzo', tint: 0xd0d1ce },
  asphalt: { sheet: 'asphalt', tint: 0x7f8387 },
  grass: { sheet: 'turf', tint: 0x86b052 },
  hedge: { sheet: 'leaf', tint: 0x5f9140 },
  wood: { sheet: 'ply', tint: 0xe9d0a6 },
  timber: { sheet: 'boards', tint: 0xc79a6c },
  steel: { sheet: 'tread', tint: 0xbac3c9 },
  corrugated: { sheet: 'ribs', tint: 0xffffff },
  snow: { sheet: 'snow', tint: 0xf4f7fc },
  rock: { sheet: 'stone', tint: 0xa9b0bb },
  ashlar: { sheet: 'ashlar', tint: 0xf7f0e6 },
};
type SheetTag = keyof typeof LOOK;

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
  ashlar: 'concrete',
};

/** 1 while somebody looks through a thermal sight: bodies are written as magenta light, the last pass colours them. */
export const heat = { uHeat: { value: 0 } };
export const worldUniforms = { uNight: { value: 0 }, uWet: { value: 0 }, uTime: { value: 0 } };

/** Colour with roughness in the alpha channel, and a normal map. */
function bake(r: Recipe, size: number): { map: THREE.DataTexture; normal: THREE.DataTexture } {
  const n = size * size;
  const col = new Uint8Array(n * 4);
  const h = new Float32Array(n);
  const o: Px = { r: 0, g: 0, b: 0, h: 0, rough: 0 };
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      r.px(x / size, y / size, o);
      col[i * 4] = Math.min(255, o.r * 255);
      col[i * 4 + 1] = Math.min(255, o.g * 255);
      col[i * 4 + 2] = Math.min(255, o.b * 255);
      col[i * 4 + 3] = Math.min(255, o.rough * 255);
      h[i] = o.h;
    }
  }
  const nm = new Uint8Array(n * 4);
  for (let y = 0, i = 0; y < size; y++) {
    const up = ((y + 1) % size) * size;
    const dn = ((y + size - 1) % size) * size;
    for (let x = 0; x < size; x++, i++) {
      const dx = (h[y * size + ((x + 1) % size)] - h[y * size + ((x + size - 1) % size)]) * r.bump;
      const dy = (h[up + x] - h[dn + x]) * r.bump;
      const inv = 0.5 / Math.sqrt(dx * dx + dy * dy + 1);
      nm[i * 4] = (0.5 - dx * inv) * 255;
      nm[i * 4 + 1] = (0.5 - dy * inv) * 255;
      nm[i * 4 + 2] = (0.5 + inv) * 255;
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
  return { map: tex(col, true), normal: tex(nm, false) };
}

/** Reads roughness from the colour texture and adds puddles where it rains. */
function finish(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying float vUp;')
      .replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.)).xyz;\nvUp = normalize(mat3(modelMatrix) * objectNormal).y;'
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWPos; varying float vUp; uniform float uWet; uniform float uNight;
float vh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(vh(i),vh(i+vec2(1,0)),f.x),mix(vh(i+vec2(0,1)),vh(i+vec2(1,1)),f.x),f.y); }`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float rough0 = diffuseColor.a, puddle = 0.;
diffuseColor.a = 1.;
// Slow changes across whole walls and squares hide the repeat, rain leaves faint runs on walls
vec2 wide = vUp > .5 ? vWPos.xz : vec2(vWPos.x + vWPos.z, vWPos.y);
float slow = vn(wide * .19);
diffuseColor.rgb *= .945 + slow * .075;
rough0 += (slow - .5) * .12;
if (abs(vUp) < .3) diffuseColor.rgb *= 1. - .05 * smoothstep(.55, .95, vn(vec2(wide.x * 4.5, wide.y * .22)));
if (uWet > 0.) {
  puddle = uWet * clamp(vUp, 0., 1.) * smoothstep(.46, .66, vn(vWPos.xz * .33) * .7 + vn(vWPos.xz * 1.1) * .3);
  diffuseColor.rgb *= 1. - uWet * .2 - puddle * .2;
  rough0 = mix(rough0 * (1. - uWet * .36), .06, puddle);
}`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough0;')
      // Loud colours stay loud after dark, white and grey do not change
      .replace(
        '#include <emissivemap_fragment>',
        `if (uNight > 0.) {
  float loud = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  totalEmissiveRadiance += diffuseColor.rgb * uNight * smoothstep(.35, .8, loud) * .3;
}`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (puddle > 0.) normal = normalize(mix(normal, nonPerturbedNormal, puddle * .9));`
      );
  };
  mat.customProgramCacheKey = () => 'sheet';
}

/** Sheets that cover most of what one sees close up. */
const FINE = new Set<Sheet>(['panel', 'slab', 'plaster', 'asphalt', 'brick', 'ashlar']);
const cache = new Map<Sheet, THREE.MeshStandardMaterial>();

export function tileSize(tag: MaterialTag): number {
  if (tag === 'signal_glut' || tag === 'glass') return 2;
  return LOOK[tag].size ?? SHEETS[LOOK[tag].sheet].size;
}
/** Surfaces with the same sheet end up in one mesh. */
export const sheetOf = (tag: MaterialTag): string => (tag === 'signal_glut' || tag === 'glass' ? tag : LOOK[tag].sheet);
/** Colour that belongs into the vertices of a surface. */
export const surfaceTint = (tag: MaterialTag): number => (tag === 'signal_glut' || tag === 'glass' ? 0xffffff : LOOK[tag].tint);

export function surfaceMaterial(tag: SheetTag, hiRes = true): THREE.MeshStandardMaterial {
  const { sheet } = LOOK[tag];
  let m = cache.get(sheet);
  if (m) return m;
  const r = SHEETS[sheet];
  const t = bake(r, !hiRes ? 256 : FINE.has(sheet) ? 1024 : 512);
  m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughness: 1, metalness: r.metal ?? 0, vertexColors: true });
  finish(m);
  cache.set(sheet, m);
  return m;
}

let glass: THREE.MeshStandardMaterial | null = null;
export function glassMaterial(): THREE.MeshStandardMaterial {
  glass ??= new THREE.MeshStandardMaterial({
    color: 0xb9e2f2,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.24,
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
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vSurf.z + uNight * max(0., vSurf.w));');
  };
  m.customProgramCacheKey = () => 'paint';
  return m;
}
let worldPaint: THREE.MeshStandardMaterial | null = null;
export const sharedPaint = (): THREE.MeshStandardMaterial => (worldPaint ??= paintMaterial());
