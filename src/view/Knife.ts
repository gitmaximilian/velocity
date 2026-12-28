import * as THREE from 'three';
import { GRIND, KNIFE_SKINS, paintFinish, studio } from './KnifeFinish';

export const KNIVES = ['Karambit', 'Flip', 'Butterfly'] as const;

/**
 * Side view of a knife: x runs towards the tip, y up, thickness across. In the scene the tip points away from the player.
 * The middle of the handle is the origin.
 */
export interface Knife {
  group: THREE.Group;
  /** Turns around the pivot, 0 is open. Only knives that fold have one. */
  blade: THREE.Group | null;
  /** Second handle of the butterfly, turns against the blade. */
  bite: THREE.Group | null;
  /** The point the fingers turn it around. */
  hub: THREE.Vector3;
}
type P2 = [number, number];

const spline = (pts: P2[], n: number): THREE.Vector2[] => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...p))).getSpacedPoints(n);

/** A ground blade: flat upper half, hollow bevel down to a bare edge, and a false edge along the back towards the tip. */
function ground(spine: P2[], edge: P2[], half: number, grind: number, ox: number, oy: number): THREE.BufferGeometry {
  const N = 56;
  const top = spline(spine, N);
  const low = spline(edge, N);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const width = (i: number, v: number): number => {
    const u = i / N;
    const h = half * (1 - 0.55 * u * u) * Math.min(1, (1 - u) * 9);
    if (v < 0.16) return h * (1 - THREE.MathUtils.smoothstep(u, 0.38, 0.62) * 0.8 * (1 - v / 0.16));
    if (v <= grind) return h;
    const k = (v - grind) / (1 - grind);
    return h * Math.max(0, 1 - k * 0.86 - Math.sin(k * Math.PI) * 0.1) * (v >= 1 ? 0 : 1);
  };
  const strip = (v0: number, v1: number, s: number) => {
    const o = pos.length / 3;
    for (let i = 0; i <= N; i++)
      for (const v of [v0, v1]) {
        pos.push(s * width(i, v), THREE.MathUtils.lerp(top[i].y, low[i].y, v) - oy, -(THREE.MathUtils.lerp(top[i].x, low[i].x, v) - ox));
        uv.push(i / N, 1 - v);
      }
    for (let i = 0; i < N; i++) {
      const a = o + i * 2;
      const q = [a, a + 1, a + 2, a + 2, a + 1, a + 3];
      idx.push(...(s > 0 ? q : q.reverse()));
    }
  };
  const mid = (grind + 0.93) / 2;
  for (const s of [1, -1]) {
    strip(0, 0.16, s);
    strip(0.16, grind, s);
    strip(grind, mid, s);
    strip(mid, 0.93, s);
    strip(0.93, 1, s);
  }
  // The back, a narrow strip from side to side
  const o = pos.length / 3;
  for (let i = 0; i <= N; i++)
    for (const s of [1, -1]) {
      pos.push(s * width(i, 0), top[i].y - oy, -(top[i].x - ox));
      uv.push(i / N, 0.995);
    }
  for (let i = 0; i < N; i++) {
    const a = o + i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Flat part with rounded edges, `z` is its middle across. */
function plate(s: THREE.Shape, w: number, bevel: number, m: THREE.Material, z = 0, steps = 3): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(s, {
    depth: w - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: steps,
    curveSegments: 24,
  });
  g.translate(0, 0, -(w - bevel * 2) / 2 + z);
  g.rotateY(Math.PI / 2);
  return new THREE.Mesh(g, m);
}
function outline(up: P2[], down: P2[]): THREE.Shape {
  return new THREE.Shape([...spline(up, 40), ...spline(down, 60)]);
}
const hole = (x: number, y: number, r: number): THREE.Path => new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true);
/** Long hole with round ends. */
function slot(x0: number, x1: number, y: number, r: number): THREE.Path {
  return new THREE.Path().absarc(x0, y, r, Math.PI / 2, -Math.PI / 2, false).absarc(x1, y, r, -Math.PI / 2, Math.PI / 2, false);
}

