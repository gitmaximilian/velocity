import { both, hops, runWall, withParts } from './flow';
import { border, span } from './helpers';
import type { DressDef, MapDefinition, MapPropDef } from './MapTypes';

// Summit: a mountain hut between two cable-car platforms, high ground to the east. Two pistes run down past it.
const HIGH = 2.4;
const UP = 3.2;
const X = 51;
const Z = 40;
/** Inner edge of the pistes and the ridge both start from. */
const PISTE = 26;
const RIDGE = 6.4;

const SUMMIT: MapDefinition = {
  id: 'summit',
  backdrop: 'alps',
  weather: { dusk: 'snow', night: 'snow' },
  clearNight: true,
  sun: [-30, 34, 26],
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -14,
  previewCamera: { radius: 53, height: 22, lookY: 2.6 },
  blocks: [
    span(-X - 1, X + 1, -3, 0, -Z - 1, Z + 1, 'snow', { minimap: false }),
    span(14, 43, -2, HIGH, -PISTE, PISTE, 'snow', { minimap: false }),
    // Rock face below the plateau, broken up by ledges
    span(13.2, 14, 0, HIGH - 0.1, -PISTE, -13, 'rock', { minimap: false }),
    span(13.2, 14, 0, HIGH - 0.1, -7, 5, 'rock', { minimap: false }),
    span(12.2, 13.2, 0, 1.2, -4, 2, 'rock', { vaultable: true }),
    span(13.2, 14, 0, HIGH - 0.1, 17.6, PISTE, 'rock', { minimap: false }),
    border(-X - 1, X + 1, -Z - 1, -Z),
    border(-X - 1, X + 1, Z, Z + 1),
    border(-X - 1, -X, -Z, Z),
    border(X, X + 1, -Z, Z),

    // Hut, ground floor: stone base with openings, inner walls of boards
    span(-7, -2, 0, UP - 0.2, -8.2, -7.8, 'rock'),
    span(1, 7, 0, UP - 0.2, -8.2, -7.8, 'rock'),
    span(-7, -3, 0, UP - 0.2, 3.8, 4.2, 'rock'),
    span(-3, 3, 0, 0.9, 3.8, 4.2, 'rock', { vaultable: true }),
    span(3, 4.4, 0, UP - 0.2, 3.8, 4.2, 'rock'),
    span(-7.2, -6.8, 0, UP - 0.2, -7.8, -5, 'rock'),
    span(-7.2, -6.8, 0, UP - 0.2, -2.4, 3.8, 'rock'),
    span(6.8, 7.2, 0, UP - 0.2, -7.8, -4.4, 'rock'),
    span(6.8, 7.2, 0, UP - 0.2, -1.8, 4.2, 'rock'),
    span(-3, 3, 0.9, UP - 0.2, 3.94, 4.06, 'glass', { breakable: 'glass' }),
    span(-2.6, -2.46, 0, UP - 0.2, -7.8, -3.4, 'wood', { breakable: 'panel', minimap: false }),
    span(-2.5, 2, 0, UP - 0.2, -3.4, -3.26, 'wood', { breakable: 'panel', minimap: false }),
    // Upper floor with a stairwell on the east side, terrace to the south
    span(-7.6, 3.4, UP - 0.2, UP, -8.6, 7.6, 'timber', { minimap: false }),
    span(3.4, 7.6, UP - 0.2, UP, -8.6, -6, 'timber', { minimap: false }),
    span(3.4, 7.6, UP - 0.2, UP, 2, 7.6, 'timber', { minimap: false }),
    span(6, 7.6, UP - 0.2, UP, -6, 2, 'timber', { minimap: false }),
    span(-7, -6.8, UP, UP + 2.7, -8, 4, 'timber', { tone: 'main', minimap: false }),
    span(6.8, 7, UP, UP + 1, -8, 4, 'timber', { vaultable: true, minimap: false }),
    span(6.84, 6.96, UP + 1, UP + 2.7, -8, 4, 'glass', { breakable: 'glass', minimap: false }),
    span(-7, -3.6, UP, UP + 2.7, -8.2, -8, 'timber', { minimap: false }),
    span(-3.6, 3.6, UP, UP + 1, -8.2, -8, 'timber', { vaultable: true, minimap: false }),
    span(-3.6, 3.6, UP + 1, UP + 2.7, -8.16, -8.04, 'glass', { breakable: 'glass', minimap: false }),
    span(3.6, 7, UP, UP + 2.7, -8.2, -8, 'timber', { minimap: false }),
    span(-7, -3, UP, UP + 2.7, 4, 4.14, 'wood', { breakable: 'panel', minimap: false }),
    span(1, 7, UP, UP + 2.7, 4, 4.14, 'wood', { breakable: 'panel', minimap: false }),
    span(-8, 8, UP + 2.7, UP + 2.95, -9, 5, 'timber', { minimap: false }),
    span(-8.2, 8.2, UP + 2.95, UP + 3.35, -9.2, 5.2, 'snow', { minimap: false }),
    ...[-7.2, 0, 7.2].map((x) => span(x - 0.12, x + 0.12, 0, UP - 0.2, 7.2, 7.44, 'timber', { minimap: false })),

    // Cable-car platforms: valley side and summit side
    span(-32, -25.2, 0, UP, 8, 16, 'concrete', { trim: 'main' }),
    span(-32, -31.6, UP, UP + 3.6, 8, 16, 'timber', { tone: 'main', minimap: false }),
    span(-32, -25.4, UP + 3.6, UP + 3.8, 7.6, 16.4, 'steel', { minimap: false }),
    span(-32, -25.4, UP + 3.8, UP + 4.1, 7.6, 16.4, 'snow', { minimap: false }),
    span(16.2, 24, HIGH, 5.4, 8, 16, 'concrete', { trim: 'main' }),
    span(23.6, 24, 5.4, 9, 8, 16, 'timber', { tone: 'main', minimap: false }),
    span(16.6, 24, 9, 9.2, 7.6, 16.4, 'steel', { minimap: false }),
    span(16.6, 24, 9.2, 9.5, 7.6, 16.4, 'snow', { minimap: false }),
    ...[8.2, 15.8].flatMap((z) => [
      span(-25.8, -25.5, UP, UP + 3.6, z - 0.15, z + 0.15, 'steel', { minimap: false }),
      span(16.7, 17, 5.4, 9, z - 0.15, z + 0.15, 'steel', { minimap: false }),
    ]),
    // Snow drifts and walls as cover
    span(-20, -16, 0, 1.25, -10.4, -9.4, 'rock', { vaultable: true }),
    span(-17, -13.6, 0, 1.25, 1, 2, 'rock', { vaultable: true }),
    span(20, 23.6, HIGH, HIGH + 1.25, -6, -5, 'rock', { vaultable: true }),
    span(26, 27, HIGH, HIGH + 1.25, 0, 4, 'rock', { vaultable: true }),
    // Summit shelter
    span(20, 28, HIGH, HIGH + 3, -20.4, -20, 'timber', { tone: 'main' }),
    span(20, 20.4, HIGH, HIGH + 3, -20, -17.4, 'timber'),
    span(27.6, 28, HIGH, HIGH + 3, -20, -17.4, 'timber'),
    span(22.4, 25.6, HIGH, HIGH + 3, -13.4, -13.26, 'wood', { breakable: 'panel' }),
    span(19.6, 28.4, HIGH + 3, HIGH + 3.2, -20.8, -12.8, 'timber', { minimap: false }),
    span(19.4, 28.6, HIGH + 3.2, HIGH + 3.55, -21, -12.6, 'snow', { minimap: false }),
    ...[20.2, 27.8].map((x) => span(x - 0.15, x + 0.15, HIGH, HIGH + 3, -13.3, -13, 'timber', { minimap: false })),
  ],
  ramps: [
    { minX: 8.6, maxX: 14, minZ: -13, maxZ: -7, yStart: 0, yEnd: HIGH, axis: 'x', material: 'snow' },
    { minX: 8.6, maxX: 14, minZ: 11.4, maxZ: 17.6, yStart: 0, yEnd: HIGH, axis: 'x', material: 'snow' },
    { minX: 3.6, maxX: 5.8, minZ: -5.8, maxZ: 1.8, yStart: UP, yEnd: 0, axis: 'z', material: 'timber' },
    { minX: -30.4, maxX: -27, minZ: 0.8, maxZ: 8, yStart: 0, yEnd: UP, axis: 'z', material: 'steel' },
    { minX: 18.6, maxX: 22, minZ: 1.2, maxZ: 8, yStart: HIGH, yEnd: 5.4, axis: 'z', material: 'steel' },
    { minX: -7.4, maxX: -4.6, minZ: 7.6, maxZ: 14.6, yStart: UP, yEnd: 0, axis: 'z', material: 'timber' },
  ],
  props: [
    { kind: 'pylon', x: -4, y: 0, z: 17.6, height: 12.6 },
    { kind: 'logs', x: -10.4, y: 0, z: -4, axis: 'z' },
    { kind: 'logs', x: 10.4, y: 0, z: 7.6, axis: 'z' },
    { kind: 'logs', x: -14, y: 0, z: -16.4, axis: 'x' },
    { kind: 'counter', x: -4.6, y: 0, z: 1.4, axis: 'x', length: 3.4 },
    { kind: 'counter', x: 0, y: UP, z: -4, axis: 'x', length: 3.6 },
    { kind: 'crates', x: -5.2, y: 0, z: -6.2, cols: 2, rows: 2, axis: 'x' },
    { kind: 'crates', x: 1, y: 0, z: 10.6, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: 26.4, y: HIGH, z: -14.8, cols: 2, rows: 1, axis: 'x' },
    { kind: 'crates', x: -22, y: 0, z: 5, cols: 3, rows: 2, axis: 'z' },
    { kind: 'boulder', x: -21, z: -16, r: 1.9, seed: 3 },
    { kind: 'boulder', x: -9.6, z: 18.4, r: 1.5, seed: 5 },
    { kind: 'boulder', x: 5, z: -17.4, r: 1.7, seed: 8 },
    { kind: 'boulder', x: -24.4, z: -4, r: 1.2, seed: 9 },
    { kind: 'boulder', x: 9.4, z: 21, r: 1.3, seed: 12 },
    { kind: 'fir', x: -29, z: -20, height: 9, seed: 2 },
    { kind: 'fir', x: -25.6, z: -21.4, height: 7.4, seed: 4 },
    { kind: 'fir', x: -17, z: 20.6, height: 8.4, seed: 6 },
    { kind: 'fir', x: -29.4, z: -12, height: 8, seed: 7 },
    { kind: 'fir', x: 0, z: -21, height: 9.4, seed: 10 },
    { kind: 'fir', x: -12.6, z: 10.6, height: 7, seed: 11 },
    { kind: 'light_strip', x: 0, y: UP - 0.32, z: -1, axis: 'x', length: 4 },
    { kind: 'light_strip', x: 0, y: UP + 2.55, z: -1, axis: 'x', length: 5 },
    { kind: 'light_strip', x: 24, y: HIGH + 2.88, z: -17, axis: 'x', length: 4 },
    { kind: 'light_strip', x: -28.6, y: UP + 3.5, z: 12, axis: 'z', length: 4 },
    { kind: 'rail', x: 0, y: UP, z: 7.5, axis: 'x', length: 9 },
  ],
  graphics: [
    { x: 0, y: UP + 4.4, z: 5.1, yaw: 0, text: 'SUMMIT HUT', w: 11, h: 1.6, color: '#f5f7f8', bg: '#14202b', lit: true },
    { x: -31.58, y: UP + 1.9, z: 12, yaw: Math.PI / 2, text: 'VALLEY', w: 5, h: 1.6, color: '#f5f7f8' },
    { x: 23.58, y: 7.3, z: 12, yaw: -Math.PI / 2, text: 'SUMMIT', w: 6, h: 1.6, color: '#f5f7f8' },
  ],
  dress: [
    { k: 'paint', x: -4.4, y: 1.45, z: 4.2, yaw: 0, w: 2, h: 2.4, c: 'main' },
    { k: 'paint', x: 4, y: 1.45, z: -8.2, yaw: Math.PI, w: 5, h: 2.4, c: 'main', skew: 0.35 },
    { k: 'paint', x: -4.5, y: 1.45, z: -8.2, yaw: Math.PI, w: 3.4, h: 2.4, c: 'main', skew: 0.35 },
    { k: 'stripes', x: -7.2, y: 1.45, z: 0.8, yaw: -Math.PI / 2, w: 4.6, h: 2.4, c: 'main', n: 5 },
    { k: 'stripes', x: 7.2, y: 1.45, z: 1.2, yaw: Math.PI / 2, w: 4.6, h: 2.4, c: 'main', n: 5 },
    { k: 'camera', x: 6, y: 6.3, z: 5.2, yaw: 0 },
    // Sign on the roof: a board on two feet
    { k: 'box', x: 0, y: UP + 4.4, z: 5, w: 11.2, h: 1.8, d: 0.16, c: 'dark' },
    ...[-4, 4].map((x): DressDef => ({ k: 'box', x, y: UP + 4, z: 4.84, w: 0.16, h: 1.5, d: 0.16, c: 'steel' })),
  ],
  movers: [{ kind: 'gondola', x: -23.6, y: UP - 0.9, z: 12, w: 3.1, h: 0.9, d: 3.4, tx: 14.6, ty: 4.5, tz: 12, travel: 13, rest: 6 }],
  jumpPads: [
    { x: 11, y: 0, z: -19, radius: 1.3, boostY: 11.6, boostX: 7, boostZ: 0 },
    { x: -11.4, y: 0, z: 6.6, radius: 1.3, boostY: 12, boostX: 6, boostZ: -3 },
  ],
  playerSpawns: [
    { x: -48.4, y: 4.1, z: 0, yaw: Math.PI * -0.5, team: 0 },
    { x: -48.4, y: 4.1, z: -3.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -48.4, y: 4.1, z: 3.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -45, y: 0.1, z: -32, yaw: Math.PI * -0.5, team: 0 },
    { x: -45, y: 0.1, z: 32, yaw: Math.PI * -0.5, team: 0 },
    { x: -28, y: 0.1, z: -8, yaw: Math.PI * -0.5, team: 0 },
  ],
  enemySpawns: [
    { x: 48.4, y: RIDGE + 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 48.4, y: RIDGE + 0.1, z: -5, yaw: Math.PI * 0.5, team: 1 },
    { x: 48.4, y: RIDGE + 0.1, z: 5, yaw: Math.PI * 0.5, team: 1 },
    { x: 48.4, y: RIDGE + 0.1, z: -31, yaw: Math.PI * 0.5, team: 1 },
    { x: 48.4, y: RIDGE + 0.1, z: 31, yaw: Math.PI * 0.5, team: 1 },
    { x: 28, y: HIGH + 0.1, z: 19, yaw: Math.PI * 0.5, team: 1 },
    { x: 24, y: HIGH + 0.1, z: -18.4, yaw: Math.PI * 1, team: 1 },
    { x: -9, y: 0.1, z: -20, yaw: Math.PI * 1, team: 1 },
  ],
  zones: [
    { x: -21, y: 0, z: -7, r: 3.8 },
    { x: 0, y: 0, z: 0.6, r: 3.2 },
    { x: 23, y: HIGH, z: -9.6, r: 3.4 },
  ],
  gates: [
    { id: 'plateau_north', x: 13.8, y: HIGH - 0.2, z: -10, w: 0.4, h: 3, d: 5.96, cost: 1250 },
    { id: 'plateau_south', x: 13.8, y: HIGH - 0.2, z: 14.5, w: 0.4, h: 3, d: 6.16, cost: 1250 },
  ],
  barricades: [
    { x: -0.5, y: 0, z: -8, axis: 'x', w: 3 },
    { x: -7, y: 0, z: -3.7, axis: 'z', w: 2.6 },
    { x: 7, y: 0, z: -3.1, axis: 'z', w: 2.6 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 24, y: HIGH, z: -19.2, yaw: 0 },
    { kind: 'ammo', x: -9, y: 0, z: 2.4, yaw: -Math.PI / 2 },
    { kind: 'arsenal', x: 0.2, y: 0, z: -7.2, yaw: 0 },
    { kind: 'perk_plates', x: -24.4, y: 0, z: 17.6, yaw: 0 },
    { kind: 'perk_hands', x: -31.2, y: 0, z: -14.6, yaw: Math.PI / 2 },
    { kind: 'perk_tempo', x: -3.6, y: UP, z: -7.2, yaw: 0 },
    { kind: 'perk_run', x: 31, y: HIGH, z: 8, yaw: -Math.PI / 2 },
  ],
  parcoursRings: [
    { x: -21, y: 1.4, z: -7 },
    { x: -9.4, y: 1.4, z: -10 },
    { x: -0.5, y: 1.4, z: -8 },
    { x: 4.7, y: 3, z: -2 },
    { x: 0, y: UP + 1.4, z: 5.6 },
    { x: -6, y: 3, z: 11 },
    { x: 1, y: 1.4, z: 13.6 },
    { x: 11, y: 2.8, z: 14.5 },
    { x: 20.3, y: 5.4, z: 5 },
    { x: 24, y: HIGH + 1.4, z: -9 },
    { x: 24, y: HIGH + 1.4, z: -15.6 },
    { x: 11, y: 2.4, z: -10 },
  ],
  parcoursTargets: [
    { x: -14, y: 1.5, z: -13 },
    { x: 0, y: 1.5, z: -1 },
    { x: 5, y: UP + 1.5, z: 3 },
    { x: -9, y: 1.5, z: 13.6 },
    { x: 8, y: 1.5, z: 19 },
    { x: 28, y: HIGH + 1.5, z: 14 },
    { x: 30, y: HIGH + 1.5, z: -4 },
    { x: 21.6, y: HIGH + 1.5, z: -18.6 },
    { x: 9, y: 1.5, z: -15 },
    { x: -18, y: 1.5, z: 12 },
  ],
};

