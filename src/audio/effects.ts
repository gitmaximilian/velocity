import type { StreakId, Surface } from '../core/types';
import type { Recipe } from './Bank';
import { HOLLOW, type Sketch } from './Sketch';

type Recipes = Record<string, Recipe>;

// ---- signals ----------------------------------------------------------------
// One instrument for the whole interface: a struck bar, in the key of the music (F minor)

const F3 = 174.6;
const C4 = 261.6;
const F4 = 349.2;
const Gb4 = 370;
const Ab4 = 415.3;
const C5 = 523.3;
const Eb5 = 622.3;
const F5 = 698.5;
const Ab5 = 830.6;
const C6 = 1046.5;
const Eb6 = 1244.5;
const F6 = 1396.9;

const bar = (s: Sketch, at: number, hz: number, dur: number, g = 0.5): Sketch =>
  s
    .tone(at, dur, hz, hz, g, 0.003)
    .tone(at, dur * 0.55, hz * 2, hz * 2, g * 0.3, 0.002)
    .tone(at, dur * 0.25, hz * 3.01, hz * 3.01, g * 0.14, 0.001)
    .noise(at, 0.012, 2600, 2000, g * 0.16, { q: 1.5 });
const bars = (s: Sketch, at: number, hz: readonly number[], gap: number, dur: number, g = 0.45): Sketch => {
  hz.forEach((f, i) => bar(s, at + i * gap, f, i === hz.length - 1 ? dur * 1.3 : dur, g));
  return s;
};
/** Low, dark warning. Same bar, an octave down and with a rough edge. */
const warn = (s: Sketch, at: number, hz: number, dur: number, g = 0.6): Sketch =>
  s
    .tone(at, dur, hz, hz, g, 0.006)
    .tone(at, dur, hz * 1.012, hz * 1.012, g * 0.7, 0.006)
    .tone(at, dur * 0.7, hz * 2, hz * 2, g * 0.35, 0.004)
    .tone(at, dur * 0.5, hz * 3, hz * 3, g * 0.22, 0.004);
const sweep = (s: Sketch, at: number, dur: number, f0: number, f1: number, g: number): Sketch =>
  s.noise(at, dur, f0, f1, g, { q: 0.9, attack: dur * 0.6 });

const signal = (sec: number, loud: number, paint: (s: Sketch) => unknown): Recipe => ({
  sec,
  paint: (s) => {
    paint(s);
    s.loud(loud);
  },
});

const signals: Recipes = {
  // Feedback for hits: a dry tick, a bright ping, and for a kill a punch in the stomach. The note on top comes on its own,
  // because it climbs with every kill in a row and the punch must not
  'hit.body': {
    ...signal(0.08, -17, (s) =>
      s
        .noise(0, 0.02, 2300, 1500, 0.85, { q: 1.4, attack: 0.0002 })
        .noise(0, 0.045, 700, 380, 0.45, { q: 0.9, attack: 0.0004 })
        .tone(0, 0.045, 430, 210, 0.5, 0.0004)
    ),
    takes: 3,
  },
  'hit.head': {
    ...signal(0.24, -15.5, (s) =>
      s
        .noise(0, 0.018, 3400, 2300, 0.8, { q: 1.3, attack: 0.0002 })
        .tone(0, 0.06, 560, 260, 0.5, 0.0004)
        .strike(0.003, F6, 0.2, 0.42, [1, 1.5, 2.67])
    ),
    takes: 2,
  },
  'hit.kill': {
    ...signal(0.36, -13, (s) =>
      s
        .noise(0, 0.012, 3000, 2200, 0.7, { q: 1.2, attack: 0.0002 })
        .noise(0.002, 0.075, 1300, 300, 0.75, { q: 0.7 })
        .tone(0, 0.24, 172, 46, 1.15, 0.0008)
        .drive(1.6)
    ),
    takes: 3,
  },
  'hit.crown': {
    ...signal(0.5, -12, (s) =>
      s
        .noise(0, 0.01, 4600, 3400, 0.9, { q: 1.1, attack: 0.0002 })
        .noise(0.002, 0.1, 1700, 280, 0.8, { q: 0.65 })
        .tone(0, 0.32, 190, 41, 1.2, 0.0008)
        .drive(1.7)
        .strike(0.008, F6 * 1.5, 0.3, 0.26, [1, 1.5, 2.01])
    ),
    takes: 2,
  },
  'hit.note': signal(0.36, -20, (s) => bar(s, 0, F5, 0.3, 0.5)),
  // Something very big falls: a deep blow, rubble, then a wide chord
  'hit.giant': signal(2.2, -11, (s) => {
    s.noise(0, 0.03, 2600, 900, 1, { q: 0.8, attack: 0.0004 }).tone(0, 0.9, 120, 31, 1.4, 0.001).noise(0.02, 0.7, 520, 90, 0.8, { q: 0.6 });
    s.drive(1.6);
    bars(s, 0.16, [F4, C5, Ab5, C6], 0.07, 1.1, 0.3);
  }),
  // Air that lets go under the shoes, one step higher with every jump
  'move.hop': signal(0.26, -23, (s) => bar(sweep(s, 0, 0.12, 900, 2600, 0.35), 0.01, F5, 0.2, 0.3)),
  // The spring of a magazine that runs empty
  'mag.low': signal(0.09, -21, (s) => s.strike(0, 1480, 0.06, 0.5, [1, 1.83, 2.6]).noise(0, 0.012, 3800, 2600, 0.5, { q: 2 })),
  'hit.armor': signal(0.16, -17, (s) =>
    s.noise(0, 0.02, 1200, 900, 0.7, { q: 1.2, attack: 0.0003 }).strike(0, 760, 0.12, 0.4).tone(0, 0.05, 240, 130, 0.5)
  ),

  'ui.hover': signal(0.03, -34, (s) => s.noise(0, 0.018, 2400, 2100, 0.5, { q: 3 })),
  'ui.click': signal(0.1, -23, (s) => s.noise(0, 0.014, 1900, 1500, 0.5, { q: 1.6 }).tone(0, 0.07, F4, F4 * 0.94, 0.5)),
  'ui.back': signal(0.13, -24, (s) => s.tone(0, 0.1, C4, F3, 0.6).noise(0, 0.012, 1300, 900, 0.3, { q: 1.6 })),
  'ui.start': signal(1.05, -17, (s) =>
    bars(sweep(s, 0, 0.42, 320, 3800, 0.4), 0.24, [F4, C5, F5, Ab5], 0.05, 0.5, 0.36).tone(0.24, 0.45, 88, 43.6, 0.7)
  ),
  'ui.deny': signal(0.24, -21, (s) => warn(warn(s, 0, F3, 0.09), 0.09, F3 * 0.94, 0.12)),
  'ui.buy': signal(0.34, -20, (s) => bars(s, 0, [Ab5, C6], 0.06, 0.2)),
  'ui.tick': signal(0.12, -20, (s) => bar(s, 0, F5, 0.09)),
  'ui.go': signal(0.8, -15.5, (s) => {
    for (const f of [F4, C5, F5, C6]) bar(s, 0, f, 0.62, 0.32);
    s.tone(0, 0.3, 110, 43.6, 0.8);
    sweep(s, 0, 0.25, 900, 4200, 0.22);
  }),
  'ui.win': signal(1.9, -15.5, (s) => {
    bars(s, 0, [Ab4, C5, Eb5], 0.1, 0.4, 0.36);
    for (const f of [Ab4, C5, Eb5, Ab5, C6]) bar(s, 0.34, f, 1.35, 0.27);
    s.tone(0.34, 0.6, 104, 51.9, 0.8);
  }),
  'ui.lose': signal(1.6, -17, (s) => {
    bars(s, 0, [F5, Eb5, 554.4], 0.17, 0.4, 0.36);
    for (const f of [F3, C4, F4]) bar(s, 0.51, f, 0.95, 0.38);
    s.tone(0.51, 0.7, 87.3, 43.6, 0.6);
  }),
  'ui.level': signal(1, -17, (s) => bars(s, 0, [Eb5, Ab5, C6, Eb6], 0.07, 0.5, 0.36)),
  'ui.zone': signal(0.5, -18, (s) => bars(s, 0, [C5, F5], 0.09, 0.3)),
  'ui.zoneLost': signal(0.5, -18, (s) => bars(s, 0, [F4, C4], 0.11, 0.28, 0.55)),
  'ui.streak': signal(0.85, -16, (s) => {
    sweep(s, 0, 0.22, 700, 3600, 0.3);
    bars(s, 0.1, [F5, Ab5, C6], 0.06, 0.46, 0.38);
    s.tone(0.1, 0.22, 120, 58, 0.7);
  }),
  'ui.power': signal(0.75, -17, (s) => bars(s, 0, [C5, F5, C6, F6], 0.05, 0.36, 0.36)),
  'ui.ring': signal(0.4, -19, (s) => bars(s, 0, [Ab5, Eb6], 0.05, 0.24)),
  'ui.target': signal(0.17, -20, (s) => bar(s, 0, C6, 0.13)),
  'ui.round': signal(2, -16, (s) => {
    warn(s, 0, F3 / 2, 1.5, 0.6);
    warn(s, 0, C4 / 2, 1.5, 0.35);
    bar(s, 0.5, C6, 1.1, 0.16);
  }),
  'ui.chat': signal(0.16, -24, (s) => s.tone(0, 0.11, Ab5, Ab5, 0.4, 0.004)),
};

