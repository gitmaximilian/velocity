import * as THREE from 'three';
import type { Vec3 } from '../core/types';
import { Baker } from '../maps/Baker';
import type { UnitKind } from '../sim/events';
import type { Match } from '../sim/Match';
import type { Effects } from './Effects';

const WHITE = { c: 0xeef2f4, r: 0.42, m: 0.05 };
const DARK = { c: 0x232b33, r: 0.5, m: 0.35 };
const STEEL = { c: 0x7d8a95, r: 0.35, m: 0.8 };
const FLARE = { c: 0xff4b1f, r: 0.45 };

interface Model {
  root: THREE.Group;
  turn: THREE.Group;
  /** Turns up and down with the aim. */
  tilt: THREE.Group;
  light: THREE.MeshBasicMaterial;
  rotors: THREE.Object3D[];
  back: number;
}

/** Machines of the scorestreaks, smoke and fire. Reads the match, decides nothing. */
export class Supports {
  private group = new THREE.Group();
  private models = new Map<number, Model>();
  private jets: { o: THREE.Group; from: THREE.Vector3; dir: THREE.Vector3; t: number }[] = [];
  private spawnT = 0;
  private v = new THREE.Vector3();
  private p: Vec3 = [0, 0, 0];

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  update(dt: number, m: Match, fx: Effects, color: (id: string) => number): void {
    const live = new Set<number>();
    for (const u of m.arsenal.units) {
      live.add(u.id);
      let o = this.models.get(u.id);
      if (!o) {
        o = build(u.kind);
        this.models.set(u.id, o);
        this.group.add(o.root);
      }
      const p = u.kind === 'sentry' ? u.p : m.arsenal.unitAt(u, this.p);
      o.root.position.set(p[0], p[1], p[2]);
      o.light.color.setHex(color(u.by)).multiplyScalar(2.2);
      o.back = Math.max(0, o.back - dt * 9);
      if (u.kind === 'gunship') {
        const a = m.clock * 0.3;
        o.root.rotation.set(0, -a + Math.PI, 0.26, 'YXZ');
      } else {
        o.turn.rotation.y = u.yaw;
        o.tilt.rotation.x = u.pitch;
        o.tilt.position.z = o.back * 0.05;
      }
      for (const r of o.rotors) r.rotation.y += dt * 46;
    }
    for (const [id, o] of this.models)
      if (!live.has(id)) {
        this.drop(o);
        this.models.delete(id);
      }

    this.jets = this.jets.filter((j) => {
      j.t += dt;
      j.o.position.copy(j.from).addScaledVector(j.dir, j.t * 105);
      if (j.t < 4.2) return true;
      this.group.remove(j.o);
      free(j.o);
      return false;
    });
    this.clouds(dt, m, fx);
  }

  private clouds(dt: number, m: Match, fx: Effects): void {
    const list = m.arsenal.clouds;
    if (!list.length || dt <= 0) return;
    this.spawnT += dt;
    const step = 1 / 90;
    const r = () => Math.random() - 0.5;
    while (this.spawnT > step) {
      this.spawnT -= step;
      for (const c of list) {
        const a = Math.random() * Math.PI * 2;
        const q = Math.sqrt(Math.random()) * c.r;
        const x = c.p[0] + Math.cos(a) * q;
        const z = c.p[2] + Math.sin(a) * q;
        if (c.kind === 'smoke') {
          if (c.t < 1.2 || Math.random() > 0.42) continue;
          const h = 0.4 + Math.random() * 2.3;
          fx.sprite('smoke', x, c.p[1] + h, z, r() * 0.5, 0.12, r() * 0.5, 2.3, 1.7, 3, h > 1.5 ? 0xe6ebee : 0xc3ccd3, 0.95);
        } else {
          if (c.t < 0.35) continue;
          fx.sprite(
            'glow',
            x,
            c.p[1] + 0.08,
            z,
            r() * 0.5,
            1.7 + Math.random() * 1.3,
            r() * 0.5,
            0.55,
            0.75,
            0.12,
            Math.random() < 0.35 ? 0xffa53a : 0xff5a14,
            3
          );
          if (Math.random() < 0.2)
            fx.sprite('spark', x, c.p[1] + 0.3, z, r() * 1.4, 2.5 + Math.random() * 2, r() * 1.4, 0.7, 0.014, 0.004, 0xffb050, 4, -1);
          if (Math.random() < 0.1) fx.sprite('smoke', x, c.p[1] + 1, z, r(), 1.6, r(), 1.5, 0.4, 1.5, 0x2f2c2a, 0.34);
        }
      }
    }
  }

