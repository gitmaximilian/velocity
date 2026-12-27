import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { Surface } from '../core/types';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { Accent } from './accents';
import { FLARE, type GeoSink, type Paint } from './Baker';
import { chevron, inkOn, paintOf } from './Dress';
import type { MapPropDef } from './MapTypes';

const STEEL: Paint = { c: 0xc3cbd1, r: 0.32, m: 0.6 };
const WHITE: Paint = { c: 0xf5f7f8, r: 0.5 };
const SHELL: Paint = { c: 0xe6ebee, r: 0.45, m: 0.1 };
const DARK: Paint = { c: 0x26313c, r: 0.5, m: 0.2 };
const BLACK: Paint = { c: 0x161d25, r: 0.8 };
const LAMP: Paint = { c: 0xfff4e0, r: 0.4, glow: 0.5, night: 7 };
/** Haulage firms and sponsors of the show, all made up. */
const FIRMS = ['PLUM AIR', 'HEXA', 'BIG JUMP', 'KOI SHOES', 'NINE LIVES'];

type Of<K> = Extract<MapPropDef, { kind: K }>;

/** Industrial and sports-arena props, each with matching colliders. */
export class ArenaKit {
  constructor(
    private s: GeoSink,
    private world: CollisionWorld,
    private accent: Accent
  ) {}

  build(p: MapPropDef): boolean {
    switch (p.kind) {
      case 'iso_container':
        this.container(p);
        return true;
      case 'slide_gate':
        this.gate(p);
        return true;
      case 'jersey_barrier':
        this.barrier(p);
        return true;
      case 'hvac_cluster':
        this.hvac(p);
        return true;
      case 'floodlight_tower':
        this.floodlight(p);
        return true;
      case 'glass_canopy':
        this.canopy(p);
        return true;
      case 'arena_banner':
        this.banner(p);
        return true;
      case 'rail':
        this.rail(p);
        return true;
      case 'column':
        this.column(p);
        return true;
      case 'light_strip':
        this.strip(p);
        return true;
      case 'counter':
        this.counter(p);
        return true;
      case 'logs':
        this.logs(p);
        return true;
      case 'boulder':
        this.boulder(p);
        return true;
      case 'fir':
        this.fir(p);
        return true;
      case 'pylon':
        this.pylon(p);
        return true;
      default:
        return false;
    }
  }

  private solid(
    x: number,
    z: number,
    w: number,
    d: number,
    y0: number,
    y1: number,
    vaultable: boolean,
    surface: Surface,
    seeThrough = false
  ): void {
    this.world.addBox({
      minX: x - w / 2,
      maxX: x + w / 2,
      minY: y0,
      maxY: y1,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      vaultable,
      surface,
      seeThrough,
    });
  }

