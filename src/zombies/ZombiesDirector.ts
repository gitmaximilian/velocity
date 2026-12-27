import * as THREE from 'three';
import { EventBus } from '../core/EventBus';
import type { MapDefinition, ZombieStationDef } from '../maps/MapTypes';
import { CollisionWorld } from '../physics/CollisionWorld';
import type { HitboxTarget } from '../physics/Raycaster';
import { ZombieAgent } from './ZombieAgent';
import type { ZombieClass } from './ZombieMesh';
import { STATION_META, ZombieStationProps, type PowerUpType } from './ZombieStations';

export interface PlayerPerks {
  jugger: boolean;
  speed: boolean;
  doubleTap: boolean;
  staminUp: boolean;
}

export class ZombiesDirector {
  public active = false;
  public round = 1;
  public points = 500;
  public zombies: ZombieAgent[] = [];
  public remainingToSpawn = 0;
  public intermissionTimer = 0;
  public perks: PlayerPerks = { jugger: false, speed: false, doubleTap: false, staminUp: false };

  public instaKillTimer = 0;
  public doublePointsTimer = 0;

  public stationProps: ZombieStationProps;
  private spawnTimer = 0;
  private zombieCounter = 0;
  private playerCount = 1;
  private scene: THREE.Scene;
  private events: EventBus;

  public onPowerUpTriggered?: (type: PowerUpType) => void;
  public onExploderBlast?: (pos: THREE.Vector3) => void;

  constructor(scene: THREE.Scene, events: EventBus) {
    this.scene = scene;
    this.events = events;
    this.stationProps = new ZombieStationProps(scene);
  }

  start(map: MapDefinition, playerCount = 1): void {
    this.clear();
    this.active = true;
    this.playerCount = Math.max(1, Math.min(4, playerCount));
    this.round = 1;
    this.points = 500;
    this.perks = { jugger: false, speed: false, doubleTap: false, staminUp: false };
    this.instaKillTimer = 0;
    this.doublePointsTimer = 0;
    this.stationProps.buildStations(map.zombieStations);
    this.beginRound(1);
    this.events.emit('pointsChanged', { total: this.points, delta: 0, reason: '' });
  }

  clear(): void {
    this.active = false;
    for (const z of this.zombies) z.dispose();
    this.zombies = [];
    this.stationProps.clear();
  }

  getAliveCount(): number {
    let n = this.remainingToSpawn;
    for (const z of this.zombies) if (z.alive) n++;
    return n;
  }

  awardPoints(baseAmount: number, reason: string): void {
    const mult = this.doublePointsTimer > 0 ? 2 : 1;
    const delta = baseAmount * mult;
    this.points += delta;
    this.events.emit('pointsChanged', { total: this.points, delta, reason });
  }

