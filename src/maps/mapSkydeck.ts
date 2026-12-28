import type { DressDef, MapDefinition } from './MapTypes';

// Highrise 2.0: Skyscraper Penthouse Deck with Helipad, Walkable Tunnel, Tower Crane & Glass Offices
export const MAP_SKYDECK: MapDefinition = {
  id: 'skydeck',
  backdrop: 'city',
  bounds: { minX: -30, maxX: 30, minZ: -23, maxZ: 23 },
  killPlaneY: -10,
  previewCamera: { radius: 37, height: 20, lookY: 3.5 },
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
    { x: 0, y: 0.9, z: -22.8, w: 60, h: 1.8, d: 0.35, material: 'glass', vaultable: false },
    { x: 0, y: 0.9, z: 22.8, w: 60, h: 1.8, d: 0.35, material: 'glass', vaultable: false },

    // West Penthouse Office Facade (2nd floor sniper balcony + roof + architectural fins)
    { x: -29.8, y: 3.6, z: 0, w: 0.8, h: 7.2, d: 46, material: 'arch_white', vaultable: false },
    { x: -24.5, y: 3.6, z: 0, w: 9.5, h: 0.45, d: 24, material: 'arch_white', vaultable: false },
    { x: -24.5, y: 7.1, z: 0, w: 10.2, h: 0.4, d: 25, material: 'arch_white', trim: 'main', vaultable: false },
    { x: -20.2, y: 1.8, z: -9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: -20.2, y: 1.8, z: 9.5, w: 1.1, h: 3.6, d: 2.0, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: -20.1, y: 4.4, z: 0, w: 0.3, h: 1.1, d: 18, material: 'glass', breakable: 'glass' },

    // East Penthouse Office Facade (symmetric mirror)
    { x: 29.8, y: 3.6, z: 0, w: 0.8, h: 7.2, d: 46, material: 'arch_white', vaultable: false },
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
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: -21.2, yaw: Math.PI * 0.25, height: 11 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: -21.2, yaw: -Math.PI * 0.25, height: 11 },
    { kind: 'arena_banner', x: -28.8, y: 5.2, z: -15, yaw: Math.PI * 0.5, label: 'WEST', subLabel: 'PENTHOUSE' },
    { kind: 'arena_banner', x: 28.8, y: 5.2, z: -15, yaw: -Math.PI * 0.5, label: 'EAST', subLabel: 'PENTHOUSE' },
  ],
  graphics: [
    { x: 0, y: 0.03, z: 20.2, yaw: 0, floor: true, text: 'SKYDECK', w: 14, h: 2.8, color: '#0a5c80' },
    { x: -13.6, y: 0.03, z: 8, yaw: Math.PI / 2, floor: true, text: '09', w: 6, h: 5, color: '#00a9c9' },
    { x: 13.6, y: 0.03, z: -8, yaw: -Math.PI / 2, floor: true, text: '27', w: 6, h: 5, color: '#00a9c9' },
    { x: -29.38, y: 5.6, z: 16.5, yaw: Math.PI / 2, text: 'WEST', w: 6, h: 2, color: '#14202b' },
    { x: 29.38, y: 5.6, z: 16.5, yaw: -Math.PI / 2, text: 'EAST', w: 6, h: 2, color: '#14202b' },
  ],
  dress: [
    { k: 'wall', x: -29.4, y: 0, z: 0, yaw: Math.PI / 2, w: 45, h: 7.2, c: 'main', every: 6.4, lamp: true },
    { k: 'wall', x: 29.4, y: 0, z: 0, yaw: -Math.PI / 2, w: 45, h: 7.2, c: 'main', every: 6.4, lamp: true },
    { k: 'paint', x: -29.4, y: 2.2, z: 16.5, yaw: Math.PI / 2, w: 9, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: 29.4, y: 2.2, z: 16.5, yaw: -Math.PI / 2, w: 9, h: 4, c: 'main', skew: 0.35 },
    { k: 'stripes', x: -29.4, y: 2.2, z: -16, yaw: Math.PI / 2, w: 9, h: 4, c: 'main', n: 6 },
    { k: 'stripes', x: 29.4, y: 2.2, z: -16, yaw: -Math.PI / 2, w: 9, h: 4, c: 'main', n: 6 },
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
    { k: 'box', x: 0, y: 1.84, z: -22.8, w: 60, h: 0.08, d: 0.42, c: 'white' },
    { k: 'box', x: 0, y: 1.84, z: 22.8, w: 60, h: 0.08, d: 0.42, c: 'white' },
    { k: 'screen', x: 0, y: 8.4, z: -26, yaw: 0, w: 12, h: 3.8, text: 'PLUM AIR', sub: 'NEXT STOP: EVERYWHERE', legs: 9 },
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
    { x: -9.6, y: -2.9, z: 0, axis: 'z', w: 6.6 },
    { x: 9.6, y: -2.9, z: 0, axis: 'z', w: 6.6 },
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
