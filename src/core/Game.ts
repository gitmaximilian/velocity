import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/SoundEngine';
import { BotManager } from '../bots/BotManager';
import { MAP_DEFS } from '../maps';
import { MapBuilder } from '../maps/MapBuilder';
import type { MapDefinition } from '../maps/MapTypes';
import type { LobbyConfig } from '../net/NetProtocol';
import { NetworkManager } from '../net/NetworkManager';
import { RemoteOperatorMesh } from '../net/RemoteOperatorMesh';
import { ParcoursDirector } from '../parcours/ParcoursDirector';
import { TutorialDirector, type TutorialHudInfo } from '../tutorial/TutorialDirector';
import { CollisionWorld } from '../physics/CollisionWorld';
import { Raycaster, type HitboxTarget } from '../physics/Raycaster';
import { CameraRig } from '../player/CameraRig';
import { PlayerController } from '../player/PlayerController';
import { HudUI } from '../ui/HudUI';
import { MenuUI } from '../ui/MenuUI';
import type { MinimapActor } from '../ui/MinimapUI';
import { ParticleSystem } from '../vfx/ParticleSystem';
import { ViewModel3D } from '../weapons/ViewModel3D';
import { WEAPON_ORDER } from '../weapons/WeaponDefs';
import { WeaponSystem, type FireShotInfo } from '../weapons/WeaponSystem';
import { ZombiesDirector } from '../zombies/ZombiesDirector';
import {
  EventBus,
  type MapId,
  type MatchSummaryData,
  type WeaponId,
} from './EventBus';
import { InputManager } from './InputManager';
import { Storage, type PersonalRecords, type UserSettings, type WeaponLoadouts } from './Storage';

const FIXED_DT = 1 / 120;
const MP_KILL_TARGET = 30;
const MP_TIME_LIMIT = 180;

