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

    // Draw structural map geometry (blocks, ramps & 3D tactical props)
    ctx.fillStyle = isNight ? 'rgba(200, 218, 240, 0.24)' : 'rgba(18, 20, 23, 0.2)';
    for (const blk of map.blocks) {
      if (blk.minimap === false || blk.collidable === false) continue;
      const rx = toX(blk.x - blk.w * 0.5);
      const ry = toY(blk.z - blk.d * 0.5);
      ctx.fillRect(rx, ry, Math.max(1.5, blk.w * scale), Math.max(1.5, blk.d * scale));
    }
    for (const r of map.ramps) {
      const rw = r.maxX - r.minX;
      const rd = r.maxZ - r.minZ;
      ctx.fillRect(toX(r.minX), toY(r.minZ), Math.max(1.5, rw * scale), Math.max(1.5, rd * scale));
    }
    if (map.props) {
      for (const p of map.props) {
        if (p.kind === 'iso_container') {
          const pw = p.axis === 'x' ? 8.6 : 3.0;
          const pd = p.axis === 'x' ? 3.0 : 8.6;
          ctx.fillStyle = p.theme === 'glut'
            ? 'rgba(255, 82, 38, 0.45)'
            : isNight
              ? 'rgba(200, 218, 240, 0.34)'
              : 'rgba(18, 20, 23, 0.32)';
          ctx.fillRect(toX(p.x - pw * 0.5), toY(p.z - pd * 0.5), pw * scale, pd * scale);
        } else if (p.kind === 'jersey_barrier') {
          const len = p.length ?? 3.8;
          const pw = p.axis === 'x' ? len : 0.8;
          const pd = p.axis === 'x' ? 0.8 : len;
          ctx.fillStyle = isNight ? 'rgba(200, 218, 240, 0.28)' : 'rgba(18, 20, 23, 0.25)';
          ctx.fillRect(toX(p.x - pw * 0.5), toY(p.z - pd * 0.5), Math.max(1.5, pw * scale), Math.max(1.5, pd * scale));
        } else if (p.kind === 'hvac_cluster') {
          ctx.fillStyle = isNight ? 'rgba(200, 218, 240, 0.28)' : 'rgba(18, 20, 23, 0.25)';
          ctx.fillRect(toX(p.x - 1.6), toY(p.z - 1.1), 3.2 * scale, 2.2 * scale);
        }
      }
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
