import * as THREE from 'three';
import type { GameMode, PlayerStance, WeaponId } from '../core/EventBus';
import { EventBus } from '../core/EventBus';
import { InputManager } from '../core/InputManager';
import type { WeaponLoadouts } from '../core/Storage';
import { Gunsmith, type ComputedWeaponStats } from './Gunsmith';
import { WEAPON_ORDER } from './WeaponDefs';

export interface WeaponRuntimeSlot {
  weaponId: WeaponId;
  ammoInMag: number;
  reserveAmmo: number;
  papTier: number;
}

export interface FireShotInfo {
  weaponId: WeaponId;
  stats: ComputedWeaponStats;
  papTier: number;
  pellets: number;
  spreadRad: number;
  damageBody: number;
  damageHead: number;
  penetrationCount: number;
  recoilVert: number;
  recoilHoriz: number;
}

export class WeaponSystem {
  public slots: Record<WeaponId, WeaponRuntimeSlot>;
  public activeWeaponId: WeaponId = 'm4a1';
  public previousWeaponId: WeaponId = 'mp5';
  public stats!: ComputedWeaponStats;

  public adsAlpha = 0;
  public isReloading = false;
  public reloadProgress = 0;
  private reloadTimer = 0;
  private reloadDuration = 1.8;
  private tacticalReloadFlag = false;

  private fireCooldown = 0;
  private loadouts: WeaponLoadouts;
  private events: EventBus;
  private mode: GameMode = 'tactical_mp';

  public onWeaponChanged?: (weaponId: WeaponId, stats: ComputedWeaponStats, papTier: number) => void;

  constructor(loadouts: WeaponLoadouts, events: EventBus) {
    this.loadouts = loadouts;
    this.events = events;
    this.slots = {} as Record<WeaponId, WeaponRuntimeSlot>;
    this.resetAllSlots('tactical_mp', 'm4a1');
  }

  updateLoadouts(loadouts: WeaponLoadouts): void {
    this.loadouts = loadouts;
    this.recomputeActiveStats();
  }

  resetAllSlots(mode: GameMode, primaryWeapon: WeaponId): void {
    this.mode = mode;
    for (const id of WEAPON_ORDER) {
      const s = Gunsmith.computeStats(id, this.loadouts[id]);
      this.slots[id] = {
        weaponId: id,
        ammoInMag: s.magSize,
        reserveAmmo: s.magSize * s.base.reserveMags,
        papTier: 0,
      };
    }
    this.activeWeaponId = primaryWeapon;
    this.previousWeaponId = primaryWeapon === 'mp5' ? 'm4a1' : 'mp5';
    this.isReloading = false;
    this.reloadTimer = 0;
    this.adsAlpha = 0;
    this.fireCooldown = 0;
    this.recomputeActiveStats();
  }

  getActiveSlot(): WeaponRuntimeSlot {
    return this.slots[this.activeWeaponId];
  }

  getEffectiveMagSize(slot: WeaponRuntimeSlot): number {
    const s = Gunsmith.computeStats(slot.weaponId, this.loadouts[slot.weaponId]);
    return slot.papTier > 0 ? s.magSize * 2 : s.magSize;
  }

  equipWeapon(id: WeaponId): void {
    if (id === this.activeWeaponId) return;
    this.previousWeaponId = this.activeWeaponId;
    this.activeWeaponId = id;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.adsAlpha = 0;
    this.fireCooldown = 0.16;
    this.recomputeActiveStats();
  }

  upgradePackAPunch(): { ok: boolean; newTier: number } {
    const slot = this.getActiveSlot();
    if (slot.papTier >= 3) return { ok: false, newTier: slot.papTier };
    slot.papTier++;
    const cap = this.getEffectiveMagSize(slot);
    slot.ammoInMag = cap;
    slot.reserveAmmo = cap * this.stats.base.reserveMags;
    this.recomputeActiveStats();
    return { ok: true, newTier: slot.papTier };
  }

