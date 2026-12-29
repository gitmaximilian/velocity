import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import { Pulse } from './Pulse';
import { TRAITS, type Actor } from '../sim/Actor';
import { WARD } from '../sim/Tricks';
import type { Effects } from './Effects';
import { Fighter, heldKnife, heldMesh, isZombie, type Look } from './Fighter';
import { spellMaterial } from './spells';
import { Bars } from './Bars';
import { BOSS_LOOK, HEAVY, NIGHT, PEOPLE } from './people/parts';

export interface Palette {
  ally: number;
  foe: number;
}
export const PALETTES: Record<'default' | 'deuter' | 'protan' | 'tritan', Palette> = {
  default: { ally: 0x2f5bff, foe: 0xf01f45 },
  deuter: { ally: 0x1e6fff, foe: 0xffb000 },
  protan: { ally: 0x2a7bff, foe: 0xffc21a },
  tritan: { ally: 0x00a8a0, foe: 0xff2f5a },
};
const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A ghost carries the name of whoever it repeats, then this sign and its number. */
export const GHOST = '~';
const root = (a: Actor): string => a.id.split(GHOST)[0];

/** All bodies on the map, in step with the actors. */
export class Cast {
  private map = new Map<string, Fighter>();
  private dying: Fighter[] = [];
  /** Dead ones by their name, for as long as they are seen, and those that are on their way into a beak. */
  private fallen = new Map<string, Fighter>();
  private eaten = new Map<Fighter, { from: THREE.Vector3; to: () => THREE.Vector3; t: number; size: number }>();
  private spare: Fighter[] = [];
  private blobs: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private sight: Pulse;
  private bars: Bars;
  /** Finest bodies up close; off on weak devices. */
  public fine = true;
  public palette = PALETTES.default;

  private near: number[] = [];
  private aside: THREE.Object3D[] = [];
  private round = new THREE.Sphere();
  private ranks: number[] = [];
  private wardens: Actor[] = [];

