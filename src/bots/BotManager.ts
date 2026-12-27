import * as THREE from 'three';
import type { Difficulty, MpSubMode } from '../core/EventBus';
import type { MapDefinition } from '../maps/MapTypes';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { HitboxTarget } from '../physics/Raycaster';
import type { BotRole } from './BotMesh';
import { BotOperator, type BotShotOutput } from './BotOperator';

const BOT_CALLSIGNS = [
  'KILO-2',
  'VANGUARD-4',
  'SPECTRE-7',
  'APEX-9',
  'FALCON-3',
  'RAVEN-6',
];

export class BotManager {
  public bots: BotOperator[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  clear(): void {
    for (const b of this.bots) b.dispose(this.scene);
    this.bots = [];
  }

  spawnBots(count: number, map: MapDefinition, subMode: MpSubMode): void {
    this.clear();
    const roles: BotRole[] = ['breacher', 'rifleman', 'sniper', 'breacher', 'rifleman', 'sniper'];
    for (let i = 0; i < count; i++) {
      const role = roles[i % roles.length];
      // In team mode, up to 1 ally bot if count >= 4, rest are enemies
      const isFriendly = subMode === 'team' && count >= 4 && i === count - 1;
      const team: 0 | 1 = isFriendly ? 0 : 1;
      const bot = new BotOperator(
        `bot_${i}`,
        BOT_CALLSIGNS[i % BOT_CALLSIGNS.length],
        role,
        team,
        isFriendly,
        this.scene
      );
      const pool = isFriendly ? map.playerSpawns : map.enemySpawns;
      const sp = pool[i % pool.length];
      bot.spawn(sp, map);
      this.bots.push(bot);
    }
  }

  getHitboxes(subMode: MpSubMode): HitboxTarget[] {
    const out: HitboxTarget[] = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!b.alive) continue;
      if (subMode === 'team' && b.team === 0) continue;
      out.push(b.getHitbox());
    }
    return out;
  }

  damageBot(id: string, amount: number): { killed: boolean; bot: BotOperator | null } {
    const bot = this.bots.find((b) => b.id === id) ?? null;
    if (!bot) return { killed: false, bot: null };
    const res = bot.takeDamage(amount);
    return { killed: res.killed, bot };
  }

  update(
    dt: number,
    nowSec: number,
    playerPos: THREE.Vector3,
    playerSpeedMs: number,
    playerSlidingOrDiving: boolean,
    playerAlive: boolean,
    world: CollisionWorld,
    map: MapDefinition,
    difficulty: Difficulty,
    subMode: MpSubMode
  ): BotShotOutput[] {
    const shots: BotShotOutput[] = [];
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      const isEnemy = subMode === 'ffa' || b.team !== 0;
      const shot = b.update(
        dt,
        nowSec,
        playerPos,
        playerSpeedMs,
        playerSlidingOrDiving,
        playerAlive,
        world,
        map,
        difficulty,
        isEnemy
      );
      if (shot) shots.push(shot);
    }
    return shots;
  }
}