  refillAllAmmo(): void {
    for (const id of WEAPON_ORDER) {
      const slot = this.slots[id];
      const cap = this.getEffectiveMagSize(slot);
      slot.ammoInMag = cap;
      const base = Gunsmith.computeStats(id, this.loadouts[id]).base;
      slot.reserveAmmo = cap * base.reserveMags;
    }
    this.isReloading = false;
  }

  scavengerTopUp(): void {
    const slot = this.getActiveSlot();
    const cap = this.getEffectiveMagSize(slot);
    slot.ammoInMag = Math.min(cap + 1, slot.ammoInMag + Math.ceil(cap * 0.35));
    slot.reserveAmmo = Math.min(cap * 8, slot.reserveAmmo + cap);
  }

  isSniperScopeActive(): boolean {
    return this.stats.attachments.optic === 'sniper_scope' && this.adsAlpha > 0.86;
  }

  update(
    dt: number,
    input: InputManager,
    stance: PlayerStance,
    hasSpeedReload: boolean,
    hasDoubleTap: boolean,
    hasSpecialist: boolean,
    instaKillActive: boolean,
    allowAllSixSlots: boolean
  ): FireShotInfo | null {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Weapon Switching: 1-6, Wheel, Q
    if (allowAllSixSlots) {
      for (let i = 0; i < WEAPON_ORDER.length; i++) {
        if (input.wasPressed(`Digit${i + 1}`)) {
          this.equipWeapon(WEAPON_ORDER[i]);
        }
      }
      const wheel = input.consumeWheel();
      if (wheel !== 0) {
        const idx = WEAPON_ORDER.indexOf(this.activeWeaponId);
        const next = (idx + (wheel > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
        this.equipWeapon(WEAPON_ORDER[next]);
      }
    } else {
      input.consumeWheel();
      if (input.wasPressed('Digit1') || input.wasPressed('Digit2')) {
        this.equipWeapon(this.previousWeaponId);
      }
    }
    if (input.wasPressed('KeyQ')) {
      this.equipWeapon(this.previousWeaponId);
    }

    const slot = this.getActiveSlot();
    const effectiveCap = this.getEffectiveMagSize(slot);

    // Reload trigger
    if (input.wasPressed('KeyR') && !this.isReloading) {
      this.startReload(slot, effectiveCap, hasSpeedReload, hasSpecialist);
    }

    // Reload tick
    if (this.isReloading) {
      this.reloadTimer += dt;
      this.reloadProgress = Math.min(1, this.reloadTimer / this.reloadDuration);
      this.events.emit('reloadState', {
        reloading: true,
        progress: this.reloadProgress,
        tactical: this.tacticalReloadFlag,
      });
      if (this.reloadTimer >= this.reloadDuration) {
        this.completeReload(slot, effectiveCap);
      }
    }

    // Smooth 3D ADS transition governed directly by Gunsmith adsTimeMs
    const wantsAds = input.isMouseDown(2) && !this.isReloading;
    const adsSpeedMult = (hasSpeedReload ? 1.15 : 1.0) * (hasSpecialist ? 1.2 : 1.0);
    const adsRate = (1000 / this.stats.adsTimeMs) * adsSpeedMult;
    this.adsAlpha = THREE.MathUtils.clamp(
      this.adsAlpha + (wantsAds ? 1 : -1) * adsRate * dt,
      0,
      1
    );

    // Firing check
    const wantsFire =
      this.stats.base.fireMode === 'auto' ? input.isMouseDown(0) : input.wasMousePressed(0);

    if (wantsFire && this.fireCooldown <= 0 && !this.isReloading) {
      if (slot.ammoInMag <= 0) {
        this.startReload(slot, effectiveCap, hasSpeedReload, hasSpecialist);
        return null;
      }

      slot.ammoInMag--;
      const rpmMult = (hasDoubleTap ? 1.25 : 1.0) * (slot.papTier > 0 ? 1.1 : 1.0);
      this.fireCooldown = 60 / (this.stats.rpm * rpmMult);

      const papDmgMult = 1 + slot.papTier * 0.8;
      let damageBody = Math.round(this.stats.damageBody * papDmgMult);
      let damageHead = Math.round(this.stats.damageHead * papDmgMult);
      if (instaKillActive) {
        damageBody = 9999;
        damageHead = 9999;
      }

      const moveSpreadBonus =
        stance === 'dive' ? 0.55 : stance === 'slide' ? 0.35 : stance === 'tac_sprint' ? 0.65 : 0;
      const spreadDeg = THREE.MathUtils.lerp(
        this.stats.hipSpreadDeg + moveSpreadBonus,
        this.stats.adsSpreadDeg,
        this.adsAlpha
      );

      let pen = this.stats.base.penetrationCount;
      if (this.mode === 'zombies') {
        pen = Math.max(pen, hasDoubleTap ? 3 : 2);
      }

      this.events.emit('weaponFired', {
        weaponId: this.activeWeaponId,
        isSuppressed: this.stats.isSuppressed,
        papTier: slot.papTier,
      });

      if (slot.ammoInMag === 0) {
        this.startReload(slot, effectiveCap, hasSpeedReload, hasSpecialist);
      }

      return {
        weaponId: this.activeWeaponId,
        stats: this.stats,
        papTier: slot.papTier,
        pellets: this.stats.base.pellets,
        spreadRad: THREE.MathUtils.degToRad(spreadDeg),
        damageBody,
        damageHead,
        penetrationCount: pen,
        recoilVert: this.stats.recoilVert * (1 - this.adsAlpha * 0.2),
        recoilHoriz: this.stats.recoilHoriz * (1 - this.adsAlpha * 0.25),
      };
    }

    return null;
  }

  private startReload(
    slot: WeaponRuntimeSlot,
    cap: number,
    hasSpeedReload: boolean,
    hasSpecialist: boolean
  ): void {
    const infiniteReserve = this.mode !== 'zombies';
    if (!infiniteReserve && slot.reserveAmmo <= 0) return;
    const maxTarget = slot.ammoInMag > 0 ? cap + 1 : cap;
    if (slot.ammoInMag >= maxTarget) return;

    this.tacticalReloadFlag = slot.ammoInMag > 0;
    const baseTime = this.tacticalReloadFlag
      ? this.stats.tacticalReloadTimeSec
      : this.stats.reloadTimeSec;
    const speedMult = (hasSpeedReload ? 0.6 : 1.0) * (hasSpecialist ? 0.8 : 1.0);
    this.reloadDuration = Math.max(0.55, baseTime * speedMult);
    this.reloadTimer = 0;
    this.reloadProgress = 0;
    this.isReloading = true;
    this.events.emit('reloadState', {
      reloading: true,
      progress: 0,
      tactical: this.tacticalReloadFlag,
    });
  }

  private completeReload(slot: WeaponRuntimeSlot, cap: number): void {
    const target = this.tacticalReloadFlag ? cap + 1 : cap;
    const needed = Math.max(0, target - slot.ammoInMag);
    if (this.mode !== 'zombies') {
      slot.ammoInMag = target;
    } else {
      const take = Math.min(needed, slot.reserveAmmo);
      slot.ammoInMag += take;
      slot.reserveAmmo -= take;
    }
    this.isReloading = false;
    this.reloadTimer = 0;
    this.reloadProgress = 0;
    this.events.emit('reloadState', { reloading: false, progress: 0, tactical: false });
  }

  private recomputeActiveStats(): void {
    this.stats = Gunsmith.computeStats(this.activeWeaponId, this.loadouts[this.activeWeaponId]);
    const slot = this.getActiveSlot();
    const cap = this.getEffectiveMagSize(slot);
    if (slot.ammoInMag > cap + 1) slot.ammoInMag = cap;
    this.onWeaponChanged?.(this.activeWeaponId, this.stats, slot.papTier);
  }
}
