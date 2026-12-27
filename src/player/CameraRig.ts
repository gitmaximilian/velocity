import * as THREE from 'three';
import { PlayerController } from './PlayerController';

export class CameraRig {
  public camera: THREE.PerspectiveCamera;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private currentRoll = 0;
  private currentFov = 98;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private interpPos = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  addRecoil(pitchKick: number, yawKick: number): void {
    this.recoilPitch = Math.min(0.24, this.recoilPitch + pitchKick);
    this.recoilYaw = THREE.MathUtils.clamp(this.recoilYaw + yawKick, -0.1, 0.1);
  }

  addShake(intensity: number, duration = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(
    dt: number,
    alpha: number,
    player: PlayerController,
    baseFov: number,
    adsAlpha: number,
    opticZoom: number,
    adsZoomEnabled: boolean,
    tiltMultiplier: number
  ): void {
    // Interpolated world eye position
    this.interpPos.lerpVectors(player.prevPosition, player.position, alpha);
    const eyeY = this.interpPos.y + player.eyeHeight + player.stepSpringOffset + player.landingImpulse;

    // Recoil spring recovery
    const recDecay = Math.exp(-16 * dt);
    this.recoilPitch *= recDecay;
    this.recoilYaw *= recDecay;

    // Camera roll (banking during 360° Omnimovement & wall-kicks, reduced during ADS)
    const targetRoll = player.getCameraRoll(tiltMultiplier) * (1 - adsAlpha * 0.72);
    this.currentRoll = THREE.MathUtils.lerp(this.currentRoll, targetRoll, Math.min(1, dt * 12));

    // Shake offset
    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const amp = this.shakeIntensity * (this.shakeTime / 0.14);
      sx = (Math.random() - 0.5) * amp;
      sy = (Math.random() - 0.5) * amp;
    }

    this.camera.position.set(this.interpPos.x + sx, eyeY + sy, this.interpPos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = player.yaw + this.recoilYaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(
      player.pitch + this.recoilPitch,
      -Math.PI * 0.49,
      Math.PI * 0.49
    );
    this.camera.rotation.z = this.currentRoll;

    // Dynamic FOV: speed boost vs optional ADS optic zoom (disabled when adsZoomEnabled is false!)
    const speedRatio = THREE.MathUtils.clamp((player.currentSpeedKmh - 26) / 36, 0, 1);
    const hipFov = baseFov + speedRatio * 10.0;
    const adsFov = adsZoomEnabled ? Math.max(16, baseFov / Math.max(1.0, opticZoom)) : hipFov;
    const targetFov = THREE.MathUtils.lerp(hipFov, adsFov, adsAlpha);

    if (Math.abs(targetFov - this.currentFov) > 0.05) {
      this.currentFov = THREE.MathUtils.lerp(this.currentFov, targetFov, Math.min(1, dt * 18));
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }
}
