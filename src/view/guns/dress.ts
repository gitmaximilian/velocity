import type { Baker, Paint } from '../../maps/Baker';
import { INK, STEEL, type Gun } from './Gun';
import type { Pt } from './Mesher';

/**
 * Small things that make a gun look built instead of cast: covers with screws, engraved lines, a type plate, grip ribs.
 * They look for flat, free spots by themselves, so every gun gets them where they fit.
 */

/** Size of a cell of the side view, in metres. */
const C = 0.001;

/** Side view of the gun: how far out it reaches in each cell, and how bright it is there. */
class Side {
  f0 = 9;
  y0 = 9;
  nx = 0;
  ny = 0;
  x!: Float32Array;
  /** Brightness, or -1 on wood. */
  l!: Float32Array;
  constructor(b: Baker, s: number) {
    const { pos, col, ext, n } = b.painted();
    let f1 = -9;
    let y1 = -9;
    for (let i = 0; i < n; i++) {
      this.f0 = Math.min(this.f0, -pos[i * 3 + 2]);
      f1 = Math.max(f1, -pos[i * 3 + 2]);
      this.y0 = Math.min(this.y0, pos[i * 3 + 1]);
      y1 = Math.max(y1, pos[i * 3 + 1]);
    }
    if (!n) return;
    this.nx = Math.ceil((f1 - this.f0) / C) + 1;
    this.ny = Math.ceil((y1 - this.y0) / C) + 1;
    this.x = new Float32Array(this.nx * this.ny);
    this.l = new Float32Array(this.nx * this.ny);
    for (let i = 0; i < n; i += 3) {
      const o = i * 3;
      const ax = (-pos[o + 2] - this.f0) / C;
      const ay = (pos[o + 1] - this.y0) / C;
      const bx = (-pos[o + 5] - this.f0) / C;
      const by = (pos[o + 4] - this.y0) / C;
      const cx = (-pos[o + 8] - this.f0) / C;
      const cy = (pos[o + 7] - this.y0) / C;
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(d) < 1e-6) continue;
      const light = ext[i * 4 + 3] < -1.5 ? -1 : col[o] * 0.3 + col[o + 1] * 0.6 + col[o + 2] * 0.1;
      for (let v = Math.ceil(Math.min(ay, by, cy)); v <= Math.max(ay, by, cy); v++)
        for (let u = Math.ceil(Math.min(ax, bx, cx)); u <= Math.max(ax, bx, cx); u++) {
          const p = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / d;
          const q = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / d;
          if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
          const x = s * (p * pos[o] + q * pos[o + 3] + (1 - p - q) * pos[o + 6]);
          const k = v * this.nx + u;
          if (x <= this.x[k]) continue;
          this.x[k] = x;
          this.l[k] = light;
        }
    }
  }
  /** Flat free spot of this size closest to `f`, taken at once. */
  find(f: number, y: number, w: number, h: number, wood: boolean): { f: number; y: number; x: number; l: number } | null {
    const W = Math.ceil(w / C);
    const H = Math.ceil(h / C);
    let best = -1;
    let near = 0.11;
    for (let v = 1; v + H < this.ny; v += 1)
      for (let u = 1; u + W < this.nx; u += 2) {
        const k = v * this.nx + u;
        const x = this.x[k];
        if (x < 0.008) continue;
        const d = Math.abs(this.f0 + (u + W / 2) * C - f) + Math.abs(this.y0 + (v + H / 2) * C - y) * 1.6;
        if (d >= near || !this.flat(k, W, H, x, wood)) continue;
        near = d;
        best = k;
      }
    if (best < 0) return null;
    const x = this.x[best];
    const l = this.l[best];
    for (let j = 0; j <= H; j++) this.x.fill(0, best + j * this.nx, best + j * this.nx + W + 1);
    return { f: this.f0 + ((best % this.nx) + W / 2) * C, y: this.y0 + (Math.floor(best / this.nx) + H / 2) * C, x, l };
  }
  private flat(k: number, W: number, H: number, x: number, wood: boolean): boolean {
    for (let j = 0; j <= H; j++)
      for (let i = 0; i <= W; i++) {
        const c = k + j * this.nx + i;
        if (Math.abs(this.x[c] - x) > 0.00012 || (!wood && this.l[c] < 0)) return false;
      }
    return true;
  }
}

