import * as THREE from 'three';
import { lifeOf, STUDIO } from './guns/forge';
import { paintSeries, SERIES, type SeriesSkin } from './GunSkins';
import { LIVE, NOISE, type Life } from './SkinLife';

/** Swatch colours for the menu; the finish itself is painted below, in the same order. The series of the guns follows. */
export const KNIFE_SKINS: { stops: string[]; series?: SeriesSkin }[] = [
  { stops: ['#ffd27a', '#ff8a4a', '#e0455e', '#7a2f8f', '#26245c'] },
  { stops: ['#04211f', '#0e8f7a', '#7df0c8', '#0b5f7a', '#04211f'] },
  { stops: ['#16080a', '#5c0f12', '#ff5a24', '#5c0f12', '#16080a'] },
  { stops: ['#ffc23a', '#5a3208', '#f0a01e', '#5a3208', '#ffc23a'] },
  { stops: ['#15171c', '#d3202c', '#15171c', '#d3202c'] },
  { stops: ['#10141a', '#2c3644', '#161b22'] },
  { stops: ['#1b4fd0', '#19b0a0', '#f2a62a', '#e0482c', '#1b4fd0'] },
  { stops: ['#50555b', '#c3c8cc', '#5b6066', '#b4babf'] },
  { stops: ['#23272b', '#23272b', '#d3d8dc', '#d3d8dc'] },
  ...SERIES.map((q) => ({ stops: q.colors, series: q })),
];

/** The finish without paint. */
const VANILLA = 8;

type RGB = [number, number, number];
type V3 = [number, number, number];
const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function ramp(stops: RGB[], t: number): RGB {
  const p = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(p);
  return mix(stops[i], stops[i + 1], step(0, 1, p - i));
}
const hash = (x: number, y: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = step(0, 1, x - xi);
  const v = step(0, 1, y - yi);
  const a = hash(xi, yi);
  const c = hash(xi, yi + 1);
  return a + (hash(xi + 1, yi) - a) * u + (c - a + (hash(xi + 1, yi + 1) - c - hash(xi + 1, yi) + a) * u) * v;
}
function cloud(x: number, y: number, octaves = 4): number {
  let s = 0;
  let k = 0.5;
  for (let i = 0; i < octaves; i++) {
    s += noise(x, y) * k;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
    k *= 0.5;
  }
  return s / (1 - Math.pow(0.5, octaves));
}
/** Distance to the seam between two shards, and a number for the shard. */
function shards(x: number, y: number): [seam: number, id: number] {
  let [a, b, id] = [9, 9, 0];
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const [u, v] = [Math.floor(x) + i, Math.floor(y) + j];
      const d = Math.hypot(u + 0.15 + hash(u, v) * 0.7 - x, v + 0.15 + hash(u + 40, v) * 0.7 - y);
      if (d < a) [b, a, id] = [a, d, hash(u + 7, v + 90)];
      else if (d < b) b = d;
    }
  return [b - a, id];
}