let shared: { metal: THREE.Material; bright: THREE.Material; dark: THREE.Material; scale: THREE.Material } | null = null;
function materials() {
  if (shared) return shared;
  // Milled composite: a fine weave that only shows in the light
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const up = (x + y) % 2;
      const l = up ? g.createLinearGradient(x * 8, 0, x * 8 + 8, 0) : g.createLinearGradient(0, y * 8, 0, y * 8 + 8);
      l.addColorStop(0, '#303030');
      l.addColorStop(0.5, '#d8d8d8');
      l.addColorStop(1, '#303030');
      g.fillStyle = l;
      g.fillRect(x * 8, y * 8, 8, 8);
    }
  const weave = new THREE.CanvasTexture(c);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(95, 95);
  weave.anisotropy = 4;
  shared = {
    metal: new THREE.MeshStandardMaterial({ color: 0x50575f, roughness: 0.34, metalness: 0.9 }),
    bright: new THREE.MeshStandardMaterial({ color: 0xc9d0d6, roughness: 0.2, metalness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.6, metalness: 0.4 }),
    scale: new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.62, metalness: 0.05, bumpMap: weave, bumpScale: 0.7 }),
  };
  for (const m of Object.values(shared)) studio(m);
  return shared;
}

/** Screw with a six-sided socket on both sides. */
function screw(to: THREE.Object3D, x: number, y: number, r: number, half: number): void {
  const m = materials();
  for (const s of [1, -1]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r, 0.0011, 24).rotateZ((-s * Math.PI) / 2), m.bright);
    head.position.set(s * half, y, -x);
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.46, r * 0.46, 0.0004, 6).rotateZ(Math.PI / 2), m.dark);
    socket.position.set(s * (half + 0.0005), y, -x);
    to.add(head, socket);
  }
}

/** Notches for the thumb along the back, between two points. */
function notches(to: THREE.Object3D, a: P2, b: P2, n: number, w: number): void {
  const m = materials();
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, 0.0016, 0.0011), m.dark);
    t.position.set(0, THREE.MathUtils.lerp(a[1], b[1], k), -THREE.MathUtils.lerp(a[0], b[0], k));
    t.rotation.x = Math.atan2(b[1] - a[1], b[0] - a[0]);
    to.add(t);
  }
}

const tints = new Map<number, THREE.Material>();
/** Anodised metal in the main colour of the finish, for liners and rings. */
function tinted(skin: number): THREE.Material {
  const i = skin in KNIFE_SKINS ? skin : 0;
  let m = tints.get(i);
  if (!m) {
    const s = KNIFE_SKINS[i].stops;
    m = new THREE.MeshStandardMaterial({ color: s[s.length >> 1], roughness: 0.3, metalness: 0.85 });
    studio(m);
    tints.set(i, m);
  }
  return m;
}

const finishes = new Map<number, THREE.Material>();
function finish(skin: number): THREE.Material {
  const i = skin in KNIFE_SKINS ? skin : 0;
  let m = finishes.get(i);
  if (!m) finishes.set(i, (m = paintFinish(i)));
  return m;
}

