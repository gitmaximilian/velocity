import type { MapBlockDef } from './MapTypes';

type Material = MapBlockDef['material'];

/** Block from its limits: x0..x1, y0..y1, z0..z1. */
export function span(
  minX: number,
  maxX: number,
  y0: number,
  y1: number,
  minZ: number,
  maxZ: number,
  material: Material,
  extra: Partial<MapBlockDef> = {}
): MapBlockDef {
  return {
    x: (minX + maxX) / 2,
    y: (y0 + y1) / 2,
    z: (minZ + maxZ) / 2,
    w: maxX - minX,
    h: y1 - y0,
    d: maxZ - minZ,
    material,
    vaultable: false,
    ...extra,
  };
}
/** Thin ground marking without a collider. */
export const flat = (minX: number, maxX: number, top: number, minZ: number, maxZ: number, material: Material): MapBlockDef =>
  span(minX, maxX, top - 0.03, top, minZ, maxZ, material, { collidable: false, minimap: false });
/** Invisible limit of the playable area. */
export const border = (minX: number, maxX: number, minZ: number, maxZ: number, y0 = 0, y1 = 16): MapBlockDef =>
  span(minX, maxX, y0, y1, minZ, maxZ, 'concrete', { visible: false, minimap: false });
