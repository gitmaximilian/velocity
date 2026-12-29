import type { WeaponId } from '../core/types';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import type { Recipe } from './Bank';
import { HOLLOW, type Sketch } from './Sketch';

export type UnitKind = 'sentry' | 'wingman' | 'gunship';
export type ShotId = WeaponId | UnitKind;
export type ReloadStage = 'start' | 'out' | 'in' | 'seat' | 'bolt';

interface Voice {
  /** Snap of the bullet: level, hertz, length. */
  snap: [level: number, hz: number, sec: number];
  /** Pressure of the muzzle: level, length. */
  wave: [level: number, sec: number];
  /** The voice itself: level, from and to in hertz, width, length. */
  body: [level: number, from: number, to: number, q: number, sec: number];
  thump: [level: number, from: number, to: number, sec: number];
  /** Metal behind the shot: level, hertz. */
  action: [level: number, hz: number];
  /** Saturation, 1 clean .. 5 rough. */
  drive: number;
  /** Loudness in dB. */
  loud: number;
  /** How much of the place answers, 0..1.5. */
  tail: number;
}

const VOICES: Record<ShotId, Voice> = {
  // Rifles: dry and centred, dark and slow, hard and tight, crisp with a hollow stock
  argon: {
    snap: [0.8, 5600, 0.018],
    wave: [1.15, 0.001],
    body: [0.95, 2500, 560, 0.75, 0.12],
    thump: [1, 320, 74, 0.13],
    action: [0.16, 2700],
    drive: 2.8,
    loud: -13,
    tail: 0.85,
  },
  karst: {
    snap: [0.55, 3700, 0.026],
    wave: [1.55, 0.0021],
    body: [1.1, 1250, 260, 0.55, 0.2],
    thump: [1.35, 220, 48, 0.2],
    action: [0.36, 880],
    drive: 3.9,
    loud: -12.2,
    tail: 1.05,
  },
  trident: {
    snap: [0.95, 6300, 0.014],
    wave: [1.15, 0.0008],
    body: [0.9, 3100, 850, 1, 0.09],
    thump: [0.85, 410, 100, 0.095],
    action: [0.1, 3300],
    drive: 3,
    loud: -13.4,
    tail: 0.7,
  },
  hush: {
    snap: [0.5, 3000, 0.012],
    wave: [0.7, 0.0012],
    body: [1, 1500, 420, 0.7, 0.115],
    thump: [1.1, 210, 62, 0.1],
    action: [0.2, 1250],
    drive: 1.6,
    loud: -13.4,
    tail: 0.4,
  },
  // Submachine guns: dry nine, round slow one, heavy one, tiny ripper
  dart: {
    snap: [0.45, 5600, 0.011],
    wave: [0.7, 0.0007],
    body: [1, 2900, 980, 0.95, 0.075],
    thump: [0.65, 400, 128, 0.07],
    action: [0.26, 3100],
    drive: 2.3,
    loud: -14.6,
    tail: 0.45,
  },
  thud: {
    snap: [0.08, 3000, 0.012],
    wave: [1, 0.0019],
    body: [1, 1150, 380, 0.8, 0.13],
    thump: [1.25, 245, 70, 0.13],
    action: [0.18, 1300],
    drive: 1.8,
    loud: -14,
    tail: 0.5,
  },
  reel: {
    snap: [0.75, 6700, 0.012],
    wave: [0.7, 0.0008],
    body: [0.95, 3000, 1150, 1.1, 0.082],
    thump: [0.75, 350, 104, 0.085],
    action: [0.14, 1700],
    drive: 2.4,
    loud: -14.2,
    tail: 0.5,
  },
  zip: {
    snap: [0.4, 6900, 0.009],
    wave: [0.6, 0.0006],
    body: [0.95, 3500, 1400, 1, 0.056],
    thump: [0.55, 430, 150, 0.052],
    action: [0.42, 1900],
    drive: 2.8,
    loud: -14.8,
    tail: 0.4,
  },
  // Shotguns: a wide wall of air
  gavel: {
    snap: [0.25, 3000, 0.03],
    wave: [1.7, 0.0034],
    body: [1.3, 1050, 170, 0.45, 0.3],
    thump: [1.4, 175, 36, 0.3],
    action: [0.05, 900],
    drive: 4,
    loud: -9.6,
    tail: 1.2,
  },
  racket: {
    snap: [0.25, 3400, 0.022],
    wave: [1.5, 0.0027],
    body: [1.2, 1350, 260, 0.5, 0.2],
    thump: [1.2, 210, 50, 0.2],
    action: [0.24, 1050],
    drive: 4,
    loud: -10.8,
    tail: 0.95,
  },
  stump: {
    snap: [0.5, 4300, 0.03],
    wave: [1.8, 0.0024],
    body: [1.4, 1900, 260, 0.4, 0.24],
    thump: [1.1, 255, 48, 0.2],
    action: [0.03, 1500],
    drive: 5,
    loud: -10,
    tail: 1.1,
  },
  // Machine guns: long body, loose parts
  bison: {
    snap: [0.45, 4100, 0.024],
    wave: [1.3, 0.0016],
    body: [1, 1700, 390, 0.6, 0.16],
    thump: [1.2, 260, 60, 0.17],
    action: [0.32, 980],
    drive: 3.8,
    loud: -12.2,
    tail: 0.95,
  },
  torrent: {
    snap: [0.7, 5400, 0.019],
    wave: [1.1, 0.0011],
    body: [1, 2500, 650, 0.7, 0.12],
    thump: [1, 310, 84, 0.12],
    action: [0.38, 1600],
    drive: 3.4,
    loud: -12.6,
    tail: 0.85,
  },
  // Marksman rifles: hard snap, room to ring
  meridian: {
    snap: [1.1, 4500, 0.034],
    wave: [1.5, 0.002],
    body: [1, 1700, 330, 0.55, 0.23],
    thump: [1.2, 240, 50, 0.24],
    action: [0.16, 1500],
    drive: 3.2,
    loud: -11.2,
    tail: 1.15,
  },
  tally: {
    snap: [1.2, 6200, 0.026],
    wave: [1.1, 0.0013],
    body: [0.85, 2600, 600, 0.7, 0.17],
    thump: [0.9, 320, 76, 0.16],
    action: [0.17, 2400],
    drive: 2.6,
    loud: -11.8,
    tail: 1,
  },
  // Snipers: cannon, and whip
  monarch: {
    snap: [1.1, 3300, 0.05],
    wave: [2, 0.0042],
    body: [1.3, 900, 130, 0.45, 0.42],
    thump: [1.7, 145, 27, 0.45],
    action: [0, 1000],
    drive: 4.4,
    loud: -8.8,
    tail: 1.5,
  },
  sparrow: {
    snap: [1.6, 5600, 0.046],
    wave: [1.5, 0.0022],
    body: [1, 1900, 300, 0.55, 0.3],
    thump: [1.2, 215, 42, 0.3],
    action: [0, 1000],
    drive: 3.4,
    loud: -9.6,
    tail: 1.35,
  },
  // Sidearms: small nine, big revolver, buzz, tight burst
  pip: {
    snap: [0.45, 5000, 0.013],
    wave: [0.85, 0.0009],
    body: [1, 2350, 740, 0.85, 0.095],
    thump: [0.75, 370, 112, 0.09],
    action: [0.24, 3400],
    drive: 2.1,
    loud: -14,
    tail: 0.5,
  },
  nightjar: {
    snap: [0.35, 3400, 0.013],
    wave: [0.8, 0.0009],
    body: [1, 2200, 700, 0.8, 0.1],
    thump: [0.7, 300, 84, 0.09],
    action: [0.26, 3000],
    drive: 2,
    loud: -13,
    tail: 0.5,
  },
  baron: {
    snap: [0.7, 3600, 0.03],
    wave: [1.8, 0.0028],
    body: [1.2, 1350, 250, 0.5, 0.26],
    thump: [1.4, 205, 46, 0.24],
    action: [0, 1000],
    drive: 4.2,
    loud: -11.2,
    tail: 1.15,
  },
  stitch: {
    snap: [0.4, 6200, 0.01],
    wave: [0.55, 0.0006],
    body: [1, 3300, 1350, 1, 0.062],
    thump: [0.45, 460, 165, 0.055],
    action: [0.3, 3400],
    drive: 2.6,
    loud: -14.6,
    tail: 0.4,
  },
  trey: {
    snap: [0.6, 5600, 0.012],
    wave: [0.8, 0.0007],
    body: [0.9, 2800, 1000, 1.2, 0.075],
    thump: [0.65, 420, 135, 0.07],
    action: [0.22, 4100],
    drive: 2.8,
    loud: -14.2,
    tail: 0.45,
  },
  // Bonus series: a sewing machine gone wild, a glass bell that never stops, a dry whip
  flurry: {
    snap: [0.6, 5900, 0.01],
    wave: [0.95, 0.0008],
    body: [1, 2700, 820, 0.8, 0.07],
    thump: [0.85, 360, 112, 0.066],
    action: [0.5, 2500],
    drive: 3.2,
    loud: -14,
    tail: 0.5,
  },
  lumen: {
    snap: [0.22, 7600, 0.007],
    wave: [0.22, 0.0006],
    body: [0.42, 4600, 2300, 1.5, 0.05],
    thump: [0.4, 520, 230, 0.05],
    action: [0, 4000],
    drive: 1.3,
    loud: -15.6,
    tail: 0.35,
  },
  quill: {
    snap: [1.9, 6700, 0.036],
    wave: [1.6, 0.0017],
    body: [0.95, 2500, 420, 0.6, 0.24],
    thump: [1.15, 250, 50, 0.24],
    action: [0, 1000],
    drive: 3,
    loud: -9.6,
    tail: 1.2,
  },
  // The box: heavy water, a spark, a breath of ice, a spring, a chord. What makes them themselves is in OWN
  undertow: {
    snap: [0.08, 2200, 0.02],
    wave: [1.2, 0.003],
    body: [0.9, 900, 180, 0.7, 0.3],
    thump: [1.5, 190, 38, 0.34],
    action: [0, 900],
    drive: 1.7,
    loud: -11,
    tail: 1.1,
  },
  tramline: {
    snap: [0.7, 6200, 0.02],
    wave: [0.7, 0.0009],
    body: [0.7, 3600, 1400, 1.6, 0.16],
    thump: [0.7, 320, 90, 0.12],
    action: [0, 1400],
    drive: 2.6,
    loud: -12.6,
    tail: 0.7,
  },
  firstfrost: {
    snap: [0.12, 7000, 0.012],
    wave: [0.1, 0.0006],
    body: [0.45, 5200, 3600, 1.2, 0.13],
    thump: [0.16, 520, 420, 0.1],
    action: [0, 3000],
    drive: 1.1,
    loud: -19,
    tail: 0.35,
  },
  pinball: {
    snap: [0.3, 4200, 0.012],
    wave: [0.8, 0.0014],
    body: [0.6, 1900, 700, 1, 0.1],
    thump: [1, 280, 80, 0.14],
    action: [0, 2600],
    drive: 1.6,
    loud: -12.8,
    tail: 0.7,
  },
  encore: {
    snap: [0.25, 3600, 0.014],
    wave: [0.9, 0.0018],
    body: [0.5, 1500, 600, 0.9, 0.16],
    thump: [1, 174.6, 87.3, 0.26],
    action: [0, 1500],
    drive: 1.5,
    loud: -12.4,
    tail: 0.9,
  },
  // A string and air, no powder at all
  nocturne: {
    snap: [0.05, 2600, 0.01],
    wave: [0.2, 0.002],
    body: [0.3, 1500, 520, 0.8, 0.12],
    thump: [0.7, 210, 92, 0.12],
    action: [0, 900],
    drive: 1.1,
    loud: -16.5,
    tail: 0.3,
  },
  // Machines of the scorestreaks
  sentry: {
    snap: [0.5, 5000, 0.014],
    wave: [1, 0.001],
    body: [1, 2000, 750, 1.4, 0.09],
    thump: [0.9, 300, 105, 0.09],
    action: [0.4, 720],
    drive: 3.6,
    loud: -13.4,
    tail: 0.5,
  },
  wingman: {
    snap: [0.5, 6800, 0.01],
    wave: [0.5, 0.0005],
    body: [0.9, 3600, 1500, 1.6, 0.06],
    thump: [0.4, 480, 180, 0.05],
    action: [0.12, 5200],
    drive: 2.2,
    loud: -15,
    tail: 0.3,
  },
  gunship: {
    snap: [0.4, 2700, 0.03],
    wave: [1.8, 0.0036],
    body: [1.2, 1000, 180, 0.5, 0.26],
    thump: [1.5, 170, 38, 0.3],
    action: [0.1, 600],
    drive: 4.4,
    loud: -9.8,
    tail: 1.2,
  },
};
const UNIT_RPM: Record<UnitKind, number> = { sentry: 600, wingman: 700, gunship: 240 };
const isUnit = (id: ShotId): id is UnitKind => id in UNIT_RPM;
const rpmOf = (id: ShotId): number => (isUnit(id) ? UNIT_RPM[id] : WEAPON_DEFS[id].rpm);

