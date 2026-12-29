import type { Gun, Spec } from './Gun';
import { encore } from './wonders';

export function nocturne(g: Gun): Spec {
  return encore(g);
}
