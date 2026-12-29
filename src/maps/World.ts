import { clamp } from '../core/Rng';
import { CollisionWorld, type BoxCollider } from '../physics/CollisionWorld';
import { ArenaKit } from './ArenaKit';
import { accentOf } from './accents';
import { NULL_SINK, type GeoSink } from './Baker';
import { Dress, paintOf } from './Dress';
import { KeepKit } from './KeepKit';
import { GardenKit } from './GardenKit';
import { HydroKit } from './HydroKit';
import type { BarricadeDef, GateDef, MapBlockDef, MapDefinition, MoverDef } from './MapTypes';
import { SURFACE_OF } from './Materials';
import { UrbanKit } from './UrbanKit';

export type BreakKind = 'glass' | 'panel' | 'crate';
export interface Breakable {
  id: number;
  kind: BreakKind;
  hp: number;
  box: BoxCollider;
  /** Pieces resting on this one. */
  above: number[];
}
export interface Mover {
  def: MoverDef;
  box: BoxCollider;
  x: number;
  y: number;
  z: number;
}
export interface Gate {
  def: GateDef;
  box: BoxCollider;
  open: boolean;
}
export interface Barricade {
  id: number;
  def: BarricadeDef;
  box: BoxCollider;
  planks: number;
}
export const MAX_PLANKS = 5;
/** Width, height and depth of the solid part of each machine. */
const STATION_SIZE: Record<string, [number, number, number]> = {
  overclock: [1.7, 2.3, 0.7],
  ammo: [1.4, 0.8, 0.75],
  arsenal: [2.1, 0.8, 0.8],
  perk: [1.0, 2.2, 0.66],
};
const HP: Record<BreakKind, number> = { glass: 1, panel: 70, crate: 110 };

type Room = Pick<MapBlockDef, 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>;
/**
 * How a block is drawn: where it stands on, or ends at, other blocks it goes a little way into them. Its bevelled edge
 * would leave a groove there, and one looks through it to the light behind.
 */
function seated(b: MapBlockDef, bevel: number, all: readonly MapBlockDef[]): Room {
  const lo = [b.x - b.w / 2, b.y - b.h / 2, b.z - b.d / 2];
  const hi = [b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2];
  const solid = all.filter((o) => {
    if (o === b || o.breakable || o.visible === false || o.material === 'glass' || o.collidable === false) return false;
    const near = (c: number, s: number, i: number) => c - s / 2 < hi[i] + 0.1 && c + s / 2 > lo[i] - 0.1;
    return near(o.x, o.w, 0) && near(o.y, o.h, 1) && near(o.z, o.d, 2);
  });
  const inside = (p: number[]) =>
    solid.some((o) => Math.abs(p[0] - o.x) < o.w / 2 && Math.abs(p[1] - o.y) < o.h / 2 && Math.abs(p[2] - o.z) < o.d / 2);
  /** Looks to all sides, so that nothing pokes out where both end in the same plane. */
  const covered = (p: number[], j: number, k: number) =>
    [-1, 1].every((u) =>
      [-1, 1].every((v) => {
        const q = [...p];
        q[j] += u * 0.006;
        q[k] += v * 0.006;
        return inside(q);
      })
    );
  const deep = bevel + 0.01;
  const from = [...lo];
  const to = [...hi];
  for (let i = 0; i < 3; i++)
    for (const e of [-1, 1]) {
      const [j, k] = [(i + 1) % 3, (i + 2) % 3];
      let full = true;
      for (const u of [0, 0.25, 0.5, 0.75, 1])
        for (const v of [0, 0.25, 0.5, 0.75, 1])
          for (const t of [0.3, 1]) {
            if (!full) continue;
            const p = [0, 0, 0];
            p[i] = (e < 0 ? lo[i] : hi[i]) + e * deep * t;
            p[j] = lo[j] + (hi[j] - lo[j]) * u;
            p[k] = lo[k] + (hi[k] - lo[k]) * v;
            full = covered(p, j, k);
          }
      if (full) (e < 0 ? from : to)[i] += e * deep;
    }
  return {
    x: (from[0] + to[0]) / 2,
    y: (from[1] + to[1]) / 2,
    z: (from[2] + to[2]) / 2,
    w: to[0] - from[0],
    h: to[1] - from[1],
    d: to[2] - from[2],
  };
}