/** What the guns of the box add to a shot: none of them sounds like powder. */
const OWN: Partial<Record<ShotId, (s: Sketch, j: number) => void>> = {
  undertow: (s, j) => {
    s.tone(0.01, 0.3, 120 * j, 410, 0.5, 0.03).noise(0.02, 0.3, 380, 1500, 0.5, { q: 2.2, attack: 0.08 });
  },
  tramline: (s, j) => {
    s.strike(0, 1240 * j, 0.24, 0.32).grains(0.005, 0.16, 16, 2600, 7600, 0.7, 0.006);
  },
  firstfrost: (s, j) => {
    s.tone(0, 0.13, 1760 * j, 1810, 0.16, 0.02)
      .tone(0, 0.13, 2637 * j, 2600, 0.1, 0.02)
      .grains(0, 0.12, 5, 5000, 9000, 0.35, 0.006);
  },
  pinball: (s, j) => {
    s.strike(0.01, 1480 * j, 0.24, 0.42)
      .tone(0, 0.09, 190, 640, 0.5)
      .strike(0.06, 2220 * j, 0.16, 0.2);
  },
  lumen: (s, j) => {
    s.tone(0, 0.06, 2350 * j, 1480 * j, 0.5, 0.001)
      .tone(0, 0.075, 1174 * j, 880 * j, 0.42, 0.001)
      .strike(0, 3520 * j, 0.05, 0.1, HOLLOW);
  },
  quill: (s, j) => {
    s.strike(0.004, 2650 * j, 0.2, 0.1);
  },
  nocturne: (s, j) => {
    s.strike(0, 147 * j, 0.22, 0.75, [1, 2.01, 3.02, 4.6])
      .strike(0.002, 588 * j, 0.05, 0.22, HOLLOW)
      .noise(0.012, 0.15, 700, 3600, 0.3, { q: 1.4, attack: 0.05 });
  },
  encore: (s, j) => {
    for (const [i, hz] of [349.2, 440, 523.3, 698.5].entries()) s.tone(i * 0.004, 0.3, hz * j, hz * j * 0.99, 0.26 - i * 0.04, 0.004);
  },
};

