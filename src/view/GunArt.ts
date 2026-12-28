import { Rng } from '../core/Rng';

/**
 * Paintings for the guns. Every picture is drawn by the code below, wide enough for the side of one gun: x runs from
 * the shoulder to the muzzle, y from the top down. The unit is a millimetre of the gun.
 */
export interface Sheet {
  c: CanvasRenderingContext2D;
  /** Size in millimetres. */
  w: number;
  h: number;
  /** Middle of the receiver: the place for the main motif. */
  x: number;
  y: number;
  /** Colours of this skin, first the ground. */
  p: string[];
  r: Rng;
}
type P2 = [number, number];
type RGB = [number, number, number];

const TAU = Math.PI * 2;
const rgb = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const ease = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mixed = (a: string, b: string, k: number): string => {
  const [p, q] = [rgb(a), rgb(b)];
  return `rgb(${p.map((v, i) => Math.round(lerp(v, q[i], k))).join(' ')})`;
};
const ramp = (stops: RGB[], t: number): RGB => {
  const v = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(v);
  const k = ease(0, 1, v - i);
  return [0, 1, 2].map((n) => lerp(stops[i][n], stops[i + 1][n], k)) as RGB;
};
const hash = (x: number, y: number): number => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = ease(0, 1, x - xi);
  const v = ease(0, 1, y - yi);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
function cloud(x: number, y: number, n = 4): number {
  let s = 0;
  let k = 0.5;
  for (let i = 0; i < n; i++) {
    s += noise(x, y) * k;
    x = x * 2.03 + 11.7;
    y = y * 2.03 + 5.3;
    k /= 2;
  }
  return s / (1 - Math.pow(0.5, n));
}