/** Everything about a map that changes during a match, without any graphics. */
export class World {
  public readonly col = new CollisionWorld();
  public breakables: Breakable[] = [];
  public movers: Mover[] = [];
  public gates: Gate[] = [];
  public barricades: Barricade[] = [];
  public def!: MapDefinition;

  load(def: MapDefinition, sink: GeoSink = NULL_SINK): void {
    const w = this.col;
    w.clear();
    this.def = def;
    this.breakables = [];
    this.movers = [];
    this.gates = [];
    this.barricades = [];
    w.bounds = { ...def.bounds };
    w.killPlaneY = def.killPlaneY;
    const accent = accentOf(def.id);
    const dress = sink === NULL_SINK ? null : new Dress(sink, accent);

    for (const b of def.blocks) {
      if (b.breakable) {
        this.split(b);
        continue;
      }
      if (b.visible !== false) {
        const thin = Math.min(b.w, b.h, b.d);
        const soft = b.flush || b.collidable === false || b.material === 'grass' || b.material === 'snow';
        const bevel = soft || thin < 0.16 ? 0 : Math.min(0.045, thin * 0.14);
        const o = dress && bevel ? seated(b, bevel, def.blocks) : b;
        sink.box(b.material, o.x, o.y, o.z, o.w, o.h, o.d, {
          bevel,
          tint: b.tone ? paintOf(b.tone, accent).c : b.tint,
          shadow: !(b.collidable === false && b.h < 0.12),
        });
        dress?.block(b);
      }
      if (b.collidable !== false) {
        w.addBox({
          minX: b.x - b.w / 2,
          maxX: b.x + b.w / 2,
          minY: b.y - b.h / 2,
          maxY: b.y + b.h / 2,
          minZ: b.z - b.d / 2,
          maxZ: b.z + b.d / 2,
          vaultable: b.vaultable,
          surface: SURFACE_OF[b.material],
          seeThrough: b.material === 'glass',
        });
      }
    }
    for (const r of def.ramps) {
      w.addRamp({ ...r, surface: SURFACE_OF[r.material] });
      if (r.visible === false) continue;
      const run = r.axis === 'x' ? r.maxX - r.minX : r.maxZ - r.minZ;
      const wide = r.axis === 'x' ? r.maxZ - r.minZ : r.maxX - r.minX;
      const a = Math.atan2(r.yEnd - r.yStart, run);
      const len = Math.hypot(run, r.yEnd - r.yStart);
      const cx = (r.minX + r.maxX) / 2;
      const cz = (r.minZ + r.maxZ) / 2;
      const cy = (r.yStart + r.yEnd) / 2;
      const off = 0.15;
      const s = Math.sin(a) * off;
      const c = Math.cos(a) * off;
      const x = r.axis === 'x';
      // A hair narrower, so that its sides never lie in one plane with the platform it leads to
      const w0 = wide - 0.016;
      sink.box(r.material, cx + (x ? s : 0), cy - c, cz + (x ? 0 : s), x ? len : w0, 0.3, x ? w0 : len, x ? { rz: a } : { rx: -a });
      dress?.ramp(r);
    }
    const kits = [
      new ArenaKit(sink, w, accent),
      new UrbanKit(sink, w, accent),
      new GardenKit(sink, w, accent),
      new HydroKit(sink, w, accent),
      new KeepKit(sink, w, accent),
    ];
    for (const p of def.props ?? []) {
      if (p.kind === 'crates') this.crates(p);
      else if (!kits.some((k) => k.build(p))) throw new Error(`Unknown prop ${p.kind}`);
    }
    for (const p of def.jumpPads) w.addJumpPad(p);
    for (const g of def.graphics ?? []) sink.text({ ...g, color: g.color ?? '#f5f7f8' });
    if (dress) for (const d of def.dress ?? []) dress.draw(d);

    for (const m of def.movers ?? []) {
      const box = w.addDynamic({
        minX: 0,
        maxX: 0,
        minY: 0,
        maxY: 0,
        minZ: 0,
        maxZ: 0,
        vaultable: false,
        surface: 'metal',
        moveX: 0,
        moveY: 0,
        moveZ: 0,
      });
      this.movers.push({ def: m, box, x: m.x, y: m.y, z: m.z });
    }
    this.updateMovers(0);
    this.updateMovers(0);
    for (const g of def.gates ?? []) {
      const box = w.addBox({
        minX: g.x - g.w / 2,
        maxX: g.x + g.w / 2,
        minY: g.y,
        maxY: g.y + g.h,
        minZ: g.z - g.d / 2,
        maxZ: g.z + g.d / 2,
        vaultable: false,
        surface: 'metal',
        disabled: true,
      });
      this.gates.push({ def: g, box, open: true });
    }
    (def.barricades ?? []).forEach((b, id) => {
      const x = b.axis === 'x';
      const box = w.addBox({
        minX: b.x - (x ? b.w / 2 : 0.15),
        maxX: b.x + (x ? b.w / 2 : 0.15),
        minY: b.y,
        maxY: b.y + 1.2,
        minZ: b.z - (x ? 0.15 : b.w / 2),
        maxZ: b.z + (x ? 0.15 : b.w / 2),
        vaultable: true,
        surface: 'wood',
        disabled: true,
        seeThrough: true,
      });
      this.barricades.push({ id, def: b, box, planks: 0 });
    });
  }

