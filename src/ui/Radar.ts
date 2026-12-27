import type { World } from '../maps/World';

export interface Blip {
  x: number;
  z: number;
  dy: number;
  kind: 'ally' | 'foe' | 'zone' | 'job' | 'ping' | 'station';
  yaw?: number;
  label?: string;
  color?: string;
}
const S = 8;

/** Turning map around the player. The plan is drawn once per map. */
export class Radar {
  public readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private plan: HTMLCanvasElement | null = null;
  private minX = 0;
  private minZ = 0;
  private size = 352;

  constructor() {
    this.canvas.width = this.canvas.height = this.size;
  }
  load(world: World): void {
    const d = world.def;
    const b = d.bounds;
    const c = document.createElement('canvas');
    c.width = Math.min(2048, (b.maxX - b.minX) * S);
    c.height = Math.min(2048, (b.maxZ - b.minZ) * S);
    this.minX = b.minX;
    this.minZ = b.minZ;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(163,179,191,.16)';
    g.fillRect(0, 0, c.width, c.height);
    const boxes = world.col.boxes
      .filter(
        (k) =>
          k.breakId === undefined &&
          k.maxY > 0.35 &&
          k.maxX - k.minX < 90 &&
          k.maxZ - k.minZ < 90 &&
          !(k.minY > 2.2 && (k.maxX - k.minX) * (k.maxZ - k.minZ) > 40)
      )
      .sort((p, q) => p.maxY - q.maxY);
    for (const k of boxes) {
      const h = Math.min(1, k.maxY / 8);
      const l = 96 + h * 118;
      g.fillStyle = `rgba(${l * 0.82},${l * 0.92},${l},${k.maxY > 1 ? 0.95 : 0.5})`;
      g.fillRect((k.minX - b.minX) * S, (k.minZ - b.minZ) * S, Math.max(2, (k.maxX - k.minX) * S), Math.max(2, (k.maxZ - k.minZ) * S));
    }
    g.fillStyle = 'rgba(255,194,26,.4)';
    for (const r of d.ramps) g.fillRect((r.minX - b.minX) * S, (r.minZ - b.minZ) * S, (r.maxX - r.minX) * S, (r.maxZ - r.minZ) * S);
    this.plan = c;
  }
  draw(x: number, z: number, yaw: number, blips: Blip[], colors: { ally: string; foe: string }): void {
    const g = this.g;
    const R = this.size / 2;
    const k = 5.6;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.size, this.size);
    g.save();
    g.beginPath();
    g.arc(R, R, R - 2, 0, 7);
    g.fillStyle = 'rgba(20,32,43,.66)';
    g.fill();
    g.clip();
    g.translate(R, R);
    g.rotate(yaw);
    if (this.plan) {
      g.save();
      g.scale(k / S, k / S);
      g.drawImage(this.plan, (this.minX - x) * S, (this.minZ - z) * S);
      g.restore();
    }
    g.restore();
    g.save();
    g.translate(R, R);
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const b of blips) {
      let px = ((b.x - x) * c - (b.z - z) * s) * k;
      let py = ((b.x - x) * s + (b.z - z) * c) * k;
      const d = Math.hypot(px, py);
      const max = R - 18;
      if (d > max) {
        if (b.kind === 'station') continue;
        px *= max / d;
        py *= max / d;
      }
      g.fillStyle =
        b.color ?? (b.kind === 'ally' ? colors.ally : b.kind === 'foe' ? colors.foe : b.kind === 'station' ? '#a3b3bf' : '#ffc21a');
      g.strokeStyle = 'rgba(12,20,28,.9)';
      g.lineWidth = 3;
      g.beginPath();
      if (b.kind === 'zone') {
        g.rect(px - 13, py - 13, 26, 26);
        g.stroke();
        g.fill();
        g.fillStyle = '#f5f7f8';
        g.font = '900 20px "Archivo Variable"';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(b.label ?? '', px, py + 1);
        continue;
      }
      if (b.kind === 'station') g.rect(px - 4, py - 4, 8, 8);
      else if (b.kind === 'job' || b.kind === 'ping') {
        g.moveTo(px, py - 11);
        g.lineTo(px + 11, py);
        g.lineTo(px, py + 11);
        g.lineTo(px - 11, py);
        g.closePath();
      } else if (b.kind === 'ally' && b.yaw !== undefined) {
        const a = yaw - b.yaw;
        g.moveTo(px + Math.sin(a) * 12, py - Math.cos(a) * 12);
        g.lineTo(px + Math.sin(a + 2.5) * 9, py - Math.cos(a + 2.5) * 9);
        g.lineTo(px + Math.sin(a - 2.5) * 9, py - Math.cos(a - 2.5) * 9);
        g.closePath();
      } else g.arc(px, py, 7.5, 0, 7);
      g.stroke();
      g.fill();
      if (Math.abs(b.dy) > 2.2 && b.kind !== 'ping') {
        // Small bar above or below: other floor
        g.fillRect(px - 6, py + (b.dy > 0 ? -16 : 12), 12, 3);
      }
    }
    g.fillStyle = '#f5f7f8';
    g.strokeStyle = 'rgba(12,20,28,.9)';
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(9, 10);
    g.lineTo(0, 5);
    g.lineTo(-9, 10);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
}