/** Colour at u (handle to tip) and v (back to edge). */
type Painter = (u: number, v: number, kind: number) => RGB;
/** The bevel begins here on each knife, the steel before it is not ground. */
export const PLUNGE = [0.15, 0.13, 0.27];
/** And here the false edge along the back. */
export const SWEDGE = [0.12, 0.24, 0.6];
const dusk = KNIFE_SKINS[0].stops.map(hex);
const glass = ['#1b4fd0', '#19b0a0', '#f2a62a', '#e0482c', '#123a8f', '#0f7f86'].map(hex);
/** Taut threads across the blade: where each starts on the back, how far it leans, how thick it is. */
const THREADS = Array.from({ length: 26 }, (_, i): V3 => [hash(i, 5) * 1.3 - 0.15, (hash(i, 6) - 0.5) * 0.9, 0.0016 + hash(i, 7) * 0.003]);
const PAINT: { at: Painter; rough: number; metal: number; coat: number; edge: boolean; bump?: boolean }[] = [
  {
    // Layers of haze at dusk, a hairline of light on each
    at: (u, v) => {
      const t = (u * 1.04 + (v - 0.5) * 0.26 + (cloud(u * 2.4, v * 1.4) - 0.5) * 0.16) * 11;
      const e = t - Math.floor(t);
      const c = ramp(dusk, (Math.floor(t) + 0.35 + e * 0.4) / 11);
      return mix(mix(c, [0, 0, 0], step(0.6, 1, e) * 0.22), hex('#ffe9c4'), step(0.09, 0.02, e) * 0.6);
    },
    rough: 0.2,
    metal: 0.8,
    coat: 0.7,
    edge: true,
  },
  {
    // Water that runs along the blade
    at: (u, v) => {
      const n = v * 2.6 + cloud(u * 2.6, v * 1.3 + 3, 3) * 5.4;
      const e = Math.abs(((n * 2.4) % 1) - 0.5) * 2;
      const c = mix(hex('#04211f'), mix(hex('#0b5f7a'), hex('#12a586'), cloud(u * 4 + 9, v * 2)), step(0.1, 0.9, e));
      return mix(c, hex('#a6ffe0'), step(0.93, 1, e) * 0.75);
    },
    rough: 0.14,
    metal: 0.75,
    coat: 1,
    edge: true,
  },
  {
    // Cooled crust, still hot in the cracks
    at: (u, v) => {
      const [d] = shards(u * 13 + cloud(u * 9, v * 4) * 0.9, v * 3.1);
      const crust = mix(hex('#16080a'), hex('#4a1014'), cloud(u * 22, v * 7));
      const hot = step(0.2, 0.02, d);
      return mix(mix(crust, hex('#c4200f'), hot), hex('#ffb347'), step(0.07, 0, d) * step(0.35, 0.65, cloud(u * 5 + 4, v * 2)));
    },
    rough: 0.3,
    metal: 0.45,
    coat: 0.6,
    edge: true,
  },
  {
    // Honeycomb in amber, some cells are full
    at: (u, v) => {
      const [x, y] = [u * 24, v * 6];
      const row = Math.round(y / 0.866);
      let [a, b, id] = [9, 9, 0];
      for (let j = row - 1; j <= row + 1; j++) {
        const o = j & 1 ? 0.5 : 0;
        for (const i of [Math.floor(x - o), Math.floor(x - o) + 1]) {
          const d = Math.hypot(i + o - x, j * 0.866 - y);
          if (d < a) [b, a, id] = [a, d, hash(i, j)];
          else if (d < b) b = d;
        }
      }
      const fill = mix(hex('#f0a01e'), hex('#ffd76a'), step(0.5, 0, a) * 0.8);
      return mix(id > 0.3 ? fill : hex('#7a4408'), hex('#3a1f05'), step(0.17, 0.09, b - a));
    },
    rough: 0.18,
    metal: 0.6,
    coat: 1,
    edge: true,
  },
  {
    // One red thread, drawn tight again and again
    at: (u, v) => {
      let c = mix(hex('#101216'), hex('#262a31'), cloud(u * 16, v * 4));
      for (const [x, lean, w] of THREADS) {
        const d = Math.abs(u - x - lean * v) / Math.hypot(1, lean * 0.25);
        c = mix(c, [0, 0, 0], step(w * 3, w, d) * 0.6);
        c = mix(c, mix(hex('#8c1018'), hex('#ff3a40'), step(w, 0, d)), step(w, w * 0.6, d));
      }
      return c;
    },
    rough: 0.3,
    metal: 0.5,
    coat: 0.5,
    edge: true,
  },
  {
    at: (u, v) => {
      const c = mix(hex('#141b25'), hex('#3a4a60'), step(0.35, 0.75, cloud(u * 9, v * 3, 5)));
      return mix(c, hex('#5a6675'), step(0.72, 0.8, noise(u * 90, v * 14)) * step(0.1, 0, v) * 0.7);
    },
    rough: 0.3,
    metal: 0.8,
    coat: 0.25,
    edge: true,
  },
  {
    // Shards of coloured glass, set in lead
    at: (u, v) => {
      const [d, id] = shards(u * 7.5 + 3, v * 2.2);
      const c = glass[Math.floor(id * glass.length)];
      return mix(mix(c, [1, 1, 1], step(0.1, 0.5, d) * 0.16), hex('#0d1016'), step(0.07, 0.03, d));
    },
    rough: 0.14,
    metal: 0.6,
    coat: 1,
    edge: true,
  },
  {
    at: (u, v) => {
      const w = cloud(u * 4, v * 1.2) * 3 + v * 2.4 + u * 1.5;
      return mix(hex('#3f444a'), hex('#cfd4d8'), step(0.3, 0.7, 0.5 + 0.5 * Math.sin(w * 11)));
    },
    rough: 0.3,
    metal: 0.95,
    coat: 0,
    edge: false,
    bump: true,
  },
  {
    // Bare steel: blackened flat, ground bevel and false edge
    at: (u, v, kind) => {
      const flat = mix(hex('#30363c'), hex('#474e55'), cloud(u * 12, v * 5));
      const ground = mix(hex('#a9b1b8'), hex('#eef2f4'), 0.35 + 0.5 * cloud(u * 26, v * 2.2 + 8, 3));
      const cut = step(PLUNGE[kind] + 0.004, PLUNGE[kind] + 0.012, u + (v - 0.7) * 0.03);
      const back = step(SWEDGE[kind], SWEDGE[kind] + 0.05, u + v * 0.12) * step(0.164, 0.156, v);
      return mix(mix(flat, ground, step(GRIND - 0.004, GRIND + 0.004, v) * cut), hex('#a19e98'), back * 0.9);
    },
    rough: 0.27,
    metal: 0.85,
    coat: 0,
    edge: false,
  },
];

