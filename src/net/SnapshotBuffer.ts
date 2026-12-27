import * as THREE from 'three';
import type { RemotePlayerState } from './NetProtocol';

interface BufferedFrame {
  receivedAt: number;
  state: RemotePlayerState;
}

const INTERP_DELAY_MS = 65;

export class SnapshotBuffer {
  private frames: BufferedFrame[] = [];
  public latest: RemotePlayerState | null = null;

  push(state: RemotePlayerState): void {
    const now = performance.now();
    this.latest = state;
    this.frames.push({ receivedAt: now, state });
    if (this.frames.length > 16) {
      this.frames.shift();
    }
  }

  sample(outPos: THREE.Vector3): {
    yaw: number;
    pitch: number;
    state: RemotePlayerState | null;
  } {
    if (this.frames.length === 0 || !this.latest) {
      return { yaw: 0, pitch: 0, state: null };
    }

    const renderTime = performance.now() - INTERP_DELAY_MS;
    if (this.frames.length === 1 || renderTime >= this.frames[this.frames.length - 1].receivedAt) {
      const last = this.frames[this.frames.length - 1];
      // Mild velocity dead-reckoning capped at 80 ms so long-distance packets feel smooth
      const extSec = Math.min(0.08, Math.max(0, (renderTime - last.receivedAt) / 1000));
      outPos.set(
        last.state.x + last.state.vx * extSec,
        last.state.y + last.state.vy * extSec,
        last.state.z + last.state.vz * extSec
      );
      return { yaw: last.state.yaw, pitch: last.state.pitch, state: last.state };
    }

    for (let i = 0; i < this.frames.length - 1; i++) {
      const a = this.frames[i];
      const b = this.frames[i + 1];
      if (renderTime >= a.receivedAt && renderTime <= b.receivedAt) {
        const span = Math.max(1, b.receivedAt - a.receivedAt);
        const t = (renderTime - a.receivedAt) / span;
        outPos.set(
          THREE.MathUtils.lerp(a.state.x, b.state.x, t),
          THREE.MathUtils.lerp(a.state.y, b.state.y, t),
          THREE.MathUtils.lerp(a.state.z, b.state.z, t)
        );
        let dyaw = b.state.yaw - a.state.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        return {
          yaw: a.state.yaw + dyaw * t,
          pitch: THREE.MathUtils.lerp(a.state.pitch, b.state.pitch, t),
          state: b.state,
        };
      }
    }

    const first = this.frames[0];
    outPos.set(first.state.x, first.state.y, first.state.z);
    return { yaw: first.state.yaw, pitch: first.state.pitch, state: first.state };
  }
}
