import * as THREE from 'three';
import type { MapId } from '../core/types';
import { accentOf } from '../maps/accents';
import type { MapDefinition } from '../maps/MapTypes';
import type { CollisionWorld } from '../physics/CollisionWorld';

/** Largest and smallest piece a patch of light is made of. Small ones only follow the edges of what it lies on. */
const CELL = 1;
const FINE = 3;
/** How far a patch lies from its wall or floor. */
const OFF = 0.025;
/** Beside the uprights of a dressed wall, which stand out this far. */
const PROUD = 0.13;

type P = [number, number, number];
/** Light that lies on a wall, a floor or a ceiling around something that shines. */
export interface Patch {
  /** Middle of what shines, on the surface. `u` and `v` span the surface, `n` points away from it. */
  at: P;
  u: P;
  v: P;
  n: P;
  /** Half the size of what shines along `u` and `v`, and how far its light reaches. */
  half: [number, number];
  r: number;
  /** Colour times strength. */
  c: P;
  /** Lower and upper end along `v`, for light that only falls to one side. */
  from?: number;
  to?: number;
  /** Nothing lies on what shines itself, so that letters keep their contrast. */
  hole?: boolean;
  off?: number;
  /** Height of the lamp above. Whatever stands in between throws a soft shade. */
  lamp?: number;
}

const FLAME: P = [1, 0.47, 0.15];
const WARM: P = [1, 0.62, 0.3];
/** Blue light on blue night is no light: there the lamps are warm and only the signs have the colour of the map. */
const WARM_WALLS: ReadonlySet<MapId> = new Set(['pier']);

/** The loud colour as light: as bright as it gets, and a touch of white in it. */
export function accentLight(id: MapId): P {
  const c = new THREE.Color(accentOf(id).main);
  const top = Math.max(c.r, c.g, c.b);
  return [c.r, c.g, c.b].map((v) => 0.03 + (0.97 * v) / top) as P;
}
/** Blue haze on a blue night says nothing: these towns glow in the warm light of their streets. */
const WARM_TOWNS: ReadonlySet<MapId> = new Set(['pier', 'skydeck', 'custom']);
/** What the city as a whole throws back into the night. */
export const townLight = (id: MapId): THREE.Color => new THREE.Color(...(WARM_TOWNS.has(id) ? WARM : accentLight(id)));
const times = (c: P, k: number): P => [c[0] * k, c[1] * k, c[2] * k];

