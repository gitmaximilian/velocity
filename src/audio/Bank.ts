import { Rng } from '../core/Rng';
import { peakOf, RATE, Sketch } from './Sketch';

export interface Recipe {
  sec: number;
  /** Different versions, so repeats do not sound like a machine. */
  takes?: number;
  /** Paints once per ear. */
  stereo?: boolean;
  /** Goes round without a seam. Says what it mostly consists of. */
  loop?: 'noise' | 'tone';
  paint(s: Sketch, ch: number): unknown;
}

function seedOf(key: string, take: number, ch: number): number {
  let h = 2166136261 + take * 977 + ch * 7919;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h;
}
/** The samples of one version. Pure, so it can be measured without a browser. */
export function render(key: string, r: Recipe, take = 0): Float32Array<ArrayBuffer>[] {
  const over = r.loop ? Math.min(0.3, r.sec * 0.2) : 0;
  const ears = Array.from({ length: r.stereo ? 2 : 1 }, (_, ch) => {
    const s = new Sketch(r.sec + over, new Rng(seedOf(key, take, ch)));
    r.paint(s, ch);
    return r.loop ? s.seamless(over, r.loop) : s.faded();
  });
  const top = Math.max(...ears.map(peakOf));
  if (top > 0.98) for (const d of ears) for (let i = 0; i < d.length; i++) d[i] *= 0.98 / top;
  return ears;
}

/** Keeps every finished sound. Made ahead in small slices, or at once when needed earlier. */
export class Bank {
  private done = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>();
  private queue: [key: string, take: number][] = [];
  constructor(private recipes: Record<string, Recipe>) {}

  get(key: string): AudioBuffer {
    const list = this.done.get(key);
    if (!list) return this.make(key, 0);
    if (list.length === 1) return list[0];
    // Never the same version twice in a row
    const n = ((this.last.get(key) ?? 0) + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    this.last.set(key, n);
    return list[n];
  }

  /** Works through all recipes in the given order, a few milliseconds at a time. */
  warm(slice = 4): void {
    const all = Object.entries(this.recipes);
    // First one version of everything, then the others
    for (let take = 0; take < 4; take++) for (const [key, r] of all) if (take < (r.takes ?? 1)) this.queue.push([key, take]);
    const work = () => {
      const end = performance.now() + slice;
      while (this.queue.length && performance.now() < end) {
        const [key, take] = this.queue.shift()!;
        if ((this.done.get(key)?.length ?? 0) <= take) this.make(key, take);
      }
      if (this.queue.length) window.setTimeout(work, 12);
    };
    work();
  }

  private make(key: string, take: number): AudioBuffer {
    const ears = render(key, this.recipes[key], take);
    const b = new AudioBuffer({ numberOfChannels: ears.length, length: ears[0].length, sampleRate: RATE });
    ears.forEach((d, ch) => b.copyToChannel(d, ch));
    const list = this.done.get(key);
    if (list) list.push(b);
    else this.done.set(key, [b]);
    return b;
  }
}