/** What each scorestreak sounds like, shared by both sides. */
const MARKS: Record<StreakId, (s: Sketch, at: number) => unknown> = {
  radar: (s, at) => bar(bar(s, at, C6, 0.5, 0.5), at + 0.26, C6, 0.35, 0.2),
  jammer: (s, at) => {
    for (let i = 0; i < 9; i++)
      s.noise(at + i * 0.042, 0.03, s.rng.range(700, 3400), 900, i % 3 === 1 ? 0.15 : 0.5, { q: 5, attack: 0.002 });
    s.tone(at, 0.4, 900, 160, 0.25);
  },
  resupply: (s, at) => {
    for (const f of [Ab4, C5, Eb5]) bar(s, at, f, 0.32, 0.3);
    for (const f of [C5, Eb5, Ab5]) bar(s, at + 0.17, f, 0.5, 0.3);
  },
  sentry: (s, at) => {
    s.tone(at, 0.34, 240, 520, 0.28, 0.08).noise(at, 0.3, 900, 1900, 0.3, { q: 3, attack: 0.08 });
    s.strike(at + 0.3, 900, 0.09, 0.5).tone(at + 0.3, 0.08, 190, 80, 0.7);
  },
  airstrike: (s, at) => {
    s.noise(at, 0.7, 260, 1500, 0.7, { q: 0.6, attack: 0.36 });
    s.tone(at, 0.75, 70, 150, 0.5, 0.3);
  },
  wingman: (s, at) => {
    for (let i = 0; i < 14; i++)
      s.tone(at + i * 0.034, 0.045, 190 + i * 11, 180 + i * 11, 0.4, 0.008).noise(at + i * 0.034, 0.03, 2200, 1700, 0.16, { q: 2 });
  },
  overdrive: (s, at) => sweep(s, at, 0.4, 500, 5200, 0.45).tone(at, 0.45, 175, 700, 0.35, 0.12),
  gunship: (s, at) => {
    warn(s, at, F3 / 2, 0.9, 0.55);
    for (let i = 0; i < 5; i++) s.noise(at + i * 0.13, 0.12, 200, 120, 0.7, { type: 'low', attack: 0.02 });
  },
};
const streaks: Recipes = {};
for (const [id, mark] of Object.entries(MARKS)) {
  streaks[`streak.${id}.ours`] = signal(1.35, -16, (s) => {
    bars(s, 0, [F4, C5, F5], 0.055, 0.26, 0.36).tone(0, 0.2, 110, 55, 0.6);
    mark(s, 0.26);
  });
  // The other side: two low, narrow steps before the same mark, so it is a warning at once
  streaks[`streak.${id}.theirs`] = signal(1.45, -16, (s) => {
    warn(s, 0, F4 / 2, 0.17, 0.8);
    warn(s, 0.15, Gb4 / 2, 0.24, 0.8);
    mark(s, 0.38);
    s.drive(1.6);
  });
}

// ---- ground and body ----------------------------------------------------------

/** Heel, what the ground does, and the toe a moment later. Every ground keeps something between 1 and 4 kHz to be found by. */
const GROUND: Record<Surface, (s: Sketch, at: number, g: number) => unknown> = {
  concrete: (s, at, g) => s.noise(at, 0.05, 1500, 700, 0.6 * g, { q: 0.8 }).noise(at + 0.008, 0.05, 3200, 2400, 0.22 * g, { q: 1 }),
  metal: (s, at, g) => s.strike(at, s.rng.range(330, 390), 0.13, 0.4 * g).noise(at, 0.03, 2300, 1500, 0.6 * g, { q: 1 }),
  wood: (s, at, g) => s.strike(at, s.rng.range(150, 185), 0.09, 0.8 * g, HOLLOW).noise(at, 0.035, 1100, 600, 0.55 * g, { q: 1.1 }),
  glass: (s, at, g) => s.strike(at, s.rng.range(1500, 1800), 0.06, 0.2 * g, HOLLOW).noise(at, 0.025, 3300, 2600, 0.5 * g, { q: 1.4 }),
  grass: (s, at, g) => s.noise(at, 0.1, 1700, 900, 0.4 * g, { q: 0.6, attack: 0.012 }).grains(at, 0.08, 5, 1800, 4200, 0.4 * g, 0.012),
  tile: (s, at, g) => s.noise(at, 0.022, 2700, 2000, 0.8 * g, { q: 1.3, attack: 0.0003 }).strike(at, 880, 0.045, 0.22 * g, HOLLOW),
  snow: (s, at, g) => s.noise(at, 0.13, 1200, 750, 0.35 * g, { q: 0.7, attack: 0.025 }).grains(at, 0.11, 14, 900, 3400, 0.55 * g, 0.009),
  flesh: (s, at, g) => s.noise(at, 0.07, 420, 200, 0.8 * g, { type: 'low' }),
};
const GROUND_HZ: Record<Surface, number> = {
  concrete: 1300,
  metal: 2100,
  wood: 800,
  glass: 3000,
  grass: 1500,
  tile: 2300,
  snow: 1500,
  flesh: 500,
};
export const slideHz = (s: Surface): number => GROUND_HZ[s];