  /** One of each machine, to be drawn once before the match. */
  samples(): THREE.Object3D[] {
    return [...(['sentry', 'wingman', 'gunship', 'mine'] as const).map((k) => build(k).root), buildJet()];
  }

  /** A shot of a machine starts at its barrel. */
  muzzle(id: number, fallback: Vec3, kick = true): THREE.Vector3 {
    const o = this.models.get(id);
    if (!o) return this.v.set(...fallback);
    if (kick) o.back = 1;
    o.root.updateMatrixWorld(true);
    return o.tilt.localToWorld(this.v.set(0, 0, -0.75));
  }
  /** Two seconds before the first blast the plane is already on its way. */
  jet(p: Vec3, dir: number): void {
    const o = buildJet();
    o.rotation.y = dir;
    const d = new THREE.Vector3(-Math.sin(dir), 0, -Math.cos(dir));
    const from = new THREE.Vector3(p[0], Math.max(p[1], 0) + 38, p[2]).addScaledVector(d, -105 * 1.75);
    o.position.copy(from);
    this.group.add(o);
    this.jets.push({ o, from, dir: d, t: 0 });
  }
  private drop(o: Model): void {
    this.group.remove(o.root);
    free(o.root);
  }
  clear(): void {
    for (const o of this.models.values()) this.drop(o);
    for (const j of this.jets) {
      this.group.remove(j.o);
      free(j.o);
    }
    this.models.clear();
    this.jets = [];
  }
}

export const free = (g: THREE.Object3D): void => g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());

function buildJet(): THREE.Group {
  const o = new THREE.Group();
  const b = new Baker();
  b.geo(WHITE, new THREE.CylinderGeometry(0.75, 0.95, 9, 14), 0, 0, 0, { rx: Math.PI / 2 });
  b.geo(WHITE, new THREE.ConeGeometry(0.75, 3.6, 14), 0, 0, -6.3, { rx: -Math.PI / 2 });
  b.geo(DARK, new THREE.CylinderGeometry(0.7, 0.6, 0.6, 14), 0, 0, 4.7, { rx: Math.PI / 2 });
  b.box(DARK, 0, 0.7, -2.7, 0.9, 0.7, 2.4, { bevel: 0.25 });
  for (const s of [-1, 1]) {
    b.box(WHITE, s * 3.3, 0, 1.2, 5.6, 0.16, 2.5, { ry: s * -0.42, bevel: 0.05 });
    b.box(FLARE, s * 5.7, 0, 2.4, 0.5, 0.2, 2.2, { bevel: 0.05 });
    b.box(WHITE, s * 1.7, 0, 4.2, 2.3, 0.14, 1.3, { ry: s * -0.4, bevel: 0.05 });
    b.box(WHITE, s * 0.8, 1.2, 4, 0.14, 2.1, 1.5, { rz: s * -0.24, bevel: 0.05 });
  }
  b.flush(o, false, () => new THREE.MeshBasicMaterial());
  return o;
}

