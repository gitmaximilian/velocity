import * as THREE from 'three';
import type { MapDefinition } from '../maps/MapTypes';
import type { HitboxTarget } from '../physics/Raycaster';

interface ParcoursTargetState {
  id: string;
  position: THREE.Vector3;
  alive: boolean;
  mesh: THREE.Group;
}

export class ParcoursDirector {
  public active = false;
  public elapsedSec = 0;
  public bonusSec = 0;
  public ringsCleared = 0;
  public totalRings = 0;
  public targetsCleared = 0;
  public totalTargets = 0;

  private group = new THREE.Group();
  private ringMeshes: THREE.Mesh[] = [];
  private ringClearedFlags: boolean[] = [];
  private targets: ParcoursTargetState[] = [];
  private scene: THREE.Scene;

  public onCheckpoint?: () => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.group);
  }

  start(map: MapDefinition): void {
    this.clear();
    this.active = true;
    this.elapsedSec = 0;
    this.bonusSec = 0;
    this.ringsCleared = 0;
    this.targetsCleared = 0;
    this.totalRings = map.parcoursRings.length;
    this.totalTargets = map.parcoursTargets.length;

    const ringGeo = new THREE.TorusGeometry(1.45, 0.1, 10, 28);
    map.parcoursRings.forEach((r, idx) => {
      const mat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xff5226 : 0x38bdf8,
        transparent: true,
        opacity: idx === 0 ? 0.95 : 0.45,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.set(r.x, r.y, r.z);
      this.group.add(mesh);
      this.ringMeshes.push(mesh);
      this.ringClearedFlags.push(false);
    });

    map.parcoursTargets.forEach((t, idx) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 1.1, 0.14),
        new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.4 })
      );
      body.position.y = 0.55;
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.32, 0.16),
        new THREE.MeshBasicMaterial({ color: 0xff5226 })
      );
      head.position.y = 1.28;
      g.add(body, head);
      g.position.set(t.x, t.y - 0.7, t.z);
      this.group.add(g);
      this.targets.push({
        id: `pt_${idx}`,
        position: new THREE.Vector3(t.x, t.y - 0.7, t.z),
        alive: true,
        mesh: g,
      });
    });
  }

  getHitboxes(): HitboxTarget[] {
    const out: HitboxTarget[] = [];
    for (const t of this.targets) {
      if (!t.alive) continue;
      const p = t.position;
      out.push({
        id: t.id,
        kind: 'parcours_target',
        alive: true,
        headBox: {
          minX: p.x - 0.25,
          maxX: p.x + 0.25,
          minY: p.y + 1.08,
          maxY: p.y + 1.5,
          minZ: p.z - 0.25,
          maxZ: p.z + 0.25,
        },
        bodyBox: {
          minX: p.x - 0.4,
          maxX: p.x + 0.4,
          minY: p.y,
          maxY: p.y + 1.1,
          minZ: p.z - 0.4,
          maxZ: p.z + 0.4,
        },
      });
    }
    return out;
  }

  hitTarget(id: string, isHeadshot: boolean): boolean {
    const t = this.targets.find((item) => item.id === id);
    if (!t || !t.alive) return false;
    t.alive = false;
    t.mesh.visible = false;
    this.targetsCleared++;
    if (isHeadshot) {
      this.bonusSec += 0.5;
    }
    return true;
  }

  getEffectiveTime(): number {
    return Math.max(0.1, this.elapsedSec - this.bonusSec);
  }

  getMedal(sec: number): string {
    if (sec <= 28) return 'MEISTER';
    if (sec <= 38) return 'GOLD';
    if (sec <= 48) return 'SILBER';
    return 'BRONZE';
  }

  update(dt: number, playerPos: THREE.Vector3): { finished: boolean; timedOut: boolean } {
    if (!this.active) return { finished: false, timedOut: false };
    this.elapsedSec += dt;

    for (let i = 0; i < this.ringMeshes.length; i++) {
      const m = this.ringMeshes[i];
      if (!m.visible) continue;
      m.rotation.y += dt * 1.4;
      if (!this.ringClearedFlags[i]) {
        const d = m.position.distanceTo(
          new THREE.Vector3(playerPos.x, playerPos.y + 1.0, playerPos.z)
        );
        if (d < 2.15) {
          this.ringClearedFlags[i] = true;
          m.visible = false;
          this.ringsCleared++;
          this.onCheckpoint?.();
          // Highlight next uncleared ring in Signal-Glut
          const nextIdx = this.ringClearedFlags.findIndex((f) => !f);
          if (nextIdx >= 0) {
            (this.ringMeshes[nextIdx].material as THREE.MeshBasicMaterial).color.setHex(0xff5226);
            (this.ringMeshes[nextIdx].material as THREE.MeshBasicMaterial).opacity = 0.95;
          }
        }
      }
    }

    const allDone =
      this.ringsCleared >= this.totalRings && this.targetsCleared >= this.totalTargets;
    if (allDone) {
      this.active = false;
      return { finished: true, timedOut: false };
    }
    if (this.elapsedSec >= 60) {
      this.active = false;
      return { finished: true, timedOut: true };
    }
    return { finished: false, timedOut: false };
  }

  clear(): void {
    this.active = false;
    while (this.group.children.length > 0) this.group.remove(this.group.children[0]);
    this.ringMeshes = [];
    this.ringClearedFlags = [];
    this.targets = [];
  }
}
