import * as THREE from 'three';
import type { MoveInput } from '../core/InputManager';
import type { Stance, Surface } from '../core/types';
import { CollisionWorld, VAULT_ROOM } from '../physics/CollisionWorld';

const GRAVITY = 24.5;
const PLAYER_RADIUS = 0.38;
const STAND_HEIGHT = 1.8;
const CROUCH_HEIGHT = 1.05;
const DIVE_HEIGHT = 0.78;

const STAND_EYE = 1.62;
const CROUCH_EYE = 0.9;
const DIVE_EYE = 0.58;

/** Metres per second that are really reached. */
export const WALK_SPEED = 4.8;
export const SPRINT_SPEED = 6.7;
const TAC_SPRINT_SPEED = 8.3;
const SLIDE_IMPULSE_SPEED = 13.2;
const SLIDE_TIME = 0.85;
const SLIDE_DRAG = 1.15;
const DIVE_HORIZ_SPEED = 12.4;
const DIVE_UP_SPEED = 4.8;
const JUMP_SPEED = 8.4;
const EVADE_SPEED = 15.0;
const CROUCH_SPEED = 2.7;
/** Slides push up to here, faster players keep what they have. */
const SLIDE_PUSH_MAX = 17;
/**
 * Air movement of Counter-Strike in metres (1 unit = 1.905 cm). The keys only ever add speed until 30 units per second
 * point their way, so running straight wins nothing and turning into the strafe key wins 30 units for every radian.
 */
const CS_UNIT = 0.01905;
const AIR_WISH = 30 * CS_UNIT;
/** sv_airaccelerate 100 as on bunny hop servers, times the 250 units of a running player. */
const AIR_ACCEL = 100 * 250 * CS_UNIT;
/** Takes the place of sv_maxvelocity. Below it nothing slows a hop down. */
const AIR_MAX = 34;
const WALL_RUN = 1.15;
const WALL_KICKS = 3;
/** Metres above the floor from which a press of the key means the hop on landing and not one in the air. */
const HOP_SOON = 1.1;
const VAULT_TIME = 0.2;
/** Share of the pace that at least goes over the edge. */
const VAULT_INTO = 0.4;
/** Metres per second the eye moves at most when the body gets up or down. */
const EYE_PACE = 6;
const LAND_SPRING = 18;
/** Pull of a slope on a sliding player, per unit of steepness. */
const SLOPE_PULL = 74;

export interface MovementModState {
  weaponSpeedMult: number;
  isAds: boolean;
  endurance: boolean;
  overdrive: boolean;
  autoTacSprint: boolean;
  isDowned: boolean;
  /** Jumps in the middle of the air, and a factor for the pace on the ground. Only the night shift sells them. */
  airJumps?: number;
  pace?: number;
}

export class PlayerController {
  public position = new THREE.Vector3(0, 1, 0);
  public prevPosition = new THREE.Vector3(0, 1, 0);
  public velocity = new THREE.Vector3();

  public yaw = 0;
  public pitch = 0;

  public grounded = false;
  public stance: Stance = 'stand';
  public eyeHeight = STAND_EYE;
  public currentHeight = STAND_HEIGHT;

  // Timers & state
  private coyoteTimer = 0;
  public tacSprintStamina = 4.0;
  private tacSprintActive = false;

  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDir = new THREE.Vector3();

  private diveTimer = 0;
  private diveRecoverTimer = 0;
  private diveDir = new THREE.Vector3();

  private airJumpsUsed = 0;
  private wallKicksUsed = 0;
  private wallKickRoll = 0;

  private vaultActive = false;
  private vaultTimer = 0;
  private vaultStartY = 0;
  private vaultTargetY = 0;
  private vaultTime = VAULT_TIME;
  private vaultSpeed = 0;
  private vaultDir = new THREE.Vector3();

  public evadeCooldown = 0;
  public evadeMaxCooldown = 3.0;
  private evadeActiveTimer = 0;
  private evadeDir = new THREE.Vector3();

