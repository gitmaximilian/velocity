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
  /** An opponent's jammer: noise instead of the map. */
  public jammed = false;
  public readonly canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private plan: HTMLCanvasElement | null = null;
  private minX = 0;
  private minZ = 0;
  private size = 352;
  private edge: Path2D;
  private cone: CanvasGradient;
  private noiseAt = 0;

  constructor() {
    this.canvas.width = this.canvas.height = this.size;
    // Two corners are cut like everything else that is slanted here
    const [a, cut] = [this.size - 3, 46];
    this.edge = new Path2D(`M${cut} 3H${a}V${a - cut}L${a - cut} ${a}H3V${cut}Z`);
    const R = this.size / 2;
    this.cone = this.g.createRadialGradient(0, 0, 0, 0, 0, R * 1.1);
    this.cone.addColorStop(0, 'rgba(255,194,26,.42)');
    this.cone.addColorStop(1, 'rgba(255,194,26,0)');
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
    g.fillStyle = 'rgba(163,179,191,.22)';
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
      const l = 128 + h * 112;
      g.fillStyle = `rgba(${l * 0.86},${l * 0.94},${l},${k.maxY > 1 ? 0.9 : 0.4})`;
      g.fillRect((k.minX - b.minX) * S, (k.minZ - b.minZ) * S, Math.max(2, (k.maxX - k.minX) * S), Math.max(2, (k.maxZ - k.minZ) * S));
    }
    g.fillStyle = 'rgba(255,194,26,.5)';
    // The pieces of a banked bend make one shape
    const bank = new Path2D();
    for (const r of d.ramps) {
      const at = [(r.minX - b.minX) * S, (r.minZ - b.minZ) * S, (r.maxX - r.minX) * S, (r.maxZ - r.minZ) * S] as const;
      if (r.visible === false) bank.rect(...at);
      else g.fillRect(...at);
    }
    g.fillStyle = 'rgba(233,220,198,.55)';
    g.fill(bank);
    this.plan = c;
  }
  /** Runs with every picture, so it turns as smoothly as the view. Only the noise of a jammer keeps a slower beat. */
  draw(x: number, z: number, yaw: number, blips: Blip[], colors: { ally: string; foe: string }): void {
    if (this.jammed) {
      const now = performance.now();
      if (now < this.noiseAt) return;
      this.noiseAt = now + 45;
    }
    const { g, edge } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.size, this.size);
    g.save();
    g.clip(edge);
    g.fillStyle = 'rgba(20,32,43,.66)';
    g.fillRect(0, 0, this.size, this.size);
    this.inside(x, z, yaw, blips, colors);
    g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = 'rgba(245,247,248,.85)';
    g.lineWidth = 4;
    g.stroke(edge);
  }
  private inside(x: number, z: number, yaw: number, blips: Blip[], colors: { ally: string; foe: string }): void {
    const g = this.g;
    const R = this.size / 2;
    const k = 5.6;
    if (this.jammed) return this.noise();
    g.save();
    g.translate(R, R);
    g.rotate(yaw);
    if (this.plan) {
      g.scale(k / S, k / S);
      g.drawImage(this.plan, (this.minX - x) * S, (this.minZ - z) * S);
    }
    g.restore();
    g.save();
    g.translate(R, R);
    // What lies in view
    g.fillStyle = this.cone;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-R * 1.1, -R * 1.2);
    g.lineTo(R * 1.1, -R * 1.2);
    g.fill();
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const b of blips) {
      let px = ((b.x - x) * c - (b.z - z) * s) * k;
      let py = ((b.x - x) * s + (b.z - z) * c) * k;
      const over = Math.max(Math.abs(px), Math.abs(py)) / (R - 17);
      if (over > 1) {
        if (b.kind === 'station') continue;
        px /= over;
        py /= over;
      }
      g.fillStyle =
        b.color ?? (b.kind === 'ally' ? colors.ally : b.kind === 'foe' ? colors.foe : b.kind === 'station' ? '#a3b3bf' : '#ffc21a');
      g.strokeStyle = 'rgba(20,32,43,.9)';
      g.lineWidth = 3;
      g.beginPath();
      if (b.kind === 'zone') {
        g.moveTo(px - 11, py - 14);
        g.lineTo(px + 17, py - 14);
        g.lineTo(px + 11, py + 14);
        g.lineTo(px - 17, py + 14);
        g.closePath();
        g.stroke();
        g.fill();
        g.fillStyle = '#f5f7f8';
        g.font = '700 21px "Archivo Variable"';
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
      // Small bar above or below: other floor
      if (Math.abs(b.dy) > 2.2 && b.kind !== 'ping') g.fillRect(px - 6, py + (b.dy > 0 ? -16 : 12), 12, 3);
    }
    g.fillStyle = '#f5f7f8';
    g.strokeStyle = 'rgba(20,32,43,.9)';
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(10, 11);
    g.lineTo(0, 5);
    g.lineTo(-10, 11);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
  }
  private noise(): void {
    const g = this.g;
    for (let y = 0; y < this.size; y += 8) {
      const w = Math.random() * this.size * 0.7;
      g.fillStyle = `rgba(245,247,248,${(Math.random() * 0.4).toFixed(2)})`;
      g.fillRect(Math.random() * this.size - w / 2, y, w, 4);
    }
  }
}
