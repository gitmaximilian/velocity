import type { ModeId } from '../core/types';
import type { Mode } from './Mode';
import { Night } from './night';
import { Domination, Duel, Elimination, Ffa, GunLadder, Tdm } from './pvp';
import { ShootingRange } from './range';
import { Solo } from './solo';

export function createMode(id: ModeId): Mode {
  switch (id) {
    case 'ffa':
      return new Ffa();
    case 'tdm':
      return new Tdm();
    case 'domination':
      return new Domination();
    case 'gunladder':
      return new GunLadder();
    case 'duel':
      return new Duel();
    case 'elimination':
      return new Elimination();
    case 'zombies':
      return new Night();
    case 'range':
      return new ShootingRange();
    default:
      return new Solo(id);
  }
}
