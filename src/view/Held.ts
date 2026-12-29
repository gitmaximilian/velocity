import * as THREE from 'three';
import type { WeaponId } from '../core/types';
import { bowKey, isBow, type Bow } from '../weapons/BowDefs';
import { heat, paintMaterial } from '../maps/Materials';
import { buildKnife } from './Knife';
import { defaultAttachments, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { buildWeapon } from './WeaponModel';
import { GUN_SKINS, seriesOf } from './GunSkins';

export interface HeldWeapon {
  geo: THREE.BufferGeometry;
  fore: THREE.Vector3;
  muzzle: THREE.Vector3;
  pistol: boolean;
}
const heldCache = new Map<string, HeldWeapon>();
/** Name of what somebody carries, with the parts of a bow. */
export const heldKey = (id: WeaponId, bow: Bow | null | undefined): string => (isBow(id) && bow ? `${id}.${bowKey(bow)}` : id);
/** One merged mesh per weapon for everyone but the player themself. */
export function heldWeapon(id: WeaponId, bow: Bow | null = null): HeldWeapon {
  const key = heldKey(id, bow);
  let h = heldCache.get(key);
  if (h) return h;
  const m = buildWeapon(id, defaultAttachments(id), 1, true, bow);
  m.group.updateMatrixWorld(true);
  const at: Record<'position' | 'normal' | 'color' | 'surf', number[]> = { position: [], normal: [], color: [], surf: [] };
  m.group.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || !o.geometry.attributes.surf) return;
    for (const k of ['position', 'normal', 'color', 'surf'] as const) for (const v of o.geometry.attributes[k].array) at[k].push(v);
    o.geometry.dispose();
  });
  const geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'surf'] as const)
    geo.setAttribute(k, new THREE.Float32BufferAttribute(at[k], k === 'surf' ? 4 : 3));
  h = { geo, fore: m.fore, muzzle: m.muzzle, pistol: WEAPON_DEFS[id].slot === 'secondary' };
  heldCache.set(key, h);
  return h;
}

const painted = new Map<string, THREE.BufferGeometry>();
/** The same shape in the colours of a skin: nobody can see more of it from afar, and it needs no material of its own. */
function paintedGeo(id: WeaponId, skin: number): THREE.BufferGeometry {
  const { geo } = heldWeapon(id);
  const colors = seriesOf(id, skin)?.colors ?? GUN_SKINS[id][skin - 1]?.[2];
  if (!colors) return geo;
  const key = `${id}.${skin}`;
  let g = painted.get(key);
  if (g) return g;
  g = new THREE.BufferGeometry();
  const { position, normal, color, surf } = geo.attributes;
  const [col, sur] = [color.clone() as THREE.BufferAttribute, surf.clone() as THREE.BufferAttribute];
  const pal = colors.map((c) => new THREE.Color(c));
  const [p, s] = [position.array, surf.array];
  for (let i = 0; i < position.count; i += 3) {
    if (s[i * 4 + 3] > -2.5) continue;
    // Slanted bands, every second one in the ground colour
    const [y, z] = [1, 2].map((k) => (p[i * 3 + k] + p[i * 3 + 3 + k] + p[i * 3 + 6 + k]) / 3);
    const n = Math.floor((y * 0.8 - z) / 0.045) + 64;
    const c = pal[n % 2 ? 0 : 1 + ((n >> 1) % (pal.length - 1))];
    for (let k = i; k < i + 3; k++) {
      col.setXYZ(k, c.r, c.g, c.b);
      sur.setXYZW(k, 0.3, 0.2, 0, 0);
    }
  }
  g.setAttribute('position', position).setAttribute('normal', normal).setAttribute('color', col).setAttribute('surf', sur);
  painted.set(key, g);
  return g;
}

/** Everybody else's knife looks the same. */
let blade: THREE.Group | null = null;
let mat: THREE.MeshStandardMaterial | null = null;
function warmMaterial(): THREE.MeshStandardMaterial {
  const m = paintMaterial();
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r);
    s.uniforms.uHeat = heat.uHeat;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat;').replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
        if (uHeat > .5) { float f = 8. + 8. * abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.rgb = vec3(f, 0., f); }`
    );
  };
  m.customProgramCacheKey = () => 'warm';
  return m;
}
export const heldKnife = (): THREE.Object3D => (blade ??= buildKnife(1, 5).group).clone();
export function heldMesh(id: WeaponId, bow: Bow | null = null, skin = 0): THREE.Mesh {
  const m = new THREE.Mesh(skin ? paintedGeo(id, skin) : heldWeapon(id, bow).geo, (mat ??= warmMaterial()));
  m.castShadow = true;
  return m;
}