const body: Recipes = {
  // Brass that lands: rings on hard floor, only taps on soft one
  'case.hard': {
    ...signal(0.3, -27, (s) => {
      let at = 0;
      for (const g of [1, 0.55, 0.3]) {
        s.strike(at, s.rng.range(3300, 4300), 0.09, 0.5 * g, [1, 1.47, 2.09]);
        at += s.rng.range(0.05, 0.085) * (0.5 + g / 2);
      }
    }),
    takes: 4,
  },
  'case.soft': { ...signal(0.07, -34, (s) => s.noise(0, 0.04, 900, 500, 0.5, { q: 1 })), takes: 2 },
  jump: signal(0.2, -21, (s) => s.noise(0, 0.12, 620, 1100, 0.6, { q: 0.8, attack: 0.02 }).noise(0, 0.03, 1500, 900, 0.4)),
  land: signal(0.24, -16.5, (s) =>
    s
      .tone(0, 0.15, 135, 44, 1)
      .noise(0, 0.1, 1100, 320, 0.7, { q: 0.6 })
      .noise(0.018, 0.07, 2600, 1500, 0.2)
      .noise(0.05, 0.09, 850, 600, 0.2, { attack: 0.02 })
  ),
  dive: signal(0.4, -18, (s) => sweep(s, 0, 0.26, 520, 1500, 0.7).noise(0, 0.05, 900, 600, 0.4)),
  pulse: signal(0.8, -15, (s) => sweep(s, 0, 0.6, 1500, 190, 0.8).noise(0, 0.05, 2400, 900, 0.3)),
  evade: signal(0.32, -18, (s) => sweep(s, 0, 0.2, 650, 2700, 0.7).noise(0, 0.03, 1700, 1100, 0.4)),
  vault: signal(0.3, -17.5, (s) =>
    s
      .tone(0, 0.06, 190, 90, 0.6)
      .noise(0, 0.035, 1500, 800, 0.7)
      .noise(0.02, 0.14, 900, 560, 0.5, { q: 0.8, attack: 0.04 })
      .noise(0.15, 0.04, 1200, 700, 0.35)
  ),
  wall: signal(0.22, -16.5, (s) =>
    s.tone(0, 0.09, 170, 62, 0.9).noise(0, 0.04, 1900, 900, 0.7).noise(0.015, 0.12, 1300, 2100, 0.35, { attack: 0.02 })
  ),
  pad: signal(0.55, -15, (s) =>
    sweep(s, 0, 0.34, 480, 3600, 0.5).tone(0, 0.32, 120, 560, 0.5).tone(0, 0.32, 181, 840, 0.22).tone(0, 0.12, 150, 50, 0.8)
  ),
};
const movement: Recipes = {
  'loop.wind': {
    sec: 3,
    loop: 'noise',
    paint: (s) => {
      s.noise(0, 60, 700, 700, 0.5, { q: 0.45, attack: 0.001 }).noise(0, 60, 240, 240, 0.35, { type: 'low', attack: 0.001 });
      // Gusts that fit into the length of the loop
      for (let i = 0; i < s.d.length; i++) s.d[i] *= 0.75 + 0.25 * Math.sin((i / 48000) * ((Math.PI * 2) / 1.5));
    },
  },
  'loop.slide': {
    sec: 1.4,
    loop: 'noise',
    paint: (s) => s.noise(0, 60, 1000, 1000, 0.5, { q: 0.4 }).grains(0, 1.68, 60, 700, 3200, 0.4, 0.02),
  },
  'breath.in': { ...signal(0.42, -24, (s) => s.noise(0, 0.3, 1500, 2300, 0.4, { q: 1.4, attack: 0.13 })), takes: 2 },
  'breath.out': {
    ...signal(0.5, -23, (s) =>
      s.noise(0, 0.36, 1050, 640, 0.5, { q: 1.1, attack: 0.07 }).noise(0, 0.3, 2400, 1700, 0.12, { q: 1.5, attack: 0.07 })
    ),
    takes: 2,
  },
  hurt: {
    ...signal(0.2, -15, (s) =>
      s.tone(0, 0.14, 165, 55, 0.9).noise(0, 0.09, 900, 260, 0.8, { type: 'low' }).noise(0, 0.02, 1700, 1200, 0.3)
    ),
    takes: 2,
  },
  heart: signal(0.4, -20, (s) => s.tone(0, 0.11, 72, 42, 1, 0.006).tone(0, 0.05, 140, 80, 0.3).tone(0.17, 0.13, 60, 38, 0.8, 0.006)),
};
for (const [k, r] of Object.entries(body)) movement[`move.${k}`] = r;
for (const s of Object.keys(GROUND) as Surface[]) {
  movement[`step.${s}`] = {
    sec: 0.2,
    takes: 4,
    paint: (p) => {
      p.tone(0, 0.06, p.rng.range(115, 140), 52, 0.6);
      GROUND[s](p, 0, 1);
      GROUND[s](p, p.rng.range(0.04, 0.052), 0.42);
      p.loud(-18);
    },
  };
  movement[`impact.${s}`] = {
    sec: 0.17,
    takes: 3,
    paint: (p) => {
      p.noise(0, 0.03, GROUND_HZ[s] * 2.2, GROUND_HZ[s], 0.9, { q: 0.9, attack: 0.0003 });
      if (s === 'metal') p.strike(0, p.rng.range(1150, 1700), 0.13, 0.4);
      else if (s === 'glass') p.strike(0, p.rng.range(2300, 2900), 0.08, 0.3);
      else if (s === 'wood') p.strike(0, p.rng.range(260, 340), 0.05, 0.5, HOLLOW);
      else p.grains(0.012, 0.09, 6, GROUND_HZ[s], GROUND_HZ[s] * 2.6, 0.35);
      p.loud(-18);
    },
  };
}

// ---- things that burst, burn and fly ---------------------------------------------

const blast = (s: Sketch, size: number): Sketch =>
  s
    .wave(0, 0.0035 * size, 1.6)
    .noise(0, 0.03, 3600, 2400, 0.7, { type: 'high', attack: 0.0002 })
    .noise(0, 0.42 * size, 1900 / size, 130, 1.3, { q: 0.4 })
    .tone(0, 0.7 * size, 150 / size, 27, 1.5)
    .drive(4.5)
    .noise(0.04, 0.9 * size, 520, 70, 0.32, { type: 'low', attack: 0.04 })
    .grains(0.12, 0.8 * size, Math.round(26 * size), 900, 4800, 0.14, 0.02);

