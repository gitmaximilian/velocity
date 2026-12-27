import { Rng } from '../core/Rng';

/** The context runs at this rate too, so prepared sounds and rooms fit without conversion. */
export const RATE = 48000;

const WHITE = new Float32Array(RATE * 2);
const whiteRng = new Rng(7);
for (let i = 0; i < WHITE.length; i++) WHITE[i] = whiteRng.next() * 2 - 1;

const SINE = new Float32Array(4097);
for (let i = 0; i < SINE.length; i++) SINE[i] = Math.sin((i / 4096) * Math.PI * 2);

/** Levels fall by 60 dB over a given length. */
const FALL = Math.log(1000);
/** Swept values are refreshed every so many samples. */
const BLOCK = 32;

export interface NoiseShape {
  type?: 'band' | 'low' | 'high';
  q?: number;
  attack?: number;
}

/** A mono strip of samples to paint on. Times in seconds, frequencies in hertz. */
export class Sketch {
  readonly d: Float32Array;
  constructor(
    sec: number,
    readonly rng: Rng
  ) {
    this.d = new Float32Array(Math.ceil(sec * RATE));
  }

  /** Filtered noise. Gain is evened out for bandwidth, so narrow and wide bands compare. */
  noise(at: number, dur: number, f0: number, f1: number, gain: number, { type = 'band', q = 0.8, attack = 0.0006 }: NoiseShape = {}): this {
    const { d } = this;
    const i0 = Math.floor(at * RATE);
    const n = Math.min(d.length - i0, Math.floor((attack + dur) * RATE));
    const rise = Math.max(1, attack * RATE);
    const fall = Math.exp(-FALL / (dur * RATE));
    // The sweep is over when half of the sound is, the rest is too quiet to hear it
    const sweep = Math.pow(f1 / f0, BLOCK / (dur * 0.5 * RATE));
    const width = type === 'high' ? RATE / 2 - f0 : f0 * (type === 'low' ? 1.57 : 1.57 / q);
    const norm = gain / Math.sqrt(Math.min(1, width / (RATE / 2)));
    const k = 1 / (type === 'band' ? q : 0.8);
    let from = this.rng.int(WHITE.length);
    let f = f0;
    let env = 1;
    let a1 = 0;
    let a2 = 0;
    let a3 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      if (i % BLOCK === 0) {
        const g = Math.tan((Math.PI * Math.min(f, RATE * 0.45)) / RATE);
        a1 = 1 / (1 + g * (g + k));
        a2 = g * a1;
        a3 = g * a2;
        if (i < dur * 0.5 * RATE) f *= sweep;
      }
      const x = WHITE[from];
      if (++from === WHITE.length) from = 0;
      const v3 = x - s2;
      const v1 = a1 * s1 + a2 * v3;
      const v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1;
      s2 = 2 * v2 - s2;
      if (i >= rise) env *= fall;
      const y = type === 'band' ? v1 * k : type === 'low' ? v2 : x - k * v1 - v2;
      d[i0 + i] += y * norm * (i < rise ? i / rise : env);
    }
    return this;
  }

  /** A gliding sine. */
  tone(at: number, dur: number, f0: number, f1: number, gain: number, attack = 0.0015): this {
    const { d } = this;
    const i0 = Math.floor(at * RATE);
    const n = Math.min(d.length - i0, Math.floor((attack + dur) * RATE));
    const rise = Math.max(1, attack * RATE);
    const fall = Math.exp(-FALL / (dur * RATE));
    const glide = Math.pow(f1 / f0, BLOCK / (dur * 0.5 * RATE));
    let f = f0;
    let env = 1;
    let ph = 0;
    for (let i = 0; i < n; i++) {
      if (i % BLOCK === 0 && i < dur * 0.5 * RATE) f *= glide;
      ph += f / RATE;
      ph -= Math.floor(ph);
      if (i >= rise) env *= fall;
      const x = ph * 4096;
      const j = x | 0;
      d[i0 + i] += (SINE[j] + (SINE[j + 1] - SINE[j]) * (x - j)) * gain * (i < rise ? i / rise : env);
    }
    return this;
  }

  /** Struck solid thing: partials that are not multiples of each other. */
  strike(at: number, hz: number, dur: number, gain: number, partials: readonly number[] = METAL): this {
    partials.forEach((p, i) =>
      this.tone(at, dur / (1 + i * 0.35), hz * p * this.rng.range(0.985, 1.015), hz * p, gain / (1 + i * 0.5), 0.0002)
    );
    return this;
  }

  /** Pressure wave of a blast: up at once, then below zero, then back. */
  wave(at: number, dur: number, gain: number): this {
    const i0 = Math.floor(at * RATE);
    const n = Math.min(this.d.length - i0, Math.floor(dur * 7 * RATE));
    for (let i = 0; i < n; i++) {
      const t = i / RATE / dur;
      this.d[i0 + i] += (1 - t) * Math.exp(-t) * gain * Math.min(1, i / 4);
    }
    return this;
  }

  /** Many little grains: debris, embers, gravel, links of a belt. */
  grains(at: number, dur: number, count: number, lo: number, hi: number, gain: number, grain = 0.012): this {
    for (let i = 0; i < count; i++) {
      const k = this.rng.next();
      const f = this.rng.range(lo, hi);
      this.noise(at + k * dur, grain * this.rng.range(0.6, 1.6), f, f * 0.8, gain * (1 - k * 0.6) * this.rng.range(0.35, 1), { q: 3 });
    }
    return this;
  }

  /** Buzzing throat behind two vowels that glide. */
  throat(at: number, dur: number, hz: number, bend: number, gain: number): this {
    const { d } = this;
    const i0 = Math.floor(at * RATE);
    const n = Math.min(d.length - i0, Math.floor(dur * RATE));
    const flutter = this.rng.range(23, 35);
    let ph = 0;
    for (const [a, b] of [
      [620, 360],
      [1150, 820],
    ]) {
      let s1 = 0;
      let s2 = 0;
      let g = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        if (i % BLOCK === 0) g = Math.tan((Math.PI * (a + (b - a) * k)) / RATE);
        const glide = k < 0.5 ? 1 + (bend - 1) * k * 2 : bend + (0.7 - bend) * (k * 2 - 1);
        ph += (hz * glide * (1 + 0.22 * SINE[((i * flutter * 4096) / RATE) & 4095])) / RATE;
        ph -= Math.floor(ph);
        const v3 = ph * 2 - 1 - s2;
        const a1 = 1 / (1 + g * (g + 0.2));
        const v1 = a1 * (s1 + g * v3);
        const v2 = s2 + g * v1;
        s1 = 2 * v1 - s1;
        s2 = 2 * v2 - s2;
        d[i0 + i] += v1 * 0.2 * gain * Math.min(1, k * 5) * Math.exp(-Math.max(0, k - 0.2) * 5);
      }
    }
    return this;
  }

  /** Soft saturation: denser and louder without higher peaks. */
  drive(k: number): this {
    const { d } = this;
    const g = k / (peakOf(d) || 1);
    for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * g);
    return this;
  }

  scale(g: number): this {
    for (let i = 0; i < this.d.length; i++) this.d[i] *= g;
    return this;
  }

  /** Scales to a loudness and rounds off whatever would stick out. */
  loud(db: number): this {
    const { d } = this;
    for (let pass = 0; pass < 3; pass++) {
      this.scale(Math.pow(10, (db - loudness(d)) / 20));
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i]);
        if (a > 0.7) d[i] = Math.sign(d[i]) * (0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
      }
    }
    return this;
  }

  /** Blends the end into the start, so the sound can go round. Tones line up and add, noise does not, so the curves differ. */
  seamless(over: number, kind: 'noise' | 'tone'): Float32Array<ArrayBuffer> {
    const n = Math.floor(over * RATE);
    const len = this.d.length - n;
    const out = new Float32Array(this.d.subarray(0, len));
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const up = kind === 'tone' ? k : Math.sqrt(k);
      const down = kind === 'tone' ? 1 - k : Math.sqrt(1 - k);
      out[i] = this.d[i] * up + this.d[len + i] * down;
    }
    return out;
  }

  /** No step at either end, so nothing clicks. */
  faded(): Float32Array<ArrayBuffer> {
    const { d } = this;
    const n = Math.min(d.length, Math.floor(RATE * 0.008));
    for (let i = 0; i < n; i++) d[d.length - 1 - i] *= i / n;
    d[0] = 0;
    return d as Float32Array<ArrayBuffer>;
  }
}

