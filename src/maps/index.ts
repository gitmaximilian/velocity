import type { MapId, PlayableMapId } from '../core/types';
import type { MapDefinition } from './MapTypes';
import { MAP_ACADEMY } from './mapAcademy';
import { MAP_BELFRY } from './mapBelfry';
import { MAP_DAM } from './mapDam';
import { MAP_GEMEINDEBAU } from './mapGemeindebau';
import { MAP_GLASSHOUSE } from './mapGlasshouse';
import { MAP_METRO } from './mapMetro';
import { MAP_PIER } from './mapPier';
import { MAP_RANGE } from './mapRange';
import { MAP_SKYDECK } from './mapSkydeck';
import { MAP_SUMMIT } from './mapSummit';
import { MAP_VELODROME } from './mapVelodrome';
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
  velodrome: MAP_VELODROME,
  glasshouse: MAP_GLASSHOUSE,
  dam: MAP_DAM,
  academy: MAP_ACADEMY,
  range: MAP_RANGE,
};
export const PLAYABLE: readonly PlayableMapId[] = [
  'gemeindebau',
  'metro',
  'summit',
  'yard',
  'skydeck',
  'pier',
  'velodrome',
  'glasshouse',
  'dam',
  'belfry',
];

let custom: MapDefinition | null = null;
/** Registers the map from the editor. */
export function setCustomMap(def: MapDefinition | null): void {
  custom = def;
}
export function getMap(id: MapId): MapDefinition {
  if (id === 'custom') return custom ?? MAP_YARD;
  return MAPS[id];
}