export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private events = new EventBus();
  private settings: UserSettings;
  private loadouts: WeaponLoadouts;
  private records: PersonalRecords;

  private world = new CollisionWorld();
  private mapBuilder: MapBuilder;
  private currentMap: MapDefinition;

  private input: InputManager;
  private player = new PlayerController();
  private cameraRig: CameraRig;
  private weaponSystem: WeaponSystem;
  private viewModel: ViewModel3D;
  private particles: ParticleSystem;
  private sound = new SoundEngine();

  private bots: BotManager;
  private zombies: ZombiesDirector;
  private parcours: ParcoursDirector;
  private tutorial: TutorialDirector;
  private net: NetworkManager;
  private remoteMeshes = new Map<string, RemoteOperatorMesh>();

  private hud: HudUI;
  private menu: MenuUI;

  private state: 'menu' | 'playing' | 'paused' | 'summary' = 'menu';
  private activeConfig: LobbyConfig = {
    mapId: 'shoot_house',
    mode: 'tactical_mp',
    mpSubMode: 'ffa',
    difficulty: 'mercenary',
    botCount: 5,
  };

  // Match telemetry
  private hp = 100;
  private maxHp = 100;
  private lastDamageTime = -10;
  private quickFixActiveTimer = 0;
  private isDowned = false;
  private bleedoutTimer = 30;
  private reviveProgress = 0;

  private kills = 0;
  private deaths = 0;
  private streak = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private headshots = 0;
  private matchTimeRemaining = MP_TIME_LIMIT;

  private uavTimer = 0;
  private specialistActive = false;
  private powerUpBannerText: string | null = null;
  private powerUpBannerTimer = 0;
  private netSendAccum = 0;

  // Loop timing
  private lastFrameTime = performance.now();
  private physicsAccum = 0;
  private previewOrbitAngle = 0.4;

  // Scratch vectors
  private rayOrigin = new THREE.Vector3();
  private rayDir = new THREE.Vector3();
  private camRight = new THREE.Vector3();
  private camUp = new THREE.Vector3();
  private remotePosScratch = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, appRoot: HTMLElement) {
    this.canvas = canvas;
    this.settings = Storage.loadSettings();
    this.loadouts = Storage.loadLoadouts();
    this.records = Storage.loadRecords();
    this.sound.setVolume(this.settings.volume);

    // Three.js Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    // Studio PMREM reflection map for realistic metallic weapons, chrome bolts, brass shells & glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();
    this.camera = new THREE.PerspectiveCamera(
      this.settings.fov,
      window.innerWidth / window.innerHeight,
      0.04,
      220
    );
    this.scene.add(this.camera);

    this.mapBuilder = new MapBuilder(this.scene);
    this.currentMap = MAP_DEFS.shoot_house;
    this.mapBuilder.buildMap(this.currentMap, this.world);

    this.cameraRig = new CameraRig(this.camera);
    this.viewModel = new ViewModel3D(this.camera);
    this.particles = new ParticleSystem(this.scene);
    this.weaponSystem = new WeaponSystem(this.loadouts, this.events);
    this.weaponSystem.onWeaponChanged = (wid, _stats, pap) => {
      this.viewModel.setWeapon(wid, this.loadouts[wid], pap);
      this.tutorial.notifyWeaponEquipped(wid);
    };

    this.bots = new BotManager(this.scene);
    this.zombies = new ZombiesDirector(this.scene, this.events);
    this.parcours = new ParcoursDirector(this.scene);
    this.tutorial = new TutorialDirector(this.scene);
    this.net = new NetworkManager(this.events);

    this.input = new InputManager(
      this.canvas,
      () => this.togglePause(),
      () => this.toggleQuickLoadout(),
      (locked) => {
        if (!locked && this.state === 'playing') {
          this.pauseMatch();
        }
      }
    );

    this.hud = new HudUI(appRoot);
    this.menu = new MenuUI(appRoot, this.net, this.settings, this.loadouts, this.records, {
      onStartMatch: (cfg, primaryWeapon) => this.startMatch(cfg, primaryWeapon),
      onStartTutorial: (startStep) => this.startTutorial(startStep),
      onMapPreviewChanged: (mapId, isZombies) => this.loadMapPreview(mapId, isZombies),
      onSettingsChanged: (s) => {
        this.settings = s;
        Storage.saveSettings(s);
        this.sound.setVolume(s.volume);
      },
      onLoadoutsChanged: (_wid, updated) => {
        this.loadouts = updated;
        Storage.saveLoadouts(updated);
        this.weaponSystem.updateLoadouts(updated);
      },
      onResumeMatch: () => this.resumeMatch(),
      onQuitToMenu: () => this.returnToMenu(),
      onQuickWeaponPick: (wid) => {
        this.weaponSystem.equipWeapon(wid);
        this.resumeMatch();
      },
    });

    this.wireCallbacks();
    this.checkAutoJoinFromUrl();

    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.input.pointerLocked) {
        this.input.requestPointerLock();
      }
    });

    requestAnimationFrame(this.loop);
  }

  private wireCallbacks(): void {
    this.player.onJump = () => this.sound.playMovementCue('jump');
    this.player.onSlideStart = () => this.sound.playMovementCue('slide');
    this.player.onDiveStart = () => this.sound.playMovementCue('dive');
    this.player.onEvade = () => this.sound.playMovementCue('evade');
    this.player.onFallOutOfWorld = () => {
      const sp = this.currentMap.playerSpawns[0];
      this.player.spawn(sp.x, sp.y, sp.z, sp.yaw);
    };

    this.events.on('weaponFired', ({ weaponId, isSuppressed, papTier }) => {
      this.sound.playGunshot(weaponId, isSuppressed, papTier);
    });
    this.events.on('reloadState', ({ reloading, progress, tactical }) => {
      if (reloading && progress === 0) {
        this.sound.playReloadClick(false);
        if (tactical) this.tutorial.notifyTacticalReload();
      }
      if (!reloading) this.sound.playReloadClick(true);
    });
    this.events.on('pointsChanged', ({ delta, reason }) => {
      if (delta !== 0) this.hud.showPointsDelta(delta, reason);
    });
    this.events.on('zombieRoundChange', ({ round, intermission }) => {
      this.sound.playStinger('round');
      this.showPowerUpBanner(
        intermission ? `RUNDE ${round - 1} ÜBERLEBT · VERSCHNAUFPAUSE` : `ZOMBIES · RUNDE ${round}`,
        3.5
      );
    });
    this.events.on('powerUpActive', ({ label }) => {
      this.sound.playStinger('powerup');
      this.showPowerUpBanner(label, 4.0);
    });
    this.events.on('lobbyUpdated', () => {
      this.menu.refreshLobby();
    });

    this.zombies.onPowerUpTriggered = (type) => {
      if (type === 'max_ammo') this.weaponSystem.refillAllAmmo();
    };
    this.zombies.onExploderBlast = (pos) => {
      this.particles.spawnExplosion(pos, 0xff5226);
      this.cameraRig.addShake(0.18, 0.2);
    };

    this.parcours.onCheckpoint = () => {
      this.sound.playStinger('buy');
    };

    this.tutorial.onStepCompleted = (_prev, _next) => {
      this.sound.playStinger('powerup');
    };
    this.tutorial.onSpawnTrainingBots = () => {
      this.bots.spawnBots(3, this.currentMap, 'ffa');
    };
    this.tutorial.onEnterZombiesLab = () => {
      this.bots.clear();
      this.mapBuilder.setAtmosphere('zombies_night');
      this.hud.setVisible(true, true);
      this.zombies.start(this.currentMap, 1);
      this.zombies.points = 5000;
      this.events.emit('pointsChanged', { total: 5000, delta: 4500, reason: 'TRAINING' });
    };
    this.tutorial.onTutorialFinished = () => {
      this.settings.tutorialCompleted = true;
      Storage.saveSettings(this.settings);
      this.endMatch(true, 'VELOCITY ACADEMY ABGESCHLOSSEN ✓');
    };

    this.net.onMatchStart = (cfg) => {
      this.startMatch(cfg, this.menu.primaryWeapon);
    };
    this.net.onRemoteShot = (msg) => {
      this.particles.spawnTracer(
        new THREE.Vector3(msg.ox, msg.oy, msg.oz),
        new THREE.Vector3(msg.ex, msg.ey, msg.ez),
        msg.suppressed ? 0x94a3b8 : 0xffe4b5
      );
    };
    this.net.onRemoteHitLocal = (msg) => {
      if (this.state !== 'playing') return;
      if (this.activeConfig.mode === 'zombies' || this.activeConfig.mpSubMode === 'team') return;
      this.applyPlayerDamage(msg.damage, msg.weaponName);
    };
    this.net.onRemoteRevive = () => {
      if (this.isDowned) {
        this.isDowned = false;
        this.hp = Math.round(this.maxHp * 0.6);
        this.showPowerUpBanner('WIEDERBELEBT!', 2.5);
        this.sound.playStinger('powerup');
      }
    };
  }

  private checkAutoJoinFromUrl(): void {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room && room.length >= 4) {
      this.menu.setTab('lobby');
      this.net.joinLobby(room, this.settings.playerName, this.menu.primaryWeapon);
    }
  }

  private loadMapPreview(mapId: MapId, isZombies: boolean): void {
    if (this.currentMap.id !== mapId) {
      this.currentMap = MAP_DEFS[mapId];
      this.mapBuilder.buildMap(this.currentMap, this.world);
    }
    this.mapBuilder.setAtmosphere(isZombies ? 'zombies_night' : 'daylight');
  }

  private startMatch(cfg: LobbyConfig, primaryWeapon: WeaponId): void {
    this.activeConfig = { ...cfg };
    this.currentMap = MAP_DEFS[cfg.mapId];
    this.mapBuilder.buildMap(this.currentMap, this.world);
    this.mapBuilder.setAtmosphere(cfg.mode === 'zombies' ? 'zombies_night' : 'daylight');

    this.bots.clear();
    this.zombies.clear();
    this.parcours.clear();
    this.tutorial.clear();
    this.clearRemoteMeshes();

    this.kills = 0;
    this.deaths = 0;
    this.streak = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.headshots = 0;
    this.player.topSpeedKmh = 0;
    this.uavTimer = 0;
    this.specialistActive = false;
    this.isDowned = false;
    this.bleedoutTimer = 30;
    this.maxHp = 100;
    this.hp = 100;
    this.matchTimeRemaining = MP_TIME_LIMIT;
    this.powerUpBannerText = null;
    this.powerUpBannerTimer = 0;

    const spawnIdx = this.net.inLobby
      ? Math.max(0, this.net.members.findIndex((m) => m.id === this.net.localId)) %
        this.currentMap.playerSpawns.length
      : 0;
    const sp = this.currentMap.playerSpawns[spawnIdx];
    this.player.spawn(sp.x, sp.y, sp.z, sp.yaw);

    this.weaponSystem.resetAllSlots(cfg.mode, primaryWeapon);
    this.viewModel.setWeapon(primaryWeapon, this.loadouts[primaryWeapon], 0);
    this.viewModel.root.visible = true;

    if (cfg.mode === 'tactical_mp') {
      this.bots.spawnBots(cfg.botCount, this.currentMap, cfg.mpSubMode);
    } else if (cfg.mode === 'zombies') {
      this.zombies.start(this.currentMap, this.net.getPlayerCount());
    } else if (cfg.mode === 'parcours') {
      this.parcours.start(this.currentMap);
    }

    this.state = 'playing';
    this.menu.closeModals();
    this.menu.setVisible(false);
    this.hud.setVisible(true, cfg.mode === 'zombies');
    this.input.requestPointerLock();
  }

  private startTutorial(startStep = 1): void {
    this.startMatch(
      {
        mapId: 'academy',
        mode: 'tutorial',
        mpSubMode: 'ffa',
        difficulty: 'recruit',
        botCount: 0,
      },
      'm4a1'
    );
    if (startStep >= 6) {
      this.player.spawn(11, 0.1, -2, -Math.PI * 0.5);
    }
    this.tutorial.start(startStep, this.player.position);
  }

  private togglePause(): void {
    if (this.state === 'playing') {
      this.pauseMatch();
    } else if (this.state === 'paused') {
      this.resumeMatch();
    }
  }

  private pauseMatch(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.exitPointerLock();
    this.menu.showPauseModal();
  }

  private resumeMatch(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.menu.closeModals();
    this.input.requestPointerLock();
  }

  private toggleQuickLoadout(): void {
    if (this.state === 'playing' && this.activeConfig.mode !== 'zombies') {
      this.state = 'paused';
      this.input.exitPointerLock();
      this.menu.showQuickWeaponPicker(this.weaponSystem.activeWeaponId);
    } else if (this.state === 'paused') {
      this.resumeMatch();
    }
  }

  private returnToMenu(): void {
    this.state = 'menu';
    this.input.exitPointerLock();
    this.bots.clear();
    this.zombies.clear();
    this.parcours.clear();
    this.tutorial.clear();
    this.clearRemoteMeshes();
    this.viewModel.root.visible = false;
    this.hud.setVisible(false);
    if (this.currentMap.id === 'academy') {
      this.currentMap = MAP_DEFS[this.menu.draftConfig.mapId];
      this.mapBuilder.buildMap(this.currentMap, this.world);
    }
    this.menu.setRecords(this.records);
    this.menu.setVisible(true);
    this.mapBuilder.setAtmosphere(this.menu.draftConfig.mode === 'zombies' ? 'zombies_night' : 'daylight');
  }

  private showPowerUpBanner(text: string, sec: number): void {
    this.powerUpBannerText = text;
    this.powerUpBannerTimer = sec;
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
  };

  private loop = (now: number): void => {
    requestAnimationFrame(this.loop);
    const frameDt = Math.min(0.1, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.state === 'menu') {
      this.previewOrbitAngle += frameDt * 0.14;
      const pc = this.currentMap.previewCamera;
      this.camera.position.set(
        Math.cos(this.previewOrbitAngle) * pc.radius,
        pc.height,
        Math.sin(this.previewOrbitAngle) * pc.radius
      );
      this.camera.lookAt(0, pc.lookY, 0);
      this.viewModel.root.visible = false;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'playing') {
      this.updatePlaying(frameDt, now / 1000);
    }

    this.particles.update(frameDt);
    this.renderer.render(this.scene, this.camera);
  };

  private updatePlaying(dt: number, nowSec: number): void {
    // Mouse look
    const { dx, dy } = this.input.consumeMouseDelta();
    const isAds = this.weaponSystem.adsAlpha > 0.35;
    this.player.applyLookDelta(dx, dy, this.settings.sensitivity, this.settings.adsSensitivity, isAds);
    this.viewModel.addMouseSway(dx, dy);

    // Fixed 120 Hz Omnimovement Physics
    this.physicsAccum += dt;
    while (this.physicsAccum >= FIXED_DT) {
      this.player.stepPhysics(FIXED_DT, this.input, this.world, {
        weaponSpeedMult: this.weaponSystem.stats.moveSpeedMult,
        isAds,
        hasStaminUp: this.zombies.perks.staminUp,
        hasSpecialist: this.specialistActive,
        autoTacSprint: this.settings.autoTacSprint,
        isDowned: this.isDowned,
      });
      this.physicsAccum -= FIXED_DT;
    }

    const alpha = this.physicsAccum / FIXED_DT;
    this.cameraRig.update(
      dt,
      alpha,
      this.player,
      this.settings.fov,
      this.weaponSystem.adsAlpha,
      this.weaponSystem.stats.zoom,
      this.settings.adsZoomEnabled,
      this.settings.cameraTilt
    );

    // Weapon update & firing
    const shot = this.weaponSystem.update(
      dt,
      this.input,
      this.player.stance,
      this.zombies.perks.speed,
      this.zombies.perks.doubleTap,
      this.specialistActive,
      this.zombies.instaKillTimer > 0,
      this.activeConfig.mode !== 'zombies'
    );
    if (shot) {
      this.processLocalShot(shot);
    }

    const activeSlot = this.weaponSystem.getActiveSlot();
    const useSniperOverlay =
      this.settings.adsZoomEnabled && this.weaponSystem.isSniperScopeActive();
    this.viewModel.update(
      dt,
      this.weaponSystem.adsAlpha,
      this.player.stance,
      this.player.currentSpeedKmh,
      this.weaponSystem.reloadProgress,
      this.weaponSystem.isReloading,
      useSniperOverlay
    );

    // Health Regen (Quick-Fix triggers immediate regen on kill!)
    if (!this.isDowned && this.hp < this.maxHp) {
      if (this.quickFixActiveTimer > 0) {
        this.quickFixActiveTimer -= dt;
        this.hp = Math.min(this.maxHp, this.hp + 42 * dt);
      } else if (nowSec - this.lastDamageTime > 4.0) {
        this.hp = Math.min(this.maxHp, this.hp + 26 * dt);
      }
    }

    if (this.isDowned) {
      this.bleedoutTimer -= dt;
      if (this.bleedoutTimer <= 0) {
        this.endMatch(false, `GEFALLEN IN RUNDE ${this.zombies.round}`);
        return;
      }
    }

    if (this.uavTimer > 0) this.uavTimer = Math.max(0, this.uavTimer - dt);
    if (this.powerUpBannerTimer > 0) {
      this.powerUpBannerTimer -= dt;
      if (this.powerUpBannerTimer <= 0) this.powerUpBannerText = null;
    }

    // Update Remote Players (30 Hz send + smooth 65 ms interpolation)
    this.updateNetworking(dt);

    // Mode Directors
    let promptText: string | null = null;
    let promptAffordable = true;
    let tutorialInfo: TutorialHudInfo | null = null;

    if (this.activeConfig.mode === 'tutorial') {
      tutorialInfo = this.tutorial.update(dt, this.player, this.input);
      if (this.state !== 'playing') return;

      if (this.bots.bots.length > 0) {
        const botShots = this.bots.update(
          dt,
          nowSec,
          this.player.position,
          this.player.currentSpeedKmh / 3.6,
          this.player.stance === 'slide' || this.player.stance === 'dive',
          true,
          this.world,
          this.currentMap,
          'recruit',
          'ffa'
        );
        for (const bs of botShots) {
          this.particles.spawnTracer(bs.origin, bs.endPoint, 0xff9466, 0.055);
          if (bs.hitPlayer) this.applyPlayerDamage(bs.damage, bs.weaponName);
        }
      }

      if (this.zombies.active) {
        this.maxHp = this.zombies.perks.jugger ? 200 : 100;
        const zRes = this.zombies.update(dt, this.player.position, this.world, this.currentMap);
        if (zRes.meleeDamage > 0) this.applyPlayerDamage(zRes.meleeDamage, 'Zombie');
        const stPrompt = this.zombies.getStationPrompt(this.player.position, activeSlot.papTier);
        if (stPrompt) {
          promptText = stPrompt.text;
          promptAffordable = stPrompt.affordable;
          if (this.input.wasPressed('KeyF') && stPrompt.affordable) {
            this.executeZombieStationPurchase(stPrompt.station.kind, activeSlot.papTier);
          }
        }
      }
    } else if (this.activeConfig.mode === 'tactical_mp') {
      this.matchTimeRemaining = Math.max(0, this.matchTimeRemaining - dt);
      const botShots = this.bots.update(
        dt,
        nowSec,
        this.player.position,
        this.player.currentSpeedKmh / 3.6,
        this.player.stance === 'slide' || this.player.stance === 'dive',
        !this.isDowned,
        this.world,
        this.currentMap,
        this.activeConfig.difficulty,
        this.activeConfig.mpSubMode
      );
      for (const bs of botShots) {
        this.particles.spawnTracer(bs.origin, bs.endPoint, 0xff9466, 0.055);
        if (bs.hitPlayer) {
          this.applyPlayerDamage(bs.damage, bs.weaponName);
        }
      }
      if (this.kills >= MP_KILL_TARGET) {
        this.endMatch(true, 'EINSATZ GEWONNEN · 30 KILLS');
        return;
      }
      if (this.matchTimeRemaining <= 0) {
        this.endMatch(this.kills >= 12, 'ZEIT ABGELAUFEN');
        return;
      }
    } else if (this.activeConfig.mode === 'zombies') {
      this.maxHp = this.zombies.perks.jugger ? 200 : 100;
      const zRes = this.zombies.update(dt, this.player.position, this.world, this.currentMap);
      if (zRes.meleeDamage > 0) {
        this.applyPlayerDamage(zRes.meleeDamage, 'Zombie');
      }

      // Check Co-op Downed Teammate Revive first, then Map Stations
      const revivePrompt = this.checkCoopRevive(dt);
      if (revivePrompt) {
        promptText = revivePrompt;
        promptAffordable = true;
      } else {
        const stPrompt = this.zombies.getStationPrompt(this.player.position, activeSlot.papTier);
        if (stPrompt) {
          promptText = stPrompt.text;
          promptAffordable = stPrompt.affordable;
          if (this.input.wasPressed('KeyF') && stPrompt.affordable) {
            this.executeZombieStationPurchase(stPrompt.station.kind, activeSlot.papTier);
          }
        }
      }
    } else if (this.activeConfig.mode === 'parcours') {
      const pRes = this.parcours.update(dt, this.player.position);
      if (pRes.finished) {
        const effTime = this.parcours.getEffectiveTime();
        const medal = this.parcours.getMedal(effTime);
        if (this.net.inLobby) this.net.sendParcoursFinish(effTime);
        this.endMatch(!pRes.timedOut, pRes.timedOut ? 'PARCOURS-ZEIT ABGELAUFEN' : `PARCOURS BEENDET · ${medal}`);
        return;
      }
    }

    // Update Minimap & HUD
    this.updateMinimap(nowSec);
    this.updateHud(dt, promptText, promptAffordable, tutorialInfo);

    this.input.endFrame();
  }

  private processLocalShot(shot: FireShotInfo): void {
    this.shotsFired++;
    this.tutorial.notifyPapShotFired(shot.papTier);
    this.viewModel.triggerFireKick(shot.weaponId === 'ax50' || shot.weaponId === 'm870' ? 1.8 : 1.0);
    this.cameraRig.addRecoil(
      shot.recoilVert,
      (Math.random() - 0.5) * 2 * shot.recoilHoriz
    );

    const muzzleWorld = this.viewModel.getWorldMuzzlePosition();
    const ejectWorld = this.viewModel.getWorldEjectPosition();
    this.particles.spawnMuzzleFlash(muzzleWorld, shot.stats.isSuppressed);

    this.camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.camUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    this.particles.spawnShellCasing(ejectWorld, this.camRight, this.camUp);

    // Collect valid dynamic hitboxes
    const targets: HitboxTarget[] = [];
    if (this.activeConfig.mode === 'tactical_mp') {
      targets.push(...this.bots.getHitboxes(this.activeConfig.mpSubMode));
      if (this.activeConfig.mpSubMode === 'ffa') {
        for (const [id, mesh] of this.remoteMeshes) {
          const st = this.net.remoteBuffers.get(id)?.latest;
          if (st?.alive) targets.push(mesh.getHitbox(true));
        }
      }
    } else if (this.activeConfig.mode === 'zombies') {
      targets.push(...this.zombies.getHitboxes());
    } else if (this.activeConfig.mode === 'parcours') {
      targets.push(...this.parcours.getHitboxes());
    } else if (this.activeConfig.mode === 'tutorial') {
      targets.push(...this.tutorial.getHitboxes());
      targets.push(...this.bots.getHitboxes('ffa'));
      targets.push(...this.zombies.getHitboxes());
    }

    this.camera.getWorldPosition(this.rayOrigin);
    let anyHit = false;
    let bestHeadshot = false;
    let anyKill = false;
    let anyArmorBreak = false;

    for (let p = 0; p < shot.pellets; p++) {
      this.camera.getWorldDirection(this.rayDir);
      if (shot.spreadRad > 0.0001) {
        const angle = shot.pellets > 1 ? (p / shot.pellets) * Math.PI * 2 : Math.random() * Math.PI * 2;
        const radius =
          shot.pellets > 1
            ? (p === 0 ? 0 : shot.spreadRad * (0.45 + (p % 2) * 0.45))
            : Math.random() * shot.spreadRad;
        this.rayDir
          .addScaledVector(this.camRight, Math.cos(angle) * radius)
          .addScaledVector(this.camUp, Math.sin(angle) * radius)
          .normalize();
      }

      const res = Raycaster.castShot(
        this.rayOrigin,
        this.rayDir,
        140,
        this.world,
        targets,
        shot.penetrationCount
      );

      const tracerColor =
        shot.papTier === 3 ? 0xf59e0b : shot.papTier === 2 ? 0x38bdf8 : shot.papTier === 1 ? 0xff5226 : 0xffe4b5;
      if (p === 0 || shot.pellets <= 4 || p % 2 === 0) {
        this.particles.spawnTracer(muzzleWorld, res.worldHitPoint, tracerColor);
      }
      if (p === 0 && this.net.inLobby) {
        this.net.sendShot(
          muzzleWorld.x,
          muzzleWorld.y,
          muzzleWorld.z,
          res.worldHitPoint.x,
          res.worldHitPoint.y,
          res.worldHitPoint.z,
          shot.stats.isSuppressed
        );
      }

      if (res.hitWorld && res.entityHits.length === 0) {
        this.particles.spawnImpactBurst(res.worldHitPoint, res.worldHitNormal, 0xd8d5cd, 4);
      }

      for (const hit of res.entityHits) {
        anyHit = true;
        if (hit.isHeadshot) bestHeadshot = true;

        // Distance dropoff (disabled when High-Velocity mag equipped)
        const rangeMult =
          shot.stats.noDropoff || hit.distance <= shot.stats.effectiveRange
            ? 1.0
            : Math.max(0.62, 1 - (hit.distance - shot.stats.effectiveRange) * 0.008);
        const dmg = Math.round((hit.isHeadshot ? shot.damageHead : shot.damageBody) * rangeMult);

        this.particles.spawnImpactBurst(
          hit.point,
          this.rayDir.clone().negate(),
          hit.isHeadshot ? 0xff5226 : 0xffd166,
          hit.isHeadshot ? 9 : 5
        );

        if (hit.kind === 'bot') {
          const r = this.bots.damageBot(hit.targetId, dmg);
          if (r.killed && r.bot) {
            anyKill = true;
            this.registerKill(r.bot.name, shot.stats.base.shortName, hit.isHeadshot);
          }
        } else if (hit.kind === 'zombie') {
          const r = this.zombies.damageZombie(hit.targetId, dmg, hit.isHeadshot);
          if (r.armorBroken) anyArmorBreak = true;
          if (r.killed) {
            anyKill = true;
            this.kills++;
            if (hit.isHeadshot) this.headshots++;
            this.hud.pushKillfeed({
              killerName: this.settings.playerName,
              victimName: r.zombie?.kind === 'armored' ? 'Gepanzerter' : r.zombie?.kind === 'exploder' ? 'Sprenger' : 'Zombie',
              weaponName: shot.stats.base.shortName,
              isHeadshot: hit.isHeadshot,
              isLocalKiller: true,
            });
          }
        } else if (hit.kind === 'remote_player') {
          this.net.sendPlayerHit(hit.targetId, dmg, hit.isHeadshot, shot.stats.base.shortName);
        } else if (hit.kind === 'parcours_target') {
          const destroyed =
            this.activeConfig.mode === 'tutorial'
              ? this.tutorial.notifyDummyHit(hit.targetId)
              : this.parcours.hitTarget(hit.targetId, hit.isHeadshot);
          if (destroyed) {
            anyKill = true;
            this.kills++;
            if (hit.isHeadshot) this.headshots++;
          }
        }
      }
    }

    if (anyHit) {
      this.shotsHit++;
      this.hud.triggerHitmarker(bestHeadshot || anyKill);
      this.sound.playHitmarker(bestHeadshot, anyKill);
    }
    if (anyArmorBreak) {
      this.sound.playArmorBreak();
    }
  }

  private registerKill(victimName: string, weaponShort: string, isHeadshot: boolean): void {
    this.kills++;
    this.streak++;
    if (isHeadshot) this.headshots++;
    this.tutorial.notifyBotKilled();

    // Quick-Fix + Scavenger instant kill reward
    this.quickFixActiveTimer = 2.6;
    this.weaponSystem.scavengerTopUp();

    this.hud.pushKillfeed({
      killerName: this.settings.playerName,
      victimName,
      weaponName: weaponShort,
      isHeadshot,
      isLocalKiller: true,
    });

    if (this.streak === 3) {
      this.uavTimer = 25;
      this.sound.playStinger('uav');
      this.showPowerUpBanner('3ER-SERIE · UAV AKTIV (25 S)', 3.2);
    } else if (this.streak === 5 && !this.specialistActive) {
      this.specialistActive = true;
      this.sound.playStinger('powerup');
      this.showPowerUpBanner('5ER-SERIE · SPECIALIST OVERDRIVE', 3.5);
    }
  }

  private applyPlayerDamage(amount: number, _source: string): void {
    if (this.isDowned) return;
    if (this.activeConfig.mode === 'tutorial') {
      this.hp = Math.max(30, this.hp - amount);
      this.lastDamageTime = performance.now() / 1000;
      this.hud.triggerDamageFlash();
      return;
    }
    this.hp -= amount;
    this.lastDamageTime = performance.now() / 1000;
    this.quickFixActiveTimer = 0;
    this.hud.triggerDamageFlash();
    this.cameraRig.addShake(0.08, 0.12);

    if (this.hp <= 0) {
      this.deaths++;
      this.streak = 0;
      this.specialistActive = false;

      if (this.activeConfig.mode === 'zombies') {
        if (this.net.getPlayerCount() > 1) {
          this.isDowned = true;
          this.hp = 1;
          this.bleedoutTimer = 30;
          this.showPowerUpBanner('AM BODEN · WARTE AUF REVIVE [F]', 5.0);
        } else {
          this.endMatch(false, `ÜBERRANNT IN RUNDE ${this.zombies.round}`);
        }
      } else {
        this.hp = this.maxHp;
        const sp =
          this.currentMap.playerSpawns[
            Math.floor(Math.random() * this.currentMap.playerSpawns.length)
          ];
        this.player.spawn(sp.x, sp.y, sp.z, sp.yaw);
        this.weaponSystem.refillAllAmmo();
      }
    }
  }

  private executeZombieStationPurchase(
    kind: MapDefinition['zombieStations'][number]['kind'],
    currentPapTier: number
  ): void {
    const cost = this.zombies.getStationCost(
      { kind, x: 0, y: 0, z: 0, yaw: 0 },
      currentPapTier
    );
    if (!this.zombies.trySpend(cost)) return;
    this.sound.playStinger('buy');
    this.tutorial.notifyZombieUpgradePurchased();

    switch (kind) {
      case 'pack_a_punch': {
        const res = this.weaponSystem.upgradePackAPunch();
        if (res.ok) {
          this.showPowerUpBanner(`PACK-A-PUNCH STUFE ${'I'.repeat(res.newTier)}`, 3.2);
        }
        break;
      }
      case 'ammo_crate':
        this.weaponSystem.refillAllAmmo();
        this.showPowerUpBanner('MUNITION AUFGEFÜLLT', 2.2);
        break;
      case 'armory': {
        const idx = WEAPON_ORDER.indexOf(this.weaponSystem.activeWeaponId);
        const next = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
        this.weaponSystem.equipWeapon(next);
        this.showPowerUpBanner(`ARSENAL: ${this.weaponSystem.stats.base.name}`, 2.5);
        break;
      }
      case 'perk_jugger':
        this.zombies.perks.jugger = true;
        this.maxHp = 200;
        this.hp = 200;
        this.showPowerUpBanner('JUGGER-VEST · 200 HP', 2.8);
        break;
      case 'perk_speed':
        this.zombies.perks.speed = true;
        this.showPowerUpBanner('SPEED-RELOAD AKTIV', 2.8);
        break;
      case 'perk_doubletap':
        this.zombies.perks.doubleTap = true;
        this.showPowerUpBanner('DOUBLE-TAP AKTIV', 2.8);
        break;
      case 'perk_staminup':
        this.zombies.perks.staminUp = true;
        this.showPowerUpBanner('STAMIN-UP · UNENDL. TAC-SPRINT', 2.8);
        break;
    }
  }

  private checkCoopRevive(dt: number): string | null {
    if (!this.net.inLobby || this.isDowned) return null;
    for (const [id, buf] of this.net.remoteBuffers) {
      const st = buf.latest;
      if (!st || !st.isDowned) continue;
      const d = Math.hypot(st.x - this.player.position.x, st.z - this.player.position.z);
      if (d < 2.8) {
        if (this.input.isDown('KeyF')) {
          this.reviveProgress += dt;
          if (this.reviveProgress >= 3.5) {
            this.reviveProgress = 0;
            this.net.sendRevive(id);
            this.showPowerUpBanner(`${st.name} WIEDERBELEBT!`, 2.5);
          }
          return `WIEDERBELEBEN ${Math.round((this.reviveProgress / 3.5) * 100)}%`;
        } else {
          this.reviveProgress = 0;
        }
        return `[F] Gedrückt halten · ${st.name} wiederbeleben`;
      }
    }
    this.reviveProgress = 0;
    return null;
  }

  private updateNetworking(dt: number): void {
    if (!this.net.inLobby) return;
    this.netSendAccum += dt;
    if (this.netSendAccum >= 1 / 30) {
      this.netSendAccum = 0;
      this.net.sendPlayerState({
        id: this.net.localId,
        name: this.settings.playerName,
        x: this.player.position.x,
        y: this.player.position.y,
        z: this.player.position.z,
        vx: this.player.velocity.x,
        vy: this.player.velocity.y,
        vz: this.player.velocity.z,
        yaw: this.player.yaw,
        pitch: this.player.pitch,
        stance: this.player.stance,
        weaponId: this.weaponSystem.activeWeaponId,
        hp: this.hp,
        alive: true,
        isDowned: this.isDowned,
        ts: performance.now(),
      });
    }

    const friendly =
      this.activeConfig.mode === 'zombies' ||
      this.activeConfig.mode === 'parcours' ||
      this.activeConfig.mpSubMode === 'team';

    for (const [id, buf] of this.net.remoteBuffers) {
      const sample = buf.sample(this.remotePosScratch);
      if (!sample.state) continue;
      let mesh = this.remoteMeshes.get(id);
      if (!mesh) {
        mesh = new RemoteOperatorMesh(id, sample.state.name, friendly, this.scene);
        this.remoteMeshes.set(id, mesh);
      }
      const speed = Math.hypot(sample.state.vx, sample.state.vz);
      mesh.updatePose(
        dt,
        this.remotePosScratch,
        sample.yaw,
        sample.state.stance,
        speed,
        sample.state.alive
      );
    }
  }

  private clearRemoteMeshes(): void {
    for (const m of this.remoteMeshes.values()) m.dispose();
    this.remoteMeshes.clear();
  }

  private updateMinimap(nowSec: number): void {
    const actors: MinimapActor[] = [];
    const isNight =
      this.activeConfig.mode === 'zombies' ||
      (this.activeConfig.mode === 'tutorial' && this.zombies.active);

    if (this.activeConfig.mode === 'tactical_mp' || this.activeConfig.mode === 'tutorial') {
      for (const b of this.bots.bots) {
        if (!b.alive) continue;
        const isFriendly = this.activeConfig.mpSubMode === 'team' && b.team === 0;
        const recentlyFired = nowSec - b.lastShotPingTime < 1.8;
        if (isFriendly || this.uavTimer > 0 || recentlyFired || this.activeConfig.mode === 'tutorial') {
          actors.push({
            x: b.position.x,
            z: b.position.z,
            color: isFriendly ? '#0EA5E9' : '#EF4444',
            size: 3.2,
          });
        }
      }
    }
    if (this.activeConfig.mode === 'zombies' || (this.activeConfig.mode === 'tutorial' && this.zombies.active)) {
      for (const z of this.zombies.zombies) {
        if (!z.alive) continue;
        actors.push({
          x: z.position.x,
          z: z.position.z,
          color: z.kind === 'exploder' ? '#FF5226' : '#F59E0B',
          size: 2.6,
        });
      }
    }

    for (const [, buf] of this.net.remoteBuffers) {
      const st = buf.latest;
      if (!st || !st.alive) continue;
      actors.push({
        x: st.x,
        z: st.z,
        color: this.activeConfig.mpSubMode === 'ffa' && this.activeConfig.mode === 'tactical_mp' ? '#EF4444' : '#0EA5E9',
        size: 3.6,
      });
    }

    this.hud.minimap.render(
      this.currentMap,
      this.player.position.x,
      this.player.position.z,
      this.player.yaw,
      actors,
      isNight,
      isNight
    );
  }

  private updateHud(
    dt: number,
    promptText: string | null,
    promptAffordable: boolean,
    tutorialInfo: TutorialHudInfo | null = null
  ): void {
    const slot = this.weaponSystem.getActiveSlot();
    const fmtTime = (sec: number) => {
      const s = Math.max(0, Math.ceil(sec));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    };

    let tlL = 'KILLS';
    let tlV = `${this.kills}/${MP_KILL_TARGET}`;
    let tmL = 'ZEIT';
    let tmV = fmtTime(this.matchTimeRemaining);
    let trL = 'SERIE';
    let trV = `${this.streak}`;

    if (this.activeConfig.mode === 'zombies') {
      tlL = 'RUNDE';
      tlV = `${this.zombies.round}`;
      tmL = 'ZOMBIES';
      tmV = `${this.zombies.getAliveCount()}`;
      trL = 'PUNKTE';
      trV = this.zombies.points.toLocaleString('de-DE');
    } else if (this.activeConfig.mode === 'parcours') {
      tlL = 'RINGE';
      tlV = `${this.parcours.ringsCleared}/${this.parcours.totalRings}`;
      tmL = 'ZEIT';
      tmV = `${this.parcours.getEffectiveTime().toFixed(1)}s`;
      trL = 'ZIELE';
      trV = `${this.parcours.targetsCleared}/${this.parcours.totalTargets}`;
    } else if (this.activeConfig.mode === 'tutorial') {
      tlL = 'ACADEMY';
      tlV = `${this.tutorial.step}/10`;
      tmL = 'TOP KM/H';
      tmV = `${Math.round(this.player.topSpeedKmh)}`;
      trL = this.zombies.active ? 'PUNKTE' : 'BHOP';
      trV = this.zombies.active
        ? this.zombies.points.toLocaleString('de-DE')
        : `×${this.player.bhopChainCount}`;
    }

    this.hud.update(dt, {
      mode: this.activeConfig.mode,
      hp: this.hp,
      maxHp: this.maxHp,
      isDowned: this.isDowned,
      evadeReadyRatio: 1 - this.player.evadeCooldown / this.player.evadeMaxCooldown,
      uavActive: this.uavTimer > 0,
      specialistActive: this.specialistActive,
      perks: this.zombies.perks,
      weaponStats: this.weaponSystem.stats,
      ammoInMag: slot.ammoInMag,
      reserveAmmo: slot.reserveAmmo,
      infiniteReserve: this.activeConfig.mode !== 'zombies' && !(this.activeConfig.mode === 'tutorial' && this.zombies.active),
      papTier: slot.papTier,
      isReloading: this.weaponSystem.isReloading,
      reloadProgress: this.weaponSystem.reloadProgress,
      adsAlpha: this.weaponSystem.adsAlpha,
      sniperScopeActive: this.settings.adsZoomEnabled && this.weaponSystem.isSniperScopeActive(),
      speedKmh: this.player.currentSpeedKmh,
      bhopChain: this.player.bhopChainCount,
      stance: this.player.stance,
      topLeftLabel: tlL,
      topLeftValue: tlV,
      topMidLabel: tmL,
      topMidValue: tmV,
      topRightLabel: trL,
      topRightValue: trV,
      promptText,
      promptAffordable,
      powerUpBanner: this.powerUpBannerText,
      tutorialInfo,
    });
  }

  private endMatch(victory: boolean, headline: string): void {
    this.state = 'summary';
    this.input.exitPointerLock();

    const rec = this.records[this.activeConfig.mapId];
    let isNewRecord = false;
    let parcoursTimeSec: number | undefined;
    let parcoursMedal: string | undefined;

    if (this.activeConfig.mode === 'tactical_mp' && this.kills > rec.mpBestKills) {
      rec.mpBestKills = this.kills;
      isNewRecord = true;
    } else if (this.activeConfig.mode === 'zombies' && this.zombies.round > rec.zombiesBestRound) {
      rec.zombiesBestRound = this.zombies.round;
      isNewRecord = true;
    } else if (this.activeConfig.mode === 'parcours') {
      parcoursTimeSec = this.parcours.getEffectiveTime();
      parcoursMedal = this.parcours.getMedal(parcoursTimeSec);
      if (victory && (rec.parcoursBestSec === null || parcoursTimeSec < rec.parcoursBestSec)) {
        rec.parcoursBestSec = parcoursTimeSec;
        isNewRecord = true;
      }
    }

    if (isNewRecord) Storage.saveRecords(this.records);

    const summary: MatchSummaryData = {
      mode: this.activeConfig.mode,
      mapId: this.activeConfig.mapId,
      victory,
      headline,
      kills: this.kills,
      deaths: this.deaths,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      headshots: this.headshots,
      topSpeedKmh: this.player.topSpeedKmh,
      roundReached: this.activeConfig.mode === 'zombies' ? this.zombies.round : undefined,
      parcoursTimeSec,
      parcoursMedal,
      isNewRecord,
    };

    this.menu.showMatchSummary(summary);
  }
}