/** What a series skin needs in the shader of the blades. The relief brings along where the skin lives. */
const LIVELY = /* glsl */ `#include <color_fragment>
float kRough = 0., kMetal = 0.;
vec2 kSlope = vec2(0.);
#if defined(USE_BUMPMAP) && defined(USE_MAP)
if (uLife > .5) {
  vec2 lv = texture2D(bumpMap, vBumpMapUv).gb;
  vec3 vn = normalize(vNormal), vv = normalize(vViewPosition);
  skinLife(vMapUv.x, vec2(vMapUv.x * 190., vMapUv.y * 42.), lv.x, lv.y, vec3((vv - vn * dot(vv, vn)).xy, abs(dot(vv, vn))), diffuseColor.rgb, kRough, kMetal, kSlope);
}
#endif`;
/** Lights that travel with the camera, so that a turning blade flashes. */
export function studio(m: THREE.Material, kind: Life = 'none', glow = '#000000'): void {
  const own = lifeOf(kind, glow);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own);
    s.fragmentShader = s.fragmentShader
      .replace('#include <bumpmap_pars_fragment>', `#include <bumpmap_pars_fragment>\n${NOISE}\n${LIVE}`)
      .replace('#include <color_fragment>', LIVELY)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = max(metalnessFactor, kMetal * .9);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + vec3(kSlope, 0.) * .5);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += skinGlow;')
      .replace('#include <aomap_fragment>', STUDIO);
  };
  m.customProgramCacheKey = () => 'studio';
}

/** Where the bevel starts, from the back (0) to the edge (1). Every blade is ground at the same height. */
export const GRIND = 0.44;
/** Milled groove above the bevel, only the butterfly has one: 0 outside to 1 in the middle. */
function groove(u: number, v: number, kind: number): number {
  if (kind !== 2) return 0;
  const du = Math.max(0, Math.abs(u - 0.47) - 0.17) * 4.6;
  return 1 - step(0.5, 1, Math.hypot(du, v - 0.395) / 0.034);
}
/** Where the sign of the maker sits: three speed marks in a ring. */
const SIGN: [number, number][] = [
  [0.21, 0.29],
  [0.2, 0.3],
  [0.29, 0.25],
];
function mark(u: number, v: number, kind: number): number {
  const x = (u - SIGN[kind][0]) * (kind === 2 ? 5.4 : 4.6);
  const y = (v - SIGN[kind][1]) * 0.8;
  const r = Math.hypot(x, y);
  if (r > 0.1) return 0;
  const ring = step(0.013, 0.008, Math.abs(r - 0.085));
  const k = x + Math.abs(y) * 0.5 - 0.012;
  const bars = r < 0.062 ? step(0.012, 0.007, Math.abs(((k + 0.2) % 0.036) - 0.018)) : 0;
  return Math.max(ring, bars);
}
const reliefs = new Map<number, THREE.CanvasTexture>();
/** Height of the steel, the same under every finish: groove, sign, grinding lines and small nicks. */
function reliefMap(kind: number): THREE.CanvasTexture {
  const old = reliefs.get(kind);
  if (old) return old;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 224;
  const g = c.getContext('2d')!;
  const img = g.createImageData(c.width, c.height);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++) {
      const u = x / (c.width - 1);
      const v = y / (c.height - 1);
      const lines = v < GRIND ? noise(x * 0.04, y * 0.8) : noise(x * 1.9 + y * 0.5, y * 0.03 + 60);
      let h =
        0.72 -
        groove(u, v, kind) * 0.42 -
        mark(u, v, kind) * 0.16 +
        (lines - 0.5) * 0.03 -
        step(0.93, 0.98, noise(u * 70, v * 16 + 9)) * 0.03;
      // The claw is ground by hand, one shallow facet beside the other
      if (kind === 0 && v > GRIND) h += (0.5 + 0.5 * Math.sin(u * 105 + v * 3.2)) * 0.012;
      img.data.set([h * 255, h * 255, h * 255, 255], (y * c.width + x) * 4);
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  reliefs.set(kind, t);
  return t;
}

