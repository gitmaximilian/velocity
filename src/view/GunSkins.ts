import * as THREE from 'three';
import { Rng } from '../core/Rng';
import type { GunId, WeaponId } from '../core/types';
import { BONUS_PAINTS } from './BonusSkins';
import { PAINTERS, type Painter, type Sheet } from './GunArt';
import { SERIES_PAINTERS } from './SeriesArt';
import type { Life } from './SkinLife';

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
    ['Cherry Stack', 'laminate', ['#c21d17', '#4a0a0c', '#ef5a3a', '#2b0f10', '#d32c1f']],
    ['Quenched', 'patina', ['#1d3fb0', '#3f86ff', '#c9a24a', '#7a4bb0', '#2456d6', '#e2c074']],
    ['Thread', 'redline', ['#12343a', '#ff5a3c', '#f4ead0']],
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
    ['Plum Stack', 'laminate', ['#4a2391', '#a27af0', '#1d0d40', '#7a48d6', '#3a1b78']],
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
    ['Ink Stack', 'laminate', ['#1c4f9c', '#6fb0f5', '#0d2444', '#2f74cc', '#1a437f']],
    ['Tusk', 'skull', ['#7a1712', '#a82a1c', '#f3e9d2', '#ffd21e']],
    ['Backwash', 'wave', ['#e4eef0', '#0f4a52', '#2aa198', '#08272e', '#ff6a3a']],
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
    ['Red Giant', 'nebula', ['#1a0508', '#8c1420', '#ff5a1e', '#ffd05a', '#fff3cf']],
    ['Blackout', 'redline', ['#15171b', '#ffc21a', '#6d7780']],
  ],
  meridian: [
    ['Long Noon', 'topo', ['#f0dfbd', '#a8481c', '#e6c88f']],
    ['Heirloom', 'ornament', ['#2a0f12', '#48181c', '#f1d08a', '#1a0708', '#0f3a3a']],
    ['Moss Stack', 'laminate', ['#1f6b40', '#7ccf95', '#0b2c1b', '#2f9157', '#17522f']],
    ['Paper Tiger', 'tiger', ['#ff8a1e', '#e0560f', '#fff0d2', '#1b0d08']],
    ['Mirage', 'fade', ['#ff9a3c', '#ff5f6d', '#a44bd8', '#2b2f8f']],
  ],
  tally: [
    ['Ledger', 'print', ['#ffd21e', '#14161a', '#e8231c']],
    ['Grid Lock', 'circuit', ['#0a1220', '#2f6fe0', '#29f0ff', '#cfd8e0']],
    ['Red Tangle', 'web', ['#c2161c', '#0f0a0c']],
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
    ['Backdraft', 'flames', ['#101114', '#a81408', '#ff4a0f', '#ffa01e', '#ffe872']],
    ['Gilded', 'ornament', ['#b07a1c', '#d9a83a', '#fff0b0', '#5a3806', '#7a1018']],
    ['Cold Case', 'patina', ['#173a9c', '#3f7cf0', '#7fd0ff', '#c79a4a', '#5a3aa8']],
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
    ['Amber Stack', 'laminate', ['#e08a1e', '#c0641a', '#f2b04a', '#8c3f10', '#d47a20']],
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

/** What each colour of a painting is made of, in the order of its colours: metal, roughness, height (0.5 is level). */
type Matter = [metal: number, rough: number, height: number];
const LACQUER: Matter = [0, 0.24, 0.5];
const SATIN: Matter = [0, 0.46, 0.5];
const PEARL: Matter = [0.4, 0.22, 0.5];
const FLAKE: Matter = [0.65, 0.26, 0.5];
const FOIL: Matter = [1, 0.22, 0.68];
const CUT: Matter = [0.95, 0.24, 0.28];
const RAISED: Matter = [0.1, 0.22, 0.72];
const CARBON: Matter = [0.15, 0.4, 0.42];
const MATTER: Record<Painter, Matter[]> = {
  fade: [[0.85, 0.2, 0.5]],
  laminate: [LACQUER, [0, 0.3, 0.36], [0, 0.22, 0.6], [0, 0.34, 0.34]],
  patina: [[0.92, 0.2, 0.5]],
  nebula: [LACQUER, PEARL, FLAKE, FLAKE, PEARL],
  topo: [SATIN, CUT, SATIN],
  redline: [CARBON, RAISED, FOIL],
  panels: [LACQUER, CARBON, RAISED],
  print: [LACQUER, [0, 0.42, 0.44], RAISED],
  serpent: [PEARL, FLAKE, FOIL, FOIL, PEARL, LACQUER],
  beast: [PEARL, LACQUER, SATIN, FLAKE, LACQUER, SATIN],
  flames: [CARBON, FLAKE, FLAKE, FOIL, FOIL],
  skyline: [LACQUER, PEARL, RAISED, RAISED, FOIL],
  comic: [SATIN, LACQUER, LACQUER, LACQUER, LACQUER],
  wave: [SATIN, PEARL, FLAKE, LACQUER, RAISED],
  ornament: [LACQUER, SATIN, FOIL, CARBON, LACQUER],
  web: [PEARL, FOIL],
  blossom: [LACQUER, PEARL, SATIN, RAISED, RAISED, FOIL],
  bolts: [LACQUER, PEARL, FLAKE, RAISED],
  skull: [SATIN, PEARL, RAISED, FOIL],
  tiger: [PEARL, PEARL, LACQUER, [0, 0.5, 0.38]],
  graffiti: [SATIN, LACQUER],
  koi: [PEARL, PEARL, FLAKE, LACQUER],
  circuit: [SATIN, FOIL, RAISED, FOIL],
};

type Kind = keyof typeof SERIES_PAINTERS;
export interface SeriesSkin {
  id: Kind;
  life: Life;
  glow: string;
  /** For the small swatch in the menu. */
  colors: string[];
}
/** Eight that fit every gun and every knife. They count on behind those a gun has of its own, their names are texts. */
export const SERIES: SeriesSkin[] = [
  { id: 'route', life: 'route', glow: '#2ff0cf', colors: ['#101a33', '#2ff0cf', '#101a33', '#6f83ad'] },
  { id: 'melt', life: 'melt', glow: '#27405e', colors: ['#e8edf2', '#8da2b8', '#ff4b1f', '#15181d'] },
  { id: 'pulse', life: 'pulse', glow: '#ff4a12', colors: ['#f4f5f3', '#14171b', '#ff5a1f', '#14171b'] },
  { id: 'pearl', life: 'pearl', glow: '#ffffff', colors: ['#19b5a5', '#4a55d8', '#b044c8', '#e8a04a'] },
  { id: 'dust', life: 'dust', glow: '#8a6bff', colors: ['#0b0a2a', '#3a1f8a', '#f2c877', '#0d1c4d'] },
  { id: 'cells', life: 'cells', glow: '#b4ff1e', colors: ['#171b1f', '#c8ff2e', '#171b1f', '#4a5058'] },
  { id: 'heat', life: 'none', glow: '#000000', colors: ['#c49a4e', '#b0623f', '#8a3b7a', '#4a43b8', '#58b6cc'] },
  { id: 'bank', life: 'none', glow: '#000000', colors: ['#fbf8f0', '#1d45d8', '#ff4b1f', '#d9ab52'] },
];
/** Own skins first, then the series. Guns that take no paint have none. */
export const skinCount = (id: WeaponId): number => (GUN_SKINS[id].length ? GUN_SKINS[id].length + SERIES.length : 0);
/** The series skin behind a number, if it is one. */
export const seriesOf = (id: WeaponId, skin: number): SeriesSkin | undefined =>
  GUN_SKINS[id].length ? SERIES[skin - 1 - GUN_SKINS[id].length] : undefined;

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
  /** Strength of the clear coat. */
  coat: number;
  life: Life;
  glow: string;
}

