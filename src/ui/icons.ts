import type { LethalId, PickPerk, StreakId, TacticalId, WeaponId } from '../core/types';
import type { PerkId } from '../sim/Actor';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { h, svg } from './dom';

/**
 * One set on a 24 grid: 1.75 strokes, mitred corners, diagonals at 45 or 60 degrees.
 * Class `f` marks the few solid parts.
 */
const EQUIPMENT: Record<LethalId | TacticalId, string> = {
  frag: '<path d="M8.5 9.5h7l3 4v3.5l-3 4h-7l-3-4v-3.5zM9.5 9.5v-3h5v3M14.5 5h4l1.5 4M6 15.25h12"/>',
  sticky:
    '<path d="M7 9.5h10v8H7zM12 9.5V6M4 6.5l3 3M20 6.5l-3 3M4 20.5l3-3M20 20.5l-3-3"/><path class="f" d="M10 12h4v3h-4zM10.5 3h3v3h-3z"/>',
  fire: '<path d="M7.500 22v-8l2.500-3V8h4v3l2.500 3v8zM7.500 17h9"/><path class="f" d="M13 0l2.500 3.500L12 7 9 4z"/>',
  flash: '<path d="M8.500 11h7v10h-7zM8.500 14h7M12 11V8M12 1v3.500M5.500 3.500L8 6M18.500 3.500L16 6M3 9.500h3M21 9.500h-3"/>',
  smoke: '<path d="M8.500 13h7v8.500h-7zM8.500 16h7M12 13v-2.500M4 9.500h4.500M6 6h6M11 9.500h9M14.500 6H18M9 2.500h6"/>',
  stim: '<path d="M14 3l7 7M17.500 6.500L15 9M9 8l7 7-6 6-7-7zM12 11L9 14M9 8l3-3M16 15l3-3M5.500 18.500L2 22"/>',
};
const PERK: Record<PickPerk, string> = {
  run: '<path d="M4 5l6 7-6 7M10.500 5l6 7-6 7M17 5l5 7-5 7"/>',
  hands: '<path d="M8 13V5.500h3V12M11 11V3h3v9M14 11V5h3v8M17 9h3v7l-3.500 5.500H9.500L4 14l2-2 2 2"/>',
  scavenger: '<path d="M4 11h16v10H4zM4 15h5v2.500h6V15h5M12 1.500V9M8.500 5.500L12 9l3.500-3.500"/>',
  ghost: '<path d="M2 12l5-5.500h10l5 5.500-5 5.500H7zM4 21L20 3"/><path class="f" d="M12 9l3 3-3 3-3-3z"/>',
  padding: '<path d="M12 2.500l8 3v7L12 21.500 4 12.500v-7zM8 8l4 1.500L16 8M8 12l4 1.500 4-1.500"/>',
  tracker: '<path d="M12 2v5M12 17v5M2 12h5M17 12h5M5.500 5.500h13v13h-13z"/><path class="f" d="M12 9l3 3-3 3-3-3z"/>',
};
const STREAK: Record<StreakId, string> = {
  radar:
    '<path d="M12 21a9 9 0 1 1 9-9M12 16.500a4.500 4.500 0 1 1 4.500-4.500M12 12l8.500 8.500"/><path class="f" d="M17.500 3.500h3v3h-3z"/>',
  jammer:
    '<path d="M12 11v10.500M7.500 21.500h9M7.500 13.500a6 6 0 0 1 0-8M16.500 13.500a6 6 0 0 0 0-8M4 16.500a10.500 10.500 0 0 1 0-14M20 16.500a10.500 10.500 0 0 0 0-14"/><path class="f" d="M10 7.500h4v4h-4z"/>',
  resupply:
    '<path d="M7 14h10v7.500H7zM7 17.500h10M2.500 9.500a9.500 7.500 0 0 1 19 0zM2.500 9.500L7 14M21.500 9.500L17 14M9 9.500l1 4.500M15 9.500l-1 4.500"/>',
  sentry: '<path d="M4 5h9v7H4zM13 7h9M13 10h9M8.500 12v4M3 21.500l5.500-5.500 5.500 5.500M8.500 16v5.500"/>',
  airstrike:
    '<path d="M4 4l6 6M10 10v-4M10 10H6M13 2.500l6 6M19 8.500v-4M19 8.500h-4M3 21.500h18M6.500 21.500l2-5M12 21.500V14M17.500 21.500l-2-5"/>',
  wingman:
    '<path d="M9 9.500h6v5H9zM9 9.500L5.500 6M15 9.500L18.500 6M9 14.500L5.500 18M15 14.500l3.500 3.500M2 6h7M15 6h7M2 18h7M15 18h7"/>',
  overdrive: '<path d="M13.500 2L5 13.500h6L9.500 22 19 10h-6.500z"/>',
  gunship:
    '<path d="M12 2l1.500 3v4.500L22 13v2.500l-8.500-1.500v4.500l3 2V22L12 21l-4.500 1v-1.500l3-2V14L2 15.500V13l8.500-3.500V5zM6 11.500V8.500M18 11.500V8.500"/>',
};
/** Everything besides guns that can take someone out. */
const CAUSE: Record<string, string> = {
  ...EQUIPMENT,
  sentry: STREAK.sentry,
  airstrike: STREAK.airstrike,
  wingman: STREAK.wingman,
  gunship: STREAK.gunship,
  grenade: EQUIPMENT.frag,
  melee:
    '<path d="M21.500 2.500l-10 14-4-4zM11.500 16.500l1.800-1.800M7.500 12.500l-1.800 1.800M8.800 15.200L3.500 20.500l1.500 1.500 5.300-5.300"/>',
  train:
    '<path d="M6 3h12v14H6zM6 11h12M12 3v8M8 17l-3 4.500M16 17l3 4.500M6.500 19.500h11"/><path class="f" d="M8 13h2v2H8zM14 13h2v2h-2z"/>',
  zombie:
    '<path d="M4 10l3.500-7h9L20 10v5l-3 1.500V21H7v-4.500L4 15zM10.500 21v-3M13.500 21v-3"/><path class="f" d="M7.500 9.500h3.500v3.500H7.500zM13 9.500h3.500v3.500H13z"/>',
  blast: '<path d="M12 1.500l2.500 6 6-3-2.500 6 4.500 2.500-5 2 1 6-5-3-4.500 3.500v-6l-6.500-2 5-3-2.500-6 5.500 2.500z"/>',
  fall: '<path d="M12 2v13M6.500 9.500L12 15l5.500-5.500M3 21h18M6 21l1.500-3M18 21l-1.500-3"/>',
};
/** Perks of the night shift that no class can bring along. */
const NIGHT = {
  plates: '<path d="M4 3.500h7v17L4 15.500zM20 3.500h-7v17l7-5zM4 9.500h7M13 9.500h7"/>',
  tempo: '<path d="M1.500 12.500H7l3-8.500 4.500 16 3-7.500h5"/>',
  double: '<path d="M3 7.500l7 9M10 7.500l-7 9M13.500 8.500l1.500-2h4.500l1.500 2v2l-7.500 6.500H21"/>',
  instakill:
    '<path d="M12 1.500v6M12 16.500v6M1.500 12h6M16.500 12h6M12 5.500l6.500 6.500-6.500 6.500L5.500 12z"/><path class="f" d="M12 10l2 2-2 2-2-2z"/>',
};
const SIGN = {
  pulse:
    '<circle cx="12" cy="12" r="2.4"/><path d="M7.400 7.400a6.500 6.500 0 0 0 0 9.200M16.600 7.400a6.500 6.500 0 0 1 0 9.200M4.200 4.200a11 11 0 0 0 0 15.600M19.800 4.200a11 11 0 0 1 0 15.600"/>',
  evade: '<path d="M3 12h13M10.500 6.500L16 12l-5.500 5.500M20.500 4.500v15"/>',
  head: '<path d="M12 1.500v5M12 17.500v5M1.500 12h5M17.500 12h5M8 8h8v8H8z"/>',
  wall: '<path d="M3 5h12v14H3zM3 9.700h12M3 14.300h12M9 5v4.700M6 9.700v4.600M12 9.700v4.600M9 14.300V19M17 12h5"/>',
  edit: '<path d="M4 20l1-4.500L16 4.500 19.500 8l-11 11zM13.500 7l3.500 3.500"/>',
  fire: '<path d="M12 1v6M12 17v6M1 12h6M17 12h6"/><path class="f" d="M12 9.500l2.500 2.500-2.500 2.500L9.500 12z"/>',
  ads: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 8.500v7M8.500 12h7"/>',
  jump: '<path d="M12 21V5M5 12l7-7 7 7"/>',
  slide: '<path d="M4 7l7 9h10M15.500 10.500L21 16l-5.500 5.500"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2-5M17.500 2.500v5h-5"/>',
  swap: '<path d="M3 8h16l-4.500-4.500M21 16H5l4.500 4.500"/>',
  use: '<path d="M8 13V5.500h3V12M11 11.500h6l3 2v3.500l-3 4.500H9.500L4 14l2-2 2 2"/>',
  mouse: '<path d="M8 2.500h8l3 3.500v11l-3 4.500H8L5 17V6zM5 10h14M12 2.500V10"/><path class="f" d="M8 2.500h4V10H5V6z"/>',
  pause: '<path d="M8 4.500v15M16 4.500v15"/>',
};
export type SignId = keyof typeof SIGN;