const rect = (f: number, y: number, w: number, h: number, r: number): Pt[] => [
  [f - w / 2, y - h / 2, r],
  [f + w / 2, y - h / 2, r],
  [f + w / 2, y + h / 2, r],
  [f - w / 2, y + h / 2, r],
];
const DARK: Paint = { c: 0x1a1e23, r: 0.7 };
const PALE: Paint = { c: 0xb9c3cb, r: 0.6 };
const PLATE: Paint = { c: 0x9aa4ac, r: 0.3, m: 0.85 };

export function dress(g: Gun, into: Baker, name: string, small: boolean): void {
  let seed = 7;
  for (const ch of name) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const no = String(1000 + (seed % 9000));
  for (const s of [-1, 1] as const) {
    const side = new Side(into, s);
    if (!side.nx) continue;
    const thin = (p: Paint, pts: Pt[], x: number, up: number, holes?: Pt[][]) =>
      g.prof(p, pts, 0.0012, { x: s * (x + up - 0.0006), bevel: 0, into, holes });
    const screw = (f: number, y: number, x: number, r: number) => {
      g.disc(STEEL, s, f, y, x + 0.0007, r, 12, into, 0.0012);
      g.disc(INK, s, f, y, x + 0.0009, r * 0.52, 6, into, 0.0005);
    };
    const text = (t: string, h: number, f: number, y: number) => {
      const w = ((t.length * 2.9 - 0.9) * h) / 4;
      const at = side.find(f, y, w + 0.004, h + 0.003, true);
      if (at) g.print(t, at.f, at.y, at.x, h, at.l > 0.22 ? DARK : PALE, s, into);
    };
    if (small) {
      text('VELOCITY', 0.0036, 0.06, 0.04);
      text(no, 0.003, 0.02, 0.03);
      continue;
    }
    // Cover with a groove around it and a screw in each corner
    for (const [f, w, h] of [
      [0.12, 0.052, 0.018],
      [-0.05, 0.036, 0.014],
      [0.02, 0.03, 0.012],
    ]) {
      const at = side.find(f, 0.03, w + 0.004, h + 0.004, false);
      if (!at) continue;
      thin(INK, rect(at.f, at.y, w + 0.0016, h + 0.0016, 0.003), at.x, 0.0003, [rect(at.f, at.y, w, h, 0.0026)]);
      for (const u of [-1, 1]) for (const v of [-1, 1]) screw(at.f + u * (w / 2 - 0.004), at.y + v * (h / 2 - 0.004), at.x, 0.0018);
      break;
    }
    // Type plate, riveted
    const at = side.find(0.08, 0.01, 0.026, 0.011, false);
    if (at) {
      thin(PLATE, rect(at.f, at.y, 0.023, 0.008, 0.001), at.x, 0.0005);
      g.print(`VA ${no}`, at.f, at.y + 0.0014, at.x + 0.0004, 0.0026, DARK, s, into);
      for (let i = 0, f = -0.0092; f < 0.009; i++) {
        const w = 0.0005 + ((seed >> (i % 24)) & 1) * 0.0006;
        g.box(DARK, s * (at.x + 0.0005), at.y - 0.0021, at.f + f + w / 2, 0.0003, 0.0019, w, { bevel: 0, into });
        f += w + 0.0006 + ((seed >> ((i + 9) % 24)) & 1) * 0.0005;
      }
    }
    text('VELOCITY WORKS', 0.0036, -0.02, 0.03);
    text('SAFE BEFORE LOADING', 0.0022, 0.16, 0.03);
    // Engraved ribs on what is left
    for (const f of [-0.22, 0.25]) {
      const r = side.find(f, 0.01, 0.03, 0.013, false);
      if (r)
        for (let i = 0; i < 6; i++) {
          const c = r.f - 0.0115 + i * 0.0046;
          thin(
            INK,
            [
              [c - 0.0019, r.y - 0.005],
              [c - 0.0005, r.y - 0.005],
              [c + 0.0019, r.y + 0.005],
              [c + 0.0005, r.y + 0.005],
            ],
            r.x,
            0.0002
          );
        }
    }
    for (const f of [0.17, 0.0, -0.09, -0.28]) {
      const q = side.find(f, 0.01, 0.008, 0.008, true);
      if (q) screw(q.f, q.y, q.x, 0.0026);
    }
  }
}
