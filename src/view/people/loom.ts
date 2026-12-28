import type { Look } from './parts';
import { sculpt, type Level } from './sculpt';

/** Makes bodies beside the game, so the menu stays smooth. */
const me = self as unknown as {
  onmessage: ((e: MessageEvent<{ who: Look; level: Level }>) => void) | null;
  postMessage(m: unknown, t: Transferable[]): void;
};
me.onmessage = ({ data: { who, level } }) => {
  const body = sculpt(who, level);
  me.postMessage(
    { who, level, body },
    Object.values(body).map((a) => a.buffer as ArrayBuffer)
  );
};
