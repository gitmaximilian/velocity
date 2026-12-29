import type { WeaponAttachments } from '../../core/types';
import { Baker, bevelBox, type Paint } from '../../maps/Baker';
import type { Bow } from '../../weapons/BowDefs';
import { cornered, plate, print, skin, turned, type PlateOptions, type Pt, type V3 } from './Mesher';

export const INK: Paint = { c: 0x14171b, r: 0.8 };
export const POLY: Paint = { c: 0x30363d, r: 0.62 };
export const METAL: Paint = { c: 0x4a525b, r: 0.4, m: 0.6 };
export const STEEL: Paint = { c: 0x7c858d, r: 0.32, m: 0.9 };
export const BRIGHT: Paint = { c: 0xc6ccd1, r: 0.22, m: 0.95 };
export const CHALK: Paint = { c: 0xe4e8ea, r: 0.55 };
export const FOG: Paint = { c: 0x8f9ca6, r: 0.6 };
export const BRASS: Paint = { c: 0xd0a04a, r: 0.28, m: 0.9 };
export const LENS: Paint = { c: 0x173448, r: 0.05, m: 0.7 };
export const TRITIUM: Paint = { c: 0xff4a24, r: 0.5, glow: 2.2 };

/** How the gun is loaded. The view model has one set of moves for each. */
export type ReloadKind = 'mag' | 'bullpup' | 'belt' | 'pump' | 'cylinder' | 'break' | 'pistol' | 'bolt' | 'top' | 'bow' | WonderKind;
/** The guns of the box: marbles through a hatch, a spool of wire, a bottle, a lane of balls, a cassette. */
export type WonderKind = 'orb' | 'spool' | 'flask' | 'plunger' | 'tape';

/** What a gun tells the attachments and the hands about itself. */
export interface Spec {
  kind: ReloadKind;
  /** Height of the bore, top of the receiver and the rail on it. */
  bore: number;
  top: number;
  rail: [number, number] | null;
  /** Start, end and radius of the free barrel. */
  barrel: [number, number, number];
  /** Pistol grip: distance, height, lean. */
  grip: [number, number, number];
  /** Support hand: distance, height of the middle, width and height of what it holds. */
  fore: [f: number, y: number, w: number, h: number];
  mag: [number, number];
  /** Where optics sit. */
  sight: number;
  /** Iron sights: rear, front and their height above `top`. */
  iron: [number, number, number];
  eject: [x: number, y: number, f: number];
  /** Travel of the bolt or slide when a shot goes off. */
  throw: number;
  /** Axis for a part that swings open: height and distance. */
  hinge?: [y: number, f: number];
  /** The magazine hooks in at the front and swings back. */
  rock?: boolean;
  /** Foot of the column of light that sinks with the magazine. */
  cell?: number;
  /** Plain muzzle: `none` when the gun brings its own. */
  crown?: boolean;
}

type Sec = [f: number, y: number, w: number, h: number];
interface BoxOptions {
  rx?: number;
  ry?: number;
  rz?: number;
  bevel?: number;
  into?: Baker;
}
interface ProfOptions extends PlateOptions {
  x?: number;
  into?: Baker;
}

/** Building set for guns. Distances count forward from the grip, so the muzzle has the largest number. */
export class Gun {
  b = new Baker();
  mag = new Baker();
  bolt = new Baker();
  pump = new Baker();
  /** Barrels, cylinder arm or feed cover that swing open. */
  swing = new Baker();
  /** Light that sinks with the magazine, and light that turns faster and brighter with every shot. */
  cell = new Baker();
  coil = new Baker();
  /** Upper and lower half of the string of a bow, one metre long each. */
  string = [new Baker(), new Baker()];
  /** The parts of the bow that is built. */
  bow: Bow | null = null;

  constructor(
    /** Main shell and small coloured details. */
    readonly skin: Paint,
    readonly accent: Paint,
    readonly a: WeaponAttachments,
    /** Far away nobody sees pins and lettering. */
    readonly fine: boolean
  ) {}

  /** Factor for the length of a magazine. */
  get magLen(): number {
    return this.a.magazine === 'extended' ? 1.3 : this.a.magazine === 'fast' ? 0.88 : this.a.magazine === 'velocity' ? 0.94 : 1;
  }