  getHitboxes(): HitboxTarget[] {
    const out: HitboxTarget[] = [];
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].alive) out.push(this.zombies[i].getHitbox());
    }
    return out;
  }

  damageZombie(
    id: string,
    damage: number,
    isHeadshot: boolean
  ): { killed: boolean; armorBroken: boolean; zombie: ZombieAgent | null } {
    const z = this.zombies.find((item) => item.id === id) ?? null;
    if (!z || !z.alive) return { killed: false, armorBroken: false, zombie: null };

    const res = z.takeDamage(damage, isHeadshot);
    if (!res.killed) {
      this.awardPoints(10, '');
    } else {
      this.awardPoints(isHeadshot ? 115 : 90, isHeadshot ? 'KOPFTREFFER' : 'ELIMINIERT');
      if (res.exploded) {
        this.detonateExploder(z.position);
      }
      // ~12% Power-Up drop chance
      if (Math.random() < 0.12) {
        const pool: PowerUpType[] = ['max_ammo', 'insta_kill', 'double_points', 'nuke'];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        this.stationProps.spawnPowerUp(chosen, z.position);
      }
    }
    return { killed: res.killed, armorBroken: res.armorBroken, zombie: z };
  }

  getStationCost(station: ZombieStationDef, currentPapTier: number): number {
    if (station.kind === 'pack_a_punch') {
      if (currentPapTier === 0) return 2500;
      if (currentPapTier === 1) return 5000;
      if (currentPapTier === 2) return 10000;
      return 0;
    }
    return STATION_META[station.kind].cost;
  }

  getStationPrompt(
    playerPos: THREE.Vector3,
    currentPapTier: number
  ): { station: ZombieStationDef; text: string; affordable: boolean } | null {
    const st = this.stationProps.findNearestStation(playerPos);
    if (!st) return null;
    const meta = STATION_META[st.kind];
    if (st.kind === 'pack_a_punch' && currentPapTier >= 3) {
      return { station: st, text: 'Pack-a-Punch MAX (Stufe III)', affordable: false };
    }
    if (
      (st.kind === 'perk_jugger' && this.perks.jugger) ||
      (st.kind === 'perk_speed' && this.perks.speed) ||
      (st.kind === 'perk_doubletap' && this.perks.doubleTap) ||
      (st.kind === 'perk_staminup' && this.perks.staminUp)
    ) {
      return { station: st, text: `${meta.label} bereits aktiv`, affordable: false };
    }
    const cost = this.getStationCost(st, currentPapTier);
    const tierSuffix = st.kind === 'pack_a_punch' ? ` Stufe ${currentPapTier + 1}` : '';
    return {
      station: st,
      text: `[F] ${meta.label}${tierSuffix} · ${cost.toLocaleString('de-DE')} Pkt.`,
      affordable: this.points >= cost,
    };
  }

  trySpend(cost: number): boolean {
    if (this.points < cost) return false;
    this.points -= cost;
    this.events.emit('pointsChanged', { total: this.points, delta: -cost, reason: 'KAUF' });
    return true;
  }

  triggerNuke(): void {
    for (const z of this.zombies) {
      if (z.alive) {
        z.alive = false;
        z.dispose();
      }
    }
    this.zombies = [];
    this.awardPoints(400, 'ATOMBOMBE');
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    world: CollisionWorld,
    map: MapDefinition
  ): { meleeDamage: number } {
    if (!this.active) return { meleeDamage: 0 };

    if (this.instaKillTimer > 0) this.instaKillTimer = Math.max(0, this.instaKillTimer - dt);
    if (this.doublePointsTimer > 0) this.doublePointsTimer = Math.max(0, this.doublePointsTimer - dt);

    // Power-Up pickups
    const picked = this.stationProps.updateDrops(dt, playerPos);
    for (const type of picked) {
      if (type === 'insta_kill') {
        this.instaKillTimer = 20;
        this.events.emit('powerUpActive', { id: type, label: 'SOFORT-KILL', duration: 20 });
      } else if (type === 'double_points') {
        this.doublePointsTimer = 25;
        this.events.emit('powerUpActive', { id: type, label: '2× PUNKTE', duration: 25 });
      } else if (type === 'max_ammo') {
        this.events.emit('powerUpActive', { id: type, label: 'MAXIMALE MUNITION', duration: 4 });
      } else if (type === 'nuke') {
        this.triggerNuke();
        this.events.emit('powerUpActive', { id: type, label: 'ATOMBOMBE +400', duration: 4 });
      }
      this.onPowerUpTriggered?.(type);
    }

    // Intermission between rounds (7 seconds to buy perks / Pack-a-Punch)
    if (this.intermissionTimer > 0) {
      this.intermissionTimer -= dt;
      if (this.intermissionTimer <= 0) {
        this.round++;
        this.beginRound(this.round);
      }
      return { meleeDamage: 0 };
    }

    // Spawn pacing (cap active simultaneous zombies at 18 for crisp 60–120 FPS)
    const activeAlive = this.zombies.filter((z) => z.alive).length;
    if (this.remainingToSpawn > 0 && activeAlive < 18) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnNextZombie(map, playerPos);
        this.remainingToSpawn--;
        this.spawnTimer = Math.max(0.45, 1.35 - this.round * 0.08);
      }
    }

    let totalDamage = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      const z = this.zombies[i];
      if (!z.alive) continue;
      const res = z.update(dt, playerPos, world, this.zombies, map);
      if (res.meleeDamage > 0) totalDamage += res.meleeDamage;
      if (res.selfExploded) {
        this.detonateExploder(z.position);
      }
    }

    // Clean up dead zombies & check round completion
    if (this.remainingToSpawn === 0 && this.zombies.every((z) => !z.alive)) {
      for (const z of this.zombies) z.dispose();
      this.zombies = [];
      this.intermissionTimer = 7.0;
      this.events.emit('zombieRoundChange', { round: this.round + 1, intermission: true });
    }

    return { meleeDamage: totalDamage };
  }

  private beginRound(round: number): void {
    const coopScale = [1.0, 1.45, 1.85, 2.25][this.playerCount - 1] ?? 1.0;
    this.remainingToSpawn = Math.round((6 + round * 3) * coopScale);
    this.spawnTimer = 0.6;
    this.events.emit('zombieRoundChange', { round, intermission: false });
  }

  private spawnNextZombie(map: MapDefinition, playerPos: THREE.Vector3): void {
    const spawns = map.enemySpawns.length > 0 ? map.enemySpawns : map.playerSpawns;
    // Prefer spawns at least 10m away from player
    const far = spawns.filter((s) => Math.hypot(s.x - playerPos.x, s.z - playerPos.z) > 10);
    const pool = far.length > 0 ? far : spawns;
    const sp = pool[Math.floor(Math.random() * pool.length)];

    let kind: ZombieClass = 'walker';
    const roll = Math.random();
    if (this.round >= 6 && roll < 0.16) kind = 'exploder';
    else if (this.round >= 5 && roll < 0.34) kind = 'armored';
    else if (this.round >= 3 && roll < 0.6) kind = 'sprinter';

    const agent = new ZombieAgent(
      `z_${++this.zombieCounter}`,
      kind,
      this.round,
      new THREE.Vector3(sp.x + (Math.random() - 0.5) * 2, sp.y, sp.z + (Math.random() - 0.5) * 2),
      this.scene
    );
    this.zombies.push(agent);
  }

  private detonateExploder(pos: THREE.Vector3): void {
    this.onExploderBlast?.(pos);
    for (const other of this.zombies) {
      if (!other.alive) continue;
      if (other.position.distanceTo(pos) < 5.5) {
        other.takeDamage(160, false);
      }
    }
  }
}
