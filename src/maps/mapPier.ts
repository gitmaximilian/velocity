import type { DressDef, MapDefinition } from './MapTypes';

// Cargo Docks 2.0: Corrugated Container Terminal, Overhead Port Gantry Crane & Rooftop Parkour
export const MAP_PIER: MapDefinition = {
  id: 'pier',
  backdrop: 'harbour',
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
    { x: 0, y: 5.2, z: -18.5, w: 34, h: 0.45, d: 4.2, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 0, y: 5.46, z: -16.5, w: 34, h: 0.1, d: 0.18, material: 'arch_white', tone: 'main', collidable: false },
    { x: -16, y: 6.2, z: -18.5, w: 1.4, h: 12.4, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 16, y: 6.2, z: -18.5, w: 1.4, h: 12.4, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 0, y: 12.2, z: -18.5, w: 38, h: 1.3, d: 2.0, material: 'arch_white', trim: 'main', collidable: false, minimap: false },
    { x: 0, y: 10.6, z: -17.2, w: 4.2, h: 2.0, d: 3.0, material: 'glass', collidable: false, minimap: false },
  ],
  ramps: [
    { minX: 17, maxX: 28.6, minZ: -20.6, maxZ: -18.4, yStart: 5.42, yEnd: 0, axis: 'x', material: 'steel' },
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

    { kind: 'crates', x: -21.5, y: 0, z: 6.2, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: 21.5, y: 0, z: 5.2, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: -7, y: 0, z: 19.4, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: 8, y: 0, z: -19.6, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: -8.6, y: 0, z: -4.6, cols: 2, rows: 2, axis: 'z' },
    { kind: 'crates', x: 8.6, y: 0, z: 4.6, cols: 2, rows: 2, axis: 'z' },

    // Dockyard Floodlight Towers & VELOCITY Banners
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: -22.5, yaw: Math.PI * 0.25, height: 13 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: -22.5, yaw: -Math.PI * 0.25, height: 13 },
    { kind: 'floodlight_tower', x: -27.5, y: 0, z: 22.5, yaw: Math.PI * 0.75, height: 13 },
    { kind: 'floodlight_tower', x: 27.5, y: 0, z: 22.5, yaw: -Math.PI * 0.75, height: 13 },
    { kind: 'arena_banner', x: -16, y: 9.2, z: -17.6, yaw: 0, label: 'CRANE', subLabel: 'WEST' },
    { kind: 'arena_banner', x: 16, y: 9.2, z: -17.6, yaw: 0, label: 'CRANE', subLabel: 'EAST' },
  ],
  graphics: [
    { x: -23.6, y: 0.03, z: 9, yaw: Math.PI / 2, floor: true, text: '9', w: 6, h: 6, color: '#1f4fd6' },
    { x: 23.6, y: 0.03, z: -9, yaw: -Math.PI / 2, floor: true, text: '9', w: 6, h: 6, color: '#1f4fd6' },
    { x: 0, y: 2.4, z: 23.95, yaw: Math.PI, text: 'PIER 9', w: 11, h: 2.4 },
  ],
  dress: [
    { k: 'wall', x: 0, y: 0, z: -24, yaw: 0, w: 58, h: 4.4, c: 'main', every: 6.4, lamp: true },
    { k: 'wall', x: 0, y: 0, z: 24, yaw: Math.PI, w: 58, h: 4.4, c: 'main', every: 6.4, lamp: true },
    { k: 'wall', x: -29, y: 0, z: 0, yaw: Math.PI / 2, w: 48, h: 4.4, c: 'main', every: 6.4, lamp: true },
    { k: 'wall', x: 29, y: 0, z: 0, yaw: -Math.PI / 2, w: 48, h: 4.4, c: 'main', every: 6.4, lamp: true },
    { k: 'paint', x: 0, y: 2.25, z: 24, yaw: Math.PI, w: 15, h: 3.8, c: 'main', skew: 0.35 },
    { k: 'stripes', x: -18, y: 2.25, z: 24, yaw: Math.PI, w: 9, h: 3.8, c: 'main', n: 6 },
    { k: 'paint', x: -29, y: 2.25, z: 9, yaw: Math.PI / 2, w: 11, h: 3.8, c: 'main', skew: 0.35 },
    { k: 'paint', x: 29, y: 2.25, z: -9, yaw: -Math.PI / 2, w: 11, h: 3.8, c: 'main', skew: 0.35 },
    { k: 'stripes', x: -16, y: 0, z: 0, yaw: Math.PI / 2, w: 14, h: 0.8, c: 'main', n: 14, floor: true },
    { k: 'stripes', x: 16, y: 0, z: 0, yaw: Math.PI / 2, w: 14, h: 0.8, c: 'main', n: 14, floor: true },
    // Berths: a frame for every container row and arrows to the water
    ...[-1, 1].flatMap((s): DressDef[] => [
      { k: 'paint', x: s * 12, y: 0, z: s * 7.6, yaw: 0, w: 13, h: 0.2, c: 'main', floor: true },
      { k: 'paint', x: s * 12, y: 0, z: -s * 7.6, yaw: 0, w: 13, h: 0.2, c: 'main', floor: true },
      { k: 'chevrons', x: s * 9.6, y: 0, z: 0, yaw: Math.PI / 2, h: 1.7, c: 'main', n: 4, floor: true },
      { k: 'stripes', x: s * 25.6, y: 0, z: s * 16, yaw: 0, w: 5, h: 2.6, c: 'main', n: 5, floor: true },
      { k: 'paint', x: 0, y: 0, z: 15.4 + s * 0.6, yaw: 0, w: 34, h: 0.2, c: 'main', floor: true },
    ]),
    { k: 'paint', x: 0, y: 0, z: -15, yaw: 0, w: 30, h: 1.4, c: 'main', floor: true },
    { k: 'screen', x: 0, y: 8.6, z: 29, yaw: Math.PI, w: 11, h: 3.6, text: 'BIG JUMP', sub: 'SPONSOR OF PIER 9', legs: 7 },
    { k: 'camera', x: 10, y: 4, z: 24, yaw: Math.PI },
  ],
  movers: [{ kind: 'load', x: -19, y: 3.12, z: 16.2, w: 4.4, h: 1.1, d: 2.4, tx: 19, ty: 3.12, tz: 16.2, travel: 13, rest: 4 }],
  zones: [
    { x: -20, y: 0, z: 6, r: 3.6 },
    { x: 0, y: 0, z: -11.5, r: 4 },
    { x: 20, y: 0, z: -4.5, r: 3.6 },
  ],
  gates: [{ id: 'crane', x: 17.2, y: 5.4, z: -18.5, w: 0.3, h: 2.6, d: 4.2, cost: 1250 }],
  barricades: [
    { x: 0, y: 0, z: -1.6, axis: 'x', w: 5.2 },
    { x: -16.4, y: 0, z: 11, axis: 'z', w: 2.5 },
  ],
  jumpPads: [
    { x: -20.5, y: 0, z: -18.5, radius: 1.4, boostY: 13.0, boostX: 3.6, boostZ: 0 },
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
  zombieStations: [
    { kind: 'overclock', x: 0, y: 5.45, z: -18.5, yaw: 0 },
    { kind: 'ammo', x: -26, y: 0, z: 19, yaw: Math.PI * 0.5 },
    { kind: 'arsenal', x: 26, y: 0, z: 19, yaw: -Math.PI * 0.5 },
    { kind: 'perk_plates', x: -26, y: 0, z: -6, yaw: Math.PI * 0.5 },
    { kind: 'perk_hands', x: 26, y: 0, z: -6, yaw: -Math.PI * 0.5 },
    { kind: 'perk_tempo', x: -8, y: 0, z: 21.5, yaw: Math.PI },
    { kind: 'perk_run', x: 8, y: 0, z: 21.5, yaw: Math.PI },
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
