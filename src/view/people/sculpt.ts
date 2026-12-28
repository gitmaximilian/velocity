import { mix, type Net, cast } from './clay';
import { BONES, slot, type Bone, type Look, type Piece } from './parts';
import { CREW } from './crew';
import { MADE, type GearId } from './gear';
import { UNDEAD } from './undead';

const { min, max } = Math;

export interface Body {
  pos: Float32Array;
  nor: Float32Array;
  /** Two materials, how much of the second and how much trim. */
  slots: Uint8Array;
  /** Light that reaches a spot, 0 to 255. */
  shade: Uint8Array;
  /** Place on the printed sheet and how much of it shows. */
  print: Float32Array;
  bone: Uint8Array;
  weight: Uint8Array;
  idx: Uint32Array;
}

export type Level = 0 | 1 | 2;
/** Bodies, and what some of them wear on top. */
export type Shape = Look | GearId;
const MAKE: Record<Shape, (cell: number) => Piece[]> = { ...CREW, ...UNDEAD, ...MADE };

/** Drops what nobody can see, like legs inside shorts. */
function prune(q: Net, hidden: (x: number, y: number, z: number) => boolean): void {
  const n = q.pos.length / 3;
  const gone = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (hidden(q.pos[i * 3], q.pos[i * 3 + 1], q.pos[i * 3 + 2])) gone[i] = 1;
  const at = new Int32Array(n).fill(-1);
  const idx: number[] = [];
  const keep: number[] = [];
  for (let i = 0; i < q.idx.length; i += 3) {
    if (gone[q.idx[i]] && gone[q.idx[i + 1]] && gone[q.idx[i + 2]]) continue;
    for (let j = i; j < i + 3; j++) {
      const v = q.idx[j];
      if (at[v] < 0) at[v] = keep.push(v) - 1;
      idx.push(at[v]);
    }
  }
  const pick = (a: Float32Array): Float32Array => {
    const b = new Float32Array(keep.length * 3);
    keep.forEach((v, i) => b.set(a.subarray(v * 3, v * 3 + 3), i * 3));
    return b;
  };
  q.pos = pick(q.pos);
  q.nor = pick(q.nor);
  q.idx = Uint32Array.from(idx);
}

/** Builds one body. Level 0 is for close by, 1 for across the street, 2 for far away. */
export function sculpt(who: Shape, level: Level): Body {
  const c = [0.0112, 0.018, 0.031][level];
  const parts = MAKE[who](c);
  const nets = parts.map((p) => cast(p.f, p.lo, p.hi, p.cell));
  // How deep a spot lies in the other parts, up to `most` outside
  const near = (x: number, y: number, z: number, most: number, skip = -1): number => {
    let d = most;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (i === skip || x < p.lo[0] || y < p.lo[1] || z < p.lo[2] || x > p.hi[0] || y > p.hi[1] || z > p.hi[2]) continue;
      const o = p.f(x, y, z);
      if (o < d) d = o;
    }
    return d;
  };
  nets.forEach((q, i) => prune(q, (x, y, z) => near(x, y, z, 1, i) < -0.007));
  const n = nets.reduce((s, q) => s + q.pos.length / 3, 0);
  const m = nets.reduce((s, q) => s + q.idx.length, 0);
  const out: Body = {
    pos: new Float32Array(n * 3),
    nor: new Float32Array(n * 3),
    slots: new Uint8Array(n * 4),
    shade: new Uint8Array(n),
    print: new Float32Array(n * 3),
    bone: new Uint8Array(n * 4),
    weight: new Uint8Array(n * 4),
    idx: new Uint32Array(m),
  };
  let v = 0;
  let t = 0;
  const w = new Float32Array(BONES.length);
  const put = (b: Bone, k: number): void => {
    w[BONES.indexOf(b)] += k;
  };
  nets.forEach((q, i) => {
    const p = parts[i];
    for (let k = 0; k < q.idx.length; k++) out.idx[t++] = q.idx[k] + v;
    for (let k = 0; k < q.pos.length; k += 3, v++) {
      const [x, y, z] = [q.pos[k], q.pos[k + 1], q.pos[k + 2]];
      const [nx, ny, nz] = [q.nor[k], q.nor[k + 1], q.nor[k + 2]];
      out.pos.set([x, y, z], v * 3);
      out.nor.set([nx, ny, nz], v * 3);
      const a = p.paint(x, y, z);
      const [one, two, d = 1, trim = 1] = typeof a === 'string' ? [a, a] : a;
      const cover = (k: number): number => Math.round(min(1, max(0, 0.5 - k / (p.cell * 3))) * 255);
      out.slots.set([slot(one), slot(two), cover(d), cover(trim)], v * 4);
      // How open a spot is: what lies in front of it, looked at in two steps
      let open = 1;
      for (const [h, s] of [
        [0.014, 0.5],
        [0.05, 0.5],
      ]) {
        const d = near(x + nx * h, y + ny * h, z + nz * h, h);
        open -= s * min(1, max(0, 1 - d / h));
      }
      out.shade[v] = Math.round(mix(0.42, 1, open) * 255);
      if (p.print) out.print.set(p.print(x, y, z, nx, ny, nz), v * 3);
      // Four strongest bones, adding up to one
      w.fill(0);
      p.bind(x, y, z, put);
      let sum = 0;
      const best = [0, 0, 0, 0];
      const own = [0, 0, 0, 0];
      for (let j = 0; j < 4; j++) {
        let b = 0;
        for (let e = 1; e < w.length; e++) if (w[e] > w[b]) b = e;
        best[j] = b;
        own[j] = w[b];
        sum += w[b];
        w[b] = 0;
      }
      let left = 255;
      for (let j = 3; j >= 0; j--) {
        const e = j ? Math.round((own[j] / sum) * 255) : left;
        out.bone[v * 4 + j] = best[j];
        out.weight[v * 4 + j] = e;
        left -= e;
      }
    }
  });
  return out;
}