const made = new Map<string, THREE.CanvasTexture>();
/** Enough for both guns of all classes. The graphics card gets an old one again if it is still in use. */
const KEEP = 14;
const rgb = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const seedOf = (id: string, skin: number): number => [...id].reduce((n, l) => n * 31 + l.charCodeAt(0), skin * 977);

/** Paints a series skin on three sheets of the same size: colours, matter, life. */
export function paintSeries(id: Kind, q: Omit<Sheet, 'c' | 'p' | 'r'>, seed: number, [c, m, l]: CanvasRenderingContext2D[]): void {
  SERIES_PAINTERS[id]({ ...q, c, m, l, p: [], r: new Rng(seed) });
}
/** Finds out for every point of a painting which of its colours it is closest to, and so what it is made of. */
function matterOf(from: HTMLCanvasElement, w: number, h: number, colors: string[], all: Matter[]): HTMLCanvasElement {
  const k = document.createElement('canvas');
  k.width = w;
  k.height = h;
  const c = k.getContext('2d', { willReadFrequently: true })!;
  c.drawImage(from, 0, 0, w, h);
  const img = c.getImageData(0, 0, w, h);
  const d = img.data;
  const pal = colors.map((v, i) => [...rgb(v), ...(all[i] ?? all[all.length - 1])]);
  for (let i = 0; i < d.length; i += 4) {
    let [sum, metal, rough, high] = [0, 0, 0, 0];
    for (const p of pal) {
      const e = 1 / ((d[i] - p[0]) ** 2 + (d[i + 1] - p[1]) ** 2 + (d[i + 2] - p[2]) ** 2 + 300) ** 2;
      sum += e;
      metal += p[3] * e;
      rough += p[4] * e;
      high += p[5] * e;
    }
    d[i] = (metal / sum) * 255;
    d[i + 1] = (rough / sum) * 255;
    d[i + 2] = (high / sum) * 255;
  }
  c.putImageData(img, 0, 0);
  return k;
}

