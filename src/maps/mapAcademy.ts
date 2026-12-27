import type { MapDefinition } from './MapTypes';

// Velocity Academy: Purpose-built interactive 10-step Tutorial Arena
// Zones: 1) Omnimovement & Slide-Gate, 2) CS-Bhop Runway, 3) Dive Window & Wall-Kick, 4) Firing Range, 5) Bots & Zombies PaP Lab
export const MAP_ACADEMY: MapDefinition = {
  id: 'academy',
  name: 'Velocity Academy',
  subtitle: 'Interaktives Trainingszentrum · Movement, Schießstand & Zombies-Labor',
  accentTag: 'TUTORIAL',
  bounds: { minX: -32, maxX: 32, minZ: -20, maxZ: 20 },
  killPlaneY: -12,
  previewCamera: { radius: 34, height: 18, lookY: 3 },
  blocks: [
    // Crisp White/Concrete Academy Floor + CS-Bhop Runway Signal-Glut Track Strips
    { x: 0, y: -0.5, z: 0, w: 66, h: 1, d: 42, material: 'floor_tile', minimap: false },
    { x: 0, y: 0.015, z: -12.5, w: 48, h: 0.03, d: 0.22, material: 'signal_glut', collidable: false, minimap: false },
    { x: 0, y: 0.015, z: -7.5, w: 48, h: 0.03, d: 0.22, material: 'signal_glut', collidable: false, minimap: false },

    // Perimeter Walls (clean modern training court)
    { x: 0, y: 2.3, z: -20.5, w: 66, h: 4.6, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 2.3, z: 20.5, w: 66, h: 4.6, d: 1, material: 'arch_white', vaultable: false },
    { x: -32.5, y: 2.3, z: 0, w: 1, h: 4.6, d: 42, material: 'arch_white', vaultable: false },
    { x: 32.5, y: 2.3, z: 0, w: 1, h: 4.6, d: 42, material: 'arch_white', vaultable: false },

    // Zone 3: Combat-Dive Elevated Platform + Framed Breach Window (x = 4, z = 2)
    { x: 4, y: 0.9, z: 4.5, w: 7.0, h: 1.8, d: 5.5, material: 'concrete', vaultable: false },
    { x: 7.3, y: 2.25, z: 4.5, w: 0.45, h: 0.9, d: 5.4, material: 'arch_white', vaultable: true },
    { x: 7.3, y: 2.72, z: 4.5, w: 0.48, h: 0.08, d: 3.4, material: 'signal_glut', collidable: false },
    { x: 7.3, y: 3.8, z: 2.1, w: 0.45, h: 2.2, d: 0.8, material: 'charcoal', vaultable: false },
    { x: 7.3, y: 3.8, z: 6.9, w: 0.45, h: 2.2, d: 0.8, material: 'charcoal', vaultable: false },
    { x: 7.3, y: 4.75, z: 4.5, w: 0.45, h: 0.35, d: 5.6, material: 'charcoal', vaultable: false },

    // Zone 4: Vault Block + Vertical Wall-Kick Wall (x = 13, z = 12)
    { x: 11.5, y: 0.72, z: 12.5, w: 2.4, h: 1.45, d: 4.2, material: 'sand', vaultable: true },
    { x: 11.5, y: 1.47, z: 12.5, w: 2.44, h: 0.06, d: 4.24, material: 'signal_glut', collidable: false },
    { x: 16.5, y: 2.2, z: 16.8, w: 8.5, h: 4.4, d: 0.8, material: 'charcoal', vaultable: false },
    { x: 16.5, y: 2.2, z: 16.36, w: 5.0, h: 0.35, d: 0.08, material: 'signal_glut', collidable: false },
  ],
  ramps: [
    // Ramp up to Combat-Dive Platform
    { minX: -2.8, maxX: 0.5, minZ: 2.5, maxZ: 6.5, yStart: 0, yEnd: 1.8, axis: 'x', material: 'charcoal' },
  ],
  props: [
    // Step 2: Omni-Slide Gate right ahead of initial spawn lane
    { kind: 'slide_gate', x: -13, y: 0, z: 0, axis: 'z', width: 5.0 },
    // Firing Range tactical divider
    { kind: 'jersey_barrier', x: 16, y: 0, z: -2, axis: 'z', length: 5.2 },
    { kind: 'glass_canopy', x: -13, y: 0, z: 0, w: 8, d: 8, height: 4.2 },
    { kind: 'floodlight_tower', x: -30, y: 0, z: -18, yaw: Math.PI * 0.25, height: 11 },
    { kind: 'floodlight_tower', x: 30, y: 0, z: -18, yaw: -Math.PI * 0.25, height: 11 },
    { kind: 'floodlight_tower', x: 30, y: 0, z: 18, yaw: -Math.PI * 0.75, height: 11 },
    { kind: 'arena_banner', x: 0, y: 6.2, z: -19.8, yaw: 0, label: 'ACADEMY', subLabel: 'BHOP RUNWAY' },
    { kind: 'arena_banner', x: 31.6, y: 6.2, z: -2, yaw: -Math.PI * 0.5, label: 'RANGE', subLabel: '3D-ADS & SNIPER' },
  ],
  jumpPads: [
    { x: -24, y: 0, z: -10, radius: 1.3, boostY: 9.8, boostX: 5.2, boostZ: 0 },
  ],
  playerSpawns: [
    { x: -25, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
  ],
  enemySpawns: [
    { x: 26, y: 0.1, z: -6, yaw: Math.PI * 0.5, team: 1 },
    { x: 26, y: 0.1, z: 2, yaw: Math.PI * 0.5, team: 1 },
    { x: 26, y: 0.1, z: 10, yaw: Math.PI * 0.5, team: 1 },
  ],
  navNodes: [
    { id: 0, x: 22, y: 0, z: -6, neighbors: [1, 2] },
    { id: 1, x: 22, y: 0, z: 2, neighbors: [0, 2, 3] },
    { id: 2, x: 26, y: 0, z: 9, neighbors: [0, 1, 3], isSniperSpot: true },
    { id: 3, x: 18, y: 0, z: 6, neighbors: [1, 2] },
  ],
  zombieStations: [
    { kind: 'perk_jugger', x: 18, y: 0, z: -16.5, yaw: 0 },
    { kind: 'pack_a_punch', x: 23.5, y: 0, z: -16.5, yaw: 0 },
    { kind: 'ammo_crate', x: 28, y: 0, z: -16.5, yaw: 0 },
  ],
  parcoursRings: [],
  parcoursTargets: [
    { x: 23, y: 1.4, z: -4.5 },
    { x: 25, y: 1.4, z: -2.0 },
    { x: 23, y: 1.4, z: 0.5 },
    { x: 30, y: 1.6, z: -2.0 },
  ],
};
