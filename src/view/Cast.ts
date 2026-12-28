import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import { Pulse } from './Pulse';
import type { Actor, ZombieKind } from '../sim/Actor';
import type { Effects } from './Effects';
import { Fighter, heldKnife, heldMesh, type Look } from './Fighter';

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
const LOOKS: Look[] = ['rusher', 'flanker', 'anchor'];
const hash = (s: string): number => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** All bodies on the map, in step with the actors. */
export class Cast {
  private map = new Map<string, Fighter>();
  private dying: Fighter[] = [];
  private blobs: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private sight: Pulse;
  public palette = PALETTES.default;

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
  }
  look(a: Actor): Look {
    if (a.zombie) return a.zombie as ZombieKind;
    return a.kind === 'bot' ? LOOKS[Number(a.id.slice(1)) % 3] : LOOKS[hash(a.id) % 3];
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

  update(dt: number, actors: Map<string, Actor>, me: Actor | null, hide: string | null, cam: THREE.Camera): void {
    let n = 0;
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
        f = new Fighter(this.look(a), c);
        this.map.set(a.id, f);
        this.scene.add(f.root);
        if (a.armLost) f.limb('arm');
        if (a.crawl) f.limb('legs');
      }
      f.setTeam(c);
      const d = Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
      // Bodies behind the camera only cast shadows when they are near
      f.mesh.castShadow = d < 34;
      f.update(dt, a, d < 160);
      if (n < 48 && a.grounded) {
        this.m.makeScale(a.size, 1, a.size).setPosition(a.x, a.y + 0.03, a.z);
        this.blobs.setMatrixAt(n++, this.m);
      }
    }
    this.blobs.count = n;
    this.blobs.instanceMatrix.needsUpdate = true;
    for (const id of [...this.map.keys()]) if (!actors.has(id)) this.drop(id);
    this.sight.update(
      dt,
      [...actors.values()].filter((a) => a.alive && a !== me && (a.zombie || !me || a.team < 0 || a.team !== me.team)),
      (id) => this.map.get(id)
    );
    for (const f of [...this.dying]) {
      f.update(dt, DUMMY.at(f), true);
      if (f.dead > 0.85) {
        const dir: Vec3 = [0, 0, 0];
        let i = 0;
        f.scatter(f.look === 'boss' ? 60 : 24, (p) => this.fx.burst(p, dir, f.team || 0x8f9782, i++));
        this.fx.dust(f.root.position.x, f.root.position.y, f.root.position.z, 3, 0xdfe6ea);
        this.dying.splice(this.dying.indexOf(f), 1);
        f.dispose();
      }
    }
  }
  die(id: string, dir: Vec3, head: boolean): void {
    const f = this.map.get(id);
    if (!f) return;
    this.map.delete(id);
    f.die(new THREE.Vector3(...dir));
    if (head && !['rusher', 'flanker', 'anchor'].includes(f.look)) f.limb('head');
    this.dying.push(f);
  }
  /** Bodies, guns and the thermal look, to be drawn once before the match. */
  samples(): THREE.Object3D[] {
    const f = new Fighter('rusher', this.palette.foe);
    f.root.add(heldMesh('kestrel'), heldKnife());
    this.sight.wrap(f);
    return [f.root];
  }
  private drop(id: string): void {
    this.map.get(id)?.dispose();
    this.map.delete(id);
  }
  clear(): void {
    this.sight.clear();
    for (const id of [...this.map.keys()]) this.drop(id);
    for (const f of this.dying) f.dispose();
    this.dying = [];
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
