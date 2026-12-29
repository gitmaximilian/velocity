import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { GunId, WeaponId } from '../core/types';
import { BONUS_PAINTS } from './BonusSkins';
import { PAINTERS, type Painter } from './GunArt';

/** Name, kind of painting, colours. The order of the colours is described at each painter. */
export type GunSkin = [name: string, art: Painter, colors: string[]];

/** Five of its own for every gun. In the menu and in saves they count from 1, 0 is the plain gun. */
const PAINTS: Record<GunId, GunSkin[]> = {
  argon: [
    ['Red Growl', 'beast', ['#c81e12', '#ff5a1c', '#8c0f1c', '#ffd21e', '#ff9a2a', '#5a0a18']],
    ['Offset', 'print', ['#f2f3f1', '#101216', '#ff4b1f']],
    ['Last Tram', 'skyline', ['#0b0a24', '#3a1470', '#ff3f9e', '#29e0ff', '#ffd76a']],
    ['Issue One', 'comic', ['#fdf6e0', '#ff3b30', '#19a7f0', '#ffd21e', '#ff7ab8']],
    ['Glacier', 'patina', ['#0c2540', '#1f6fb8', '#8fdcff', '#e9fbff', '#2b8fd0']],
  ],
  karst: [
    ['Kiln Wyrm', 'serpent', ['#4a0d0a', '#d8341a', '#ffb23c', '#ffcf3a', '#7a1410', '#5a0c14']],
    ['Red Ply', 'laminate', ['#c21d17', '#8f1210', '#e0402c', '#5e0b0c', '#d32c1f']],
    ['Quenched', 'patina', ['#1d3fb0', '#3f86ff', '#c9a24a', '#7a4bb0', '#2456d6', '#e2c074']],
    ['Thread', 'redline', ['#22252a', '#e8231c', '#f4f5f6']],
    ['Back Alley', 'graffiti', ['#191a22', '#ff2f86', '#22e0d2', '#ffe02e', '#8a4bff', '#ff7a1a']],
  ],
  trident: [
    ['Moss King', 'beast', ['#0f7a4a', '#2fc46a', '#0a4d55', '#ff8a1e', '#a6e23a', '#083a3a']],
    ['Dry Dock', 'panels', ['#eceff1', '#1b2027', '#ff8a00']],
    ['Low Tide', 'wave', ['#f3e8cf', '#14406f', '#3b86bd', '#0c1f3a', '#e2402b']],
    ['Mainboard', 'circuit', ['#07352c', '#c79a3e', '#57ffb0', '#d9dfe2']],
    ['Orchard', 'blossom', ['#0f2f3f', '#1d5a66', '#3a2418', '#ff9dbb', '#fff0f4', '#ffd45e']],
  ],
  hush: [
    ['Deep Field', 'nebula', ['#060818', '#1b1f63', '#7b2fc0', '#ff6fb0', '#ffd9f0']],
    ['Night Bloom', 'blossom', ['#101018', '#262038', '#4b3550', '#c8305e', '#ff7d9c', '#ffcf6a']],
    ['Contour', 'topo', ['#20262c', '#8fe3c4', '#2b343c']],
    ['Black Silk', 'web', ['#1c1d22', '#b9121f']],
    ['Static', 'bolts', ['#070a16', '#1c2c66', '#4aa8ff', '#f2fbff']],
  ],
  dart: [
    ['Fresh Paint', 'graffiti', ['#e9ecee', '#ff3d6e', '#13b7e8', '#ffc21a', '#1ec98a', '#7c4dff']],
    ['Heatwave', 'fade', ['#ffcb3d', '#ff7a45', '#e13a97', '#7b3fe4', '#2b63ee']],
    ['Two Koi', 'koi', ['#0b3a4a', '#13707a', '#ff4b1f', '#ff8a4a']],
    ['Sand Cat', 'tiger', ['#e9a13a', '#c76a18', '#fbe3b4', '#24130a']],
    ['Hornet', 'panels', ['#ffc21a', '#17191d', '#f4f5f6']],
  ],
  thud: [
    ['Bone Yard', 'skull', ['#1a1420', '#3d1d5c', '#f1e8d2', '#52f0c0']],
    ['Violet Ply', 'laminate', ['#4a2391', '#6c3cc4', '#2b1458', '#8f62e0', '#3a1b78']],
    ['Overload', 'circuit', ['#17131f', '#7d5fd0', '#ff4fd0', '#c9cdd4']],
    ['Midnight Sun', 'skyline', ['#13061f', '#6a1748', '#ff7a2a', '#ff2f6e', '#ffe08a']],
    ['Acid Rain', 'nebula', ['#0b1a0c', '#145a2a', '#5fd02c', '#e2ff4a', '#f8ffd0']],
  ],
  reel: [
    ['Big Tom', 'beast', ['#3b3f8f', '#6a62d8', '#23245c', '#7dff5a', '#a08cff', '#ff6fae']],
    ['Off the Wall', 'comic', ['#ffffff', '#ff4b1f', '#2f5bff', '#ffe14a', '#20c997']],
    ['Lagoon', 'fade', ['#0bd3a6', '#12a7e0', '#2456e6', '#6a2fd6']],
    ['Overgrown', 'topo', ['#dfe8d6', '#1f7a4a', '#c2dcae']],
    ['Coldwave', 'bolts', ['#120726', '#4a1a8c', '#c86bff', '#fdf0ff']],
  ],
  zip: [
    ['Night Courier', 'skyline', ['#071225', '#0f3f6a', '#1ff0ff', '#ff3fb4', '#fff07a']],
    ['Pilot Light', 'flames', ['#15171c', '#1848d8', '#25a9ff', '#c9f3ff']],
    ['Candy', 'fade', ['#ff5fa2', '#ff9ecb', '#9fe3ff', '#3fb4ff']],
    ['Cobweb', 'web', ['#b3161c', '#120a0c']],
    ['Scrawl', 'graffiti', ['#14161a', '#c8ff2e', '#ff4b1f', '#f4f5f6', '#29b6ff']],
  ],
  gavel: [
    ['Verdict', 'ornament', ['#15171b', '#23272d', '#e2b44c', '#4a3208', '#7a1018']],
    ['Old Smoky', 'flames', ['#17120f', '#8c1a10', '#e8501a', '#ffb52e', '#fff0a0']],
    ['Blue Ply', 'laminate', ['#1c4f9c', '#2f74cc', '#123566', '#5a9ae6', '#1a437f']],
    ['Tusk', 'skull', ['#7a1712', '#a82a1c', '#f3e9d2', '#ffd21e']],
    ['Undertow', 'wave', ['#e4eef0', '#0f4a52', '#2aa198', '#08272e', '#ff6a3a']],
  ],
  racket: [
    ['Loud Neighbour', 'comic', ['#fff7dc', '#7a3cf0', '#ff3f7a', '#19d3c5', '#ffd21e']],
    ['Tiger Tape', 'tiger', ['#f4f5f6', '#cfd6da', '#ffffff', '#14171b']],
    ['Red Line', 'panels', ['#d21f26', '#14161a', '#f4f5f6']],
    ['Thunderhead', 'bolts', ['#0c1218', '#2c4a5c', '#ffd84a', '#fffbe0']],
    ['Swarm', 'circuit', ['#201a08', '#ffb41a', '#fff07a', '#d8dce0']],
  ],
  bison: [
    ['Prairie', 'ornament', ['#5a2d14', '#74401f', '#f0cf86', '#2b1206', '#1e4b4a']],
    ['Buffalo Moon', 'skull', ['#12283a', '#1d4a66', '#f4ecd8', '#ff5a2a']],
    ['Brush Fire', 'flames', ['#2a0d08', '#b3200f', '#ff6a14', '#ffc93c', '#fff3b8']],
    ['River', 'patina', ['#2a6fd0', '#d9a441', '#6b46b8', '#3fa3e8', '#f0d48a']],
    ['Autumn', 'blossom', ['#2e1a12', '#54301c', '#1c0f0a', '#ff7a2a', '#ffc24a', '#fff0c0']],
  ],
  torrent: [
    ['Flood', 'wave', ['#f5efe0', '#123a7a', '#4a90d9', '#0a1a3c', '#ff4b1f']],
    ['Iron Lung', 'panels', ['#5c6f5a', '#22281f', '#ffb000']],
    ['Leviathan', 'serpent', ['#062b38', '#1593a6', '#8ff0dc', '#ff9a3c', '#0a4a5c', '#8c1c2a']],
    ['Supernova', 'nebula', ['#1a0508', '#8c1420', '#ff5a1e', '#ffd05a', '#fff3cf']],
    ['Blackout', 'redline', ['#15171b', '#ffc21a', '#6d7780']],
  ],
  meridian: [
    ['Long Noon', 'topo', ['#f0dfbd', '#a8481c', '#e6c88f']],
    ['Heirloom', 'ornament', ['#2a0f12', '#48181c', '#f1d08a', '#1a0708', '#0f3a3a']],
    ['Green Ply', 'laminate', ['#1f6b40', '#2f9157', '#0f3f26', '#5ab87a', '#17522f']],
    ['Paper Tiger', 'tiger', ['#ff8a1e', '#e0560f', '#fff0d2', '#1b0d08']],
    ['Mirage', 'fade', ['#ff9a3c', '#ff5f6d', '#a44bd8', '#2b2f8f']],
  ],
  tally: [
    ['Ledger', 'print', ['#ffd21e', '#14161a', '#e8231c']],
    ['Grid Lock', 'circuit', ['#0a1220', '#2f6fe0', '#29f0ff', '#cfd8e0']],
    ['Crimson Web', 'web', ['#c2161c', '#0f0a0c']],
    ['Still Water', 'koi', ['#141a2c', '#2a3560', '#e8231c', '#ffb0a0']],
    ['Afterglow', 'skyline', ['#2a0b2e', '#b0305a', '#ffb03a', '#ff5a7a', '#fff0b8']],
  ],
  monarch: [
    ['Golden Wyrm', 'serpent', ['#1f3a24', '#d99a1c', '#ffe48a', '#ff5a1f', '#6a3a08', '#8c1414']],
    ['Fast Lane', 'redline', ['#2b2e33', '#ffd21e', '#f4f5f6']],
    ['Great Swell', 'wave', ['#f7efdc', '#123f73', '#4f9bcb', '#0a1d36', '#e8402a']],
    ['Wild Eye', 'beast', ['#0e8fa8', '#22d0c4', '#ff4f9a', '#ffe02e', '#7a3cf0', '#1a2f7a']],
    ['Proof Sheet', 'print', ['#f4f4f2', '#121419', '#7a5cff']],
  ],
  sparrow: [
    ['First Frost', 'blossom', ['#dcebf2', '#b7d3e2', '#3a4a58', '#3f7fd0', '#ffffff', '#ffcf5a']],
    ['Hawk Moth', 'nebula', ['#1a0f08', '#6a2f12', '#d8782a', '#ffd28a', '#fff4dc']],
    ['Blood Thread', 'web', ['#9c1016', '#0d0809']],
    ['High Noon', 'flames', ['#f3e3c0', '#e8a02a', '#dd4a1a', '#7a1410']],
    ['Storm Glass', 'bolts', ['#0a1a1c', '#155a5c', '#5affe0', '#f0fffb']],
  ],
  pip: [
    ['Rainbow Trout', 'fade', ['#ffd84a', '#ff6fa8', '#8a4bff', '#2fb0ff']],
    ['Tiny Terror', 'beast', ['#ff7a1a', '#ffb52e', '#c23a10', '#5affc0', '#ffe08a', '#8c1f0c']],
    ['Arcade', 'circuit', ['#1a0f2e', '#7a3cf0', '#ffe02e', '#ff4fa0']],
    ['Sketchbook', 'graffiti', ['#f6f2e6', '#22252b', '#ff4b1f', '#2f5bff', '#ffc21a']],
    ['Moonwater', 'wave', ['#111a2e', '#3a5a9c', '#8fb4e8', '#070c18', '#ffe9b0']],
  ],
  baron: [
    ['Wildfire', 'flames', ['#101114', '#a81408', '#ff4a0f', '#ffa01e', '#ffe872']],
    ['Gilded', 'ornament', ['#b07a1c', '#d9a83a', '#fff0b0', '#5a3806', '#7a1018']],
    ['Case Blue', 'patina', ['#173a9c', '#3f7cf0', '#7fd0ff', '#c79a4a', '#5a3aa8']],
    ['Koi Baron', 'koi', ['#101418', '#262e38', '#ff3b1f', '#ffc2a8']],
    ['White Tie', 'print', ['#f5f5f3', '#111318', '#d9a83a']],
  ],
  nightjar: [
    ['Black Label', 'print', ['#15171b', '#eceff1', '#ff4b1f']],
    ['Whisper', 'topo', ['#14171c', '#ff4b1f', '#1d2229']],
    ['Moth Wing', 'nebula', ['#0a0a10', '#2a1f4a', '#5a4ab0', '#9fd0ff', '#f0f6ff']],
    ['Night Koi', 'koi', ['#0a1020', '#18264a', '#ffc21a', '#fff0b8']],
    ['Grave Song', 'skull', ['#0e1216', '#1e2a33', '#dfe8ea', '#ff2f3f']],
  ],
  stitch: [
    ['Neon Seam', 'redline', ['#17191e', '#ff3fa4', '#29e0ff']],
    ['Riot', 'graffiti', ['#0f1014', '#ff4b1f', '#ffe02e', '#29e08a', '#f4f5f6']],
    ['Viper', 'serpent', ['#1a1030', '#4cc437', '#d8ff6a', '#ff4fb0', '#1a5a24', '#7a1040']],
    ['Zebra Crossing', 'tiger', ['#ff4f8b', '#e02a6e', '#ffc0d8', '#1a0a14']],
    ['Sunday Strip', 'comic', ['#fffbe8', '#12a877', '#ff5a3c', '#3f6fff', '#ffd21e']],
  ],
  trey: [
    ['Triple Ply', 'laminate', ['#e08a1e', '#c0641a', '#f2b04a', '#8c3f10', '#d47a20']],
    ['Spider Gold', 'web', ['#d9a83a', '#1a1206']],
    ['Signal Post', 'panels', ['#2f5bff', '#12161f', '#f4f5f6']],
    ['Undergrowth', 'blossom', ['#123322', '#1f5a38', '#0b1a10', '#ffe14a', '#fffbe0', '#ff7a2a']],
    ['Red Dwarf', 'nebula', ['#12040a', '#5a0f28', '#d8284a', '#ff9a5a', '#fff0d8']],
  ],
  stump: [
    ['Campfire', 'flames', ['#1d1410', '#9c2410', '#f0641a', '#ffc040']],
    ['Family Silver', 'ornament', ['#6a737b', '#949da5', '#f4f7f9', '#2a3036', '#173a6a']],
    ['Swamp Thing', 'serpent', ['#1b2a14', '#5f8f2a', '#d6e07a', '#ff6a2a', '#26401a', '#7a1820']],
    ['Head Case', 'skull', ['#e8a01a', '#ffc84a', '#fff8e6', '#e8231c']],
    ['Dusk', 'fade', ['#2b1a5a', '#8c2f8f', '#ff6a5a', '#ffc46a']],
  ],
  ...BONUS_PAINTS,
};
/** The guns of the box stay as they were built. */
export const GUN_SKINS: Record<WeaponId, GunSkin[]> = {
  ...PAINTS,
  undertow: [],
  tramline: [],
  firstfrost: [],
  pinball: [],
  encore: [],
  nocturne: [],
};

