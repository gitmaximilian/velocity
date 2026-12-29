import type { BonusId } from '../core/types';
import type { GunSkin } from './GunSkins';

/** Paintings of the bonus series, same rules as for every other gun. */
export const BONUS_PAINTS: Record<BonusId, GunSkin[]> = {
  flurry: [
    ['Hot Lap', 'redline', ['#15181c', '#d8f21c', '#f4f5f6']],
    ['Wasp Nest', 'tiger', ['#f2b90f', '#d8960a', '#ffe48a', '#17130a']],
    ['Pit Wall', 'graffiti', ['#14161d', '#d8f21c', '#ff3d7f', '#2fd8ff', '#ff8a1e', '#7a4bff']],
    ['Ticker', 'print', ['#d8f21c', '#101216', '#f2f3f1']],
    ['Afterburn', 'flames', ['#14161c', '#1f4fd8', '#38b6ff', '#e8fbff']],
  ],
  lumen: [
    ['Glow Bay', 'nebula', ['#04101c', '#0f3a5a', '#1fc8a8', '#8affdc', '#f2fffb']],
    ['Logic Gate', 'circuit', ['#10141a', '#25d9a8', '#4dffc8', '#dfe7ea']],
    ['Night Garden', 'blossom', ['#10233a', '#1c4a6a', '#14141c', '#7affd8', '#f2fffb', '#ffd45e']],
    ['Prism', 'fade', ['#25d9a8', '#2f8fff', '#8a4bff', '#ff5ab8']],
    ['Thaw', 'patina', ['#0c3a34', '#1f9f86', '#9ff5de', '#f2fffb', '#2bc7a4']],
  ],
  quill: [
    ['Ink Spill', 'wave', ['#f4f1e8', '#1a1c2c', '#4a5078', '#0c0d16', '#ff2442']],
    ['Signature', 'ornament', ['#7a0f22', '#b81a34', '#ffd9a0', '#2a060c', '#14060a']],
    ['Crane', 'koi', ['#dfe8ec', '#b9c9d2', '#ff2442', '#ffffff']],
    ['Red Thread', 'web', ['#14161a', '#ff2442']],
    ['Field Notes', 'topo', ['#e9e4d6', '#c23a2e', '#8a8474']],
  ],
};
