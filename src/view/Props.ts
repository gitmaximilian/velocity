import * as THREE from 'three';
import type { Course } from '../modes/course';
import type { Match } from '../sim/Match';
import type { PowerupKind } from '../sim/events';
import { Baker, bevelBox } from '../maps/Baker';
import { buildFuse, buildStations } from './Stations';

const POWER_COLOR: Record<PowerupKind, number> = {
  max_ammo: 0x3fd07a,
  nuke: 0xf01f45,
  double: 0xffc21a,
  instakill: 0xf5f7f8,
  forge: 0xffffff,
  repair: 0x4f9bff,
};

/** Loose things of a match: grenades, drops, zones, rings, beacons. */
export class Props {
  private group = new THREE.Group();
  private nades: THREE.Mesh[] = [];
  private spit: THREE.Mesh[] = [];
  private powers = new Map<number, THREE.Group>();
  private zones: { ring: THREE.Mesh; wall: THREE.Mesh }[] = [];
  private beam: THREE.Mesh;
  private rings: THREE.Mesh[] = [];
  private targets: THREE.Group[] = [];
  private ringGeo = new THREE.TorusGeometry(1.5, 0.075, 10, 48);
  private wallGeo = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0);
  private powerGeo = new THREE.OctahedronGeometry(0.34);
  private haloGeo = new THREE.TorusGeometry(0.55, 0.03, 8, 40);
  private stations: THREE.Group | null = null;
  private fuse: THREE.Group | null = null;
  private time = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x39434c,
      roughness: 0.45,
      metalness: 0.4,
      emissive: 0xffc21a,
      emissiveIntensity: 0.25,
    });
    const goo = new THREE.MeshStandardMaterial({ color: 0xa8d83a, emissive: 0x8cd020, emissiveIntensity: 1.6, roughness: 0.2 });
    for (let i = 0; i < 10; i++) {
      const n = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.05, 4, 10), mat);
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), goo);
      n.castShadow = true;
      n.visible = s.visible = false;
      this.nades.push(n);
      this.spit.push(s);
      this.group.add(n, s);
    }
    this.beam = new THREE.Mesh(this.wallGeo, glow(0xffc21a, 0.5));
    this.beam.visible = false;
    this.group.add(this.beam);
  }
  load(m: Match): void {
    this.clear();
    if (m.cfg.mode === 'zombies') {
      this.stations = buildStations(m.world.def);
      this.fuse = buildFuse();
      this.group.add(this.stations, this.fuse);
    }
    if (m.cfg.mode === 'domination') {
      for (const z of m.world.def.zones) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(z.r - 0.16, z.r, 64).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: 0xf5f7f8, transparent: true, opacity: 0.9, depthWrite: false })
        );
        ring.position.set(z.x, z.y + 0.05, z.z);
        const wall = new THREE.Mesh(this.wallGeo, glow(0xf5f7f8, 0.3));
        wall.scale.set(z.r, 1.5, z.r);
        wall.position.set(z.x, z.y + 0.02, z.z);
        this.group.add(ring, wall);
        this.zones.push({ ring, wall });
      }
    }
  }
  course(c: Course): void {
    for (const o of [...this.rings, ...this.targets]) this.group.remove(o);
    this.rings = c.rings.map((p, i) => {
      const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.position.set(p[0], p[1], p[2]);
      const n = c.rings[Math.min(i + 1, c.rings.length - 1)];
      const b = c.rings[Math.max(0, i - 1)];
      m.lookAt(p[0] + (n[0] - b[0]), p[1], p[2] + (n[2] - b[2]));
      this.group.add(m);
      return m;
    });
    this.targets = c.targets.map((t) => {
      const b = new Baker();
      b.geo({ c: 0xf5f7f8, r: 0.5 }, new THREE.CylinderGeometry(0.42, 0.42, 0.06, 28), 0, 0, 0, { rx: Math.PI / 2 });
      b.geo({ c: 0xff4b1f, glow: 0.7 }, new THREE.CylinderGeometry(0.28, 0.28, 0.075, 28), 0, 0, 0, { rx: Math.PI / 2 });
      b.geo({ c: 0xf5f7f8, r: 0.5 }, new THREE.CylinderGeometry(0.13, 0.13, 0.09, 20), 0, 0, 0, { rx: Math.PI / 2 });
      b.geo({ c: 0x2b333b, r: 0.6 }, bevelBox(0.05, 1.1, 0.05, 0.01), 0, -0.9, 0);
      const g = new THREE.Group();
      b.flush(g, false, () => new THREE.MeshBasicMaterial());
      g.position.set(t.p[0], t.p[1], t.p[2]);
      this.group.add(g);
      return g;
    });
  }

  update(
    dt: number,
    m: Match,
    cam: THREE.Camera,
    colors: { ally: number; foe: number },
    team: number,
    beacon: { p: [number, number, number]; r: number } | null,
    course: Course | null
  ): void {
    this.time += dt;
    const t = this.time;
    let n = 0;
    let s = 0;
    for (const p of m.projectiles) {
      const o = p.kind === 'spit' ? this.spit[s++] : this.nades[n++];
      if (!o) continue;
      o.visible = true;
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(t * 9, t * 6, 0);
    }
    for (; n < this.nades.length; n++) this.nades[n].visible = false;
    for (; s < this.spit.length; s++) this.spit[s].visible = false;

    const live = new Set(m.powers.map((p) => p.id));
    for (const [id, g] of this.powers)
      if (!live.has(id)) {
        this.group.remove(g);
        this.powers.delete(id);
      }
    for (const p of m.powers) {
      let g = this.powers.get(p.id);
      if (!g) {
        g = this.power(POWER_COLOR[p.kind]);
        this.powers.set(p.id, g);
        this.group.add(g);
      }
      g.position.set(p.p[0], p.p[1] + Math.sin(t * 2.4) * 0.08, p.p[2]);
      g.rotation.y = t * 1.6;
      g.visible = p.age < 22 || Math.sin(p.age * 14) > 0;
    }
    this.zones.forEach((z, i) => {
      const st = m.state.zones?.[i];
      if (!st) return;
      const c = st.owner < 0 ? 0xf5f7f8 : st.owner === team ? colors.ally : colors.foe;
      (z.ring.material as THREE.MeshBasicMaterial).color.setHex(c);
      const u = (z.wall.material as THREE.ShaderMaterial).uniforms;
      u.c.value.setHex(c);
      u.a.value = st.contested ? 0.35 + Math.sin(t * 9) * 0.25 : 0.32;
    });
    if (this.fuse) {
      const q = m.state.quest;
      this.fuse.visible = q?.key === 'fuse' && !!q.at;
      if (q?.at) this.fuse.position.set(...q.at);
    }
    this.beam.visible = !!beacon;
    if (beacon) {
      this.beam.position.set(...beacon.p);
      this.beam.scale.set(beacon.r, 12, beacon.r);
      (this.beam.material as THREE.ShaderMaterial).uniforms.a.value = 0.42 + Math.sin(t * 3) * 0.12;
    }
    if (course) {
      this.rings.forEach((r, i) => {
        const k = i - course.next;
        r.visible = k >= 0 && k < 3;
        const mat = r.material as THREE.MeshBasicMaterial;
        mat.color.setHex(k === 0 ? 0xff4b1f : 0xf5f7f8).multiplyScalar(k === 0 ? 2.2 : 0.9);
        mat.opacity = k === 0 ? 1 : 0.4;
        r.scale.setScalar(k === 0 ? 1 + Math.sin(t * 5) * 0.035 : 1);
      });
      this.targets.forEach((g, i) => {
        g.visible = !course.targets[i].hit;
        g.rotation.y = Math.atan2(cam.position.x - g.position.x, cam.position.z - g.position.z);
      });
    }
  }
  private power(color: number): THREE.Group {
    const g = new THREE.Group();
    const c = new THREE.Color(color);
    const core = new THREE.Mesh(
      this.powerGeo,
      new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.5, roughness: 0.25 })
    );
    const halo = new THREE.Mesh(this.haloGeo, new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.8) }));
    halo.rotation.x = Math.PI / 2;
    const beam = new THREE.Mesh(this.wallGeo, glow(color, 0.35));
    beam.scale.set(0.5, 5, 0.5);
    beam.position.y = -0.8;
    g.add(core, halo, beam);
    return g;
  }
  /** Things that only turn up later, to be drawn once before the match. */
  samples(): THREE.Object3D[] {
    return [this.power(0xffffff)];
  }
  clear(): void {
    for (const g of [this.stations, this.fuse]) {
      if (!g) continue;
      this.group.remove(g);
      g.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    this.stations = this.fuse = null;
    for (const o of [...this.rings, ...this.targets, ...this.powers.values(), ...this.zones.flatMap((z) => [z.ring, z.wall])])
      this.group.remove(o);
    this.rings = [];
    this.targets = [];
    this.zones = [];
    this.powers.clear();
    this.beam.visible = false;
  }
}

function glow(color: number, alpha: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, a: { value: alpha } },
    vertexShader: 'varying float h; void main(){ h = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'varying float h; uniform vec3 c; uniform float a; void main(){ float k = 1. - h; gl_FragColor = vec4(c * k * k * a, 1.); }',
  });
}