const effects: Recipes = {
  'boom.grenade': { ...signal(1.5, -8.5, (s) => blast(s, 1)), takes: 2 },
  'boom.bomber': { ...signal(1.7, -8, (s) => blast(s, 1.25)), takes: 2 },
  'boom.nuke': signal(3.2, -7.5, (s) => blast(s, 2.1)),
  'boom.spit': signal(0.4, -15, (s) => s.noise(0, 0.26, 1500, 350, 0.9, { q: 1.1 }).grains(0.03, 0.22, 10, 500, 1700, 0.6, 0.03)),
  'throw.pin': signal(0.24, -19, (s) =>
    s
      .strike(0, 3100, 0.05, 0.35)
      .noise(0, 0.02, 4200, 3400, 0.5, { q: 2 })
      .strike(0.085, 2300, 0.11, 0.3)
      .noise(0.085, 0.015, 3000, 2300, 0.6, { q: 1.5 })
  ),
  'throw.throw': {
    ...signal(0.34, -19, (s) => sweep(s, 0, 0.2, 520, 1700, 0.7).noise(0.02, 0.08, 900, 600, 0.25, { attack: 0.02 })),
    takes: 2,
  },
  'throw.stick': {
    ...signal(0.22, -17.5, (s) =>
      s.strike(0, 720, 0.07, 0.45).noise(0, 0.025, 1500, 900, 0.8).tone(0, 0.05, 210, 95, 0.6).strike(0.07, 1000, 0.04, 0.16)
    ),
    takes: 3,
  },
  'throw.flash': signal(0.75, -9, (s) =>
    s
      .wave(0, 0.0014, 1.6)
      .noise(0, 0.05, 4200, 3000, 1.1, { type: 'high', attack: 0.0002 })
      .noise(0, 0.2, 2600, 480, 1, { q: 0.5 })
      .tone(0, 0.17, 260, 60, 0.9)
      .drive(4)
      .noise(0.03, 0.55, 1200, 300, 0.12, { q: 0.4, attack: 0.03 })
  ),
  'throw.smoke': signal(0.5, -14, (s) =>
    s.tone(0, 0.11, 230, 70, 0.9).noise(0, 0.09, 1300, 500, 0.8).noise(0.03, 0.4, 3200, 2300, 0.35, { q: 0.6, attack: 0.05 })
  ),
  'loop.smoke': {
    sec: 1.5,
    loop: 'noise',
    paint: (s) => (s.noise(0, 60, 2900, 2900, 0.4, { q: 0.7 }).noise(0, 60, 750, 750, 0.18, { q: 0.8 }), s.loud(-20)),
  },
  'throw.fire': signal(1.1, -12, (s) => {
    s.noise(0, 0.09, 4300, 5200, 0.7, { q: 0.8, attack: 0.0004 });
    for (let i = 0; i < 6; i++) s.strike(s.rng.range(0, 0.16), s.rng.range(2300, 3900), 0.07, 0.16, HOLLOW);
    s.noise(0.05, 0.6, 330, 850, 0.9, { q: 0.5, attack: 0.12 }).tone(0.04, 0.4, 95, 50, 0.7, 0.05);
  }),
  'loop.fire': {
    sec: 2.6,
    loop: 'noise',
    paint: (s) => {
      s.noise(0, 60, 320, 320, 0.55, { q: 0.5 });
      for (let i = 0; i < s.d.length; i++)
        s.d[i] *= 0.7 + 0.2 * Math.sin((i / 48000) * ((Math.PI * 2 * 7) / 2.6)) + 0.1 * Math.sin((i / 48000) * ((Math.PI * 2 * 19) / 2.6));
      s.grains(0, 2.85, 70, 1100, 4600, 0.6, 0.008).loud(-18);
    },
  },
  stim: signal(0.95, -17, (s) => {
    s.strike(0, 2100, 0.04, 0.4).noise(0, 0.015, 2600, 1900, 0.7);
    s.noise(0.05, 0.3, 4600, 3200, 0.4, { q: 1, attack: 0.02 });
    for (const [i, f] of [F4, C5, F5].entries()) s.tone(0.2 + i * 0.05, 0.6, f, f, 0.26, 0.14);
  }),
  /** Steel leaves the hand rest: a scrape, then a short bright ring. */
  'knife.draw': {
    ...signal(0.42, -21, (s) =>
      s.noise(0, 0.09, 3200, 6800, 0.5, { q: 1.2, attack: 0.02 }).strike(0.08, 3400, 0.09, 0.35).strike(0.16, 4700, 0.16, 0.22)
    ),
    takes: 2,
  },
  'melee.swing': {
    ...signal(0.3, -17, (s) => sweep(s, 0, 0.16, 700, 3000, 0.8).noise(0, 0.05, 700, 500, 0.3, { attack: 0.015 })),
    takes: 2,
  },
  'melee.hit': {
    ...signal(0.32, -13, (s) =>
      sweep(s, 0, 0.07, 900, 2600, 0.4)
        .tone(0.05, 0.14, 210, 58, 1.1)
        .noise(0.05, 0.07, 1300, 420, 0.9, { q: 0.7 })
        .strike(0.05, 640, 0.05, 0.25)
    ),
    takes: 2,
  },
  'break.glass': {
    ...signal(0.7, -13, (s) => {
      s.noise(0, 0.05, 2900, 2300, 0.8, { attack: 0.0003 }).noise(0, 0.3, 5200, 6200, 0.35, { q: 0.7 }).tone(0, 0.05, 300, 140, 0.4);
      for (let i = 0; i < 16; i++) s.strike(s.rng.range(0.02, 0.45), s.rng.range(2100, 4900), 0.07, s.rng.range(0.05, 0.17), HOLLOW);
    }),
    takes: 2,
  },
  'break.wood': {
    ...signal(0.5, -13, (s) => {
      s.noise(0, 0.12, 1000, 300, 1, { q: 0.7 }).tone(0, 0.09, 170, 70, 0.8);
      for (let i = 0; i < 6; i++) s.strike(s.rng.range(0.02, 0.3), s.rng.range(260, 720), 0.06, 0.35, HOLLOW);
      s.grains(0.04, 0.3, 12, 700, 2400, 0.5, 0.014);
    }),
    takes: 2,
  },

  // Machines
  'loop.jet': {
    sec: 2,
    loop: 'noise',
    paint: (s) => {
      s.noise(0, 60, 420, 420, 0.8, { q: 0.35 }).noise(0, 60, 1900, 1900, 0.35, { q: 0.6 }).noise(0, 60, 120, 120, 0.7, { type: 'low' });
      s.tone(0, 60, 1650, 1650, 0.07).tone(0, 60, 2475, 2475, 0.04).drive(2).loud(-10);
    },
  },
  'loop.sentry': {
    sec: 1,
    loop: 'tone',
    paint: (s) => {
      s.tone(0, 60, 100, 100, 0.3).tone(0, 60, 200, 200, 0.12).tone(0, 60, 640, 640, 0.05).noise(0, 60, 1500, 1500, 0.09, { q: 3 });
      for (const t of [0.1, 0.6]) s.strike(t, 1500, 0.03, 0.1).noise(t + 0.02, 0.16, 800, 1150, 0.2, { q: 4, attack: 0.05 });
      s.loud(-22);
    },
  },
  'loop.wingman': {
    sec: 1,
    loop: 'tone',
    paint: (s) => {
      // Four rotors, slightly apart, so they beat against each other
      for (const f of [186, 191, 197, 203])
        for (const [n, g] of [
          [1, 0.2],
          [2, 0.16],
          [3, 0.09],
          [5, 0.05],
        ])
          s.tone(0, 60, f * n, f * n, g);
      s.noise(0, 60, 2600, 2600, 0.2, { q: 0.8 }).loud(-19);
    },
  },
  'loop.gunship': {
    sec: 2,
    loop: 'tone',
    paint: (s) => {
      s.noise(0, 60, 520, 520, 0.6, { q: 0.4 }).noise(0, 60, 160, 160, 0.9, { type: 'low' });
      // Blades: eleven strokes a second
      for (let i = 0; i < s.d.length; i++) s.d[i] *= 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin((i / 48000) * Math.PI * 2 * 11), 2);
      for (const [f, g] of [
        [55, 0.5],
        [82.5, 0.3],
        [110, 0.2],
        [165, 0.12],
        [940, 0.035],
      ])
        s.tone(0, 60, f, f, g);
      s.loud(-13);
    },
  },
  'loop.ears': {
    sec: 1,
    loop: 'tone',
    paint: (s) => s.tone(0, 60, 2637, 2637, 0.4, 0.01).tone(0, 60, 2641, 2641, 0.3, 0.01).tone(0, 60, 3520, 3520, 0.1, 0.01),
  },

  // Night shift
  'zombie.groan': {
    sec: 1.1,
    takes: 3,
    paint: (s) => (
      s.throat(0, s.rng.range(0.7, 1.1), s.rng.range(80, 122), 1.25, 1).noise(0, 0.9, 900, 500, 0.12, { attack: 0.18 }),
      s.loud(-15)
    ),
  },
  'zombie.attack': {
    sec: 0.4,
    takes: 3,
    paint: (s) => (s.throat(0, 0.36, s.rng.range(130, 200), 1.35, 1).noise(0, 0.3, 1300, 600, 0.3, { attack: 0.05 }), s.loud(-14)),
  },
  'zombie.spit': {
    sec: 0.4,
    takes: 2,
    paint: (s) => (s.throat(0, 0.3, s.rng.range(100, 130), 1.6, 0.7).noise(0.06, 0.22, 1800, 700, 0.6, { attack: 0.03 }), s.loud(-15)),
  },
  'zombie.die': {
    sec: 0.65,
    takes: 3,
    paint: (s) => (s.throat(0, 0.6, s.rng.range(100, 140), 0.55, 1).noise(0, 0.4, 700, 300, 0.25, { attack: 0.05 }), s.loud(-15)),
  },
  'zombie.roar': {
    sec: 1.8,
    paint: (s) => (
      s.throat(0, 1.75, 84, 1.3, 1).throat(0, 1.6, 57, 1.2, 0.8).noise(0, 1.3, 800, 300, 0.4, { q: 0.5, attack: 0.3 }).drive(2.5),
      s.loud(-10)
    ),
  },
  // Something heavy fills its lungs: the slam that follows can be jumped over
  'zombie.warn': {
    sec: 1.1,
    paint: (s) => (
      s.throat(0, 1.05, 62, 1.7, 1).noise(0, 1.05, 240, 1300, 0.6, { q: 0.7, attack: 0.85 }).tone(0, 1.05, 48, 96, 0.5, 0.7).drive(1.8),
      s.loud(-12)
    ),
  },
  // Swells until it bursts
  'zombie.swell': {
    sec: 0.66,
    takes: 2,
    paint: (s) => (
      s
        .throat(0, 0.62, s.rng.range(110, 130), 2.1, 0.9)
        .tone(0, 0.62, 180, 620, 0.35, 0.3)
        .noise(0, 0.62, 500, 2600, 0.5, { q: 1.2, attack: 0.5 }),
      s.loud(-13)
    ),
  },
  // Earth and plaster give way
  'zombie.rise': {
    sec: 1,
    takes: 3,
    paint: (s) => (
      s.noise(0, 0.85, 260, 180, 0.8, { type: 'low', attack: 0.12 }).grains(0, 0.8, 22, 380, 1700, 0.5, 0.03),
      s.throat(0.3, 0.6, s.rng.range(80, 105), 1.3, 0.5),
      s.loud(-17)
    ),
  },
  // A long breath through a torn throat, before the scream
  'zombie.breath': {
    sec: 1.15,
    paint: (s) => (
      s
        .noise(0, 1.1, 700, 2600, 0.8, { q: 1.6, attack: 0.95 })
        .noise(0, 1.1, 1500, 4200, 0.35, { q: 3, attack: 1 })
        .throat(0.1, 1, 150, 1.9, 0.5),
      s.loud(-15)
    ),
  },
  // Sinews tighten, then it is quiet for a moment
  'zombie.coil': {
    sec: 0.7,
    takes: 2,
    paint: (s) => (
      s.throat(0, 0.58, s.rng.range(170, 200), 0.6, 0.9).grains(0, 0.5, 14, 900, 2400, 0.4, 0.018).tone(0, 0.6, 90, 260, 0.35, 0.4),
      s.loud(-15)
    ),
  },
  // Steel and stone torn out of the floor
  'zombie.heave': {
    sec: 1.2,
    paint: (s) => (
      s.throat(0, 1.1, 66, 1.5, 1).noise(0, 0.7, 240, 160, 0.9, { type: 'low', attack: 0.06 }).grains(0, 0.7, 26, 300, 1500, 0.6, 0.03),
      s.strike(0.18, 210, 0.5, 0.14).drive(1.6),
      s.loud(-12)
    ),
  },
  // Two snorts and a foot that scrapes over the ground
  'zombie.snort': {
    sec: 1.15,
    paint: (s) => (
      s.noise(0, 0.26, 900, 380, 1, { q: 0.9, attack: 0.05 }).noise(0.42, 0.3, 1000, 380, 1.1, { q: 0.9, attack: 0.05 }),
      s.throat(0, 0.3, 70, 0.7, 0.9).throat(0.42, 0.6, 76, 1.5, 1).noise(0.7, 0.32, 420, 1300, 0.7, { q: 0.7, attack: 0.18 }),
      s.loud(-12)
    ),
  },
  'zombie.charge': {
    sec: 1.7,
    paint: (s) => {
      s.throat(0, 1.6, 92, 1.5, 1).throat(0, 1.4, 61, 1.4, 0.7);
      for (let i = 0; i < 7; i++) s.tone(0.05 + i * 0.2, 0.17, 92, 42, 0.8).noise(0.05 + i * 0.2, 0.08, 360, 140, 0.5, { type: 'low' });
      s.drive(2).loud(-11);
    },
  },
  // Many throats on one note, coming up through the floor
  'zombie.call': {
    sec: 1.9,
    paint: (s) => {
      for (const f of [98, 146.8, 174.6, 196]) s.throat(s.rng.range(0, 0.1), 1.7, f * s.rng.range(0.99, 1.01), 1.06, 0.5);
      s.tone(0, 1.7, 49, 98, 0.5, 0.9).noise(0, 1.6, 400, 1700, 0.25, { q: 0.7, attack: 1.2 }).loud(-12);
    },
  },
  'zombie.grasp': {
    sec: 0.95,
    paint: (s) => (
      s.throat(0, 0.85, 116, 1.45, 0.8).throat(0, 0.85, 174, 1.4, 0.4).noise(0, 0.8, 200, 700, 0.6, { type: 'low', attack: 0.5 }),
      s.loud(-13)
    ),
  },
  // A voice that breaks into three, with the room behind it
  'sign.scream': signal(1.9, -9.5, (s) => {
    for (const [f, g] of [
      [760, 0.42],
      [1140, 0.3],
      [1530, 0.2],
    ])
      for (let i = 0; i < 9; i++) {
        const k = 1 + 0.16 * Math.sin(i * 1.3) - i * 0.022;
        s.tone(i * 0.15, 0.36, f * k, f * k * s.rng.range(0.9, 1.16), g, 0.05);
      }
    s.throat(0, 1.6, 330, 1.25, 1.2).noise(0, 1.5, 2100, 1500, 0.8, { q: 1.1, attack: 0.05 }).drive(2.4);
  }),
  // Bullets on a car door
  'sign.guard': {
    sec: 0.34,
    takes: 3,
    paint: (s) => (
      s.strike(0, s.rng.range(290, 380), 0.26, 0.42).noise(0, 0.05, 1900, 900, 0.9).noise(0, 0.14, 420, 240, 0.7, { type: 'low' }),
      s.loud(-15)
    ),
  },
  'sign.guard.break': signal(1.1, -11, (s) => {
    s.noise(0, 0.07, 1700, 700, 1).tone(0, 0.3, 130, 48, 0.9);
    for (let i = 0; i < 6; i++) s.strike(i * i * 0.022 + s.rng.range(0, 0.02), s.rng.range(210, 520), 0.4, 0.3 / (1 + i * 0.25));
    s.grains(0.03, 0.8, 24, 700, 3000, 0.5, 0.03);
  }),
  'sign.plate': {
    sec: 0.3,
    takes: 3,
    paint: (s) => (s.strike(0, s.rng.range(820, 1180), 0.24, 0.4).noise(0, 0.025, 3800, 2200, 0.8, { q: 0.8 }), s.loud(-16)),
  },
  'sign.plate.break': signal(0.9, -12, (s) => {
    s.noise(0, 0.05, 2600, 1100, 1).tone(0, 0.22, 170, 60, 0.7);
    for (let i = 0; i < 5; i++) s.strike(i * 0.075 + s.rng.range(0, 0.03), s.rng.range(560, 1300), 0.32, 0.32 / (1 + i * 0.3));
  }),
  // Dull and glassy: this does nothing to it
  'sign.ward': {
    sec: 0.3,
    takes: 3,
    paint: (s) => (
      s.tone(0, 0.26, s.rng.range(500, 560), 360, 0.5).tone(0, 0.2, s.rng.range(1240, 1330), 1010, 0.22).noise(0, 0.03, 900, 500, 0.4),
      s.loud(-17)
    ),
  },
  'sign.ward.end': signal(1.2, -12, (s) => {
    s.tone(0, 0.9, 620, 90, 0.8).noise(0, 0.6, 3200, 600, 0.5, { q: 0.7 });
    s.grains(0, 0.9, 30, 1900, 5200, 0.35, 0.02);
  }),
  'sign.knock': signal(0.7, -13, (s) => {
    s.strike(0, 250, 0.4, 0.5).noise(0, 0.12, 500, 200, 1, { type: 'low' }).throat(0.05, 0.45, 150, 0.6, 0.8);
  }),
  'sign.lob': signal(0.8, -16, (s) => {
    s.noise(0, 0.7, 380, 820, 0.9, { q: 0.8, attack: 0.16 }).throat(0, 0.3, 88, 0.7, 0.8);
  }),
  'sign.thud': signal(0.5, -14, (s) => {
    s.tone(0, 0.26, 120, 44, 1).noise(0, 0.12, 700, 220, 0.8, { type: 'low' }).grains(0.02, 0.25, 8, 700, 2200, 0.35);
  }),
  'sign.crash': signal(1.3, -10, (s) => {
    s.tone(0, 0.55, 110, 32, 1.3).noise(0, 0.35, 420, 110, 1.1, { type: 'low' }).noise(0, 0.05, 1900, 800, 0.9);
    s.grains(0.03, 0.95, 34, 350, 2100, 0.6, 0.035);
  }),
  'sign.burst': signal(0.9, -12, (s) => {
    s.tone(0, 0.5, 60, 150, 0.9, 0.02).noise(0, 0.5, 260, 900, 0.9, { q: 0.6 }).grains(0, 0.5, 16, 500, 1800, 0.5, 0.03);
    s.throat(0, 0.6, 128, 1.6, 0.7);
  }),
  // The one kind sound of the night, and it is not meant for you
  'sign.heal': signal(1, -19, (s) => {
    for (const [i, f] of [392, 523.3, 659.3].entries()) s.tone(i * 0.07, 0.75, f, f * 1.004, 0.32, 0.05);
    s.noise(0, 0.7, 1400, 3000, 0.12, { q: 1, attack: 0.25 });
  }),
  'sign.ice': signal(1.1, -13.5, (s) => {
    s.noise(0, 0.5, 4200, 1700, 0.8, { q: 0.6 }).grains(0, 0.85, 40, 2600, 6800, 0.5, 0.014);
    s.strike(0, 1870, 0.4, 0.24).tone(0, 0.3, 190, 70, 0.6);
  }),
  'sign.chill': signal(0.7, -18, (s) => {
    s.noise(0, 0.6, 5200, 2400, 0.7, { q: 0.9, attack: 0.04 }).grains(0.05, 0.45, 14, 3000, 6500, 0.4, 0.012);
  }),
  'sign.call': signal(1.6, -12, (s) => {
    s.tone(0, 1.2, 73.4, 36.7, 1.1).noise(0, 1, 300, 120, 0.6, { type: 'low' });
    for (const f of [146.8, 220, 293.7]) s.throat(0, 1.2, f, 0.96, 0.4);
  }),
  'sign.split': signal(0.8, -14, (s) => {
    s.noise(0, 0.35, 900, 260, 1, { q: 0.6 })
      .grains(0, 0.5, 18, 500, 1600, 0.6, 0.03)
      .throat(0.08, 0.55, 210, 1.5, 0.6)
      .throat(0.12, 0.55, 262, 1.4, 0.5);
  }),
  'boom.slam': signal(1.1, -10, (s) => {
    s.tone(0, 0.7, 96, 30, 1.4).noise(0, 0.5, 300, 90, 1, { type: 'low' }).noise(0, 0.06, 1500, 700, 0.8);
    s.grains(0.05, 0.6, 16, 400, 1600, 0.5, 0.03);
  }),
  // Moments of a round. Same bars as the interface, slower and deeper
  'night.start': signal(3.2, -13.5, (s) => {
    warn(s, 0, F3 / 4, 2.6, 0.8);
    warn(s, 0, F3 / 2, 2.4, 0.5);
    s.tone(0, 0.5, 88, 36, 1.2).noise(0, 2.2, 240, 700, 0.3, { q: 0.6, attack: 0.9 });
    bars(s, 0.5, [F4, Ab4, C5], 0.34, 0.9, 0.2);
  }),
  'night.end': signal(2.4, -16, (s) => {
    for (const f of [Ab4 / 2, Eb5 / 2, Ab4]) bar(s, 0, f, 1.7, 0.3);
    bars(s, 0.3, [C5, Eb5, Ab5], 0.16, 1.1, 0.24);
  }),
  'night.boss': signal(3.4, -11.5, (s) => {
    for (const t of [0, 0.62, 1.24]) s.tone(t, 0.42, 84, 32, 1.3).noise(t, 0.05, 900, 400, 0.7);
    warn(s, 1.24, Gb4 / 4, 2, 0.8);
    warn(s, 1.24, F3 / 4, 2, 0.7);
  }),
  'night.job': signal(1.2, -16, (s) => bars(s, 0, [F4, Ab4, C5, F5], 0.09, 0.6, 0.36)),
  // The box: lid, a roll that slows down, the lid again
  'box.open': signal(3.1, -17, (s) => {
    s.strike(0, 190, 0.25, 0.8, HOLLOW).noise(0.02, 0.4, 400, 1800, 0.5, { q: 1, attack: 0.2 });
    const row = [F4, Ab4, C5, Eb5, F5, Eb5, C5, Ab4];
    let t = 0.3;
    for (let i = 0; t < 2.55; i++) {
      bar(s, t, row[i % 8] * (i % 16 > 7 ? 2 : 1), 0.12, 0.26);
      t += 0.075 + (t / 2.6) ** 3 * 0.2;
    }
  }),
  'box.ready': signal(1.3, -15, (s) => {
    for (const f of [F4, C5, F5, Ab5]) bar(s, 0, f, 0.9, 0.28);
    sweep(s, 0, 0.3, 900, 4400, 0.25).tone(0, 0.25, 110, 55, 0.6);
  }),
  // The other roll: slower, deeper, five steps that climb, and a chord that opens wide
  'box.wonder': signal(5.4, -14, (s) => {
    s.strike(0, 150, 0.35, 0.9, HOLLOW).tone(0, 5, 43.6, 87.3, 0.5, 3.4).noise(0.1, 4.8, 220, 2600, 0.35, { q: 0.8, attack: 4.2 });
    [F4, Ab4, C5, Eb5, F5].forEach((f, i) => {
      for (let k = 0; k < 6; k++)
        bar(s, 0.35 + i * 0.92 + k * (0.15 - i * 0.012), f * (k % 2 ? 1.5 : 1), 0.18 + i * 0.05, 0.15 + i * 0.025);
      s.tone(0.35 + i * 0.92, 0.5, f / 4, f / 4, 0.35, 0.02);
    });
  }),
  'box.wonderready': signal(2.8, -11.5, (s) => {
    s.tone(0, 0.7, 98, 41, 1.2).noise(0, 0.08, 2200, 700, 0.6);
    for (const f of [F3, C5, F5, Ab5, C6, Eb6]) bar(s, 0, f, 2.2, 0.24);
    bars(s, 0.24, [F5, Ab5, C6, Eb6, F6], 0.07, 1.2, 0.2);
    sweep(s, 0, 0.6, 500, 6200, 0.3);
  }),
  // What the wonder guns leave behind
  'wonder.whirl': signal(4.1, -13, (s) => {
    s.tone(0, 0.5, 70, 34, 1.3).noise(0, 0.3, 700, 180, 0.9, { q: 0.6 });
    for (let i = 0; i < 9; i++) s.noise(0.1 + i * 0.42, 0.44, i % 2 ? 420 : 640, i % 2 ? 820 : 330, 0.5, { q: 1.7, attack: 0.2 });
    s.tone(0.1, 3.7, 58, 116, 0.35, 0.8).grains(0.3, 3.4, 60, 500, 1900, 0.28, 0.03);
  }),
  'wonder.deny': signal(0.2, -20, (s) => s.strike(0, 900, 0.05, 0.3).grains(0.02, 0.1, 5, 2500, 5000, 0.4, 0.006)),
  'wonder.post': signal(0.4, -15, (s) => s.strike(0, 620, 0.2, 0.7, HOLLOW).grains(0.02, 0.24, 14, 2600, 7000, 0.6, 0.007)),
  'wonder.wire': signal(1, -12, (s) => {
    s.strike(0, 480, 0.3, 0.6).tone(0, 0.8, 98, 100, 0.6, 0.02).tone(0, 0.8, 196, 200, 0.3, 0.02);
    s.grains(0, 0.6, 34, 2200, 8000, 0.8, 0.007);
  }),
  'wonder.hum': signal(0.8, -25, (s) =>
    s.tone(0, 0.6, 100, 100, 0.5, 0.12).tone(0, 0.6, 200, 201, 0.3, 0.12).grains(0, 0.6, 5, 3000, 7000, 0.4, 0.005)
  ),
  'wonder.arc': {
    ...signal(0.28, -14, (s) => s.wave(0, 0.0007, 0.6).grains(0, 0.18, 18, 2000, 8200, 0.9, 0.006).tone(0, 0.12, 400, 100, 0.5)),
    takes: 3,
  },
  'wonder.freeze': {
    ...signal(0.5, -16, (s) =>
      s.grains(0, 0.22, 16, 3400, 8800, 0.6, 0.01).tone(0, 0.36, 1320, 2093, 0.2, 0.03).noise(0, 0.16, 5200, 7600, 0.3, { q: 2 })
    ),
    takes: 2,
  },
  'wonder.shatter': {
    ...signal(0.8, -11.5, (s) => {
      s.noise(0, 0.05, 4200, 2600, 0.9).tone(0, 0.09, 240, 90, 0.6);
      for (let i = 0; i < 9; i++) s.strike(0.01 + i * i * 0.006, s.rng.range(1900, 4600), 0.14, 0.2, HOLLOW);
      s.grains(0.04, 0.5, 26, 3200, 9000, 0.5, 0.012);
    }),
    takes: 3,
  },
  'wonder.hop': {
    ...signal(0.36, -13.5, (s) => s.strike(0, 990, 0.24, 0.5).tone(0, 0.08, 220, 700, 0.5).noise(0, 0.02, 3000, 2000, 0.6)),
    takes: 2,
  },
  'wonder.lies': signal(0.9, -17, (s) => {
    for (let i = 0; i < 6; i++)
      s.strike(0.55 * (1 - 0.6 ** i), 1400, 0.1, 0.4 * 0.72 ** i).tone(0.55 * (1 - 0.6 ** i), 0.04, 200, 120, 0.4 * 0.72 ** i);
  }),
  'wonder.catch': signal(0.7, -14, (s) =>
    bars(s.strike(0, 1300, 0.2, 0.5).noise(0, 0.04, 1500, 700, 0.6), 0.03, [C5, F5, C6], 0.05, 0.4, 0.3)
  ),
  'wonder.echo': signal(1.2, -15, (s) => {
    // A tape run backwards: everything swells and stops
    for (const f of [F4, Ab4, C5]) s.tone(0, 0.62, f * 0.7, f, 0.24, 0.58);
    s.noise(0, 0.6, 900, 3800, 0.4, { q: 1.6, attack: 0.55 }).strike(0.6, 700, 0.12, 0.4);
    bar(s, 0.62, F5, 0.5, 0.2);
  }),
  'wonder.ride': signal(0.9, -16, (s) => {
    s.strike(0, 760, 0.2, 0.5)
      .noise(0, 0.7, 2600, 4600, 0.5, { q: 2.4, attack: 0.03 })
      .tone(0, 0.7, 330, 520, 0.25, 0.05)
      .grains(0, 0.6, 20, 3000, 8000, 0.4, 0.006);
  }),
  'wonder.throw': signal(0.9, -13, (s) => sweep(s, 0, 0.5, 300, 2800, 0.8).tone(0, 0.4, 110, 440, 0.6, 0.03).noise(0, 0.2, 900, 400, 0.5)),
  // The bow. It has no bang, so everything after the string carries the shot
  'bow.draw': signal(0.5, -27, (s) => {
    for (let i = 0; i < 9; i++) s.strike(0.02 + i * 0.045, 240 + i * 26, 0.03, 0.22, HOLLOW);
    s.tone(0, 0.4, 130, 262, 0.3, 0.3).noise(0, 0.36, 900, 2100, 0.3, { q: 2.2, attack: 0.28 });
  }),
  'bow.turn': {
    ...signal(0.42, -16, (s) =>
      s.strike(0, 1180, 0.12, 0.4, HOLLOW).tone(0, 0.24, 260, 780, 0.5, 0.004).noise(0, 0.22, 1400, 4200, 0.5, { q: 1.5, attack: 0.02 })
    ),
    takes: 2,
  },
  'bow.split': signal(0.6, -15, (s) => {
    // Many wings at once
    for (let i = 0; i < 12; i++) s.noise(0.02 + i * 0.034, 0.045, 900 + i * 130, 500, 0.6 - i * 0.03, { q: 1.1, attack: 0.012 });
    s.strike(0, 1560, 0.2, 0.3).tone(0, 0.3, 523, 1046, 0.25, 0.01);
  }),
  'bow.stop': {
    ...signal(0.3, -17, (s) =>
      s.strike(0, 210, 0.07, 0.8, HOLLOW).noise(0, 0.02, 2600, 1200, 0.7).tone(0.01, 0.2, 96, 92, 0.3).strike(0.01, 420, 0.16, 0.14)
    ),
    takes: 3,
  },
  'bow.catch': signal(0.4, -16, (s) => bar(s.noise(0, 0.03, 1500, 800, 0.7).strike(0, 320, 0.05, 0.5, HOLLOW), 0.03, F5, 0.26, 0.3)),
  'bow.gust': {
    ...signal(0.95, -12.5, (s) =>
      s
        .noise(0, 0.34, 260, 1700, 1, { q: 0.7, attack: 0.05 })
        .noise(0.1, 0.62, 1500, 380, 0.7, { q: 0.9, attack: 0.1 })
        .tone(0, 0.3, 62, 128, 0.9, 0.02)
        .tone(0.05, 0.6, 392, 660, 0.12, 0.2)
    ),
    takes: 2,
  },
  'bow.toll': signal(0.5, -17, (s) => s.strike(0, 300, 0.06, 0.7, HOLLOW).strike(0.01, 1397, 0.35, 0.3).noise(0, 0.02, 2600, 1500, 0.6)),
  'bow.ring': signal(1.5, -13, (s) =>
    s
      .strike(0, 698.5, 0.02, 0.7)
      .tone(0, 1.25, 349.2, 349, 0.55, 0.002)
      .tone(0, 0.9, 698.5, 698, 0.4, 0.002)
      .tone(0, 0.7, 830.6, 830, 0.3, 0.002)
      .tone(0, 0.4, 1397, 1396, 0.2, 0.001)
      .tone(0, 1.1, 174.6, 174, 0.4, 0.004)
      .noise(0, 0.02, 3200, 2200, 0.5)
  ),
  'bow.briar': signal(0.9, -14, (s) => {
    // Something grows fast: creaks that get closer, then a pull
    for (let i = 0; i < 14; i++) s.strike(0.4 * (1 - (1 - i / 14) ** 2), s.rng.range(260, 620), 0.035, 0.5, HOLLOW);
    s.noise(0, 0.42, 500, 2400, 0.6, { q: 1.2, attack: 0.3 }).tone(0.36, 0.4, 110, 58, 0.9).strike(0.4, 233, 0.3, 0.35);
  }),
  'bow.share': {
    ...signal(0.3, -19, (s) => s.strike(0, 466, 0.14, 0.4).noise(0, 0.03, 1500, 800, 0.6).tone(0, 0.12, 180, 90, 0.5)),
    takes: 2,
  },
  // The owls: stone on stone, a wide throat, and a voice of two notes
  'owl.eat': {
    ...signal(1.1, -14, (s) => {
      s.noise(0, 0.3, 420, 1500, 0.8, { q: 0.9, attack: 0.24 }).tone(0.3, 0.24, 210, 74, 1.1, 0.02);
      s.strike(0.34, 140, 0.16, 0.8, HOLLOW).noise(0.34, 0.05, 900, 400, 0.6);
      s.tone(0.52, 0.16, 88, 132, 0.7, 0.03).grains(0.34, 0.5, 16, 700, 2400, 0.4, 0.014);
    }),
    takes: 2,
  },
  'owl.full': signal(2.6, -12.5, (s) => {
    for (const t of [0, 0.22, 0.4]) s.throat(t, 0.16, 92, 0.6, 0.9).noise(t, 0.09, 700, 300, 0.8, { q: 0.8 });
    s.strike(0.66, 520, 0.12, 0.7, HOLLOW).strike(0.86, 610, 0.08, 0.4, HOLLOW).strike(0.96, 660, 0.06, 0.25, HOLLOW);
    for (const [t, d, f] of [
      [1.1, 0.3, F3],
      [1.5, 0.95, 155.6],
    ])
      s.tone(t, d, f, f * 0.94, 0.8, 0.07)
        .tone(t, d, f * 2, f * 1.88, 0.28, 0.08)
        .noise(t, d * 0.8, f * 3, f * 2.6, 0.18, { q: 3, attack: 0.08 });
  }),
  'owl.take': signal(0.9, -15, (s) =>
    bars(s.strike(0, 330, 0.09, 0.8, HOLLOW).grains(0, 0.2, 9, 900, 3000, 0.5, 0.012), 0.08, [Ab4, C5, F5], 0.07, 0.5, 0.32)
  ),
  'owl.string': signal(2, -13, (s) => {
    for (const t of [0, 0.16, 0.32]) s.strike(t, 480 + t * 700, 0.1, 0.8, HOLLOW).noise(t, 0.03, 1800, 900, 0.6);
    // Then the string is tuned
    s.tone(0.5, 0.35, 116, F3, 0.7, 0.05);
    bars(s, 0.62, [F4, C5, F5, Ab5], 0.09, 0.95, 0.3);
  }),
  'owl.bell': signal(7.5, -9.5, (s) => {
    s.noise(0, 0.03, 1700, 700, 0.9).strike(0, 220, 0.05, 0.8);
    // Hum, prime, tierce, quint, nominal and what shines above it
    for (const [f, d, g] of [
      [65.4, 7, 0.8],
      [130.8, 5.6, 0.9],
      [155.6, 4.4, 0.62],
      [196, 3.6, 0.36],
      [261.6, 3, 0.6],
      [392, 1.9, 0.26],
      [523.3, 1.4, 0.2],
      [784, 0.8, 0.13],
    ])
      s.tone(0, d, f, f, g, 0.004).tone(0, d * 0.9, f * 1.0035, f * 1.0035, g * 0.5, 0.004);
    // Everything holds its breath
    s.noise(0.02, 0.8, 3000, 260, 0.35, { q: 0.7 });
  }),
  // A small bell of bronze, and a feather that finds its place
  'owl.chime': signal(3, -13, (s) => {
    s.noise(0, 0.015, 4200, 2600, 0.5);
    for (const [f, d, g] of [
      [523.3, 2.8, 0.8],
      [627.9, 2.1, 0.4],
      [1046.5, 1.5, 0.5],
      [1568, 0.9, 0.22],
      [2093, 0.5, 0.12],
    ])
      s.tone(0, d, f, f, g, 0.003).tone(0, d * 0.8, f * 1.004, f * 1.004, g * 0.4, 0.003);
  }),
  'owl.feather': signal(1.8, -13, (s) => {
    s.noise(0, 0.5, 900, 5200, 0.5, { q: 1.1, attack: 0.3 });
    bars(s, 0.36, [F4, Ab4, C5, F5], 0.1, 0.9, 0.34);
  }),
  // Thirteen strokes, the last one the deepest
  'owl.thirteen': signal(9, -10, (s) => {
    for (let i = 0; i < 13; i++) {
      const last = i === 12;
      const [t, k] = [i * 0.31, last ? 0.75 : 1];
      s.noise(t, 0.03, 1700, 700, 0.6).strike(t, 220, 0.05, 0.6);
      for (const [f, d, g] of [
        [130.8, 1.1, 0.5],
        [155.6, 0.9, 0.4],
        [261.6, 0.7, 0.36],
        [523.3, 0.4, 0.12],
      ])
        s.tone(t, last ? d * 4.4 : d, f * k, f * k, last ? g * 1.5 : g * 0.8, 0.004);
    }
  }),
  'box.close': signal(0.5, -18, (s) => s.strike(0.05, 150, 0.3, 0.9, HOLLOW).noise(0, 0.06, 900, 400, 0.6)),
  // A better gun: charge, hit, open chord
  'station.overclock': signal(1.9, -13, (s) => {
    sweep(s, 0, 0.5, 260, 5200, 0.5).tone(0, 0.5, 87, 349, 0.4, 0.3);
    s.tone(0.48, 0.45, 120, 40, 1.3).noise(0.48, 0.05, 1800, 800, 0.8);
    for (const f of [F3, F4, C5, F5, Ab5]) bar(s, 0.48, f, 1.2, 0.28);
  }),
  'station.perk': signal(1.3, -15, (s) => {
    s.noise(0, 0.35, 1500, 5200, 0.45, { q: 1.4, attack: 0.02 }).tone(0.02, 0.16, 300, 620, 0.4);
    bars(s, 0.22, [C5, Eb5, Ab5], 0.07, 0.7, 0.34);
  }),
  'station.ammo': signal(0.8, -15, (s) => {
    for (const t of [0, 0.1, 0.2]) s.strike(t, 420 + t * 500, 0.08, 0.7, HOLLOW).noise(t, 0.03, 1600, 900, 0.6);
    bars(s, 0.26, [F5, C6], 0.05, 0.3, 0.3);
  }),
  'power.drop': signal(0.9, -20, (s) => bars(s, 0, [C6, Eb6, F6], 0.08, 0.5, 0.26)),
  extract: signal(3, -14, (s) => {
    s.tone(0, 2.9, 58, 175, 0.5, 2).noise(0, 2.8, 300, 3200, 0.45, { q: 0.6, attack: 2.2 });
    for (const f of [Ab4, C5, Eb5]) s.tone(0.4, 2.4, f, f, 0.12, 1.8);
  }),
  'planks.fix': signal(0.32, -15, (s) => {
    for (const t of [0, 0.13]) s.noise(t, 0.05, 1500, 700, 0.8).strike(t, 260, 0.07, 0.7, HOLLOW);
  }),
  'planks.hit': {
    ...signal(0.3, -14, (s) => s.noise(0, 0.07, 1200, 450, 0.9).strike(0, 210, 0.12, 0.8, HOLLOW).grains(0.03, 0.14, 7, 800, 2300, 0.5)),
    takes: 2,
  },
  gate: signal(1.25, -14, (s) => {
    s.noise(0, 0.8, 380, 800, 0.6, { q: 1.4, attack: 0.1 }).grains(0.05, 0.65, 14, 500, 1300, 0.4, 0.03);
    s.strike(0.75, 150, 0.4, 0.8).tone(0.75, 0.3, 115, 42, 1.1).noise(0.75, 0.05, 1600, 700, 0.8);
  }),
  train: signal(2.9, -11, (s) => {
    for (const f of [311, 370, 466])
      for (const [n, g] of [
        [1, 0.16],
        [2, 0.1],
        [3, 0.05],
      ])
        s.tone(0, 1.3, f * n, f * n, g, 0.05);
    s.noise(0, 2.2, 260, 420, 1.2, { type: 'low', attack: 0.7 }).noise(0.2, 1.8, 1300, 1700, 0.25, { q: 0.5, attack: 0.6 });
  }),

  // Single far-off sounds of a place
  'far.bird': {
    sec: 0.7,
    takes: 3,
    paint: (s) => {
      for (let i = 0; i < 4; i++)
        s.tone(i * 0.13 + s.rng.range(0, 0.04), 0.08, s.rng.range(2600, 3900), s.rng.range(2500, 3400), 0.4, 0.012);
    },
  },
  'far.gull': {
    sec: 1.05,
    takes: 2,
    paint: (s) => {
      for (let i = 0; i < 3; i++)
        for (const [n, g] of [
          [1, 0.3],
          [2, 0.22],
          [3, 0.1],
        ])
          s.tone(i * 0.31, 0.26, (1080 - i * 60) * n, 740 * n, g, 0.04);
    },
  },
  'far.cricket': {
    sec: 0.7,
    paint: (s) => {
      for (let i = 0; i < 9; i++) s.tone(i * 0.065, 0.04, 3900, 3850, 0.25, 0.012);
    },
  },
  'far.drip': {
    sec: 0.8,
    takes: 2,
    paint: (s) => s.tone(0, 0.3, s.rng.range(900, 1500), 480, 0.5, 0.004).tone(0.09, 0.4, 620, 400, 0.18, 0.004),
  },

  // Answer of a place to every sound. Highs die first
  'room.in': {
    sec: 1.5,
    stereo: true,
    paint: (s) => {
      for (const t of [0.007, 0.013, 0.021, 0.034, 0.051]) s.noise(t * s.rng.range(0.9, 1.1), 0.02, 2600, 2000, 0.6, { q: 0.4 });
      s.noise(0.01, 0.7, 3800, 1500, 0.35, { q: 0.4, attack: 0.012 }).noise(0.01, 1.35, 900, 350, 0.45, { q: 0.4, attack: 0.02 });
    },
  },
  'room.out': {
    sec: 1.9,
    stereo: true,
    paint: (s, ch) => {
      for (const [t, g] of [
        [0.11 + ch * 0.02, 0.8],
        [0.27 - ch * 0.03, 0.5],
        [0.52 + ch * 0.05, 0.28],
      ])
        s.noise(t - 0.012, 0.09, 2300 - t * 2400, 700, g, { q: 0.4, attack: 0.014 });
      s.noise(0, 1.6, 1500, 380, 0.13, { q: 0.4, attack: 0.02 });
    },
  },
  noise: { sec: 2, loop: 'noise', paint: (s) => s.noise(0, 1e4, 20, 20, 1, { type: 'high' }) },
};

/** In the order in which they are most likely needed. */
export const effectRecipes = (): Recipes => ({ ...signals, ...movement, ...effects, ...streaks });
