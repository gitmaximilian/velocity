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

export interface Painted {
  key: string;
  take: number;
  ears: Float32Array<ArrayBuffer>[];
}
/** All versions of all recipes: first one of everything, then the others. */
export function* orders(recipes: Record<string, Recipe>): Generator<[key: string, take: number]> {
  for (let take = 0; take < 4; take++) for (const [key, r] of Object.entries(recipes)) if (take < (r.takes ?? 1)) yield [key, take];
}

/** Keeps every finished sound. Made ahead in small slices, or at once when needed earlier. */
export class Bank {
  private done = new Map<string, AudioBuffer[]>();
  private last = new Map<string, number>();
  private started = false;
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

  /**
   * Has everything painted by a worker, so that no picture waits for it. Without one it is done here, a few milliseconds
   * at a time. Can start before the first click: finished samples need no running sound.
   */
  ahead(): void {
    if (this.started) return;
    this.started = true;
    let w: Worker;
    try {
      w = new Worker(new URL('./painter.ts', import.meta.url), { type: 'module' });
    } catch {
      this.warm();
      return;
    }
    w.onerror = () => {
      w.terminate();
      this.warm();
    };
    w.onmessage = (e: MessageEvent<Painted | null>) => {
      if (!e.data) w.terminate();
      else this.take(e.data);
    };
  }
  /** One finished version. What was needed earlier has been made here already. */
  take({ key, take, ears }: Painted): void {
    if (key in this.recipes && (this.done.get(key)?.length ?? 0) <= take) this.keep(key, ears);
  }

  /** Works through all recipes in the given order, a few milliseconds at a time. */
  warm(slice = 4): void {
    this.queue.push(...orders(this.recipes));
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
    return this.keep(key, render(key, this.recipes[key], take));
  }
  private keep(key: string, ears: Float32Array<ArrayBuffer>[]): AudioBuffer {
    const b = new AudioBuffer({ numberOfChannels: ears.length, length: ears[0].length, sampleRate: RATE });
    ears.forEach((d, ch) => b.copyToChannel(d, ch));
    const list = this.done.get(key);
    if (list) list.push(b);
    else this.done.set(key, [b]);
    return b;
  }
}
