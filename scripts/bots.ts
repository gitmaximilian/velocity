import type { Difficulty } from '../src/core/types';
import { duel } from '../tests/helpers';

/** How long somebody who keeps moving survives in the open: `npm run bots`. */
for (const d of ['recruit', 'mercenary', 'veteran'] as Difficulty[])
  for (const bots of [1, 3]) {
    const row = [8, 15, 28].map((m) => {
      const t = Array.from({ length: 24 }, (_, i) => duel(d, bots, m, i + 1)).sort((a, b) => a - b);
      return `${m} m: ${t[12].toFixed(1)} s (${t[4].toFixed(1)} to ${t[20].toFixed(1)})`;
    });
    console.log(`${d.padEnd(10)} ${bots} bot${bots > 1 ? 's' : ' '}  ${row.join('   ')}`);
  }
