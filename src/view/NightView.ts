import * as THREE from 'three';
import { clamp, damp } from '../core/Rng';
import type { Vec3, WeaponId } from '../core/types';
import { BOX_GUNS, BOX_ROLL, BOX_WAIT, priceOf } from '../modes/night';
import type { Actor } from '../sim/Actor';
import type { PowerupKind } from '../sim/events';
import { SLAM } from '../sim/Horde';
import type { Match } from '../sim/Match';
import { makeSlot } from '../weapons/WeaponSystem';
import { Beams } from './Beams';
import type { Effects } from './Effects';
import type { MapView } from './MapView';
import { buildFuse, buildLid, buildPower, buildRing, buildStations, LID, POWER_COLOR, STATION_COLOR } from './Stations';
import type { ViewModel } from './ViewModel';
import { buildWeapon } from './WeaponModel';

interface Machine {
  p: THREE.Vector3;
  yaw: number;
  color: number;
  /** Room above, up to the ceiling. */
  high: number;
  /** Brightness now, and the rest of a burst after a purchase. */
  k: number;
  hot: number;
}
interface Wave {
  p: Vec3;
  color: number;
  t: number;
  speed: number;
  r: number;
  a: number;
}
interface Box {
  at: number;
  t: number;
  w: WeaponId;
  skin: number;
  /** Which gun of the roll is on show. */
  step: number;
  gun: THREE.Object3D | null;
  ready: boolean;
}
const WARN = 0xff4b2a;
/** How far the guns come out of the box, and their size there. */
const LIFT = 1.52;
const SHOWN = 1.55;

/** Everything only the night shift draws: machines, weapon box, drops, warnings on the floor, light and fog. */
export class NightView {
  private group = new THREE.Group();
  private beams = new Beams(this.group);
  private machines: Machine[] = [];
  private stations: THREE.Group | null = null;
  private fuse: THREE.Group | null = null;
  private lid: THREE.Group | null = null;
  private ring: THREE.Group | null = null;
  private lidK = 0;
  private spin = 0;
  private box: Box | null = null;
  private far = new Map<WeaponId, THREE.Object3D>();
  private kinds = new Map<PowerupKind, THREE.Group>();
  private drops = new Map<number, THREE.Group>();
  private waves: Wave[] = [];
  /** Who is winding up, and for how long already. */
  private warned = new Map<string, number>();
  private time = 0;
  private sparkT = 0;
  /** Seconds since a round began, for the lamps. */
  private flicker = 99;
  private power = 1;
  private fog = { near: 0, far: 0, color: new THREE.Color(), now: 1, tint: new THREE.Color(), k: 0 };
  /** Told when a zombie winds up, so that it can be heard. */
  public onWarn: ((kind: 'slam' | 'fuse', a: Actor) => void) | null = null;
  /** Told when the roll is over, and when the box shuts. */
  public onBox: ((what: 'ready' | 'close', at: Vec3) => void) | null = null;
  public calm = false;

  constructor(
    private scene: THREE.Scene,
    private fx: Effects,
    private map: MapView,
    private hands: ViewModel
  ) {
    this.group.visible = false;
    scene.add(this.group);
  }