  private container(p: Of<'iso_container'>): void {
    const L = 8.6;
    const W = 3;
    const H = 3;
    const { main, deep, light } = this.accent;
    const tint = { navy: deep, white: 0xf5f7f8, glut: main, sand: light, charcoal: 0x3a4652 }[p.theme];
    const frame: Paint = { c: new THREE.Color(tint).multiplyScalar(0.8).getHex(), r: 0.45 };
    // The badge stands out from the box: colour on white, white on colour
    const white = p.theme === 'white';
    const firm = FIRMS[Math.abs(Math.round(p.x * 3 + p.z * 5 + p.y)) % FIRMS.length];
    this.s.at(p.x, p.y, p.z, p.axis === 'x' ? Math.PI / 2 : 0, () => {
      const s = this.s;
      for (const e of [-1, 1]) {
        s.box('corrugated', e * (W / 2 - 0.1), H / 2, 0, 0.12, H - 0.3, L - 0.3, { tint });
        s.at(e * (W / 2 - 0.035), 0, 0, (e * Math.PI) / 2, () => {
          s.box(white ? { c: main, r: 0.5 } : WHITE, -L / 2 + 0.95, H / 2, 0, 0.9, 0.9, 0.02, { bevel: 0.005 });
          s.geo(white ? WHITE : { c: tint, r: 0.5 }, chevron(0.56), -L / 2 + 0.97, H / 2, 0.014);
          s.text({ x: 0.62, y: H / 2, z: 0.01, yaw: 0, w: 6, h: 1.15, text: firm, color: inkOn(tint), align: 'left' });
        });
      }
      s.box('corrugated', 0, H - 0.1, 0, W - 0.3, 0.1, L - 0.3, { tint });
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          s.box(frame, x * (W / 2 - 0.09), H / 2, z * (L / 2 - 0.09), 0.18, H, 0.18, { bevel: 0.03 });
          for (const y of [0.09, H - 0.09]) s.box(STEEL, x * (W / 2 - 0.1), y, z * (L / 2 - 0.1), 0.22, 0.19, 0.22, { bevel: 0.03 });
        }
        for (const y of [0.09, H - 0.09]) s.box(frame, x * (W / 2 - 0.09), y, 0, 0.18, 0.18, L - 0.36, { bevel: 0.03 });
      }
      for (const z of [-1, 1])
        for (const y of [H - 0.09, 0.05]) s.box(frame, 0, y, z * (L / 2 - 0.09), W - 0.36, y > 1 ? 0.18 : 0.1, 0.18, { bevel: 0.02 });
      if (p.openThrough) {
        s.box('wood', 0, 0.05, 0, W - 0.3, 0.06, L - 0.1);
        s.box({ ...LAMP, glow: 1.4, night: 3 }, 0, H - 0.2, 0, 0.1, 0.05, L * 0.7, { shadow: false });
        // Doors folded back against the long sides
        for (const x of [-1, 1])
          for (const z of [-1, 1]) s.box('corrugated', x * (W / 2 + 0.05), H / 2, z * (L / 2 - 0.4), 0.05, H - 0.3, 0.7, { tint });
      } else {
        for (const z of [-1, 1]) {
          for (const x of [-1, 1]) {
            s.box('corrugated', x * 0.66, H / 2, z * (L / 2 - 0.07), 1.28, H - 0.32, 0.08, { tint });
            for (const o of [0.25, 0.95]) {
              s.geo(STEEL, new THREE.CylinderGeometry(0.022, 0.022, H - 0.36, 8), x * o, H / 2, z * (L / 2 + 0.01));
              s.box(STEEL, x * o, 1.15, z * (L / 2 + 0.03), 0.22, 0.05, 0.04, { bevel: 0.01 });
            }
          }
        }
      }
    });
    const wx = p.axis === 'x' ? L : W;
    const wz = p.axis === 'x' ? W : L;
    if (p.openThrough) {
      for (const e of [-1, 1]) {
        const o = e * (W / 2 - 0.11);
        if (p.axis === 'x') this.solid(p.x, p.z + o, L, 0.22, p.y, p.y + H, false, 'metal');
        else this.solid(p.x + o, p.z, 0.22, L, p.y, p.y + H, false, 'metal');
      }
      this.solid(p.x, p.z, wx, wz, p.y + H - 0.24, p.y + H, false, 'metal');
    } else this.solid(p.x, p.z, wx, wz, p.y, p.y + H, false, 'metal');
  }

  private gate(p: Of<'slide_gate'>): void {
    const w = p.width ?? 4.2;
    this.s.at(p.x, p.y, p.z, p.axis === 'z' ? Math.PI / 2 : 0, () => {
      const s = this.s;
      for (const e of [-1, 1]) s.box(DARK, (e * w) / 2, 1.38, 0, 0.32, 2.76, 0.46, { bevel: 0.05 });
      s.box(WHITE, 0, 2.02, 0, w - 0.3, 1.24, 0.34, { bevel: 0.05 });
      s.box(FLARE, 0, 1.31, 0, w - 0.3, 0.16, 0.42, { bevel: 0.03 });
      for (const f of [0, Math.PI])
        s.at(0, 2.06, 0, f, () => {
          s.text({ x: -0.3, y: 0, z: 0.176, yaw: 0, w: 1.9, h: 0.62, text: 'SLIDE', color: '#14202b' });
          for (const k of [0, 1]) s.geo(FLARE, chevron(0.44).rotateZ(-Math.PI / 2), 1.1, 0.1 - k * 0.24, 0.176, { shadow: false });
        });
    });
    const ax = p.axis === 'x';
    this.solid(p.x, p.z, ax ? w : 0.46, ax ? 0.46 : w, p.y + 1.22, p.y + 2.65, false, 'concrete');
    for (const e of [-1, 1])
      this.solid(p.x + (ax ? (e * w) / 2 : 0), p.z + (ax ? 0 : (e * w) / 2), 0.4, 0.4, p.y, p.y + 2.76, false, 'metal');
  }

  private barrier(p: Of<'jersey_barrier'>): void {
    const len = p.length ?? 3.8;
    const n = Math.max(1, Math.round(len / 2));
    const seg = len / n;
    this.s.at(p.x, p.y, p.z, p.axis === 'z' ? Math.PI / 2 : 0, () => {
      for (let i = 0; i < n; i++) {
        const shape = new THREE.Shape(
          [
            [-0.35, 0],
            [-0.35, 0.14],
            [-0.17, 0.46],
            [-0.11, 1.18],
            [0.11, 1.18],
            [0.17, 0.46],
            [0.35, 0.14],
            [0.35, 0],
          ].map(([x, y]) => new THREE.Vector2(x, y))
        );
        const g = new THREE.ExtrudeGeometry(shape, {
          depth: seg - 0.06,
          bevelEnabled: true,
          bevelSize: 0.012,
          bevelThickness: 0.012,
          bevelSegments: 1,
        });
        g.translate(0, 0, -(seg - 0.06) / 2);
        g.rotateY(Math.PI / 2);
        const x = -len / 2 + (i + 0.5) * seg;
        this.s.geo(SHELL, g, x, 0, 0);
        this.s.box(i % 2 ? WHITE : paintOf('main', this.accent), x, 1.0, 0, seg - 0.09, 0.26, 0.29, { bevel: 0.02 });
      }
    });
    const ax = p.axis === 'x';
    this.solid(p.x, p.z, ax ? len : 0.7, ax ? 0.7 : len, p.y, p.y + 1.18, true, 'concrete');
  }

  private hvac(p: Of<'hvac_cluster'>): void {
    this.s.at(p.x, p.y, p.z, 0, () => {
      const s = this.s;
      s.box(SHELL, 0, 0.96, 0, 3.2, 1.5, 2.2, { bevel: 0.07 });
      s.box(paintOf('main', this.accent), 0, 0.34, 0, 3.23, 0.16, 2.23, { bevel: 0.02 });
      s.box(DARK, 0, 0.1, 0, 3, 0.2, 2);
      for (let i = 0; i < 7; i++) for (const z of [-1, 1]) s.box(DARK, -0.78, 0.56 + i * 0.13, z * 1.1, 1.25, 0.05, 0.05, { rx: z * 0.5 });
      for (const x of [-0.78, 0.78]) {
        s.geo(DARK, new THREE.CylinderGeometry(0.56, 0.6, 0.18, 24, 1, true), x, 1.78, 0);
        s.geo(BLACK, new THREE.CircleGeometry(0.55, 24), x, 1.73, 0, { rx: -Math.PI / 2 });
        for (let b = 0; b < 5; b++)
          s.box(STEEL, x + Math.cos(b * 1.257) * 0.26, 1.78, Math.sin(b * 1.257) * 0.26, 0.48, 0.02, 0.15, { ry: -b * 1.257, rx: 0.3 });
      }
    });
    this.solid(p.x, p.z, 3.2, 2.3, p.y, p.y + 1.85, true, 'metal');
  }

  private floodlight(p: Of<'floodlight_tower'>): void {
    const h = p.height ?? 11.5;
    this.s.at(p.x, p.y, p.z, p.yaw, () => {
      const s = this.s;
      for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) s.box(WHITE, x, h / 2, z, 0.08, h, 0.08);
      for (let y = 0.6, i = 0; y < h; y += 1, i++) {
        const t = i % 2 ? 0.62 : -0.62;
        s.box(WHITE, 0, y, 0.24, 0.03, 0.03, 1.1, { rx: Math.PI / 2, ry: Math.PI / 2, rz: t });
        s.box(WHITE, 0, y, -0.24, 0.56, 0.03, 0.03);
      }
      s.box(DARK, 0, h, 0, 3.6, 0.16, 0.3, { bevel: 0.02 });
      for (const y of [0.42, 1.02]) {
        for (const x of [-1.35, -0.45, 0.45, 1.35]) {
          s.box(DARK, x, h + y, 0.02, 0.76, 0.5, 0.2, { rx: 0.36, bevel: 0.03 });
          s.box(LAMP, x, h + y - 0.03, 0.14, 0.64, 0.38, 0.03, { rx: 0.36, shadow: false });
        }
      }
    });
    this.solid(p.x, p.z, 0.6, 0.6, p.y, p.y + h, false, 'metal');
  }

  private canopy(p: Of<'glass_canopy'>): void {
    const h = p.height ?? 4.2;
    this.s.at(p.x, p.y, p.z, 0, () => {
      const s = this.s;
      for (const z of [-1, 1]) s.box(WHITE, 0, h, (z * p.d) / 2, p.w + 0.24, 0.24, 0.2, { bevel: 0.03 });
      for (const x of [-1, 1]) s.box(WHITE, (x * p.w) / 2, h, 0, 0.2, 0.24, p.d, { bevel: 0.03 });
      const n = Math.max(2, Math.round(p.w / 2));
      for (let i = 1; i < n; i++) s.box(WHITE, -p.w / 2 + (i / n) * p.w, h, 0, 0.08, 0.14, p.d);
      s.box('glass', 0, h + 0.05, 0, p.w, 0.05, p.d, { shadow: false });
    });
  }

  private banner(p: Of<'arena_banner'>): void {
    const { main } = this.accent;
    const ink = inkOn(main);
    this.s.at(p.x, p.y, p.z, p.yaw, () => {
      const s = this.s;
      for (const y of [-2.65, 2.65]) s.box(WHITE, 0, y, 0, 2.9, 0.12, 0.12, { bevel: 0.02 });
      s.box({ c: main, r: 0.8, night: 0.35 }, 0, 0, -0.03, 2.6, 5.2, 0.03);
      s.text({ x: 0, y: 1.35, z: 0.02, yaw: 0, text: p.label, w: 2.3, h: 1, color: ink });
      if (p.subLabel) s.text({ x: 0, y: 0.45, z: 0.02, yaw: 0, text: p.subLabel, w: 2.3, h: 0.42, color: ink });
      for (let i = -1; i <= 1; i++) s.geo({ c: parseInt(ink.slice(1), 16), r: 0.8 }, chevron(0.9), i * 0.56, -1.3, 0.02, { shadow: false });
    });
  }

  private rail(p: Of<'rail'>): void {
    const ax = p.axis === 'x';
    this.s.at(p.x, p.y, p.z, ax ? 0 : Math.PI / 2, () => {
      const n = Math.max(1, Math.round(p.length / 1.6));
      for (let i = 0; i <= n; i++) this.s.box(STEEL, -p.length / 2 + (i / n) * p.length, 0.52, 0, 0.05, 1.04, 0.05);
      for (const y of [0.4, 0.72]) this.s.box(STEEL, 0, y, 0, p.length, 0.03, 0.03);
      this.s.box(WHITE, 0, 1.06, 0, p.length, 0.06, 0.09, { bevel: 0.015 });
    });
    this.solid(p.x, p.z, ax ? p.length : 0.1, ax ? 0.1 : p.length, p.y, p.y + 1.08, true, 'metal', true);
  }

  private column(p: Of<'column'>): void {
    const { s } = this;
    const band = (f: Paint, r: number, h: number, y: number, top = r) =>
      s.geo(f, new THREE.CylinderGeometry(top, r, h, 28), p.x, p.y + y, p.z);
    band(WHITE, p.r, p.height, p.height / 2);
    band(paintOf('main', this.accent), p.r + 0.02, 1.7, 1.05);
    band(DARK, p.r + 0.05, 0.2, 0.1);
    band(WHITE, p.r, 0.5, p.height - 0.25, p.r * 1.9);
    this.solid(p.x, p.z, p.r * 1.85, p.r * 1.85, p.y, p.y + p.height, false, 'concrete');
  }

  private strip(p: Of<'light_strip'>): void {
    const ax = p.axis === 'x';
    this.s.box(WHITE, p.x, p.y + 0.05, p.z, ax ? p.length : 0.3, 0.1, ax ? 0.3 : p.length, { shadow: false });
    this.s.box({ c: 0xf2f8ff, glow: 2.2, night: 1.2 }, p.x, p.y - 0.01, p.z, ax ? p.length - 0.1 : 0.18, 0.04, ax ? 0.18 : p.length - 0.1, {
      shadow: false,
    });
  }

  private counter(p: Of<'counter'>): void {
    const ax = p.axis === 'x';
    const w = ax ? p.length : 0.8;
    const d = ax ? 0.8 : p.length;
    this.s.box(WHITE, p.x, p.y + 0.5, p.z, w - 0.1, 1, d - 0.1, { bevel: 0.03 });
    this.s.box(paintOf('main', this.accent), p.x, p.y + 0.86, p.z, w - 0.07, 0.12, d - 0.07, { bevel: 0.02 });
    this.s.box('wood', p.x, p.y + 1.04, p.z, w, 0.08, d, { bevel: 0.02 });
    this.solid(p.x, p.z, w, d, p.y, p.y + 1.08, true, 'wood');
  }

  private logs(p: Of<'logs'>): void {
    this.s.at(p.x, p.y, p.z, p.axis === 'x' ? Math.PI / 2 : 0, () => {
      const bark: Paint = { c: 0x9a7352, r: 0.9 };
      const cut: Paint = { c: 0xf0d3a2, r: 0.8 };
      [
        [-0.62, 0.24],
        [0, 0.24],
        [0.62, 0.24],
        [-0.31, 0.68],
        [0.31, 0.68],
        [0, 1.1],
      ].forEach(([x, y]) => {
        this.s.geo(bark, new THREE.CylinderGeometry(0.25, 0.25, 3.2, 12, 1, true), x, y, 0, { rx: Math.PI / 2 });
        for (const e of [-1, 1]) this.s.geo(cut, new THREE.CircleGeometry(0.25, 12), x, y, e * 1.6, { ry: e < 0 ? Math.PI : 0 });
      });
    });
    const ax = p.axis === 'x';
    this.solid(p.x, p.z, ax ? 3.2 : 1.6, ax ? 1.6 : 3.2, p.y, p.y + 1.25, true, 'wood');
  }

  private boulder(p: Of<'boulder'>): void {
    const r = new Rng(p.seed);
    const g = new THREE.IcosahedronGeometry(p.r, 2);
    const pos = g.attributes.position;
    const f = [r.range(1, 3), r.range(1, 3), r.range(0, 6)];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const k = 1 + 0.16 * Math.sin(x * f[0] + f[2]) * Math.cos(z * f[1]) + 0.08 * Math.sin(y * 4 + f[2]);
      pos.setXYZ(i, x * k, y * k * 0.8, z * k);
    }
    g.computeVertexNormals();
    this.s.geo('rock', g, p.x, p.r * 0.42, p.z, { ry: r.range(0, 6) });
    this.solid(p.x, p.z, p.r * 1.7, p.r * 1.7, 0, p.r * 1.12, p.r < 1.4, 'concrete');
  }

  private fir(p: Of<'fir'>): void {
    const r = new Rng(p.seed);
    this.s.geo({ c: 0x7a5c48, r: 1 }, new THREE.CylinderGeometry(0.08, 0.26, p.height, 8), p.x, p.height / 2, p.z);
    const layers = 8;
    for (let i = 0; i < layers; i++) {
      const t = i / (layers - 1);
      const y = p.height * (0.16 + t * 0.74);
      const rad = (1 - t * 0.88) * p.height * 0.24;
      const g = new THREE.ConeGeometry(rad, p.height * 0.2, 11, 1, true);
      const pos = g.attributes.position;
      for (let v = 0; v < pos.count; v++) {
        if (pos.getY(v) < 0) {
          const k = 0.8 + r.next() * 0.4;
          pos.setXYZ(v, pos.getX(v) * k, pos.getY(v) - r.next() * 0.16, pos.getZ(v) * k);
        }
      }
      g.computeVertexNormals();
      this.s.geo({ c: i % 2 ? 0x3f7566 : 0x4a8472, r: 1 }, g, p.x, y, p.z, { ry: r.range(0, 6) });
      this.s.geo({ c: 0xf6f9ff, r: 0.9 }, new THREE.ConeGeometry(rad * 0.62, p.height * 0.12, 11, 1, true), p.x, y + p.height * 0.05, p.z, {
        ry: r.range(0, 6),
      });
    }
    this.solid(p.x, p.z, 0.5, 0.5, 0, p.height, false, 'wood');
  }

  private pylon(p: Of<'pylon'>): void {
    this.s.at(p.x, p.y, p.z, 0, () => {
      this.s.box(WHITE, 0, p.height / 2, 0, 0.9, p.height, 0.9, { bevel: 0.08 });
      this.s.box(paintOf('main', this.accent), 0, 1.6, 0, 0.93, 2.2, 0.93, { bevel: 0.08 });
      this.s.box(DARK, 0, p.height, 0, 1, 0.4, 5.4, { bevel: 0.04 });
      for (const z of [-2.4, 2.4])
        this.s.geo(STEEL, new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16), 0, p.height + 0.3, z, { rz: Math.PI / 2 });
      for (let y = 0.5; y < p.height; y += 0.5) this.s.box(STEEL, 0.52, y, 0, 0.06, 0.04, 0.4);
    });
    this.solid(p.x, p.z, 0.9, 0.9, p.y, p.y + p.height, false, 'metal');
  }
}
