import * as THREE from 'three';
import { clamp, damp, lerp } from '../core/Rng';
import type { PlayerController } from './PlayerController';

const ASPECT = 16 / 9;
/** Settings use the horizontal angle on a 16:9 screen, the camera wants the vertical one. */
export const vertical = (h: number): number => (2 * Math.atan(Math.tan((h * Math.PI) / 360) / ASPECT) * 180) / Math.PI;

export class CameraRig {
  public pitch = 0;
  public yaw = 0;
  public roll = 0;
  public fov = 68;
  private trauma = 0;
  private t = 0;
  private pos = new THREE.Vector3();
  private punchY = 0;
  private wide = 0;

  constructor(public camera: THREE.PerspectiveCamera) {
    camera.rotation.order = 'YXZ';
  }
  /** Visual part of the recoil; the bigger part moves the aim itself. */
  kick(p: number, y: number): void {
    this.pitch = Math.min(0.2, this.pitch + p);
    this.yaw = clamp(this.yaw + y, -0.08, 0.08);
  }
  shake(k: number): void {
    this.trauma = Math.min(1, this.trauma + k);
  }
  flinch(side: number): void {
    this.punchY = clamp(this.punchY + side, -0.05, 0.05);
  }
  reset(): void {
    this.trauma = this.pitch = this.yaw = this.roll = this.punchY = 0;
  }

  update(
    dt: number,
    alpha: number,
    p: PlayerController,
    o: { fov: number; speedFov: boolean; ads: number; zoom: number; tilt: number; shake: number }
  ): void {
    this.t += dt;
    this.pos.lerpVectors(p.prevPosition, p.position, alpha);
    this.pitch = damp(this.pitch, 0, 15, dt);
    this.yaw = damp(this.yaw, 0, 15, dt);
    this.punchY = damp(this.punchY, 0, 11, dt);
    this.roll = damp(this.roll, p.getCameraRoll(o.tilt) * (1 - o.ads * 0.72), 12, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.trauma * this.trauma * o.shake;
    const n = (k: number) => Math.sin(this.t * 41 * k) * 0.6 + Math.sin(this.t * 67 * k + k) * 0.4;
    const c = this.camera;
    c.position.set(this.pos.x, this.pos.y + lerp(p.prevEye, p.eye, alpha), this.pos.z);
    c.rotation.set(
      clamp(p.pitch + this.pitch + n(1.1) * s * 0.035, -1.54, 1.54),
      p.yaw + this.yaw + n(0.9) * s * 0.035,
      this.roll + this.punchY + n(1.3) * s * 0.05
    );
    const base = vertical(o.fov);
    // Slow, a short stop at an edge must not make the view jump
    this.wide = damp(this.wide, o.speedFov ? clamp((p.currentSpeedKmh - 27) / 34, 0, 1) * 7 : 0, 5, dt);
    const aimed = (Math.atan(Math.tan((base * Math.PI) / 360) / o.zoom) * 360) / Math.PI;
    this.set(damp(this.fov, lerp(base + this.wide, aimed, o.ads * o.ads * (3 - 2 * o.ads)), 22, dt));
  }
  set(fov: number): void {
    this.fov = fov;
    if (Math.abs(this.camera.fov - fov) < 0.01) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
}