/** The series is painted for the guns, 190 mm of it fit on a blade. */
function seriesSheets(q: SeriesSkin, kind: number, W: number, H: number): [color: ImageData, relief: THREE.CanvasTexture] {
  const [w, h] = [190, (190 * H) / W];
  const [c, m, l] = [0, 1, 2].map(() => {
    const k = document.createElement('canvas');
    k.width = W;
    k.height = H;
    const g = k.getContext('2d', { willReadFrequently: true })!;
    g.scale(W / w, H / h);
    return g;
  });
  paintSeries(q.id, { w, h, x: w * 0.36, y: h * 0.42 }, 7 + kind, [c, m, l]);
  const [matter, lives] = [m, l].map((g) => g.getImageData(0, 0, W, H).data);
  const steel = (reliefMap(kind).image as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, W, H);
  for (let i = 0; i < steel.data.length; i += 4) {
    steel.data[i] += (matter[i + 2] - 128) * 0.14;
    steel.data[i + 1] = lives[i + 1];
    steel.data[i + 2] = lives[i + 2];
  }
  const k = document.createElement('canvas');
  k.width = W;
  k.height = H;
  k.getContext('2d')!.putImageData(steel, 0, 0);
  const relief = new THREE.CanvasTexture(k);
  relief.anisotropy = 8;
  return [c.getImageData(0, 0, W, H), relief];
}

const SERIES_BASE = { rough: 0.2, metal: 0.55, coat: 1, edge: true, bump: false };
/** Paints a finish and wraps it into a lacquered metal. */
export function paintFinish(i: number, kind: number): THREE.Material {
  const W = 1024;
  const H = 224;
  const { series } = KNIFE_SKINS[i];
  const [sheet, relief] = series ? seriesSheets(series, kind, W, H) : [null, reliefMap(kind)];
  const { at, rough, metal, coat, edge, bump } = series ? { ...SERIES_BASE, at: null } : { bump: false, ...PAINT[i] };
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(W, H);
  const bare = hex('#d5dade');
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      const v = y / (H - 1);
      const from = (y * W + x) * 4;
      let c = at ? at(u, v, kind) : ([0, 1, 2].map((k) => sheet!.data[from + k] / 255) as RGB);
      // Polished lengthwise, so the streaks run along the blade
      const flat = v < GRIND;
      let grain = 0.92 + 0.16 * (flat ? noise(x * 0.05, y * 0.8 + 40) : noise(x * 1.6 + y * 0.45, y * 0.04));
      // The bevel looks away from the light a little, the line between both catches it
      grain *= flat ? 1.04 - 0.1 * step(0.16, 0, v) : 0.86 + 0.16 * step(GRIND, 0.9, v);
      const ridge = 1 - step(0.004, 0.016, Math.abs(v - GRIND));
      const g0 = groove(u, v, kind);
      const lip = Math.max(0, groove(u, v + 0.02, kind) - g0) - Math.max(0, groove(u, v - 0.02, kind) - g0);
      c = mix(c, [1, 1, 1], ridge * 0.24 + Math.max(0, -lip) * 0.35);
      c = mix(c, [0, 0, 0], g0 * 0.22 + Math.max(0, lip) * 0.4);
      // Light on the bare black steel, dark on paint
      c = mix(c, i === VANILLA ? [0.86, 0.88, 0.9] : [0, 0, 0], mark(u, v, kind) * (i === VANILLA ? 0.9 : 0.4));
      if (edge) {
        // Paint is gone where the steel was sharpened, and in small patches along the back and at the tip
        const rub = noise(u * 34, v * 9 + 77) * 0.6 + noise(u * 110, v * 30) * 0.4;
        const worn = Math.max(
          step(0.925, 0.94, v),
          step(0.93, 1, rub + step(0.05, 0, v) * 0.3 + step(0.93, 1, u) * 0.35 + step(0.86, 0.93, v) * 0.2)
        );
        c = mix(c, bare, worn * 0.92);
      }
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) img.data[o + k] = Math.min(255, c[k] * grain * 255);
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.MeshPhysicalMaterial({
    map,
    roughness: rough,
    metalness: metal,
    clearcoat: coat,
    clearcoatRoughness: 0.05,
    // Keeps the colour alive indoors, where a mirror only sees dark walls
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.12,
    bumpMap: relief,
    bumpScale: bump ? 5 : 3.5,
  });
  studio(m, series?.life, series?.glow);
  return m;
}
