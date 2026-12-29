import { both, hops, pierced, runWall, withParts } from './flow';
import { span } from './helpers';
import type { DressDef, MapDefinition } from './MapTypes';

const X = 47;
const Z = 39;
/** Edge of the main roof and of the roofs next door: five metres of nothing in between. */
const EDGE = 23;
const NEXT = 28;
/** Balcony level, also the high start on both terraces. */
const UP = 3.84;

// Penthouse roof with a helipad in the middle. Terraces and two roofs next door make a ring around it, with a gap to jump
const SKYDECK: MapDefinition = {
  id: 'skydeck',
  backdrop: 'city',
  bounds: { minX: -X, maxX: X, minZ: -Z, maxZ: Z },
  killPlaneY: -10,
  previewCamera: { radius: 53, height: 26, lookY: 2.5 },
  blocks: [
    // East & West Skyscraper Decks (with central sunken tunnel cutout)
    { x: -22.75, y: -0.5, z: 0, w: 14.5, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: -11.75, y: -0.5, z: -13.25, w: 7.5, h: 1, d: 19.5, material: 'floor_tile', minimap: false },
    { x: -11.75, y: -1.95, z: -3.65, w: 7.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: -8.1, y: -1.95, z: -4.8, w: 0.3, h: 1.9, d: 2.4, material: 'concrete', minimap: false },
    { x: -11.75, y: -0.5, z: 13.25, w: 7.5, h: 1, d: 19.5, material: 'floor_tile', minimap: false },
    { x: -11.75, y: -1.95, z: 3.65, w: 7.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: -8.1, y: -1.95, z: 4.8, w: 0.3, h: 1.9, d: 2.4, material: 'concrete', minimap: false },
    { x: 22.75, y: -0.5, z: 0, w: 14.5, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 11.75, y: -0.5, z: -13.25, w: 7.5, h: 1, d: 19.5, material: 'floor_tile', minimap: false },
    { x: 11.75, y: -1.95, z: -3.65, w: 7.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: 8.1, y: -1.95, z: -4.8, w: 0.3, h: 1.9, d: 2.4, material: 'concrete', minimap: false },
    { x: 11.75, y: -0.5, z: 13.25, w: 7.5, h: 1, d: 19.5, material: 'floor_tile', minimap: false },
    { x: 11.75, y: -1.95, z: 3.65, w: 7.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: 8.1, y: -1.95, z: 4.8, w: 0.3, h: 1.9, d: 2.4, material: 'concrete', minimap: false },
    { x: 0, y: -1.95, z: -6.1, w: 16.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: 0, y: -1.95, z: 6.1, w: 16.5, h: 1.9, d: 0.3, material: 'concrete', minimap: false },
    { x: 0, y: -0.5, z: -14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },
    { x: 0, y: -0.5, z: 14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },

    // Subterranean Maintenance Tunnel Floor + Glowing Ceiling Light Strips
    { x: 0, y: -3.2, z: 0, w: 24, h: 0.6, d: 12, material: 'concrete', minimap: false },
    { x: 0, y: 0.96, z: -2.5, w: 11, h: 0.08, d: 0.18, material: 'arch_white', tone: 'main', collidable: false, minimap: false },
    { x: 0, y: 0.96, z: 2.5, w: 11, h: 0.08, d: 0.18, material: 'arch_white', tone: 'main', collidable: false, minimap: false },

    // Raised Central Helipad (y = 1.8) + Crisp 'H' Emblem & Corner Beacons
    { x: 0, y: 1.4, z: 0, w: 13.4, h: 0.8, d: 11.4, material: 'arch_white', tone: 'main', vaultable: false },
    { x: 0, y: 1.83, z: 0, w: 6.4, h: 0.06, d: 0.72, material: 'arch_white', collidable: false },
    { x: -2.9, y: 1.83, z: 0, w: 0.72, h: 0.06, d: 5.4, material: 'arch_white', collidable: false },
    { x: 2.9, y: 1.83, z: 0, w: 0.72, h: 0.06, d: 5.4, material: 'arch_white', collidable: false },

    // Rooftop Glass Perimeter Balustrades (panoramic 360° city skyline view!)

    // West Penthouse Office Facade (2nd floor sniper balcony + roof + architectural fins)
    { x: -24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: -24.5, y: 7.1, z: 0, w: 10.2, h: 0.4, d: 25, material: 'arch_white', trim: 'main', vaultable: false },
    { x: -20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: -20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: -20.1, y: 4.4, z: 0, w: 0.3, h: 1.1, d: 18, material: 'glass', breakable: 'glass' },

    // East Penthouse Office Facade (symmetric mirror)
    { x: 24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: 24.5, y: 7.1, z: 0, w: 10.2, h: 0.4, d: 25, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 20.1, y: 4.4, z: 0, w: 0.3, h: 1.1, d: 18, material: 'glass', breakable: 'glass' },

    // South High Tower-Crane Mast + Suspended Steel Boom Catwalk
    { x: 0, y: 6.5, z: 21.5, w: 2.2, h: 13.0, d: 2.2, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 0, y: 12.6, z: 14.0, w: 1.6, h: 1.4, d: 18.0, material: 'arch_white', collidable: false, minimap: false },
    { x: 0, y: 4.6, z: 17.5, w: 24, h: 0.45, d: 2.6, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 0, y: 4.86, z: 17.5, w: 24, h: 0.08, d: 0.25, material: 'arch_white', tone: 'main', collidable: false },
  ],
  ramps: [
    { minX: -6.5, maxX: 6.5, minZ: -10.5, maxZ: -5.5, yStart: 0, yEnd: 1.8, axis: 'z', material: 'concrete' },
    { minX: -6.5, maxX: 6.5, minZ: 5.5, maxZ: 10.5, yStart: 1.8, yEnd: 0, axis: 'z', material: 'concrete' },
    { minX: -15.5, maxX: -9.0, minZ: -3.5, maxZ: 3.5, yStart: 0, yEnd: -2.9, axis: 'x', material: 'charcoal' },
    { minX: 9.0, maxX: 15.5, minZ: -3.5, maxZ: 3.5, yStart: -2.9, yEnd: 0, axis: 'x', material: 'charcoal' },
    { minX: -26.5, maxX: -22.5, minZ: -19.0, maxZ: -12.0, yStart: 0, yEnd: 3.85, axis: 'z', material: 'charcoal' },
    { minX: 22.5, maxX: 26.5, minZ: -19.0, maxZ: -12.0, yStart: 0, yEnd: 3.85, axis: 'z', material: 'charcoal' },
    { minX: -19.5, maxX: -12.0, minZ: 16.2, maxZ: 18.8, yStart: 0, yEnd: 4.85, axis: 'x', material: 'charcoal' },
  ],
  props: [
    // Detailed Rooftop HVAC Clusters
    { kind: 'hvac_cluster', x: -12.5, y: 0, z: -13.5 },
    { kind: 'hvac_cluster', x: 12.5, y: 0, z: -13.5 },
    { kind: 'hvac_cluster', x: -12.5, y: 0, z: 12.0 },
    { kind: 'hvac_cluster', x: 12.5, y: 0, z: 12.0 },

    // Tactical Jersey Cover & North Flank Walk-Through Service Container
    { kind: 'iso_container', x: 0, y: 0, z: -15.5, axis: 'x', theme: 'navy', openThrough: true },
    { kind: 'jersey_barrier', x: -16.5, y: 0, z: -5.8, axis: 'z', length: 3.4 },
    { kind: 'jersey_barrier', x: 16.5, y: 0, z: -5.8, axis: 'z', length: 3.4 },
    { kind: 'slide_gate', x: 0, y: -2.9, z: 0, axis: 'z', width: 5.0 },

    { kind: 'crates', x: -9.5, y: 0, z: -18.6, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: 9.5, y: 0, z: 20.2, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: -24.6, y: 0, z: 6.4, cols: 2, rows: 1, axis: 'z' },
    { kind: 'crates', x: 24.6, y: 0, z: -6.4, cols: 2, rows: 1, axis: 'z' },

    // Office Entrance Glass Canopies
    { kind: 'glass_canopy', x: -17.5, y: 0, z: 0, w: 4.8, d: 10.0, height: 3.6 },
    { kind: 'glass_canopy', x: 17.5, y: 0, z: 0, w: 4.8, d: 10.0, height: 3.6 },

    // Floodlight Masts & VELOCITY Rooftop Banners
    { kind: 'floodlight_tower', x: -45.6, y: 0, z: -37.6, yaw: Math.PI * 0.25, height: 11 },
    { kind: 'floodlight_tower', x: 45.6, y: 0, z: -37.6, yaw: -Math.PI * 0.25, height: 11 },
    { kind: 'arena_banner', x: -28.8, y: 5.2, z: -15, yaw: Math.PI * 0.5, label: 'WEST', subLabel: 'PENTHOUSE' },
    { kind: 'arena_banner', x: 28.8, y: 5.2, z: -15, yaw: -Math.PI * 0.5, label: 'EAST', subLabel: 'PENTHOUSE' },
  ],
  graphics: [
    { x: 0, y: 0.03, z: 15.6, yaw: 0, floor: true, text: 'SKYDECK', w: 14, h: 2.8, color: '#0a5c80' },
    { x: -13.6, y: 0.03, z: 8, yaw: Math.PI / 2, floor: true, text: '09', w: 6, h: 5, color: '#00a9c9' },
    { x: 13.6, y: 0.03, z: -8, yaw: -Math.PI / 2, floor: true, text: '27', w: 6, h: 5, color: '#00a9c9' },
    { x: -29.38, y: 5.6, z: 16.5, yaw: Math.PI / 2, text: 'WEST', w: 6, h: 2, color: '#14202b' },
    { x: 29.38, y: 5.6, z: 16.5, yaw: -Math.PI / 2, text: 'EAST', w: 6, h: 2, color: '#14202b' },
  ],
  dress: [
    { k: 'paint', x: -29.4, y: 2.2, z: 17.2, yaw: Math.PI / 2, w: 9, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: 29.4, y: 2.2, z: 17.2, yaw: -Math.PI / 2, w: 9, h: 4, c: 'main', skew: 0.35 },
    { k: 'stripes', x: -29.4, y: 2.2, z: -17.2, yaw: Math.PI / 2, w: 9, h: 4, c: 'main', n: 6 },
    { k: 'stripes', x: 29.4, y: 2.2, z: -17.2, yaw: -Math.PI / 2, w: 9, h: 4, c: 'main', n: 6 },
    { k: 'paint', x: -17.6, y: 0, z: 0, yaw: Math.PI / 2, w: 12, h: 4, c: 'main', floor: true },
    { k: 'paint', x: 17.6, y: 0, z: 0, yaw: Math.PI / 2, w: 12, h: 4, c: 'main', floor: true },
    // Taxiway along the long sides, with arrows to the penthouses
    ...[-1, 1].flatMap((s): DressDef[] => [
      { k: 'paint', x: 0, y: 0, z: s * 13.2, yaw: 0, w: 38, h: 0.2, c: 'main', floor: true },
      { k: 'paint', x: 0, y: 0, z: s * 13.7, yaw: 0, w: 38, h: 0.2, c: 'main', floor: true },
      { k: 'chevrons', x: -15.5, y: 0, z: s * 15.4, yaw: Math.PI, h: 1.8, c: 'main', n: 4, floor: true },
      { k: 'chevrons', x: 15.5, y: 0, z: s * 15.4, yaw: 0, h: 1.8, c: 'main', n: 4, floor: true },
    ]),
    { k: 'stripes', x: 0, y: 0, z: -11.4, yaw: 0, w: 13, h: 0.7, c: 'main', n: 14, floor: true },
    { k: 'stripes', x: 0, y: 0, z: 11.4, yaw: 0, w: 13, h: 0.7, c: 'main', n: 14, floor: true },
    // Lamps below the decks
    { k: 'box', x: -24.5, y: 3.34, z: 0, w: 0.24, h: 0.06, d: 18, c: 'lamp' },
    { k: 'box', x: -24.5, y: 6.86, z: 0, w: 0.24, h: 0.06, d: 18, c: 'lamp' },
    { k: 'box', x: 24.5, y: 3.34, z: 0, w: 0.24, h: 0.06, d: 18, c: 'lamp' },
    { k: 'box', x: 24.5, y: 6.86, z: 0, w: 0.24, h: 0.06, d: 18, c: 'lamp' },
    { k: 'box', x: 0, y: 4.34, z: 17.5, w: 17, h: 0.06, d: 0.24, c: 'lamp' },
    { k: 'screen', x: 0, y: 9, z: -44, yaw: 0, w: 12, h: 3.8, text: 'PLUM AIR', sub: 'NEXT STOP: EVERYWHERE', legs: 9 },
    { k: 'camera', x: -29.4, y: 6.5, z: 13, yaw: Math.PI / 2 },
  ],
  movers: [
    // Building lift between the two balconies
    { kind: 'lift', x: -18.2, y: 3.61, z: 10.7, w: 2.8, h: 0.22, d: 2.4, tx: 18.2, ty: 3.61, tz: 10.7, travel: 10, rest: 4 },
  ],
  zones: [
    { x: -23.5, y: 0, z: 0, r: 3.6 },
    { x: 0, y: 1.8, z: 0, r: 4 },
    { x: 23.5, y: 0, z: 0, r: 3.6 },
  ],
  gates: [
    { id: 'balcony_west', x: -24.5, y: 3.84, z: -11.9, w: 9.4, h: 3, d: 0.3, cost: 1000 },
    { id: 'balcony_east', x: 24.5, y: 3.84, z: -11.9, w: 9.4, h: 3, d: 0.3, cost: 1000 },
  ],
  barricades: [
    { x: -8.7, y: -2.9, z: 0, axis: 'z', w: 7 },
    { x: 8.7, y: -2.9, z: 0, axis: 'z', w: 7 },
  ],
  jumpPads: [
    { x: 14.5, y: 0, z: 17.5, radius: 1.35, boostY: 12.2, boostX: -3.2, boostZ: 0 },
    { x: 0, y: 0, z: -20.0, radius: 1.35, boostY: 11.4, boostX: 0, boostZ: 4.5 },
  ],
  playerSpawns: [
    { x: -43, y: UP + 0.1, z: 0, yaw: Math.PI * -0.5, team: 0 },
    { x: -43, y: UP + 0.1, z: -3.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -43, y: UP + 0.1, z: 3.4, yaw: Math.PI * -0.5, team: 0 },
    { x: -39, y: 0.1, z: 25, yaw: Math.PI * -0.75, team: 0 },
    { x: -39, y: 0.1, z: -25, yaw: Math.PI * -0.25, team: 0 },
    { x: -24, y: UP + 0.1, z: -4, yaw: Math.PI * -0.5, team: 0 },
  ],
  enemySpawns: [
    { x: 43, y: UP + 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 43, y: UP + 0.1, z: -3.4, yaw: Math.PI * 0.5, team: 1 },
    { x: 43, y: UP + 0.1, z: 3.4, yaw: Math.PI * 0.5, team: 1 },
    { x: 39, y: 0.1, z: -25, yaw: Math.PI * 0.25, team: 1 },
    { x: 39, y: 0.1, z: 25, yaw: Math.PI * 0.75, team: 1 },
    { x: 24, y: UP + 0.1, z: 4, yaw: Math.PI * 0.5, team: 1 },
    { x: 0, y: 2.0, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 0, y: 5.0, z: 17.5, yaw: Math.PI * 1, team: 1 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: -2.9, z: -4.2, yaw: 0 },
    { kind: 'ammo', x: -26.5, y: 0, z: 0, yaw: Math.PI * 0.5 },
    { kind: 'arsenal', x: 26.5, y: 0, z: 0, yaw: -Math.PI * 0.5 },
    { kind: 'perk_plates', x: -24, y: 3.85, z: 8, yaw: Math.PI * 0.5 },
    { kind: 'perk_hands', x: 24, y: 3.85, z: 8, yaw: -Math.PI * 0.5 },
    { kind: 'perk_tempo', x: -7.5, y: 0, z: -19.5, yaw: 0 },
    { kind: 'perk_run', x: 7.5, y: 0, z: -19.5, yaw: 0 },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: -10 },
    { x: -8, y: 1.4, z: -15.5 },
    { x: 0, y: 1.4, z: -15.5 },
    { x: 0, y: 3.2, z: 0 },
    { x: 0, y: 3.2, z: 7 },
    { x: -10, y: 2.2, z: 16 },
    { x: -4, y: 6.2, z: 17.5 },
    { x: 8, y: 6.2, z: 17.5 },
    { x: 16, y: 1.5, z: 10 },
    { x: 12, y: -1.4, z: 0 },
    { x: 0, y: -2.0, z: 0 },
    { x: -12, y: -1.4, z: 0 },
  ],
  parcoursTargets: [
    { x: -22, y: 5.1, z: -4 },
    { x: -12.5, y: 3.1, z: -13.5 },
    { x: 8, y: 1.4, z: -19 },
    { x: 12.5, y: 3.1, z: -13.5 },
    { x: 22, y: 5.1, z: 2 },
    { x: 16, y: 1.4, z: 14 },
    { x: 0, y: 6.1, z: 17.5 },
    { x: -12.5, y: 3.1, z: 12 },
    { x: 4, y: -1.6, z: 3 },
    { x: -5, y: 3.1, z: 0 },
  ],
};

