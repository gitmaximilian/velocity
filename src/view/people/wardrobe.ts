import type * as THREE from 'three';
import { geometry } from './dress';
import { sculpt, type Body, type Level, type Shape } from './sculpt';

const ready = new Map<string, THREE.BufferGeometry>();
const wait = new Map<string, { done: Promise<void>; end: () => void }>();
let hands: Worker[] = [];
const jobs: { who: Shape; level: Level }[] = [];
const idle: Worker[] = [];
const key = (who: Shape, level: Level): string => who + level;

function keep(who: Shape, level: Level, b: Body): void {
  const k = key(who, level);
  if (!ready.has(k)) ready.set(k, geometry(b));
  wait.get(k)?.end();
}
function next(w: Worker): void {
  const j = jobs.shift();
  if (j) w.postMessage(j);
  else idle.push(w);
}
function hire(): void {
  if (hands.length || typeof Worker === 'undefined') return;
  const n = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 4) / 2.5)));
  hands = Array.from({ length: n }, () => {
    const w = new Worker(new URL('./loom.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ who: Shape; level: Level; body: Body }>) => {
      keep(e.data.who, e.data.level, e.data.body);
      next(w);
    };
    // Without helpers the bodies are made on the spot
    w.onerror = () => {
      hands = [];
      idle.length = jobs.length = 0;
      for (const v of wait.values()) v.end();
    };
    idle.push(w);
    return w;
  });
}

/** Has bodies made in the background. Resolves when all of them are there. */
export async function order(looks: readonly Shape[], fine: boolean): Promise<void> {
  hire();
  const all: Promise<void>[] = [];
  for (const level of fine ? ([1, 2, 0] as const) : ([1, 2] as const))
    for (const who of looks) {
      const k = key(who, level);
      if (ready.has(k)) continue;
      let w = wait.get(k);
      if (!w) {
        let end = (): void => {};
        const done = new Promise<void>((r) => (end = r));
        wait.set(k, (w = { done, end }));
        if (hands.length) jobs.push({ who, level });
        else end();
      }
      all.push(w.done);
    }
  while (jobs.length && idle.length) next(idle.pop()!);
  await Promise.all(all);
}

/** The body for a distance, or the closest one that is already there. */
export function bodyFor(who: Shape, level: Level): THREE.BufferGeometry {
  for (const l of [level, 1, 2, 0] as const) {
    const g = ready.get(key(who, l));
    if (g) return g;
  }
  keep(who, 1, sculpt(who, 1));
  return ready.get(key(who, 1))!;
}