  constructor(
    private scene: THREE.Scene,
    private fx: Effects
  ) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.6)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    // Soft contact shadow: grounds figures even where the sun does not reach
    this.blobs = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      48
    );
    this.blobs.frustumCulled = false;
    this.blobs.renderOrder = 1;
    this.blobs.count = 0;
    scene.add(this.blobs);
    this.sight = new Pulse(scene);
    this.bars = new Bars(scene);
  }
  look(a: Actor): Look {
    if (a.zombie) return a.zombie === 'boss' ? BOSS_LOOK[a.boss] : a.zombie;
    return PEOPLE[(a.kind === 'bot' ? Number(a.id.slice(1)) : hash(root(a))) % 3];
  }
  /** Skin and hair: together with the look, nine different people. */
  private tone(a: Actor): number {
    return Math.floor((a.kind === 'bot' ? Number(a.id.slice(1)) : hash(a.id)) / 3) % 3;
  }
  color(a: Actor, me: Actor | null): number {
    return a === me || (me && a.team >= 0 && a.team === me.team) ? this.palette.ally : this.palette.foe;
  }
  /** Shows enemies through walls for a moment. */
  pulse(x: number, y: number, z: number): void {
    this.sight.start(x, y, z);
  }
  get(id: string): Fighter | undefined {
    return this.map.get(id);
  }

  /** How far away the `n`th closest body was in the last picture. */
  private cut(n: number): number {
    return this.ranks[n - 1] ?? Infinity;
  }
  update(
    dt: number,
    actors: Map<string, Actor>,
    me: Actor | null,
    hide: string | null,
    cam: THREE.PerspectiveCamera,
    /** The horde does not move, not even a finger. */
    still = false
  ): void {
    let n = 0;
    this.wardens = [...actors.values()].filter((a) => a.zombie && a.alive && a.traits.includes('warden'));
    // What counts is the size on the screen, so a scope brings the fine body back
    const zoom = Math.tan((cam.fov * Math.PI) / 360) / 0.75;
    for (const a of actors.values()) {
      if (a.id === hide) {
        this.drop(a.id);
        continue;
      }
      let f = this.map.get(a.id);
      if (!a.alive) {
        if (f && f.dead < 0) this.drop(a.id);
        continue;
      }
      const c = a.zombie ? 0 : this.color(a, me);
      if (!f) {
        f = new Fighter(this.look(a), c, this.tone(a), a.traits);
        this.map.set(a.id, f);
        this.scene.add(f.root);
        if (a.armLost) f.limb('arm');
        if (a.crawl) f.limb('legs');
      }
      f.setTeam(c);
      const ghost = !a.zombie && a.id.includes(GHOST);
      f.enchant(ghost ? 'ghost' : a.glass > 0 ? 'ice' : null);
      if (a.zombie) f.ward(this.wardens.some((w) => w !== a && Math.hypot(w.x - a.x, w.z - a.z) < WARD.r));
      const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
      // Bodies behind the camera only cast shadows when they are near
      f.mesh.castShadow = !ghost && d < Math.min(34, this.cut(14));
      const seen = d * zoom;
      // In a horde only the closest few are worth the finest body
      f.detail(seen < 9 && this.fine && d <= this.cut(4) ? 0 : seen < 30 && d <= this.cut(12) ? 1 : 2);
      this.near.push(d);
      f.update(still && a.zombie ? 0 : dt, a, d < 160);
      if (n < 48 && a.grounded && !ghost) {
        this.m.makeScale(a.size, 1, a.size).setPosition(a.x, a.y + 0.03, a.z);
        this.blobs.setMatrixAt(n++, this.m);
      }
    }
    this.ranks = this.near.sort((a, b) => a - b);
    this.near = [];
    this.bars.update(dt, actors, cam);
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
    for (const id of [...this.map.keys()]) if (!actors.has(id)) this.drop(id);
    this.sight.update(
      dt,
      [...actors.values()].filter(
        (a) => a.alive && a !== me && !a.id.includes(GHOST) && (a.zombie || !me || a.team < 0 || a.team !== me.team)
      ),
      (id) => this.map.get(id)
    );
    for (const f of [...this.dying]) {
      if (this.eaten.has(f)) {
        f.update(dt * 0.35, DUMMY.at(f), true);
        if (this.gulp(f, dt)) continue;
        this.forget(f);
        continue;
      }
      f.update(dt, DUMMY.at(f), true);
      if (f.dead > 0.85) {
        const dir: Vec3 = [0, 0, 0];
        let i = 0;
        const ice = f.spell === 'ice';
        f.scatter(f.root.scale.x > 1.5 ? 60 : 24, (p) =>
          this.fx.burst(p, dir, ice ? 0x9fe0f7 : f.team || 0x8f9782, ice ? 4 * i++ + 3 : i++)
        );
        this.fx.dust(f.root.position.x, f.root.position.y, f.root.position.z, 3, 0xdfe6ea);
        this.forget(f);
      }
    }
  }
  private forget(f: Fighter): void {
    this.dying.splice(this.dying.indexOf(f), 1);
    this.eaten.delete(f);
    for (const [id, x] of this.fallen) if (x === f) this.fallen.delete(id);
    f.dispose();
  }
  die(id: string, dir: Vec3, head: boolean): void {
    const f = this.map.get(id);
    if (!f) return;
    this.map.delete(id);
    f.die(new THREE.Vector3(...dir));
    // Glass does not fall over, it breaks where it stands
    if (f.spell === 'ice') f.dead = 0.86;
    else if (head && isZombie(f.look)) f.limb('head');
    this.dying.push(f);
    this.fallen.set(id, f);
  }
  /** Whoever has just died does not fall: it is pulled into the beak at `to`. */
  swallow(id: string, to: () => THREE.Vector3): void {
    const f = this.fallen.get(id);
    if (!f || !this.dying.includes(f) || f.spell === 'ice') return;
    this.eaten.set(f, { from: f.root.position.clone(), to, t: 0, size: f.root.scale.x });
  }
  /** True as long as it is still on its way. */
  private gulp(f: Fighter, dt: number): boolean {
    const e = this.eaten.get(f);
    if (!e) return false;
    e.t += dt / 0.62;
    const k = Math.min(1, e.t) ** 1.7;
    const { position, scale, rotation } = f.root;
    position.lerpVectors(e.from, e.to(), k);
    position.y += Math.sin(k * Math.PI) * 0.5;
    scale.setScalar(Math.max(0.02, e.size * (1 - k * 0.94)));
    rotation.y += dt * 9 * k;
    return e.t < 1;
  }
  /** Bodies, guns and the thermal look, to be drawn once before the match. */
  samples(night: boolean): THREE.Object3D[] {
    const all = this.spare;
    // Every body in every size and every set of colours goes to the graphics card now
    for (const look of night ? [...PEOPLE, ...NIGHT] : PEOPLE)
      for (const level of this.fine ? ([0, 1, 2] as const) : ([1, 2] as const)) {
        const f = new Fighter(look, level === 1 ? this.palette.ally : this.palette.foe, isZombie(look) ? 0 : level);
        f.detail(level);
        all.push(f);
      }
    // One of each piece of gear, in both sizes
    if (night)
      for (const look of ['walker', 'boss'] as const) {
        const f = new Fighter(look, 0, 0, TRAITS);
        f.ward(HEAVY.has(look));
        all.push(f);
      }
    // Glass and light of the wonder guns
    if (night)
      for (const [look, spell] of [
        ['walker', 'ice'],
        [PEOPLE[0], 'ghost'],
      ] as const) {
        const f = new Fighter(look, 0);
        f.enchant(spell);
        if (spell === 'ghost') {
          const gun = heldMesh('encore');
          gun.material = spellMaterial('ghost');
          f.root.add(gun);
        }
        all.push(f);
      }
    all[0].root.add(heldMesh('argon'), heldKnife());
    this.sight.wrap(all[0]);
    return all.map((f) => f.root);
  }
  /** Leaves out every body that a narrow view cannot see, null brings them back. */
  cull(f: THREE.Frustum | null): void {
    for (const o of this.aside) o.visible = true;
    this.aside = [];
    if (!f) return;
    for (const { root } of [...this.map.values(), ...this.dying]) {
      const k = root.scale.x;
      this.round.center.copy(root.position).y += 0.9 * k;
      // Wide enough for a raised gun and somebody lying on the floor
      this.round.radius = 2.1 * k;
      if (!root.visible || f.intersectsSphere(this.round)) continue;
      root.visible = false;
      this.aside.push(root);
    }
  }
  private drop(id: string): void {
    this.map.get(id)?.dispose();
    this.map.delete(id);
  }
  clear(): void {
    this.bars.clear();
    for (const f of this.spare) f.dispose();
    this.spare = [];
    this.sight.clear();
    for (const id of [...this.map.keys()]) this.drop(id);
    for (const f of this.dying) f.dispose();
    this.dying = [];
    this.fallen.clear();
    this.eaten.clear();
    this.blobs.count = 0;
  }
}

/** A dead body keeps its place: position and size come from where it fell. */
const DUMMY = {
  a: { x: 0, y: 0, z: 0, size: 1 } as Actor,
  at(f: Fighter): Actor {
    this.a.x = f.root.position.x;
    this.a.y = f.root.position.y;
    this.a.z = f.root.position.z;
    this.a.size = f.root.scale.x;
    return this.a;
  },
};
