import type { MapDefinition } from './MapTypes';

// Cargo Docks 2.0: Corrugated Container Terminal, Overhead Port Gantry Crane & Rooftop Parkour
export const MAP_CARGO_DOCKS: MapDefinition = {
  id: 'cargo_docks',
  name: 'Cargo Docks',
  subtitle: 'Hafen-Terminal · Gantry-Kran, Walk-Through Container & Parkour',
  accentTag: 'PARKOUR / CQB',
  bounds: { minX: -29, maxX: 29, minZ: -24, maxZ: 24 },
  killPlaneY: -12,
  previewCamera: { radius: 36, height: 19, lookY: 3.5 },
  blocks: [
    // Concrete Dockyard Slab
    { x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 50, material: 'floor_tile', minimap: false },
    // Low Harbor Sea-Wall / Terminal Perimeter (reveals 360° city skyline & cranes!)
    { x: 0, y: 2.2, z: -24.5, w: 60, h: 4.4, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 2.2, z: 24.5, w: 60, h: 4.4, d: 1, material: 'arch_white', vaultable: false },
    { x: -29.5, y: 2.2, z: 0, w: 1, h: 4.4, d: 50, material: 'arch_white', vaultable: false },
    { x: 29.5, y: 2.2, z: 0, w: 1, h: 4.4, d: 50, material: 'arch_white', vaultable: false },

    // Massive Port Gantry Crane Superstructure spanning North Yard (y = 5.4 sniper catwalk + 13m portal!)
    { x: 0, y: 5.2, z: -18.5, w: 34, h: 0.45, d: 3.2, material: 'charcoal', vaultable: false },
    { x: 0, y: 5.46, z: -17.0, w: 34, h: 0.1, d: 0.18, material: 'signal_glut', collidable: false },
    { x: -16, y: 6.2, z: -18.5, w: 1.4, h: 12.4, d: 1.4, material: 'signal_glut', vaultable: false },
    { x: 16, y: 6.2, z: -18.5, w: 1.4, h: 12.4, d: 1.4, material: 'signal_glut', vaultable: false },
    { x: 0, y: 12.2, z: -18.5, w: 38, h: 1.3, d: 2.0, material: 'charcoal', collidable: false, minimap: false },
    { x: 0, y: 10.6, z: -17.2, w: 4.2, h: 2.0, d: 3.0, material: 'glass', collidable: false, minimap: false },
  ],
  ramps: [
    // Ramps onto ground-level container roofs
    { minX: -19.5, maxX: -16.3, minZ: 9.6, maxZ: 12.4, yStart: 0, yEnd: 3.0, axis: 'x', material: 'charcoal' },
    { minX: 16.3, maxX: 19.5, minZ: -12.4, maxZ: -9.6, yStart: 3.0, yEnd: 0, axis: 'x', material: 'charcoal' },
    // Ramps up to central container tops
    { minX: -5.7, maxX: -2.9, minZ: 4.3, maxZ: 9.2, yStart: 3.0, yEnd: 0, axis: 'z', material: 'charcoal' },
    { minX: 2.9, maxX: 5.7, minZ: -9.2, maxZ: -4.3, yStart: 0, yEnd: 3.0, axis: 'z', material: 'charcoal' },
  ],
  props: [
    // Corrugated ISO Containers (including 2 walk-through CQB containers!)
    { kind: 'iso_container', x: -12, y: 0, z: -11, axis: 'x', theme: 'navy', openThrough: false },
    { kind: 'iso_container', x: 12, y: 0, z: -11, axis: 'x', theme: 'sand', openThrough: true },
    { kind: 'iso_container', x: -12, y: 0, z: 11, axis: 'x', theme: 'white', openThrough: true },
    { kind: 'iso_container', x: 12, y: 0, z: 11, axis: 'x', theme: 'navy', openThrough: false },

    // Central Twin Containers (forming tight slide-cancel / bhop alley down x=0!)
    { kind: 'iso_container', x: -4.3, y: 0, z: 0, axis: 'z', theme: 'charcoal', openThrough: false },
    { kind: 'iso_container', x: 4.3, y: 0, z: 0, axis: 'z', theme: 'glut', openThrough: false },

    // Second-Story Stacked Containers
    { kind: 'iso_container', x: -12, y: 3.0, z: -11, axis: 'x', theme: 'white', openThrough: false },
    { kind: 'iso_container', x: 12, y: 3.0, z: 11, axis: 'x', theme: 'glut', openThrough: false },

    // Tactical Jersey Cover, Slide-Gate & HVAC Units
    { kind: 'slide_gate', x: 0, y: 0, z: 0, axis: 'x', width: 5.4 },
    { kind: 'jersey_barrier', x: -20, y: 0, z: 0, axis: 'z', length: 4.0 },
    { kind: 'jersey_barrier', x: 20, y: 0, z: 0, axis: 'z', length: 4.0 },
    { kind: 'jersey_barrier', x: 0, y: 0, z: 18, axis: 'x', length: 4.6 },
    { kind: 'hvac_cluster', x: -22, y: 0, z: -10 },
    { kind: 'hvac_cluster', x: 22, y: 0, z: 10 },

    // Dockyard Floodlight Towers & VELOCITY Banners
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: -22.5, yaw: Math.PI * 0.25, height: 13 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: -22.5, yaw: -Math.PI * 0.25, height: 13 },
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: 22.5, yaw: Math.PI * 0.75, height: 13 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: 22.5, yaw: -Math.PI * 0.75, height: 13 },
    { kind: 'arena_banner', x: -16, y: 9.2, z: -17.6, yaw: 0, label: 'DOCK 01', subLabel: 'CARGO TERMINAL' },
    { kind: 'arena_banner', x: 16, y: 9.2, z: -17.6, yaw: 0, label: 'DOCK 02', subLabel: 'CARGO TERMINAL' },
  ],
  jumpPads: [
    { x: -20.5, y: 0, z: -18.5, radius: 1.4, boostY: 13.0, boostX: 3.6, boostZ: 0 },
    { x: 20.5, y: 0, z: -18.5, radius: 1.4, boostY: 13.0, boostX: -3.6, boostZ: 0 },
    { x: 0, y: 0, z: 13.0, radius: 1.35, boostY: 10.5, boostX: 0, boostZ: -3.5 },
  ],
  playerSpawns: [
    { x: -25.5, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -25.5, y: 0.1, z: 16, yaw: -Math.PI * 0.6, team: 0 },
    { x: -25.5, y: 0.1, z: -14, yaw: -Math.PI * 0.4, team: 0 },
    { x: -12, y: 0.1, z: 20, yaw: Math.PI, team: 0 },
  ],
  enemySpawns: [
    { x: 25.5, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 25.5, y: 0.1, z: -14, yaw: Math.PI * 0.4, team: 1 },
    { x: 25.5, y: 0.1, z: 16, yaw: Math.PI * 0.6, team: 1 },
    { x: 0, y: 5.6, z: -18.5, yaw: 0, team: 1 },
    { x: 12, y: 0.1, z: 20, yaw: Math.PI, team: 1 },
    { x: 4.3, y: 3.2, z: 0, yaw: Math.PI * 0.5, team: 1 },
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
    { id: 8, x: 0, y: 0, z: 4, neighbors: [3, 4, 6, 12] },
    { id: 9, x: 16, y: 0, z: -16, neighbors: [4, 5, 13] },
    { id: 10, x: 16, y: 0, z: 16, neighbors: [6, 13] },
    { id: 11, x: -4.3, y: 3.0, z: 0, neighbors: [7, 12], isSniperSpot: true },
    { id: 12, x: 11, y: 0, z: 0, neighbors: [8, 11, 13] },
    { id: 13, x: 24, y: 0, z: 0, neighbors: [9, 10, 12] },
  ],
  zombieStations: [
    { kind: 'pack_a_punch', x: 0, y: 5.45, z: -18.5, yaw: 0 },
    { kind: 'ammo_crate', x: -26, y: 0, z: 19, yaw: Math.PI * 0.5 },
    { kind: 'armory', x: 26, y: 0, z: 19, yaw: -Math.PI * 0.5 },
    { kind: 'perk_jugger', x: -26, y: 0, z: -6, yaw: Math.PI * 0.5 },
    { kind: 'perk_speed', x: 26, y: 0, z: -6, yaw: -Math.PI * 0.5 },
    { kind: 'perk_doubletap', x: -8, y: 0, z: 21.5, yaw: Math.PI },
    { kind: 'perk_staminup', x: 8, y: 0, z: 21.5, yaw: Math.PI },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: 11 },
    { x: -12, y: 1.4, z: 11 },
    { x: -4.3, y: 4.5, z: 2 },
    { x: 4.3, y: 4.5, z: -2 },
    { x: 12, y: 1.4, z: -11 },
    { x: 20.5, y: 2.0, z: -18.5 },
    { x: 10, y: 7.0, z: -18.5 },
    { x: -10, y: 7.0, z: -18.5 },
    { x: -20, y: 1.5, z: -10 },
    { x: -11, y: 1.5, z: 0 },
    { x: 0, y: 0.9, z: 0 },
    { x: 11, y: 1.5, z: 0 },
  ],
  parcoursTargets: [
    { x: -10, y: 1.4, z: 17 },
    { x: 0, y: 1.4, z: 7 },
    { x: 10, y: 1.4, z: -4 },
    { x: 20, y: 1.4, z: -14 },
    { x: 0, y: 6.6, z: -18.5 },
    { x: -16, y: 1.4, z: -16 },
    { x: -12, y: 7.2, z: -11 },
    { x: 0, y: 1.4, z: -7 },
    { x: 12, y: 7.2, z: 11 },
    { x: 18, y: 1.4, z: 18 },
  ],
};