/** Fills the sheet point by point, for everything that is not made of strokes. */
function points(s: Sheet, f: (x: number, y: number) => RGB): void {
  const W = 640;
  const H = Math.max(8, Math.round((W * s.h) / s.w));
  const k = document.createElement('canvas');
  k.width = W;
  k.height = H;
  const c = k.getContext('2d')!;
  const img = c.createImageData(W, H);
  for (let j = 0, o = 0; j < H; j++)
    for (let i = 0; i < W; i++, o += 4) {
      const q = f((i / W) * s.w, (j / H) * s.h);
      img.data[o] = q[0];
      img.data[o + 1] = q[1];
      img.data[o + 2] = q[2];
      img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  s.c.imageSmoothingQuality = 'high';
  s.c.drawImage(k, 0, 0, s.w, s.h);
}
const fill = (s: Sheet, color: string | CanvasGradient): void => {
  s.c.fillStyle = color;
  s.c.fillRect(0, 0, s.w, s.h);
};
function shape(c: CanvasRenderingContext2D, pts: P2[], color: string | CanvasGradient | null, line?: string, width = 0.8): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.lineJoin = 'round';
    c.stroke();
  }
}
/** Closed soft outline through points. */
function soft(c: CanvasRenderingContext2D, pts: P2[], color: string | CanvasGradient | null, line?: string, width = 0.8): void {
  const n = pts.length;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const m: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (!i) c.moveTo((pts[n - 1][0] + a[0]) / 2, (pts[n - 1][1] + a[1]) / 2);
    c.quadraticCurveTo(a[0], a[1], m[0], m[1]);
  }
  c.closePath();
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = width;
    c.stroke();
  }
}
function line(c: CanvasRenderingContext2D, pts: P2[], color: string, width: number, cap: CanvasLineCap = 'round'): void {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = cap;
  c.lineJoin = 'round';
  c.stroke();
}
function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string | CanvasGradient): void {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
const ring = (c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, width: number, a = 0, b = TAU): void => {
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
};
function radial(s: Sheet, x: number, y: number, r: number, inner: string, outer: string): CanvasGradient {
  const g = s.c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}
function along(s: Sheet, stops: string[], tilt = 0.15): CanvasGradient {
  const g = s.c.createLinearGradient(0, 0, s.w, s.h * tilt * 4);
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
  return g;
}
function halftone(s: Sheet, color: string, step: number, size: (x: number, y: number) => number): void {
  s.c.fillStyle = color;
  s.c.beginPath();
  for (let j = 0, y = 0; y < s.h + step; j++, y += step * 0.866)
    for (let x = j % 2 ? step / 2 : 0; x < s.w + step; x += step) {
      const r = size(x, y) * step * 0.62;
      if (r < 0.15) continue;
      s.c.moveTo(x + r, y);
      s.c.arc(x, y, r, 0, TAU);
    }
  s.c.fill();
}
function splash(s: Sheet, x: number, y: number, r: number, color: string): void {
  const n = 18;
  soft(
    s.c,
    Array.from({ length: n }, (_, i): P2 => {
      const a = (i / n) * TAU;
      const k = r * (i % 2 ? s.r.range(0.5, 0.75) : s.r.range(0.9, 1.5));
      return [x + Math.cos(a) * k, y + Math.sin(a) * k];
    }),
    color
  );
  for (let i = 0; i < 9; i++) {
    const a = s.r.range(0, TAU);
    const d = r * s.r.range(1.3, 2.2);
    dot(s.c, x + Math.cos(a) * d, y + Math.sin(a) * d, r * s.r.range(0.04, 0.14), color);
  }
}

// ---- the paintings ----------------------------------------------------------

/** Colours running into each other along the barrel. */
function fade(s: Sheet): void {
  const stops = s.p.map(rgb);
  points(s, (x, y) => {
    const t = (x / s.w) * 1.06 + (y / s.h - 0.5) * 0.24 + (cloud(x * 0.012, y * 0.02, 2) - 0.5) * 0.14;
    const q = ramp(stops, t);
    const k = 0.94 + 0.1 * Math.sin((x * 0.35 + y) * 0.09);
    return [q[0] * k, q[1] * k, q[2] * k];
  });
}
/** Sheets of coloured wood glued together and sanded through. */
function laminate(s: Sheet): void {
  const stops = s.p.map(rgb);
  const n = stops.length;
  const seed = s.r.range(0, 90);
  points(s, (x, y) => {
    const v = y * 0.34 + cloud(x * 0.011 + seed, y * 0.018, 3) * 17 + Math.sin(x * 0.012) * 2.2;
    const i = Math.floor(v);
    const e = v - i;
    const a = stops[((i % n) + n) % n];
    const b = stops[(((i + 1) % n) + n) % n];
    const k = ease(0.86, 1, e);
    const grain = 0.86 + 0.2 * noise(x * 0.09, y * 2.6 + i * 7) - 0.16 * ease(0.1, 0, e);
    return [0, 1, 2].map((c) => lerp(a[c], b[c], k) * grain) as RGB;
  });
}
/** Colours of steel that has been heated and quenched. */
function patina(s: Sheet): void {
  const stops = s.p.map(rgb);
  const seed = s.r.range(0, 200);
  points(s, (x, y) => {
    const q = cloud(x * 0.012 + seed, y * 0.015, 4);
    const w = cloud(x * 0.009 + q * 2.6, y * 0.013 + seed, 5);
    const t = ease(0.24, 0.76, w);
    const c = ramp(stops, t);
    const k = 0.82 + 0.3 * cloud(x * 0.16, y * 0.16, 2) + ease(0.03, 0, Math.abs((t * stops.length) % 1) - 0.0) * 0.1;
    return [c[0] * k, c[1] * k, c[2] * k];
  });
}
/** Stirred smoke with stars in it. */
function nebula(s: Sheet): void {
  const stops = s.p.map(rgb);
  const seed = s.r.range(0, 200);
  points(s, (x, y) => {
    const a = cloud(x * 0.014 + seed, y * 0.018, 4);
    const b = cloud(x * 0.014 + a * 3.4, y * 0.018 + a * 2.2 + seed, 5);
    const c = ramp(stops, ease(0.22, 0.78, b));
    const vein = ease(0.035, 0, Math.abs(cloud(x * 0.02 + b * 2.6 + seed, y * 0.026, 4) - 0.5)) * 0.55;
    const hi = stops[stops.length - 1];
    return [0, 1, 2].map((i) => Math.min(255, c[i] + hi[i] * vein)) as RGB;
  });
  for (let i = 0; i < s.w * 0.5; i++)
    dot(s.c, s.r.range(0, s.w), s.r.range(0, s.h), s.r.next() ** 4 * 0.9 + 0.12, `rgb(255 255 255 / ${s.r.range(0.4, 1).toFixed(2)})`);
}
/** Lines of equal height on a map of mountains nobody has climbed. */
function topo(s: Sheet): void {
  const [g, a, b] = s.p.map(rgb);
  const seed = s.r.range(0, 200);
  points(s, (x, y) => {
    const v = cloud(x * 0.013 + seed, y * 0.018, 3) * 17;
    const e = Math.abs(v - Math.round(v));
    const d =
      Math.hypot(cloud(x * 0.013 + 0.01 + seed, y * 0.018, 3) * 17 - v, cloud(x * 0.013 + seed, y * 0.018 + 0.01, 3) * 17 - v) * 1.1 + 0.02;
    const major = Math.round(v) % 4 === 0;
    const k = ease(major ? 1.3 : 0.75, major ? 0.8 : 0.35, e / d);
    const t = Math.floor(v) % 8 === 5 ? 0.9 : 0;
    const ground = [0, 1, 2].map((i) => lerp(g[i], b[i], t)) as RGB;
    return [0, 1, 2].map((i) => lerp(ground[i], a[i], k)) as RGB;
  });
}
/** Carbon cloth with a few lines that know where they are going. */
function redline(s: Sheet): void {
  const { c, p } = s;
  fill(s, p[0]);
  c.globalAlpha = 0.5;
  for (let j = 0, y = 0; y < s.h; j++, y += 2)
    for (let i = 0, x = 0; x < s.w; i++, x += 2) {
      c.fillStyle = (i + j) % 4 < 2 ? 'rgb(255 255 255 / .07)' : 'rgb(0 0 0 / .4)';
      c.fillRect(x, y, 2, 2);
    }
  c.globalAlpha = 1;
  const run = (y0: number, jog: number, at: number, color: string, w: number): void => {
    const pts: P2[] = [[-5, y0]];
    let y = y0;
    for (const k of [at, at + s.w * 0.27, at + s.w * 0.52]) {
      pts.push([k, y]);
      y += jog;
      pts.push([k + Math.abs(jog), y]);
      jog = -jog;
    }
    pts.push([s.w + 5, y]);
    line(c, pts, color, w, 'butt');
  };
  const m = s.y;
  shape(
    c,
    [
      [0, m + 13],
      [s.x - 20, m + 13],
      [s.x + 4, m - 11],
      [s.w, m - 11],
      [s.w, m - 5],
      [s.x + 7, m - 5],
      [s.x - 17, m + 19],
      [0, m + 19],
    ],
    p[1]
  );
  run(m - 18, 9, s.w * 0.16, p[1], 1.4);
  run(m + 27, -10, s.w * 0.3, p[1], 1.2);
  run(m - 1, 12, s.w * 0.1, p[2], 0.8);
  run(m + 40, 11, s.w * 0.2, p[1], 0.9);
  run(m - 25, 8, s.w * 0.38, p[2], 0.7);
}
/** Hull plates: a calm ground, large black cuts, loud wedges. */
function panels(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  const slab = (x: number, w: number, y0: number, y1: number, color: string, k = 0.62): void =>
    shape(
      c,
      [
        [x, y1],
        [x + w, y1],
        [x + w + (y1 - y0) * k, y0],
        [x + (y1 - y0) * k, y0],
      ],
      color
    );
  const m = s.y;
  // One dark mass behind the hand, one at the front, both with a loud edge
  for (const [u, v] of [
    [-0.05, 0.13],
    [0.72, 0.4],
  ])
    slab(s.w * u, s.w * v, -20, s.h + 20, p[1]);
  slab(s.w * 0.72 - 13, 8, -20, s.h + 20, p[2]);
  slab(s.w * 0.08 + 13, 4, -20, s.h + 20, p[2]);
  // A stepped band through the middle joins them
  shape(
    c,
    [
      [0, m + 4],
      [s.x - 30, m + 4],
      [s.x - 14, m - 14],
      [s.x + 40, m - 14],
      [s.x + 56, m + 2],
      [s.w, m + 2],
      [s.w, m + 13],
      [s.x + 50, m + 13],
      [s.x + 34, m - 3],
      [s.x - 8, m - 3],
      [s.x - 24, m + 15],
      [0, m + 15],
    ],
    p[1]
  );
  shape(
    c,
    [
      [s.x - 6, m + 2],
      [s.x + 31, m + 2],
      [s.x + 46, m + 17],
      [s.x + 46, m + 60],
      [s.x - 40, m + 60],
      [s.x - 22, m + 18],
    ],
    p[2]
  );
  shape(
    c,
    [
      [s.x - 40, m + 74],
      [s.x + 60, m + 74],
      [s.x + 46, m + 96],
      [s.x - 54, m + 96],
    ],
    p[1]
  );
  // Seams, bolts, service marks
  for (let i = 0; i < 26; i++) {
    const x = r.range(0, s.w);
    const y = r.range(0, s.h);
    const l = r.range(12, 46);
    line(
      c,
      [
        [x, y],
        [x + l, y],
        [x + l + 5, y - 8],
      ],
      i % 3 ? 'rgb(0 0 0 / .32)' : 'rgb(255 255 255 / .3)',
      0.45,
      'butt'
    );
  }
  for (let i = 0; i < 34; i++) {
    const [x, y] = [r.range(0, s.w), r.range(0, s.h)];
    if (i % 2) dot(c, x, y, 0.8, 'rgb(0 0 0 / .5)');
    else for (let k = 0; k < 4; k++) c.fillRect(x + k * 1.8, y, k % 2 ? 0.7 : 1.1, 3);
  }
  for (let i = 0; i < 7; i++) slab(s.x + 88 + i * 6, 3, m + 8, m + 15, p[2]);
}
/** White like porcelain with the marks of a printer that ran off on its own. */
function print(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  const m = s.y;
  const k = p[1];
  c.fillStyle = k;
  c.fillRect(s.x - 24, m - 40, 34, 90);
  shape(
    c,
    [
      [s.x + 128, -5],
      [s.x + 172, -5],
      [s.x + 146, s.h + 5],
      [s.x + 102, s.h + 5],
    ],
    k
  );
  c.fillRect(0, m + 15, s.x - 70, 40);
  // Bars, rulers, crosses, circles
  const bars = (x: number, y: number, w: number, h: number, color: string): void => {
    c.fillStyle = color;
    for (let q = 0; q < w;) {
      const b = r.range(0.5, 2.6);
      c.fillRect(x + q, y, b, h);
      q += b + r.range(0.6, 2.2);
    }
  };
  bars(s.x - 66, m - 6, 36, 13, k);
  bars(s.x + 22, m + 9, 46, 6, k);
  bars(s.x + 186, m - 13, 60, 9, k);
  bars(s.x - 20, m + 12, 26, 5, p[0]);
  bars(14, m + 26, 60, 7, p[0]);
  for (let i = 0; i < 60; i++) c.fillRect(s.x + 14 + i * 3, m - 19, 0.5, i % 5 ? 1.8 : 3.8);
  for (const [x, y, q] of [
    [s.x + 52, m - 4, 8],
    [s.x - 98, m - 2, 9],
    [s.x + 212, m + 8, 7],
  ]) {
    for (let i = 1; i <= 3; i++) ring(c, x, y, (q * i) / 3, k, 0.8);
    line(
      c,
      [
        [x - q - 3, y],
        [x + q + 3, y],
      ],
      k,
      0.5
    );
    line(
      c,
      [
        [x, y - q - 3],
        [x, y + q + 3],
      ],
      k,
      0.5
    );
  }
  for (let i = 0; i < 5; i++) {
    const x = s.x - 21 + i * 6;
    shape(
      c,
      [
        [x, m - 9],
        [x + 3, m - 9],
        [x + 5.5, m - 5],
        [x + 3, m - 1],
        [x, m - 1],
        [x + 2.5, m - 5],
      ],
      p[0]
    );
  }
  for (let i = 0; i < 40; i++) {
    const [x, y] = [r.range(0, s.w), r.range(0, s.h)];
    line(
      c,
      [
        [x - 1.6, y],
        [x + 1.6, y],
      ],
      r.chance(0.5) ? k : p[2],
      0.55
    );
    line(
      c,
      [
        [x, y - 1.6],
        [x, y + 1.6],
      ],
      r.chance(0.5) ? k : p[2],
      0.55
    );
  }
  halftone(s, k, 3, (x, y) => (x > s.x + 70 && x < s.x + 126 ? ease(s.x + 126, s.x + 70, x) * 0.7 * ease(m - 30, m + 30, y) : 0));
  c.fillStyle = p[2];
  c.fillRect(s.x + 22, m - 13, 24, 2.4);
  c.fillRect(s.x - 118, m + 8, 40, 2);
}

/** Overlapping scales along a path, thick in the middle, tail first. */
function scales(s: Sheet, path: (t: number) => P2, size: (t: number) => number, body: string[], n = 120): void {
  const { c } = s;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const [x, y] = path(t);
    const [u, v] = path(Math.min(1, t + 0.01));
    const a = Math.atan2(v - y, u - x);
    const r = size(t);
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const g = c.createLinearGradient(0, -r, 0, r);
    body.forEach((q, k) => g.addColorStop(k / (body.length - 1), q));
    c.beginPath();
    c.ellipse(0, 0, r * 0.62, r, 0, 0, TAU);
    c.fillStyle = g;
    c.fill();
    // Rows of scales, shifted every second ring
    const rows = 7;
    for (let j = 0; j < rows; j++) {
      const q = ((j + (i % 2 ? 0.5 : 0)) / rows) * 1.7 - 0.95;
      const e = Math.sqrt(Math.max(0, 1 - q * q));
      c.beginPath();
      c.ellipse(e * r * 0.5, q * r, r * 0.2, r * 0.14, 0, -1.7, 1.7);
      c.strokeStyle = 'rgb(0 0 0 / .55)';
      c.lineWidth = r * 0.035;
      c.stroke();
      c.beginPath();
      c.ellipse(e * r * 0.47, q * r - r * 0.02, r * 0.15, r * 0.09, 0, -1.4, 0.3);
      c.strokeStyle = 'rgb(255 255 255 / .28)';
      c.stroke();
    }
    c.restore();
  }
}
/** Head of a dragon looking towards the muzzle; one unit is its length. */
function dragonHead(
  s: Sheet,
  x: number,
  y: number,
  k: number,
  colors: { skin: string; dark: string; horn: string; eye: string; mouth: string }
): void {
  const { c } = s;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const L = 0.018;
  for (const [a, b, d] of [
    [-0.12, -0.24, -0.62],
    [-0.02, -0.27, -0.42],
  ])
    soft(
      c,
      [
        [a, b],
        [a - 0.2, b - 0.14],
        [d - 0.05, b - 0.3],
        [d + 0.02, b - 0.16],
        [a - 0.12, b + 0.04],
      ],
      colors.horn,
      colors.dark,
      L
    );
  for (let i = 0; i < 6; i++) {
    const q = -0.18 + i * 0.085;
    soft(
      c,
      [
        [-0.16, q],
        [-0.38, q - 0.07 + i * 0.01],
        [-0.62 - (i % 2) * 0.12, q + i * 0.035],
        [-0.36, q + 0.075],
        [-0.14, q + 0.1],
      ],
      i % 2 ? colors.mouth : colors.horn,
      colors.dark,
      L
    );
  }
  // Lower jaw, mouth, tongue, teeth, upper jaw
  soft(
    c,
    [
      [-0.16, 0.06],
      [0.1, 0.17],
      [0.42, 0.24],
      [0.6, 0.2],
      [0.56, 0.32],
      [0.26, 0.37],
      [-0.02, 0.3],
      [-0.2, 0.2],
    ],
    colors.skin,
    colors.dark,
    L
  );
  soft(
    c,
    [
      [-0.06, 0.0],
      [0.34, 0.02],
      [0.62, 0.05],
      [0.56, 0.23],
      [0.26, 0.22],
      [-0.02, 0.17],
    ],
    colors.mouth,
    colors.dark,
    L
  );
  soft(
    c,
    [
      [0.04, 0.13],
      [0.3, 0.13],
      [0.62, 0.17],
      [0.8, 0.1],
      [0.66, 0.22],
      [0.3, 0.2],
    ],
    '#ff5a4a',
    colors.dark,
    L * 0.7
  );
  for (let i = 0; i < 6; i++)
    shape(
      c,
      [
        [0.14 + i * 0.075, 0.2],
        [0.175 + i * 0.075, 0.09 + (i % 2) * 0.02],
        [0.2 + i * 0.075, 0.205],
      ],
      '#fff6df',
      colors.dark,
      L * 0.5
    );
  soft(
    c,
    [
      [-0.24, 0.12],
      [-0.22, -0.16],
      [-0.04, -0.3],
      [0.14, -0.27],
      [0.3, -0.16],
      [0.5, -0.17],
      [0.7, -0.1],
      [0.74, 0.02],
      [0.62, 0.08],
      [0.34, 0.05],
      [0.1, 0.05],
      [-0.06, 0.13],
    ],
    colors.skin,
    colors.dark,
    L
  );
  for (let i = 0; i < 7; i++)
    shape(
      c,
      [
        [0.16 + i * 0.072, 0.045],
        [0.2 + i * 0.072, 0.16 - (i % 3) * 0.02],
        [0.225 + i * 0.072, 0.05],
      ],
      '#fff6df',
      colors.dark,
      L * 0.5
    );
  // Brow, eye, nostril, cheek
  soft(
    c,
    [
      [-0.06, -0.16],
      [0.08, -0.24],
      [0.26, -0.13],
      [0.24, -0.08],
      [0.08, -0.15],
    ],
    colors.dark,
    undefined
  );
  soft(
    c,
    [
      [0.02, -0.1],
      [0.1, -0.155],
      [0.21, -0.09],
      [0.11, -0.045],
    ],
    colors.eye,
    colors.dark,
    L
  );
  shape(
    c,
    [
      [0.115, -0.15],
      [0.135, -0.1],
      [0.115, -0.05],
      [0.095, -0.1],
    ],
    '#120808'
  );
  soft(
    c,
    [
      [0.56, -0.1],
      [0.64, -0.1],
      [0.63, -0.05],
      [0.57, -0.05],
    ],
    colors.dark
  );
  for (let i = 0; i < 4; i++) ring(c, -0.08 + i * 0.012, -0.01, 0.05 + i * 0.035, 'rgb(0 0 0 / .35)', 0.01, -0.6, 1.3);
  line(
    c,
    [
      [0.62, 0.0],
      [0.82, 0.06],
      [0.98, -0.06],
      [1.15, 0.02],
    ],
    colors.horn,
    0.022
  );
  c.restore();
}
/** A dragon winds from the shoulder to the hand. */
function serpent(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, along(s, [p[0], mixed(p[0], p[1], 0.35), p[0]]));
  for (let i = 0; i < 16; i++) {
    const [x, y, q] = [r.range(0, s.w), r.range(0, s.h), r.range(6, 15)];
    for (let k = 0; k < 4; k++) ring(c, x + k * 1.4, y, q - k * q * 0.22, mixed(p[0], p[1], 0.6), 0.9, 0.4 + k * 0.5, 5 + k * 0.4);
  }
  const amp = Math.min(30, s.h * 0.2);
  const x1 = s.x + 34;
  const fat = (t: number): number => 5 + 17 * Math.sin(Math.min(1, t * 1.25) * 1.75);
  const coil = (path: (t: number) => P2, n: number, thick: (t: number) => number): void => {
    c.save();
    c.translate(2, 3.4);
    scales(s, path, thick, ['rgb(0 0 0 / .4)', 'rgb(0 0 0 / .4)'], 60);
    c.restore();
    // Fins along the back
    for (let i = 2; i < 44; i++) {
      const t = i / 46;
      const [x, y] = path(t);
      const [u, v] = path(t + 0.01);
      const a = Math.atan2(v - y, u - x);
      const q = thick(t);
      const at = (m: number, k: number): P2 => [x + Math.cos(a) * m + Math.sin(a) * k, y + Math.sin(a) * m - Math.cos(a) * k];
      shape(c, [at(-6, q * 0.8), at(-14, q * 1.55), at(6, q * 0.85)], p[3], '#120a08', 0.7);
    }
    scales(s, path, thick, [p[2], p[1], p[4]], n);
  };
  // Breath first, then the far coil through the magazine, then the body with the head
  const hy = s.y + 4;
  for (const [k, color] of [
    [1, p[3]],
    [0.68, mixed(p[3], '#ffffff', 0.45)],
    [0.36, '#fffbe6'],
  ] as const)
    for (let i = 0; i < 9; i++) {
      const y0 = hy + (i - 4) * 5 * k;
      const y1 = hy + (i - 4) * 13 * k;
      const l = (s.w - x1 - 70) * r.range(0.6, 1) * (0.45 + k * 0.55);
      const x = x1 + 56;
      const b = r.range(-9, 9);
      c.beginPath();
      c.moveTo(x, y0 - 6 * k);
      c.bezierCurveTo(x + l * 0.3, y0 - 12 * k, x + l * 0.5, y1 + b - 9 * k, x + l, y1 + b);
      c.bezierCurveTo(x + l * 0.7, y1 + b + 2, x + l * 0.4, y1 - b + 11 * k, x, y0 + 6 * k);
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
  coil(
    (t) => [lerp(s.x - 60, s.x + 130, t), s.y + 78 + Math.sin(t * 4.6 + 0.4) * 34],
    46,
    () => 19
  );
  coil((t) => [lerp(-30, x1, t), s.y + 9 + Math.sin(t * 9.4 + 1.2) * amp * (1 - t * 0.7)], Math.round(s.w / 5.4), fat);
  dragonHead(s, x1 + 2, hy + 1, 84, { skin: p[1], dark: '#120a08', horn: p[3], eye: '#ffe14a', mouth: p[5] ?? '#7c1420' });
}
/** Something large looks out of the gun: one eye, a row of teeth, coloured fur. */
function beast(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, along(s, [p[0], p[1], p[2], p[0]], 0.1));
  // Fur in long locks, back to front
  for (let k = 0; k < s.w * 0.62; k++) {
    const x = r.range(-20, s.w);
    const y = r.range(-5, s.h + 5);
    const l = r.range(26, 58);
    const b = Math.sin(x * 0.022 + y * 0.05) * 14;
    soft(
      c,
      [
        [x, y - 3],
        [x + l * 0.5, y - 4 + b * 0.5],
        [x + l, y + b],
        [x + l * 0.5, y + 4 + b * 0.5],
        [x, y + 3],
      ],
      p[Math.floor(r.range(0, p.length - 1))],
      'rgb(10 6 20 / .55)',
      0.45
    );
  }
  const X = s.x + 6;
  const Y = s.y;
  // Mouth reaches to the front
  const top: P2[] = [];
  const low: P2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    top.push([X - 60 + t * 190, Y + 14 + Math.sin(t * 3) * 6 - t * 14]);
    low.unshift([X - 60 + t * 190, Y + 17 + Math.sin(t * Math.PI) * 27 - t * 10]);
  }
  soft(c, [...top, ...low], '#1a0510', '#0b040a', 2);
  soft(
    c,
    [
      [X - 20, Y + 36],
      [X + 30, Y + 28],
      [X + 84, Y + 24],
      [X + 60, Y + 38],
      [X + 10, Y + 44],
    ],
    '#e8385a',
    '#0b040a',
    1
  );
  for (let i = 0; i < 13; i++) {
    const t = (i + 0.5) / 13;
    const x = X - 52 + t * 172;
    const y = Y + 14 + Math.sin(t * 3) * 6 - t * 13;
    const h = 8 + 7 * Math.sin(t * Math.PI) + (i % 3) * 2.4;
    shape(
      c,
      [
        [x - 5, y - 1.5],
        [x + 5, y - 2],
        [x + 1.5, y + h],
      ],
      '#fff3d6',
      '#0b040a',
      0.9
    );
    const z = Y + 17 + Math.sin(t * Math.PI) * 26 - t * 10;
    shape(
      c,
      [
        [x - 4, z],
        [x + 5, z - 1],
        [x + 1, z - h * 0.72],
      ],
      '#efe0ba',
      '#0b040a',
      0.9
    );
  }
  // Eye
  soft(
    c,
    [
      [X - 34, Y - 10],
      [X - 8, Y - 27],
      [X + 24, Y - 18],
      [X + 34, Y - 5],
      [X + 6, Y + 7],
      [X - 22, Y + 4],
    ],
    '#0b040a'
  );
  dot(c, X, Y - 9, 13.5, radial(s, X, Y - 9, 13.5, '#fff7b0', p[3]));
  ring(c, X, Y - 9, 9, mixed(p[3], '#000000', 0.25), 1);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    line(
      c,
      [
        [X + Math.cos(a) * 4, Y - 9 + Math.sin(a) * 4],
        [X + Math.cos(a) * 11, Y - 9 + Math.sin(a) * 11],
      ],
      'rgb(120 30 0 / .45)',
      0.5
    );
  }
  soft(
    c,
    [
      [X, Y - 21],
      [X + 3.4, Y - 9],
      [X, Y + 3],
      [X - 3.4, Y - 9],
    ],
    '#08040a'
  );
  dot(c, X + 5, Y - 14, 2.4, 'rgb(255 255 255 / .95)');
  soft(
    c,
    [
      [X - 40, Y - 14],
      [X - 6, Y - 35],
      [X + 36, Y - 21],
      [X + 20, Y - 19],
      [X - 6, Y - 24],
    ],
    p[2],
    '#0b040a',
    1
  );
}
/** Flames blown back from the muzzle. */
function flames(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  for (let k = 1; k < p.length; k++) {
    const depth = 1 - (k - 1) / p.length;
    for (let i = 0; i < 10; i++) {
      const y = (i / 9) * (s.h + 20) - 10;
      const reach = s.w * (0.3 + depth * 0.58) * r.range(0.72, 1);
      const h = (s.h / 9) * r.range(0.85, 1.3) * (0.5 + depth * 0.55);
      const x1 = s.w + 10;
      const tip = x1 - reach;
      const w = r.range(-1, 1) * 14;
      c.beginPath();
      c.moveTo(x1, y - h);
      c.bezierCurveTo(x1 - reach * 0.3, y - h * 1.5, x1 - reach * 0.45, y + h * 0.2 + w, x1 - reach * 0.62, y - h * 0.5 + w);
      c.bezierCurveTo(x1 - reach * 0.76, y - h * 1.1 + w, x1 - reach * 0.88, y - h * 0.2, tip, y + w);
      c.bezierCurveTo(x1 - reach * 0.84, y + h * 0.6 + w, x1 - reach * 0.7, y + h * 0.2 + w, x1 - reach * 0.56, y + h * 0.7 + w);
      c.bezierCurveTo(x1 - reach * 0.4, y + h * 1.3 + w, x1 - reach * 0.25, y + h * 0.7, x1, y + h);
      c.closePath();
      c.fillStyle = p[k];
      c.fill();
      c.strokeStyle = 'rgb(0 0 0 / .35)';
      c.lineWidth = 0.7;
      c.stroke();
    }
  }
  for (let i = 0; i < 40; i++) dot(c, r.range(0, s.w * 0.7), r.range(0, s.h), r.range(0.4, 1.3), p[Math.floor(r.range(1, p.length))]);
}
/** A street at night: windows, signs, wet ground. */
function skyline(s: Sheet): void {
  const { c, p, r } = s;
  const sky = c.createLinearGradient(0, 0, 0, s.h);
  sky.addColorStop(0, p[0]);
  sky.addColorStop(0.55, p[1]);
  sky.addColorStop(1, p[0]);
  fill(s, sky);
  const ground = s.y + 24;
  dot(c, s.x + 26, s.y - 2, 25, along({ ...s, w: s.x + 50 } as Sheet, [p[2], p[3]]));
  for (let i = 0; i < 6; i++) {
    c.fillStyle = p[1];
    c.fillRect(s.x, s.y + 2 + i * 4, 54, 0.7 + i * 0.4);
  }
  for (const [k, dark] of [
    [1, 0.45],
    [0.72, 0.78],
  ] as const)
    for (let x = -10; x < s.w;) {
      const w = r.range(13, 30);
      const h = r.range(18, 58) * k;
      c.fillStyle = mixed(p[1], '#05060d', dark);
      c.fillRect(x, ground - h, w, h + 1);
      const on = r.chance(0.5) ? p[4] : p[2];
      for (let u = 2; u < w - 2; u += 3)
        for (let v = 3; v < h - 2; v += 4)
          if (r.chance(dark > 0.6 ? 0.4 : 0.25)) {
            c.fillStyle = r.chance(0.8) ? on : '#ffffff';
            c.fillRect(x + u, ground - h + v, 1.5, 2.1);
          }
      if (dark > 0.6 && r.chance(0.55)) {
        const q = r.chance(0.5) ? p[3] : p[2];
        const y = ground - h * r.range(0.5, 0.9);
        c.shadowColor = q;
        c.shadowBlur = 12;
        c.strokeStyle = q;
        c.lineWidth = 1;
        c.strokeRect(x + w * 0.3, y, 6, 14);
        line(
          c,
          [
            [x + w * 0.3 + 1.6, y + 3],
            [x + w * 0.3 + 4.4, y + 3],
            [x + w * 0.3 + 1.6, y + 7],
            [x + w * 0.3 + 4.4, y + 7],
            [x + w * 0.3 + 3, y + 11],
          ],
          q,
          0.9
        );
        c.shadowBlur = 0;
      }
      x += w + r.range(-2, 4);
    }
  // Reflections
  c.fillStyle = mixed(p[0], '#000000', 0.35);
  c.fillRect(0, ground, s.w, s.h);
  for (let i = 0; i < 130; i++) {
    c.globalAlpha = r.range(0.25, 0.8);
    c.fillStyle = p[2 + Math.floor(r.range(0, 3))];
    c.fillRect(r.range(0, s.w), ground + r.next() ** 1.4 * (s.h - ground), r.range(4, 26), r.range(0.5, 1.4));
  }
  c.globalAlpha = 1;
  c.shadowColor = p[3];
  c.shadowBlur = 14;
  line(
    c,
    [
      [-5, ground],
      [s.w + 5, ground],
    ],
    p[3],
    1.4
  );
  c.shadowBlur = 0;
}
/** Pages of a comic nobody has printed yet. */
function comic(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  const cuts = [0, 0.17, 0.36, 0.58, 0.78, 1.05].map((q) => q * s.w);
  for (let i = 0; i < 5; i++) {
    const lean = 13;
    const area: P2[] = [
      [cuts[i] + lean, -4],
      [cuts[i + 1] + lean, -4],
      [cuts[i + 1] - lean, s.h + 4],
      [cuts[i] - lean, s.h + 4],
    ];
    c.save();
    shape(c, area, p[1 + (i % (p.length - 1))]);
    c.clip();
    const [x, y] = [(cuts[i] + cuts[i + 1]) / 2, s.y + 4];
    const ink = p[1 + ((i + 1) % (p.length - 1))];
    if (i % 2 === 0) {
      // Rays and a burst
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * TAU;
        shape(
          c,
          [
            [x, y],
            [x + Math.cos(a) * 160, y + Math.sin(a) * 160],
            [x + Math.cos(a + 0.15) * 160, y + Math.sin(a + 0.15) * 160],
          ],
          mixed(p[0], ink, 0.35)
        );
      }
      const star = (q: number, color: string): void =>
        shape(
          c,
          Array.from({ length: 22 }, (_, k): P2 => {
            const a = (k / 22) * TAU + 0.1;
            const d = q * (k % 2 ? 0.6 : 1 + (k % 3) * 0.14);
            return [x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d];
          }),
          color,
          '#0d0d12',
          1.6
        );
      star(27, ink);
      star(17, p[0]);
      shape(
        c,
        [
          [x + 4, y - 14],
          [x - 9, y + 3],
          [x - 1, y + 2],
          [x - 5, y + 15],
          [x + 10, y - 4],
          [x + 2, y - 3],
        ],
        p[1 + ((i + 2) % (p.length - 1))],
        '#0d0d12',
        1.4
      );
    } else {
      const area2 = { ...s, w: s.w };
      halftone(area2, ink, 4.4, (hx, hy) => ease(s.h, 0, hy) * 0.95 * (hx > cuts[i] - 14 && hx < cuts[i + 1] + 14 ? 1 : 0));
      for (const [dx, dy, q] of [
        [-13, 6, 13],
        [3, -2, 17],
        [18, 7, 12],
      ])
        dot(c, x + dx, y + dy + 12, q + 1.4, '#0d0d12');
      for (const [dx, dy, q] of [
        [-13, 6, 13],
        [3, -2, 17],
        [18, 7, 12],
      ])
        dot(c, x + dx, y + dy + 12, q, '#ffffff');
      for (let k = 0; k < 12; k++)
        line(
          c,
          [
            [x - 60, y - 34 + k * 2.6],
            [x - 60 + r.range(20, 74), y - 34 + k * 2.6],
          ],
          '#0d0d12',
          0.7,
          'butt'
        );
    }
    c.restore();
    shape(c, area, null, '#0d0d12', 3);
  }
}
/** A great wave with claws of foam under a red sun. */
function wave(s: Sheet): void {
  const { c, p } = s;
  fill(s, p[0]);
  dot(c, s.x + 40, s.y - 4, 23, p[4]);
  for (let i = 0; i < 9; i++)
    line(
      c,
      [
        [s.w * 0.1 * i, s.y - 30 + (i % 3) * 5],
        [s.w * 0.1 * i + 40, s.y - 30 + (i % 3) * 5],
      ],
      mixed(p[0], p[1], 0.35),
      1
    );
  const crest = (x0: number, y0: number, k: number): void => {
    const pts: P2[] = [
      [x0 - 96 * k, y0 + 70],
      [x0 - 82 * k, y0 + 20 * k],
      [x0 - 44 * k, y0 - 17 * k],
      [x0 - 4 * k, y0 - 24 * k],
      [x0 + 26 * k, y0 - 10 * k],
      [x0 + 30 * k, y0 + 7 * k],
      [x0 + 14 * k, y0 + 1 * k],
      [x0 - 4 * k, y0 + 6 * k],
      [x0 - 10 * k, y0 + 22 * k],
      [x0 + 16 * k, y0 + 40 * k],
      [x0 + 70 * k, y0 + 70],
    ];
    soft(c, pts, p[1], p[3], 1.4);
    c.save();
    c.clip();
    for (let i = 1; i < 9; i++) {
      c.beginPath();
      c.moveTo(x0 - 96 * k + i * 11 * k, y0 + 70);
      c.bezierCurveTo(
        x0 - 76 * k + i * 8 * k,
        y0 + 10 * k,
        x0 - 40 * k + i * 5 * k,
        y0 - 14 * k + i * 3.4 * k,
        x0 + 22 * k,
        y0 - 16 * k + i * 3.2 * k
      );
      c.strokeStyle = i % 2 ? p[2] : p[3];
      c.lineWidth = (i % 2 ? 3 : 1) * k;
      c.stroke();
    }
    c.restore();
    // Foam: claws and drops
    for (let i = 0; i < 15; i++) {
      const t = i / 14;
      const x = x0 + lerp(-62, 31, t) * k;
      const y = y0 + (-9 - 17 * Math.sin(t * 2.5)) * k + (t > 0.85 ? 14 * k : 0);
      for (const [dx, dy, q] of [
        [0, 0, 4.6],
        [4, 3.6, 3],
        [-3, 4, 2.6],
        [5.6, 8, 1.8],
      ]) {
        dot(c, x + dx * k, y + dy * k, q * k + 0.6, p[3]);
        dot(c, x + dx * k, y + dy * k, q * k, '#f7fbff');
      }
      dot(c, x + s.r.range(-6, 14), y - s.r.range(5, 15) * k, s.r.range(0.5, 1.4), '#f7fbff');
    }
  };
  crest(s.w * 0.2, s.y + 2, 0.95);
  crest(s.w * 0.92, s.y + 4, 0.9);
  crest(s.x + 34, s.y + 8, 1.06);
  // Rows of small waves below
  for (let j = 0; j < 9; j++)
    for (let x = j % 2 ? 0 : 9; x < s.w + 18; x += 18) {
      const y = s.y + 50 + j * 6;
      dot(c, x, y + 9, 9.6, p[3]);
      for (const [q, k] of [
        [9, 2],
        [6.4, 1],
        [3.8, 2],
      ])
        dot(c, x, y + 9, q, k === 2 ? p[1 + (j % 2)] : '#f7fbff');
    }
}
/** Engraved scrolls in precious metal. */
function ornament(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, along(s, [p[0], p[1], p[0], p[1]], 0.3));
  const curl = (x: number, y: number, a: number, size: number, turn: number, depth: number): void => {
    const pts: P2[] = [];
    let q = a;
    let [u, v] = [x, y];
    for (let i = 0; i < 30; i++) {
      const t = i / 30;
      pts.push([u, v]);
      u += Math.cos(q) * size * 0.1 * (1 - t * 0.75);
      v += Math.sin(q) * size * 0.1 * (1 - t * 0.75);
      q += turn * (0.09 + t * 0.3);
      if (depth && (i === 6 || i === 12)) curl(u, v, q - turn * 1.1, size * 0.62, -turn, depth - 1);
    }
    const w = 0.7 + size * 0.05;
    line(
      c,
      pts.map(([m, n]): P2 => [m + 0.6, n + 0.7]),
      p[3],
      w
    );
    line(c, pts, p[2], w * 0.72);
    dot(c, u, v, w * 1.2, p[2]);
    // Leaf on the outside
    const [m, n] = pts[9];
    soft(
      c,
      [
        [m, n],
        [m + Math.cos(q) * size * 0.2, n + Math.sin(q) * size * 0.2],
        [m + Math.cos(q + turn) * size * 0.34, n + Math.sin(q + turn) * size * 0.34],
        [m + Math.cos(q + turn * 2) * size * 0.16, n + Math.sin(q + turn * 2) * size * 0.16],
      ],
      p[2],
      p[3],
      0.5
    );
  };
  for (let x = 10; x < s.w; x += 44)
    for (const k of [-1, 1]) for (const y of [s.y - 2, s.y + 58]) curl(x + (k > 0 ? 0 : 16), y, k * 0.5 + (y > s.y ? 0.2 : 0), 40, k, 2);
  // A medal in the middle
  for (const [q, color] of [
    [17, p[3]],
    [16, p[2]],
    [13.4, p[3]],
    [12.6, p[4] ?? p[1]],
  ] as const)
    dot(c, s.x + 8, s.y, q, color);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    shape(
      c,
      [
        [s.x + 8 + Math.cos(a - 0.12) * 4, s.y + Math.sin(a - 0.12) * 4],
        [s.x + 8 + Math.cos(a) * (i % 3 ? 9 : 12), s.y + Math.sin(a) * (i % 3 ? 9 : 12)],
        [s.x + 8 + Math.cos(a + 0.12) * 4, s.y + Math.sin(a + 0.12) * 4],
      ],
      p[2]
    );
  }
  dot(c, s.x + 8, s.y, 4.4, p[2]);
  for (const y of [s.y - 29, s.y + 24]) for (let x = 2; x < s.w; x += 5) dot(c, x + r.range(-0.2, 0.2), y, 1, p[2]);
}
/** Threads from many corners. */
function web(s: Sheet): void {
  const { c, p, r } = s;
  points(s, (x, y) => {
    const k = 0.72 + 0.5 * cloud(x * 0.02, y * 0.03, 3);
    return rgb(p[0]).map((v) => v * k) as RGB;
  });
  for (let q = 0; q < Math.ceil(s.w / 62); q++) {
    const x = q * 62 + r.range(8, 54);
    const y = s.y + r.range(-26, 34);
    const n = 13;
    const at = Array.from({ length: n }, (_, i) => (i / n) * TAU + r.range(-0.16, 0.16));
    const end = at.map(() => r.range(52, 92));
    at.forEach((a, i) =>
      line(
        c,
        [
          [x, y],
          [x + Math.cos(a) * end[i], y + Math.sin(a) * end[i]],
        ],
        p[1],
        1
      )
    );
    for (let k = 1; k < 8; k++) {
      const d = k * k * 0.95 + 3;
      c.beginPath();
      at.forEach((a, i) => {
        const b = i + 1 < n ? at[i + 1] : at[0] + TAU;
        c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        c.quadraticCurveTo(
          x + Math.cos((a + b) / 2) * d * 0.72,
          y + Math.sin((a + b) / 2) * d * 0.72,
          x + Math.cos(b) * d,
          y + Math.sin(b) * d
        );
      });
      c.strokeStyle = p[1];
      c.lineWidth = 0.75;
      c.stroke();
    }
  }
}
/** Branches in bloom, petals in the wind. */
function blossom(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, along(s, [p[0], p[1], p[0]], 0.2));
  const bloom = (x: number, y: number, q: number, color: string): void => {
    const a0 = r.range(0, TAU);
    for (const [k, col] of [
      [1.1, 'rgb(0 0 0 / .4)'],
      [1, color],
    ] as const)
      for (let i = 0; i < 5; i++) {
        const a = a0 + (i / 5) * TAU;
        const at = (d: number, e: number): P2 => [x + Math.cos(a + e) * q * d * k, y + Math.sin(a + e) * q * d * k];
        soft(c, [at(0.1, 0), at(0.7, -0.55), at(1.08, -0.2), at(0.92, 0), at(1.08, 0.2), at(0.7, 0.55)], col);
      }
    for (let i = 0; i < 5; i++) {
      const a = a0 + (i / 5) * TAU;
      line(
        c,
        [
          [x, y],
          [x + Math.cos(a) * q * 0.55, y + Math.sin(a) * q * 0.55],
        ],
        p[4],
        q * 0.07
      );
      dot(c, x + Math.cos(a + 0.4) * q * 0.36, y + Math.sin(a + 0.4) * q * 0.36, q * 0.07, p[5] ?? '#ffe08a');
    }
    dot(c, x, y, q * 0.14, p[5] ?? '#ffe08a');
  };
  const spots: P2[] = [];
  const grow = (x: number, y: number, a: number, l: number, w: number): void => {
    const u = x + Math.cos(a) * l;
    const v = y + Math.sin(a) * l;
    line(
      c,
      [
        [x, y],
        [(x + u) / 2 + r.range(-3, 3), (y + v) / 2 + r.range(-3, 3)],
        [u, v],
      ],
      p[2],
      w
    );
    line(
      c,
      [
        [x, y - w * 0.25],
        [u, v - w * 0.25],
      ],
      mixed(p[2], '#ffffff', 0.25),
      w * 0.2
    );
    if (w < 1.6) spots.push([u, v]);
    if (w < 0.8) return;
    grow(u, v, a + r.range(-0.35, 0.25), l * 0.84, w * 0.76);
    if (r.chance(0.8)) grow(u, v, a + (r.chance(0.5) ? 1 : -1) * r.range(0.5, 1), l * 0.66, w * 0.52);
  };
  for (const [q, y, a] of [
    [-0.02, 20, -0.16],
    [0.4, 34, -0.3],
    [0.68, -22, 0.24],
    [0.15, 58, -0.25],
  ])
    grow(s.w * q, s.y + y, a, 30, 5);
  for (const [x, y] of spots) if (r.chance(0.75)) bloom(x, y, r.range(5, 11), p[3 + (r.chance(0.3) ? 1 : 0)]);
  bloom(s.x - 8, s.y + 2, 17, p[3]);
  bloom(s.x + 24, s.y - 10, 12, p[4]);
  for (let i = 0; i < 46; i++) {
    const [x, y, a] = [r.range(0, s.w), r.range(0, s.h), r.range(0, TAU)];
    c.beginPath();
    c.ellipse(x, y, 2.4, 1.2, a, 0, TAU);
    c.fillStyle = p[3];
    c.fill();
  }
}
/** Lightning, every branch thinner than the one before. */
function bolts(s: Sheet): void {
  const { c, p, r } = s;
  const [a, b] = [rgb(p[0]), rgb(p[1])];
  points(s, (x, y) => {
    const k = ease(0.3, 0.75, cloud(x * 0.014 + 7, y * 0.024, 4));
    return [0, 1, 2].map((i) => lerp(a[i], b[i], k)) as RGB;
  });
  const strike = (x: number, y: number, dir: number, l: number, w: number): void => {
    const pts: P2[] = [[x, y]];
    let q = dir;
    for (let d = 0; d < l;) {
      const step = r.range(5, 13);
      q = dir + r.range(-0.85, 0.85);
      x += Math.cos(q) * step;
      y += Math.sin(q) * step;
      d += step;
      pts.push([x, y]);
      if (w > 0.5 && r.chance(0.3)) strike(x, y, dir + (r.chance(0.5) ? 1 : -1) * r.range(0.4, 1), l * 0.34, w * 0.5);
    }
    c.shadowColor = p[2];
    c.shadowBlur = 16;
    line(c, pts, p[2], w * 2.1);
    c.shadowBlur = 0;
    line(c, pts, p[3], w * 0.9);
  };
  for (const [q, y] of [
    [-0.02, -6],
    [0.18, 26],
    [0.02, 52],
  ])
    strike(s.w * q, s.y + y, 0.02, s.w * 1.05, 1.9);
  for (let i = 0; i < 6; i++) strike(s.w * (0.1 + i * 0.16), -4, 1.3, s.h * 0.9, 0.9);
}
/** A skull in front of rays, bones to the front and back. */
function skull(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  const [X, Y] = [s.x + 4, s.y + 2];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * TAU;
    shape(
      c,
      [
        [X, Y],
        [X + Math.cos(a) * 600, Y + Math.sin(a) * 600],
        [X + Math.cos(a + 0.09) * 600, Y + Math.sin(a + 0.09) * 600],
      ],
      p[1]
    );
  }
  halftone(s, p[0], 4, (x, y) => ease(60, 260, Math.hypot(x - X, y - Y)) * 0.9);
  const bone = (x: number, y: number, a: number, l: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    for (const [w, color] of [
      [1.4, '#0c0a0c'],
      [0, p[2]],
    ] as const) {
      c.fillStyle = color;
      c.fillRect(-l / 2, -3 - w, l, 6 + w * 2);
      for (const e of [-1, 1]) for (const k of [-1, 1]) dot(c, (e * l) / 2, k * 3.6, 5 + w, color);
    }
    line(
      c,
      [
        [-l * 0.38, -1],
        [l * 0.38, -1],
      ],
      'rgb(0 0 0 / .25)',
      0.7
    );
    c.restore();
  };
  for (let i = 0; i < 5; i++) bone(X + 88 + i * 58, Y + (i % 2 ? 12 : -4), i % 2 ? -0.5 : 0.42, 40);
  for (let i = 0; i < 4; i++) bone(X - 86 - i * 58, Y + (i % 2 ? 6 : 14), i % 2 ? 0.5 : -0.35, 40);
  // The skull looks at whoever stands beside the gun
  const L = 1.8;
  for (const [g, color] of [
    [2.6, '#0c0a0c'],
    [0, p[2]],
  ] as const) {
    soft(
      c,
      [
        [X - 27 - g, Y - 8],
        [X - 22 - g, Y - 29 - g],
        [X, Y - 36 - g],
        [X + 22 + g, Y - 29 - g],
        [X + 27 + g, Y - 8],
        [X + 21 + g, Y + 9],
        [X + 13 + g, Y + 25 + g],
        [X, Y + 29 + g],
        [X - 13 - g, Y + 25 + g],
        [X - 21 - g, Y + 9],
      ],
      color
    );
  }
  soft(
    c,
    [
      [X + 6, Y - 33],
      [X + 20, Y - 27],
      [X + 25, Y - 8],
      [X + 18, Y + 9],
      [X + 14, Y - 6],
    ],
    'rgb(0 0 0 / .14)'
  );
  for (const k of [-1, 1]) {
    soft(
      c,
      [
        [X + k * 4, Y - 6],
        [X + k * 8, Y - 15],
        [X + k * 19, Y - 14],
        [X + k * 20, Y - 3],
        [X + k * 11, Y + 3],
      ],
      '#0c0a0c'
    );
    dot(c, X + k * 12, Y - 6, 3.2, p[3]);
    dot(c, X + k * 12, Y - 6, 1.3, '#ffffff');
    line(
      c,
      [
        [X + k * 22, Y + 4],
        [X + k * 14, Y + 8],
      ],
      '#0c0a0c',
      L * 0.6
    );
  }
  shape(
    c,
    [
      [X, Y + 0],
      [X + 4, Y + 9],
      [X + 0.8, Y + 7.6],
      [X - 0.8, Y + 7.6],
      [X - 4, Y + 9],
    ],
    '#0c0a0c'
  );
  line(
    c,
    [
      [X - 13, Y + 18],
      [X + 13, Y + 18],
    ],
    '#0c0a0c',
    1.2
  );
  for (let i = -3; i <= 3; i++)
    line(
      c,
      [
        [X + i * 3.7, Y + 13],
        [X + i * 3.5, Y + 24],
      ],
      '#0c0a0c',
      1.1
    );
  line(
    c,
    [
      [X - 9, Y - 33],
      [X - 4, Y - 25],
      [X - 8, Y - 20],
      [X - 3, Y - 15],
    ],
    '#0c0a0c',
    0.9
  );
  for (let i = 0; i < 30; i++) dot(c, r.range(0, s.w), r.range(0, s.h), r.range(0.4, 1.6), p[3]);
}
/** Stripes of a cat that is larger than you. */
function tiger(s: Sheet): void {
  const { c, p, r } = s;
  const g = c.createLinearGradient(0, s.y - 40, 0, s.y + 60);
  g.addColorStop(0, p[1]);
  g.addColorStop(0.5, p[0]);
  g.addColorStop(1, p[2]);
  fill(s, g);
  for (let i = 0; i < s.w * 1.4; i++) {
    const [x, y] = [r.range(0, s.w), r.range(0, s.h)];
    line(
      c,
      [
        [x, y],
        [x + r.range(3, 8), y + r.range(-1, 2)],
      ],
      r.chance(0.5) ? 'rgb(255 255 255 / .16)' : 'rgb(0 0 0 / .13)',
      0.4
    );
  }
  for (let x = -10; x < s.w + 20; x += r.range(13, 21))
    for (const k of [-1, 1]) {
      const y0 = k < 0 ? -4 : s.h + 4;
      const l = r.range(0.3, 0.56) * s.h;
      const b = r.range(6, 20);
      const w = r.range(3, 5.6);
      soft(
        c,
        [
          [x - w, y0],
          [x - w * 0.7 + b * 0.5, y0 - k * l * 0.5],
          [x + b, y0 - k * l],
          [x + w * 0.9 + b * 0.5, y0 - k * l * 0.45],
          [x + w, y0],
        ],
        p[3]
      );
      if (r.chance(0.6))
        soft(
          c,
          [
            [x + 9, y0 - k * l * 0.2],
            [x + 12 + b * 0.4, y0 - k * l * 0.5],
            [x + 13 + b * 0.8, y0 - k * l * 0.8],
            [x + 13.5 + b * 0.3, y0 - k * l * 0.4],
          ],
          p[3]
        );
    }
}
/** Sprayed over night, still wet. */
function graffiti(s: Sheet): void {
  const { c, p, r } = s;
  points(s, (x, y) => rgb(p[0]).map((v) => v * (0.84 + 0.3 * cloud(x * 0.1, y * 0.1, 2))) as RGB);
  const mist = (x: number, y: number, q: number, color: string): void => {
    for (let i = 0; i < q * 14; i++) {
      const [a, d] = [r.range(0, TAU), q * Math.sqrt(-Math.log(1 - r.next() * 0.96)) * 0.62];
      dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r.range(0.2, 0.62), color);
    }
  };
  for (let i = 0; i < s.w / 34; i++) mist(i * 36 + r.range(0, 20), s.y + r.range(-24, 40), r.range(15, 27), p[1 + (i % (p.length - 1))]);
  const drip = (x: number, y: number, l: number, color: string, w = 1.5): void => {
    line(
      c,
      [
        [x, y],
        [x, y + l],
      ],
      color,
      w
    );
    dot(c, x, y + l, w * 0.85, color);
  };
  // Fat letters nobody can read, each with a shadow and a shine
  const strokes: P2[][] = [
    [
      [0, 1],
      [0.1, 0],
      [0.5, 0.9],
      [0.9, 0],
      [1, 1],
    ],
    [
      [1, 0.1],
      [0.3, 0],
      [0, 0.45],
      [0.9, 0.55],
      [0.8, 1],
      [0, 0.95],
    ],
    [
      [0, 0],
      [0.45, 0.55],
      [1, 0],
      [0.45, 0.55],
      [0.4, 1],
    ],
    [
      [0.9, 0.15],
      [0.35, 0],
      [0, 0.5],
      [0.35, 1],
      [1, 0.8],
      [0.95, 0.5],
      [0.55, 0.5],
    ],
    [
      [0, 1],
      [0.05, 0.05],
      [0.8, 0],
      [0.75, 0.5],
      [0.1, 0.5],
      [0.95, 1],
    ],
    [
      [0, 0],
      [0.95, 0.05],
      [0.05, 0.95],
      [1, 1],
    ],
  ];
  for (const [top, high] of [
    [s.y - 21, 42],
    [s.y + 50, 46],
  ])
    for (let x = r.range(-14, 0), i = 0; x < s.w; i++) {
      const w = r.range(26, 36);
      const color = p[1 + (i % (p.length - 1))];
      const lean = r.range(-0.14, 0.14);
      const dy = r.range(-4, 4);
      const pts = r.pick(strokes).map(([u, v]): P2 => [x + u * w + (0.5 - v) * lean * high, top + dy + v * high]);
      for (const [d, col, k] of [
        [2.6, '#0b0b10', 13],
        [0, '#0b0b10', 12],
        [0, color, 8.4],
      ] as const)
        line(
          c,
          pts.map(([u, v]): P2 => [u + d, v + d]),
          col,
          k
        );
      line(
        c,
        pts.map(([u, v]): P2 => [u - 1.6, v - 1.8]),
        'rgb(255 255 255 / .55)',
        1.1
      );
      if (r.chance(0.7)) drip(x + r.range(4, w - 4), top + high, r.range(9, 26), color);
      x += w + r.range(7, 13);
    }
  // Crown, arrow, star
  const [X, Y] = [s.x + 8, s.y - 11];
  shape(
    c,
    [
      [X - 17, Y + 10],
      [X - 20, Y - 9],
      [X - 9, Y],
      [X, Y - 14],
      [X + 9, Y],
      [X + 20, Y - 9],
      [X + 17, Y + 10],
    ],
    p[p.length - 1],
    '#0b0b10',
    2.4
  );
  for (const q of [-20, 0, 20]) dot(c, X + q, Y - (q ? 11 : 16), 2.4, '#0b0b10');
  shape(
    c,
    [
      [s.x + 92, Y],
      [s.x + 124, Y],
      [s.x + 124, Y - 8],
      [s.x + 142, Y + 5],
      [s.x + 124, Y + 18],
      [s.x + 124, Y + 10],
      [s.x + 92, Y + 10],
    ],
    p[1],
    '#0b0b10',
    2
  );
  for (let i = 0; i < 12; i++) splash(s, r.range(0, s.w), r.range(0, s.h), r.range(1.6, 4.6), p[1 + (i % (p.length - 1))]);
}
/** Two koi circle in dark water. */
function koi(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, along(s, [p[0], p[1], p[0]], 0.2));
  for (let i = 0; i < 15; i++) {
    const [x, y, q] = [r.range(0, s.w), r.range(0, s.h), r.range(10, 32)];
    for (let k = 0; k < 4; k++) ring(c, x, y, q * (1 - k * 0.2), mixed(p[1], '#ffffff', 0.28), 0.6);
  }
  const fish = (x: number, y: number, a: number, k: number, bend: number): void => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(k, k);
    const mid = (t: number): P2 => [lerp(-40, 34, t), Math.sin(t * 3.6) * bend];
    const w = (t: number): number => 1.6 + 11 * Math.pow(Math.sin(Math.min(1, t * 0.94 + 0.05) * Math.PI), 0.75);
    // Tail and fins like silk
    for (const q of [-1, 1]) {
      soft(
        c,
        [
          [-38, 0],
          [-54, q * 6],
          [-76, q * 19],
          [-66, q * 6],
          [-56, q * 1],
        ],
        p[3],
        '#14060a',
        0.7
      );
      soft(
        c,
        [
          [10, mid(0.68)[1] + q * 8],
          [2, q * 21 + bend],
          [-12, q * 28 + bend],
          [-4, q * 13 + bend],
        ],
        '#fff1e6',
        '#14060a',
        0.7
      );
    }
    const up: P2[] = [];
    const down: P2[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14;
      const [u, v] = mid(t);
      up.push([u, v - w(t)]);
      down.unshift([u, v + w(t)]);
    }
    soft(c, [...up, ...down], '#fff6ee', '#14060a', 1);
    c.save();
    c.clip();
    for (const [t, q, m] of [
      [0.86, -3, 9],
      [0.6, 4, 10],
      [0.36, -4, 9],
      [0.12, 1, 7],
    ]) {
      const [u, v] = mid(t);
      soft(
        c,
        Array.from({ length: 9 }, (_, i): P2 => [
          u + Math.cos((i / 9) * TAU) * m * r.range(0.8, 1.3),
          v + q + Math.sin((i / 9) * TAU) * m * r.range(0.6, 1),
        ]),
        p[2]
      );
    }
    for (let i = 2; i < 20; i++)
      for (let j = -4; j <= 4; j++) {
        const [u, v] = mid(i / 24);
        ring(c, u, v + (j + (i % 2) / 2) * 3.1, 1.9, 'rgb(40 10 10 / .3)', 0.35, -1.4, 1.4);
      }
    c.restore();
    const [u, v] = mid(0.92);
    for (const q of [-1, 1]) {
      dot(c, u, v + q * 5.4, 1.5, '#14060a');
      line(
        c,
        [
          [u + 6, v + q * 3],
          [u + 11, v + q * 6],
        ],
        p[3],
        0.6
      );
    }
    c.restore();
  };
  fish(s.x + 14, s.y + 4, -0.06, 1, 5);
  fish(s.x + 142, s.y + 6, 0.16, 0.82, -5);
  fish(s.x - 104, s.y + 10, 0.1, 0.92, -4);
  fish(s.x + 238, s.y - 2, -0.1, 0.7, 4);
  for (let i = 0; i < 60; i++) ring(c, r.range(0, s.w), r.range(0, s.h), r.range(0.5, 1.8), 'rgb(255 255 255 / .5)', 0.35);
}
/** Conductors on a board, some of them awake. */
function circuit(s: Sheet): void {
  const { c, p, r } = s;
  fill(s, p[0]);
  const G = 5;
  const taken = new Set<string>();
  for (let i = 0; i < s.w * 0.62; i++) {
    let x = Math.round(r.range(0, s.w / G));
    let y = Math.round(r.range(0, s.h / G));
    let d = Math.floor(r.range(0, 8));
    const pts: P2[] = [[x * G, y * G]];
    for (let k = 0; k < r.range(4, 15); k++) {
      if (r.chance(0.3)) d = (d + (r.chance(0.5) ? 1 : 7)) % 8;
      const [u, v] = [x + Math.round(Math.cos((d * Math.PI) / 4)), y + Math.round(Math.sin((d * Math.PI) / 4))];
      if (taken.has(`${u},${v}`)) break;
      taken.add(`${u},${v}`);
      [x, y] = [u, v];
      pts.push([x * G, y * G]);
    }
    if (pts.length < 3) continue;
    const live = r.chance(0.3);
    if (live) {
      c.shadowColor = p[2];
      c.shadowBlur = 10;
    }
    line(c, pts, live ? p[2] : p[1], live ? 1.1 : 0.9);
    for (const q of [pts[0], pts[pts.length - 1]]) {
      dot(c, q[0], q[1], 1.7, live ? p[2] : p[1]);
      dot(c, q[0], q[1], 0.7, p[0]);
    }
    c.shadowBlur = 0;
  }
  for (const [x, y, w] of [
    [s.x - 14, s.y - 12, 34],
    [s.x + 128, s.y - 8, 24],
    [s.x - 146, s.y - 4, 26],
  ]) {
    c.fillStyle = '#07090c';
    c.fillRect(x, y, w, w * 0.72);
    c.strokeStyle = p[1];
    c.lineWidth = 0.8;
    c.strokeRect(x, y, w, w * 0.72);
    for (let i = 0; i < 8; i++)
      for (const k of [-2.6, w * 0.72]) {
        c.fillStyle = p[3];
        c.fillRect(x + 2 + (i * (w - 5)) / 7.4, y + k, 1.5, 2.6);
      }
    c.shadowColor = p[2];
    c.shadowBlur = 14;
    shape(
      c,
      [
        [x + w * 0.36, y + w * 0.2],
        [x + w * 0.68, y + w * 0.36],
        [x + w * 0.36, y + w * 0.52],
      ],
      p[2]
    );
    c.shadowBlur = 0;
  }
}

export const PAINTERS = {
  fade,
  laminate,
  patina,
  nebula,
  topo,
  redline,
  panels,
  print,
  serpent,
  beast,
  flames,
  skyline,
  comic,
  wave,
  ornament,
  web,
  blossom,
  bolts,
  skull,
  tiger,
  graffiti,
  koi,
  circuit,
};
export type Painter = keyof typeof PAINTERS;
