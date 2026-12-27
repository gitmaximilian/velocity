import * as THREE from 'three';
import type { WeaponId } from '../core/EventBus';
import { InputManager } from '../core/InputManager';
import type { HitboxTarget } from '../physics/Raycaster';
import { PlayerController } from '../player/PlayerController';

export interface TutorialHudInfo {
  stepIndex: number;
  totalSteps: number;
  title: string;
  instructionHtml: string;
  progressRatio: number;
  progressText: string;
}

interface RangeDummy {
  id: string;
  pos: THREE.Vector3;
  alive: boolean;
  mesh: THREE.Group;
}

export class TutorialDirector {
  public active = false;
  public step = 1;
  public readonly totalSteps = 10;

  private group = new THREE.Group();
  private beaconGroup = new THREE.Group();
  private dummies: RangeDummy[] = [];
  private scene: THREE.Scene;

  // Per-step trackers
  private forwardDist = 0;
  private backwardDist = 0;
  private didSlide = false;
  private didSlideCancel = false;
  private maxBhopSeen = 0;
  private didDive = false;
  private parkourPoints = 0;
  private prevVaults = 0;
  private prevWallKicks = 0;
  private prevEvadeCd = 0;
  private adsTargetsHit = 0;
  private didTacticalReload = false;
  private switchedWeapon = false;
  private sniperTargetHit = false;
  private botKillsInStep = 0;
  private zombieStepSetupDone = false;
  private didBuyUpgrade = false;
  private firedPapWeapon = false;
  private step10Timer = 0;

  private lastPlayerPos = new THREE.Vector3();

  // Hooks back to Game orchestrator
  public onStepCompleted?: (completedStep: number, nextStep: number) => void;
  public onSpawnTrainingBots?: () => void;
  public onEnterZombiesLab?: () => void;
  public onTutorialFinished?: () => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    scene.add(this.group);