  /** The machines of the night shift are solid. Other modes leave them out. */
  addStations(): void {
    for (const s of this.def.zombieStations) {
      const [w, h, d] = STATION_SIZE[s.kind] ?? STATION_SIZE.perk;
      // Boxes here never turn, so a machine that stands at an angle gets one around its middle
      const c = Math.abs(Math.cos(s.yaw));
      const n = Math.abs(Math.sin(s.yaw));
      const skew = Math.min(c, n) > 0.2 ? 0.72 : 1;
      const x = ((w * c + d * n) / 2) * skew;
      const z = ((w * n + d * c) / 2) * skew;
      const box = { minX: s.x - x, maxX: s.x + x, minY: s.y, maxY: s.y + h, minZ: s.z - z, maxZ: s.z + z };
      this.col.addBox({ ...box, vaultable: false, surface: 'metal' });
    }
    // Round, so it is the same from every side
    const q = this.def.bowStand?.p;
    if (q)
      this.col.addBox({
        minX: q[0] - 0.4,
        maxX: q[0] + 0.4,
        minY: q[1],
        maxY: q[1] + 1.05,
        minZ: q[2] - 0.4,
        maxZ: q[2] + 0.4,
        vaultable: false,
        surface: 'concrete',
      });
  }

  private addBreakable(kind: BreakKind, box: BoxCollider, sink: BoxCollider = box): Breakable {
    const b: Breakable = { id: this.breakables.length, kind, hp: HP[kind], box: sink, above: [] };
    box.breakId = b.id;
    this.col.addBox(box);
    this.breakables.push(b);
    return b;
  }

  /** A breakable wall is a grid of pieces, so shots open holes instead of deleting the wall. */
  private split(b: MapDefinition['blocks'][number]): void {
    const kind = b.breakable!;
    const piece = kind === 'glass' ? 1.5 : 1.05;
    const n = [b.w, b.h, b.d].map((s) => (s < 0.6 ? 1 : Math.max(1, Math.round(s / piece))));
    const [w, h, d] = [b.w / n[0], b.h / n[1], b.d / n[2]];
    for (let i = 0; i < n[0]; i++) {
      for (let j = 0; j < n[1]; j++) {
        for (let k = 0; k < n[2]; k++) {
          const x = b.x - b.w / 2 + i * w;
          const y = b.y - b.h / 2 + j * h;
          const z = b.z - b.d / 2 + k * d;
          this.addBreakable(kind, {
            minX: x,
            maxX: x + w,
            minY: y,
            maxY: y + h,
            minZ: z,
            maxZ: z + d,
            vaultable: false,
            surface: kind === 'glass' ? 'glass' : 'wood',
            seeThrough: kind === 'glass',
          });
        }
      }
    }
  }

