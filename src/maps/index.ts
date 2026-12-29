import type { MapId, PlayableMapId } from '../core/types';
import type { MapDefinition } from './MapTypes';
import { MAP_ACADEMY } from './mapAcademy';
import { MAP_BELFRY } from './mapBelfry';
import { MAP_GEMEINDEBAU } from './mapGemeindebau';
import { MAP_METRO } from './mapMetro';
import { MAP_PIER } from './mapPier';
import { MAP_SKYDECK } from './mapSkydeck';
import { MAP_SUMMIT } from './mapSummit';
import { MAP_YARD } from './mapYard';

export const MAPS: Record<Exclude<MapId, 'custom'>, MapDefinition> = {
  yard: MAP_YARD,
  skydeck: MAP_SKYDECK,
  pier: MAP_PIER,
  gemeindebau: MAP_GEMEINDEBAU,
  metro: MAP_METRO,
  summit: MAP_SUMMIT,
  belfry: MAP_BELFRY,
  // Stand-ins until each of them is built. They join PLAYABLE when they are done
  velodrome: { ...MAP_YARD, id: 'velodrome' },
  glasshouse: { ...MAP_YARD, id: 'glasshouse' },
  dam: { ...MAP_YARD, id: 'dam' },
  academy: MAP_ACADEMY,
};
export const PLAYABLE: readonly PlayableMapId[] = ['gemeindebau', 'metro', 'summit', 'belfry', 'yard', 'skydeck', 'pier'];

let custom: MapDefinition | null = null;
/** Registers the map from the editor. */
export function setCustomMap(def: MapDefinition | null): void {
  custom = def;
}
export function getMap(id: MapId): MapDefinition {
  if (id === 'custom') return custom ?? MAP_YARD;
  return MAPS[id];
}
