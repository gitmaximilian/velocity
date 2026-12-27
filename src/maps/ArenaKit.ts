import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { Surface } from '../core/types';
import { CollisionWorld } from '../physics/CollisionWorld';
import { FLARE, type GeoSink, type Paint } from './Baker';
import type { MapPropDef } from './MapTypes';

const STEEL: Paint = { c: 0xa9aeb3, r: 0.36, m: 0.8 };
const DARK: Paint = { c: 0x30363d, r: 0.5, m: 0.45 };
const BLACK: Paint = { c: 0x15181c, r: 0.85 };
const LAMP: Paint = { c: 0xfff0d2, r: 0.4, glow: 0.6, night: 7 };
const THEME = { navy: 0x2b5480, white: 0xd9dbd8, glut: 0xe8501f, sand: 0xcaa765, charcoal: 0x4a525a };

type Of<K> = Extract<MapPropDef, { kind: K }>;

/** Industrial and sports-arena props, each with matching colliders. */
export class ArenaKit {
  constructor(
    private s: GeoSink,
    private world: CollisionWorld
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
    const tint = THEME[p.theme];
    const frame: Paint = { c: new THREE.Color(tint).multiplyScalar(0.62).getHex(), r: 0.5, m: 0.4 };
    this.s.at(p.x, p.y, p.z, p.axis === 'x' ? Math.PI / 2 : 0, () => {
      const s = this.s;
      const side = (x: number) => s.box('corrugated', x, H / 2, 0, 0.12, H - 0.3, L - 0.3, { tint });
      side(-W / 2 + 0.1);
      side(W / 2 - 0.1);
      s.box('corrugated', 0, H - 0.1, 0, W - 0.3, 0.1, L - 0.3, { tint, rx: 0 });
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) s.box(frame, x * (W / 2 - 0.09), H / 2, z * (L / 2 - 0.09), 0.18, H, 0.18, { bevel: 0.02 });
        for (const y of [0.09, H - 0.09]) s.box(frame, x * (W / 2 - 0.09), y, 0, 0.18, 0.18, L - 0.36, { bevel: 0.02 });
      }
      for (const z of [-1, 1]) for (const y of [H - 0.09, 0.05]) s.box(frame, 0, y, z * (L / 2 - 0.09), W - 0.36, y > 1 ? 0.18 : 0.1, 0.18);
      if (p.openThrough) {
        s.box('timber', 0, 0.05, 0, W - 0.3, 0.06, L - 0.1);
        s.box(LAMP, 0, H - 0.2, 0, 0.1, 0.05, L * 0.7, { shadow: false });
        // Doors folded back against the long sides
        for (const x of [-1, 1])
          for (const z of [-1, 1]) s.box('corrugated', x * (W / 2 + 0.05), H / 2, z * (L / 2 - 0.8), 0.05, H - 0.3, 1.4, { tint });
      } else {
        for (const z of [-1, 1]) {
          for (const x of [-1, 1]) {
            s.box('corrugated', x * 0.66, H / 2, z * (L / 2 - 0.07), 1.28, H - 0.32, 0.08, { tint });
            for (const o of [0.25, 0.95]) {
              s.geo(STEEL, new THREE.CylinderGeometry(0.022, 0.022, H - 0.36, 6), x * o, H / 2, z * (L / 2 + 0.01));
              s.box(STEEL, x * o, 1.15, z * (L / 2 + 0.03), 0.22, 0.05, 0.04);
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
      for (const e of [-1, 1]) s.box('charcoal', (e * w) / 2, 1.38, 0, 0.32, 2.76, 0.46, { bevel: 0.03 });
      s.box('arch_white', 0, 2.02, 0, w - 0.3, 1.24, 0.34, { bevel: 0.03 });
      s.box(FLARE, 0, 1.31, 0, w - 0.3, 0.16, 0.42, { bevel: 0.03 });
      for (const f of [-1, 1]) for (let i = -1; i <= 1; i++) s.box(BLACK, i * 0.62, 2.02, f * 0.18, 0.13, 0.5, 0.02, { rz: 0.6 });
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
        this.s.geo('concrete', g, x, 0, 0);
        const c = i % 2 ? { c: 0xf2f3f1, r: 0.7 } : FLARE;
        this.s.box(c, x, 1.02, 0, seg - 0.1, 0.2, 0.28, { bevel: 0.01 });
      }
    });
    const ax = p.axis === 'x';
    this.solid(p.x, p.z, ax ? len : 0.7, ax ? 0.7 : len, p.y, p.y + 1.18, true, 'concrete');
  }

  private hvac(p: Of<'hvac_cluster'>): void {
    this.s.at(p.x, p.y, p.z, 0, () => {
      const s = this.s;
      const shell: Paint = { c: 0xc9ccca, r: 0.55, m: 0.25 };
      s.box(shell, 0, 0.96, 0, 3.2, 1.5, 2.2, { bevel: 0.05 });
      s.box(DARK, 0, 0.1, 0, 3, 0.2, 2);
      for (let i = 0; i < 7; i++) for (const z of [-1, 1]) s.box(DARK, -0.78, 0.5 + i * 0.15, z * 1.1, 1.25, 0.05, 0.05, { rx: z * 0.5 });
      s.box(FLARE, 0.95, 1.2, 1.11, 0.5, 0.32, 0.02);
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
      for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) s.box(STEEL, x, h / 2, z, 0.07, h, 0.07);
      for (let y = 0.6, i = 0; y < h; y += 1, i++) {
        const t = i % 2 ? 0.62 : -0.62;
        s.box(STEEL, 0, y, 0.24, 0.03, 0.03, 1.1, { rx: Math.PI / 2, ry: Math.PI / 2, rz: t });
        s.box(STEEL, 0, y, -0.24, 0.56, 0.03, 0.03);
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
      for (const z of [-1, 1]) s.box('charcoal', 0, h, (z * p.d) / 2, p.w + 0.24, 0.24, 0.2, { bevel: 0.03 });
      for (const x of [-1, 1]) s.box('charcoal', (x * p.w) / 2, h, 0, 0.2, 0.24, p.d, { bevel: 0.03 });
      const n = Math.max(2, Math.round(p.w / 2));
      for (let i = 1; i < n; i++) s.box(DARK, -p.w / 2 + (i / n) * p.w, h, 0, 0.08, 0.14, p.d);
      s.box('glass', 0, h + 0.05, 0, p.w, 0.05, p.d, { shadow: false });
    });
  }

  private banner(p: Of<'arena_banner'>): void {
    this.s.at(p.x, p.y, p.z, p.yaw, () => {
      for (const y of [-2.65, 2.65]) this.s.box(DARK, 0, y, 0, 2.9, 0.12, 0.12);
      this.s.box({ c: 0xff4b1f, r: 0.85, night: 0.35 }, 0, 0, -0.03, 2.6, 5.2, 0.03);
    });
    const n = [Math.sin(p.yaw), Math.cos(p.yaw)];
    this.s.text({ x: p.x + n[0] * 0.02, y: p.y + 1.1, z: p.z + n[1] * 0.02, yaw: p.yaw, text: p.label, w: 2.3, h: 1.1, color: '#ffffff' });
    if (p.subLabel)
      this.s.text({
        x: p.x + n[0] * 0.02,
        y: p.y - 0.1,
        z: p.z + n[1] * 0.02,
        yaw: p.yaw,
        text: p.subLabel,
        w: 2.3,
        h: 0.4,
        color: '#14202b',
      });
  }

  private rail(p: Of<'rail'>): void {
    const ax = p.axis === 'x';
    this.s.at(p.x, p.y, p.z, ax ? 0 : Math.PI / 2, () => {
      const n = Math.max(1, Math.round(p.length / 1.6));
      for (let i = 0; i <= n; i++) this.s.box(STEEL, -p.length / 2 + (i / n) * p.length, 0.52, 0, 0.05, 1.04, 0.05);
      for (const y of [0.4, 0.72]) this.s.box(STEEL, 0, y, 0, p.length, 0.03, 0.03);
      this.s.box(FLARE, 0, 1.06, 0, p.length, 0.06, 0.08, { bevel: 0.01 });
    });
    this.solid(p.x, p.z, ax ? p.length : 0.1, ax ? 0.1 : p.length, p.y, p.y + 1.08, true, 'metal', true);
  }

  private column(p: Of<'column'>): void {
    this.s.geo('concrete', new THREE.CylinderGeometry(p.r, p.r, p.height, 24), p.x, p.y + p.height / 2, p.z);
    this.s.geo('tile_dark', new THREE.CylinderGeometry(p.r + 0.03, p.r + 0.03, 1.3, 24), p.x, p.y + 0.65, p.z);
    this.solid(p.x, p.z, p.r * 1.85, p.r * 1.85, p.y, p.y + p.height, false, 'concrete');
  }

  private strip(p: Of<'light_strip'>): void {
    const ax = p.axis === 'x';
    this.s.box(DARK, p.x, p.y + 0.05, p.z, ax ? p.length : 0.3, 0.1, ax ? 0.3 : p.length, { shadow: false });
    this.s.box({ c: 0xeaf6ff, glow: 2.6, night: 1.6 }, p.x, p.y - 0.01, p.z, ax ? p.length - 0.1 : 0.18, 0.04, ax ? 0.18 : p.length - 0.1, {
      shadow: false,
    });
  }

  private counter(p: Of<'counter'>): void {
    const ax = p.axis === 'x';
    const w = ax ? p.length : 0.8;
    const d = ax ? 0.8 : p.length;
    this.s.box('timber', p.x, p.y + 0.5, p.z, w - 0.1, 1, d - 0.1, { bevel: 0.02 });
    this.s.box('terrazzo', p.x, p.y + 1.04, p.z, w, 0.08, d, { bevel: 0.02 });
    this.solid(p.x, p.z, w, d, p.y, p.y + 1.08, true, 'wood');
  }

  private logs(p: Of<'logs'>): void {
    this.s.at(p.x, p.y, p.z, p.axis === 'x' ? Math.PI / 2 : 0, () => {
      const bark: Paint = { c: 0x5d4632, r: 0.95 };
      const cut: Paint = { c: 0xd9b27c, r: 0.85 };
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
    this.s.geo({ c: 0x4b3626, r: 1 }, new THREE.CylinderGeometry(0.08, 0.26, p.height, 8), p.x, p.height / 2, p.z);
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
      this.s.geo({ c: i % 2 ? 0x2c4a36 : 0x34543c, r: 1 }, g, p.x, y, p.z, { ry: r.range(0, 6) });
      this.s.geo({ c: 0xf0f5fb, r: 0.9 }, new THREE.ConeGeometry(rad * 0.62, p.height * 0.12, 11, 1, true), p.x, y + p.height * 0.05, p.z, {
        ry: r.range(0, 6),
      });
    }
    this.solid(p.x, p.z, 0.5, 0.5, 0, p.height, false, 'wood');
  }

  private pylon(p: Of<'pylon'>): void {
    this.s.at(p.x, p.y, p.z, 0, () => {
      this.s.box('steel', 0, p.height / 2, 0, 0.9, p.height, 0.9, { bevel: 0.04 });
      this.s.box(DARK, 0, p.height, 0, 1, 0.4, 5.4, { bevel: 0.04 });
      for (const z of [-2.4, 2.4])
        this.s.geo(STEEL, new THREE.CylinderGeometry(0.3, 0.3, 0.2, 16), 0, p.height + 0.3, z, { rz: Math.PI / 2 });
      for (let y = 0.5; y < p.height; y += 0.5) this.s.box(STEEL, 0.52, y, 0, 0.06, 0.04, 0.4);
    });
    this.solid(p.x, p.z, 0.9, 0.9, p.y, p.y + p.height, false, 'metal');
  }
}