const SHOT_IDS = Object.keys(VOICES) as ShotId[];
export const tailLevel = (id: ShotId): number => VOICES[id].tail;
export const tailSize = (id: ShotId): 'small' | 'mid' | 'big' => (VOICES[id].tail < 0.6 ? 'small' : VOICES[id].tail < 1.05 ? 'mid' : 'big');

/** Fast guns get short sounds: two shots may overlap, three may not. */
const span = (id: ShotId): number => {
  const v = VOICES[id];
  return Math.min(Math.max(v.body[4], v.thump[3]) * 1.15 + 0.03, 135 / rpmOf(id), 0.52);
};

function paintShot(s: Sketch, id: ShotId, quiet: boolean): void {
  const { snap, wave, body, thump, action, drive, loud } = VOICES[id];
  const j = s.rng.range(0.95, 1.05);
  if (quiet) {
    // A can swallows snap and pressure. What stays is a puff of gas and the metal
    s.noise(0, Math.min(0.09, body[4] * 0.8), body[1] * 0.62 * j, body[2] * 0.7, 0.8, { q: 0.8, attack: 0.002 });
    s.noise(0, 0.012, snap[1] * 0.75, snap[1] * 0.6, 0.16 + snap[0] * 0.12, { q: 1.2 });
    s.tone(0, Math.min(0.08, thump[3]), thump[1] * 0.75 * j, thump[2], 0.55 * thump[0]);
    s.drive(1.3);
  } else {
    s.wave(0, wave[1] * j, wave[0]);
    s.noise(0, snap[2], snap[1] * j, snap[1] * 0.7, snap[0], { type: 'high', attack: 0.0002 });
    s.noise(0.0004, body[4], body[1] * j, body[2] * j, body[0], { q: body[3] });
    s.noise(0.002, body[4] * 0.55, body[1] * 1.9 * j, body[1] * 0.7, body[0] * 0.35, { q: 0.6 });
    s.tone(0, thump[3], thump[1] * j, thump[2], thump[0]);
    s.drive(drive);
  }
  OWN[id]?.(s, j);
  if (action[0]) {
    const beat = 60 / rpmOf(id);
    const g = action[0] * (quiet ? 1.5 : 1);
    const back = Math.min(0.05, beat * 0.3);
    s.strike(back, action[1], 0.03, g * 0.45).noise(back, 0.012, action[1] * 1.6, action[1], g * 0.6, { q: 1.5 });
    const shut = Math.min(0.09, beat * 0.72);
    s.strike(shut, action[1] * 0.82, 0.035, g * 0.6).noise(shut, 0.014, action[1] * 1.3, action[1] * 0.8, g * 0.7, { q: 1.5 });
  }
  s.loud(quiet ? loud - 1.5 : loud);
}