export function buildKnife(kind: number, skin: number): Knife {
  const group = new THREE.Group();
  const m = materials();
  const steel = finish(skin);
  const tint = tinted(skin);

  if (kind === 0) {
    group.add(
      new THREE.Mesh(
        ground(
          [
            [0.044, 0.0142],
            [0.072, 0.0178],
            [0.1, 0.0135],
            [0.126, -0.004],
            [0.143, -0.032],
            [0.149, -0.062],
          ],
          [
            [0.044, -0.0128],
            [0.066, -0.0118],
            [0.09, -0.0148],
            [0.112, -0.0256],
            [0.132, -0.0425],
            [0.149, -0.062],
          ],
          0.0023,
          GRIND,
          0,
          0
        ),
        steel
      )
    );
    const body = (grow: number): THREE.Shape =>
      outline(
        [
          [0.056 + grow, 0.0152 + grow],
          [0.03, 0.0196 + grow],
          [-0.004, 0.0192 + grow],
          [-0.036, 0.0132 + grow],
          [-0.06 - grow, 0.0052 + grow],
        ],
        [
          [-0.06 - grow, -0.0128 - grow],
          [-0.046, -0.0098 - grow],
          [-0.032, -0.0046 - grow],
          [-0.017, -0.0072 - grow],
          [-0.004, -0.0036 - grow],
          [0.013, -0.0078 - grow],
          [0.028, -0.0062 - grow],
          [0.044, -0.013 - grow],
          [0.056 + grow, -0.0142 - grow],
        ]
      );
    for (const s of [1, -1]) group.add(plate(body(0), 0.0062, 0.0021, m.scale, s * 0.0048));
    // Full tang between the two scales, it ends in the ring
    group.add(plate(body(0.0009), 0.0042, 0.0005, tint, 0, 1));
    notches(group, [0.046, 0.0174], [0.022, 0.0199], 8, 0.0086);
    const ring = new THREE.Shape().absarc(-0.0755, -0.0045, 0.0195, 0, Math.PI * 2, false);
    ring.holes.push(hole(-0.0755, -0.0045, 0.0128));
    group.add(plate(ring, 0.0066, 0.0019, m.metal));
    // Coloured band inside the ring
    const band = new THREE.Shape().absarc(-0.0755, -0.0045, 0.0133, 0, Math.PI * 2, false);
    band.holes.push(hole(-0.0755, -0.0045, 0.0122));
    group.add(plate(band, 0.0072, 0.0003, tint, 0, 1));
    screw(group, 0.042, 0.0015, 0.0032, 0.0081);
    screw(group, 0.004, 0.0076, 0.0026, 0.0081);
    screw(group, -0.04, 0.0014, 0.0026, 0.0081);
    return { group, blade: null, bite: null, hub: new THREE.Vector3(0, -0.0045, 0.0755) };
  }

  const blade = new THREE.Group();
  if (kind === 1) {
    const px = 0.052;
    blade.position.set(0, 0.0008, -px);
    blade.add(
      new THREE.Mesh(
        ground(
          [
            [0.044, 0.0118],
            [0.08, 0.0126],
            [0.115, 0.0098],
            [0.15, 0.0108],
            [0.186, 0.019],
          ],
          [
            [0.044, -0.0112],
            [0.08, -0.0126],
            [0.118, -0.0146],
            [0.152, -0.0088],
            [0.186, 0.019],
          ],
          0.0018,
          GRIND,
          px,
          0.0008
        ),
        steel
      )
    );
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.0026, 0.0031, 0.0125, 20).rotateZ(Math.PI / 2), m.bright);
    stud.position.set(0, 0.0052, -(0.078 - px));
    blade.add(stud);
    group.add(blade);
    const body = (grow: number): THREE.Shape =>
      outline(
        [
          [0.062 + grow, 0.0098 + grow],
          [0.046, 0.0146 + grow],
          [0.012, 0.0138 + grow],
          [-0.03, 0.0146 + grow],
          [-0.062, 0.0092 + grow],
          [-0.07 - grow, 0.0016],
        ],
        [
          [-0.07 - grow, -0.0068],
          [-0.058, -0.0138 - grow],
          [-0.036, -0.0106 - grow],
          [-0.014, -0.0128 - grow],
          [0.008, -0.0096 - grow],
          [0.03, -0.0148 - grow],
          [0.05, -0.0152 - grow],
          [0.062 + grow, -0.0102 - grow],
        ]
      );
    for (const s of [1, -1]) {
      const scale = body(0);
      // Three slots show the steel liner below
      scale.holes.push(slot(-0.042, -0.032, 0.0014, 0.0022), slot(-0.02, -0.01, 0.0014, 0.0022), slot(0.002, 0.012, 0.0014, 0.0022));
      group.add(plate(scale, 0.0044, 0.0014, m.scale, s * 0.0054));
      group.add(plate(body(0.0008), 0.0013, 0.0003, tint, s * 0.0027, 1));
    }
    // Back spacer, open towards the edge so that the blade fits in
    group.add(plate(outline([[0.02, 0.0122], [-0.03, 0.0126], [-0.06, 0.0078]], [[-0.06, -0.006], [-0.052, 0.003], [-0.03, 0.0082], [0.02, 0.0084]]), 0.0042, 0.0004, m.dark, 0, 1)); // prettier-ignore
    notches(group, [0.05, 0.0142], [0.03, 0.0147], 7, 0.0106);
    screw(group, px, 0.0008, 0.0052, 0.0077);
    screw(group, 0.028, 0.0075, 0.0021, 0.0077);
    screw(group, -0.054, -0.002, 0.0021, 0.0077);
    return { group, blade, bite: null, hub: new THREE.Vector3(0, 0, 0) };
  }

  const px = 0.058;
  const py = 0.0068;
  blade.position.set(0, py, -px);
  blade.add(
    new THREE.Mesh(
      ground(
        [
          [0.05, 0.0098],
          [0.09, 0.0104],
          [0.132, 0.0108],
          [0.16, 0.0062],
          [0.194, -0.0022],
        ],
        [
          [0.05, -0.0098],
          [0.09, -0.0112],
          [0.138, -0.0128],
          [0.17, -0.0104],
          [0.194, -0.0022],
        ],
        0.0021,
        GRIND,
        px,
        py
      ),
      steel
    )
  );
  /** Skeleton handle, `s` is the side it lies on. */
  const bar = (s: number): THREE.Shape => {
    const y = (v: number) => s * v;
    const up: P2[] = [
      [0.066, y(0.0112)],
      [0.05, y(0.0146)],
      [0.01, y(0.0136)],
      [-0.034, y(0.0146)],
      [-0.066, y(0.0162)],
      [-0.075, y(0.0122)],
    ];
    const b = new THREE.Shape([...spline(up, 40), new THREE.Vector2(-0.075, y(0.0016)), new THREE.Vector2(0.066, y(0.0012))]);
    for (const [a, c] of [
      [0.028, 0.036],
      [0.008, 0.016],
      [-0.012, -0.004],
      [-0.032, -0.024],
      [-0.054, -0.044],
    ])
      b.holes.push(slot(a, c, y(0.0076), 0.0027));
    return b;
  };
  const side = (to: THREE.Object3D, s: number, ox: number, oy: number) => {
    const g = new THREE.Group();
    // Two walls with a gap for the blade
    for (const z of [1, -1]) g.add(plate(bar(s), 0.0036, 0.0011, m.metal, z * 0.0041));
    const floor = new THREE.Mesh(new THREE.BoxGeometry(0.0046, 0.0014, 0.088), tint);
    floor.position.set(0, s * 0.0124, 0.016);
    g.add(floor);
    screw(g, px, s * py, 0.0038, 0.0061);
    screw(g, -0.066, s * 0.0088, 0.0021, 0.0061);
    g.position.set(0, -oy, ox);
    to.add(g);
  };
  side(group, 1, 0, 0);
  const bite = new THREE.Group();
  bite.position.set(0, -2 * py, 0);
  side(bite, -1, px, -py);
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.0034, 0.0195, 0.0042), m.bright);
  latch.position.set(0, py + 0.0002, px + 0.0772);
  bite.add(latch);
  blade.add(bite);
  group.add(blade);
  return { group, blade, bite, hub: new THREE.Vector3(0, 0.0076, 0.004) };
}