/**
 * One texture for all of it. The upper two thirds hold the colours, below lie at half the size what it is made of (left) and
 * where it lives (right).
 */
export function artOf(id: WeaponId, skin: number, q: Frame): Art | null {
  const own = GUN_SKINS[id][skin - 1];
  const series = seriesOf(id, skin);
  if (!own && !series) return null;
  const w = q.f1 - q.f0;
  const h = q.y1 - q.y0;
  const key = `${id}.${skin}.${[q.f0, q.f1, q.y0, q.y1].map((v) => v.toFixed(3)).join()}`;
  let tex = made.get(key);
  if (!tex) {
    const W = 2048;
    const H = Math.max(256, Math.min(1536, Math.round((W * h) / w / 2) * 2));
    // Pistols are small and held close, so the drawing is made larger than life
    const unit = q.pistol ? 2000 : 1000;
    const sheet = (x: number): CanvasRenderingContext2D => {
      const e = document.createElement('canvas');
      e.width = x;
      e.height = (H * x) / W;
      const c = e.getContext('2d')!;
      c.scale(x / (w * unit), e.height / (h * unit));
      return c;
    };
    const at = { w: w * unit, h: h * unit, x: (q.at[0] - q.f0) * unit, y: (q.y1 - q.at[1]) * unit };
    const paint = sheet(W);
    const k = document.createElement('canvas');
    k.width = W;
    k.height = H * 1.5;
    const all = k.getContext('2d')!;
    if (series) {
      const [m, l] = [sheet(W / 2), sheet(W / 2)];
      paintSeries(series.id, at, seedOf(id, skin), [paint, m, l]);
      all.drawImage(m.canvas, 0, H);
      all.drawImage(l.canvas, W / 2, H);
    } else {
      const [, art, colors] = own;
      PAINTERS[art]({ ...at, c: paint, p: colors, r: new Rng(seedOf(id, skin)) });
      all.drawImage(matterOf(paint.canvas, W / 2, H / 2, colors, MATTER[art]), 0, H);
    }
    all.drawImage(paint.canvas, 0, 0);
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
  const flat = own && ['topo', 'comic', 'graffiti'].includes(own[1]);
  return {
    tex,
    box: new THREE.Vector4(q.f0, q.y0, 1 / w, 1 / h),
    coat: flat ? 0.35 : 1,
    life: series?.life ?? 'none',
    glow: series?.glow ?? '#000000',
  };
}
