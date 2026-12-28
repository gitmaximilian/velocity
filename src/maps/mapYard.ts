import type { DressDef, MapDefinition } from './MapTypes';

// Shoot House 2.0: THE FINALS × MW 3-Lane Alpine Arena (56m x 44m)
export const MAP_YARD: MapDefinition = {
  id: 'yard',
  backdrop: 'city',
  bounds: { minX: -28, maxX: 28, minZ: -22, maxZ: 22 },
  killPlaneY: -12,
  previewCamera: { radius: 33, height: 17, lookY: 3.2 },
  blocks: [
    // Arena Court Slab + Subtle Center Tactical Court Markings
    { x: 0, y: -0.5, z: 0, w: 58, h: 1, d: 46, material: 'floor_tile', minimap: false },
    { x: 0, y: 0.012, z: 0, w: 0.25, h: 0.02, d: 42, material: 'arch_white', tone: 'main', collidable: false, minimap: false },

    // Tiered Perimeter Arena Walls (low architectural wall so 360° city skyline towers above!)
    { x: 0, y: 2.3, z: -22.5, w: 58, h: 4.6, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 4.66, z: -22.5, w: 58, h: 0.14, d: 1.08, material: 'arch_white', tone: 'main', collidable: false, minimap: false },
    { x: 0, y: 2.3, z: 22.5, w: 58, h: 4.6, d: 1, material: 'arch_white', vaultable: false },
    { x: 0, y: 4.66, z: 22.5, w: 58, h: 0.14, d: 1.08, material: 'arch_white', tone: 'main', collidable: false, minimap: false },
    { x: -28.5, y: 2.3, z: 0, w: 1, h: 4.6, d: 46, material: 'arch_white', vaultable: false },
    { x: 28.5, y: 2.3, z: 0, w: 1, h: 4.6, d: 46, material: 'arch_white', vaultable: false },

    // Spawn Overhang Pavilions (East & West)
    { x: -25.5, y: 3.9, z: 0, w: 5, h: 0.35, d: 14, material: 'arch_white', vaultable: false },
    { x: 25.5, y: 3.9, z: 0, w: 5, h: 0.35, d: 14, material: 'arch_white', vaultable: false },

    // Central Lane Architectural Pillars & Walkways (leaving clear sniper sightline down z=0!)
    { x: -5.5, y: 2.0, z: -4.6, w: 1.4, h: 4.0, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 5.5, y: 2.0, z: -4.6, w: 1.4, h: 4.0, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: -5.5, y: 2.0, z: 4.6, w: 1.4, h: 4.0, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },
    { x: 5.5, y: 2.0, z: 4.6, w: 1.4, h: 4.0, d: 1.4, material: 'arch_white', tone: 'main', trim: 'dark', vaultable: false },

    // North Lane: Two-Story Alpine Tactical Office HQ (with framed Dive-Through Windows!)
    { x: -7.5, y: 1.8, z: -14.5, w: 0.9, h: 3.6, d: 9.2, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 7.5, y: 1.8, z: -14.5, w: 0.9, h: 3.6, d: 9.2, material: 'arch_white', trim: 'main', vaultable: false },
    // 2nd-story floor deck
    { x: 0, y: 3.6, z: -14.5, w: 16.4, h: 0.4, d: 9.6, material: 'concrete', vaultable: false },
    // Framed window walls + dive-through Signal-Glut window sills!
    { x: -5.2, y: 4.9, z: -9.85, w: 4.6, h: 2.2, d: 0.45, material: 'arch_white', vaultable: false },
    { x: 5.2, y: 4.9, z: -9.85, w: 4.6, h: 2.2, d: 0.45, material: 'arch_white', vaultable: false },
    { x: 0, y: 4.25, z: -9.85, w: 5.8, h: 0.9, d: 0.48, material: 'concrete', vaultable: true },
    { x: 0, y: 4.73, z: -9.85, w: 5.82, h: 0.08, d: 0.52, material: 'signal_glut', collidable: false },
    // Upper Office Roof Canopy + Rear Glass Curtain Wall
    { x: 0, y: 6.7, z: -14.5, w: 16.8, h: 0.35, d: 10.0, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 0, y: 5.2, z: -19.1, w: 15.6, h: 2.8, d: 0.25, material: 'glass', breakable: 'glass' },
    // Partitions and shop windows that do not survive long
    { x: -2.6, y: 5.15, z: -15.6, w: 0.14, h: 2.7, d: 4, material: 'wood', breakable: 'panel' },
    { x: 3.4, y: 5.15, z: -13.4, w: 4.2, h: 2.7, d: 0.14, material: 'wood', breakable: 'panel' },
    { x: 0, y: 1.7, z: -10.1, w: 14, h: 3.4, d: 0.12, material: 'glass', breakable: 'glass' },
    { x: -14, y: 1.6, z: 8.2, w: 6, h: 3.2, d: 0.16, material: 'wood', breakable: 'panel' },
    { x: 14, y: 1.6, z: 8.2, w: 6, h: 3.2, d: 0.16, material: 'wood', breakable: 'panel' },

    // Wall-Kick / Flank Towers in NW & NE Courtyards
    { x: -20.5, y: 2.0, z: -10.5, w: 2.8, h: 4.0, d: 2.8, material: 'arch_white', trim: 'main', vaultable: false },
    { x: 20.5, y: 2.0, z: -10.5, w: 2.8, h: 4.0, d: 2.8, material: 'arch_white', trim: 'main', vaultable: false },
  ],
  ramps: [
    // East & West Stair/Ramps up to 2nd-story Office HQ
    { minX: -14.8, maxX: -8.2, minZ: -17.0, maxZ: -12.2, yStart: 0, yEnd: 3.8, axis: 'x', material: 'charcoal' },
    { minX: 8.2, maxX: 14.8, minZ: -17.0, maxZ: -12.2, yStart: 3.8, yEnd: 0, axis: 'x', material: 'charcoal' },
  ],
  props: [
    // Center Walk-Through Corrugated Container on South CQB Lane + Twin Angled Flank Containers
    { kind: 'iso_container', x: 0, y: 0, z: 14.5, axis: 'x', theme: 'glut', openThrough: true },
    { kind: 'iso_container', x: -12.5, y: 0, z: 14.5, axis: 'x', theme: 'navy', openThrough: false },
    { kind: 'iso_container', x: 12.5, y: 0, z: 14.5, axis: 'x', theme: 'white', openThrough: false },

    { kind: 'crates', x: -11.5, y: 0, z: 4.6, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: 11.5, y: 0, z: -4.6, cols: 3, rows: 2, axis: 'x' },
    { kind: 'crates', x: -22.5, y: 0, z: -15.2, cols: 2, rows: 2, axis: 'z' },
    { kind: 'crates', x: 22.5, y: 0, z: -15.2, cols: 2, rows: 2, axis: 'z' },

    // Mid-lane Jersey Sniper Mounts & Tactical Cover
    { kind: 'jersey_barrier', x: -17.5, y: 0, z: 0, axis: 'z', length: 4.4 },
    { kind: 'jersey_barrier', x: 17.5, y: 0, z: 0, axis: 'z', length: 4.4 },
    { kind: 'jersey_barrier', x: -8.5, y: 0, z: -2.2, axis: 'x', length: 3.4 },
    { kind: 'jersey_barrier', x: 8.5, y: 0, z: 2.2, axis: 'x', length: 3.4 },

    // Tactical Omni-Slide Gates connecting Mid to South Container Lane
    { kind: 'slide_gate', x: -6.2, y: 0, z: 8.2, axis: 'x', width: 4.2 },
    { kind: 'slide_gate', x: 6.2, y: 0, z: 8.2, axis: 'x', width: 4.2 },

    // Central Glass Sun Canopy & HVAC Units
    { kind: 'glass_canopy', x: 0, y: 0, z: 0, w: 11.4, d: 9.4, height: 4.1 },
    { kind: 'hvac_cluster', x: -21.5, y: 0, z: 9.5 },
    { kind: 'hvac_cluster', x: 21.5, y: 0, z: 9.5 },

    // Stadium Floodlight Towers & THE FINALS-style VELOCITY Arena Banners
    { kind: 'floodlight_tower', x: -26.8, y: 0, z: -20.8, yaw: Math.PI * 0.25, height: 11.5 },
    { kind: 'floodlight_tower', x: 26.8, y: 0, z: -20.8, yaw: -Math.PI * 0.25, height: 11.5 },
    { kind: 'floodlight_tower', x: -26.8, y: 0, z: 20.8, yaw: Math.PI * 0.75, height: 11.5 },
    { kind: 'floodlight_tower', x: 26.8, y: 0, z: 20.8, yaw: -Math.PI * 0.75, height: 11.5 },
    { kind: 'arena_banner', x: -15, y: 6.4, z: -21.8, yaw: 0, label: 'NORTH', subLabel: 'OFFICE' },
    { kind: 'arena_banner', x: 15, y: 6.4, z: -21.8, yaw: 0, label: 'NORTH', subLabel: 'OFFICE' },
    { kind: 'arena_banner', x: 0, y: 6.4, z: 21.8, yaw: Math.PI, label: 'SOUTH', subLabel: 'CONTAINERS' },
  ],
  graphics: [
    { x: 0, y: 0.03, z: -2.6, yaw: 0, floor: true, text: 'VELOCITY', w: 13, h: 2.6, color: '#14202b' },
    { x: -27.95, y: 2.4, z: 12, yaw: Math.PI / 2, text: 'A', w: 3.4, h: 3.8, color: '#14202b' },
    { x: 27.95, y: 2.4, z: 12, yaw: -Math.PI / 2, text: 'B', w: 3.4, h: 3.8, color: '#14202b' },
    { x: -14, y: 2.5, z: 21.95, yaw: Math.PI, text: 'THE YARD', w: 9, h: 2, color: '#14202b' },
    { x: 14, y: 2.5, z: 21.95, yaw: Math.PI, text: 'THE YARD', w: 9, h: 2, color: '#14202b' },
    { x: -7.98, y: 2.2, z: -11.4, yaw: -Math.PI / 2, text: 'OFFICE', w: 2.4, h: 0.8, color: '#14202b' },
  ],
  dress: [
    { k: 'wall', x: 0, y: 0, z: -22, yaw: 0, w: 56, h: 4.6, c: 'main', every: 6, lamp: true },
    { k: 'wall', x: 0, y: 0, z: 22, yaw: Math.PI, w: 56, h: 4.6, c: 'main', every: 6, lamp: true },
    { k: 'wall', x: -28, y: 0, z: 0, yaw: Math.PI / 2, w: 44, h: 4.6, c: 'main', every: 6, lamp: true },
    { k: 'wall', x: 28, y: 0, z: 0, yaw: -Math.PI / 2, w: 44, h: 4.6, c: 'main', every: 6, lamp: true },
    // Big slanted fields of colour behind the lettering
    { k: 'paint', x: -14, y: 2.35, z: 22, yaw: Math.PI, w: 11, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: 14, y: 2.35, z: 22, yaw: Math.PI, w: 11, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: -15, y: 2.35, z: -22, yaw: 0, w: 9, h: 4, c: 'main', skew: 0.35 },
    { k: 'stripes', x: 17, y: 2.35, z: -22, yaw: 0, w: 9, h: 4, c: 'main', n: 6 },
    { k: 'paint', x: -28, y: 2.35, z: 12, yaw: Math.PI / 2, w: 5, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: 28, y: 2.35, z: 12, yaw: -Math.PI / 2, w: 5, h: 4, c: 'main', skew: 0.35 },
    { k: 'paint', x: -23.5, y: 0, z: 0, yaw: Math.PI / 2, w: 13, h: 6, c: 'main', floor: true },
    { k: 'paint', x: 23.5, y: 0, z: 0, yaw: Math.PI / 2, w: 13, h: 6, c: 'main', floor: true },
    // Lanes of a goods yard: arrows along the long sides, hatched bays at the spawns
    ...[-1, 1].flatMap((s): DressDef[] => [
      { k: 'chevrons', x: -10, y: 0, z: s * 11, yaw: 0, h: 1.8, c: 'main', n: 5, floor: true },
      { k: 'chevrons', x: 10, y: 0, z: s * 11, yaw: Math.PI, h: 1.8, c: 'main', n: 5, floor: true },
      { k: 'stripes', x: s * 25, y: 0, z: -9.6, yaw: 0, w: 5, h: 2.4, c: 'main', n: 5, floor: true },
      { k: 'stripes', x: s * 25, y: 0, z: 9.6, yaw: 0, w: 5, h: 2.4, c: 'main', n: 5, floor: true },
      { k: 'paint', x: 0, y: 0, z: s * 5.6, yaw: 0, w: 22, h: 0.18, c: 'main', floor: true },
    ]),
    { k: 'stripes', x: 0, y: 0, z: 8.2, yaw: 0, w: 7.4, h: 0.7, c: 'main', n: 9, floor: true },
    { k: 'chevrons', x: -8, y: 1.3, z: -14.5, yaw: -Math.PI / 2, h: 1.2, c: 'main', n: 4 },
    { k: 'screen', x: 0, y: 9.4, z: -27, yaw: 0, w: 11, h: 3.6, text: 'VELOCITY', sub: 'LIVE FROM THE YARD', legs: 7 },
    { k: 'truss', x: 0, y: 6.1, z: 21, axis: 'x', length: 30, spots: 6 },
    { k: 'camera', x: -10, y: 4.2, z: -22, yaw: 0 },
    { k: 'camera', x: 10, y: 4.2, z: 22, yaw: Math.PI },
  ],
  movers: [
    // Crane load that crosses the south lane, a slow way over the containers
    { kind: 'load', x: -14, y: 3.12, z: 19, w: 4.4, h: 1.1, d: 2.4, tx: 14, ty: 3.12, tz: 19, travel: 11, rest: 4 },
  ],
  zones: [
    { x: -18.5, y: 0, z: -4, r: 3.6 },
    { x: 0, y: 0, z: 0, r: 4 },
    { x: 18.5, y: 0, z: 4, r: 3.6 },
  ],
  gates: [
    { id: 'office_west', x: -8.1, y: 3.8, z: -14.5, w: 0.3, h: 2.7, d: 9.6, cost: 1000 },
    { id: 'office_east', x: 8.1, y: 3.8, z: -14.5, w: 0.3, h: 2.7, d: 9.6, cost: 1000 },
  ],
  barricades: [
    { x: -6.2, y: 0, z: 8.2, axis: 'x', w: 3.8 },
    { x: 6.2, y: 0, z: 8.2, axis: 'x', w: 3.8 },
  ],
  jumpPads: [
    { x: -18.5, y: 0, z: 14.5, radius: 1.35, boostY: 11.2, boostX: 3.4, boostZ: 0 },
    { x: 18.5, y: 0, z: 14.5, radius: 1.35, boostY: 11.2, boostX: -3.4, boostZ: 0 },
  ],
  playerSpawns: [
    { x: -24, y: 0.1, z: 0, yaw: -Math.PI * 0.5, team: 0 },
    { x: -24, y: 0.1, z: -6.5, yaw: -Math.PI * 0.45, team: 0 },
    { x: -24, y: 0.1, z: 6.5, yaw: -Math.PI * 0.55, team: 0 },
    { x: -19, y: 0.1, z: 19, yaw: -Math.PI * 0.65, team: 0 },
  ],
  enemySpawns: [
    { x: 24, y: 0.1, z: 0, yaw: Math.PI * 0.5, team: 1 },
    { x: 24, y: 0.1, z: -6.5, yaw: Math.PI * 0.45, team: 1 },
    { x: 24, y: 0.1, z: 6.5, yaw: Math.PI * 0.55, team: 1 },
    { x: 0, y: 3.9, z: -14.5, yaw: 0, team: 1 },
    { x: 19, y: 0.1, z: 19, yaw: Math.PI * 0.7, team: 1 },
    { x: -2, y: 0.1, z: 19.2, yaw: Math.PI, team: 1 },
  ],
  zombieStations: [
    { kind: 'overclock', x: 0, y: 3.8, z: -17.2, yaw: 0 },
    { kind: 'ammo', x: -24, y: 0, z: -17.5, yaw: Math.PI * 0.25 },
    { kind: 'arsenal', x: 24, y: 0, z: -17.5, yaw: -Math.PI * 0.25 },
    { kind: 'perk_plates', x: -25.5, y: 0, z: 17, yaw: Math.PI * 0.5 },
    { kind: 'perk_hands', x: 25.5, y: 0, z: 17, yaw: -Math.PI * 0.5 },
    { kind: 'perk_tempo', x: -11.5, y: 0, z: -6.5, yaw: 0 },
    { kind: 'perk_run', x: 11.5, y: 0, z: -6.5, yaw: 0 },
  ],
  parcoursRings: [
    { x: -18, y: 1.5, z: 0 },
    { x: -12, y: 1.5, z: -7 },
    { x: -12, y: 2.8, z: -14.5 },
    { x: -3, y: 5.2, z: -14.5 },
    { x: 0, y: 5.3, z: -9.8 },
    { x: 10, y: 1.5, z: -4 },
    { x: 18, y: 1.5, z: 0 },
    { x: 18, y: 1.5, z: 11 },
    { x: 12.5, y: 4.5, z: 14.5 },
    { x: 0, y: 1.4, z: 14.5 },
    { x: -12.5, y: 4.5, z: 14.5 },
    { x: -18, y: 1.5, z: 9 },
  ],
  parcoursTargets: [
    { x: -10, y: 1.4, z: 4 },
    { x: -3, y: 1.4, z: -2 },
    { x: 0, y: 5.0, z: -13 },
    { x: 7, y: 1.4, z: -2 },
    { x: 14, y: 1.4, z: -8 },
    { x: 22, y: 1.4, z: 6 },
    { x: 14, y: 1.4, z: 19.5 },
    { x: 0, y: 1.4, z: 19.8 },
    { x: -14, y: 1.4, z: 19.5 },
    { x: -20, y: 1.4, z: -6 },
  ],
};
