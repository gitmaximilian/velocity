import { clamp } from '../core/Rng';

const BPM = 118;
const STEP = 60 / BPM / 4;
const hz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** F minor, two bars per chord: root, then the three upper voices. */
const CHORDS = [
  [29, 56, 60, 63],
  [25, 56, 61, 65],
  [32, 55, 60, 63],
  [27, 55, 58, 62],
];
const NIGHT = [
  [29, 53, 56, 60],
  [30, 54, 57, 61],
  [29, 53, 56, 60],
  [28, 52, 55, 59],
];
const KICK = 'x...x...x...x..x';
const SNARE = '....x.......x...';
const HAT = '..x...x...x...xx';
const BASS = 'x..x..x...x.x...';
const STAB = '...x......x.....';
const ARP = 'x.x.xx.xx.x.x.xx';

export type Mood = 'off' | 'menu' | 'match' | 'night';

/** Plays by itself. Layers come in with intensity: hats, bass, stabs, lead. */
export class Music {
  private out: GainNode;
  private pump: GainNode;
  private echo: GainNode;
  private next = 0;
  private step = 0;
  private timer: number;
  private mood: Mood = 'off';
  private target = 0;
  private level = 0;

  constructor(
    private c: AudioContext,
    bus: AudioNode,
    private noise: AudioBuffer
  ) {
    this.out = c.createGain();
    this.out.gain.value = 0;
    this.out.connect(bus);
    this.pump = c.createGain();
    this.pump.connect(this.out);
    // Dotted echo
    const d = c.createDelay(1);
    d.delayTime.value = STEP * 3;
    const fb = c.createGain();
    fb.gain.value = 0.36;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2200;
    this.echo = c.createGain();
    this.echo.gain.value = 0.35;
    this.echo.connect(d).connect(f).connect(fb).connect(d);
    f.connect(this.pump);
    this.timer = window.setInterval(() => this.schedule(), 40);
  }
  set(mood: Mood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.level = this.target = mood === 'menu' ? 0.45 : 0.15;
    this.out.gain.setTargetAtTime(mood === 'off' ? 0 : mood === 'menu' ? 0.8 : 0.6, this.c.currentTime, 0.4);
  }
  /** 0 calm .. 1 everything */
  intensity(k: number): void {
    this.target = clamp(k, 0, 1);
  }
  dispose(): void {
    clearInterval(this.timer);
  }

  private schedule(): void {
    if (this.mood === 'off' || this.c.state !== 'running') return;
    if (this.next < this.c.currentTime) this.next = this.c.currentTime + 0.05;
    while (this.next < this.c.currentTime + 0.14) {
      this.play(this.step, this.next);
      this.step = (this.step + 1) % 128;
      this.next += STEP;
      // Changes land smoothly within a bar
      this.level += (this.target - this.level) * 0.06;
    }
  }
  private play(i: number, t: number): void {
    const s = i % 16;
    const night = this.mood === 'night';
    const ch = (night ? NIGHT : CHORDS)[(i >> 5) % 4];
    const k = this.level;
    const on = (p: string) => p[s] === 'x';
    if (on(KICK) && (k > 0.12 || !night) && (s % 8 === 0 || k > 0.3)) {
      this.osc('sine', 150, 42, t, 0.9, 0.22, this.out);
      const g = this.pump.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(0.45, t);
      g.linearRampToValueAtTime(1, t + STEP * 2.6);
    }
    if (on(SNARE) && k > 0.28) {
      this.hit(1900, 0.8, t, 0.4, 0.13);
      this.osc('triangle', 210, 150, t, 0.26, 0.09, this.out);
    }
    if (on(HAT) && k > 0.2) this.hit(8200, 1.2, t, s % 4 === 2 ? 0.2 : 0.1, s === 14 ? 0.11 : 0.035);
    if (k > 0.65 && s % 2 === 1) this.hit(9800, 2, t, 0.06, 0.02);
    if (on(BASS)) this.saw(hz(ch[0] + (s === 10 ? 12 : 0)), t, STEP * 1.6, 0.26, 260 + k * 1100, 5);
    if (s === 0 && (i >> 4) % 2 === 0) for (const n of ch.slice(1)) this.pad(hz(n), t, STEP * 31, night ? 0.05 : 0.042, 500 + k * 1400);
    if (on(STAB) && k > 0.38 && !night) for (const n of ch.slice(1)) this.saw(hz(n + 12), t, 0.13, 0.065, 2600, 1, true);
    if (on(ARP) && k > 0.58) this.saw(hz(ch[1 + (i % 3)] + (i % 5 === 0 ? 24 : 12)), t, 0.09, 0.045, 1600 + k * 2600, 3, true);
  }
  private osc(type: OscillatorType, f0: number, f1: number, t: number, g0: number, dur: number, to: AudioNode): void {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.5);
    const g = this.c.createGain();
    g.gain.setValueAtTime(g0, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(to);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private hit(f: number, q: number, t: number, g0: number, dur: number): void {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    const b = this.c.createBiquadFilter();
    b.type = f > 4000 ? 'highpass' : 'bandpass';
    b.frequency.value = f;
    b.Q.value = q;
    const g = this.c.createGain();
    g.gain.setValueAtTime(g0, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.out);
    s.start(t, Math.random(), dur + 0.02);
  }
  private saw(f: number, t: number, dur: number, g0: number, cut: number, q: number, wet = false): void {
    const b = this.c.createBiquadFilter();
    b.type = 'lowpass';
    b.Q.value = q;
    b.frequency.setValueAtTime(cut * 2, t);
    b.frequency.exponentialRampToValueAtTime(Math.max(80, cut * 0.5), t + dur);
    const g = this.c.createGain();
    g.gain.setValueAtTime(g0, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const d of [-6, 6]) {
      const o = this.c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = d;
      o.connect(b);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    b.connect(g).connect(this.pump);
    if (wet) g.connect(this.echo);
  }
  private pad(f: number, t: number, dur: number, g0: number, cut: number): void {
    const b = this.c.createBiquadFilter();
    b.type = 'lowpass';
    b.frequency.value = cut;
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(g0, t + dur * 0.25);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const d of [-9, 8]) {
      const o = this.c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = d;
      o.connect(b);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    b.connect(g).connect(this.pump);
  }
}
