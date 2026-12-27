import type { MapDefinition } from './MapTypes';

/** One straight line: every obstacle teaches exactly one move. The tutorial reads the same x positions. */
export const COURSE = {
  gate: -22,
  sprint: -13,
  bar: -8,
  gap: 1.5,
  wall: 14,
  block: 19.5,
  hop: 37.8,
  dive: 47.6,
  tunnel: 59,
  kick: 82.5,
  lane: 146,
  circle: { x: 162, z: 7 },
} as const;
const W = 14;

export const MAP_ACADEMY: MapDefinition = {
  id: 'academy',
  backdrop: 'city',
  sun: [18, 40, 26],
  bounds: { minX: -34, maxX: 174, minZ: -12, maxZ: 12 },
  killPlaneY: -12,
  previewCamera: { radius: 34, height: 18, lookY: 3 },
  blocks: [
    { x: -18.5, y: -0.6, z: 0, w: 31, h: 1.2, d: W, material: 'floor_tile' },
    { x: 3, y: -0.6, z: 0, w: 4, h: 1.2, d: W, material: 'floor_tile' },
    { x: 21.5, y: -0.6, z: 0, w: 17, h: 1.2, d: W, material: 'floor_tile' },
    { x: 50.65, y: -0.6, z: 0, w: 26.7, h: 1.2, d: W, material: 'floor_tile' },
    { x: 128, y: -0.6, z: 0, w: 92, h: 1.2, d: W, material: 'floor_tile' },
    // Pits are shallow: whoever falls in climbs out and tries again
    { x: 69, y: -1.7, z: 0, w: 210, h: 1, d: W + 8, material: 'concrete' },
    { x: 69, y: 1.8, z: -W / 2 - 0.4, w: 210, h: 6, d: 0.8, material: 'arch_white', vaultable: false },
    { x: 69, y: 1.8, z: W / 2 + 0.4, w: 210, h: 6, d: 0.8, material: 'arch_white', vaultable: false },
    { x: -34.4, y: 1.8, z: 0, w: 0.8, h: 6, d: W + 2, material: 'arch_white', vaultable: false },
    { x: 174.4, y: 1.8, z: 0, w: 0.8, h: 6, d: W + 2, material: 'arch_white', vaultable: false },
    // Gate
    { x: -22, y: 1.7, z: -4.6, w: 0.6, h: 3.4, d: 4.8, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: -22, y: 1.7, z: 4.6, w: 0.6, h: 3.4, d: 4.8, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: -22, y: 3.7, z: 0, w: 0.7, h: 0.6, d: W, material: 'signal_glut', vaultable: false },
    // Slide under
    { x: -8, y: 2.6, z: 0, w: 0.9, h: 2.8, d: W, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: -8.5, y: 1.36, z: 0, w: 0.06, h: 0.24, d: W, material: 'signal_glut', collidable: false },
    // Wall over the long pit
    { x: 9.5, y: 2.4, z: W / 2 - 0.5, w: 12, h: 4.8, d: 1, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: 9.5, y: 2.4, z: -W / 2 + 0.5, w: 12, h: 4.8, d: 1, material: 'arch_white', trim: 'dark', vaultable: false },
    // Climb
    { x: 18.6, y: 1.1, z: 0, w: 1.8, h: 2.2, d: W, material: 'arch_white' },
    { x: 18.6, y: 2.23, z: 0, w: 1.84, h: 0.06, d: W, material: 'signal_glut', collidable: false },
    // Dive: too low for a slide
    { x: 47, y: 2.475, z: 0, w: 0.9, h: 3.05, d: W, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: 46.5, y: 1.07, z: 0, w: 0.06, h: 0.24, d: W, material: 'signal_glut', collidable: false },
    // Crouch: long and low
    { x: 56, y: 2.6, z: 0, w: 5, h: 2.8, d: W, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: 53.46, y: 1.32, z: 0, w: 0.06, h: 0.24, d: W, material: 'signal_glut', collidable: false },
    // Two walls over the second long pit: run, kick off, run on
    { x: 68.5, y: 1.8, z: -4.8, w: 9, h: 6, d: 4.6, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: 77.5, y: 1.8, z: 4.8, w: 9, h: 6, d: 4.6, material: 'arch_white', trim: 'dark', vaultable: false },
    // Range
    { x: 154.5, y: 0.5, z: 0, w: 0.5, h: 1, d: 9, material: 'charcoal' },
    { x: 173.6, y: 2, z: 0, w: 0.8, h: 4, d: W, material: 'charcoal', vaultable: false },
  ],
  ramps: [],
  props: [
    { kind: 'floodlight_tower', x: -30, y: 0, z: -10.5, yaw: 0.4, height: 11 },
    { kind: 'floodlight_tower', x: 152, y: 0, z: -10.5, yaw: -0.4, height: 11 },
  ],
  graphics: [
    { x: -29, y: 0.02, z: 0, yaw: -Math.PI / 2, w: 6, h: 2.4, text: 'START', color: '#ff4b1f', floor: true },
    { x: 152, y: 0.02, z: 0, yaw: -Math.PI / 2, w: 8, h: 2.4, text: 'ACADEMY', color: '#14202b', floor: true },
    { x: 173.18, y: 2.6, z: 0, yaw: -Math.PI / 2, w: 9, h: 1.7, text: 'VELOCITY', color: '#f5f7f8' },
  ],
  dress: [
    { k: 'wall', x: 69, y: 0, z: -7, yaw: 0, w: 210, h: 4.8, c: 'white', every: 8, lamp: true },
    { k: 'wall', x: 69, y: 0, z: 7, yaw: Math.PI, w: 210, h: 4.8, c: 'white', every: 8, lamp: true },
    // Wall run over the pit
    { k: 'paint', x: 9.5, y: 2.3, z: -6, yaw: 0, w: 11.4, h: 1.9, c: 'route', skew: 0.35 },
    { k: 'paint', x: 9.5, y: 2.3, z: 6, yaw: Math.PI, w: 11.4, h: 1.9, c: 'route', skew: 0.35 },
    { k: 'chevrons', x: 9.5, y: 2.3, z: -5.98, yaw: 0, h: 1.3, c: 'white', n: 6 },
    { k: 'paint', x: -13, y: 0, z: 0, yaw: -Math.PI / 2, w: 3, h: 7, c: 'light', floor: true },
    { k: 'chevrons', x: -14, y: 0.006, z: 0, yaw: 0, h: 1.8, c: 'dark', n: 4, floor: true },
    // Slide hop, dive and wall kick
    { k: 'chevrons', x: 27, y: 0.006, z: 0, yaw: 0, h: 1.8, c: 'dark', n: 4, floor: true },
    { k: 'paint', x: 41, y: 0, z: 0, yaw: -Math.PI / 2, w: 3, h: 1.2, c: 'route', floor: true },
    { k: 'paint', x: 68.5, y: 2.3, z: -2.49, yaw: 0, w: 8.4, h: 1.9, c: 'route', skew: 0.35 },
    { k: 'chevrons', x: 68.5, y: 2.3, z: -2.47, yaw: 0, h: 1.3, c: 'white', n: 4 },
    { k: 'paint', x: 77.5, y: 2.3, z: 2.49, yaw: Math.PI, w: 8.4, h: 1.9, c: 'route', skew: 0.35 },
    // Hop lane: a mark for every jump, left and right in turn
    ...[0, 1, 2, 3, 4, 5].map((i) => ({
      k: 'paint' as const,
      x: 92 + i * 9.5,
      y: 0,
      z: i % 2 ? 2.6 : -2.6,
      yaw: -Math.PI / 2,
      w: 3,
      h: 5,
      c: 'light' as const,
      floor: true,
    })),
  ],
  zones: [],
  jumpPads: [],
  playerSpawns: [{ x: -30, y: 0.1, z: 0, yaw: -Math.PI / 2, team: 0 }],
  enemySpawns: [],
  zombieStations: [],
  parcoursRings: [],
  parcoursTargets: [
    { x: 161, y: 1.3, z: -3 },
    { x: 164, y: 1.3, z: 0 },
    { x: 167, y: 1.3, z: 3 },
    { x: 168, y: 1.65, z: -4 },
    { x: 170, y: 1.65, z: 1.5 },
  ],
};
