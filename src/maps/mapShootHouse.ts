import type { MapDefinition } from './MapTypes';

// Shoot House: Iconic 3-lane Alpine Tactical training ground (56m x 44m)
export const MAP_SHOOT_HOUSE: MapDefinition = {
  id: 'shoot_house',
  name: 'Shoot House',
  subtitle: '3-Lane Trainingsgelände · Büro & Container-Flanke',
  accentTag: 'CQB / 3-LANE',
  bounds: { minX: -28, maxX: 28, minZ: -22, maxZ: 22 },
  killPlaneY: -12,
  previewCamera: { radius: 34, height: 18, lookY: 3 },
  blocks: [
    // Main ground slab
    { x: 0, y: -0.5, z: 0, w: 58, h: 1, d: 46, material: 'floor_tile', minimap: false },
    // Outer perimeter walls (Alpine White + Signal-Glut top trim)
    { x: 0, y: 3.5, z: -22.5, w: 58, h: 7, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 3.5, z: 22.5, w: 58, h: 7, d: 1, material: 'arch_white', vaultable: false },
    { x: -28.5, y: 3.5, z: 0, w: 1, h: 7, d: 46, material: 'arch_white', vaultable: false },
    { x: 28.5, y: 3.5, z: 0, w: 1, h: 7, d: 46, material: 'arch_white', vaultable: false },

    // Central Lane Sniper Walls (classic Shoot House headglitch concrete mounts)
    { x: -16.5, y: 0.75, z: 0, w: 1.2, h: 1.5, d: 4.6, material: 'concrete', vaultable: true },
    { x: -16.5, y: 1.54, z: 0, w: 1.24, h: 0.08, d: 4.64, material: 'signal_glut', collidable: false },
    { x: 16.5, y: 0.75, z: 0, w: 1.2, h: 1.5, d: 4.6, material: 'concrete', vaultable: true },
    { x: 16.5, y: 1.54, z: 0, w: 1.24, h: 0.08, d: 4.64, material: 'signal_glut', collidable: false },

    // Mid-lane tactical concrete dividers (with side gaps for slide-cancels)
    { x: 0, y: 1.1, z: -3.8, w: 5.5, h: 2.2, d: 1.0, material: 'concrete', vaultable: true },
    { x: 0, y: 1.1, z: 3.8, w: 5.5, h: 2.2, d: 1.0, material: 'concrete', vaultable: true },
    { x: -8, y: 0.65, z: 0, w: 2.2, h: 1.3, d: 2.2, material: 'sand', vaultable: true },
    { x: 8, y: 0.65, z: 0, w: 2.2, h: 1.3, d: 2.2, material: 'sand', vaultable: true },

    // North Lane: Elevated Two-Story Office Gallery (with dive-through window gap facing mid!)
    // Ground walls leaving wide doors on east & west
    { x: -7, y: 1.75, z: -14.5, w: 1.0, h: 3.5, d: 9.0, material: 'arch_white', vaultable: false },
    { x: 7, y: 1.75, z: -14.5, w: 1.0, h: 3.5, d: 9.0, material: 'arch_white', vaultable: false },
    // Upper floor slab
    { x: 0, y: 3.6, z: -14.5, w: 16, h: 0.4, d: 9.5, material: 'concrete', vaultable: false },
    // Low window sills on upper floor (dive-through openings!)
    { x: -4.8, y: 4.35, z: -9.9, w: 4.4, h: 1.1, d: 0.5, material: 'arch_white', vaultable: true },
    { x: 4.8, y: 4.35, z: -9.9, w: 4.4, h: 1.1, d: 0.5, material: 'arch_white', vaultable: true },
    { x: 0, y: 4.95, z: -9.9, w: 3.6, h: 0.14, d: 0.54, material: 'signal_glut', collidable: false },
    // Office glass balustrade wing
    { x: 0, y: 4.45, z: -19.0, w: 15.6, h: 1.3, d: 0.3, material: 'glass', vaultable: true },

    // South Lane: Shipping Container CQB Flank (Slate Navy + Signal-Glut trim)
    { x: -11, y: 1.5, z: 14.5, w: 8.5, h: 3.0, d: 3.2, material: 'slate_navy', vaultable: false },
    { x: -11, y: 3.06, z: 14.5, w: 8.54, h: 0.12, d: 3.24, material: 'signal_glut', collidable: false },
    { x: 11, y: 1.5, z: 14.5, w: 8.5, h: 3.0, d: 3.2, material: 'slate_navy', vaultable: false },
    { x: 11, y: 3.06, z: 14.5, w: 8.54, h: 0.12, d: 3.24, material: 'signal_glut', collidable: false },
    // Angled/center container bridge block (vaultable cover)
    { x: 0, y: 0.85, z: 14.5, w: 4.0, h: 1.7, d: 4.2, material: 'charcoal', vaultable: true },

    // Spawn side cover & wall-kick pillars
    { x: -21, y: 1.8, z: -11, w: 3.2, h: 3.6, d: 3.2, material: 'arch_white', vaultable: false },
    { x: 21, y: 1.8, z: -11, w: 3.2, h: 3.6, d: 3.2, material: 'arch_white', vaultable: false },
    { x: -21, y: 1.2, z: 10, w: 4.2, h: 2.4, d: 1.4, material: 'concrete', vaultable: true },
    { x: 21, y: 1.2, z: 10, w: 4.2, h: 2.4, d: 1.4, material: 'concrete', vaultable: true },
  ],
  ramps: [
    // East & West ramps up to the 2nd-story Office Gallery
    { minX: -14.5, maxX: -7.8, minZ: -17.0, maxZ: -12.0, yStart: 0, yEnd: 3.8, axis: 'x', material: 'charcoal' },
    { minX: 7.8, maxX: 14.5, minZ: -17.0, maxZ: -12.0, yStart: 3.8, yEnd: 0, axis: 'x', material: 'charcoal' },
  ],
  jumpPads: [
    { x: -16.5, y: 0, z: 14.5, radius: 1.35, boostY: 11.2, boostX: 3.0, boostZ: 0 },
    { x: 16.5, y: 0, z: 14.5, radius: 1.35, boostY: 11.2, boostX: -3.0, boostZ: 0 },
  ],
  playerSpawns: [
    { x: -24, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -24, y: 0.1, z: -7, yaw: -Math.PI * 0.45, team: 0 },
    { x: -24, y: 0.1, z: 7, yaw: -Math.PI * 0.55, team: 0 },
    { x: -19, y: 0.1, z: 18, yaw: -Math.PI * 0.65, team: 0 },
  ],
  enemySpawns: [
    { x: 24, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 24, y: 0.1, z: -7, yaw: Math.PI * 0.45, team: 1 },
    { x: 24, y: 0.1, z: 7, yaw: Math.PI * 0.55, team: 1 },
    { x: 0, y: 3.9, z: -14.5, yaw: 0, team: 1 },
    { x: 18, y: 0.1, z: 18, yaw: Math.PI * 0.7, team: 1 },
    { x: -2, y: 0.1, z: 18.5, yaw: Math.PI, team: 1 },
  ],
  navNodes: [
    { id: 0, x: -23, y: 0, z: 0, neighbors: [1, 2, 3] },
    { id: 1, x: -12, y: 0, z: 0, neighbors: [0, 4, 5, 6] },
    { id: 2, x: -18, y: 0, z: -14, neighbors: [0, 7] },
    { id: 3, x: -18, y: 0, z: 14, neighbors: [0, 8] },
    { id: 4, x: 0, y: 0, z: 0, neighbors: [1, 9, 5, 6] },
    { id: 5, x: 0, y: 0, z: -7, neighbors: [1, 4, 9, 7, 10] },
    { id: 6, x: 0, y: 0, z: 8, neighbors: [1, 4, 9, 8, 11] },
    { id: 7, x: -4, y: 3.8, z: -14, neighbors: [2, 10, 5], isSniperSpot: true },
    { id: 8, x: -4, y: 0, z: 18.5, neighbors: [3, 6, 11] },
    { id: 9, x: 12, y: 0, z: 0, neighbors: [4, 5, 6, 12] },
    { id: 10, x: 4, y: 3.8, z: -14, neighbors: [7, 13, 5], isSniperSpot: true },
    { id: 11, x: 4, y: 0, z: 18.5, neighbors: [8, 6, 14] },
    { id: 12, x: 23, y: 0, z: 0, neighbors: [9, 13, 14] },
    { id: 13, x: 18, y: 0, z: -14, neighbors: [10, 12] },
    { id: 14, x: 18, y: 0, z: 14, neighbors: [11, 12] },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 0, y: 3.8, z: -17.2, yaw: 0 },
    { kind: 'ammo_crate', x: -24, y: 0, z: -17.5, yaw: Math.PI * 0.25 },
    { kind: 'armory', x: 24, y: 0, z: -17.5, yaw: -Math.PI * 0.25 },
    { kind: 'perk_jugger', x: -25.5, y: 0, z: 16, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 25.5, y: 0, z: 16, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: -11, y: 0, z: -6.2, yaw: 0 },
    { kind: 'perk_staminup', x: 11, y: 0, z: -6.2, yaw: 0 },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: 0 },
    { x: -12, y: 1.5, z: -7 },
    { x: -12, y: 2.8, z: -14.5 },
    { x: -3, y: 5.2, z: -14.5 },
    { x: 4, y: 5.2, z: -10.5 },
    { x: 10, y: 1.5, z: -5 },
    { x: 18, y: 1.5, z: 0 },
    { x: 18, y: 1.5, z: 10 },
    { x: 11, y: 4.5, z: 14.5 },
    { x: 0, y: 3.1, z: 14.5 },
    { x: -11, y: 4.5, z: 14.5 },
    { x: -18, y: 1.5, z: 9 },
  ],
  parcoursTargets: [
    { x: -10, y: 1.4, z: 4 },
    { x: -4, y: 1.4, z: -2 },
    { x: 0, y: 5.0, z: -12 },
    { x: 7, y: 1.4, z: -2 },
    { x: 14, y: 1.4, z: -8 },
    { x: 22, y: 1.4, z: 6 },
    { x: 14, y: 1.4, z: 19 },
    { x: 0, y: 1.4, z: 19.5 },
    { x: -14, y: 1.4, z: 19 },
    { x: -20, y: 1.4, z: -6 },
  ],
};