  /** Side profile with width. */
  prof(p: Paint, pts: Pt[], w: number, o: ProfOptions = {}): void {
    const x = o.x ?? 0;
    plate(o.into ?? this.b, p, 'x', pts, x - w / 2, x + w / 2, o);
    if (o.into !== this.mag) {
      const f = pts.map((q) => q[0]);
      const h = pts.map((q) => q[1]);
      this.shells.push([Math.min(...f), Math.max(...f), Math.min(...h), Math.max(...h), Math.abs(x) + w / 2]);
    }
  }
  /** Extents of the side profiles: from, to, bottom, top and half the width. */
  private shells: [number, number, number, number, number][] = [];
  /** Half the width of the gun in this stretch and height. */
  halfWidth(f0: number, f1: number, y0: number, y1: number): number {
    return this.shells.reduce((m, q) => (q[0] < f1 && q[1] > f0 && q[2] < y1 && q[3] > y0 ? Math.max(m, q[4]) : m), 0);
  }
  /** The same plate on both sides, `x` is its outer face. */
  sides(p: Paint, pts: Pt[], x: number, t: number, o: ProfOptions = {}): void {
    plate(o.into ?? this.b, p, 'x', pts, x - t, x, { bevel: 0.0012, ...o });
    plate(o.into ?? this.b, p, 'x', pts, -x, t - x, { bevel: 0.0012, ...o });
  }
  /** Front view with length. */
  slab(p: Paint, pts: Pt[], f0: number, f1: number, o: ProfOptions = {}): void {
    plate(o.into ?? this.b, p, 'f', pts, f0, f1, o);
  }
  box(p: Paint, x: number, y: number, f: number, w: number, h: number, l: number, o: BoxOptions = {}): void {
    (o.into ?? this.b).geo(p, bevelBox(w, h, l, o.bevel ?? Math.min(w, h, l) * 0.18), x, y, -f, o);
  }
  turn(p: Paint, x: number, y: number, prof: [number, number][], seg = 18, into: Baker = this.b): void {
    turned(into, p, x, y, prof, this.fine ? seg : Math.min(8, seg));
  }
  tube(p: Paint, x: number, y: number, f0: number, f1: number, r: number, seg = 18, into: Baker = this.b): void {
    const c = Math.min(r * 0.16, 0.002);
    const prof: [number, number][] = [
      [f0, r - c],
      [f0 + c, r],
      [f1 - c, r],
      [f1, r - c],
    ];
    this.turn(p, x, y, prof, seg, into);
  }
  /** Rounded or cut-corner body along the bore. */
  loft(p: Paint, secs: Sec[], c: number, steps = 1, into: Baker = this.b, smooth = steps > 1): void {
    const e = 0.0022;
    const [a, z] = [secs[0], secs[secs.length - 1]];
    const list: Sec[] = [[a[0], a[1], a[2] - e * 2, a[3] - e * 2], [a[0] + e, a[1], a[2], a[3]], ...secs.slice(1, -1)];
    list.push([z[0] - e, z[1], z[2], z[3]], [z[0], z[1], z[2] - e * 2, z[3] - e * 2]);
    skin(
      into,
      p,
      list.map(([f, y, w, h]) => cornered(w, h, c, steps).map(([u, v]): V3 => [u, y + v, -f])),
      smooth
    );
  }
  /** Rounded body from top to bottom: height, distance, width, depth. */
  post(p: Paint, secs: Sec[], c: number, steps = 2, into: Baker = this.b, x = 0): void {
    skin(
      into,
      p,
      secs.map(([y, f, w, d]) => cornered(w, d, c, steps).map(([u, v]): V3 => [x + u, y, -(f + v)])),
      steps > 1
    );
  }
  /** Pin or screw visible on both sides. */
  pin(f: number, y: number, x: number, r = 0.0032, p: Paint = METAL): void {
    if (!this.fine) return;
    for (const s of [-1, 1]) {
      this.disc(p, s, f, y, x + 0.0008, r);
      this.disc(INK, s, f, y, x + 0.001, r * 0.5, 6);
    }
  }
  /** Round face looking sideways. */
  disc(p: Paint, s: number, f: number, y: number, x: number, r: number, seg = 10, into: Baker = this.b, depth = 0.002): void {
    const ring = (k: number, d: number): V3[] =>
      Array.from({ length: seg }, (_, i) => {
        const a = (i / seg) * Math.PI * 2;
        return [s * d, y + Math.sin(a) * r * k, -(f + Math.cos(a) * r * k)];
      });
    skin(into, p, [ring(1, x - depth), ring(1, x - r * 0.15), ring(0.85, x)], false);
  }
  /** Row of slots on both sides. */
  slots(f0: number, f1: number, y: number, h: number, x: number, n: number, slant = 0.006, p: Paint = INK, into: Baker = this.b): void {
    const w = (f1 - f0) / n;
    for (let i = 0; i < n; i++) {
      const f = f0 + w * (i + 0.5);
      const l = w * 0.36;
      this.sides(
        p,
        [
          [f - l - slant, y - h / 2],
          [f + l - slant, y - h / 2],
          [f + l + slant, y + h / 2],
          [f - l + slant, y + h / 2],
        ],
        x + 0.0004,
        0.002,
        { bevel: 0, round: h * 0.4, into }
      );
    }
  }
  /** Slot frame with a real hole, for the side plates of a handguard. */
  slotHoles(f0: number, f1: number, y: number, h: number, n: number, slant = 0.006): Pt[][] {
    const w = (f1 - f0) / n;
    return Array.from({ length: n }, (_, i) => {
      const f = f0 + w * (i + 0.5);
      const l = w * 0.36;
      return [
        [f - l - slant, y - h / 2, h * 0.3],
        [f + l - slant, y - h / 2, h * 0.3],
        [f + l + slant, y + h / 2, h * 0.3],
        [f - l + slant, y + h / 2, h * 0.3],
      ] as Pt[];
    });
  }
  rail(f0: number, f1: number, y: number, w = 0.0205, p: Paint = POLY): void {
    if (!this.fine) return this.box(p, 0, y + 0.004, (f0 + f1) / 2, w, 0.008, f1 - f0, { bevel: 0 });
    this.slab(
      p,
      [
        [-w * 0.36, y],
        [w * 0.36, y],
        [w / 2, y + 0.0035],
        [w * 0.42, y + 0.0055],
        [-w * 0.42, y + 0.0055],
        [-w / 2, y + 0.0035],
      ],
      f0,
      f1,
      { bevel: 0 }
    );
    const n = Math.round((f1 - f0 - 0.004) / 0.0125);
    const s = (f1 - f0 - 0.004) / n;
    for (let i = 0; i < n; i++) this.box(p, 0, y + 0.0068, f0 + 0.002 + s * (i + 0.5), w * 0.9, 0.0034, s * 0.58, { bevel: 0.0008 });
  }
  print(
    text: string,
    f: number,
    y: number,
    x: number,
    h = 0.008,
    p: Paint = this.accent,
    side: 1 | -1 | 0 = 0,
    into: Baker = this.b
  ): void {
    if (!this.fine) return;
    if (side >= 0) print(into, p, text, 1, x + 0.0003, f, y, h);
    if (side <= 0) print(into, p, text, -1, x + 0.0003, f, y, h);
  }

