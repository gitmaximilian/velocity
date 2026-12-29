import type { WeaponId } from '../../core/types';
import type { Gun, Spec } from './Gun';
import { flurry, lumen, quill } from './bonus';
import { torrent, gavel, bison, racket, stump } from './heavy';
import { monarch, tally, sparrow, meridian } from './precision';
import { karst, argon, hush, trident } from './rifles';
import { stitch, pip, trey, nightjar, baron } from './sidearms';
import { nocturne } from './bow';
import { encore, firstfrost, pinball, tramline, undertow } from './wonders';
import { reel, zip, thud, dart } from './smgs';

export const GUNS: Record<WeaponId, (g: Gun) => Spec> = {
  argon,
  karst,
  trident,
  hush,
  dart,
  thud,
  reel,
  zip,
  gavel,
  racket,
  bison,
  torrent,
  meridian,
  tally,
  monarch,
  sparrow,
  pip,
  nightjar,
  baron,
  stitch,
  trey,
  stump,
  flurry,
  lumen,
  quill,
  undertow,
  tramline,
  firstfrost,
  pinball,
  encore,
  nocturne,
};
