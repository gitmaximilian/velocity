import { computeStats, timeToKill } from '../src/weapons/Gunsmith';
import { defaultAttachments, WEAPON_ORDER } from '../src/weapons/WeaponDefs';

const dist = [5, 15, 30, 50];
console.log(['weapon'.padEnd(16), ...dist.map((d) => `${d} m`.padStart(8))].join(''));
for (const id of WEAPON_ORDER) {
  const s = computeStats(id, defaultAttachments(id));
  console.log([s.base.name.padEnd(16), ...dist.map((d) => `${Math.round(timeToKill(s, d) * 1000)} ms`.padStart(8))].join(''));
}
