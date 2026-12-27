import type { WeaponId } from '../../core/types';
import type { Gun, Spec } from './Gun';
import { anvil, breaker, mule, rook, stub } from './heavy';
import { condor, heron, lance, pike } from './precision';
import { hammer, kestrel, lynx, triton } from './rifles';
import { fang, finch, jay, raven } from './sidearms';
import { sable, swift, vesper, wasp } from './smgs';

export const GUNS: Record<WeaponId, (g: Gun) => Spec> = {
  kestrel,
  hammer,
  triton,
  lynx,
  wasp,
  vesper,
  sable,
  swift,
  breaker,
  rook,
  mule,
  anvil,
  pike,
  heron,
  condor,
  lance,
  finch,
  raven,
  fang,
  jay,
  stub,
};
