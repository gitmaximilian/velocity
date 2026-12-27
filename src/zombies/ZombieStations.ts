import * as THREE from 'three';
import type { ZombieStationDef, ZombieStationKind } from '../maps/MapTypes';

export interface StationMeta {
  kind: ZombieStationKind;
  label: string;
  shortTag: string;
  cost: number;
  color: number;
}

export const STATION_META: Record<ZombieStationKind, StationMeta> = {
  pack_a_punch: {
    kind: 'pack_a_punch',
    label: 'Pack-a-Punch Upgrade',
    shortTag: 'PaP',
    cost: 2500,
    color: 0xff5226,
  },
  ammo_crate: {
    kind: 'ammo_crate',
    label: 'Munitionskiste',
    shortTag: 'AMMO',
    cost: 500,
    color: 0xeab308,
  },
  armory: {
    kind: 'armory',
    label: 'Taktik-Arsenal (Waffenwechsel)',
    shortTag: 'ARSENAL',
    cost: 1250,
    color: 0x38bdf8,
  },
  perk_jugger: {
    kind: 'perk_jugger',
    label: 'Jugger-Vest (200 HP)',
    shortTag: 'JUG',
    cost: 2000,
    color: 0xef4444,
  },
  perk_speed: {
    kind: 'perk_speed',
    label: 'Speed-Reload (-40% Nachladen)',
    shortTag: 'SPD',
    cost: 1500,
    color: 0x22c55e,
  },
  perk_doubletap: {
    kind: 'perk_doubletap',
    label: 'Double-Tap (+25% Kadenz & Durchschlag)',
    shortTag: '2X',
    cost: 2000,
    color: 0xf59e0b,
  },
  perk_staminup: {
    kind: 'perk_staminup',
    label: 'Stamin-Up (Unendl. Tac-Sprint)',
    shortTag: 'STM',
    cost: 1500,
    color: 0x06b6d4,
  },
};

export type PowerUpType = 'max_ammo' | 'insta_kill' | 'double_points' | 'nuke';

export interface ActivePowerUpDrop {
  id: string;
  type: PowerUpType;
  position: THREE.Vector3;
  mesh: THREE.Group;
  ttl: number;
}

export class ZombieStationProps {
  private group = new THREE.Group();
  private dropsGroup = new THREE.Group();
  public stations: ZombieStationDef[] = [];
  public drops: ActivePowerUpDrop[] = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.group);
    scene.add(this.dropsGroup);
  }

  buildStations(defs: ZombieStationDef[]): void {
    this.clear();
    this.stations = defs;
    for (const def of defs) {
      const meta = STATION_META[def.kind];
      const machine = new THREE.Group();
      machine.position.set(def.x, def.y, def.z);
      machine.rotation.y = def.yaw;

      const isCrate = def.kind === 'ammo_crate';
      const bodyGeo = isCrate
        ? new THREE.BoxGeometry(1.4, 0.72, 0.85)
        : def.kind === 'pack_a_punch'
          ? new THREE.BoxGeometry(1.9, 2.3, 1.1)
          : new THREE.BoxGeometry(1.15, 2.1, 0.85);
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e2530,
        roughness: 0.42,
        metalness: 0.65,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = isCrate ? 0.36 : def.kind === 'pack_a_punch' ? 1.15 : 1.05;
      body.castShadow = true;

      const glowPanel = new THREE.Mesh(
        new THREE.BoxGeometry(isCrate ? 1.1 : 0.9, isCrate ? 0.14 : 0.45, 0.08),
        new THREE.MeshBasicMaterial({ color: meta.color })
      );
      glowPanel.position.set(0, isCrate ? 0.75 : 1.65, isCrate ? 0 : 0.46);

      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.95, 1.12, 24),
        new THREE.MeshBasicMaterial({
          color: meta.color,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
        })
      );
      halo.rotation.x = -Math.PI * 0.5;
      halo.position.y = 0.04;

      machine.add(body, glowPanel, halo);
      this.group.add(machine);
    }
  }

  spawnPowerUp(type: PowerUpType, pos: THREE.Vector3): void {
    const colorMap: Record<PowerUpType, number> = {
      max_ammo: 0x22c55e,
      insta_kill: 0xef4444,
      double_points: 0xf59e0b,
      nuke: 0x38bdf8,
    };
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: colorMap[type] })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.54, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    g.add(core, ring);
    g.position.set(pos.x, pos.y + 0.95, pos.z);
    this.dropsGroup.add(g);

    this.drops.push({
      id: `pu_${Date.now()}_${Math.random()}`,
      type,
      position: g.position.clone(),
      mesh: g,
      ttl: 22,
    });
  }

  updateDrops(dt: number, playerPos: THREE.Vector3): PowerUpType[] {
    const collected: PowerUpType[] = [];
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.ttl -= dt;
      d.mesh.rotation.y += dt * 2.4;
      d.mesh.position.y = d.position.y + Math.sin(performance.now() * 0.005) * 0.16;

      const dist = Math.hypot(d.position.x - playerPos.x, d.position.z - playerPos.z);
      if (dist < 1.75 && Math.abs(d.position.y - (playerPos.y + 0.9)) < 1.8) {
        collected.push(d.type);
        this.dropsGroup.remove(d.mesh);
        this.drops.splice(i, 1);
      } else if (d.ttl <= 0) {
        this.dropsGroup.remove(d.mesh);
        this.drops.splice(i, 1);
      }
    }
    return collected;
  }

  findNearestStation(pos: THREE.Vector3, maxDist = 3.1): ZombieStationDef | null {
    let best: ZombieStationDef | null = null;
    let bestD = maxDist;
    for (const s of this.stations) {
      const d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bestD && Math.abs(s.y - pos.y) < 2.2) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  clear(): void {
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    while (this.dropsGroup.children.length > 0) this.dropsGroup.remove(this.dropsGroup.children[0]);
    this.stations = [];
    this.drops = [];
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.group);
    this.scene.remove(this.dropsGroup);
  }
}
