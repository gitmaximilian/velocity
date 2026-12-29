import type { DressDef, MapDefinition } from './MapTypes';

/** How a target moves: `span` metres to each side, at `speed` metres per second. */
export interface TargetPlan {
  x: number;
  z: number;
  name?: string;
  hp?: number;
  /** Behind a low wall, only head and shoulders to be seen. */
  low?: boolean;
  move?: { kind: 'slide' | 'dodge' | 'jump'; span: number; speed: number };
}
export const STAND = { low: 1.05 } as const;
/** Distances with a line and a number on the floor. */
export const MARKS = [10, 25, 50, 75, 100] as const;
/** Three lanes: left they stand, in the middle they run, right they do what people do. */
export const TARGETS: TargetPlan[] = [
  { x: 10, z: -17 },
  { x: 25, z: -14.5 },
  { x: 50, z: -12 },
  { x: 75, z: -16 },
  { x: 100, z: -13.5 },
  { x: 15, z: 0, move: { kind: 'slide', span: 4.5, speed: 3 } },
  { x: 30, z: 0, move: { kind: 'slide', span: 6, speed: 6.5 } },
  { x: 50, z: 0, move: { kind: 'dodge', span: 5, speed: 5 } },
  { x: 75, z: 0, move: { kind: 'slide', span: 6, speed: 4 } },
  { x: 12, z: 15, name: '500 HP', hp: 500 },
  { x: 25, z: 13, move: { kind: 'jump', span: 3.5, speed: 3 } },
  // Comes out on both sides of its wall
  { x: 40, z: 14, move: { kind: 'slide', span: 3.4, speed: 2.6 } },
  { x: 60, z: 14, low: true },
];
const [NEAR, FAR, SIDE] = [-14, 108, 20];
const LONG = FAR - NEAR;
const MID = (FAR + NEAR) / 2;

export const MAP_RANGE: MapDefinition = {
  id: 'range',
  backdrop: 'city',
  sun: [-18, 40, 26],
  bounds: { minX: NEAR, maxX: FAR, minZ: -SIDE, maxZ: SIDE },
  killPlaneY: -12,
  previewCamera: { radius: 34, height: 18, lookY: 3 },
  blocks: [
    { x: MID, y: -0.6, z: 0, w: LONG, h: 1.2, d: SIDE * 2, material: 'floor_tile' },
    { x: MID, y: 2.4, z: -SIDE - 0.4, w: LONG, h: 4.8, d: 0.8, material: 'arch_white', vaultable: false },
    { x: MID, y: 2.4, z: SIDE + 0.4, w: LONG, h: 4.8, d: 0.8, material: 'arch_white', vaultable: false },
    { x: NEAR - 0.4, y: 2.4, z: 0, w: 0.8, h: 4.8, d: SIDE * 2 + 1.6, material: 'arch_white', vaultable: false },
    { x: FAR + 0.4, y: 3.4, z: 0, w: 0.8, h: 6.8, d: SIDE * 2 + 1.6, material: 'charcoal', vaultable: false },
    // Three stands with a way through between them
    ...[-14, 0, 14].flatMap((z) => [
      { x: 0, y: 0.5, z, w: 0.6, h: 1, d: 8, material: 'charcoal' as const },
      { x: 0, y: 1.03, z, w: 0.66, h: 0.06, d: 8.06, material: 'signal_glut' as const, collidable: false },
    ]),
    // Cover on the right lane
    { x: 38.8, y: 1.2, z: 14, w: 0.6, h: 2.4, d: 3.2, material: 'arch_white', trim: 'dark', vaultable: false },
    { x: 58.9, y: 0.42, z: 14, w: 0.6, h: 0.84, d: 3.6, material: 'charcoal' },
  ],
  ramps: [],
  props: [
    { kind: 'floodlight_tower', x: -11, y: 0, z: -17.5, yaw: 0.4, height: 11 },
    { kind: 'floodlight_tower', x: -11, y: 0, z: 17.5, yaw: -0.4, height: 11 },
  ],
  graphics: [
    { x: FAR - 0.02, y: 4.2, z: 0, yaw: -Math.PI / 2, w: 18, h: 3.2, text: 'VELOCITY', color: '#f5f7f8' },
    ...MARKS.map((x) => ({
      x: x - 2.4,
      y: 0.02,
      z: 7.4,
      yaw: -Math.PI / 2,
      w: 5,
      h: 2.6,
      text: String(x),
      color: '#14202b',
      floor: true,
    })),
    ...MARKS.map((x) => ({
      x: x - 2.4,
      y: 0.02,
      z: -7.4,
      yaw: -Math.PI / 2,
      w: 5,
      h: 2.6,
      text: String(x),
      color: '#14202b',
      floor: true,
    })),
  ],
  dress: [
    { k: 'wall', x: MID, y: 0, z: -SIDE, yaw: 0, w: LONG, h: 4.8, c: 'white', every: 8, lamp: true },
    { k: 'wall', x: MID, y: 0, z: SIDE, yaw: Math.PI, w: LONG, h: 4.8, c: 'white', every: 8, lamp: true },
    ...MARKS.map((x): DressDef => ({ k: 'paint', x, y: 0, z: 0, yaw: -Math.PI / 2, w: SIDE * 2 - 1, h: 0.22, c: 'route', floor: true })),
  ],
  zones: [],
  jumpPads: [],
  playerSpawns: [{ x: -7, y: 0.1, z: 0, yaw: -Math.PI / 2, team: 0 }],
  enemySpawns: [],
  zombieStations: [],
  parcoursRings: [],
  parcoursTargets: [],
};
