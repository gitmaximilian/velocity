import type { MapId, PlayableMapId } from '../core/EventBus';
import { MAP_ACADEMY } from './mapAcademy';
import { MAP_CARGO_DOCKS } from './mapCargoDocks';
import { MAP_GEMEINDEBAU } from './mapGemeindebau';
import { MAP_HIGHRISE } from './mapHighrise';
import { MAP_SHOOT_HOUSE } from './mapShootHouse';
import type { MapDefinition } from './MapTypes';

export const MAP_ORDER: PlayableMapId[] = ['shoot_house', 'highrise', 'cargo_docks', 'gemeindebau'];

export const MAP_DEFS: Record<MapId, MapDefinition> = {
  shoot_house: MAP_SHOOT_HOUSE,
  highrise: MAP_HIGHRISE,
  cargo_docks: MAP_CARGO_DOCKS,
  gemeindebau: MAP_GEMEINDEBAU,
  academy: MAP_ACADEMY,
};