/** Roughness and how much it behaves like metal. */
const FINISH: Record<Painter, [number, number]> = {
  fade: [0.24, 0.55],
  laminate: [0.38, 0],
  patina: [0.26, 0.7],
  nebula: [0.24, 0.25],
  topo: [0.55, 0],
  redline: [0.4, 0.2],
  panels: [0.5, 0],
  print: [0.34, 0],
  serpent: [0.36, 0.1],
  beast: [0.36, 0],
  flames: [0.3, 0.15],
  skyline: [0.32, 0],
  comic: [0.42, 0],
  wave: [0.48, 0],
  ornament: [0.3, 0.6],
  web: [0.34, 0.2],
  blossom: [0.38, 0],
  bolts: [0.28, 0.2],
  skull: [0.42, 0],
  tiger: [0.46, 0],
  graffiti: [0.5, 0],
  koi: [0.3, 0.1],
  circuit: [0.4, 0.1],
};

/** The rectangle of the side view a painting has to cover, in metres, and the place for its main motif. */
export interface Frame {
  f0: number;
  f1: number;
  y0: number;
  y1: number;
  at: [f: number, y: number];
  pistol: boolean;
}
export interface Art {
  tex: THREE.Texture;
  /** Corner and one divided by the size, distance along the barrel first. */
  box: THREE.Vector4;
  finish: [number, number];
}