const PINES: MapPropDef[] = [
  [-49, -22, 9.4],
  [-48.6, 21.6, 8.6],
  [-41.4, -15, 7.6],
  [-41, 16.4, 8],
  [-49.4, -11, 8.2],
  [-49.4, 11.4, 7.4],
  [-34, 22.4, 7],
  [-35, -22, 8.4],
  [30, -23.4, 7.4],
  [31.4, 23, 8],
  [39, -20, 7.2],
  [39.4, 19, 7.8],
].map(([x, z, height], i) => ({ kind: 'fir', x, z, height, seed: 21 + i }));

export const MAP_SUMMIT = withParts(
  SUMMIT,
  {
    blocks: [
      // Ridge in the east with three ways down
      span(45, X + 1, 0, RIDGE, -Z - 1, Z + 1, 'snow', { minimap: false }),
      span(43, 45, 0, RIDGE, -PISTE, -8, 'rock', { minimap: false }),
      span(43, 45, 0, RIDGE, 8, PISTE, 'rock', { minimap: false }),
      // Banks show where the area ends
      ...[-1, 1].map((k) =>
        span(-X - 1, X + 1, 0, 1.2, Math.min(k * Z, k * (Z + 1.6)), Math.max(k * Z, k * (Z + 1.6)), 'snow', { minimap: false })
      ),
      span(-X - 1.6, -X, 0, 1.2, -Z, Z, 'snow', { minimap: false }),
      span(X, X + 1.6, RIDGE, RIDGE + 1.2, -Z, Z, 'snow', { minimap: false }),
      // Start house in the valley, as high as the slope needs
      span(-X, -46, 0, 4, -6, 6, 'timber', { tone: 'main' }),
      span(-X, -50.6, 4, 7.2, -6, 6, 'timber', { tone: 'main', minimap: false }),
      span(-X, -45.6, 7.2, 7.4, -6.4, 6.4, 'steel', { minimap: false }),
      span(-X, -45.6, 7.4, 7.75, -6.4, 6.4, 'snow', { minimap: false }),
      ...[-5.8, 5.8].map((z) => span(-46.3, -46, 4, 7.2, z - 0.15, z + 0.15, 'steel', { minimap: false })),
    ],
    ramps: [
      { minX: -46, maxX: -36, minZ: -5, maxZ: 5, yStart: 4, yEnd: 0, axis: 'x', material: 'snow' },
      { minX: 35, maxX: 45, minZ: -7, maxZ: 7, yStart: HIGH, yEnd: RIDGE, axis: 'x', material: 'snow' },
    ],
    props: PINES,
    graphics: [
      { x: -50.58, y: 5.7, z: 0, yaw: Math.PI / 2, text: 'START', w: 7, h: 1.8, color: '#f5f7f8' },
      { x: 45.24, y: 8.9, z: 0, yaw: -Math.PI / 2, text: 'RIDGE', w: 8, h: 1.7, color: '#f5f7f8', bg: '#14202b', lit: true },
    ],
    dress: [
      ...[-5, 5].map((z): DressDef => ({ k: 'box', x: 45.4, y: 8, z, w: 0.16, h: 3.4, d: 0.16, c: 'steel' })),
      { k: 'box', x: 45.33, y: 8.9, z: 0, w: 0.14, h: 1.9, d: 10.6, c: 'dark' },
      ...[-1, 1].map((k): DressDef => ({
        k: 'stripes',
        x: -10,
        y: 0.7,
        z: k * Z,
        yaw: k > 0 ? Math.PI : 0,
        w: 76,
        h: 0.5,
        c: 'route',
        n: 48,
      })),
    ],
  },
  // Pistes: long slope from the ridge, a wave to take off from, ice walls to run along
  ...both((s) => {
    const [a, b] = [Math.min(s * PISTE, s * Z), Math.max(s * PISTE, s * Z)];
    return {
      blocks: [
        // Snow bank along the hut side, open towards the valley and at two passages
        span(-33, -20, 0, 1.7, Math.min(s * 25, s * PISTE), Math.max(s * 25, s * PISTE), 'snow', { vaultable: true }),
        span(-12, 4, 0, 1.7, Math.min(s * 25, s * PISTE), Math.max(s * 25, s * PISTE), 'snow', { vaultable: true }),
        // Take-off of the wave
        span(4.4, 5, 0, 1.5, s * 33 - 4.6, s * 33 + 4.6, 'snow', { vaultable: true, minimap: false }),
      ],
      ramps: [
        { minX: 25, maxX: 45, minZ: a, maxZ: b, yStart: 0, yEnd: RIDGE, axis: 'x', material: 'snow' },
        { minX: 5, maxX: 12, minZ: s * 33 - 4.6, maxZ: s * 33 + 4.6, yStart: 1.5, yEnd: 0, axis: 'x', material: 'snow' },
        { minX: -3, maxX: 4.4, minZ: s * 33 - 4.6, maxZ: s * 33 + 4.6, yStart: 0, yEnd: 1.5, axis: 'x', material: 'snow' },
      ],
      props: [
        { kind: 'boulder', x: -27, z: s * 22.4, r: 1.3, seed: 31 + s },
        { kind: 'logs', x: -41, y: 0, z: s * 27.6, axis: 'z' },
      ],
      dress: [
        ...[-30, -8, 15].map((x): DressDef => ({
          k: 'chevrons',
          x,
          y: 0.01,
          z: s * 33,
          yaw: Math.PI,
          h: 2.2,
          c: 'main',
          n: 4,
          floor: true,
        })),
        // Gate over the start of the piste
        { k: 'box', x: 44.6, y: 9.6, z: s * 33, w: 0.3, h: 1.1, d: 14, c: 'main' },
        { k: 'box', x: 44.6, y: 8, z: s * 26.2, w: 0.2, h: 3.6, d: 0.2, c: 'steel' },
        { k: 'box', x: 44.6, y: 8, z: s * 39.8, w: 0.2, h: 3.6, d: 0.2, c: 'steel' },
      ],
      graphics: [
        { x: 44.42, y: 9.6, z: s * 33, yaw: -Math.PI / 2, text: s < 0 ? 'NORTH RUN' : 'SOUTH RUN', w: 9, h: 0.8, color: '#f5f7f8' },
      ],
    };
  }),
  // One more hop at the end of the pistes, before the climb to the start house
  ...both((s) => hops('x', s * 33.4, 3.4, 1, [[-39.5, -33.5]], { material: 'timber' })),
  runWall('x', -38.2, -28, -8, { h: 4, thick: 0.6 }),
  runWall('x', 38.2, -28, -8, { h: 4, thick: 0.6 }),
  hops(
    'x',
    -30.4,
    3.4,
    1,
    [
      [-27, -21],
      [-15, -9],
    ],
    { material: 'timber' }
  ),
  hops(
    'x',
    30.4,
    3.4,
    1,
    [
      [-27, -21],
      [-15, -9],
    ],
    { material: 'timber' }
  )
);