    // 3D Pulsing Signal-Glut Waypoint Beacon
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.35, 28),
      new THREE.MeshBasicMaterial({ color: 0xff5226, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI * 0.5;
    ring.position.y = 0.06;

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshBasicMaterial({ color: 0xff5226 })
    );
    diamond.position.y = 2.1;

    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.0, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5226, transparent: true, opacity: 0.35 })
    );
    pillar.position.y = 1.0;

    this.beaconGroup.add(ring, diamond, pillar);
    this.beaconGroup.visible = false;
    this.group.add(this.beaconGroup);
  }

  start(startStep = 1, playerPos: THREE.Vector3): void {
    this.clear();
    this.active = true;
    this.lastPlayerPos.copy(playerPos);
    this.goToStep(Math.max(1, Math.min(10, startStep)));
  }

  clear(): void {
    this.active = false;
    this.beaconGroup.visible = false;
    for (const d of this.dummies) {
      this.group.remove(d.mesh);
    }
    this.dummies = [];
  }

  getHitboxes(): HitboxTarget[] {
    const out: HitboxTarget[] = [];
    for (const d of this.dummies) {
      if (!d.alive) continue;
      const p = d.pos;
      out.push({
        id: d.id,
        kind: 'parcours_target',
        alive: true,
        headBox: {
          minX: p.x - 0.28,
          maxX: p.x + 0.28,
          minY: p.y + 1.08,
          maxY: p.y + 1.55,
          minZ: p.z - 0.28,
          maxZ: p.z + 0.28,
        },
        bodyBox: {
          minX: p.x - 0.44,
          maxX: p.x + 0.44,
          minY: p.y,
          maxY: p.y + 1.1,
          minZ: p.z - 0.44,
          maxZ: p.z + 0.44,
        },
      });
    }
    return out;
  }

  notifyDummyHit(id: string): boolean {
    const d = this.dummies.find((item) => item.id === id);
    if (!d || !d.alive) return false;
    d.alive = false;
    d.mesh.visible = false;
    if (this.step === 6) {
      this.adsTargetsHit++;
    } else if (this.step === 7) {
      this.sniperTargetHit = true;
    }
    return true;
  }

  notifyTacticalReload(): void {
    if (this.step === 6) this.didTacticalReload = true;
  }

  notifyWeaponEquipped(weaponId: WeaponId): void {
    if (this.step === 7 && weaponId !== 'm4a1') {
      this.switchedWeapon = true;
    }
  }

  notifyBotKilled(): void {
    if (this.step === 8) {
      this.botKillsInStep++;
    }
  }

  notifyZombieUpgradePurchased(): void {
    if (this.step === 9) {
      this.didBuyUpgrade = true;
    }
  }

  notifyPapShotFired(papTier: number): void {
    if (this.step === 9 && (papTier > 0 || this.didBuyUpgrade)) {
      this.firedPapWeapon = true;
    }
  }

  update(dt: number, player: PlayerController, input: InputManager): TutorialHudInfo | null {
    if (!this.active) return null;

    // Animate 3D beacon
    if (this.beaconGroup.visible) {
      const diamond = this.beaconGroup.children[1];
      diamond.rotation.y += dt * 2.4;
      diamond.position.y = 2.1 + Math.sin(performance.now() * 0.004) * 0.18;
    }

    // [N] skip current tutorial step
    if (input.wasPressed('KeyN')) {
      this.advanceStep();
      return this.buildHudInfo();
    }

    const dx = player.position.x - this.lastPlayerPos.x;
    const dz = player.position.z - this.lastPlayerPos.z;
    const stepMoveDist = Math.hypot(dx, dz);
    this.lastPlayerPos.copy(player.position);

    switch (this.step) {
      case 1: {
        if (input.isDown('KeyW') || input.isDown('KeyA') || input.isDown('KeyD')) {
          this.forwardDist = Math.min(8, this.forwardDist + stepMoveDist);
        }
        if (input.isDown('KeyS')) {
          this.backwardDist = Math.min(6, this.backwardDist + stepMoveDist);
        }
        if (this.forwardDist >= 8 && this.backwardDist >= 6) {
          this.advanceStep();
        }
        break;
      }
      case 2: {
        if (player.stance === 'slide') this.didSlide = true;
        if (this.didSlide && player.slideCancelCount > 0) this.didSlideCancel = true;
        if (this.didSlide && (this.didSlideCancel || player.position.x > -11.5)) {
          if (this.didSlideCancel) this.advanceStep();
        }
        break;
      }
      case 3: {
        if (player.bhopChainCount > this.maxBhopSeen) {
          this.maxBhopSeen = player.bhopChainCount;
        }
        if (player.currentSpeedKmh >= 41 && this.maxBhopSeen >= 2) {
          this.maxBhopSeen = 3;
        }
        if (this.maxBhopSeen >= 3) {
          this.advanceStep();
        }
        break;
      }
      case 4: {
        if (player.stance === 'dive') {
          this.didDive = true;
        }
        if (this.didDive && !player.grounded) {
          // Give brief moment in air, complete on landing!
        } else if (this.didDive && player.grounded) {
          this.advanceStep();
        }
        break;
      }
      case 5: {
        if (player.lastVaultCount > this.prevVaults) {
          this.prevVaults = player.lastVaultCount;
          this.parkourPoints++;
        }
        if (player.lastWallKickCount > this.prevWallKicks) {
          this.prevWallKicks = player.lastWallKickCount;
          this.parkourPoints++;
        }
        if (player.evadeCooldown > this.prevEvadeCd + 0.5) {
          this.parkourPoints++;
        }
        this.prevEvadeCd = player.evadeCooldown;
        if (this.parkourPoints >= 2) {
          this.advanceStep();
        }
        break;
      }
      case 6: {
        if (this.adsTargetsHit >= 3 && this.didTacticalReload) {
          this.advanceStep();
        }
        break;
      }
      case 7: {
        if (this.switchedWeapon && this.sniperTargetHit) {
          this.advanceStep();
        }
        break;
      }
      case 8: {
        if (this.botKillsInStep >= 3) {
          this.advanceStep();
        }
        break;
      }
      case 9: {
        if (this.didBuyUpgrade && this.firedPapWeapon) {
          this.advanceStep();
        }
        break;
      }
      case 10: {
        this.step10Timer += dt;
        if (this.step10Timer >= 5.5 || input.wasPressed('KeyF')) {
          this.active = false;
          this.onTutorialFinished?.();
          return null;
        }
        break;
      }
    }

    return this.buildHudInfo();
  }

  private advanceStep(): void {
    const prev = this.step;
    if (this.step >= this.totalSteps) {
      this.active = false;
      this.onTutorialFinished?.();
      return;
    }
    this.goToStep(this.step + 1);
    this.onStepCompleted?.(prev, this.step);
  }

  private goToStep(next: number): void {
    this.step = next;
    for (const d of this.dummies) this.group.remove(d.mesh);
    this.dummies = [];

    switch (next) {
      case 1:
        this.forwardDist = 0;
        this.backwardDist = 0;
        this.setBeacon(-19, 0, 0);
        break;
      case 2:
        this.didSlide = false;
        this.didSlideCancel = false;
        this.setBeacon(-13, 0, 0);
        break;
      case 3:
        this.maxBhopSeen = 0;
        this.setBeacon(-4, 0, -10);
        break;
      case 4:
        this.didDive = false;
        this.setBeacon(7.3, 1.8, 4.5);
        break;
      case 5:
        this.parkourPoints = 0;
        this.setBeacon(11.5, 0, 12.5);
        break;
      case 6:
        this.adsTargetsHit = 0;
        this.didTacticalReload = false;
        this.setBeacon(16, 0, -2);
        this.spawnDummy('tut_d1', 23, 0, -4.8);
        this.spawnDummy('tut_d2', 24.5, 0, -2.0);
        this.spawnDummy('tut_d3', 23, 0, 0.8);
        break;
      case 7:
        this.switchedWeapon = false;
        this.sniperTargetHit = false;
        this.setBeacon(16, 0, -2);
        this.spawnDummy('tut_sniper', 30.2, 0, -2.0);
        break;
      case 8:
        this.botKillsInStep = 0;
        this.setBeacon(22, 0, 5);
        this.onSpawnTrainingBots?.();
        break;
      case 9:
        this.didBuyUpgrade = false;
        this.firedPapWeapon = false;
        this.setBeacon(23.5, 0, -16.5);
        if (!this.zombieStepSetupDone) {
          this.zombieStepSetupDone = true;
          this.onEnterZombiesLab?.();
        }
        break;
      case 10:
        this.step10Timer = 0;
        this.beaconGroup.visible = false;
        break;
    }
  }

  private setBeacon(x: number, y: number, z: number): void {
    this.beaconGroup.position.set(x, y, z);
    this.beaconGroup.visible = true;
  }

  private spawnDummy(id: string, x: number, y: number, z: number): void {
    const g = new THREE.Group();
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.42, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: 0x20242a })
    );
    stand.position.y = 0.06;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.64, 1.08, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.4 })
    );
    body.position.y = 0.6;
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.32, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xff5226 })
    );
    head.position.y = 1.32;
    g.add(stand, body, head);
    g.position.set(x, y, z);
    this.group.add(g);
    this.dummies.push({ id, pos: new THREE.Vector3(x, y, z), alive: true, mesh: g });
  }

  private buildHudInfo(): TutorialHudInfo {
    switch (this.step) {
      case 1: {
        const p = (this.forwardDist / 8) * 0.5 + (this.backwardDist / 6) * 0.5;
        return {
          stepIndex: 1,
          totalSteps: 10,
          title: '360°-Omnimovement & Rückwärts-Sprint',
          instructionHtml:
            'Sprinte mit <span class="kbd">W</span> + <span class="kbd">SHIFT</span> vorwärts und mit <span class="kbd">S</span> in vollem Tempo <b>rückwärts</b>.',
          progressRatio: p,
          progressText: `${Math.round(p * 100)}%`,
        };
      }
      case 2: {
        const p = (this.didSlide ? 0.5 : 0) + (this.didSlideCancel ? 0.5 : 0);
        return {
          stepIndex: 2,
          totalSteps: 10,
          title: 'Omni-Slide & Slide-Cancel',
          instructionHtml:
            'Rutsche mit <span class="kbd">C</span> unter dem Slide-Tor durch und brich den Slide mit <span class="kbd">SPACE</span> ab.',
          progressRatio: p,
          progressText: this.didSlide ? 'Jetzt SPACE für Slide-Cancel' : 'Mit C sliden',
        };
      }
      case 3:
        return {
          stepIndex: 3,
          totalSteps: 10,
          title: 'Counter-Strike Bunnyhop',
          instructionHtml:
            'Halte <span class="kbd">SPACE</span> gedrückt und kurve in der Luft sanft mit <span class="kbd">A</span> / <span class="kbd">D</span> + Maus für 3 verkettete Bhops.',
          progressRatio: Math.min(1, this.maxBhopSeen / 3),
          progressText: `${Math.min(3, this.maxBhopSeen)} / 3 Bhops`,
        };
      case 4:
        return {
          stepIndex: 4,
          totalSteps: 10,
          title: '360°-Combat-Dive (Hechtsprung)',
          instructionHtml:
            'Lauf die Rampe hoch und hechte mit <span class="kbd">ALT</span> oder <span class="kbd">V</span> durch das Fenster (freies 360°-Zielen im Flug!).',
          progressRatio: this.didDive ? 1 : 0,
          progressText: this.didDive ? '1 / 1' : '0 / 1 Dive',
        };
      case 5:
        return {
          stepIndex: 5,
          totalSteps: 10,
          title: 'Vault, Wall-Kick & Quick-Evade',
          instructionHtml:
            'Klettere mit <span class="kbd">SPACE</span> über Deckung, nutze <span class="kbd">E</span> für Quick-Evade oder stoße dich in der Luft von einer Wand ab.',
          progressRatio: Math.min(1, this.parkourPoints / 2),
          progressText: `${Math.min(2, this.parkourPoints)} / 2 Manöver`,
        };
      case 6: {
        const p = Math.min(3, this.adsTargetsHit) / 4 + (this.didTacticalReload ? 0.25 : 0);
        return {
          stepIndex: 6,
          totalSteps: 10,
          title: 'Echtes 3D-ADS & Tactical Reload',
          instructionHtml:
            'Ziele per <span class="kbd">RECHTSKLICK</span> durch das 3D-Visier (ohne Zwangs-Zoom!), triff 3 Ziele und lade mit <span class="kbd">R</span> taktisch nach.',
          progressRatio: p,
          progressText: `${Math.min(3, this.adsTargetsHit)}/3 Ziele · ${this.didTacticalReload ? 'Reload ✓' : 'R drücken'}`,
        };
      }
      case 7: {
        const p = (this.switchedWeapon ? 0.5 : 0) + (this.sniperTargetHit ? 0.5 : 0);
        return {
          stepIndex: 7,
          totalSteps: 10,
          title: 'Waffenwechsel & AX-50 Quickscope',
          instructionHtml:
            'Wechsle mit <span class="kbd">6</span> (oder Schnell-Menü <span class="kbd">B</span>) auf die AX-50 Sniper und triff das Fernziel.',
          progressRatio: p,
          progressText: this.switchedWeapon ? 'Fernziel treffen' : 'Taste 6 oder B',
        };
      }
      case 8:
        return {
          stepIndex: 8,
          totalSteps: 10,
          title: 'Taktik-Gefecht, Scope-Glint & UAV',
          instructionHtml:
            'Eliminiere 3 Trainings-Bots: Jeder Kill heilt sofort (Quick-Fix), ab 3 Kills schaltet dein <b>UAV-Radar</b> auf der Minimap frei.',
          progressRatio: Math.min(1, this.botKillsInStep / 3),
          progressText: `${Math.min(3, this.botKillsInStep)} / 3 Bots`,
        };
      case 9: {
        const p = (this.didBuyUpgrade ? 0.6 : 0) + (this.firedPapWeapon ? 0.4 : 0);
        return {
          stepIndex: 9,
          totalSteps: 10,
          title: 'Zombies: Perks & Pack-a-Punch',
          instructionHtml:
            'Kaufe an den leuchtenden Automaten mit <span class="kbd">F</span> <b>Pack-a-Punch</b> (2× Magazin + +80% Schaden) oder <b>Jugger-Vest</b> und feuere einen Schuss.',
          progressRatio: p,
          progressText: this.didBuyUpgrade ? 'Waffe abfeuern!' : '[F] am Automaten kaufen',
        };
      }
      default:
        return {
          stepIndex: 10,
          totalSteps: 10,
          title: 'Bereit für Gefechte & 4er-Online-Lobbies!',
          instructionHtml:
            'Im Tab <b>4ER-LOBBY</b> erstellst du kostenlos per Raum-Code Lobbies für Freunde (inkl. <span class="kbd">F</span> Co-op-Revive). Drücke <span class="kbd">F</span> zum Abschließen.',
          progressRatio: 1,
          progressText: 'ABGESCHLOSSEN ✓',
        };
    }
  }
}