function build(kind: UnitKind): Model {
  const root = new THREE.Group();
  const turn = new THREE.Group();
  const tilt = new THREE.Group();
  const light = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const rotors: THREE.Object3D[] = [];
  root.add(turn);
  turn.add(tilt);
  const lamp = (w: number, h: number, d: number, x: number, y: number, z: number, to: THREE.Object3D) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), light);
    o.position.set(x, y, z);
    to.add(o);
  };
  const bake = (to: THREE.Group, fn: (b: Baker) => void) => {
    const b = new Baker();
    fn(b);
    b.flush(to, false, () => new THREE.MeshBasicMaterial());
  };
  if (kind === 'sentry') {
    bake(root, (b) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        b.at(0, 0, 0, a, () => {
          b.box(DARK, 0, 0.33, -0.24, 0.07, 0.72, 0.07, { rx: 0.68, bevel: 0.015 });
          b.box(WHITE, 0, 0.035, -0.49, 0.16, 0.07, 0.2, { bevel: 0.02 });
        });
      }
      b.geo(STEEL, new THREE.CylinderGeometry(0.07, 0.09, 0.3, 16), 0, 0.64, 0);
      b.geo(DARK, new THREE.CylinderGeometry(0.15, 0.15, 0.06, 20), 0, 0.77, 0);
    });
    // Extra joint: the recoil moves the head back while the height stays
    const lift = new THREE.Group();
    lift.position.y = 0.95;
    turn.add(lift);
    lift.add(tilt);
    bake(tilt, (b) => {
      b.box(WHITE, 0, 0, 0.06, 0.26, 0.28, 0.52, { bevel: 0.05 });
      b.box(DARK, 0, 0, -0.27, 0.2, 0.2, 0.16, { bevel: 0.03 });
      for (const s of [-1, 1]) {
        b.geo(STEEL, new THREE.CylinderGeometry(0.022, 0.022, 0.5, 12), s * 0.05, 0, -0.56, { rx: Math.PI / 2 });
        b.geo(DARK, new THREE.CylinderGeometry(0.032, 0.032, 0.09, 12), s * 0.05, 0, -0.79, { rx: Math.PI / 2 });
        b.box(DARK, s * 0.2, -0.03, 0.08, 0.15, 0.22, 0.3, { bevel: 0.03 });
        b.box(FLARE, s * 0.2, -0.03, 0.24, 0.155, 0.225, 0.04);
      }
      b.box(DARK, 0, 0.17, -0.06, 0.09, 0.08, 0.18, { bevel: 0.02 });
    });
    lamp(0.2, 0.025, 0.012, 0, 0.09, -0.205, tilt);
    lamp(0.03, 0.03, 0.02, 0, 0.17, -0.155, tilt);
  } else if (kind === 'mine') {
    // Flat and quiet, with one lamp that says whose it is
    bake(root, (b) => {
      b.geo(DARK, new THREE.CylinderGeometry(0.17, 0.2, 0.05, 20), 0, 0.03, 0);
      b.geo(FLARE, new THREE.TorusGeometry(0.15, 0.012, 6, 24), 0, 0.058, 0, { rx: Math.PI / 2 });
      b.geo(STEEL, new THREE.CylinderGeometry(0.07, 0.09, 0.03, 16), 0, 0.07, 0);
    });
    lamp(0.05, 0.02, 0.05, 0, 0.095, 0, root);
  } else if (kind === 'wingman') {
    bake(tilt, (b) => {
      b.box(WHITE, 0, 0, 0, 0.26, 0.11, 0.38, { bevel: 0.04 });
      b.box(DARK, 0, 0.055, 0.03, 0.15, 0.06, 0.22, { bevel: 0.02 });
      b.geo(DARK, new THREE.CylinderGeometry(0.018, 0.018, 0.24, 10), 0, -0.075, -0.22, { rx: Math.PI / 2 });
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          b.box(DARK, x * 0.18, 0.02, z * 0.17, 0.26, 0.03, 0.045, { ry: x * z * 0.72, bevel: 0.01 });
          b.geo(WHITE, new THREE.TorusGeometry(0.15, 0.014, 8, 28), x * 0.29, 0.05, z * 0.27, { rx: Math.PI / 2 });
        }
    });
    const blade = new THREE.MeshBasicMaterial({ color: 0x39434c, transparent: true, opacity: 0.55, depthWrite: false });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const r = new THREE.Group();
        r.add(
          new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.006, 0.024), blade),
          new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.27), blade)
        );
        r.position.set(x * 0.29, 0.055, z * 0.27);
        tilt.add(r);
        rotors.push(r);
      }
    lamp(0.16, 0.022, 0.012, 0, 0.012, -0.193, tilt);
    lamp(0.16, 0.022, 0.012, 0, 0.012, 0.193, tilt);
  } else {
    bake(tilt, (b) => {
      b.geo(WHITE, new THREE.CylinderGeometry(1.5, 1.5, 11, 18), 0, 0, 0, { rx: Math.PI / 2 });
      b.geo(WHITE, new THREE.SphereGeometry(1.5, 18, 12), 0, 0, -5.5);
      b.geo(WHITE, new THREE.ConeGeometry(1.5, 6, 18), 0, 0.3, 8.4, { rx: Math.PI / 2 });
      b.box(DARK, 0, 0.75, -6.2, 1.7, 0.6, 1, { bevel: 0.2 });
      b.box(WHITE, 0, 1.4, -1, 23, 0.3, 2.6, { bevel: 0.1 });
      b.box(WHITE, 0, 0.9, 9.6, 8, 0.2, 1.7, { bevel: 0.06 });
      b.box(FLARE, 0, 3, 9.7, 0.24, 4, 2.1, { bevel: 0.06 });
      for (const x of [-7, -3.8, 3.8, 7]) b.geo(DARK, new THREE.CylinderGeometry(0.5, 0.42, 2.6, 14), x, 1.1, -2.3, { rx: Math.PI / 2 });
      for (const z of [-1.6, 1.4]) b.geo(DARK, new THREE.CylinderGeometry(0.16, 0.2, 2.1, 10), -1.9, -0.5, z, { rz: Math.PI / 2 });
    });
    lamp(0.3, 0.3, 0.3, 11.5, 1.4, -1, tilt);
    lamp(0.3, 0.3, 0.3, -11.5, 1.4, -1, tilt);
  }
  return { root, turn, tilt, light, rotors, back: 0 };
}
