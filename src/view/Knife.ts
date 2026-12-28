import * as THREE from 'three';
import { GRIND, KNIFE_SKINS, paintFinish, PLUNGE, studio, SWEDGE } from './KnifeFinish';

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

const sm = THREE.MathUtils.smoothstep;
const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;

/**
 * The drawings lie at an angle on their sheet, tip at the top left, like in a catalogue.
 * This turns a point of the sheet into metres: x to the tip, y to the back of the blade.
 */
function sheet(mid: P2, tip: P2, scale: number): (p: P2) => P2 {
  const l = Math.hypot(...tip);
  const [dx, dy] = [tip[0] / l, tip[1] / l];
  return ([px, py]) => {
    const [a, b] = [px - mid[0], py - mid[1]];
    return [(a * dx + b * dy) * scale, (a * -dy + b * dx) * scale];
  };
}
type Sheet = ReturnType<typeof sheet>;
const curve = (pts: P2[], at: Sheet): THREE.SplineCurve => new THREE.SplineCurve(pts.map((p) => new THREE.Vector2(...at(p))));

/** Skin over a grid of points, wound so that it faces to its side. */
function patch(
  nu: number,
  nv: number,
  side: number,
  at: (i: number, j: number) => [number, number, number, number, number],
  out: { pos: number[]; uv: number[]; idx: number[] }
): void {
  const o = out.pos.length / 3;
  for (let i = 0; i <= nu; i++)
    for (let j = 0; j <= nv; j++) {
      const [x, y, z, u, v] = at(i, j);
      out.pos.push(z, y, -x);
      out.uv.push(u, v);
    }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const a = o + i * (nv + 1) + j;
      const q = [a, a + 1, a + nv + 1, a + nv + 1, a + 1, a + nv + 2];
      out.idx.push(...(side > 0 ? q : q.reverse()));
    }
}
function finishGeo(out: { pos: number[]; uv: number[]; idx: number[] }): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  g.setIndex(out.idx);
  g.computeVertexNormals();
  return g;
}

