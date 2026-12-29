import * as THREE from 'three';
import { clamp } from '../core/Rng';
import { magOf } from '../weapons/Gunsmith';
import type { WeaponSystem } from '../weapons/WeaponSystem';
import { turnAt } from './moves';
import type { WeaponModel } from './WeaponModel';

/** Parts of a gun that are light: a column that sinks with the magazine and a core that turns faster with every shot. */
const LOOK = {
  cell: new THREE.MeshBasicMaterial({ vertexColors: true }),
  coil: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
export function glow(o: THREE.Group | null, kind: keyof typeof LOOK): void {
  for (const m of o?.children ?? []) if (m instanceof THREE.Mesh) m.material = LOOK[kind];
}

let heat = 0;
let turn = 0;
let last = 9;
/** `cycle` is the time since the last shot. */
export function shine(m: WeaponModel, w: WeaponSystem, cycle: number, dt: number): void {
  heat = clamp(heat + (cycle < last ? 0.13 : 0) - dt * 0.9, 0, 1);
  last = cycle;
  const flash = Math.exp(-cycle * 26);
  if (m.cell) {
    // The new one comes in full
    const full = w.reloading && w.reloadProgress > 0.46 ? 1 : w.slot.mag / magOf(w.stats, w.slot.tier);
    const k = Math.max(0.004, Math.min(1, full));
    m.cell.scale.y = k;
    m.cell.position.y = m.foot.y * (1 - k);
    // Almost empty it flickers
    LOOK.cell.color.setScalar((k < 0.2 ? 1 + 0.35 * Math.sin(performance.now() * 0.03) : 1.25) + flash * 0.5);
  }
  if (m.coil) {
    turn = (turn + dt * (0.8 + heat * 34)) % (Math.PI * 2);
    turnAt(m.coil, AXIS.set(0, m.muzzle.y, 0), 0, turn);
    LOOK.coil.color.setScalar(0.42 + heat * 1.5 + flash * 0.9);
  }
}
const AXIS = new THREE.Vector3();