/** Every patch of light of a map. It comes from what already shines there, so it is as symmetrical as the map itself. */
export function lampPatches(def: MapDefinition, col: CollisionWorld): Patch[] {
  const out: Patch[] = [];
  const main = accentLight(def.id);
  // Under the ground lamps already do most of the work, and in the court the windows do
  const calm = def.indoor ? 0.5 : 1;
  const wall = (x: number, y: number, z: number, yaw: number, o: Omit<Patch, 'at' | 'u' | 'v' | 'n'>): void => {
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    out.push({ at: [x, y, z], u: [c, 0, -s], v: [0, 1, 0], n: [s, 0, c], ...o });
  };
  const floor = (x: number, y: number, z: number, yaw: number, o: Omit<Patch, 'at' | 'u' | 'v' | 'n'>, max = 12): void => {
    const y0 = col.floorBelow(x, y, z, max);
    if (y0 === null) return;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    out.push({ at: [x, y0, z], u: [c, 0, -s], v: [s, 0, c], n: [0, 1, 0], ...o, lamp: o.lamp === undefined ? undefined : y - y0 });
  };
  /** A bar below a ceiling: light on the floor, and a little on the ceiling around it. */
  const bar = (x: number, y: number, z: number, alongX: boolean, length: number, k: number): void => {
    const half: [number, number] = [Math.max(0, length / 2 - 0.5), 0];
    const yaw = alongX ? 0 : Math.PI / 2;
    floor(x, y - 0.1, z, yaw, { half, r: 3.4, c: times(WARM, 0.34 * k), lamp: 1 });
    const up = col.raycast(x, y - 0.1, z, 0, 1, 0, 0.5);
    if (!up) return;
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    out.push({ at: [x, y - 0.1 + up.t, z], u: [c, 0, -s], v: [s, 0, c], n: [0, -1, 0], half, r: 1.8, c: times(WARM, 0.3 * k) });
  };
  /** Halo behind a sign, and its colour on the floor in front. `back` is the way to the wall. */
  const sign = (x: number, y: number, z: number, yaw: number, w: number, h: number, back: number, c: P): void => {
    const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
    wall(x - s * back, y, z - k * back, yaw, { half: [w / 2, h / 2], r: 1.5, c: times(c, 0.6), hole: true });
    if (h > 0.9)
      floor(
        x + s * 0.3,
        y - h / 2,
        z + k * 0.3,
        yaw,
        { half: [Math.max(0, w / 2 - 0.4), 0], r: 3, c: times(c, 0.42), from: 0, lamp: 1 },
        7
      );
  };

  for (const p of def.props ?? []) {
    switch (p.kind) {
      case 'lantern':
        if (p.post) {
          floor(p.x + 0.3, p.y + p.post + 0.6, p.z + 0.3, 0, { half: [0, 0], r: 4, c: times(FLAME, 0.7) });
          break;
        }
        wall(p.x, p.y + 0.25, p.z, p.yaw, { half: [0, 0], r: 2.5, c: times(FLAME, 0.85) });
        floor(p.x + Math.sin(p.yaw) * 0.02, p.y, p.z + Math.cos(p.yaw) * 0.02, p.yaw, {
          half: [0, 0],
          r: 3,
          c: times(FLAME, 0.5),
          from: 0,
        });
        break;
      case 'brazier':
        floor(p.x + 0.6, p.y + 1.5, p.z, 0, { half: [0, 0], r: 5, c: times(FLAME, 0.9) });
        break;
      case 'chandelier':
        floor(p.x, p.y - p.drop - 0.3, p.z, 0, { half: [0, 0], r: 5, c: times(FLAME, 0.6) });
        break;
      case 'street_lamp':
        floor(p.x + Math.sin(p.yaw) * 2.4, 7.8, p.z + Math.cos(p.yaw) * 2.4, p.yaw, {
          half: [0, 0],
          r: 6,
          c: times(WARM, 0.45),
          lamp: 1,
        });
        break;
      case 'floodlight_tower': {
        const h = p.height ?? 11.5;
        floor(
          p.x + Math.sin(p.yaw) * 4,
          p.y + h,
          p.z + Math.cos(p.yaw) * 4,
          p.yaw,
          { half: [2, 0], r: 7, c: times(WARM, 0.5), lamp: 1 },
          h + 8
        );
        break;
      }
      case 'light_strip':
        bar(p.x, p.y, p.z, p.axis === 'x', p.length, calm);
        break;
      case 'arena_banner':
        sign(p.x, p.y, p.z, p.yaw, 2.7, 5.3, 0.05, main);
        break;
    }
  }
  for (const d of def.dress ?? []) {
    if (d.k === 'wall' && d.lamp) {
      const c = WARM_WALLS.has(def.id) ? WARM : main;
      const reach = Math.min(4.2, d.h * 0.8);
      const half: [number, number] = [Math.max(0.5, d.w / 2 - 1.5), 0];
      wall(d.x, d.y + d.h - 0.2, d.z, d.yaw, { half, r: reach, c: times(c, c === WARM ? 0.46 : 0.52), to: 0, off: PROUD });
    } else if (d.k === 'box' && d.c === 'lamp') bar(d.x, d.y, d.z, d.w > d.d, Math.max(d.w, d.d), 1);
    else if (d.k === 'truss' && d.spots) {
      const yaw = d.axis === 'x' ? 0 : Math.PI / 2;
      floor(d.x, d.y - 0.75, d.z, yaw, { half: [Math.max(0, d.length / 2 - 2), 0], r: 4, c: times(WARM, 0.3), lamp: 1 });
    } else if (d.k === 'screen') sign(d.x, d.y, d.z, d.yaw, d.w + 0.24, d.h + 0.24, 0.2, main);
  }
  // Arrows on the walls show a way: a breath of their own colour around them. The keep has its fires instead
  if (def.id !== 'belfry')
    for (const d of def.dress ?? [])
      if (d.k === 'chevrons' && d.c === 'main' && !d.floor)
        wall(d.x, d.y, d.z, d.yaw, {
          half: [d.up ? 0 : ((d.n - 1) * d.h * 0.62) / 2, d.up ? ((d.n - 1) * d.h * 0.62) / 2 : 0],
          r: d.h * 1.5,
          c: times(main, 0.18 * calm),
        });
  for (const g of def.graphics ?? []) {
    if (!g.lit || g.floor) continue;
    if (g.bg) sign(g.x, g.y, g.z, g.yaw, g.w, g.h, 0.01, times(main, calm));
    // Loose letters have no edge that a halo could start from
    else wall(g.x, g.y, g.z, g.yaw, { half: [Math.max(0, g.w / 2 - g.h), 0], r: g.h * 1.6, c: times(main, 0.2 * calm) });
  }
  return out;
}

/**
 * Light on the wall and the floor around everything that shines. A real light costs time in every pixel of the picture, this
 * is one flat mesh. A piece is left out where there is nothing for it to lie on.
 */