const made = new Map<string, THREE.CanvasTexture>();
/** Enough for both guns of all classes. The graphics card gets an old one again if it is still in use. */
const KEEP = 14;

export function artOf(id: WeaponId, skin: number, q: Frame): Art | null {
  const s = GUN_SKINS[id][skin - 1];
  if (!s) return null;
  const [, art, colors] = s;
  const w = q.f1 - q.f0;
  const h = q.y1 - q.y0;
  const key = `${id}.${skin}.${[q.f0, q.f1, q.y0, q.y1].map((v) => v.toFixed(3)).join()}`;
  let tex = made.get(key);
  if (!tex) {
    const k = document.createElement('canvas');
    k.width = 2048;
    k.height = Math.max(256, Math.min(1536, Math.round((2048 * h) / w)));
    const c = k.getContext('2d')!;
    // Pistols are small and held close, so the drawing is made larger than life
    const unit = q.pistol ? 2000 : 1000;
    c.scale(k.width / (w * unit), k.height / (h * unit));
    let seed = skin * 977;
    for (const l of id) seed = seed * 31 + l.charCodeAt(0);
    PAINTERS[art]({ c, w: w * unit, h: h * unit, x: (q.at[0] - q.f0) * unit, y: (q.y1 - q.at[1]) * unit, p: colors, r: new Rng(seed) });
    tex = new THREE.CanvasTexture(k);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  }
  made.delete(key);
  made.set(key, tex);
  for (const [n, old] of made) {
    if (made.size <= KEEP) break;
    old.dispose();
    made.delete(n);
  }
  return { tex, box: new THREE.Vector4(q.f0, q.y0, 1 / w, 1 / h), finish: FINISH[art] };
}