  load(m: Match): void {
    this.clear();
    const { world } = m;
    const col = world.col;
    this.group.visible = true;
    this.stations = buildStations(world.def);
    this.fuse = buildFuse();
    this.fuse.visible = false;
    this.group.add(this.stations, this.fuse);
    this.machines = world.def.zombieStations.map((s) => {
      // From above the machine to the next ceiling
      const roof = col.raycast(s.x, s.y + 2.5, s.z, 0, 1, 0, 14);
      return {
        p: new THREE.Vector3(s.x, s.y, s.z),
        yaw: s.yaw,
        color: STATION_COLOR[s.kind],
        high: roof ? roof.t + 2.5 : 14,
        k: 0,
        hot: 0,
      };
    });
    world.def.zombieStations.forEach((s) => {
      if (s.kind === 'arsenal') {
        this.lid = buildLid();
        this.put(this.lid, s, LID.y, LID.z);
      } else if (s.kind === 'overclock') {
        this.ring = buildRing();
        this.put(this.ring, s, 1.32, 0);
      }
    });
    for (const id of BOX_GUNS) {
      const g = buildWeapon(id, makeSlot(id).stats.attachments, 0, true).group;
      g.visible = false;
      this.far.set(id, g);
      this.group.add(g);
    }
    const f = this.scene.fog as THREE.Fog;
    Object.assign(this.fog, { near: f.near, far: f.far, now: 1, k: 0 });
    this.fog.color.copy(f.color);
  }
  /** Places a loose part of a machine, given from its middle. */
  private put(o: THREE.Object3D, s: { x: number; y: number; z: number; yaw: number }, y: number, z: number): void {
    o.position.set(s.x + Math.sin(s.yaw) * z, s.y + y, s.z + Math.cos(s.yaw) * z);
    o.rotation.set(0, s.yaw, 0, 'YXZ');
    this.group.add(o);
  }
  /** Things that only turn up later, to be drawn once before the match. */
  samples(): THREE.Object3D[] {
    return [this.kind('max_ammo'), ...this.far.values()];
  }
  private kind(k: PowerupKind): THREE.Group {
    let g = this.kinds.get(k);
    if (!g) this.kinds.set(k, (g = buildPower(k)));
    return g;
  }

  // ---- moments -------------------------------------------------------------------

