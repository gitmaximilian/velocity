import type { MapDefinition } from '../maps/MapTypes';
import { STATION_META } from '../zombies/ZombieStations';

export interface MinimapActor {
  x: number;
  z: number;
  color: string;
  size: number;
}

export class MinimapUI {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = 144;
    this.canvas.height = 144;
    this.ctx = canvas.getContext('2d')!;
  }

  render(
    map: MapDefinition,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    actors: MinimapActor[],
    showZombieStations: boolean,
    isNight: boolean
  ): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    ctx.fillStyle = isNight ? '#101620' : '#ECE9E0';
    ctx.fillRect(0, 0, W, H);

    const b = map.bounds;
    const spanX = b.maxX - b.minX;
    const spanZ = b.maxZ - b.minZ;
    const pad = 10;
    const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanZ);
    const ox = (W - spanX * scale) * 0.5;
    const oz = (H - spanZ * scale) * 0.5;

    const toX = (wx: number) => ox + (wx - b.minX) * scale;
    const toY = (wz: number) => oz + (wz - b.minZ) * scale;

    // Draw structural map geometry
    ctx.fillStyle = isNight ? 'rgba(200, 218, 240, 0.22)' : 'rgba(18, 20, 23, 0.18)';
    for (const blk of map.blocks) {
      if (blk.minimap === false || blk.collidable === false) continue;
      const rx = toX(blk.x - blk.w * 0.5);
      const ry = toY(blk.z - blk.d * 0.5);
      ctx.fillRect(rx, ry, Math.max(1.5, blk.w * scale), Math.max(1.5, blk.d * scale));
    }

    // Zombies Station markers
    if (showZombieStations) {
      for (const st of map.zombieStations) {
        const meta = STATION_META[st.kind];
        ctx.fillStyle = `#${meta.color.toString(16).padStart(6, '0')}`;
        ctx.beginPath();
        ctx.arc(toX(st.x), toY(st.z), st.kind === 'pack_a_punch' ? 4.2 : 3.0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Actors (enemies, UAV pings, zombies, teammates)
    for (const a of actors) {
      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.arc(toX(a.x), toY(a.z), a.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Local Player Directional Arrow
    const px = toX(playerX);
    const py = toY(playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#FF5226';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