  public stepSpringOffset = 0;
  public landingImpulse = 0;
  private landingVel = 0;
  private slope = { x: 0, z: 0 };
  /** Height of the eye above the feet, now and one step ago: the camera blends the two like the position. */
  public eye = STAND_EYE;
  public prevEye = STAND_EYE;
  public topSpeedKmh = 0;
  public currentSpeedKmh = 0;
  public lateralBankInput = 0;
  public bhopChainCount = 0;
  public lastVaultCount = 0;
  public lastWallKickCount = 0;
  public slideCancelCount = 0;
  private groundContactTimer = 0;

  // Audio cue callbacks
  public onJump?: () => void;
  public onAirJump?: () => void;
  public onSlideStart?: () => void;
  public onDiveStart?: () => void;
  public onEvade?: () => void;
  public onLand?: (intensity: number) => void;
  public onFallOutOfWorld?: () => void;

  // Scratch vectors (no per-tick allocation)
  private wishDir = new THREE.Vector3();
  private forwardVec = new THREE.Vector3();
  private rightVec = new THREE.Vector3();
  private wallNormal = new THREE.Vector3();
  private wallRunTimer = 0;
  private wallRunUsed = false;
  /** The wall of the last run: a kick to another one starts a new run. */
  private lastWall = new THREE.Vector3();
  private lastKick = new THREE.Vector3();
  /** Slide pressed in the air, starts on touchdown. */
  private slideQueued = false;
  /** Speed won by the last air strafe, per second. The HUD shows it. */
  public strafeGain = 0;
  get wallRunning(): boolean {
    return this.wallRunTimer > 0 && !this.grounded;
  }
  public surface: Surface = 'concrete';

  spawn(x: number, y: number, z: number, yaw = 0): void {
    this.position.set(x, y, z);
    this.prevPosition.copy(this.position);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = 0;
    this.grounded = false;
    this.stance = 'stand';
    this.eyeHeight = STAND_EYE;
    this.currentHeight = STAND_HEIGHT;
    this.slideTimer = 0;
    this.diveTimer = 0;
    this.diveRecoverTimer = 0;
    this.vaultActive = false;
    this.wallKicksUsed = this.airJumpsUsed = 0;
    this.bhopChainCount = 0;
    this.lastVaultCount = 0;
    this.lastWallKickCount = 0;
    this.slideCancelCount = 0;
    this.groundContactTimer = 0;
    this.tacSprintStamina = 4.0;
    this.evadeCooldown = 0;
    this.stepSpringOffset = 0;
    this.landingImpulse = this.landingVel = 0;
    this.eye = this.prevEye = this.eyeHeight;
    this.evadeActiveTimer = 0;
    this.wallRunTimer = 0;
    this.wallRunUsed = false;
    this.slideQueued = false;
    this.strafeGain = 0;
  }

