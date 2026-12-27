import type { MapDefinition } from './MapTypes';

// Cargo Docks: Two-story stacked ISO shipping containers, rooftop parkour catwalks & crane sniper bridge
export const MAP_CARGO_DOCKS: MapDefinition = {
  id: 'cargo_docks',
  name: 'Cargo Docks',
  subtitle: 'Container-Terminal · Dach-Parkour & Kranbrücke',
  accentTag: 'PARKOUR / CQB',
  bounds: { minX: -29, maxX: 29, minZ: -24, maxZ: 24 },
  killPlaneY: -12,
  previewCamera: { radius: 37, height: 19, lookY: 3.5 },
  blocks: [
    // Concrete Dockyard Floor
    { x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 50, material: 'floor_tile', minimap: false },
    // Perimeter terminal walls
    { x: 0, y: 3.5, z: -24.5, w: 60, h: 7, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 3.5, z: 24.5, w: 60, h: 7, d: 1, material: 'arch_white', vaultable: false },
    { x: -29.5, y: 3.5, z: 0, w: 1, h: 7, d: 50, material: 'arch_white', vaultable: false },
    { x: 29.5, y: 3.5, z: 0, w: 1, h: 7, d: 50, material: 'arch_white', vaultable: false },

    // Ground-level ISO Containers (create crisp Shipment/Cargo-style CQB lanes)
    { x: -12, y: 1.5, z: -11, w: 9, h: 3.0, d: 3.4, material: 'slate_navy', vaultable: false },
    { x: 12, y: 1.5, z: -11, w: 9, h: 3.0, d: 3.4, material: 'sand', vaultable: false },
    { x: -12, y: 1.5, z: 11, w: 9, h: 3.0, d: 3.4, material: 'sand', vaultable: false },
    { x: 12, y: 1.5, z: 11, w: 9, h: 3.0, d: 3.4, material: 'slate_navy', vaultable: false },

    // Central twin containers (with slide-cancel alley right down the middle!)
    { x: -4.2, y: 1.5, z: 0, w: 3.4, h: 3.0, d: 10.0, material: 'charcoal', vaultable: false },
    { x: 4.2, y: 1.5, z: 0, w: 3.4, h: 3.0, d: 10.0, material: 'arch_white', vaultable: false },
    // Signal-Glut roof trim on center containers
    { x: -4.2, y: 3.05, z: 0, w: 3.44, h: 0.1, d: 10.04, material: 'signal_glut', collidable: false },
    { x: 4.2, y: 3.05, z: 0, w: 3.44, h: 0.1, d: 10.04, material: 'signal_glut', collidable: false },

    // Second-Tier Stacked Containers (verticality & rooftop jump gaps!)
    { x: -12, y: 4.5, z: -11, w: 6.5, h: 3.0, d: 3.4, material: 'arch_white', vaultable: false },
    { x: 12, y: 4.5, z: 11, w: 6.5, h: 3.0, d: 3.4, material: 'charcoal', vaultable: false },

    // Overhead Steel Crane Sniper Bridge spanning across the yard (y = 5.4)
    { x: 0, y: 5.2, z: -18.5, w: 34, h: 0.45, d: 3.0, material: 'charcoal', vaultable: false },
    { x: 0, y: 5.46, z: -17.0, w: 34, h: 0.1, d: 0.16, material: 'signal_glut', collidable: false },
    // Bridge support columns
    { x: -16, y: 2.6, z: -18.5, w: 1.2, h: 5.2, d: 1.2, material: 'charcoal', vaultable: false },
    { x: 16, y: 2.6, z: -18.5, w: 1.2, h: 5.2, d: 1.2, material: 'charcoal', vaultable: false },

    // Low vaultable cargo crates in open zones
    { x: -20, y: 0.75, z: 0, w: 2.6, h: 1.5, d: 3.8, material: 'sand', vaultable: true },
    { x: 20, y: 0.75, z: 0, w: 2.6, h: 1.5, d: 3.8, material: 'sand', vaultable: true },
    { x: 0, y: 0.75, z: 17.5, w: 5.0, h: 1.5, d: 2.2, material: 'concrete', vaultable: true },
  ],
  ramps: [
    // Ramps onto ground-level container roofs
    { minX: -19.5, maxX: -16.5, minZ: 9.4, maxZ: 12.6, yStart: 0, yEnd: 3.0, axis: 'x', material: 'charcoal' },
    { minX: 16.5, maxX: 19.5, minZ: -12.6, maxZ: -9.4, yStart: 3.0, yEnd: 0, axis: 'x', material: 'charcoal' },
    // Ramps up to central container tops
    { minX: -5.8, maxX: -2.6, minZ: 5.0, maxZ: 9.8, yStart: 3.0, yEnd: 0, axis: 'z', material: 'charcoal' },
    { minX: 2.6, maxX: 5.8, minZ: -9.8, maxZ: -5.0, yStart: 0, yEnd: 3.0, axis: 'z', material: 'charcoal' },
  ],
  jumpPads: [
    { x: -20, y: 0, z: -18.5, radius: 1.4, boostY: 13.0, boostX: 3.6, boostZ: 0 },
    { x: 20, y: 0, z: -18.5, radius: 1.4, boostY: 13.0, boostX: -3.6, boostZ: 0 },
    { x: 0, y: 0, z: 12.5, radius: 1.35, boostY: 10.5, boostX: 0, boostZ: -3.5 },
  ],
  playerSpawns: [
    { x: -25, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -25, y: 0.1, z: 16, yaw: -Math.PI * 0.6, team: 0 },
    { x: -25, y: 0.1, z: -12, yaw: -Math.PI * 0.4, team: 0 },
    { x: -12, y: 0.1, z: 19, yaw: Math.PI, team: 0 },
  ],
  enemySpawns: [
    { x: 25, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 25, y: 0.1, z: -12, yaw: Math.PI * 0.4, team: 1 },
    { x: 25, y: 0.1, z: 16, yaw: Math.PI * 0.6, team: 1 },
    { x: 0, y: 5.6, z: -18.5, yaw: 0, team: 1 },
    { x: 12, y: 0.1, z: 19, yaw: Math.PI, team: 1 },
    { x: 4.2, y: 3.2, z: 0, yaw: Math.PI * 0.5, team: 1 },
  ],
  navNodes: [
    { id: 0, x: -24, y: 0, z: 0, neighbors: [1, 2, 3] },
    { id: 1, x: -16, y: 0, z: -16, neighbors: [0, 4, 5] },
    { id: 2, x: -16, y: 0, z: 16, neighbors: [0, 6, 7] },
    { id: 3, x: -11, y: 0, z: 0, neighbors: [0, 8, 6] },
    { id: 4, x: 0, y: 0, z: -14, neighbors: [1, 8, 9] },
    { id: 5, x: 0, y: 5.45, z: -18.5, neighbors: [1, 9], isSniperSpot: true },
    { id: 6, x: 0, y: 0, z: 14, neighbors: [2, 3, 8, 10] },
    { id: 7, x: -12, y: 3.0, z: 11, neighbors: [2, 11], isSniperSpot: true },
    { id: 8, x: 0, y: 0, z: 0, neighbors: [3, 4, 6, 12] },
    { id: 9, x: 16, y: 0, z: -16, neighbors: [4, 5, 13] },
    { id: 10, x: 16, y: 0, z: 16, neighbors: [6, 13] },
    { id: 11, x: -4.2, y: 3.0, z: 0, neighbors: [7, 12], isSniperSpot: true },
    { id: 12, x: 11, y: 0, z: 0, neighbors: [8, 11, 13] },
    { id: 13, x: 24, y: 0, z: 0, neighbors: [9, 10, 12] },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 0, y: 5.45, z: -18.5, yaw: 0 },
    { kind: 'ammo_crate', x: -26, y: 0, z: 18, yaw: Math.PI * 0.5 },
    { kind: 'armory', x: 26, y: 0, z: 18, yaw: -Math.PI * 0.5 },
    { kind: 'perk_jugger', x: -26, y: 0, z: -6, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 26, y: 0, z: -6, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: -8, y: 0, z: 21, yaw: Math.PI },
    { kind: 'perk_staminup', x: 8, y: 0, z: 21, yaw: Math.PI },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: 11 },
    { x: -12, y: 4.5, z: 11 },
    { x: -4.2, y: 4.5, z: 3 },
    { x: 4.2, y: 4.5, z: -2 },
    { x: 12, y: 4.5, z: -11 },
    { x: 20, y: 2.0, z: -18.5 },
    { x: 10, y: 7.0, z: -18.5 },
    { x: -10, y: 7.0, z: -18.5 },
    { x: -20, y: 1.5, z: -10 },
    { x: -12, y: 1.5, z: 0 },
    { x: 0, y: 1.5, z: 0 },
    { x: 12, y: 1.5, z: 0 },
  ],
  parcoursTargets: [
    { x: -10, y: 1.4, z: 16 },
    { x: 0, y: 1.4, z: 6 },
    { x: 10, y: 1.4, z: -4 },
    { x: 20, y: 1.4, z: -14 },
    { x: 0, y: 6.6, z: -18.5 },
    { x: -16, y: 1.4, z: -16 },
    { x: -12, y: 7.2, z: -11 },
    { x: 0, y: 1.4, z: -6 },
    { x: 12, y: 7.2, z: 11 },
    { x: 18, y: 1.4, z: 18 },
  ],
};
