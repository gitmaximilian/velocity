import type { MapId } from '../core/types';

/** Every map owns one loud colour. Orange is not among them: it marks routes. */
export interface Accent {
  main: number;
  /** Same colour in shade, for large areas next to white. */
  deep: number;
  light: number;
}
const ACCENTS: Record<MapId, Accent> = {
  yard: { main: 0xffc814, deep: 0x232c36, light: 0xffe487 },
  skydeck: { main: 0x14b8dc, deep: 0x0a5c80, light: 0x9fe4f4 },
  pier: { main: 0x1f4fd6, deep: 0x12295e, light: 0x9dbcf5 },
  gemeindebau: { main: 0xb7472f, deep: 0x7e2c20, light: 0xf3dfbd },
  metro: { main: 0x0f9a68, deep: 0x0b5a45, light: 0xa5e2c8 },
  summit: { main: 0x7a5ae0, deep: 0x3c2f84, light: 0xcfc4fb },
  academy: { main: 0xff4b1f, deep: 0x232c36, light: 0xffd2c4 },
  custom: { main: 0x2f5bff, deep: 0x232c36, light: 0xb4c5ff },
};
export const accentOf = (id: MapId): Accent => ACCENTS[id];
