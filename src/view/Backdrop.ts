import * as THREE from 'three';
import { Rng } from '../core/Rng';
import { accentOf } from '../maps/accents';
import type { MapDefinition } from '../maps/MapTypes';
import { worldUniforms } from '../maps/Materials';

interface Block {
  x: number;
  z: number;
  w: number;
  d: number;
  y0: number;
  y1: number;
  c: number;
  /** Bay width in metres, then the share of glass across and up. No glass if missing. */
  f?: [number, number, number];
}
const FRONTS: [number, number, number][] = [
  [3.2, 0.62, 0.58],
  [60, 1, 0.44],
  [2.1, 0.55, 0.86],
  [6.4, 0.84, 0.5],
];

/** Distant buildings in one mesh. Windows are drawn in the shader and light up after dark. */
function buildings(list: Block[]): THREE.Mesh {
  const size = list.length * 30;
  const pos = new Float32Array(size * 3);
  const nor = new Float32Array(size * 3);
  const col = new Float32Array(size * 3);
  const front = new Float32Array(size * 3);
  const c = new THREE.Color();
  let n = 0;
  for (const b of list) {
    c.setHex(b.c);
    const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
    const { y0, y1 } = b;
    const face = (nx: number, ny: number, nz: number, p: number[]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.set([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], n);
        nor.set([nx, ny, nz], n);
        col.set([c.r, c.g, c.b], n);
        front.set(b.f && !ny ? b.f : [1, 0, 0], n);
        n += 3;
      }
    };
    face(1, 0, 0, [x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1]);
    face(-1, 0, 0, [x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0]);
    face(0, 0, 1, [x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]);
    face(0, 0, -1, [x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0]);
    face(0, 1, 0, [x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('front', new THREE.BufferAttribute(front, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  m.userData.own = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 front; varying vec3 vFront; varying vec2 vCell;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFront = front; vCell = vec2((abs(normal.x) > .5 ? position.z : position.x) / front.x, position.y / 3.5);'
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFront; varying vec2 vCell; uniform float uNight; float win;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec2 e = abs(fract(vCell) - .5) * 2., w = fwidth(vCell) * 2. + .001;
vec2 k = clamp((vFront.yz - e) / w + .5, 0., 1.);
// Far away the pattern turns into its average instead of flickering
win = mix(k.x * k.y, vFront.y * vFront.z, smoothstep(.5, 1.3, max(w.x, w.y)));
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .40, .54), win * .8);`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .12, win);')
      .replace(
        '#include <emissivemap_fragment>',
        `if (uNight > 0.) {
  float rnd = fract(sin(dot(floor(vCell) + floor(vFront.xy * 9.), vec2(12.98, 78.23))) * 43758.5);
  totalEmissiveRadiance += win * step(.55, rnd) * uNight * mix(vec3(1., .74, .44), vec3(.86, .92, 1.), step(.92, rnd)) * 1.2;
}`
      );
  };
  return new THREE.Mesh(g, m);
}

/** `hole` leaves room for cellars below the middle of the map. */
function ground(color: number, y: number, rough = 1, metal = 0, hole = 0): THREE.Mesh {
  const m = new THREE.Mesh(
    hole ? new THREE.RingGeometry(hole, 320, 40) : new THREE.CircleGeometry(320, 40),
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })
  );
  m.material.userData.own = true;
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  return m;
}

function mountains(snow: boolean): THREE.Mesh {
  const seg = 160;
  const rings = 9;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const rock = new THREE.Color(snow ? 0x8f93b4 : 0x8fa3b5);
  const white = new THREE.Color(0xf3f6fc);
  const wood = new THREE.Color(snow ? 0x5f6a8c : 0x7f9c94);
  const ridge = (a: number, k: number) =>
    0.55 + 0.25 * Math.sin(a * 3 + k) + 0.16 * Math.sin(a * 7.3 + k * 2) + 0.1 * Math.sin(a * 17.1) + 0.05 * Math.sin(a * 41);
  for (let r = 0; r <= rings; r++) {
    for (let s = 0; s <= seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      const t = r / rings;
      const jag = Math.sin(a * 53 + r * 2.1) * 0.05 + Math.sin(a * 91 + r * 5) * 0.035;
      const h = Math.max(0, ridge(a, 1.3) * Math.pow(t, 1.25) + jag * t) * 92 - 10;
      const rad = 120 + t * 95 + Math.sin(a * 23 + r) * 5;
      pos.push(Math.cos(a) * rad, h, Math.sin(a) * rad);
      const line = snow ? 0 : 0.42;
      const k = THREE.MathUtils.smoothstep(h / 92 + Math.sin(a * 61 + r * 3) * 0.06, line, line + 0.22);
      const c = rock
        .clone()
        .lerp(wood, snow ? 0.25 : Math.max(0, 0.9 - t * 1.8))
        .lerp(white, k * 0.92);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s;
      idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1);
    }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g = g.toNonIndexed();
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide });
  m.userData.own = true;
  return new THREE.Mesh(g, m);
}

/** Rounded hill with flat faces, half sunk into the ground. */
function hill(x: number, z: number, w: number, h: number, d: number, r: Rng): THREE.Mesh {
  const g = new THREE.SphereGeometry(1, 22, 14).toNonIndexed();
  const p = g.attributes.position;
  const [a, k] = [r.range(0, 6), r.range(2, 4)];
  const col: number[] = [];
  const [low, high] = [new THREE.Color(0x7d9c74), new THREE.Color(0xc4cbc6)];
  for (let i = 0; i < p.count; i++) {
    const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
    const s = 1 + 0.07 * Math.sin(px * k * 2.3 + a) * Math.cos(pz * 5 + a) + 0.04 * Math.sin(py * 9 + px * 6);
    p.setXYZ(i, px * w * s, py * h * s, pz * d * s);
    const c = low.clone().lerp(high, THREE.MathUtils.smoothstep(py + 0.12 * Math.sin(px * 9 + pz * 7), 0.35, 0.75));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.material.userData.own = true;
  m.position.set(x, -4, z);
  return m;
}

export function buildBackdrop(def: MapDefinition): THREE.Object3D[] {
  const b = def.bounds;
  const r = new Rng(def.id.length * 97 + def.id.charCodeAt(0));
  const out: THREE.Object3D[] = [];
  const TONES = [0xf4f6f7, 0xeaeff2, 0xf4f6f7, 0xdde6ec, 0xeef1f2, 0xd2dde5];
  const accent = accentOf(def.id).main;
  /** A tower: base, shaft and a set-back crown, now and then with a coloured core. */
  const tower = (list: Block[], x: number, z: number, w: number, d: number, y0: number, h: number) => {
    const c = r.pick(TONES);
    const f = r.pick(FRONTS);
    list.push({ x, z, w, d, y0, y1: y0 + h, c, f });
    const k = r.next();
    if (k < 0.45) list.push({ x, z, w: w * 0.66, d: d * 0.66, y0: y0 + h, y1: y0 + h * r.range(1.12, 1.32), c, f });
    else if (k < 0.7) list.push({ x: x + w * 0.2, z, w: w * 0.24, d: d + 0.6, y0, y1: y0 + h + 3, c: k < 0.56 ? accent : 0xffffff });
    if (h > 18) list.push({ x, z, w: w * 0.3, d: d * 0.3, y0: y0 + h, y1: y0 + h + 3, c: 0xdfe5e9 });
  };
  const ring = (from: number, to: number, count: number, h: (d: number) => number, y0: number) => {
    const list: Block[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r.range(-0.08, 0.08);
      const d = r.range(from, to);
      // Around the middle of the map, which is not zero for the long ones
      const x = (b.minX + b.maxX) / 2 + Math.cos(a) * (d + (b.maxX - b.minX) / 2);
      const z = (b.minZ + b.maxZ) / 2 + Math.sin(a) * (d + (b.maxZ - b.minZ) / 2);
      tower(list, x, z, r.range(11, 24), r.range(11, 24), y0, h(d));
    }
    // No house stands on the ground that is played on
    return list.filter((k) => k.x + k.w / 2 < b.minX || k.x - k.w / 2 > b.maxX || k.z + k.d / 2 < b.minZ || k.z - k.d / 2 > b.maxZ);
  };
  switch (def.backdrop) {
    case 'city': {
      if (def.id === 'skydeck') {
        // High above the streets: most roofs are below us
        out.push(ground(0xb4c2cc, -62));
        out.push(
          buildings([
            { x: 0, z: 0, w: 60, d: 46.2, y0: -62, y1: -3.6, c: 0xf1f4f5, f: FRONTS[1] },
            ...[-1, 1].flatMap((k) => [
              { x: k * (b.maxX - 6.8), z: 0, w: 14.2, d: 55.6, y0: -62, y1: -0.98, c: 0xeaeff2, f: FRONTS[0] },
              {
                x: 0,
                z: k * (28.05 + (b.maxZ - 27.6) / 2),
                w: b.maxX - b.minX + 0.6,
                d: b.maxZ - 27.7,
                y0: -62,
                y1: -0.98,
                c: 0xf4f6f7,
                f: FRONTS[1],
              },
            ]),
            ...ring(30, 64, 26, () => r.range(20, 54), -62),
            ...ring(70, 160, 60, () => r.range(20, 104), -62),
          ])
        );
      } else {
        out.push(ground(0xc3cbd0, -0.62));
        out.push(
          buildings([...ring(20, 34, 16, () => r.range(7, 15), -0.6), ...ring(50, 140, 54, (d) => r.range(12, 24 + d * 0.36), -0.6)])
        );
      }
      break;
    }
    case 'court':
      out.push(ground(0xa9c187, -1.02, 1, 0, def.id === 'glasshouse' ? 32 : 0));
      out.push(buildings(ring(70, 140, 40, () => r.range(12, 26), -1)));
      break;
    case 'harbour': {
      out.push(ground(0x2f7fb0, -2.4, 0.14, 0.1));
      const list = ring(100, 170, 36, () => r.range(10, 46), -2).filter((x) => x.z < 10);
      const steel = 0xf2f4f5;
      const blue = accent;
      // Quay cranes: two legs, a girder and a jib
      for (const [x, z] of [
        [-46, -47],
        [6, -55],
        [53, -43],
      ]) {
        for (const dx of [-7, 7]) for (const dz of [-5, 5]) list.push({ x: x + dx, z: z + dz, w: 1.2, d: 1.2, y0: -2, y1: 26, c: steel });
        for (const dx of [-7, 7]) list.push({ x: x + dx, z, w: 1, d: 10, y0: 10, y1: 11.2, c: steel });
        list.push({ x, z, w: 16, d: 1.4, y0: 25, y1: 27, c: blue });
        list.push({ x, z: z + 4, w: 1.6, d: 46, y0: 27, y1: 29, c: steel });
        list.push({ x, z, w: 1.4, d: 1.4, y0: 29, y1: 38, c: steel });
        list.push({ x, z: z + 8, w: 3.4, d: 4, y0: 24, y1: 27, c: blue });
      }
      // Container ship alongside
      list.push({ x: 0, z: 65, w: 104, d: 17, y0: -2.4, y1: 1.4, c: 0x14202b });
      list.push({ x: 0, z: 65, w: 104.4, d: 17.4, y0: 1.4, y1: 6, c: blue });
      list.push({ x: 40, z: 65, w: 12, d: 13, y0: 6, y1: 24, c: 0xf5f7f8, f: FRONTS[1] });
      const cargo = [0xf2f4f5, 0xf2f4f5, blue, 0x4f8fe0, 0xb9c4cc, 0x14202b];
      for (let i = 0; i < 11; i++)
        for (let k = 0; k < 4; k++) {
          list.push({ x: -44 + i * 7, z: 59 + k * 4, w: 6.2, d: 3.4, y0: 6, y1: 6 + 3 * (1 + r.int(4)), c: r.pick(cargo) });
        }
      out.push(buildings(list));
      break;
    }
    case 'alps':
      out.push(mountains(true));
      out.push(ground(0xe9eefb, -30));
      break;
    case 'valley': {
      // A lake behind the wall, almost as high as its crest, and hills on both sides that hold it
      out.push(ground(0x8fae86, -1.02));
      out.push(
        buildings([
          {
            x: 0,
            z: b.minZ - 150,
            w: 420,
            d: 300,
            y0: -2,
            y1: 8.4,
            c: new THREE.Color(accent).lerp(new THREE.Color(0x2f7fa0), 0.55).getHex(),
          },
        ])
      );
      for (const s of [-1, 1])
        out.push(hill(s * (b.maxX + 47), b.minZ + 8, 48, 34, 40, r), hill(s * (b.maxX + 70), b.maxZ + 30, 58, 30, 56, r));
      const m = mountains(false);
      m.scale.setScalar(1.25);
      m.position.y = -6;
      out.push(m);
      break;
    }
    case 'none':
      break;
  }
  if (def.id === 'yard' || def.id === 'academy' || def.id === 'range') {
    const m = mountains(false);
    m.scale.setScalar(1.3);
    m.position.y = -8;
    out.push(m);
  }
  for (const o of out) ((o.matrixAutoUpdate = false), o.updateMatrix());
  return out;
}
