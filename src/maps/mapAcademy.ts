import type { MapDefinition } from './MapTypes';

/** One straight line: every obstacle teaches exactly one move. The tutorial reads the same x positions. */
export const COURSE = { gate: -22, sprint: -13, bar: -8, gap: 1.5, wall: 14, block: 19.5, range: 22, circle: { x: 34, z: 7 } } as const;
const W = 14;

export const MAP_ACADEMY: MapDefinition = {
  id: 'academy',
  backdrop: 'city',
  sun: [18, 40, 26],
  bounds: { minX: -34, maxX: 46, minZ: -12, maxZ: 12 },
  killPlaneY: -12,
  previewCamera: { radius: 34, height: 18, lookY: 3 },
  blocks: [
    { x: -18.5, y: -0.6, z: 0, w: 31, h: 1.2, d: W, material: 'floor_tile' },
    { x: 3, y: -0.6, z: 0, w: 4, h: 1.2, d: W, material: 'floor_tile' },
    { x: 29.5, y: -0.6, z: 0, w: 33, h: 1.2, d: W, material: 'floor_tile' },
    // Pits are shallow: whoever falls in climbs out and tries again
    { x: 5, y: -1.7, z: 0, w: 82, h: 1, d: W + 8, material: 'concrete' },
    { x: 5, y: 1.8, z: -W / 2 - 0.4, w: 82, h: 6, d: 0.8, material: 'arch_white', vaultable: false },
    { x: 5, y: 1.8, z: W / 2 + 0.4, w: 82, h: 6, d: 0.8, material: 'arch_white', vaultable: false },
    { x: -34.4, y: 1.8, z: 0, w: 0.8, h: 6, d: W + 2, material: 'arch_white', vaultable: false },
    { x: 46.4, y: 1.8, z: 0, w: 0.8, h: 6, d: W + 2, material: 'arch_white', vaultable: false },
    // Gate
    { x: -22, y: 1.7, z: -4.6, w: 0.6, h: 3.4, d: 4.8, material: 'timber', vaultable: false },
    { x: -22, y: 1.7, z: 4.6, w: 0.6, h: 3.4, d: 4.8, material: 'timber', vaultable: false },
    { x: -22, y: 3.7, z: 0, w: 0.7, h: 0.6, d: W, material: 'signal_glut', vaultable: false },
    // Slide under
    { x: -8, y: 2.6, z: 0, w: 0.9, h: 2.8, d: W, material: 'charcoal', vaultable: false },
    { x: -8.5, y: 1.36, z: 0, w: 0.06, h: 0.24, d: W, material: 'signal_glut', collidable: false },
    // Wall over the long pit
    { x: 9.5, y: 2.4, z: W / 2 - 0.5, w: 12, h: 4.8, d: 1, material: 'brick', vaultable: false },
    { x: 9.5, y: 2.4, z: -W / 2 + 0.5, w: 12, h: 4.8, d: 1, material: 'brick', vaultable: false },
    // Climb
    { x: 18.6, y: 1.1, z: 0, w: 1.8, h: 2.2, d: W, material: 'timber' },
    { x: 18.6, y: 2.23, z: 0, w: 1.84, h: 0.06, d: W, material: 'signal_glut', collidable: false },
    // Range
    { x: 26.5, y: 0.5, z: 0, w: 0.5, h: 1, d: 9, material: 'timber' },
    { x: 45.6, y: 2, z: 0, w: 0.8, h: 4, d: W, material: 'sand', vaultable: false },
  ],
  ramps: [],
  props: [
    { kind: 'floodlight_tower', x: -30, y: 0, z: -10.5, yaw: 0.4, height: 11 },
    { kind: 'floodlight_tower', x: 24, y: 0, z: -10.5, yaw: -0.4, height: 11 },
  ],
  graphics: [
    { x: -29, y: 0.02, z: 0, yaw: -Math.PI / 2, w: 6, h: 2.4, text: 'START', color: '#ff4b1f', floor: true },
    { x: 24, y: 0.02, z: 0, yaw: -Math.PI / 2, w: 8, h: 2.4, text: 'VELOCITY', color: '#ff4b1f', floor: true },
    { x: 45.18, y: 2.6, z: 0, yaw: -Math.PI / 2, w: 9, h: 1.7, text: 'VELOCITY', color: '#14202b' },
  ],
  zones: [],
  jumpPads: [],
  playerSpawns: [{ x: -30, y: 0.1, z: 0, yaw: -Math.PI / 2, team: 0 }],
  enemySpawns: [],
  zombieStations: [],
  parcoursRings: [],
  parcoursTargets: [
    { x: 33, y: 1.3, z: -3 },
    { x: 36, y: 1.3, z: 0 },
    { x: 39, y: 1.3, z: 3 },
    { x: 40, y: 1.65, z: -4 },
    { x: 42, y: 1.65, z: 1.5 },
  ],
};
