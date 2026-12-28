import { sculpt, type Level, type Shape } from './sculpt';

/** Makes bodies beside the game, so the menu stays smooth. */
const me = self as unknown as {
  onmessage: ((e: MessageEvent<{ who: Shape; level: Level }>) => void) | null;
  postMessage(m: unknown, t: Transferable[]): void;
};
me.onmessage = ({ data: { who, level } }) => {
  const body = sculpt(who, level);
  me.postMessage(
    { who, level, body },
    Object.values(body).map((a) => a.buffer as ArrayBuffer)
  );
};