/** What the place gives back: walls close by inside, late slaps from far houses outside. */
function paintTail(s: Sketch, big: number, indoor: boolean, ch: number): void {
  const hz = 1900 - big * 420;
  if (indoor) {
    for (const t of [0.011, 0.019, 0.031, 0.047, 0.068]) s.noise(t + ch * 0.003, 0.09, hz * 1.5, hz * 0.7, 0.55 - t * 4, { q: 0.5 });
    s.noise(0.03, 0.5 + big * 0.22, hz, 260, 0.5, { q: 0.4, attack: 0.02 });
    s.noise(0.02, 0.5 + big * 0.2, 260, 90, 0.4, { type: 'low', attack: 0.02 });
  } else {
    s.noise(0.02, 0.35, hz, 420, 0.3, { q: 0.5, attack: 0.015 });
    for (const [t, g] of [
      [0.12 + ch * 0.021, 0.55],
      [0.27 - ch * 0.03, 0.34],
      [0.47 + ch * 0.045, 0.2],
    ])
      s.noise(t, 0.26 + big * 0.06, hz * (1.1 - t), 330, g * (0.6 + big * 0.25), { q: 0.5, attack: 0.018 });
    s.noise(0.04, 0.8 + big * 0.42, 420, 80, 0.42, { type: 'low', attack: 0.05 });
  }
  s.loud(-20);
}

