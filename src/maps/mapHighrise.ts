import type { MapDefinition } from './MapTypes';

// Highrise: Skyscraper rooftop with twin office facades, central helipad, walkable underpass tunnel & crane ramp
export const MAP_HIGHRISE: MapDefinition = {
  id: 'highrise',
  name: 'Highrise',
  subtitle: 'Wolkenkratzer-Dach · Helipad, Tunnel & Kran-Rampe',
  accentTag: 'VERTIKAL / ROOFTOP',
  bounds: { minX: -30, maxX: 30, minZ: -23, maxZ: 23 },
  killPlaneY: -10,
  previewCamera: { radius: 38, height: 21, lookY: 3.5 },
  blocks: [
    // East & West skyscraper main decks (leaving central underpass cutout around x in [-7, 7], z in [-5, 5])
    { x: -19, y: -0.5, z: 0, w: 22, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 19, y: -0.5, z: 0, w: 22, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 0, y: -0.5, z: -14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },
    { x: 0, y: -0.5, z: 14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },

    // Walkable Maintenance Underpass floor underneath central Helipad
    { x: 0, y: -3.2, z: 0, w: 24, h: 0.6, d: 12, material: 'concrete', minimap: false },

    // Raised Central Helipad (elevated at y=1.8 with clearance underneath for tunnel!)
    { x: 0, y: 1.4, z: 0, w: 13, h: 0.8, d: 11, material: 'charcoal', vaultable: false },
    { x: 0, y: 1.83, z: 0, w: 7.4, h: 0.06, d: 0.7, material: 'signal_glut', collidable: false },
    { x: -3.2, y: 1.83, z: 0, w: 0.7, h: 0.06, d: 5.5, material: 'signal_glut', collidable: false },
    { x: 3.2, y: 1.83, z: 0, w: 0.7, h: 0.06, d: 5.5, material: 'signal_glut', collidable: false },

    // Glass Perimeter Balustrades (clean Alpine sky view!)
    { x: 0, y: 0.9, z: -22.8, w: 60, h: 1.8, d: 0.4, material: 'glass', vaultable: false },
    { x: 0, y: 0.9, z: 22.8, w: 60, h: 1.8, d: 0.4, material: 'glass', vaultable: false },
    { x: -29.8, y: 3.5, z: 0, w: 0.8, h: 7, d: 46, material: 'arch_white', vaultable: false },
    { x: 29.8, y: 3.5, z: 0, w: 0.8, h: 7, d: 46, material: 'arch_white', vaultable: false },

    // West Office Facade (2nd floor sniper balcony + pillars)
    { x: -24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: -20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.2, material: 'concrete', vaultable: false },
    { x: -20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.2, material: 'concrete', vaultable: false },
    { x: -20.1, y: 4.4, z: 0, w: 0.35, h: 1.1, d: 18, material: 'glass', vaultable: true },

    // East Office Facade (symmetric mirror)
    { x: 24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: 20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.2, material: 'concrete', vaultable: false },
    { x: 20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.2, material: 'concrete', vaultable: false },
    { x: 20.1, y: 4.4, z: 0, w: 0.35, h: 1.1, d: 18, material: 'glass', vaultable: true },

    // HVAC Units & Parkour Cover Blocks
    { x: -12, y: 1.1, z: -13, w: 4.5, h: 2.2, d: 3.2, material: 'concrete', vaultable: true },
    { x: 12, y: 1.1, z: -13, w: 4.5, h: 2.2, d: 3.2, material: 'concrete', vaultable: true },
    { x: -12, y: 1.1, z: 13, w: 4.5, h: 2.2, d: 3.2, material: 'slate_navy', vaultable: true },
    { x: 12, y: 1.1, z: 13, w: 4.5, h: 2.2, d: 3.2, material: 'slate_navy', vaultable: true },
    // High Crane Walkway Beam on South side
    { x: 0, y: 4.6, z: 17.5, w: 24, h: 0.45, d: 2.6, material: 'charcoal', vaultable: false },
    { x: 0, y: 4.86, z: 17.5, w: 24, h: 0.08, d: 0.25, material: 'signal_glut', collidable: false },
  ],
  ramps: [
    // Ramps onto central Helipad
    { minX: -6.5, maxX: 6.5, minZ: -10.5, maxZ: -5.5, yStart: 0, yEnd: 1.8, axis: 'z', material: 'concrete' },
    { minX: -6.5, maxX: 6.5, minZ: 5.5, maxZ: 10.5, yStart: 1.8, yEnd: 0, axis: 'z', material: 'concrete' },
    // Ramps down into the maintenance underpass tunnel
    { minX: -15.5, maxX: -9.0, minZ: -3.5, maxZ: 3.5, yStart: 0, yEnd: -2.9, axis: 'x', material: 'charcoal' },
    { minX: 9.0, maxX: 15.5, minZ: -3.5, maxZ: 3.5, yStart: -2.9, yEnd: 0, axis: 'x', material: 'charcoal' },
    // Office balcony ramps
    { minX: -26.5, maxX: -22.5, minZ: -19.0, maxZ: -12.0, yStart: 0, yEnd: 3.85, axis: 'z', material: 'charcoal' },
    { minX: 22.5, maxX: 26.5, minZ: -19.0, maxZ: -12.0, yStart: 0, yEnd: 3.85, axis: 'z', material: 'charcoal' },
    // Crane Beam Ascent Ramp
    { minX: -19.5, maxX: -12.0, minZ: 16.2, maxZ: 18.8, yStart: 0, yEnd: 4.85, axis: 'x', material: 'charcoal' },
  ],
  jumpPads: [
    { x: 14.5, y: 0, z: 17.5, radius: 1.35, boostY: 12.2, boostX: -3.2, boostZ: 0 },
    { x: 0, y: 0, z: -18.5, radius: 1.35, boostY: 11.4, boostX: 0, boostZ: 4.5 },
  ],
  playerSpawns: [
    { x: -24, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -24, y: 3.95, z: -4, yaw: -Math.PI * 0.5, team: 0 },
    { x: -22, y: 0.1, z: 14, yaw: -Math.PI * 0.55, team: 0 },
    { x: -16, y: 0.1, z: -17, yaw: -Math.PI * 0.4, team: 0 },
  ],
  enemySpawns: [
    { x: 24, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 24, y: 3.95, z: 4, yaw: Math.PI * 0.5, team: 1 },
    { x: 22, y: 0.1, z: -14, yaw: Math.PI * 0.45, team: 1 },
    { x: 0, y: 2.0, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 0, y: 5.0, z: 17.5, yaw: Math.PI, team: 1 },
    { x: 16, y: 0.1, z: 14, yaw: Math.PI * 0.6, team: 1 },
  ],
  navNodes: [
    { id: 0, x: -23, y: 0, z: 0, neighbors: [1, 2, 3] },
    { id: 1, x: -16, y: 0, z: -15, neighbors: [0, 4, 5] },
    { id: 2, x: -16, y: 0, z: 15, neighbors: [0, 6, 7] },
    { id: 3, x: -12, y: 0, z: 0, neighbors: [0, 8, 4, 6] },
    { id: 4, x: 0, y: 1.8, z: -7, neighbors: [1, 3, 9, 10] },
    { id: 5, x: -24, y: 3.85, z: 0, neighbors: [1], isSniperSpot: true },
    { id: 6, x: 0, y: 1.8, z: 7, neighbors: [2, 3, 9, 11] },
    { id: 7, x: 0, y: 4.85, z: 17.5, neighbors: [2, 11], isSniperSpot: true },
    { id: 8, x: 0, y: -2.9, z: 0, neighbors: [3, 12] },
    { id: 9, x: 0, y: 1.8, z: 0, neighbors: [4, 6] },
    { id: 10, x: 16, y: 0, z: -15, neighbors: [4, 13, 14] },
    { id: 11, x: 16, y: 0, z: 15, neighbors: [6, 7, 13] },
    { id: 12, x: 12, y: 0, z: 0, neighbors: [8, 13, 4, 6] },
    { id: 13, x: 23, y: 0, z: 0, neighbors: [10, 11, 12] },
    { id: 14, x: 24, y: 3.85, z: 0, neighbors: [10], isSniperSpot: true },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 0, y: -2.9, z: -3.6, yaw: 0 },
    { kind: 'ammo_crate', x: -26.5, y: 0, z: 0, yaw: Math.PI * 0.5 },
    { kind: 'armory', x: 26.5, y: 0, z: 0, yaw: -Math.PI * 0.5 },
    { kind: 'perk_jugger', x: -24, y: 3.85, z: 8, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 24, y: 3.85, z: 8, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: -6, y: 0, z: -18, yaw: 0 },
    { kind: 'perk_staminup', x: 6, y: 0, z: -18, yaw: 0 },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: -10 },
    { x: -10, y: 1.5, z: -13 },
    { x: 0, y: 3.2, z: -6 },
    { x: 0, y: 3.2, z: 0 },
    { x: 0, y: 3.2, z: 7 },
    { x: -10, y: 2.2, z: 16 },
    { x: -4, y: 6.2, z: 17.5 },
    { x: 8, y: 6.2, z: 17.5 },
    { x: 16, y: 1.5, z: 10 },
    { x: 12, y: -1.4, z: 0 },
    { x: 0, y: -1.4, z: 0 },
    { x: -12, y: -1.4, z: 0 },
  ],
  parcoursTargets: [
    { x: -22, y: 5.1, z: -4 },
    { x: -12, y: 3.4, z: -13 },
    { x: 0, y: 1.4, z: -16 },
    { x: 12, y: 3.4, z: -13 },
    { x: 22, y: 5.1, z: 2 },
    { x: 16, y: 1.4, z: 13 },
    { x: 0, y: 6.1, z: 17.5 },
    { x: -12, y: 3.4, z: 13 },
    { x: 3, y: -1.6, z: 3 },
    { x: -5, y: 3.1, z: 0 },
  ],
};