  /** Angles in radians. */
  look(dyaw: number, dpitch: number): void {
    this.yaw += dyaw;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dpitch, -Math.PI * 0.485, Math.PI * 0.485);
  }

  stepPhysics(dt: number, input: MoveInput, world: CollisionWorld, mods: MovementModState): void {
    this.prevEye = this.eye;
    this.move(dt, input, world, mods);
    this.eye = this.eyeHeight + this.stepSpringOffset + this.landingImpulse;
  }
  /**
   * One step along something that carries the player, in place of `stepPhysics`: the given pace, no gravity and no keys.
   * False when something is in the way.
   */
  carried(dt: number, vx: number, vy: number, vz: number, world: CollisionWorld): boolean {
    this.prevEye = this.eye;
    this.prevPosition.copy(this.position);
    this.velocity.set(vx, vy, vz);
    this.stance = 'stand';
    this.grounded = false;
    this.slideTimer = this.wallRunTimer = 0;
    this.slideQueued = this.wallRunUsed = false;
    this.airJumpsUsed = this.wallKicksUsed = 0;
    this.stepSpringOffset = THREE.MathUtils.lerp(this.stepSpringOffset, 0, Math.min(1, dt * 18));
    this.landingVel += (-LAND_SPRING * LAND_SPRING * this.landingImpulse - 2 * LAND_SPRING * this.landingVel) * dt;
    this.landingImpulse += this.landingVel * dt;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, STAND_EYE, Math.min(1, dt * 10));
    if (this.canStand(world)) this.currentHeight = STAND_HEIGHT;
    const { x, y, z } = this.position;
    world.resolveMovement(this.position, this.velocity, PLAYER_RADIUS, this.currentHeight, dt, false);
    this.eye = this.eyeHeight + this.stepSpringOffset + this.landingImpulse;
    this.updateSpeedMetrics();
    const way = Math.hypot(this.position.x - x, this.position.y - y, this.position.z - z);
    return way > Math.hypot(vx, vy, vz) * dt * 0.5;
  }
  private move(dt: number, input: MoveInput, world: CollisionWorld, mods: MovementModState): void {
    this.prevPosition.copy(this.position);

    this.evadeMaxCooldown = mods.endurance ? 2.0 : 3.0;
    if (this.evadeCooldown > 0) this.evadeCooldown = Math.max(0, this.evadeCooldown - dt);
    if (this.slideCooldown > 0) this.slideCooldown = Math.max(0, this.slideCooldown - dt);
    if (this.wallKickRoll !== 0) {
      this.wallKickRoll = THREE.MathUtils.lerp(this.wallKickRoll, 0, Math.min(1, dt * 10));
    }

    // Smooth step spring decay
    this.stepSpringOffset = THREE.MathUtils.lerp(this.stepSpringOffset, 0, Math.min(1, dt * 18));
    // The knees give way and come back, never within a single picture
    this.landingVel += (-LAND_SPRING * LAND_SPRING * this.landingImpulse - 2 * LAND_SPRING * this.landingVel) * dt;
    this.landingImpulse += this.landingVel * dt;

    // Downed state (Co-op Zombies Last Stand)
    if (mods.isDowned) {
      this.stance = 'downed';
      this.currentHeight = DIVE_HEIGHT;
      this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, 0.56, Math.min(1, dt * 12));
      this.computeWishDir(input);
      const crawlSpeed = 2.1;
      this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, this.wishDir.x * crawlSpeed, Math.min(1, dt * 10));
      this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, this.wishDir.z * crawlSpeed, Math.min(1, dt * 10));
      this.velocity.y -= GRAVITY * dt;
      const res = world.resolveMovement(this.position, this.velocity, PLAYER_RADIUS, this.currentHeight, dt);
      this.grounded = res.grounded;
      this.updateSpeedMetrics();
      return;
    }

    // Active Ledge Vault / Mantle
    if (this.vaultActive) {
      this.vaultTimer += dt;
      const t = Math.min(1, this.vaultTimer / this.vaultTime);
      const eased = t * t * (3 - 2 * t);
      this.position.y = THREE.MathUtils.lerp(this.vaultStartY, this.vaultTargetY + 0.04, eased);
      // Back up to speed while climbing, so a fast run flows over the edge
      const pace = THREE.MathUtils.lerp(3, this.vaultSpeed, t) * dt;
      const nx = this.position.x + this.vaultDir.x * pace;
      const nz = this.position.z + this.vaultDir.z * pace;
      if (world.hasHeadroom(nx, this.vaultTargetY + 0.04, nz, PLAYER_RADIUS * 0.85, VAULT_ROOM)) {
        this.position.x = nx;
        this.position.z = nz;
      }
      this.velocity.y = 0;
      if (t >= 1) {
        this.vaultActive = false;
        this.grounded = true;
        this.velocity.x = this.vaultDir.x * this.vaultSpeed;
        this.velocity.z = this.vaultDir.z * this.vaultSpeed;
        if (!this.canStand(world)) this.currentHeight = CROUCH_HEIGHT;
      }
      this.updateSpeedMetrics();
      return;
    }

    const wasGrounded = this.grounded;
    const prevVelY = this.velocity.y;
    const speedBonus = mods.weaponSpeedMult * (mods.overdrive ? 1.16 : 1.0) * (mods.endurance ? 1.1 : 1.0) * (mods.pace ?? 1);

    this.computeWishDir(input);
    const hasMoveInput = this.wishDir.lengthSq() > 0.001;

    // 1. Quick-Evade (E) - 360 degree directional micro-dash
    if (input.stepPressed('evade') && this.evadeCooldown <= 0) {
      this.evadeDir.copy(hasMoveInput ? this.wishDir : this.forwardVec).normalize();
      this.evadeActiveTimer = 0.16;
      this.evadeCooldown = this.evadeMaxCooldown;
      this.velocity.x = this.evadeDir.x * EVADE_SPEED;
      this.velocity.z = this.evadeDir.z * EVADE_SPEED;
      this.velocity.y = Math.max(this.velocity.y, 1.5);
      this.slideTimer = 0;
      this.onEvade?.();
    }

    // 2. 360-Degree Combat Dive (AltLeft or KeyV)
    if (input.stepPressed('dive') && this.grounded && this.diveTimer <= 0 && this.diveRecoverTimer <= 0) {
      this.diveDir.copy(hasMoveInput ? this.wishDir : this.forwardVec).normalize();
      this.diveTimer = 0.65;
      this.slideTimer = 0;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.velocity.x = this.diveDir.x * DIVE_HORIZ_SPEED * speedBonus;
      this.velocity.z = this.diveDir.z * DIVE_HORIZ_SPEED * speedBonus;
      this.velocity.y = DIVE_UP_SPEED;
      this.stance = 'dive';
      this.onDiveStart?.();
    }

    // 3. 360-Degree Omni-Slide & Slide-Cancel (KeyC or ControlLeft)
    if (input.stepPressed('slide')) this.slideQueued = true;
    else if (!input.isDown('slide')) this.slideQueued = false;
    const wantsSlide = this.slideQueued;
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (wantsSlide && this.grounded && this.slideTimer <= 0 && this.diveTimer <= 0) {
      this.slideQueued = false;
      if (horizSpeed > 6.2 && this.slideCooldown <= 0) {
        this.slideDir
          .copy(hasMoveInput ? this.wishDir : this.velocity)
          .setY(0)
          .normalize();
        const boostSpeed = Math.max(horizSpeed, Math.min(horizSpeed * 1.12, SLIDE_PUSH_MAX), SLIDE_IMPULSE_SPEED * speedBonus);
        this.velocity.x = this.slideDir.x * boostSpeed;
        this.velocity.z = this.slideDir.z * boostSpeed;
        this.slideTimer = SLIDE_TIME;
        this.slideCooldown = 1.0;
        this.stance = 'slide';
        this.onSlideStart?.();
      }
    }

    // 4. Counter-Strike Auto-Bunnyhop (hold Space) / Slide-Cancel / Wall-Kick
    if (this.grounded) {
      this.coyoteTimer = 0.1;
      this.wallKicksUsed = this.airJumpsUsed = 0;
      this.wallRunUsed = false;
      this.wallRunTimer = 0;
      this.groundContactTimer += dt;
      if (this.groundContactTimer > 0.18) {
        this.bhopChainCount = 0;
      }
    } else {
      this.groundContactTimer = 0;
      if (this.coyoteTimer > 0) {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }
    }

    const spaceHeld = input.isDown('jump');
    const freshJumpTap = input.hasBufferedJump();

    if (this.slideTimer > 0 && freshJumpTap) {
      // Authentic CoD Slide-Cancel: clear slide friction, restore Tac-Sprint stamina, chain into hop!
      this.slideTimer = 0;
      this.slideCancelCount++;
      this.tacSprintStamina = Math.min(4.0, this.tacSprintStamina + 1.5);
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.bhopChainCount++;
      input.consumeBufferedJump();
      this.onJump?.();
    } else if ((this.grounded && spaceHeld) || (this.coyoteTimer > 0 && freshJumpTap)) {
      // Classic Counter-Strike Bunnyhop: holding Space jumps on the exact landing tick
      // BEFORE ground friction runs, preserving 100% horizontal bhop speed!
      if (this.groundContactTimer < 0.06 && Math.hypot(this.velocity.x, this.velocity.z) > 6.5) {
        this.bhopChainCount++;
      } else {
        this.bhopChainCount = Math.max(1, this.bhopChainCount);
      }
      this.velocity.y = JUMP_SPEED;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.diveTimer = 0;
      this.diveRecoverTimer = 0;
      input.consumeBufferedJump();
      this.onJump?.();
    } else if (freshJumpTap && this.diveTimer <= 0 && !this.grounded && (this.wallKicksUsed < WALL_KICKS || mods.airJumps)) {
      // Tactical Wall-Kick off vertical wall (requires fresh Space tap in mid-air)
      const wallNormal = this.wallNormal;
      const found = this.wallKicksUsed < WALL_KICKS && world.probeWall(this.position, PLAYER_RADIUS, this.currentHeight, 0.65, wallNormal);
      // One kick per wall: up is only possible between two of them
      if (found && !(this.wallKicksUsed > 0 && wallNormal.dot(this.lastKick) > 0.3)) {
        this.lastKick.copy(wallNormal);
        this.wallRunTimer = 0;
        this.lastWall.copy(wallNormal);
        this.wallKicksUsed++;
        this.lastWallKickCount++;
        const tangentSpeed = Math.max(11.8 * speedBonus, Math.hypot(this.velocity.x, this.velocity.z));
        const kick = hasMoveInput ? this.wishDir : this.forwardVec;
        // Whoever leans into the wall still leaves it
        const into = Math.min(0, kick.x * wallNormal.x + kick.z * wallNormal.z);
        this.velocity.x = (kick.x - wallNormal.x * into) * tangentSpeed * 0.8 + wallNormal.x * 5.8;
        this.velocity.z = (kick.z - wallNormal.z * into) * tangentSpeed * 0.8 + wallNormal.z * 5.8;
        this.velocity.y = 7.8;
        const rightDot = wallNormal.x * this.rightVec.x + wallNormal.z * this.rightVec.z;
        this.wallKickRoll = rightDot * 0.16;
        input.consumeBufferedJump();
        this.onJump?.();
      } else if (this.airJumpsUsed < (mods.airJumps ?? 0) && !this.landsSoon(world)) {
        this.airJumpsUsed++;
        this.wallRunTimer = 0;
        this.velocity.y = JUMP_SPEED;
        // The pace stays, the keys decide where it goes: that is what makes it more than a higher jump
        const pace = Math.max(Math.hypot(this.velocity.x, this.velocity.z), hasMoveInput ? SPRINT_SPEED * speedBonus : 0);
        if (hasMoveInput) {
          this.velocity.x = this.wishDir.x * pace;
          this.velocity.z = this.wishDir.z * pace;
        }
        input.consumeBufferedJump();
        (this.onAirJump ?? this.onJump)?.();
      }
    }

    // 5. Horizontal velocity integration by movement state
    let gain = 0;
    if (this.evadeActiveTimer > 0) {
      this.evadeActiveTimer -= dt;
      this.velocity.x = this.evadeDir.x * EVADE_SPEED;
      this.velocity.z = this.evadeDir.z * EVADE_SPEED;
    } else if (this.diveTimer > 0) {
      this.diveTimer -= dt;
      this.stance = 'dive';
      // Allow subtle air steering while rotating freely 360° & shooting mid-air
      this.velocity.x += this.wishDir.x * 4.0 * dt;
      this.velocity.z += this.wishDir.z * 4.0 * dt;
      if (this.grounded && this.velocity.y <= 0 && this.diveTimer < 0.5) {
        this.diveTimer = 0;
        this.diveRecoverTimer = 0.32;
      }
    } else if (this.diveRecoverTimer > 0) {
      this.diveRecoverTimer -= dt;
      this.stance = 'dive';
      const drag = Math.exp(-5.5 * dt);
      this.velocity.x *= drag;
      this.velocity.z *= drag;
    } else if (this.slideTimer > 0) {
      this.stance = 'slide';
      // Downhill the slide does not run out, it picks up speed
      world.slopeAt(this.position.x, this.position.y, this.position.z, this.slope);
      const fall = -(this.slope.x * this.velocity.x + this.slope.z * this.velocity.z);
      if (fall > 0.5) {
        const pull = (SLOPE_PULL * dt) / (1 + this.slope.x * this.slope.x + this.slope.z * this.slope.z);
        this.velocity.x -= this.slope.x * pull;
        this.velocity.z -= this.slope.z * pull;
      } else this.slideTimer -= dt;
      // Gentle steering during 360° slide + smooth deceleration
      this.velocity.x += this.wishDir.x * 5.2 * dt;
      this.velocity.z += this.wishDir.z * 5.2 * dt;
      const slideDrag = Math.exp(-SLIDE_DRAG * dt);
      this.velocity.x *= slideDrag;
      this.velocity.z *= slideDrag;
      if (Math.hypot(this.velocity.x, this.velocity.z) < 4.5 || !this.grounded) {
        if (!this.grounded) {
          // Keep momentum cleanly into slide-hop!
          this.slideTimer = 0;
        }
      }
    } else if (this.grounded) {
      // Omnidirectional 360° Sprint & Tactical Sprint (including sideways and backwards!)
      const shiftHeld = input.isDown('sprint');
      const wantsSprint = hasMoveInput && !mods.isAds && (shiftHeld || mods.autoTacSprint);

      if (wantsSprint && (shiftHeld || mods.autoTacSprint) && (this.tacSprintStamina > 0.25 || mods.endurance)) {
        this.tacSprintActive = true;
      } else if (!wantsSprint) {
        this.tacSprintActive = false;
      }

      if (this.tacSprintActive) {
        if (!mods.endurance) {
          this.tacSprintStamina = Math.max(0, this.tacSprintStamina - dt);
          if (this.tacSprintStamina <= 0) this.tacSprintActive = false;
        }
      } else {
        this.tacSprintStamina = Math.min(4.0, this.tacSprintStamina + dt * 2.0);
      }

      const low = input.isDown('slide') || !this.canStand(world);
      let targetSpeed = WALK_SPEED * speedBonus;
      if (low) {
        targetSpeed = CROUCH_SPEED * speedBonus;
        this.stance = 'crouch';
        this.tacSprintActive = false;
      } else if (mods.isAds) {
        targetSpeed = WALK_SPEED * 0.62 * speedBonus;
        this.stance = 'stand';
      } else if (this.tacSprintActive && wantsSprint) {
        targetSpeed = TAC_SPRINT_SPEED * speedBonus;
        this.stance = 'tac_sprint';
      } else if (wantsSprint) {
        targetSpeed = SPRINT_SPEED * speedBonus;
        this.stance = 'sprint';
      } else {
        this.stance = 'stand';
      }

      // Quick to start and to turn, slower to lose speed won by a slide or a hop
      if (hasMoveInput) {
        const over = Math.hypot(this.velocity.x, this.velocity.z) > targetSpeed + 0.4;
        const k = 1 - Math.exp(-(over ? 5.5 : 15) * dt);
        this.velocity.x += (this.wishDir.x * targetSpeed - this.velocity.x) * k;
        this.velocity.z += (this.wishDir.z * targetSpeed - this.velocity.z) * k;
      } else {
        const drop = Math.exp(-11 * dt);
        this.velocity.x *= drop;
        this.velocity.z *= drop;
      }
    } else {
      // PM_AirAccelerate
      if (hasMoveInput) {
        const before = Math.hypot(this.velocity.x, this.velocity.z);
        const add = AIR_WISH - (this.velocity.x * this.wishDir.x + this.velocity.z * this.wishDir.z);
        if (add > 0) {
          const a = Math.min(AIR_ACCEL * dt, add);
          this.velocity.x += this.wishDir.x * a;
          this.velocity.z += this.wishDir.z * a;
        }
        const after = Math.hypot(this.velocity.x, this.velocity.z);
        if (after > AIR_MAX && after > before) {
          const k = Math.max(before, AIR_MAX) / after;
          this.velocity.x *= k;
          this.velocity.z *= k;
        }
        gain = Math.max(0, after - before) / dt;
      }
      // A hop out of a slide or a dive gets up again, otherwise the view stays at the knees for the whole chain
      if ((this.stance === 'crouch' || this.stance === 'slide' || this.stance === 'dive') && !input.isDown('slide')) this.stance = 'stand';
    }

    this.strafeGain = THREE.MathUtils.lerp(this.strafeGain, this.grounded ? 0 : gain, Math.min(1, dt * 9));

    // 6. Gravity & Collision Resolution
    const carryX = this.velocity.x;
    const carryZ = this.velocity.z;
    const carry = Math.hypot(carryX, carryZ);
    this.updateWallRun(dt, input, world);
    this.velocity.y -= GRAVITY * (this.wallRunTimer > 0 ? 0.16 : 1) * dt;

    const targetHeight =
      this.stance === 'dive' ? DIVE_HEIGHT : this.stance === 'slide' || this.stance === 'crouch' ? CROUCH_HEIGHT : STAND_HEIGHT;
    if (targetHeight > this.currentHeight) {
      if (this.canStand(world, targetHeight)) {
        this.currentHeight = targetHeight;
      }
    } else {
      this.currentHeight = targetHeight;
    }

    const res = world.resolveMovement(this.position, this.velocity, PLAYER_RADIUS, this.currentHeight, dt, wasGrounded);
    this.grounded = res.grounded;
    if (res.grounded) this.surface = res.surface;
    if (res.ground && (res.ground.moveX || res.ground.moveZ)) {
      this.position.x += res.ground.moveX ?? 0;
      this.position.z += res.ground.moveZ ?? 0;
    }

    if (res.steppedUp > 0.01) {
      this.stepSpringOffset -= res.steppedUp;
    }

    // Ledge Vault trigger when pressing Space against a vaultable edge
    // Holding jump vaults; falling past an edge while pushing towards it grabs it as well
    const ledgeGrab = this.velocity.y < -1.5 && hasMoveInput && this.diveTimer <= 0;
    if (res.vaultY !== null && !this.grounded && (input.isDown('jump') || input.hasBufferedJump() || ledgeGrab)) {
      this.vaultActive = true;
      this.lastVaultCount++;
      this.vaultTimer = 0;
      this.vaultStartY = this.position.y;
      this.vaultTargetY = res.vaultY;
      // Low edges cost less time, and speed survives the climb
      this.vaultTime = VAULT_TIME * THREE.MathUtils.clamp((res.vaultY - this.position.y) / 1.2, 0.55, 1.1);
      this.vaultSpeed = Math.max(carry * 0.92, 4);
      this.vaultTime *= THREE.MathUtils.clamp(9 / this.vaultSpeed, 0.65, 1);
      // Fast players go on the way they fly, the strafe key points somewhere else. Everybody gets onto the edge, not along it
      if (carry > SPRINT_SPEED) this.vaultDir.set(carryX / carry, 0, carryZ / carry);
      else this.vaultDir.copy(hasMoveInput ? this.wishDir : this.forwardVec).normalize();
      const into = VAULT_INTO + this.vaultDir.x * res.vaultX + this.vaultDir.z * res.vaultZ;
      if (into > 0) {
        this.vaultDir.x -= res.vaultX * into;
        this.vaultDir.z -= res.vaultZ * into;
        this.vaultDir.normalize();
      }
      this.slideTimer = 0;
      this.diveTimer = 0;
      input.consumeBufferedJump();
      this.onJump?.();
    }

    // Jump Pad trigger
    if (res.jumpPad) {
      this.velocity.y = res.jumpPad.boostY;
      this.velocity.x += res.jumpPad.boostX;
      this.velocity.z += res.jumpPad.boostZ;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.onJump?.();
    }

    // Landing feel
    if (!wasGrounded && this.grounded && prevVelY < -4.5) {
      const intensity = Math.min(1, Math.abs(prevVelY) / 16);
      // A chain of hops stays level, otherwise the picture pumps on every touch
      this.landingVel -= intensity * (input.isDown('jump') ? 0.05 : 0.14) * LAND_SPRING * Math.E;
      this.onLand?.(intensity);
    }

    // Kill-plane safeguard
    if (this.position.y < world.killPlaneY) {
      this.onFallOutOfWorld?.();
    }

    // Smooth eye height transition
    const targetEye = this.stance === 'dive' ? DIVE_EYE : this.currentHeight < STAND_HEIGHT - 0.1 ? CROUCH_EYE : STAND_EYE;
    const rise = (targetEye - this.eyeHeight) * Math.min(1, dt * 15);
    this.eyeHeight += THREE.MathUtils.clamp(rise, -EYE_PACE * dt, EYE_PACE * dt);

    // Lateral velocity projection for subtle Omnimovement camera banking
    const latVel = this.velocity.x * this.rightVec.x + this.velocity.z * this.rightVec.z;
    this.lateralBankInput = THREE.MathUtils.clamp(-latVel / 11, -1, 1);

    this.updateSpeedMetrics();
  }

  /** Falling and nearly down: a hop is about to begin. */
  private landsSoon(world: CollisionWorld): boolean {
    const p = this.position;
    return this.velocity.y < 0 && world.floorBelow(p.x, p.y + 0.1, p.z, HOP_SOON) !== null;
  }
  private canStand(world: CollisionWorld, height = STAND_HEIGHT): boolean {
    return world.hasHeadroom(this.position.x, this.position.y, this.position.z, PLAYER_RADIUS, height);
  }

  /** One short run along a wall per jump, started by holding jump at sprint speed. */
  private updateWallRun(dt: number, input: MoveInput, world: CollisionWorld): void {
    if (this.wallRunTimer > 0) {
      this.wallRunTimer -= dt;
      const still =
        input.isDown('jump') && !this.grounded && world.probeWall(this.position, PLAYER_RADIUS, this.currentHeight, 0.4, this.wallNormal);
      if (!still) this.wallRunTimer = 0;
      else {
        this.stance = 'wallrun';
        const side = this.wallNormal.x * this.rightVec.x + this.wallNormal.z * this.rightVec.z;
        this.wallKickRoll = THREE.MathUtils.lerp(this.wallKickRoll, side * -0.14, Math.min(1, dt * 12));
        this.velocity.y = Math.max(this.velocity.y, -1.2);
      }
      if (this.wallRunTimer <= 0 && this.stance === 'wallrun') this.stance = 'stand';
      return;
    }
    if (this.stance === 'wallrun') this.stance = 'stand';
    if (this.grounded || !input.isDown('jump') || this.velocity.y > 2.5 || this.velocity.y < -6) return;
    if (this.diveTimer > 0 || this.evadeActiveTimer > 0) return;
    if (Math.hypot(this.velocity.x, this.velocity.z) < 6.2) return;
    if (!world.probeWall(this.position, PLAYER_RADIUS, this.currentHeight, 0.3, this.wallNormal)) return;
    const n = this.wallNormal;
    if (this.wallRunUsed && n.dot(this.lastWall) > 0.3) return;
    const along = Math.abs(this.velocity.x * n.z - this.velocity.z * n.x);
    if (along < 5.6) return;
    this.wallRunUsed = true;
    this.wallRunTimer = WALL_RUN;
    this.lastWall.copy(n);
    this.velocity.y = Math.max(this.velocity.y, 1.2);
  }

  getCameraRoll(tiltMultiplier: number): number {
    const stanceBoost = this.stance === 'dive' ? 0.11 : this.stance === 'slide' ? 0.085 : 0.042;
    return (this.lateralBankInput * stanceBoost + this.wallKickRoll) * tiltMultiplier;
  }

  private computeWishDir(input: MoveInput): void {
    this.forwardVec.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.rightVec.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const f = input.moveY;
    const r = input.moveX;

    this.wishDir.set(this.forwardVec.x * f + this.rightVec.x * r, 0, this.forwardVec.z * f + this.rightVec.z * r);
    const len = this.wishDir.length();
    // Sticks may push gently; keys on two axes must not run faster
    if (len > 1) this.wishDir.divideScalar(len);
    else if (len < 0.03) this.wishDir.set(0, 0, 0);
  }

  private updateSpeedMetrics(): void {
    const kmh = Math.hypot(this.velocity.x, this.velocity.z) * 3.6;
    this.currentSpeedKmh = kmh;
    if (kmh > this.topSpeedKmh) {
      this.topSpeedKmh = kmh;
    }
  }
}