  /** The lamps of the whole city stumble when a round begins. */
  round(): void {
    this.flicker = 0;
  }
  /** Ring of light that runs over the floor. */
  wave(p: Vec3, r: number, speed: number, color: number, a = 1.5): void {
    if (this.waves.length > 7) this.waves.shift();
    this.waves.push({ p, r, speed, color, a, t: 0 });
  }
  /** A machine did its work. */
  used(at: number, color?: number): void {
    const m = this.machines[at];
    if (!m) return;
    m.hot = 1;
    const c = color ?? m.color;
    const [x, z] = [m.p.x + Math.sin(m.yaw) * 0.6, m.p.z + Math.cos(m.yaw) * 0.6];
    this.wave([x, m.p.y, z], 3.4, 6, c);
    this.fx.flash(x, m.p.y + 1.6, z, 26, 0.45, c);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283;
      this.fx.sprite('spark', x, m.p.y + 1.2, z, Math.cos(a) * 3, 2 + (i % 3), Math.sin(a) * 3, 0.55, 0.02, 0.006, c, 5, 9);
    }
  }
  /** Earth gives way where one climbs out. */
  rise(p: Vec3, size: number): void {
    this.fx.dust(p[0], p[1] + 0.05, p[2], 5, 0x8d8a84);
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * 6.28;
      this.fx.piece(
        p[0],
        p[1] + 0.1,
        p[2],
        Math.cos(a) * 1.6,
        2 + Math.random() * 1.8,
        Math.sin(a) * 1.6,
        0.09,
        0.05,
        0.08,
        i % 2 ? 0xa9a59c : 0x5e5b56,
        1.3
      );
    }
    this.wave([p[0], p[1], p[2]], 1.5 * size, 2.4, WARN, 0.6);
  }
  /** Boards that give way. */
  splinter(x: number, y: number, z: number): void {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < 9; i++)
      this.fx.piece(
        x + r() * 1.4,
        y,
        z + r() * 1.4,
        r() * 4,
        1 + Math.random() * 2,
        r() * 4,
        0.05,
        0.03,
        0.18 + Math.random() * 0.2,
        i % 2 ? 0xc79a63 : 0x8d6a40,
        1.5
      );
  }
  taken(p: Vec3, kind: PowerupKind): void {
    const c = POWER_COLOR[kind];
    this.wave([p[0], p[1] - 0.85, p[2]], 4, 8, c);
    this.fx.sprite('glow', p[0], p[1], p[2], 0, 0, 0, 0.3, 1.2, 2.2, c, 3);
    this.fx.flash(p[0], p[1] + 0.4, p[2], 70, 0.35, c);
  }

  // ---- each frame ----------------------------------------------------------------

  update(dt: number, m: Match, me: Actor, tier: number): void {
    if (!this.stations) return;
    this.time += dt;
    this.sparkT -= dt;
    const spark = this.sparkT <= 0;
    if (spark) this.sparkT = 0.07;
    const t = this.time;
    const b = this.beams;
    b.begin();

    this.machines.forEach((q, i) => {
      const s = m.world.def.zombieStations[i];
      const perk = s.kind.startsWith('perk_') && me.perks.has(s.kind.slice(5) as 'run');
      const done = perk || (s.kind === 'overclock' && tier >= 3);
      // Bright when it can be paid for, a glimmer when not, dark when there is nothing left to get
      const goal = done ? 0.05 : me.points >= priceOf(s.kind, tier) ? 1 : 0.34;
      q.k = damp(q.k, goal, 4, dt);
      q.hot = Math.max(0, q.hot - dt * 1.1);
      const a = q.k * (0.92 + Math.sin(t * 1.7 + i) * 0.08) + q.hot * 1.2;
      const box = s.kind === 'arsenal';
      const h = box ? q.high : Math.min(q.high, 5.5);
      b.column(q.p.x, q.p.y, q.p.z, box ? 0.62 : 0.52, h, q.color, a * (box ? 0.2 : 0.24));
      b.disc(q.p.x, q.p.y, q.p.z, 1.9 + q.hot, q.color, a * 0.5);
    });

    this.updateBox(dt, m);
    if (this.ring) {
      const i = m.world.def.zombieStations.findIndex((s) => s.kind === 'overclock');
      this.spin += dt * (0.35 + (this.machines[i]?.hot ?? 0) * 14);
      this.ring.rotation.z = this.spin;
    }
    this.updateDrops(m, t);
    this.updateFuse(m, t);
    this.warnings(dt, m, spark);

    this.waves = this.waves.filter((w) => (w.t += dt) * w.speed < w.r);
    for (const w of this.waves) {
      const r = w.t * w.speed;
      const k = 1 - r / w.r;
      b.ring(w.p[0], w.p[1], w.p[2], r, Math.min(0.5, 0.35 / Math.max(0.3, r)), w.color, w.a * Math.sqrt(k));
    }
    b.end();
    this.weather(dt, m);
  }

  private updateBox(dt: number, m: Match): void {
    const i = m.world.def.zombieStations.findIndex((s) => s.kind === 'arsenal');
    const q = this.machines[i];
    if (!q || !this.lid) return;
    const s = m.state.box;
    if (!s && this.box) {
      // Taken in time or gone back inside
      const late = this.box.t > BOX_ROLL + BOX_WAIT - 0.4;
      if (this.box.gun) this.box.gun.visible = false;
      if (!late) this.used(i, 0xffd98a);
      this.onBox?.('close', [q.p.x, q.p.y + 0.6, q.p.z]);
      if (this.box.gun && this.box.ready) this.group.remove(this.box.gun);
      this.box = null;
    }
    if (s) {
      const o = (this.box ??= { at: i, t: s.t, w: s.w, skin: s.skin, step: -1, gun: null, ready: false });
      // Between two messages of the host the clock runs on
      o.t = Math.abs(s.t - o.t) > 0.25 ? s.t : o.t + dt;
      const t = Math.min(o.t, s.t < BOX_ROLL ? BOX_ROLL + 0.2 : 99);
      if (s.t >= BOX_ROLL && !o.ready) {
        o.ready = true;
        if (o.gun) o.gun.visible = false;
        o.gun = this.hands.display(makeSlot(s.w), s.skin);
        this.group.add(o.gun);
        this.wave([q.p.x, q.p.y, q.p.z], 4.5, 7, 0xffd98a);
        this.fx.flash(q.p.x, q.p.y + 1.7, q.p.z, 60, 0.4, 0xffe2a8);
        this.onBox?.('ready', [q.p.x, q.p.y + 1, q.p.z]);
      } else if (!o.ready) {
        // Fast at first, slower and slower towards the end. Never the same twice in a row
        const k = clamp(t / BOX_ROLL, 0, 1);
        const step = Math.floor(22 * (1 - (1 - k) ** 2.1));
        if (step !== o.step) {
          o.step = step;
          if (o.gun) o.gun.visible = false;
          o.gun = this.far.get(BOX_GUNS[(step * 5 + s.skin) % BOX_GUNS.length]) ?? null;
          if (o.gun) o.gun.visible = true;
        }
      }
      if (o.gun) {
        const up = easeOut(clamp(t / 1.5, 0, 1));
        const sink = o.ready ? clamp((t - BOX_ROLL) / BOX_WAIT, 0, 1) ** 3 : 0;
        const y = q.p.y + 0.35 + (LIFT - 0.35) * up - sink * 0.85 + Math.sin(this.time * 2) * 0.02;
        const pop = o.ready ? 1 + 0.28 * Math.max(0, 1 - (t - BOX_ROLL) * 3.2) : 1;
        // Side on, so that its shape can be read, and a slow turn while it waits
        const yaw = q.yaw + Math.PI / 2 + (o.ready ? Math.sin((t - BOX_ROLL) * 0.9) * 0.5 : 0);
        const size = SHOWN * pop;
        o.gun.scale.setScalar(size);
        o.gun.rotation.set(0, yaw, 0);
        // Turned around the middle of the gun, not around its grip
        o.gun.position.set(q.p.x + Math.sin(yaw) * 0.16 * size, y, q.p.z + Math.cos(yaw) * 0.16 * size);
      }
      this.beams.column(q.p.x, q.p.y + 0.3, q.p.z, 0.85, 2.6, o.ready ? 0xffd98a : 0xf5f7f8, 0.7);
      this.beams.disc(q.p.x, q.p.y, q.p.z, 3, 0xffe2b0, 0.55);
    }
    this.lidK = damp(this.lidK, s ? 1 : 0, s ? 9 : 14, dt);
    this.lid.rotation.x = -this.lidK * 1.85;
  }

  private updateDrops(m: Match, t: number): void {
    for (const [id, g] of this.drops)
      if (!m.powers.some((p) => p.id === id)) {
        this.group.remove(g);
        this.drops.delete(id);
      }
    for (const p of m.powers) {
      let g = this.drops.get(p.id);
      if (!g) {
        g = this.kind(p.kind).clone();
        this.drops.set(p.id, g);
        this.group.add(g);
      }
      const inn = easeOut(clamp(p.age * 2.5, 0, 1));
      // Blinks when it is about to go
      const on = p.age < 22 || Math.sin(p.age * 14) > 0;
      g.visible = on;
      g.scale.setScalar(0.2 + inn * 0.8);
      g.position.set(p.p[0], p.p[1] + 0.1 + Math.sin(t * 2.4 + p.id) * 0.07, p.p[2]);
      g.rotation.y = t * 1.7;
      if (!on) continue;
      const c = POWER_COLOR[p.kind];
      this.beams.column(p.p[0], p.p[1] - 0.9, p.p[2], 0.42, 4.2 * inn, c, 0.75);
      this.beams.disc(p.p[0], p.p[1] - 0.9, p.p[2], 1.5, c, 0.8);
    }
  }

  private updateFuse(m: Match, t: number): void {
    const q = m.state.quest;
    const at = q?.at;
    this.fuse!.visible = q?.key === 'fuse' && !!at;
    if (!at) return;
    if (q!.key === 'fuse') {
      this.fuse!.position.set(...at);
      this.beams.column(at[0], at[1], at[2], 0.6, 9, 0xffc21a, 0.34 + Math.sin(t * 3) * 0.08);
      this.beams.disc(at[0], at[1], at[2], 2.2, 0xffc21a, 0.6);
      return;
    }
    // A place to stand in: its edge, how much is done, and light all around
    const out = q!.key === 'extract';
    const c = out ? 0xffffff : 0xffc21a;
    const [x, y, z] = at;
    this.beams.ring(x, y, z, 4.2, 0.03, c, 1.1);
    if (q!.k > 0) this.beams.ring(x, y, z, 4.1 * q!.k, 0.04, c, 0.9);
    this.beams.disc(x, y, z, 4.2, c, 0.3 + q!.k * 0.5);
    this.beams.column(x, y, z, 4.2, out ? 5 + q!.k * 34 : 2.4, c, 0.12 + q!.k * 0.22 + Math.sin(t * 3) * 0.03);
  }

  /** What is about to happen is written on the floor: get off it, or jump. */
  private warnings(dt: number, m: Match, spark: boolean): void {
    for (const b of m.actors.values()) {
      if (b.kind !== 'zombie') continue;
      const busy = b.alive && (b.doing === 'slam' || b.doing === 'fuse');
      if (!busy) {
        this.warned.delete(b.id);
        continue;
      }
      const slam = b.doing === 'slam';
      const since = this.warned.get(b.id);
      if (since === undefined) this.onWarn?.(slam ? 'slam' : 'fuse', b);
      this.warned.set(b.id, (since ?? 0) + dt);
      const y = b.y;
      if (slam) {
        const k = clamp((since ?? 0) / SLAM.windup, 0, 1);
        this.beams.ring(b.x, y, b.z, SLAM.radius, 0.02, WARN, 0.9);
        this.beams.ring(b.x, y, b.z, Math.max(0.5, SLAM.radius * k), 0.03, WARN, 0.8);
        this.beams.disc(b.x, y, b.z, SLAM.radius, WARN, 0.18 + k * 0.4);
      } else {
        const k = 0.5 + Math.sin(this.time * 26) * 0.5;
        this.beams.ring(b.x, y, b.z, 4.6, 0.025, WARN, 0.5 + k * 0.6);
        this.beams.disc(b.x, y, b.z, 4.6, WARN, 0.2 + k * 0.25);
        if (spark) this.fx.sprite('glow', b.x, b.y + 1.1, b.z, 0, 0, 0, 0.12, 0.6, 1, 0xff6a1c, 1.6);
      }
    }
  }

  /** Fog, colour of the fog and lamps follow the round. */
  private weather(dt: number, m: Match): void {
    const st = m.state;
    const f = this.fog;
    const o = this.scene.fog;
    if (!(o instanceof THREE.Fog)) return;
    const pause = !!st.waitNext && st.waitNext > 0;
    const boss = st.special === 'boss' && !pause;
    const rush = st.special === 'rush' && !pause;
    const thick = st.mutator === 'fog' && !pause;
    f.now = damp(f.now, thick ? 0.2 : boss || rush ? 0.5 : pause ? 0.78 : 0.62, 1.1, dt);
    f.k = damp(f.k, boss || rush ? 0.5 : 0, 1.1, dt);
    f.tint.setHex(boss ? 0x4a1420 : 0x4a2b12);
    o.near = f.near * f.now * 0.6;
    o.far = f.far * f.now;
    o.color.copy(f.color).lerp(f.tint, f.k);

    this.flicker += dt;
    const x = this.flicker;
    let k = boss ? 0.62 : 1;
    if (x < 1.5) k *= this.calm ? 1 - 0.6 * Math.sin(Math.min(1, x / 1.5) * Math.PI) : STUMBLE[Math.floor((x / 1.5) * STUMBLE.length)];
    this.power = damp(this.power, k, x < 1.6 ? 26 : 3, dt);
    this.map.dim(this.power);
  }

  clear(): void {
    if (this.stations) {
      this.map.dim(1);
      const f = this.scene.fog;
      if (f instanceof THREE.Fog) {
        f.near = this.fog.near;
        f.far = this.fog.far;
        f.color.copy(this.fog.color);
      }
    }
    if (this.box?.ready && this.box.gun) this.group.remove(this.box.gun);
    for (const g of [this.stations, this.fuse, this.lid, this.ring, ...this.far.values()]) {
      if (!g) continue;
      this.group.remove(g);
      g.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        const mat = o.material as THREE.MeshBasicMaterial;
        if (!mat.userData.own) return;
        mat.map?.dispose();
        mat.dispose();
      });
    }
    for (const g of this.drops.values()) this.group.remove(g);
    this.drops.clear();
    this.far.clear();
    this.warned.clear();
    this.stations = this.fuse = this.lid = this.ring = null;
    this.box = null;
    this.waves = [];
    this.machines = [];
    this.lidK = 0;
    this.flicker = 99;
    this.power = 1;
    this.group.visible = false;
  }
}
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
/** Two dips, then a slow return. */
const STUMBLE = [0.25, 0.9, 0.12, 0.12, 0.7, 0.35, 0.85, 1];