// ---- hands on metal --------------------------------------------------------

/** How a gun is loaded. */
export type Action =
  'box' | 'slide' | 'belt' | 'tube' | 'cylinder' | 'hinge' | 'turnbolt' | 'cell' | 'orb' | 'spool' | 'flask' | 'plunger' | 'tape';
const ACTIONS: Partial<Record<WeaponId, Action>> = {
  bison: 'belt',
  torrent: 'belt',
  gavel: 'tube',
  baron: 'cylinder',
  stump: 'hinge',
  monarch: 'turnbolt',
  sparrow: 'turnbolt',
  quill: 'turnbolt',
  lumen: 'cell',
  pip: 'slide',
  nightjar: 'slide',
  stitch: 'slide',
  trey: 'slide',
  undertow: 'orb',
  tramline: 'spool',
  firstfrost: 'flask',
  pinball: 'plunger',
  encore: 'tape',
};
export const actionOf = (id: WeaponId | undefined): Action => (id && ACTIONS[id]) || 'box';

/** The three makers sound different in the hand: Halden dry and light, Orsa clanks, Nox thuds softly. */
export type Maker = 'halden' | 'orsa' | 'nox';
const FEEL: Record<Maker, [pitch: number, length: number, body: number]> = {
  halden: [1.14, 0.8, 0.8],
  orsa: [0.84, 1.75, 1.15],
  nox: [0.66, 0.6, 1.3],
};
const MAKER: Record<string, Maker> = { H: 'halden', O: 'orsa', N: 'nox' };
/** The first letter of the model number names the maker. */
export const makerOf = (id: WeaponId | undefined): Maker => (id && MAKER[WEAPON_DEFS[id].name[0]]) || 'halden';
let feel = FEEL.halden;

const clack = (s: Sketch, at: number, f: number, g: number, len = 0.05) => {
  const hz = f * feel[0];
  const dur = len * feel[1];
  return s
    .strike(at, hz, dur, g * 0.4)
    .noise(at, 0.014, hz * 1.9, hz * 1.1, g * 0.8, { q: 1.2, attack: 0.0003 })
    .tone(at, 0.035, 210 * feel[0], 95 * feel[0], g * 0.4 * feel[2]);
};
const scrape = (s: Sketch, at: number, dur: number, f0: number, f1: number, g: number) =>
  s.noise(at, dur * 1.6, f0 * feel[0], f1 * feel[0], g * 0.5, { q: 1.6, attack: dur * 0.35 });
const cloth = (s: Sketch, at: number, dur: number, g: number) => s.noise(at, dur * 1.8, 900, 520, g * 0.5, { q: 0.6, attack: dur * 0.4 });