interface Ground {
  back: P2[];
  edge: P2[];
  half: number;
  /** Where the bevel starts between back (0) and edge (1), at the root and at the tip. */
  grind: P2;
  /** False edge along the back: how far down it goes, and where it starts and ends. */
  swedge: [number, number, number];
  /** The bevel begins here, before it the steel is as thick as the back. */
  plunge: number;
  /** Teeth: from, to, how many, how deep. */
  teeth?: [number, number, number, number];
}
/** A ground blade. Pairs of points on back and edge belong together, the steel runs straight between them. */
function ground(d: Ground, at: Sheet, ox: number, oy: number): THREE.BufferGeometry {
  const N = 220;
  const top = curve(d.back, at);
  const low = curve(d.edge, at);
  const out = { pos: [], uv: [], idx: [] };
  const line = (u: number): [THREE.Vector2, THREE.Vector2] => [top.getPoint(u), low.getPoint(u)];
  const rows = Array.from({ length: N + 1 }, (_, i) => {
    const u = i / N;
    const [a, b] = line(u);
    const g = lerp(d.grind[0], d.grind[1], u);
    let bite = 0;
    if (d.teeth) {
      const k = ((u - d.teeth[0]) / (d.teeth[1] - d.teeth[0])) * d.teeth[2];
      if (k > 0 && k < d.teeth[2]) bite = d.teeth[3] * Math.pow(1 - Math.pow((k % 1) * 2 - 1, 2), 0.7);
    }
    return {
      u,
      a,
      b,
      g,
      bite,
      h: d.half * (1 - 0.5 * u * u) * Math.min(1, (1 - u) * 9),
      cut: sm(u, d.plunge, d.plunge + 0.025),
      sw: sm(u, d.swedge[1], d.swedge[1] + 0.05) * (1 - sm(u, d.swedge[2] - 0.05, d.swedge[2])),
    };
  });
  // Rows from back to edge: false edge, flat, hollow bevel, bare edge
  const strip = (from: (g: number) => number, to: (g: number) => number, n: number, s: number) =>
    patch(
      N,
      n,
      s,
      (i, j) => {
        const r = rows[i];
        const v = lerp(from(r.g), to(r.g), j / n);
        const k = Math.max(0, (v - r.g) / (1 - r.g));
        let w = r.h;
        if (v < d.swedge[0]) w *= 1 - r.sw * 0.78 * (1 - v / d.swedge[0]);
        if (k > 0) w *= lerp(1, Math.max(0, 1 - k - Math.sin(k * Math.PI) * 0.09), r.cut);
        const p = v - (k > 0 ? r.bite * k * k : 0);
        const tv =
          v < d.swedge[0]
            ? (v / d.swedge[0]) * 0.16
            : v < r.g
              ? lerp(0.16, GRIND, (v - d.swedge[0]) / (r.g - d.swedge[0]))
              : lerp(GRIND, 1, k);
        return [lerp(r.a.x, r.b.x, p) - ox, lerp(r.a.y, r.b.y, p) - oy, s * w, r.u, 1 - tv];
      },
      out
    );
  for (const s of [1, -1]) {
    strip(() => 0, () => d.swedge[0], 1, s); // prettier-ignore
    strip(() => d.swedge[0], (g) => g, 2, s); // prettier-ignore
    strip((g) => g, (g) => lerp(g, 1, 0.9), 7, s); // prettier-ignore
    strip((g) => lerp(g, 1, 0.9), () => 1, 1, s); // prettier-ignore
  }
  // Close the back, and the underside where nothing is ground
  for (const e of [0, 1])
    patch(
      N,
      1,
      e ? -1 : 1,
      (i, j) => {
        const r = rows[i];
        const w = r.h * (e ? 1 - r.cut : 1 - r.sw * 0.78) * (j ? -1 : 1);
        const p = e ? r.b : r.a;
        return [p.x - ox, p.y - oy, -w, r.u, e ? 0.3 : 0.995];
      },
      out
    );
  return finishGeo(out);
}

