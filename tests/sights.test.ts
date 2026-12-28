import { describe, expect, it } from 'vitest';
import type { OpticId, WeaponAttachments, WeaponId } from '../src/core/types';
import type { Baker } from '../src/maps/Baker';
import { ATTACHMENTS } from '../src/weapons/AttachmentDefs';
import { defaultAttachments, WEAPON_DEFS, WEAPON_ORDER } from '../src/weapons/WeaponDefs';
import { WONDER_IDS } from '../src/weapons/WonderDefs';
import { GUNS } from '../src/view/guns';
import { barrel, optic, underbarrel, type Sight } from '../src/view/guns/attachments';
import { CHALK, Gun, type Spec } from '../src/view/guns/Gun';
import { eyeRelief } from '../src/view/WeaponModel';

/** Corners of triangles in the space of the gun, nine numbers each. */
type Shape = { name: string; pos: Float32Array };
const PARTS = ['b', 'mag', 'bolt', 'pump', 'swing'] as const;
const ids = <K extends keyof WeaponAttachments>(k: K) => Object.keys(ATTACHMENTS[k]) as WeaponAttachments[K][];
const shapes = (g: Gun, name: string): Shape[] =>
  PARTS.map((k) => ({ name: `${name}.${k}`, pos: copy(g[k]) })).filter((s) => s.pos.length > 0);
function copy(b: Baker): Float32Array {
  const { pos, n } = b.painted();
  return pos.slice(0, n * 3);
}
const back = (s: Shape, z: number): Shape => ({ name: `${s.name} open`, pos: s.pos.map((v, i) => (i % 3 === 2 ? v + z : v)) });

/**
 * Everything on a gun that is not the sight. Parts hang on the gun and never on each other, so a ray that is free of
 * each of them alone is free of every combination. Barrel and muzzle device move each other and come in pairs.
 */
function body(id: WeaponId): { spec: Spec; shapes: Shape[]; sights: Map<OpticId, Sight> } {
  const pistol = WEAPON_DEFS[id].slot === 'secondary';
  const gun = (a: Partial<WeaponAttachments>) => new Gun({ c: 0x808080 }, CHALK, { ...defaultAttachments(id), ...a }, true);
  const out: Shape[] = [];
  const sights = new Map<OpticId, Sight>();
  let spec!: Spec;
  for (const magazine of ids('magazine')) {
    const g = gun({ magazine });
    spec = GUNS[id](g);
    if (spec.rail) g.rail(spec.rail[0], spec.rail[1], spec.top);
    const list = shapes(g, `${magazine} magazine`);
    if (magazine === 'standard') out.push(...list);
    else out.push(...list.filter((s) => s.name.endsWith('.mag')));
    // The sights are built last and only asked for their opening
    if (magazine === 'standard')
      for (const kind of ids('optic')) {
        g.a.optic = kind;
        sights.set(kind, optic(g, spec, pistol));
      }
  }
  for (const s of out.filter((s) => s.name.endsWith('.bolt'))) out.push(back(s, spec.throw));
  for (const b of ids('barrel'))
    for (const muzzle of ids('muzzle')) {
      const g = gun({ barrel: b, muzzle });
      barrel(g, spec, pistol);
      out.push(...shapes(g, `${b} barrel, ${muzzle}`));
    }
  for (const u of ids('underbarrel')) {
    const g = gun({ underbarrel: u });
    underbarrel(g, spec, pistol);
    out.push(...shapes(g, u));
  }
  return { spec, shapes: out, sights };
}

/** Rays across and up the opening of a sight. */
const N = 33;
/** The flat top of a gun and its muzzle may show in the lower third of the opening. 0 is the middle, -1 the edge. */
const EDGE = -1 / 3;

/** Nothing closer to the eye than this is drawn. */
const NEAR = 0.01;

type V = [x: number, y: number, d: number];
/** The part of a triangle that lies in front of the eye. */
function clip(t: V[]): V[] {
  const out: V[] = [];
  t.forEach((a, i) => {
    const b = t[(i + 1) % t.length];
    if (a[2] >= NEAR) out.push(a);
    if (a[2] >= NEAR === b[2] >= NEAR) return;
    const k = (NEAR - a[2]) / (b[2] - a[2]);
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, NEAR]);
  });
  return out;
}