const HANDS: Record<Action, Record<Exclude<ReloadStage, 'start'>, (s: Sketch) => void>> = {
  box: {
    out: (s) => {
      clack(s, 0, 2300, 0.7);
      scrape(s, 0.025, 0.08, 1500, 900, 0.6);
      clack(s, 0.1, 1500, 0.3);
    },
    in: (s) => {
      clack(s, 0, 1300, 0.35);
      scrape(s, 0.01, 0.07, 900, 1700, 0.7);
    },
    seat: (s) => {
      clack(s, 0, 980, 1, 0.07);
      clack(s, 0.022, 2500, 0.45);
      s.tone(0, 0.06, 190, 80, 0.7);
    },
    bolt: (s) => {
      clack(s, 0, 1900, 0.5);
      scrape(s, 0.01, 0.07, 1800, 1100, 0.6);
      clack(s, 0.11, 1250, 1, 0.08);
      s.tone(0.11, 0.05, 230, 100, 0.5);
    },
  },
  slide: {
    out: (s) => {
      clack(s, 0, 3300, 0.7, 0.03);
      scrape(s, 0.012, 0.05, 2300, 1500, 0.5);
    },
    in: (s) => {
      clack(s, 0, 2300, 0.4, 0.03);
      scrape(s, 0.005, 0.045, 1600, 2700, 0.6);
    },
    seat: (s) => {
      clack(s, 0, 1700, 1, 0.045);
      s.tone(0, 0.035, 260, 130, 0.45);
    },
    bolt: (s) => {
      scrape(s, 0, 0.04, 2700, 1900, 0.5);
      clack(s, 0.06, 2450, 1, 0.055);
      clack(s, 0.074, 3600, 0.35, 0.03);
    },
  },
  belt: {
    out: (s) => {
      clack(s, 0, 820, 0.9, 0.09);
      scrape(s, 0.05, 0.12, 800, 480, 0.7);
      clack(s, 0.2, 560, 0.7, 0.1);
    },
    in: (s) => {
      clack(s, 0, 620, 0.8, 0.1);
      s.grains(0.06, 0.26, 16, 2300, 5200, 0.75, 0.014);
    },
    seat: (s) => {
      clack(s, 0, 720, 1, 0.12);
      clack(s, 0.03, 1700, 0.5);
      s.tone(0, 0.09, 150, 58, 0.9);
    },
    bolt: (s) => {
      clack(s, 0, 1300, 0.6);
      scrape(s, 0.02, 0.13, 1300, 800, 0.8);
      clack(s, 0.19, 860, 1, 0.1);
      s.tone(0.19, 0.07, 190, 80, 0.7);
    },
  },
  tube: {
    out: (s) => {
      cloth(s, 0, 0.08, 0.5);
      clack(s, 0.07, 1900, 0.5, 0.03);
    },
    in: (s) => {
      scrape(s, 0, 0.06, 1100, 1900, 0.7);
      clack(s, 0.07, 1500, 0.8, 0.035);
      scrape(s, 0.2, 0.06, 1100, 1900, 0.6);
      clack(s, 0.27, 1560, 0.75, 0.035);
    },
    seat: (s) => {
      scrape(s, 0, 0.05, 1200, 2000, 0.7);
      clack(s, 0.06, 1400, 1, 0.04);
      s.tone(0.06, 0.05, 230, 110, 0.4);
    },
    bolt: (s) => pump(s),
  },
  cylinder: {
    out: (s) => {
      clack(s, 0, 2700, 0.6, 0.03);
      clack(s, 0.05, 1500, 0.5);
      s.grains(0.13, 0.17, 9, 3600, 7200, 0.6, 0.035);
    },
    in: (s) => {
      scrape(s, 0, 0.05, 1500, 2300, 0.5);
      s.grains(0.03, 0.05, 6, 1900, 3400, 0.8);
      clack(s, 0.09, 1900, 0.6, 0.03);
    },
    seat: (s) => {
      clack(s, 0, 1450, 1, 0.09);
      s.tone(0, 0.05, 250, 110, 0.5);
    },
    bolt: (s) => {
      for (let i = 0; i < 6; i++) clack(s, i * i * 0.0042 + i * 0.016, 3300, 0.55 - i * 0.05, 0.014);
      clack(s, 0.24, 2100, 0.9, 0.04);
    },
  },
  hinge: {
    out: (s) => {
      clack(s, 0, 1150, 0.8, 0.07);
      scrape(s, 0.03, 0.09, 700, 480, 0.5);
      clack(s, 0.14, 700, 0.8, 0.09);
      s.grains(0.19, 0.09, 4, 2100, 3600, 0.6, 0.04);
    },
    in: (s) => {
      scrape(s, 0, 0.04, 800, 1300, 0.5);
      clack(s, 0.045, 640, 0.8, 0.04);
      clack(s, 0.17, 680, 0.75, 0.04);
    },
    seat: (s) => {
      clack(s, 0, 900, 1, 0.14);
      clack(s, 0.012, 2300, 0.6);
      s.tone(0, 0.08, 170, 66, 0.9);
    },
    bolt: (s) => {
      clack(s, 0, 2100, 0.8, 0.03);
      clack(s, 0.1, 2250, 0.8, 0.03);
    },
  },
  turnbolt: {
    out: (s) => {
      clack(s, 0, 1700, 0.8, 0.06);
      scrape(s, 0.03, 0.1, 1100, 650, 0.6);
      clack(s, 0.13, 900, 0.4, 0.08);
    },
    in: (s) => {
      clack(s, 0, 900, 0.5, 0.06);
      scrape(s, 0.01, 0.09, 700, 1300, 0.7);
    },
    seat: (s) => {
      clack(s, 0, 760, 1, 0.1);
      clack(s, 0.028, 2100, 0.5);
      s.tone(0, 0.08, 165, 66, 0.8);
    },
    bolt: (s) => turn(s),
  },
  // A column of light: it dies away, the next one wakes up
  cell: {
    out: (s) => {
      clack(s, 0, 2500, 0.6, 0.04);
      s.tone(0.02, 0.2, 1320, 330, 0.35, 0.01);
    },
    in: (s) => {
      s.strike(0, 1980, 0.12, 0.35, HOLLOW);
      scrape(s, 0.01, 0.06, 1500, 2600, 0.5);
    },
    seat: (s) => {
      clack(s, 0, 1300, 1, 0.05);
      s.tone(0.02, 0.26, 440, 1760, 0.4, 0.05).tone(0.05, 0.22, 660, 2640, 0.18, 0.05);
    },
    bolt: (s) => {
      clack(s, 0, 2300, 0.7, 0.04);
      s.strike(0.05, 2640, 0.16, 0.22, HOLLOW);
    },
  },
  // Marbles that roll down into water
  orb: {
    out: (s) => {
      clack(s, 0, 1500, 0.6, 0.06);
      s.tone(0.03, 0.16, 420, 190, 0.35, 0.02);
    },
    in: (s) => {
      for (let i = 0; i < 3; i++)
        s.strike(i * 0.095, 1900 + i * 160, 0.05, 0.4, HOLLOW).tone(i * 0.095 + 0.03, 0.09, 260 + i * 60, 620 + i * 80, 0.45);
    },
    seat: (s) => {
      clack(s, 0, 1050, 1, 0.09);
      s.tone(0.02, 0.24, 130, 330, 0.5, 0.04);
    },
    bolt: (s) => void s.tone(0, 0.26, 200, 420, 0.4, 0.06).noise(0, 0.24, 500, 1300, 0.3, { q: 2, attack: 0.08 }),
  },
  // A spool of wire: ratchet, wood, hum
  spool: {
    out: (s) => {
      clack(s, 0, 1250, 0.7);
      for (let i = 0; i < 6; i++) clack(s, 0.05 + i * 0.026, 2500, 0.3, 0.012);
    },
    in: (s) => {
      s.strike(0, 420, 0.09, 0.7, HOLLOW);
      scrape(s, 0.02, 0.08, 1100, 2000, 0.6);
    },
    seat: (s) => {
      clack(s, 0, 900, 1, 0.08);
      s.grains(0.03, 0.14, 12, 3000, 7000, 0.7, 0.006);
    },
    bolt: (s) => void s.tone(0, 0.3, 100, 100, 0.5, 0.05).tone(0, 0.3, 200, 201, 0.25, 0.05).grains(0.08, 0.16, 8, 3500, 7500, 0.5, 0.005),
  },
  // A bottle of cold: thread, hiss, crackle
  flask: {
    out: (s) => {
      scrape(s, 0, 0.07, 1700, 2400, 0.6);
      scrape(s, 0.09, 0.07, 1700, 2500, 0.6);
      s.noise(0.14, 0.18, 6200, 3000, 0.7, { type: 'high', attack: 0.01 });
    },
    in: (s) => {
      s.strike(0, 1650, 0.14, 0.45, HOLLOW);
      scrape(s, 0.05, 0.08, 2300, 1700, 0.5);
    },
    seat: (s) => {
      scrape(s, 0, 0.05, 2500, 1700, 0.6);
      clack(s, 0.06, 1500, 0.8, 0.05);
      s.grains(0.09, 0.2, 14, 4200, 9000, 0.5, 0.008);
    },
    bolt: (s) => void s.tone(0, 0.28, 880, 1760, 0.22, 0.05).tone(0, 0.28, 1320, 2640, 0.14, 0.05),
  },
  // Steel balls down a lane, and the spring
  plunger: {
    out: (s) => {
      clack(s, 0, 2300, 0.6, 0.03);
      s.strike(0.05, 1500, 0.1, 0.3);
    },
    in: (s) => {
      for (let i = 0; i < 4; i++) s.strike(i * 0.062, 1750 + i * 190, 0.08, 0.36).noise(i * 0.062, 0.03, 2400, 1700, 0.3, { q: 2 });
    },
    seat: (s) => {
      clack(s, 0, 1600, 0.9, 0.05);
      s.tone(0.01, 0.1, 330, 180, 0.4);
    },
    bolt: (s) => {
      for (let i = 0; i < 5; i++) clack(s, i * 0.018, 2100 + i * 240, 0.3, 0.012);
      s.strike(0.15, 720, 0.18, 0.7).tone(0.15, 0.12, 240, 620, 0.4);
    },
  },
  // A tape goes into its machine
  tape: {
    out: (s) => {
      clack(s, 0, 1700, 0.8, 0.03);
      clack(s, 0.05, 900, 0.5, 0.05);
    },
    in: (s) => {
      s.strike(0, 760, 0.04, 0.5, HOLLOW);
      scrape(s, 0.01, 0.06, 1300, 1900, 0.5);
    },
    seat: (s) => {
      clack(s, 0, 1150, 1, 0.04);
      s.tone(0, 0.05, 210, 100, 0.6);
    },
    bolt: (s) => {
      clack(s, 0, 1900, 0.9, 0.03);
      s.tone(0.03, 0.26, 180, 440, 0.35, 0.05).noise(0.03, 0.26, 2600, 4200, 0.2, { q: 3, attack: 0.05 });
    },
  },
};
function pump(s: Sketch): void {
  scrape(s, 0, 0.07, 1500, 900, 0.8);
  clack(s, 0.07, 1050, 1, 0.07);
  scrape(s, 0.14, 0.06, 900, 1600, 0.7);
  clack(s, 0.21, 1300, 1, 0.07);
  s.tone(0.21, 0.06, 210, 85, 0.6);
}
function turn(s: Sketch): void {
  clack(s, 0, 2300, 0.6, 0.04);
  scrape(s, 0.05, 0.09, 1700, 1100, 0.7);
  clack(s, 0.15, 1100, 0.8, 0.07);
  scrape(s, 0.27, 0.08, 1100, 1900, 0.6);
  clack(s, 0.36, 1350, 0.9, 0.06);
  clack(s, 0.44, 1900, 0.8, 0.05);
}
/** Seconds from the shot to the hand that loads the next round, for guns that need one. */
export const CYCLE: Partial<Record<WeaponId, { key: string; at: number }>> = {
  gavel: { key: 'cycle.pump', at: 0.27 },
  monarch: { key: 'cycle.bolt', at: 0.42 },
  sparrow: { key: 'cycle.bolt', at: 0.3 },
  quill: { key: 'cycle.quick', at: 0.2 },
};