export function lampGlow(def: MapDefinition, col: CollisionWorld): THREE.Mesh | null {
  const pos: number[] = [];
  const at: number[] = [];
  const size: number[] = [];
  const lit: number[] = [];
  for (const p of lampPatches(def, col)) {
    const { u, v, n, half, r } = p;
    const off = p.off ?? OFF;
    const [a0, a1] = [-half[0] - r, half[0] + r];
    const [b0, b1] = [p.from ?? -half[1] - r, p.to ?? half[1] + r];
    const [na, nb] = [Math.ceil((a1 - a0) / CELL), Math.ceil((b1 - b0) / CELL)];
    const N = 1 << FINE;
    const [da, db] = [(a1 - a0) / na / N, (b1 - b0) / nb / N];
    const point = (i: number, j: number): P => {
      const [a, b] = [a0 + i * da, b0 + j * db];
      return [p.at[0] + u[0] * a + v[0] * b, p.at[1] + u[1] * a + v[1] * b, p.at[2] + u[2] * a + v[2] * b];
    };
    // Neighbours share their corners, so every spot is only looked at once
    const known = new Map<number, boolean>();
    const lies = (i: number, j: number): boolean => {
      const key = Math.round(i * 2) * 65536 + Math.round(j * 2);
      let k = known.get(key);
      if (k === undefined) {
        const [x, y, z] = point(i, j);
        const h = col.raycast(x + n[0] * 0.3, y + n[1] * 0.3, z + n[2] * 0.3, -n[0], -n[1], -n[2], 0.4);
        known.set(key, (k = !!h && Math.abs(h.t - 0.3) < 0.07));
      }
      return k;
    };
    const shade = new Map<number, number>();
    const open = (i: number, j: number): number => {
      if (p.lamp === undefined) return 1;
      const key = i * 65536 + j;
      let k = shade.get(key);
      if (k === undefined) {
        const [x, y, z] = point(i, j);
        const a = a0 + i * da;
        const near = Math.max(-half[0], Math.min(half[0], a)) - a;
        const b = -(b0 + j * db);
        // From the spot to the closest bit of the lamp
        const d: P = [u[0] * near + v[0] * b, p.lamp, u[2] * near + v[2] * b];
        const l = Math.hypot(...d);
        const hit = l > 0.6 && col.raycast(x, y + 0.05, z, d[0] / l, d[1] / l, d[2] / l, l - 0.3, true);
        shade.set(key, (k = hit ? 0 : 1));
      }
      return k;
    };
    const cell = (i: number, j: number, s: number): void => {
      const [ca, cb] = [a0 + (i + s / 2) * da, b0 + (j + s / 2) * db];
      const [wa, wb] = [(s / 2) * da, (s / 2) * db];
      const gap = Math.hypot(Math.max(0, Math.abs(ca) - wa - half[0]), Math.max(0, Math.abs(cb) - wb - half[1]));
      if (gap >= r || (p.hole && Math.abs(ca) + wa <= half[0] && Math.abs(cb) + wb <= half[1])) return;
      const q: [number, number][] = [
        [i, j],
        [i + s, j],
        [i + s, j + s],
        [i, j + s],
      ];
      const middle = lies(i + s / 2, j + s / 2);
      if (s > 1 && q.some((c) => lies(...c) !== middle)) {
        const t = s / 2;
        for (const x of [0, t]) for (const y of [0, t]) cell(i + x, j + y, t);
        return;
      }
      if (!middle) return;
      const l = q.map((c) => open(...c));
      if (!l.some(Boolean)) return;
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const w = point(...q[k]);
        pos.push(w[0] + n[0] * off, w[1] + n[1] * off, w[2] + n[2] * off);
        at.push(a0 + q[k][0] * da, b0 + q[k][1] * db);
        size.push(half[0], half[1], p.hole ? -r : r);
        lit.push(...times(p.c, l[k]));
      }
    };
    for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) cell(i * N, j * N, N);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('at', new THREE.Float32BufferAttribute(at, 2));
  g.setAttribute('size', new THREE.Float32BufferAttribute(size, 3));
  g.setAttribute('lit', new THREE.Float32BufferAttribute(lit, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), k: { value: 0 } },
    vertexShader: `attribute vec2 at; attribute vec3 size; attribute vec3 lit; varying vec2 vAt; varying vec3 vSize; varying vec3 vLit; varying float far;
void main(){ vAt = at; vSize = size; vLit = lit; vec4 p = modelViewMatrix * vec4(position, 1.); far = -p.z; gl_Position = projectionMatrix * p; }`,
    // Haze swallows it like everything else
    fragmentShader: `uniform float k; uniform float fogNear; uniform float fogFar; varying vec2 vAt; varying vec3 vSize; varying vec3 vLit; varying float far;
void main(){
  float d = length(max(abs(vAt) - vSize.xy, 0.));
  if (vSize.z < 0. && d <= 0.) discard;
  float l = max(0., 1. - d / abs(vSize.z));
  gl_FragColor = vec4(vLit * l * l * k * 1.3 * (1. - smoothstep(fogNear, fogFar, far)), 1.);
}`,
  });
  m.userData.own = true;
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 1;
  return mesh;
}