/** First thing in the way of rays that leave the eye through the opening of the sight, or null. */
function blocked(list: Shape[], o: Sight, spec: Spec, pistol: boolean): string | null {
  const eye = eyeRelief(o.lens?.[1] ?? 0, pistol);
  // Without a glass it is the ring of the rear sight, on sidearms its notch
  const [w, h] = o.lens ?? o.glass ?? (pistol ? [0.0034, 0.0062] : [0.0086, 0.0086]);
  const round = !o.glass && !pistol;
  // Top of the rail or of the plate a sight sits on
  const flat = spec.top + (spec.rail ? 0.0086 : 0.0051);
  const cell = (v: number) => ((v + 1) / 2) * (N - 1);
  const test = (s: V, t: V, r: V): string | null => {
    // Seen from the eye: 1 is the edge of the opening
    const [ax, bx, cx] = [s, t, r].map((v) => ((v[0] / v[2]) * eye) / w);
    const [ay, by, cy] = [s, t, r].map((v) => ((v[1] / v[2]) * eye) / h);
    const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(det) < 1e-9) return null;
    const u1 = Math.min(N - 1, Math.floor(cell(Math.max(ax, bx, cx))));
    const v1 = Math.min(N - 1, Math.floor(cell(Math.max(ay, by, cy))));
    for (let v = Math.max(0, Math.ceil(cell(Math.min(ay, by, cy)))); v <= v1; v++)
      for (let u = Math.max(0, Math.ceil(cell(Math.min(ax, bx, cx)))); u <= u1; u++) {
        const x = (u / (N - 1)) * 2 - 1;
        const y = (v / (N - 1)) * 2 - 1;
        if (round && x * x + y * y > 1) continue;
        const p = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / det;
        const q = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / det;
        if (p < 0 || q < 0 || p + q > 1) continue;
        const d = 1 / (p / s[2] + q / t[2] + (1 - p - q) / r[2]);
        // The glass of a magnifying sight shows a picture of its own, only what is in front of it counts
        if (o.lens && d > eye) continue;
        const height = o.y + ((y * h) / eye) * d;
        if (y < EDGE && height < flat) continue;
        return `at ${(o.f - eye + d).toFixed(3)}, height ${height.toFixed(4)}, ray ${x.toFixed(2)} ${y.toFixed(2)}`;
      }
    return null;
  };
  for (const { name, pos } of list)
    for (let i = 0; i < pos.length; i += 9) {
      const at = (k: number): V => [pos[i + k], pos[i + k + 1] - o.y, eye - o.f - pos[i + k + 2]];
      const t = clip([at(0), at(3), at(6)]);
      for (let k = 2; k < t.length; k++) {
        const hit = test(t[0], t[k - 1], t[k]);
        if (hit) return `${name} ${hit}`;
      }
    }
  return null;
}

describe('line of sight', () => {
  for (const id of WEAPON_ORDER)
    it(`nothing on the ${id} stands in a sight`, () => {
      const g = body(id);
      const bad: string[] = [];
      for (const [kind, o] of g.sights) {
        const hit = blocked(g.shapes, o, g.spec, WEAPON_DEFS[id].slot === 'secondary');
        if (hit) bad.push(`${kind}: ${hit}`);
      }
      expect(bad).toEqual([]);
    });
  for (const id of WONDER_IDS)
    it(`the sights of the ${id} are free`, () => {
      const { spec, shapes, sights } = body(id);
      // No workbench takes these, so they only ever come with what they were built with
      const own = shapes.filter((s) => !/ barrel, /.test(s.name) || s.name.startsWith('standard barrel, none'));
      expect(blocked(own, sights.get('iron')!, spec, false)).toBeNull();
    });
  it('notices a handle that stands up', () => {
    const { spec, sights } = body('bison');
    const g = new Gun({ c: 0x808080 }, CHALK, defaultAttachments('bison'), true);
    g.tube(CHALK, 0, 0.1, 0.252, 0.354, 0.0138);
    for (const kind of ['iron', 'lv', 'reflex', 'holo'] as const)
      expect(blocked(shapes(g, 'handle'), sights.get(kind)!, spec, false)).not.toBeNull();
  });
});
