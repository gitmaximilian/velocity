import { MAPS, setCustomMap } from '../src/maps';
import type { MapDefinition } from '../src/maps/MapTypes';

/** The yard with three owls, the stand of the bow and the big bell. Loaded as the map `custom`. */
export function owlYard(): MapDefinition {
  const { zones, playerSpawns } = MAPS.yard;
  const z = zones.map((q) => [q.x, q.y, q.z] as [number, number, number]);
  const s = playerSpawns;
  const def: MapDefinition = {
    ...MAPS.yard,
    id: 'custom',
    owls: (['grip', 'limbs', 'tip'] as const).map((id, i) => ({
      id,
      at: z[i],
      r: 5,
      perch: [z[i][0], z[i][1] + 4, z[i][2] - 5],
      yaw: 0,
    })),
    bowStand: { p: [s[0].x, s[0].y, s[0].z], yaw: 0 },
    bell: { p: [s[1].x, s[1].y + 12, s[1].z], from: [s[1].x, s[1].y, s[1].z] },
    chimes: z.map(([x, y, w]) => ({ p: [x, y + 3, w], drop: 1 })),
  };
  setCustomMap(def);
  return def;
}