export function gunRecipes(): Record<string, Recipe> {
  const r: Record<string, Recipe> = {};
  for (const id of SHOT_IDS) {
    r[`shot.${id}`] = { sec: span(id), takes: 3, paint: (s) => paintShot(s, id, false) };
    if (!isUnit(id)) r[`quiet.${id}`] = { sec: Math.min(0.17, span(id)), takes: 2, paint: (s) => paintShot(s, id, true) };
  }
  (['small', 'mid', 'big'] as const).forEach((size, big) => {
    r[`tail.${size}.in`] = { sec: 0.62 + big * 0.22, stereo: true, paint: (s, ch) => paintTail(s, big, true, ch) };
    r[`tail.${size}.out`] = { sec: 0.95 + big * 0.36, stereo: true, paint: (s, ch) => paintTail(s, big, false, ch) };
  });
  // Charged rounds of the night shift: a short zap on top of the shot
  r['shot.tier'] = {
    sec: 0.2,
    paint: (s) => {
      s.tone(0, 0.17, 1900, 240, 0.4).tone(0, 0.12, 2860, 330, 0.2).noise(0, 0.1, 3400, 900, 0.2, { q: 3 });
      s.loud(-20);
    },
  };
  const kits = new Set((Object.keys(WEAPON_DEFS) as WeaponId[]).map((id) => `${actionOf(id)}.${makerOf(id)}`));
  for (const kit of [...kits, 'box.halden']) {
    const [a, maker] = kit.split('.') as [Action, Maker];
    for (const [stage, paint] of Object.entries(HANDS[a]))
      r[`reload.${kit}.${stage}`] = {
        sec: a === 'turnbolt' && stage === 'bolt' ? 0.55 : 0.36,
        takes: 1,
        paint: (s) => {
          feel = FEEL[maker];
          paint(s);
          feel = FEEL.halden;
          s.loud(-17);
        },
      };
  }
  r['reload.start'] = {
    sec: 0.24,
    paint: (s) => {
      cloth(s, 0, 0.09, 0.8);
      clack(s, 0.03, 2600, 0.12);
      s.loud(-22);
    },
  };
  r['cycle.pump'] = {
    sec: 0.32,
    paint: (s) => {
      pump(s);
      s.loud(-17);
    },
  };
  r['cycle.bolt'] = {
    sec: 0.55,
    paint: (s) => {
      turn(s);
      s.loud(-17);
    },
  };
  // Short way, slick rails
  r['cycle.quick'] = {
    sec: 0.42,
    paint: (s) => {
      clack(s, 0, 2900, 0.6, 0.03);
      scrape(s, 0.03, 0.07, 2100, 1400, 0.6);
      clack(s, 0.11, 1500, 0.8, 0.05);
      scrape(s, 0.18, 0.06, 1400, 2300, 0.55);
      clack(s, 0.25, 1700, 0.9, 0.05);
      clack(s, 0.31, 2500, 0.8, 0.04);
      s.loud(-17);
    },
  };
  r['dry'] = {
    sec: 0.09,
    paint: (s) => {
      clack(s, 0, 2900, 1, 0.03);
      clack(s, 0.016, 1900, 0.4, 0.03);
      s.loud(-20);
    },
  };
  r['aim.on'] = {
    sec: 0.13,
    paint: (s) => {
      cloth(s, 0, 0.05, 0.8);
      s.strike(0.055, 1900, 0.02, 0.08);
      s.loud(-24);
    },
  };
  r['aim.off'] = {
    sec: 0.12,
    paint: (s) => {
      s.noise(0, 0.09, 700, 420, 0.5, { q: 0.7, attack: 0.02 });
      s.loud(-25);
    },
  };
  r['swap'] = {
    sec: 0.3,
    takes: 2,
    paint: (s) => {
      cloth(s, 0, 0.09, 0.9);
      clack(s, 0.13, 1700, 0.6);
      s.strike(0.17, 620, 0.05, 0.12, HOLLOW);
      s.loud(-20);
    },
  };
  // Snap of a bullet going past, faster than its own sound
  r['whizz'] = {
    sec: 0.2,
    takes: 3,
    paint: (s) => {
      s.noise(0, 0.006, 5200, 4200, 0.9, { type: 'high', attack: 0.0002 });
      s.noise(0.004, 0.17, s.rng.range(4200, 5400), 1100, 0.5, { q: 4, attack: 0.012 });
      s.loud(-17);
    },
  };
  return r;
}
