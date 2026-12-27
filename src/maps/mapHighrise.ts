import type { MapDefinition } from './MapTypes';

// Highrise 2.0: Skyscraper Penthouse Deck with Helipad, Walkable Tunnel, Tower Crane & Glass Offices
export const MAP_HIGHRISE: MapDefinition = {
  id: 'highrise',
  name: 'Highrise',
  subtitle: 'Wolkenkratzer-Penthouse · Helipad, Tunnel & Turmkran',
  accentTag: 'VERTIKAL / ROOFTOP',
  bounds: { minX: -30, maxX: 30, minZ: -23, maxZ: 23 },
  killPlaneY: -10,
  previewCamera: { radius: 37, height: 20, lookY: 3.5 },
  blocks: [
    // East & West Skyscraper Decks (with central sunken tunnel cutout)
    { x: -19, y: -0.5, z: 0, w: 22, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 19, y: -0.5, z: 0, w: 22, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 0, y: -0.5, z: -14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },
    { x: 0, y: -0.5, z: 14.5, w: 16, h: 1, d: 17, material: 'floor_tile', minimap: false },

    // Subterranean Maintenance Tunnel Floor + Glowing Ceiling Light Strips
    { x: 0, y: -3.2, z: 0, w: 24, h: 0.6, d: 12, material: 'concrete', minimap: false },
    { x: 0, y: 0.96, z: -2.5, w: 11, h: 0.08, d: 0.18, material: 'signal_glut', collidable: false, minimap: false },
    { x: 0, y: 0.96, z: 2.5, w: 11, h: 0.08, d: 0.18, material: 'signal_glut', collidable: false, minimap: false },

    // Raised Central Helipad (y = 1.8) + Crisp 'H' Emblem & Corner Beacons
    { x: 0, y: 1.4, z: 0, w: 13.4, h: 0.8, d: 11.4, material: 'charcoal', vaultable: false },
    { x: 0, y: 1.83, z: 0, w: 6.4, h: 0.06, d: 0.72, material: 'signal_glut', collidable: false },
    { x: -2.9, y: 1.83, z: 0, w: 0.72, h: 0.06, d: 5.4, material: 'signal_glut', collidable: false },
    { x: 2.9, y: 1.83, z: 0, w: 0.72, h: 0.06, d: 5.4, material: 'signal_glut', collidable: false },

    // Rooftop Glass Perimeter Balustrades (panoramic 360° city skyline view!)
    { x: 0, y: 0.9, z: -22.8, w: 60, h: 1.8, d: 0.35, material: 'glass', vaultable: false },
    { x: 0, y: 0.9, z: 22.8, w: 60, h: 1.8, d: 0.35, material: 'glass', vaultable: false },

    // West Penthouse Office Facade (2nd floor sniper balcony + roof + architectural fins)
    { x: -29.8, y: 3.6, z: 0, w: 0.8, h: 7.2, d: 46, material: 'arch_white', vaultable: false },
    { x: -24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: -24.5, y: 7.1, z: 0, w: 10.2, h: 0.4, d: 25, material: 'charcoal', vaultable: false },
    { x: -20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.0, material: 'charcoal', vaultable: false },
    { x: -20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.0, material: 'charcoal', vaultable: false },
    { x: -20.1, y: 4.4, z: 0, w: 0.3, h: 1.1, d: 18, material: 'glass', vaultable: true },

    // East Penthouse Office Facade (symmetric mirror)
    { x: 29.8, y: 3.6, z: 0, w: 0.8, h: 7.2, d: 46, material: 'arch_white', vaultable: false },
    { x: 24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: 24.5, y: 7.1, z: 0, w: 10.2, h: 0.4, d: 25, material: 'charcoal', vaultable: false },
    { x: 20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.0, material: 'charcoal', vaultable: false },
    { x: 20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.0, material: 'charcoal', vaultable: false },
    { x: 20.1, y: 4.4, z: 0, w: 0.3, h: 1.1, d: 18, material: 'glass', vaultable: true },

    // South High Tower-Crane Mast + Suspended Steel Boom Catwalk
    { x: 0, y: 6.5, z: 21.5, w: 2.2, h: 13.0, d: 2.2, material: 'signal_glut', vaultable: false },
    { x: 0, y: 12.6, z: 14.0, w: 1.6, h: 1.4, d: 18.0, material: 'charcoal', collidable: false, minimap: false },
    { x: 0, y: 4.6, z: 17.5, w: 24, h: 0.45, d: 2.6, material: 'charcoal', vaultable: false },
    { x: 0, y: 4.86, z: 17.5, w: 24, h: 0.08, d: 0.25, material: 'signal_glut', collidable: false },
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

    // Office Entrance Glass Canopies
    { kind: 'glass_canopy', x: -17.5, y: 0, z: 0, w: 4.8, d: 10.0, height: 3.6 },
    { kind: 'glass_canopy', x: 17.5, y: 0, z: 0, w: 4.8, d: 10.0, height: 3.6 },

    // Floodlight Masts & VELOCITY Rooftop Banners
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: -21.2, yaw: Math.PI * 0.25, height: 11 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: -21.2, yaw: -Math.PI * 0.25, height: 11 },
    { kind: 'arena_banner', x: -28.8, y: 5.2, z: -15, yaw: Math.PI * 0.5, label: 'WEST HQ', subLabel: 'PENTHOUSE' },
    { kind: 'arena_banner', x: 28.8, y: 5.2, z: -15, yaw: -Math.PI * 0.5, label: 'EAST HQ', subLabel: 'PENTHOUSE' },
  ],
  jumpPads: [
    { x: 14.5, y: 0, z: 17.5, radius: 1.35, boostY: 12.2, boostX: -3.2, boostZ: 0 },
    { x: 0, y: 0, z: -20.0, radius: 1.35, boostY: 11.4, boostX: 0, boostZ: 4.5 },
  ],
  playerSpawns: [
    { x: -24, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -24, y: 3.95, z: -4, yaw: -Math.PI * 0.5, team: 0 },
    { x: -22, y: 0.1, z: 14, yaw: -Math.PI * 0.55, team: 0 },
    { x: -18, y: 0.1, z: -18, yaw: -Math.PI * 0.4, team: 0 },
  ],
  enemySpawns: [
    { x: 24, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 24, y: 3.95, z: 4, yaw: Math.PI * 0.5, team: 1 },
    { x: 22, y: 0.1, z: -18, yaw: Math.PI * 0.45, team: 1 },
    { x: 0, y: 2.0, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 0, y: 5.0, z: 17.5, yaw: Math.PI, team: 1 },
    { x: 18, y: 0.1, z: 14, yaw: Math.PI * 0.6, team: 1 },
  ],
  navNodes: [
    { id: 0, x: -23, y: 0, z: 0, neighbors: [1, 2, 3] },
    { id: 1, x: -17, y: 0, z: -17, neighbors: [0, 4, 5] },
    { id: 2, x: -17, y: 0, z: 15, neighbors: [0, 6, 7] },
    { id: 3, x: -12, y: 0, z: 0, neighbors: [0, 8, 4, 6] },
    { id: 4, x: 0, y: 1.8, z: -7, neighbors: [1, 3, 9, 10] },
    { id: 5, x: -24, y: 3.85, z: 0, neighbors: [1], isSniperSpot: true },
    { id: 6, x: 0, y: 1.8, z: 7, neighbors: [2, 3, 9, 11] },
    { id: 7, x: 0, y: 4.85, z: 17.5, neighbors: [2, 11], isSniperSpot: true },
    { id: 8, x: 0, y: -2.9, z: 2.5, neighbors: [3, 12] },
    { id: 9, x: 0, y: 1.8, z: 0, neighbors: [4, 6] },
    { id: 10, x: 17, y: 0, z: -17, neighbors: [4, 13, 14] },
    { id: 11, x: 17, y: 0, z: 15, neighbors: [6, 7, 13] },
    { id: 12, x: 12, y: 0, z: 0, neighbors: [8, 13, 4, 6] },
    { id: 13, x: 23, y: 0, z: 0, neighbors: [10, 11, 12] },
    { id: 14, x: 24, y: 3.85, z: 0, neighbors: [10], isSniperSpot: true },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 0, y: -2.9, z: -4.2, yaw: 0 },
    { kind: 'ammo_crate', x: -26.5, y: 0, z: 0, yaw: Math.PI * 0.5 },
    { kind: 'armory', x: 26.5, y: 0, z: 0, yaw: -Math.PI * 0.5 },
    { kind: 'perk_jugger', x: -24, y: 3.85, z: 8, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 24, y: 3.85, z: 8, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: -7.5, y: 0, z: -19.5, yaw: 0 },
    { kind: 'perk_staminup', x: 7.5, y: 0, z: -19.5, yaw: 0 },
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