const draw = (inner: string, cls = ''): SVGSVGElement => svg('0 0 24 24', inner, `ic ${cls}`.trim());
export const equipmentIcon = (id: LethalId | TacticalId): SVGSVGElement => draw(EQUIPMENT[id]);
export const perkIcon = (id: PickPerk): SVGSVGElement => draw(PERK[id]);
export const streakIcon = (id: StreakId): SVGSVGElement => draw(STREAK[id]);
export const nightIcon = (id: PerkId | 'double' | 'instakill'): SVGSVGElement =>
  draw(id in NIGHT ? NIGHT[id as 'plates'] : PERK[id as PickPerk]);
export const sign = (id: SignId): SVGSVGElement => draw(SIGN[id]);

export const isGun = (id: string): id is WeaponId => id in WEAPON_DEFS;
/** "HA-4 Argon" is Argon everywhere in the interface. */
export const gunName = (id: WeaponId): string => WEAPON_DEFS[id].name.split(' ')[1];
/** Full address: inside a style variable a relative one would start at the style sheet. */
const gunUrl = (id: string): string => new URL(`guns/${id}.webp`, document.baseURI).href;
/** Silhouette in the colour of the text. */
const gunShape = (id: WeaponId): HTMLElement => h('i', { class: 'gunshape', style: `--gun:url("${gunUrl(id)}")` });
export function setGunShape(e: HTMLElement, id: WeaponId | null): void {
  e.style.setProperty('--gun', id ? `url("${gunUrl(id)}")` : 'none');
}
export const knifePicture = (kind: number, skin: number): HTMLImageElement => gunPicture(`knife${kind}-${skin}`);
export function gunPicture(id: WeaponId | `knife${number}-${number}`, skin = 0): HTMLImageElement {
  const e = h('img', {
    class: skin ? 'gunpic skinned' : 'gunpic',
    src: gunUrl(skin ? `${id}-${skin}` : id),
    alt: '',
    width: 640,
    height: 240,
    draggable: 'false',
  });
  e.addEventListener('error', () => (e.style.visibility = 'hidden'));
  return e;
}
/** Gun silhouette or cause symbol for the kill feed. */
export const causeMark = (w: string): Element => (isGun(w) ? gunShape(w) : draw(CAUSE[w] ?? CAUSE.blast));