  private crates(p: { x: number; y: number; z: number; cols: number; rows: number; axis: 'x' | 'z' }): void {
    const S = 1.15;
    for (let c = 0; c < p.cols; c++) {
      let below: Breakable | null = null;
      // Outer columns are one lower, which gives a step up
      const rows = p.rows - (c === p.cols - 1 && p.rows > 1 ? 1 : 0);
      for (let r = 0; r < rows; r++) {
        const o = (c - (p.cols - 1) / 2) * (S + 0.03);
        const x = p.x + (p.axis === 'x' ? o : 0);
        const z = p.z + (p.axis === 'x' ? 0 : o);
        const b = this.addBreakable('crate', {
          minX: x - S / 2,
          maxX: x + S / 2,
          minY: p.y + r * S,
          maxY: p.y + (r + 1) * S,
          minZ: z - S / 2,
          maxZ: z + S / 2,
          vaultable: true,
          surface: 'wood',
        });
        below?.above.push(b.id);
        below = b;
      }
    }
  }

  /** Returns every piece that breaks, supported pieces included. */
  damageProp(id: number, dmg: number): number[] {
    const b = this.breakables[id];
    if (!b || b.box.disabled) return [];
    b.hp -= dmg;
    return b.hp <= 0 ? this.breakProp(id) : [];
  }
  breakProp(id: number): number[] {
    const b = this.breakables[id];
    if (!b || b.box.disabled) return [];
    b.box.disabled = true;
    return [id, ...b.above.flatMap((a) => this.breakProp(a))];
  }
  brokenIds(): number[] {
    return this.breakables.filter((b) => b.box.disabled).map((b) => b.id);
  }

  setGate(id: string, open: boolean): void {
    const g = this.gates.find((k) => k.def.id === id);
    if (!g) return;
    g.open = open;
    g.box.disabled = open;
  }
  setPlanks(id: number, planks: number): void {
    const b = this.barricades[id];
    if (!b) return;
    b.planks = clamp(planks, 0, MAX_PLANKS);
    b.box.disabled = b.planks === 0;
  }

  updateMovers(t: number): void {
    for (const m of this.movers) {
      const d = m.def;
      const cycle = 2 * (d.travel + d.rest);
      const p = ((t % cycle) + cycle) % cycle;
      let k: number;
      if (p < d.rest) k = 0;
      else if (p < d.rest + d.travel) k = (p - d.rest) / d.travel;
      else if (p < 2 * d.rest + d.travel) k = 1;
      else k = 1 - (p - 2 * d.rest - d.travel) / d.travel;
      const e = d.kind === 'train' ? k : k * k * (3 - 2 * k);
      const x = d.x + (d.tx - d.x) * e;
      const y = d.y + (d.ty - d.y) * e;
      const z = d.z + (d.tz - d.z) * e;
      const b = m.box;
      b.moveX = x - m.x;
      b.moveY = y - m.y;
      b.moveZ = z - m.z;
      if (Math.abs(b.moveX) + Math.abs(b.moveY) + Math.abs(b.moveZ) > 3) b.moveX = b.moveY = b.moveZ = 0;
      m.x = x;
      m.y = y;
      m.z = z;
      b.minX = x - d.w / 2;
      b.maxX = x + d.w / 2;
      b.minY = y;
      b.maxY = y + d.h;
      b.minZ = z - d.d / 2;
      b.maxZ = z + d.d / 2;
    }
  }
}
