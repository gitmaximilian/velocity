import * as THREE from 'three';
import type { WeaponId } from '../core/types';
import { bowKey, isBow, type Bow } from '../weapons/BowDefs';
import { heat, paintMaterial } from '../maps/Materials';
import { buildKnife } from './Knife';
import { defaultAttachments, WEAPON_DEFS } from '../weapons/WeaponDefs';
import { buildWeapon } from './WeaponModel';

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
  const m = buildWeapon(id, defaultAttachments(id), 0, true, bow);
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
export function heldMesh(id: WeaponId, bow: Bow | null = null): THREE.Mesh {
  const m = new THREE.Mesh(heldWeapon(id, bow).geo, (mat ??= warmMaterial()));
  m.castShadow = true;
  return m;
}