/** Colour and height of a grip at a point. */
type Look = (s: number, t: number, p: P2) => [RGB, number];
type RGB = [number, number, number];
interface Grip {
  /** Pairs of points from the blade to the end: back and belly. */
  back: P2[];
  belly: P2[];
  half: number;
  /** How square the cross section is. */
  square: number;
  /** Pushes belly (first) and back (second) inwards, as part of the height. */
  cut?: (s: number) => P2;
  /** Pushes the front end forwards, in units of the sheet. */
  front?: (t: number) => number;
  /** How thick it is compared to `half`. */
  form?: (s: number, t: number, p: P2) => number;
  look: Look;
}
const grips = new Map<string, THREE.Material>();
/** A carved grip: thick in the middle, round at the outline, with hollows for the fingers. */
function grip(name: string, d: Grip, at: Sheet, rough = 0.62, metal = 0.05): THREE.Mesh {
  const back = new THREE.SplineCurve(d.back.map((p) => new THREE.Vector2(...p)));
  const belly = new THREE.SplineCurve(d.belly.map((p) => new THREE.Vector2(...p)));
  const point = (s: number, t: number): P2 => {
    const a = belly.getPoint(s);
    const b = back.getPoint(s);
    const [c0, c1] = d.cut?.(s) ?? [0, 0];
    const k = lerp(c0, 1 - c1, t);
    const p: P2 = [lerp(a.x, b.x, k), lerp(a.y, b.y, k)];
    if (d.front && s < 0.14) {
      const g = back.getTangent(0);
      const f = d.front(t) * (1 - s / 0.14);
      p[0] -= g.x * f;
      p[1] -= g.y * f;
    }
    return p;
  };
  const [NS, NT] = [220, 28];
  const out = { pos: [], uv: [], idx: [] };
  for (const side of [1, -1])
    patch(
      NS,
      NT,
      side,
      (i, j) => {
        // Closer together at both ends and along the outline, where it is round
        const s = i / NS;
        const t = (1 - Math.cos((j / NT) * Math.PI)) / 2;
        const p = point(s, t);
        const round = Math.pow(1 - Math.pow(Math.abs(t * 2 - 1), d.square), 1 / d.square);
        const ends = Math.pow(1 - Math.pow(Math.abs(s * 2 - 1), 40), 1 / 3);
        const [x, y] = at(p);
        return [x, y, side * d.half * round * ends * (d.form?.(s, t, p) ?? 1), s, t];
      },
      out
    );
  let m = grips.get(name);
  if (!m) {
    const [W, H] = [1024, 320];
    const pic = [0, 1].map(() => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      return { c, g, i: g.createImageData(W, H) };
    });
    for (let x = 0; x < W; x++)
      for (let y = 0; y < H; y++) {
        const t = 1 - y / (H - 1);
        const s = x / (W - 1);
        const [c, h] = d.look(s, t, point(s, t));
        const o = (y * W + x) * 4;
        pic[0].i.data.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], o);
        pic[1].i.data.set([h * 255, h * 255, h * 255, 255], o);
      }
    const [map, bump] = pic.map(({ c, g, i }) => {
      g.putImageData(i, 0, 0);
      const x = new THREE.CanvasTexture(c);
      x.anisotropy = 8;
      return x;
    });
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.6, roughness: rough, metalness: metal });
    studio(m);
    grips.set(name, m);
  }
  return new THREE.Mesh(finishGeo(out), m);
}
const rgb = (n: number): RGB => [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
const blend = (a: RGB, b: RGB, k: number): RGB => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** Hollow for a finger, 1 in the middle, with a crisp rim. */
const scoop = (s: number, mid: number, wide: number, p = 0.8): number => {
  const x = (s - mid) / wide;
  return Math.abs(x) < 1 ? Math.pow(1 - x * x, p) : 0;
};
/** Distance to the line between two points. */
function away(p: P2, a: P2, b: P2): number {
  const [vx, vy] = [b[0] - a[0], b[1] - a[1]];
  const k = Math.min(1, Math.max(0, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(p[0] - a[0] - vx * k, p[1] - a[1] - vy * k);
}
const inside = (p: P2, q: P2[]): boolean =>
  q.every((a, i) => {
    const b = q[(i + 1) % q.length];
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0;
  });
/** Milled cross pattern. */
const checker = (p: P2, w: number): number => Math.abs((((p[0] + p[1]) / w) % 1) - 0.5) + Math.abs((((p[0] - p[1] + 4000) / w) % 1) - 0.5);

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
let shared: { metal: THREE.Material; bright: THREE.Material; dark: THREE.Material; black: THREE.Material } | null = null;
function materials() {
  if (shared) return shared;
  shared = {
    metal: new THREE.MeshStandardMaterial({ color: 0x50575f, roughness: 0.34, metalness: 0.9 }),
    bright: new THREE.MeshStandardMaterial({ color: 0xc9d0d6, roughness: 0.2, metalness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x0c0e11, roughness: 0.6, metalness: 0.4 }),
    black: new THREE.MeshStandardMaterial({ color: 0x16191d, roughness: 0.4, metalness: 0.6 }),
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

const finishes = new Map<string, THREE.Material>();
function finish(kind: number, skin: number): THREE.Material {
  const i = skin in KNIFE_SKINS ? skin : 0;
  const key = `${kind}.${i}`;
  let m = finishes.get(key);
  if (!m) finishes.set(key, (m = paintFinish(i, kind)));
  return m;
}

/** Paints a finish ahead of its first use, which takes longer than a frame. */
export const paintKnife = (kind: number, skin: number): void => void finish(kind, skin);

const K = sheet([850, 450], [-0.629, -0.777], 0.000192);
const F = sheet([800, 625], [-0.762, -0.647], 0.000238);
const B = sheet([775, 545], [-0.715, -0.699], 0.000212);
const smooth = (q: P2[]): P2[] => new THREE.SplineCurve(q.map((p) => new THREE.Vector2(...p))).getPoints(40).map((v): P2 => [v.x, v.y]);
/** Flat outline of the sheet as a shape. */
const cutout = (at: Sheet, pts: P2[]): THREE.Shape => new THREE.Shape(pts.map((p) => new THREE.Vector2(...at(p))));

/** Finishes that leave the inlays of the butterfly grey. */
const PLAIN = [5, 7, 8];

export function buildKnife(kind: number, skin: number): Knife {
  const group = new THREE.Group();
  const m = materials();
  const tint = tinted(skin);
  const steel = finish(kind, skin);

  if (kind === 0) {
    group.add(
      new THREE.Mesh(
        ground(
          {
            back: [[705, 205], [640, 143], [560, 104], [478, 86], [390, 82], [298, 96], [205, 134], [122, 180], [50, 229]],
            edge: [[632, 366], [584, 336], [504, 272], [420, 222], [334, 192], [250, 182], [172, 191], [104, 209], [50, 229]],
            half: 0.0024,
            grind: [0.4, 0.27],
            swedge: [0.17, SWEDGE[0], 0.96],
            plunge: PLUNGE[0],
          }, // prettier-ignore
          K,
          0,
          0
        ),
        steel
      )
    );
    const FINGERS: [number, number][] = [[1 / 6, 0.31], [3 / 6, 0.19], [5 / 6, 0.15]]; // prettier-ignore
    const dish = (s: number, t: number): number => {
      let d = 0;
      for (const [mid] of FINGERS) d = Math.max(d, 1 - Math.pow((s - mid - 0.012) / 0.15, 2) - Math.pow(t / 0.62, 2));
      return d;
    };
    const RIB: P2[] = [[706, 206], [802, 306], [648, 348]]; // prettier-ignore
    group.add(
      grip(
        'karambit',
        {
          back: [[694, 156], [752, 240], [866, 302], [948, 388], [1008, 470], [1064, 560], [1108, 650]],
          belly: [[614, 398], [690, 428], [772, 457], [818, 508], [858, 564], [890, 610], [916, 658]],
          half: 0.0088,
          square: 3.4,
          cut: (s) => {
            let c = 0;
            for (const [mid, deep] of FINGERS) c = Math.max(c, scoop(s, mid, 1 / 6) * deep);
            // Fine notches for the thumb, three big ones before the ring
            let b = s > 0.13 && s < 0.32 ? 0.014 * (0.5 + 0.5 * Math.sin(s * 330)) : 0;
            for (const n of [0.8, 0.875, 0.95]) b = Math.max(b, scoop(s, n, 0.024, 0.5) * 0.09);
            return [c, b];
          },
          front: (t) => 16 * Math.cos(t * Math.PI * 2) * (1 - t * 0.75) + 6,
          form: (s, t, p) => {
            const d = dish(s, t);
            let f = 1 - (d > 0 ? Math.pow(d, 0.62) * 0.5 : 0);
            // Ledge along the back, thinner towards it
            f -= sm(t, 0.74, 0.8) * sm(s, 0.3, 0.36) * 0.16;
            if (inside(p, RIB)) f -= 0.07;
            return f * (1 - 0.12 * s);
          },
          look: (s, t, p) => {
            const d = dish(s, t);
            const n = checker(p, 9);
            let c = rgb(0x343a41);
            let h = 0.5 + n * 0.12;
            if (inside(p, RIB)) {
              const r = Math.sin(((p[0] + p[1] * 0.35) / 5.2) * Math.PI);
              c = blend(rgb(0x14171a), rgb(0x3a4148), r * 0.5 + 0.5);
              h = 0.35 + r * 0.25;
            } else if (d > 0) {
              // The hollows are smooth and a little lighter at the bottom
              c = blend(rgb(0x272c32), rgb(0x5b6570), sm(d, 0, 0.55));
              h = 0.6;
            } else if (t > 0.76 && s > 0.33) c = rgb(0x343a41);
            else c = blend(c, rgb(0x3b4249), n * 0.35);
            return [blend(c, rgb(0x0a0c0e), Math.pow(Math.abs(t * 2 - 1), 7) * 0.45), h];
          },
        }, // prettier-ignore
        K
      )
    );
    // The tang comes out of the grip and ends in the ring, with a hammer point at the corner
    const [cx, cy] = [996, 725];
    const rim: P2[] = [[1108, 664], [1098, 700], [1092, 760], [1089, 829], [1048, 815]]; // prettier-ignore
    for (let a = 1.35; a < 3.95; a += 0.12) rim.push([cx + Math.cos(a) * 96, cy + Math.sin(a) * 96]);
    rim.push([925, 640], [1010, 610], [1090, 630]);
    const ring = cutout(K, rim);
    ring.holes.push(
      new THREE.Path(
        Array.from(
          { length: 48 },
          (_, i) => new THREE.Vector2(...K([cx + Math.cos((i / 48) * TAU) * 73, cy + Math.sin((i / 48) * TAU) * 73]))
        )
      )
    );
    group.add(plate(ring, 0.0082, 0.0014, tint));
    const [hx, hy] = K([cx, cy]);
    const [rx, ry] = K([640, 204]);
    screw(group, rx, ry, 0.0011, 0.0086);
    return { group, blade: null, bite: null, hub: new THREE.Vector3(0, hy, -hx) };
  }

  const blade = new THREE.Group();
  if (kind === 1) {
    const [px, py] = F([622, 503]);
    blade.position.set(0, py, -px);
    blade.add(
      new THREE.Mesh(
        ground(
          {
            back: [[650, 452], [612, 396], [530, 360], [440, 306], [352, 244], [276, 180], [216, 118], [169, 60]],
            edge: [[616, 552], [568, 540], [478, 476], [382, 398], [306, 322], [246, 245], [201, 160], [169, 60]],
            half: 0.0021,
            grind: [0.46, 0.5],
            swedge: [0.26, SWEDGE[1], 0.97],
            plunge: PLUNGE[1],
            teeth: [0.165, 0.43, 5, 0.2],
          }, // prettier-ignore
          F,
          px,
          py
        ),
        steel
      )
    );
    const [sx, sy] = F([594, 413]);
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.0021, 0.003, 0.0105, 20).rotateZ(Math.PI / 2), m.bright);
    stud.position.set(0, sy - py, -(sx - px));
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0012, 0.0012, 0.0109, 12).rotateZ(Math.PI / 2), m.dark);
    cap.position.copy(stud.position);
    blade.add(stud, cap);
    group.add(blade);
    const SLOTS: P2[] = [[727, 552], [761, 560], [796, 592], [829, 622], [866, 640], [903, 666]]; // prettier-ignore
    const groove = (p: P2): number => {
      let d = 99;
      for (const [x, y] of SLOTS) d = Math.min(d, away(p, [x - 2, y - 27], [x + 2, y + 27]));
      return 1 - sm(d, 6, 10);
    };
    const lock = (p: P2): number => away(p, [670, 487], [702, 511]);
    group.add(
      grip(
        'flip',
        {
          back: [[610, 438], [684, 447], [754, 484], [826, 535], [882, 576], [976, 668], [1018, 832]],
          belly: [[594, 572], [645, 588], [694, 605], [738, 640], [782, 675], [886, 726], [960, 840]],
          half: 0.0076,
          square: 3.2,
          cut: (s) => [
            Math.max(scoop(s, 1 / 6, 1 / 6) * 0.21, scoop(s, 0.5, 1 / 6) * 0.19),
            s > 0.02 && s < 0.13 ? 0.012 * (0.5 + 0.5 * Math.sin(s * 420)) : 0,
          ],
          front: (t) => 14 * Math.sin(t * Math.PI),
          form: (s, _t, p) => (1 - groove(p) * 0.17 - (1 - sm(lock(p), 13, 16)) * 0.1) * (1 - 0.1 * s),
          look: (_s, t, p) => {
            const n = checker(p, 11);
            const g = groove(p);
            let c = blend(rgb(0x59614f), rgb(0x868e76), n * 0.75);
            c = blend(c, rgb(0x474d3f), g * 0.75);
            let h = 0.45 + n * 0.22 - g * 0.3;
            const l = lock(p);
            if (l < 12) [c, h] = [rgb(0x07080a), 0.2];
            else if (l < 16) [c, h] = [rgb(0x9aa1a6), 0.6];
            for (const q of [[625, 459], [826, 578], [943, 676], [946, 707], [964, 719]] as P2[]) // prettier-ignore
              if (Math.hypot(p[0] - q[0], p[1] - q[1]) < (q[1] > 690 ? 4 : 7)) [c, h] = [rgb(0x0b0d0b), 0.1];
            return [blend(c, rgb(0x24281f), Math.pow(Math.abs(t * 2 - 1), 7) * 0.6), h];
          },
        }, // prettier-ignore
        F
      )
    );
    // Liner and spacer show along the back
    const rim = smooth([[610, 436], [684, 445], [756, 481], [828, 532], [885, 573], [979, 666], [1020, 832]]); // prettier-ignore
    group.add(plate(cutout(F, [...rim, [984, 834], [950, 730], [880, 640], [780, 570], [690, 520]]), 0.0052, 0.0004, tint, 0, 1));
    const [qx, qy] = F([668, 485]);
    screw(group, qx, qy, 0.0028, 0.0078);
    screw(group, px, py, 0.0036, 0.0076);
    const [ex, ey] = F([977, 800]);
    screw(group, ex, ey, 0.0021, 0.0062);
    return { group, blade, bite: null, hub: new THREE.Vector3(0, 0, 0) };
  }

  // Safe handle on the side of the back, bite handle on the side of the edge
  const [ax, ay] = B([578, 345]);
  const [bx, by] = B([510, 371]);
  blade.position.set(0, ay, -ax);
  blade.add(
    new THREE.Mesh(
      ground(
        {
          back: [[590, 372], [524, 299], [430, 254], [342, 193], [288, 139], [204, 123], [138, 90], [78, 37]],
          edge: [[500, 400], [470, 362], [412, 328], [320, 273], [235, 226], [152, 180], [102, 116], [78, 37]],
          half: 0.0023,
          grind: [0.36, 0.34],
          swedge: [0.12, SWEDGE[2], 0.98],
          plunge: PLUNGE[2],
          teeth: [0.16, 0.285, 3, 0.16],
        }, // prettier-ignore
        B,
        ax,
        ay
      ),
      steel
    )
  );
  const stops = (KNIFE_SKINS[skin] ?? KNIFE_SKINS[0]).stops;
  const stone = PLAIN.includes(skin) ? rgb(0x9a9d92) : rgb(parseInt(stops[stops.length >> 1].slice(1), 16));
  const bar = (safe: boolean): THREE.Mesh => {
    // Round spots, long inlays
    const holes: P2[] = safe ? [[738, 440], [775, 464], [1007, 705], [1037, 742]] : [[639, 442], [673, 463], [925, 689], [947, 723]]; // prettier-ignore
    const lane = (s: number, t: number): number => {
      const long = Math.max(0, Math.abs(s - (safe ? 0.585 : 0.56)) - 0.19) * (safe ? 8.4 : 8.8);
      let d = Math.hypot(long, t - 0.5) / 0.27;
      if (!safe) d = Math.min(d, Math.hypot(Math.max(0, Math.abs(s - 0.1) - 0.05) * 8.8, t - 0.52) / 0.2);
      return d;
    };
    return grip(
      `${safe ? 'safe' : 'bite'}.${PLAIN.includes(skin) ? 'plain' : skin}`,
      {
        back: safe
          ? [[600, 330], [690, 392], [800, 455], [890, 535], [968, 625], [1032, 704], [1078, 782]]
          : [[545, 366], [642, 428], [732, 488], [822, 563], [902, 648], [966, 728], [1016, 800]],
        belly: safe
          ? [[572, 372], [650, 431], [738, 487], [828, 561], [907, 646], [972, 727], [1021, 799]]
          : [[500, 404], [580, 460], [665, 512], [755, 580], [830, 655], [890, 738], [938, 824]],
        half: 0.0062,
        square: 4,
        cut: (s) => [0, safe && s > 0.07 && s < 0.2 ? 0.07 * (0.5 + 0.5 * Math.sin(s * 330)) : 0],
        form: (s, t) => 1 - (1 - sm(Math.abs(lane(s, t) - 1.06), 0.03, 0.1)) * 0.12 - s * 0.05,
        look: (s, t, p) => {
          const l = lane(s, t);
          let c = blend(rgb(0x23282d), rgb(0x3b4147), Math.pow(Math.abs(t * 2 - 1), 5));
          let h = 0.5;
          if (l < 1) {
            // Stone inlay with thin cracks
            const v = Math.abs(Math.sin(p[0] * 0.045 + Math.sin(p[1] * 0.05) * 1.7) + Math.sin(p[1] * 0.031 + p[0] * 0.012));
            c = blend(stone, blend(stone, [1, 1, 1], 0.2), 0.5 + 0.5 * Math.sin(p[0] * 0.021 + p[1] * 0.034));
            c = blend(c, blend(stone, [0, 0, 0], 0.5), 1 - sm(v, 0.01, 0.07));
            h = 0.7;
          } else if (l < 1.14) [c, h] = [rgb(0x050607), 0.15];
          for (const q of holes) {
            const r = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (r < 9) [c, h] = [rgb(0x020303), 0];
            else if (r < 11.5) [c, h] = [rgb(0x4b5258), 0.6];
          }
          return [c, h];
        },
      }, // prettier-ignore
      B,
      0.42,
      0.55
    );
  };
  /** Round eye that holds the pin, with its screw. */
  const eye = (to: THREE.Object3D, x: number, y: number) => {
    for (const s of [1, -1]) {
      const e = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.0034], [0.0066, 0.0034], [0.0076, 0.0024], [0.0076, 0]].map((q) => new THREE.Vector2(...(q as P2))), 36).rotateZ((-s * Math.PI) / 2), m.black); // prettier-ignore
      e.position.set(s * 0.0027, y, -x);
      to.add(e);
    }
    screw(to, x, y, 0.0026, 0.0063);
  };
  group.add(bar(true));
  eye(group, ax, ay);
  const bite = new THREE.Group();
  bite.position.set(0, by - ay, -(bx - ax));
  const low = new THREE.Group();
  low.position.set(0, -by, bx);
  low.add(bar(false));
  eye(low, bx, by);
  // Hook below the pivot, and the latch at the end
  const hook: P2[] = [[545, 402], [514, 406], [493, 419], [480, 441], [476, 462], [484, 474], [489, 453], [501, 435], [520, 427], [545, 430]]; // prettier-ignore
  low.add(plate(cutout(B, smooth(hook)), 0.0036, 0.0006, m.bright, 0, 1));
  const [lx, ly] = B([1000, 825]);
  const [tx, ty] = B([1039, 855]);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0011, 0.021, 10).rotateX(Math.PI / 2), m.metal);
  rod.position.set(0, ly, -lx);
  rod.rotation.x = -Math.atan2(ty - ly, tx - lx);
  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.0074, 14), m.metal);
  knob.position.set(0, ty, -tx);
  low.add(rod, knob);
  const [ex, ey] = B([975, 790]);
  screw(low, ex, ey, 0.0021, 0.006);
  bite.add(low);
  blade.add(bite);
  group.add(blade);
  return { group, blade, bite, hub: new THREE.Vector3(0, 0, 0) };
}