export const MAP_SKYDECK = withParts(
  SKYDECK,
  // The facades open on two levels: doors below, the balcony runs through to the terrace
  ...both((s) =>
    pierced(
      'z',
      s * 29.8,
      [
        [-EDGE, -11.6],
        [-6.8, -5],
        [5, 6.8],
        [11.6, EDGE],
      ],
      { h: 7.2, every: 99 }
    )
  ),
  ...both((s) => ({
    blocks: [
      span(s * 29.8 - 0.4, s * 29.8 + 0.4, 0, UP - 0.02, -5, 5, 'arch_white'),
      ...both((k) => ({
        blocks: [span(s * 29.8 - 0.4, s * 29.8 + 0.4, 3.4, 7.2, Math.min(k * 6.8, k * 11.6), Math.max(k * 6.8, k * 11.6), 'arch_white')],
      })).flatMap((p) => p.blocks!),
      // Terrace with the high start in the middle and a slope to each side
      span(Math.min(s * 30, s * (X + 0.4)), Math.max(s * 30, s * (X + 0.4)), -1, 0, -NEXT, NEXT, 'floor_tile', { minimap: false }),
      span(Math.min(s * 30.2, s * X), Math.max(s * 30.2, s * X), 0, UP, -6, 6, 'floor_tile'),
      span(s * X - 0.4, s * X + 0.4, 0, 6.4, -Z, Z, 'arch_white', { minimap: false }),
    ],
    ramps: both((k) => ({
      ramps: [
        {
          minX: Math.min(s * 33, s * 46),
          maxX: Math.max(s * 33, s * 46),
          minZ: Math.min(k * 6, k * 16),
          maxZ: Math.max(k * 6, k * 16),
          yStart: k < 0 ? 0 : UP,
          yEnd: k < 0 ? UP : 0,
          axis: 'z',
          material: 'charcoal',
        },
      ],
    })).flatMap((p) => p.ramps!),
    dress: [
      { k: 'wall', x: s * (X - 0.4), y: 0, z: 0, yaw: (-s * Math.PI) / 2, w: Z * 2, h: 6.4, c: 'main', every: 11.4, lamp: true },
      { k: 'paint', x: s * (X - 0.4), y: 3.2, z: 22.2, yaw: (-s * Math.PI) / 2, w: 14, h: 5.4, c: 'main', skew: 0.35 },
      { k: 'stripes', x: s * (X - 0.4), y: 3.2, z: -22.2, yaw: (-s * Math.PI) / 2, w: 14, h: 5.4, c: 'main', n: 8 },
      ...both((k) => ({
        dress: [
          {
            k: 'chevrons',
            x: s * 39,
            y: UP + 0.01,
            z: k * 3.4,
            yaw: k > 0 ? -Math.PI / 2 : Math.PI / 2,
            h: 2,
            c: 'main',
            n: 3,
            floor: true,
          },
          { k: 'chevrons', x: s * 24, y: 0, z: k * 19.6, yaw: s < 0 ? 0 : Math.PI, h: 1.8, c: 'main', n: 4, floor: true },
        ],
      })).flatMap((p) => p.dress!),
    ],
    graphics: [
      { x: s * (X - 0.42), y: 5.1, z: 0, yaw: (-s * Math.PI) / 2, text: s < 0 ? 'WEST' : 'EAST', w: 8, h: 1.9, color: '#0a5c80' },
      { x: s * (X - 0.44), y: 3.2, z: 22.2, yaw: (-s * Math.PI) / 2, text: 'SKYDECK', w: 10, h: 2.4, color: '#14202b' },
    ],
  })),
  // The roofs next door, bridges, and railings that leave the best places to jump open
  ...both((s) => ({
    blocks: [
      span(-X - 0.4, X + 0.4, -1, 0, Math.min(s * NEXT, s * (Z + 0.4)), Math.max(s * NEXT, s * (Z + 0.4)), 'floor_tile', {
        minimap: false,
      }),
      span(-X, X, 0, 2.2, s * Z - 0.18, s * Z + 0.18, 'glass'),
      span(-9, 9, 0, 1.2, s * (NEXT + 0.24) - 0.18, s * (NEXT + 0.24) + 0.18, 'glass'),
      ...[-24.2, 24.2, 0].map((x) => span(x - (x ? 5.4 : 9), x + (x ? 5.4 : 9), 0, 1.8, s * 22.8 - 0.18, s * 22.8 + 0.18, 'glass')),
      ...[-14, 14].map((x) => span(x - 1.7, x + 1.7, -0.3, 0, Math.min(s * EDGE, s * NEXT), Math.max(s * EDGE, s * NEXT), 'steel')),
    ],
    dress: [
      { k: 'box', x: 0, y: 1.24, z: s * (NEXT + 0.24), w: 18, h: 0.08, d: 0.42, c: 'white' },
      { k: 'box', x: 0, y: 2.24, z: s * Z, w: X * 2, h: 0.08, d: 0.42, c: 'white' },
      ...[-24.2, 24.2, 0].map((x): DressDef => ({ k: 'box', x, y: 1.84, z: s * 22.8, w: x ? 10.8 : 18, h: 0.08, d: 0.42, c: 'white' })),
      { k: 'stripes', x: 0, y: 0, z: s * (NEXT + 0.85), yaw: 0, w: 58, h: 0.6, c: 'route', n: 48, floor: true },
      ...[-14, 14].map((x): DressDef => ({ k: 'stripes', x, y: 0, z: s * 22.3, yaw: 0, w: 9, h: 0.6, c: 'route', n: 9, floor: true })),
      { k: 'chevrons', x: -33, y: 0, z: s * 32, yaw: 0, h: 2, c: 'main', n: 4, floor: true },
      { k: 'chevrons', x: 33, y: 0, z: s * 32, yaw: Math.PI, h: 2, c: 'main', n: 4, floor: true },
    ],
  })),
  // Boards across the gap: the long way over is along the wall
  ...both((s) => runWall('z', s * 20.4, 20.4, 30.6, { h: 4.6, thick: 0.6 })),
  ...both((s) => runWall('z', s * 20.4, -30.6, -20.4, { h: 4.6, thick: 0.6 })),
  // North roof: plant room lids one hop apart. South roof: a long wall with two pads up to the crane
  hops('x', -32.6, 3.6, 1.1, [
    [-25, -18],
    [-12, -5],
    [5, 12],
    [18, 25],
  ]),
  runWall('x', 32.4, -9, 9, { h: 4.6 }),
  // Second lane along the edge: walls over the gaps of the lids in the north, lids of its own in the south
  ...both((s) => runWall('x', -36.4, s * 15 - 5, s * 15 + 5, { h: 4.2, thick: 0.6 })),
  hops('x', 36.3, 2.6, 1.1, [
    [-28, -20.5],
    [-12, -4],
    [4, 12],
    [20.5, 28],
  ]),
  {
    jumpPads: [-16, 16].map((x) => ({ x, y: 0, z: 32, radius: 1.35, boostY: 16.2, boostX: x < 0 ? 5 : -5, boostZ: -14.5 })),
  }
);
