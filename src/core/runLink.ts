import { cleanName } from './Storage';
import { PLAYABLE } from '../maps';
import type { PlayableMapId } from './types';

/** A run of someone else, taken from a link. */
export interface Rival {
  map: PlayableMapId;
  name: string;
  time: number;
  path: number[];
}
const MAX_POINTS = 10 * 240;

async function pump(data: Uint8Array<ArrayBuffer>, via: CompressionStream | DecompressionStream, limit: number): Promise<Uint8Array> {
  const reader = new Blob([data]).stream().pipeThrough(via).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > limit) throw new Error('too long');
    parts.push(value);
  }
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** The whole run fits into the link: steps in centimetres, compressed. Nothing is stored anywhere. */
export async function encodeRun(r: Rival): Promise<string> {
  const v = new DataView(new ArrayBuffer(r.path.length * 2));
  r.path.forEach((p, i) => v.setInt16(i * 2, Math.round(p * 100) - (i > 2 ? Math.round(r.path[i - 3] * 100) : 0), true));
  const z = await pump(new Uint8Array(v.buffer), new CompressionStream('deflate-raw'), 1e6);
  const b64 = btoa(Array.from(z, (b) => String.fromCharCode(b)).join(''))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return ['1', r.map, Math.round(r.time * 100), encodeURIComponent(r.name).replace(/\./g, '%2E'), b64].join('.');
}
/** Links come from strangers: anything odd gives null. */
export async function decodeRun(s: string): Promise<Rival | null> {
  try {
    const [v, map, time, name, b64] = s.split('.');
    const t = Number(time) / 100;
    if (v !== '1' || !PLAYABLE.includes(map as PlayableMapId) || !(t > 3 && t < 600) || !b64 || b64.length > 60_000) return null;
    const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
    const raw = await pump(
      Uint8Array.from(bin, (c) => c.charCodeAt(0)),
      new DecompressionStream('deflate-raw'),
      MAX_POINTS * 6
    );
    if (raw.length < 60 || raw.length % 6) return null;
    const d = new DataView(raw.buffer);
    const path: number[] = [];
    const at = [0, 0, 0];
    for (let i = 0; i < raw.length / 2; i++) {
      at[i % 3] += d.getInt16(i * 2, true);
      if (Math.abs(at[i % 3]) > 20_000) return null;
      path.push(at[i % 3] / 100);
    }
    return { map: map as PlayableMapId, name: cleanName(decodeURIComponent(name)), time: t, path };
  } catch {
    return null;
  }
}