export const METAL: readonly number[] = [1, 1.47, 2.09, 2.56, 3.39];
export const HOLLOW: readonly number[] = [1, 1.58, 2.24];

export function peakOf(d: Float32Array): number {
  let m = 0;
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > m) m = a;
  }
  return m;
}

/** Loudest 100 ms in dB, with less weight on the lows, the way an ear hears it. */
export function loudness(d: Float32Array): number {
  const win = Math.floor(RATE * 0.1);
  const step = Math.floor(win / 10);
  const cut = Math.exp((-2 * Math.PI * 150) / RATE);
  const shelf = Math.exp((-2 * Math.PI * 1500) / RATE);
  const sums = new Float64Array(Math.ceil(d.length / step) + 10);
  let low = 0;
  let mid = 0;
  for (let i = 0; i < d.length; i++) {
    low += (d[i] - low) * (1 - cut);
    const x = d[i] - low;
    mid += (x - mid) * (1 - shelf);
    const y = x + (x - mid) * 0.6;
    sums[Math.floor(i / step)] += y * y;
  }
  let best = 1e-12;
  for (let i = 0; i + 10 <= sums.length; i++) {
    let s = 0;
    for (let j = 0; j < 10; j++) s += sums[i + j];
    if (s > best) best = s;
  }
  return 10 * Math.log10(best / win);
}