  /** Pistol grip with palm swell, texture and floor plate. Returns its place for the hand. */
  grip(f: number, y: number, lean = 0.3, p: Paint = POLY, len = 0.104): [number, number, number] {
    const k = Math.tan(lean);
    const at = (d: number, w: number, dep: number, off = 0): Sec => [y - d, f - d * k + off, w, dep];
    this.post(
      p,
      [
        at(-0.004, 0.029, 0.054, 0.0),
        at(0.012, 0.0285, 0.05),
        at(0.03, 0.03, 0.045, -0.001),
        at(0.055, 0.0325, 0.046, -0.002),
        at(0.08, 0.032, 0.047, 0),
        at(len - 0.004, 0.031, 0.049, 0.001),
        at(len, 0.027, 0.044, 0.001),
      ],
      0.013,
      3
    );
    if (this.fine)
      for (let i = 0; i < 7; i++) {
        const d = 0.03 + i * 0.0085;
        this.sides(
          INK,
          [
            [f - d * k - 0.016, y - d - 0.002],
            [f - d * k + 0.012, y - d + 0.0025],
            [f - d * k + 0.012, y - d + 0.0055],
            [f - d * k - 0.016, y - d + 0.001],
          ],
          0.0166 + Math.min(i, 4) * 0.0001,
          0.002,
          { bevel: 0 }
        );
      }
    return [f, y, lean];
  }
  /** Bow and blade. `f` is the front of the grip. */
  guardBow(f: number, y: number, l = 0.066, h = 0.036, p: Paint = POLY, w = 0.012): void {
    const t = 0.0055;
    this.prof(
      p,
      [
        [f - 0.004, y + 0.004],
        [f - 0.002, y - h * 0.72, 0.004],
        [f + 0.012, y - h, 0.01],
        [f + l - 0.016, y - h, 0.012],
        [f + l, y - h * 0.4, 0.01],
        [f + l + 0.002, y + 0.004],
      ],
      w,
      {
        bevel: 0.0015,
        holes: [
          [
            [f + t * 0.4, y - 0.001],
            [f + t * 0.6, y - h * 0.6, 0.006],
            [f + 0.014, y - h + t, 0.008],
            [f + l - 0.018, y - h + t, 0.01],
            [f + l - t, y - h * 0.4, 0.008],
            [f + l - t, y - 0.001],
          ],
        ],
      }
    );
    this.blade(f + l * 0.46, y);
  }
  blade(f: number, y: number, p: Paint = STEEL): void {
    this.prof(
      p,
      [
        [f - 0.004, y + 0.003],
        [f - 0.0065, y - 0.012, 0.006],
        [f + 0.0005, y - 0.025],
        [f + 0.005, y - 0.024],
        [f + 0.0005, y - 0.012, 0.006],
        [f + 0.006, y + 0.003],
      ],
      0.0075,
      { bevel: 0.0014 }
    );
  }
  /** Curved box magazine with ribs, floor plate and a round on top. */
  boxMag(
    f: number,
    y: number,
    len: number,
    depth: number,
    curve: number,
    w: number,
    o: { p?: Paint; base?: Paint; ribs?: boolean; lean?: number } = {}
  ): void {
    const p = o.p ?? POLY;
    const lean = o.lean ?? 0;
    const n = curve ? 7 : 2;
    const front: Pt[] = [];
    const back: Pt[] = [];
    const mid = (t: number) => f + curve * t * t + lean * t * len;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      front.push([mid(t) + depth / 2, y - t * len + curve * t * 0.3]);
      back.unshift([mid(t) - depth / 2, y - t * len - curve * t * 0.3]);
    }
    this.prof(p, [...front, ...back], w, { bevel: 0.0035, steps: 2, into: this.mag });
    const turn = Math.atan((curve * 2) / len) * 0.62 + lean * 0.8;
    this.box(o.base ?? INK, 0, y - len - 0.003, mid(1) + 0.001, w + 0.005, 0.013, depth + 0.009, {
      rx: turn,
      bevel: 0.003,
      into: this.mag,
    });
    if (!this.fine) return;
    if (o.ribs !== false)
      for (const k of [-0.24, 0.02, 0.28]) {
        const a: Pt[] = [];
        const b: Pt[] = [];
        for (let i = 1; i <= 6; i++) {
          const t = 0.2 + (i / 6) * 0.68;
          a.push([mid(t) + depth * k + 0.0028, y - t * len]);
          b.unshift([mid(t) + depth * k - 0.0028, y - t * len]);
        }
        this.sides(INK, [...a, ...b], w / 2 + 0.0004, 0.0015, { bevel: 0, into: this.mag });
      }
    this.turn(
      BRASS,
      0,
      y + 0.004,
      [
        [f - depth * 0.4, 0.0052],
        [f + depth * 0.12, 0.0052],
        [f + depth * 0.2, 0.0034],
      ],
      8,
      this.mag
    );
    this.turn(
      STEEL,
      0,
      y + 0.004,
      [
        [f + depth * 0.2, 0.0032],
        [f + depth * 0.42, 0.0008],
      ],
      8,
      this.mag
    );
  }
  /** Dark window with the bolt behind it and a deflector. */
  port(f: number, y: number, l: number, h: number, x: number): void {
    this.prof(
      INK,
      [
        [f - l / 2, y - h / 2],
        [f + l / 2, y - h / 2],
        [f + l / 2 + 0.002, y + h / 2],
        [f - l / 2, y + h / 2],
      ],
      0.003,
      { x: x - 0.0012, bevel: 0, round: 0.002 }
    );
    this.tube(BRIGHT, x - h * 0.36, y, f - l * 0.44, f + l * 0.4, h * 0.42, 12, this.bolt);
    if (!this.fine) return;
    this.box(STEEL, x + 0.0001, y + h * 0.12, f + l * 0.24, 0.002, h * 0.3, 0.01, { into: this.bolt });
    this.prof(
      METAL,
      [
        [f - l / 2 - 0.001, y - h * 0.6],
        [f - l / 2 - 0.001, y + h * 0.7],
        [f - l / 2 - 0.013, y + h * 0.4],
        [f - l / 2 - 0.013, y - h * 0.3],
      ],
      0.005,
      { x: x + 0.0012, bevel: 0.0012 }
    );
  }
  /** Selector on both sides, magazine catch on the right. */
  controls(f: number, y: number, x: number, catchF: number, catchY: number): void {
    if (!this.fine) return;
    for (const s of [-1, 1]) {
      this.disc(METAL, s, f, y, x + 0.002, 0.0058, 12);
      this.box(METAL, s * (x + 0.0025), y + 0.003, f + 0.008, 0.0028, 0.005, 0.017, { rx: 0.35, bevel: 0.001 });
      this.box(this.accent, s * (x + 0.0004), y - 0.008, f + 0.012, 0.0012, 0.0024, 0.0024, { bevel: 0 });
    }
    this.disc(METAL, 1, catchF, catchY, x + 0.0024, 0.005, 10);
  }
  /** Sling loop hanging below or beside. */
  loop(f: number, y: number, x = 0): void {
    if (!this.fine) return;
    this.slab(
      METAL,
      [
        [x - 0.008, y],
        [x + 0.008, y],
        [x + 0.0095, y - 0.0125],
        [x - 0.0095, y - 0.0125],
      ],
      f - 0.0018,
      f + 0.0018,
      {
        bevel: 0.0008,
        round: 0.003,
        holes: [
          [
            [x - 0.0055, y - 0.0035],
            [x + 0.0055, y - 0.0035],
            [x + 0.0065, y - 0.0095],
            [x - 0.0065, y - 0.0095],
          ],
        ],
      }
    );
  }
  /** Rubber butt pad with grooves. */
  pad(f: number, y0: number, y1: number, w: number, t = 0.014, lean = 0): void {
    this.prof(
      INK,
      [
        [f, y1],
        [f + lean, y0],
        [f - t + lean, y0 + 0.004, 0.004],
        [f - t * 1.15 + lean / 2, (y0 + y1) / 2, 0.02],
        [f - t, y1 - 0.004, 0.004],
      ],
      w,
      { bevel: 0.003, steps: 2 }
    );
  }
  /** Buffer tube with a sliding stock around it. */
  stockTele(y: number, f: number, l: number, p: Paint, q: Paint = POLY): void {
    this.turn(
      METAL,
      0,
      y,
      [
        [f - l + 0.02, 0],
        [f - l + 0.02, 0.0135],
        [f - 0.008, 0.0135],
        [f - 0.008, 0.0165],
        [f + 0.004, 0.0165],
      ],
      16
    );
    const s = f - l;
    this.prof(
      p,
      [
        [s, y + 0.024, 0.004],
        [s + 0.112, y + 0.022, 0.006],
        [s + 0.122, y + 0.008, 0.006],
        [s + 0.122, y - 0.018, 0.006],
        [s + 0.098, y - 0.026, 0.01],
        [s + 0.034, y - 0.09, 0.012],
        [s, y - 0.096, 0.004],
      ],
      0.032,
      {
        bevel: 0.005,
        steps: 2,
        holes: [
          [
            [s + 0.018, y - 0.03, 0.006],
            [s + 0.074, y - 0.03, 0.008],
            [s + 0.03, y - 0.074, 0.008],
            [s + 0.018, y - 0.074, 0.006],
          ],
        ],
      }
    );
    this.loft(
      q,
      [
        [s + 0.012, y + 0.021, 0.036, 0.014],
        [s + 0.1, y + 0.021, 0.034, 0.012],
      ],
      0.005,
      2
    );
    this.box(q, 0, y - 0.024, s + 0.098, 0.018, 0.012, 0.03, { bevel: 0.003 });
    this.pad(s, y - 0.099, y + 0.026, 0.034);
    this.loop(s + 0.02, y - 0.09);
  }
}
