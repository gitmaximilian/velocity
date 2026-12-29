import * as THREE from 'three';
import { OWL_RED } from './OwlView';
import { clamp, damp } from '../core/Rng';
import type { Vec3, WeaponId } from '../core/types';
import { BOX_COST, BOX_GUNS, BOX_WAIT, quote, rollOf, wareAt } from '../modes/night';
import type { Actor, Doing } from '../sim/Actor';
import type { PowerupKind, SimEvent } from '../sim/events';
import { SLAM } from '../sim/Horde';
import type { Match } from '../sim/Match';
import { CHARGE, DOME, GRASP, SCREAM, WARD } from '../sim/Tricks';
import { isWonder, WONDER_DEFS, WONDER_IDS } from '../weapons/WonderDefs';
import { makeSlot } from '../weapons/WeaponSystem';
import { Beams } from './Beams';
import type { Effects } from './Effects';
import type { MapView } from './MapView';
import { buildFuse, buildLid, buildPower, buildRing, buildStations, LID, POWER_COLOR, STATION_COLOR } from './Stations';
import { AURA, clothes } from './people/dress';
import { bodyFor } from './people/wardrobe';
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
const WARD_BLUE = AURA.warden;
/** What is worth a warning before it happens. */
export type Warning = Extract<Doing, 'slam' | 'fuse' | 'scream' | 'crouch' | 'throw' | 'aim' | 'charge' | 'call' | 'grasp'>;
const WARNINGS: ReadonlySet<Doing> = new Set<Doing>(['slam', 'fuse', 'scream', 'crouch', 'throw', 'aim', 'charge', 'call', 'grasp']);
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
  private warned = new Map<string, { what: Doing; t: number }>();
  /** Spots that are about to go off, and rubble on its way to them. */
  private spots: { p: Vec3; r: number; t: number; s: number; from?: Vec3; h: number; o?: THREE.Mesh; rx: number }[] = [];
  private rocks: THREE.Mesh[] = [];
  private domes: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>[] = [];
  private sheen = new Map<string, number>();
  private mistT = 0;
  private time = 0;
  private sparkT = 0;
  /** Seconds since a round began, for the lamps. */
  private flicker = 99;
  private power = 1;
  private fog = { near: 0, far: 0, color: new THREE.Color(), now: 1, tint: new THREE.Color(), k: 0 };
  /** Told when a zombie winds up, so that it can be heard. */
  public onWarn: ((kind: Warning, a: Actor) => void) | null = null;
  /** Told when the roll is over, and when the box shuts. */
  public onBox: ((what: 'ready' | 'wonderready' | 'close', at: Vec3) => void) | null = null;
  public calm = false;

  constructor(
    private scene: THREE.Scene,
    private fx: Effects,
    private map: MapView,
    private hands: ViewModel
  ) {
    this.group.visible = false;
    for (let i = 0; i < 2; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.56), domeMaterial());
      d.visible = false;
      d.renderOrder = 5;
      this.domes.push(d);
      this.group.add(d);
    }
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
    for (const id of [...BOX_GUNS, ...WONDER_IDS]) {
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
    return [this.kind('max_ammo'), ...this.far.values(), this.rock(), ...this.domes];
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
  private rock(): THREE.Mesh {
    let o = this.rocks.find((x) => !x.visible);
    if (!o) {
      o = new THREE.Mesh(bodyFor('rubble', 1), clothes('rubble', 0, 0));
      o.castShadow = true;
      this.rocks.push(o);
      this.group.add(o);
    }
    o.visible = false;
    return o;
  }
  /** What an elite or a boss does to others, seen. The sound is somebody else's job. */
  sign(e: Extract<SimEvent, { t: 'sign' }>, a: Actor | undefined): void {
    const { fx } = this;
    const [x, y, z] = e.p;
    const r = () => Math.random() - 0.5;
    const sparks = (n: number, color: number, v: number) => {
      for (let i = 0; i < n; i++)
        fx.sprite('spark', x, y, z, r() * v, r() * v + 1.5, r() * v, 0.2 + Math.random() * 0.25, 0.014, 0.004, color, 5, 12);
    };
    const shards = (n: number, colors: number[], v: number, s: number) => {
      for (let i = 0; i < n; i++)
        fx.piece(
          x + r() * 0.5,
          y + r() * 0.6,
          z + r() * 0.5,
          r() * v,
          1.5 + Math.random() * v * 0.6,
          r() * v,
          s * (0.6 + Math.random()),
          s * 0.25,
          s * (0.5 + Math.random()),
          colors[i % colors.length],
          1.8
        );
    };
    switch (e.what) {
      case 'guard':
        if (a?.zombie === 'boss') {
          this.wave([x, y - 1.4, z], DOME.r * 1.6, 9, WARD_BLUE);
          fx.flash(x, y, z, 60, 0.3, WARD_BLUE);
          break;
        }
        sparks(e.r > 0 ? 6 : 16, 0xffb45a, 7);
        fx.sprite('smoke', x, y, z, r(), 0.5, r(), 0.5, 0.05, 0.3, 0x8d949b, 0.4);
        shards(e.r > 0 ? 2 : 20, [0x4f6670, 0x8c6b48, 0xd2d4cf, 0x6d747a], e.r > 0 ? 3 : 6, e.r > 0 ? 0.06 : 0.2);
        break;
      case 'plate':
        sparks(e.r > 0 ? 6 : 14, 0xfff0d0, 8);
        fx.sprite('glow', x, y, z, 0, 0, 0, 0.08, 0.26, 0.1, 0xfff0d8, 2.4);
        if (e.r <= 0) shards(14, [0x89939a, 0xc2952c, 0x5d666c], 6, 0.15);
        break;
      case 'ward':
        fx.sprite('ring', x, y, z, 0, 0, 0, 0.18, 0.06, 0.3, WARD_BLUE, 1.6);
        fx.sprite('glow', x, y, z, 0, 0, 0, 0.12, 0.3, 0.12, WARD_BLUE, 2);
        this.sheen.set(e.id, 1);
        break;
      case 'knock':
        sparks(10, 0xffb45a, 6);
        fx.dust(x, y - 0.8, z, 5);
        break;
      case 'scream':
        for (let i = 0; i < 3; i++) this.waves.push({ p: e.p, r: e.r, speed: 15 - i * 3.4, color: AURA_SCREAM, a: 1.3 - i * 0.3, t: 0 });
        break;
      case 'mark':
        this.spots.push({ p: e.p, r: e.r, t: 0, s: e.s ?? 1, h: 0, rx: 0 });
        break;
      case 'lob': {
        const o = this.rock();
        o.visible = true;
        this.spots.push({ p: e.to ?? e.p, r: e.r, t: 0, s: e.s ?? 1, from: e.p, h: e.h ?? 2, o, rx: Math.random() * 6 });
        break;
      }
      case 'thud':
        fx.dust(x, y + 0.05, z, 6, 0x9b958b);
        this.wave(e.p, e.r * 1.2, 6, WARN, 0.6);
        break;
      case 'crash':
        fx.boom([x, y, z], e.r, 'slam');
        shards(12, [0x96918a, 0x77726b, 0xb8b3aa], 8, 0.2);
        break;
      case 'burst':
        for (let i = 0; i < 12; i++) {
          const w = (i / 12) * 6.283;
          const q = e.r * (0.35 + Math.random() * 0.5);
          fx.sprite(
            'smoke',
            x + Math.cos(w) * q,
            y + 0.1,
            z + Math.sin(w) * q,
            0,
            3.4,
            0,
            0.55,
            0.2,
            0.55,
            i % 2 ? 0x2c3a4a : 0x5a6672,
            0.6
          );
          fx.sprite(
            'spark',
            x + Math.cos(w) * q,
            y,
            z + Math.sin(w) * q,
            r(),
            6 + Math.random() * 3,
            r(),
            0.4,
            0.03,
            0.006,
            WARD_BLUE,
            4,
            12
          );
        }
        fx.flash(x, y + 0.8, z, 14, 0.22, WARD_BLUE);
        break;
      case 'heal':
        this.wave(e.p, e.r, 9, AURA.healer, 1.1);
        for (let i = 0; i < 10; i++) {
          const w = (i / 10) * 6.283;
          fx.sprite(
            'glow',
            x + Math.cos(w) * 0.7,
            y + 0.5,
            z + Math.sin(w) * 0.7,
            Math.cos(w) * 2.6,
            1.4,
            Math.sin(w) * 2.6,
            0.7,
            0.16,
            0.05,
            AURA.healer,
            1.8
          );
        }
        break;
      case 'ice':
        this.wave(e.p, e.r, 8, AURA.frozen, 1.2);
        for (let i = 0; i < 14; i++) {
          const w = (i / 14) * 6.283;
          fx.sprite('smoke', x, y + 0.3, z, Math.cos(w) * 6, 0.5, Math.sin(w) * 6, 1.1, 0.25, 1.1, 0xcfe8f4, 0.5);
        }
        shards(18, [0xbfe6f7, 0x8fc6e0, 0xe6f6fd], 7, 0.13);
        break;
      case 'split':
        fx.dust(x, y + 0.4, z, 6, 0x6a2a32);
        fx.flash(x, y + 1, z, 26, 0.2, AURA.split);
        break;
      case 'call':
        this.wave(e.p, 9, 8, WARD_BLUE, 1.4);
        fx.flash(x, y + 2, z, 40, 0.4, WARD_BLUE);
        break;
    }
  }
  taken(p: Vec3, kind: PowerupKind): void {
    const c = POWER_COLOR[kind];
    this.wave([p[0], p[1] - 0.85, p[2]], 4, 8, c);
    this.fx.sprite('glow', p[0], p[1], p[2], 0, 0, 0, 0.3, 1.2, 2.2, c, 3);
    this.fx.flash(p[0], p[1] + 0.4, p[2], 70, 0.35, c);
  }

  // ---- each frame ----------------------------------------------------------------

  update(dt: number, m: Match, me: Actor): void {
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
      const ware = wareAt(s.kind);
      const ask = ware ? quote(m, me, ware) : { price: BOX_COST, why: null };
      const done = ask.why === 'max';
      // Bright when it can be paid for, a glimmer when not, dark when there is nothing left to get
      const goal = done ? 0.05 : me.points >= ask.price ? 1 : 0.34;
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
    this.landings(dt);
    this.elites(dt, m);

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
      const late = this.box.t > rollOf(this.box.w) + BOX_WAIT - 0.4;
      if (this.box.gun) this.box.gun.visible = false;
      if (!late) this.used(i, isWonder(this.box.w) ? WONDER_DEFS[this.box.w].accent : 0xffd98a);
      this.onBox?.('close', [q.p.x, q.p.y + 0.6, q.p.z]);
      if (this.box.gun && this.box.ready) this.group.remove(this.box.gun);
      this.box = null;
    }
    if (s) {
      const roll = rollOf(s.w);
      const wonder = isWonder(s.w);
      const glow = isWonder(s.w) ? WONDER_DEFS[s.w].accent : 0xffd98a;
      const o = (this.box ??= { at: i, t: s.t, w: s.w, skin: s.skin, step: -1, gun: null, ready: false });
      // Between two messages of the host the clock runs on
      o.t = Math.abs(s.t - o.t) > 0.25 ? s.t : o.t + dt;
      const t = Math.min(o.t, s.t < roll ? roll + 0.2 : 99);
      if (s.t >= roll && !o.ready) {
        o.ready = true;
        if (o.gun) o.gun.visible = false;
        o.gun = this.hands.display(makeSlot(s.w), s.skin);
        this.group.add(o.gun);
        this.wave([q.p.x, q.p.y, q.p.z], 4.5, 7, glow);
        this.fx.flash(q.p.x, q.p.y + 1.7, q.p.z, wonder ? 140 : 60, wonder ? 0.8 : 0.4, wonder ? glow : 0xffe2a8);
        if (wonder) {
          this.wave([q.p.x, q.p.y, q.p.z], 11, 9, glow, 2);
          this.wave([q.p.x, q.p.y, q.p.z], 7, 5, 0xffffff);
          for (let j = 0; j < 40; j++) {
            const a = (j / 40) * 6.283;
            const c = j % 2 ? glow : 0xffffff;
            this.fx.sprite('spark', q.p.x, q.p.y + 1.6, q.p.z, Math.cos(a) * 5, 2 + (j % 5), Math.sin(a) * 5, 0.9, 0.03, 0.008, c, 5, 8);
          }
        }
        this.onBox?.(wonder ? 'wonderready' : 'ready', [q.p.x, q.p.y + 1, q.p.z]);
      } else if (!o.ready) {
        // Fast at first, slower and slower towards the end. Never the same twice in a row
        const k = clamp(t / roll, 0, 1);
        const step = Math.floor((wonder ? 30 : 22) * (1 - (1 - k) ** 2.1));
        if (step !== o.step) {
          o.step = step;
          if (o.gun) o.gun.visible = false;
          // Towards the end of the long roll only the five are left
          const from = wonder && k > 0.45 ? WONDER_IDS : BOX_GUNS;
          o.gun = this.far.get(from[(step * (from === WONDER_IDS ? 2 : 5) + s.skin) % from.length]) ?? null;
          if (o.gun) o.gun.visible = true;
        }
      }
      if (o.gun) {
        const up = easeOut(clamp(t / 1.5, 0, 1));
        const sink = o.ready ? clamp((t - roll) / BOX_WAIT, 0, 1) ** 3 : 0;
        const y = q.p.y + 0.35 + (LIFT - 0.35) * up - sink * 0.85 + Math.sin(this.time * 2) * 0.02;
        const pop = o.ready ? 1 + 0.28 * Math.max(0, 1 - (t - roll) * 3.2) : 1;
        // Side on, so that its shape can be read, and a slow turn while it waits
        const yaw = q.yaw + Math.PI / 2 + (o.ready ? Math.sin((t - roll) * 0.9) * 0.5 : 0);
        const size = SHOWN * pop;
        o.gun.scale.setScalar(size);
        o.gun.rotation.set(0, yaw, 0);
        // Turned around the middle of the gun, not around its grip
        o.gun.position.set(q.p.x + Math.sin(yaw) * 0.16 * size, y, q.p.z + Math.cos(yaw) * 0.16 * size);
      }
      this.beams.column(q.p.x, q.p.y + 0.3, q.p.z, 0.85, 2.6, o.ready ? glow : 0xf5f7f8, wonder ? 0.3 : 0.7);
      this.beams.disc(q.p.x, q.p.y, q.p.z, 3, wonder ? glow : 0xffe2b0, wonder ? 0.35 : 0.55);
      if (wonder) {
        // A pillar in the colour of the gun that grows with the roll, and rings that run up to the box
        const k = clamp(t / roll, 0, 1);
        const beat = 0.8 + 0.2 * Math.sin(this.time * (6 + k * 16));
        this.beams.column(q.p.x, q.p.y, q.p.z, 1.15, q.high, glow, (0.25 + k * 0.45) * beat);
        this.beams.column(q.p.x, q.p.y, q.p.z, 0.4, q.high, 0xffffff, k * 0.22);
        this.beams.disc(q.p.x, q.p.y, q.p.z, 4 + k * 3, glow, (0.25 + k * 0.3) * beat);
        if (!o.ready)
          for (let j = 0; j < 3; j++) {
            const r = 1 - ((this.time * 0.9 + j / 3) % 1);
            this.beams.ring(q.p.x, q.p.y, q.p.z, 0.8 + r * 5, 0.04, glow, (1 - r) * (0.4 + k));
          }
        else this.beams.ring(q.p.x, q.p.y, q.p.z, 1.9, 0.05, glow, 1.2 * beat);
      }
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
    // Owls and the stand have a light of their own, only the way there is shown
    if (q!.key === 'owl' || q!.key === 'bow') {
      this.beams.column(at[0], at[1], at[2], 0.8, 11, OWL_RED, 0.3 + Math.sin(t * 3) * 0.07);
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
      const what = b.alive ? b.doing : null;
      if (!what || !WARNINGS.has(what)) {
        this.warned.delete(b.id);
        continue;
      }
      const w = this.warned.get(b.id);
      const since = w?.what === what ? w.t : 0;
      if (w?.what !== what) this.onWarn?.(what as Warning, b);
      this.warned.set(b.id, { what, t: since + dt });
      const y = b.y;
      if (what === 'scream') {
        // The breath before: rings that close in
        const k = clamp(since / SCREAM.windup, 0, 1);
        if (k >= 1) continue;
        this.beams.ring(b.x, y, b.z, SCREAM.r, 0.012, AURA_SCREAM, 0.35 + k * 0.4);
        for (const q of [0, 0.5]) this.beams.ring(b.x, y, b.z, 0.4 + 3.2 * (1 - ((k * 2.4 + q) % 1)), 0.05, AURA_SCREAM, 0.4 + k * 0.7);
      } else if (what === 'crouch') {
        this.beams.disc(b.x, y, b.z, 1.4, WARN, 0.6);
      } else if (what === 'aim') {
        const k = clamp(since / CHARGE.windup, 0, 1);
        this.beams.lane(b.x, y, b.z, b.yaw, CHARGE.far, CHARGE.wide, WARN, 0.5, k);
      } else if (what === 'charge') {
        this.beams.disc(b.x, y, b.z, 2.2, WARN, 0.7);
        if (spark) this.fx.dust(b.x, y + 0.05, b.z, 2, 0xa9a59c);
      } else if (what === 'throw') {
        this.beams.disc(b.x, y, b.z, 2, WARN, 0.4 + since * 0.3);
      } else if (what === 'call' || what === 'grasp') {
        const long = what === 'call' ? DOME.windup : GRASP.windup;
        const k = clamp(since / long, 0, 1);
        this.beams.ring(b.x, y, b.z, 0.6 + (what === 'call' ? DOME.r : 1.6) * k, 0.03, WARD_BLUE, 1.1);
        this.beams.disc(b.x, y, b.z, 3, WARD_BLUE, 0.3 + k * 0.5);
        this.beams.column(b.x, y, b.z, 0.8, 5 * k, WARD_BLUE, 0.35);
      } else if (what === 'slam') {
        const k = clamp(since / SLAM.windup, 0, 1);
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

  /** Where it is going to land is drawn on the floor, and closes until it does. */
  private landings(dt: number): void {
    this.spots = this.spots.filter((s) => {
      s.t += dt;
      const k = clamp(s.t / s.s, 0, 1);
      const [x, y, z] = s.p;
      if (s.o) {
        s.o.visible = k < 1;
        const f = s.from!;
        s.o.position.set(f[0] + (x - f[0]) * k, f[1] + (y + 0.3 - f[1]) * k + 4 * s.h * k * (1 - k), f[2] + (z - f[2]) * k);
        s.o.rotation.set(s.rx + s.t * 5, s.rx, s.t * 3);
      }
      if (k >= 1) return false;
      this.beams.ring(x, y, z, s.r, 0.045, WARN, 1.2);
      this.beams.ring(x, y, z, Math.max(0.15, s.r * k), 0.05, WARN, 0.9);
      this.beams.disc(x, y, z, s.r, WARN, 0.35 + k * 0.55);
      return true;
    });
  }
  /** Fire, cold, protection: what surrounds an elite as long as it lives. */
  private elites(dt: number, m: Match): void {
    const { fx, beams } = this;
    this.mistT -= dt;
    const puff = this.mistT <= 0;
    if (puff) this.mistT = 0.05;
    const cam = this.hands.root.parent;
    const at = cam ? cam.getWorldPosition(V) : V.set(0, 0, 0);
    const r = () => Math.random() - 0.5;
    let domes = 0;
    for (const a of m.actors.values()) {
      if (!a.zombie || !a.alive) continue;
      const far = Math.hypot(a.x - at.x, a.z - at.z);
      if (a.boss === 3 && a.guard > 0 && domes < this.domes.length) {
        const d = this.domes[domes++];
        d.position.set(a.x, a.y, a.z);
        d.scale.setScalar(DOME.r);
        const hot = Math.max(0, (this.sheen.get(a.id) ?? 0) - dt * 3);
        this.sheen.set(a.id, hot);
        d.material.uniforms.k.value = 1 + hot * 1.6;
        d.material.uniforms.t.value = this.time;
        beams.ring(a.x, a.y, a.z, DOME.r, 0.02, WARD_BLUE, 1);
      }
      if (!a.traits.length || a.doing === 'rise') continue;
      const s = a.size;
      for (const t of a.traits) {
        // Less of everything the further away it is
        const now = puff && Math.random() < clamp(16 / Math.max(far, 1), 0.3, 1);
        if (t === 'warden') {
          beams.ring(a.x, a.y, a.z, WARD.r, 0.014, WARD_BLUE, 0.55 + Math.sin(this.time * 2.4) * 0.12);
          beams.disc(a.x, a.y, a.z, 2.4, WARD_BLUE, 0.4);
        } else if (t === 'healer') beams.disc(a.x, a.y, a.z, 2.2, AURA.healer, 0.36);
        else if (t === 'burning') {
          beams.disc(a.x, a.y, a.z, 2, AURA.burning, 0.55 + Math.sin(this.time * 13 + a.x) * 0.1);
          if (!now || far > 60) continue;
          // Tongues from the shoulders and the head, wider and longer the bigger it is
          for (let i = 0; i < 3; i++) {
            const w = Math.random() * 6.283;
            const h = (a.crawl ? 0.25 : 0.7 + Math.random() * 0.95) * s;
            const near = (h > 1.45 * s ? 0.08 : 0.2) * s;
            fx.sprite(
              'flame',
              a.x + Math.cos(w) * near,
              a.y + h,
              a.z + Math.sin(w) * near,
              a.vx * 0.6 + r() * 0.3,
              0.9 + Math.random() * 0.8,
              a.vz * 0.6 + r() * 0.3,
              0.36 + Math.random() * 0.16,
              (0.17 + Math.random() * 0.1) * s,
              0.12 * s,
              0xff5a14,
              1.25
            );
          }
          if (Math.random() < 0.25)
            fx.sprite(
              'spark',
              a.x + r() * 0.4,
              a.y + 1.6 * s,
              a.z + r() * 0.4,
              r() * 1.6,
              2.4,
              r() * 1.6,
              0.8,
              0.014,
              0.004,
              0xffb050,
              4,
              -1
            );
          if (Math.random() < 0.12) fx.sprite('smoke', a.x, a.y + 1.9 * s, a.z, r() * 0.4, 1.4, r() * 0.4, 1.1, 0.25, 0.9, 0x2a2725, 0.3);
        } else if (t === 'frozen' && now && far < 45 && Math.random() < 0.5) {
          const w = Math.random() * 6.283;
          fx.sprite(
            'smoke',
            a.x,
            a.y + 0.15 + Math.random() * 0.9 * s,
            a.z,
            Math.cos(w) * 0.8,
            -0.2,
            Math.sin(w) * 0.8,
            1.2,
            0.2,
            0.75 * s,
            0xc4e2f0,
            0.2
          );
        } else if (t === 'split' && now && far < 25 && Math.random() < 0.12)
          fx.sprite('glow', a.x + r() * 0.3, a.y + 1.3 * s, a.z + r() * 0.3, 0, -0.8, 0, 0.6, 0.06, 0.02, AURA.split, 2, 6);
      }
    }
    this.domes.forEach((d, i) => (d.visible = i < domes));
    for (const id of this.sheen.keys()) if (!m.actors.has(id)) this.sheen.delete(id);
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
    this.spots = [];
    this.sheen.clear();
    for (const o of [...this.rocks, ...this.domes]) o.visible = false;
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
const V = new THREE.Vector3();
/** Pale like a cold breath, so that it is not taken for a blow. */
const AURA_SCREAM = 0x9ff0e6;
/** Dome that can be walked through: honeycombs that show at the edges and where it is hit. */
function domeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { k: { value: 1 }, t: { value: 0 }, c: { value: new THREE.Color(WARD_BLUE) } },
    vertexShader: `varying vec3 n; varying vec3 v; varying vec3 q;
void main(){ q = position; n = normalize(normalMatrix * normal); vec4 p = modelViewMatrix * vec4(position, 1.); v = -p.xyz; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform float k; uniform float t; uniform vec3 c; varying vec3 n; varying vec3 v; varying vec3 q;
float cell(vec2 p) {
  const vec2 s = vec2(1., 1.7320508);
  vec4 h = vec4(floor(p / s) + .5, floor((p - s * .5) / s) + 1.);
  vec4 d = vec4(p - (h.xy) * s, p - (h.zw) * s);
  vec2 o = abs(dot(d.xy, d.xy) < dot(d.zw, d.zw) ? d.xy : d.zw);
  return max(o.x, dot(o, s * .5));
}
void main(){
  float f = 1. - abs(dot(normalize(n), normalize(v)));
  vec2 p = vec2(atan(q.x, q.z) * 4.5, q.y * 5.5);
  float line = smoothstep(.42, .5, cell(p));
  float run = .5 + .5 * sin(q.y * 9. - t * 3.);
  gl_FragColor = vec4(c * k * (f * f * .75 + line * (.1 + .3 * f + .12 * run) + .035), 1.);
}`,
  });
}
const easeOut = (k: number): number => 1 - (1 - k) ** 3;
/** Two dips, then a slow return. */
const STUMBLE = [0.25, 0.9, 0.12, 0.12, 0.7, 0.35, 0.85, 1];
