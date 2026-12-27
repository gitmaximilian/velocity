import * as THREE from 'three';
import { Rng } from '../core/Rng';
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
}

/** Distant buildings in one mesh. Windows are drawn in the shader and light up after dark. */
function buildings(list: Block[]): THREE.Mesh {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const b of list) {
    c.setHex(b.c);
    const [x0, x1, z0, z1] = [b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2];
    const f = (p: number[][], n: number[]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        pos.push(...p[i]);
        nor.push(...n);
        col.push(c.r, c.g, c.b);
      }
    };
    f(
      [
        [x1, b.y0, z1],
        [x1, b.y0, z0],
        [x1, b.y1, z0],
        [x1, b.y1, z1],
      ],
      [1, 0, 0]
    );
    f(
      [
        [x0, b.y0, z0],
        [x0, b.y0, z1],
        [x0, b.y1, z1],
        [x0, b.y1, z0],
      ],
      [-1, 0, 0]
    );
    f(
      [
        [x0, b.y0, z1],
        [x1, b.y0, z1],
        [x1, b.y1, z1],
        [x0, b.y1, z1],
      ],
      [0, 0, 1]
    );
    f(
      [
        [x1, b.y0, z0],
        [x0, b.y0, z0],
        [x0, b.y1, z0],
        [x1, b.y1, z0],
      ],
      [0, 0, -1]
    );
    f(
      [
        [x0, b.y1, z1],
        [x1, b.y1, z1],
        [x1, b.y1, z0],
        [x0, b.y1, z0],
      ],
      [0, 1, 0]
    );
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  m.userData.own = true;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN2 = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN2; uniform float uNight; float win; float rnd;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
float along = abs(vN2.x) > .5 ? vP.z : vP.x;
vec2 cell = vec2(along / 2.6, vP.y / 3.3); vec2 f = fract(cell); vec2 id = floor(cell);
rnd = fract(sin(dot(id + floor(vP.xz * abs(vN2.zx) * .1), vec2(12.98, 78.23))) * 43758.5);
win = abs(vN2.y) > .5 ? 0. : step(.16, f.x) * step(f.x, .84) * step(.26, f.y) * step(f.y, .84);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .18, .23), win * .82);`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .1, win);')
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += win * step(.62, rnd) * uNight * mix(vec3(1., .72, .4), vec3(.75, .88, 1.), step(.9, rnd)) * 1.3;'
      );
  };
  return new THREE.Mesh(g, m);
}

function ground(color: number, y: number, rough = 1, metal = 0): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(320, 40),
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
  const rock = new THREE.Color(0x5d6875);
  const white = new THREE.Color(0xeaf1f8);
  const wood = new THREE.Color(0x33473d);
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

export function buildBackdrop(def: MapDefinition): THREE.Object3D[] {
  const b = def.bounds;
  const r = new Rng(def.id.length * 97 + def.id.charCodeAt(0));
  const out: THREE.Object3D[] = [];
  const TONES = [0xbfc1be, 0x9aa3aa, 0xcdbfa9, 0x7f8a94, 0xa8907e, 0xd9d8d2, 0x6e7780];
  const ring = (from: number, to: number, count: number, h: (d: number) => number, y0: number) => {
    const list: Block[] = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r.range(-0.08, 0.08);
      const d = r.range(from, to);
      const w = r.range(11, 24);
      const dd = r.range(11, 24);
      const x = Math.cos(a) * (d + (b.maxX - b.minX) / 2);
      const z = Math.sin(a) * (d + (b.maxZ - b.minZ) / 2);
      const height = h(d);
      const c = r.pick(TONES);
      list.push({ x, z, w, d: dd, y0, y1: y0 + height, c });
      if (r.next() < 0.5) list.push({ x, z, w: w * 0.6, d: dd * 0.6, y0: y0 + height, y1: y0 + height * r.range(1.1, 1.3), c });
    }
    return list;
  };
  switch (def.backdrop) {
    case 'city': {
      if (def.id === 'skydeck') {
        // High above the streets: most roofs are below us
        out.push(ground(0x4a4e52, -62));
        out.push(
          buildings([
            { x: 0, z: 0, w: b.maxX - b.minX + 0.4, d: b.maxZ - b.minZ + 0.4, y0: -62, y1: -3.6, c: 0xa4adb4 },
            ...ring(26, 60, 30, () => r.range(22, 58), -62),
            ...ring(60, 150, 64, () => r.range(20, 96), -62),
          ])
        );
      } else {
        out.push(ground(0x74767a, -0.62));
        out.push(
          buildings([...ring(16, 30, 22, () => r.range(9, 20), -0.6), ...ring(42, 130, 56, (d) => r.range(12, 26 + d * 0.32), -0.6)])
        );
      }
      break;
    }
    case 'court':
      out.push(ground(0x7b8a5e, -1.02));
      out.push(buildings(ring(70, 140, 40, () => r.range(12, 26), -1)));
      break;
    case 'harbour': {
      const sea = ground(0x24485a, -2.4, 0.16, 0.2);
      out.push(sea);
      const list = ring(100, 170, 36, () => r.range(10, 44), -2).filter((x) => x.z < 10);
      const steel = 0xc84a22;
      // Quay cranes: two legs, a girder and a jib
      for (const [x, z] of [
        [-46, -44],
        [6, -52],
        [50, -40],
      ]) {
        for (const dx of [-7, 7]) for (const dz of [-5, 5]) list.push({ x: x + dx, z: z + dz, w: 1.2, d: 1.2, y0: -2, y1: 26, c: steel });
        list.push({ x, z, w: 16, d: 1.4, y0: 25, y1: 27, c: steel });
        list.push({ x, z: z + 4, w: 1.6, d: 46, y0: 27, y1: 29, c: steel });
        list.push({ x, z, w: 1.4, d: 1.4, y0: 29, y1: 38, c: steel });
      }
      // Container ship alongside
      list.push({ x: 0, z: 62, w: 104, d: 17, y0: -2.4, y1: 6, c: 0x243746 });
      list.push({ x: 40, z: 62, w: 12, d: 13, y0: 6, y1: 24, c: 0xe8e8e4 });
      const cargo = [0x2b5480, 0xe8501f, 0xd9dbd8, 0x3d7a5c, 0xcaa765];
      for (let i = 0; i < 11; i++)
        for (let k = 0; k < 4; k++) {
          list.push({ x: -44 + i * 7, z: 56 + k * 4, w: 6.2, d: 3.4, y0: 6, y1: 6 + 3 * (1 + r.int(4)), c: r.pick(cargo) });
        }
      const mesh = buildings(list);
      out.push(mesh);
      break;
    }
    case 'alps':
      out.push(mountains(true));
      out.push(ground(0xdfe8f1, -30));
      break;
    case 'none':
      break;
  }
  if (def.id === 'yard' || def.id === 'academy') {
    const m = mountains(false);
    m.scale.setScalar(1.3);
    m.position.y = -8;
    out.push(m);
  }
  for (const o of out) ((o.matrixAutoUpdate = false), o.updateMatrix());
  return out;
}
