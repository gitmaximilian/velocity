import * as THREE from 'three';
import type { TimeOfDay } from '../core/types';
import { accentOf } from '../maps/accents';
import { Baker, FLARE, type Fill, type GeoSink } from '../maps/Baker';
import { chevron } from '../maps/Dress';
import type { GateDef, MapDefinition, MoverDef } from '../maps/MapTypes';
import { glassMaterial, surfaceMaterial, surfaceTint, worldUniforms } from '../maps/Materials';
import { cardMaterial } from '../maps/UrbanKit';
import { MAX_PLANKS, type BreakKind, type World } from '../maps/World';
import { buildBackdrop } from './Backdrop';
import { lampGlow, townLight } from './LampGlow';
import { moon } from './people/dress';
import { LIGHT, Sky, type LightPreset } from './Sky';

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** The station has no sky: by day everything is lit, in the evening half of it, at night only the lamps. */
const INDOOR = {
  day: { env: 0.62, hemi: 0.86, sky: 0xf8f5f0, ground: 0xe6e4e0, fog: 0xa6adac, lamps: 16 },
  dusk: { env: 0.44, hemi: 0.56, sky: 0xffcf9c, ground: 0xd9b394, fog: 0x8a6c50, lamps: 26 },
  night: { env: 0.15, hemi: 0.22, sky: 0xa8bcc8, ground: 0x5a625f, fog: 0x14302a, lamps: 34 },
};

/** Draws a World: merged map geometry, sky, sun, weather and everything that moves or breaks. */
export class MapView {
  public readonly group = new THREE.Group();
  public readonly sun = new THREE.DirectionalLight(0xffffff, 3);
  public preset: LightPreset = LIGHT.day;
  public weather: 'rain' | 'snow' | null = null;
  private hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 0.6);
  private sky: Sky;
  private sunDir = new THREE.Vector3(0.4, 0.8, 0.3);
  private pieces: Partial<Record<BreakKind, { mesh: THREE.InstancedMesh; index: Map<number, number> }>> = {};
  private movers: THREE.Group[] = [];
  private gates = new Map<string, { o: THREE.Object3D; open: number }>();
  private boards: { o: THREE.Object3D; home: THREE.Vector3; turn: number; k: number; on: boolean }[][] = [];
  private last = 0;
  private time: TimeOfDay = 'day';
  private pads: THREE.Mesh[] = [];
  private lamps: THREE.PointLight[] = [];
  /** Strength of a street lamp. A strip hangs low in a passage and needs less. */
  private power: number[] = [];
  private glow: THREE.Mesh | null = null;
  /** The usual fog of this light, and how far the thirteenth hour has come. */
  private haze = new THREE.Color();
  private red = 0;
  private fall: THREE.LineSegments | THREE.Points | null = null;
  private world!: World;
  public shadowSpan = 34;

  constructor(
    private scene: THREE.Scene,
    renderer: THREE.WebGLRenderer
  ) {
    this.sky = new Sky(renderer);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0001;
    this.sun.shadow.normalBias = 0.035;
    this.setShadow(2048, 34);
    scene.add(this.group, this.sky.mesh, this.sun, this.sun.target, this.hemi, this.sky.probe);
  }

  /** Direction to the sun, seen from above. */
  get sunYaw(): number {
    return Math.atan2(this.sunDir.x, this.sunDir.z);
  }
  setShadow(size: number, span: number): void {
    this.sun.castShadow = size > 0;
    this.shadowSpan = span;
    const s = this.sun.shadow;
    if (size > 0) s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null;
    const c = s.camera;
    c.left = c.bottom = -span;
    c.right = c.top = span;
    c.near = 1;
    c.far = 170;
    c.updateProjectionMatrix();
  }

  load(def: MapDefinition, world: World, time: TimeOfDay, hiRes: boolean): void {
    this.clear();
    this.world = world;
    const baker = new Baker();
    world.load(def, baker);
    drawPads(def, baker);
    baker.flush(this.group, hiRes, cardMaterial);
    for (const o of buildBackdrop(def)) this.group.add(o);
    for (const p of def.jumpPads) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(p.radius * 0.55, p.radius * 0.7, 40),
        new THREE.MeshBasicMaterial({ color: 0xff4b1f, transparent: true, side: THREE.DoubleSide, depthWrite: false })
      );
      ring.material.userData.own = true;
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(p.x, p.y + 0.18, p.z);
      this.pads.push(ring);
      this.group.add(ring);
    }
    this.buildPieces(world);
    for (const m of world.movers) {
      const g = build((b) => drawMover(b, m.def, accentOf(def.id).main));
      g.traverse((o) => (o.matrixAutoUpdate = true));
      this.movers.push(g);
      this.group.add(g);
    }
    for (const g of world.gates) {
      const o = build((b) => drawGate(b, g.def, accentOf(def.id).main));
      o.position.set(g.def.x, g.def.y, g.def.z);
      o.visible = !g.open;
      this.gates.set(g.def.id, { o, open: g.open ? 1 : 0 });
      this.group.add(o);
    }
    this.boards = world.barricades.map((b) => {
      const x = b.def.axis === 'x';
      const posts = build((k) => drawPosts(k, b.def.w));
      posts.position.set(b.def.x, b.def.y, b.def.z);
      posts.rotation.y = x ? 0 : Math.PI / 2;
      this.group.add(posts);
      return Array.from({ length: MAX_PLANKS }, (_, i) => {
        const o = build((k) => drawPlank(k, b.def.w, i));
        const home = new THREE.Vector3(b.def.x, b.def.y + 0.15 + i * 0.235, b.def.z);
        const turn = (i % 2 ? 1 : -1) * Math.min(0.03, 0.09 / b.def.w);
        o.position.copy(home);
        o.rotation.set(0, x ? 0 : Math.PI / 2, turn, 'YXZ');
        o.visible = i < b.planks;
        this.group.add(o);
        return { o, home, turn, k: 1, on: o.visible };
      });
    });
    // A few real lights near lamps after dark; the rest is glow
    for (const [x, y, z, k] of lampSpots(def)) {
      this.power.push(k);
      const l = new THREE.PointLight(def.indoor ? 0xfff0dc : 0xffc98a, 0, 22, 1.7);
      l.position.set(x, y, z);
      this.lamps.push(l);
      this.group.add(l);
    }
    this.glow = lampGlow(def, world.col);
    if (this.glow) this.group.add(this.glow);
    this.setTime(time);
  }

  setTime(time: TimeOfDay): void {
    const def = this.world.def;
    const p = { ...LIGHT[time], ...def.light?.[time] };
    this.time = time;
    this.preset = p;
    this.weather = def.weather?.[time] ?? null;
    const overcast = this.weather !== null && !(def.clearNight && p.night > 0);
    // Rain in the evening is slate, not beige: the warm light comes out of the windows
    if (overcast && p.night > 0) Object.assign(p, { hemiGround: 0x8f98a6, shadowTint: [0.92, 1, 1.09], lightTint: [1, 1, 0.99] });
    const inside = def.indoor ? INDOOR[time] : null;
    const s = def.sun ?? [26, 46, 22];
    this.sunDir.set(s[0], s[1] * p.low, s[2]).normalize();
    // Ground and walls throw the loud colour back, a little by day and more after dark
    const town = townLight(def.id);
    const back = def.indoor ? 0 : p.night >= 1 ? 0.36 : 0.07;
    const bounce = (hex: number) => {
      const c = new THREE.Color(hex);
      return c.lerp(town.clone().multiplyScalar(Math.max(c.r, c.g, c.b) * 1.2), back);
    };
    const haze = town
      .clone()
      .multiplyScalar(def.indoor ? 0 : p.night >= 1 ? (def.backdrop === 'alps' ? 0.07 : 0.13) : p.night > 0 ? 0.03 : 0);
    this.scene.environment = this.sky.apply(p, this.sunDir, overcast, !!def.indoor, haze, bounce(p.ground));
    this.sky.aurora = def.id === 'summit' && p.night >= 1 ? 0.55 : 0;
    this.scene.environmentIntensity = this.sky.probe.intensity = inside ? inside.env : p.env;
    this.sky.mesh.visible = !def.indoor;
    this.scene.background = def.indoor ? new THREE.Color(0x0c1116) : null;
    this.sun.color.setHex(p.sun);
    this.sun.intensity = def.indoor ? 0.001 : p.sunPower * (overcast ? 0.42 : 1);
    this.hemi.color.setHex(inside ? inside.sky : p.hemiSky);
    this.hemi.groundColor.copy(bounce(inside ? inside.ground : p.hemiGround));
    this.hemi.intensity = inside ? inside.hemi : p.hemi * (overcast ? 1.5 : 1);
    const fogColor = new THREE.Color(inside ? inside.fog : p.fog);
    if (overcast) fogColor.lerp(new THREE.Color(0x8b95a0).multiplyScalar(p.night >= 1 ? 0.2 : 0.6), 0.88);
    fogColor.add(haze.multiplyScalar(0.4));
    this.scene.fog = new THREE.Fog(
      fogColor,
      def.indoor ? 30 : p.fogNear * (overcast ? 0.55 : 1),
      def.indoor ? 130 : p.fogFar * (overcast ? 0.7 : 1)
    );
    this.haze.copy(fogColor);
    this.red = 0;
    this.shine(1);
    worldUniforms.uNight.value = p.night;
    moon.uMoon.value = p.night >= 1 ? 1 : 0;
    worldUniforms.uWet.value = this.weather === 'rain' ? 1 : 0;
    for (const [i, l] of this.lamps.entries()) {
      l.intensity = inside ? inside.lamps : p.night * this.power[i];
      // A dark lamp still costs time in every pixel, a hidden one does not
      l.visible = l.intensity > 0;
    }
    this.buildWeather();
    this.scene.updateMatrixWorld();
  }

  /** Takes light out of every lamp and window, 1 is as usual. */
  dim(k: number): void {
    const inside = this.world.def.indoor;
    worldUniforms.uNight.value = this.preset.night * k;
    this.shine(k);
    for (const [i, l] of this.lamps.entries())
      if (l.visible) l.intensity = (inside ? INDOOR[this.time].lamps : this.preset.night * this.power[i]) * k;
  }

  private shine(k: number): void {
    if (!this.glow) return;
    const p = this.preset.night * k;
    (this.glow.material as THREE.ShaderMaterial).uniforms.k.value = p * p;
    this.glow.visible = p > 0.05;
  }
  /** The thirteenth hour: the sky, the haze and the light of the moon turn to the colour of the map. 0 is as usual. */
  late(k: number): void {
    if (Math.abs(k - this.red) < 0.002) return;
    this.red = k;
    const main = new THREE.Color(accentOf(this.world.def.id).main);
    this.sky.tint(main, k);
    this.sun.color.setHex(this.preset.sun).lerp(main, k * 0.55);
    (this.scene.fog as THREE.Fog).color.copy(this.haze).lerp(main.multiplyScalar(0.3), k * 0.8);
  }

  private buildPieces(world: World): void {
    const mat = { glass: glassMaterial(), panel: surfaceMaterial('wood'), crate: surfaceMaterial('wood') };
    for (const kind of ['glass', 'panel', 'crate'] as const) {
      const list = world.breakables.filter((b) => b.kind === kind);
      if (!list.length) continue;
      const g = kind === 'crate' ? crateGeometry() : new THREE.BoxGeometry(1, 1, 1);
      if (!g.attributes.color) {
        const c = new THREE.Color(kind === 'panel' ? surfaceTint('wood') : 0xffffff);
        const col = Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat();
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      }
      const mesh = new THREE.InstancedMesh(g, mat[kind], list.length);
      const index = new Map<number, number>();
      const m = new THREE.Matrix4();
      list.forEach((b, i) => {
        const o = b.box;
        const gap = kind === 'glass' ? 0.02 : 0;
        m.makeScale(o.maxX - o.minX - gap, o.maxY - o.minY - gap, o.maxZ - o.minZ - gap);
        m.setPosition((o.minX + o.maxX) / 2, (o.minY + o.maxY) / 2, (o.minZ + o.maxZ) / 2);
        mesh.setMatrixAt(i, o.disabled ? ZERO : m);
        index.set(b.id, i);
      });
      mesh.castShadow = kind !== 'glass';
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      if (kind === 'glass') mesh.renderOrder = 2;
      this.pieces[kind] = { mesh, index };
      this.group.add(mesh);
    }
  }
  hidePiece(id: number): void {
    const p = this.pieces[this.world.breakables[id].kind];
    if (!p) return;
    p.mesh.setMatrixAt(p.index.get(id)!, ZERO);
    p.mesh.instanceMatrix.needsUpdate = true;
  }

  private buildWeather(): void {
    if (this.fall) {
      this.scene.remove(this.fall);
      this.fall.geometry.dispose();
      const m = this.fall.material as THREE.ShaderMaterial;
      m.uniforms.roof.value.dispose();
      m.dispose();
      this.fall = null;
    }
    if (!this.weather) return;
    const rain = this.weather === 'rain';
    const n = rain ? 2600 : 2200;
    const pos: number[] = [];
    const seed: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = [Math.random() * 40, Math.random() * 20, Math.random() * 40];
      for (let k = 0; k < (rain ? 2 : 1); k++) {
        pos.push(...p);
        seed.push(k);
      }
    }
    const g = new THREE.BufferGeometry();
    const roof = this.roofs();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('tail', new THREE.Float32BufferAttribute(seed, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        t: worldUniforms.uTime,
        eye: { value: new THREE.Vector3() },
        c: { value: new THREE.Color(rain ? 0xb4c6d6 : 0xffffff) },
        roof: { value: roof.map },
        area: { value: roof.area },
      },
      vertexShader: `attribute float tail; uniform float t; uniform vec3 eye; uniform sampler2D roof; uniform vec4 area; varying float a;
void main(){ vec3 p = position; float sp = ${rain ? '19.' : '1.7'};
p.y -= t * sp * (.85 + fract(p.x * 7.3) * .3); p.x += ${rain ? '0.' : 'sin(t * .7 + p.z) * .7'};
p = mod(p - eye, vec3(40., 20., 40.)) - vec3(20., 8., 20.) + eye;
float top = texture2D(roof, (p.xz - area.xy) / area.zw).r; p.y += tail * .5; p.x += tail * .04;
vec4 mv = viewMatrix * vec4(p, 1.); a = ${rain ? '.34 * (1. - tail * .7)' : '.8'} * smoothstep(20., 6., -mv.z); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(46. / -mv.z, 1.5, 9.); a *= smoothstep(.8, 2.4, -mv.z);
if (p.y < top) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying float a; uniform vec3 c; void main(){ ${rain ? '' : 'if (length(gl_PointCoord - .5) > .5) discard;'} gl_FragColor = vec4(c, a); }`,
    });
    this.fall = rain ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat);
    this.fall.frustumCulled = false;
    this.fall.renderOrder = 5;
    this.scene.add(this.fall);
  }

  /** Height of the topmost thing in every half metre: nothing falls below it, so it stays dry indoors. */
  private roofs(): { map: THREE.DataTexture; area: THREE.Vector4 } {
    const { bounds: b } = this.world.def;
    const CELL = 0.5;
    const nx = Math.ceil((b.maxX - b.minX) / CELL);
    const nz = Math.ceil((b.maxZ - b.minZ) / CELL);
    const data = new Float32Array(nx * nz);
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++) {
        const hit = this.world.col.raycast(b.minX + (i + 0.5) * CELL, 40, b.minZ + (k + 0.5) * CELL, 0, -1, 0, 60);
        data[k * nx + i] = hit ? 40 - hit.t : -20;
      }
    const map = new THREE.DataTexture(data, nx, nz, THREE.RedFormat, THREE.FloatType);
    map.needsUpdate = true;
    return { map, area: new THREE.Vector4(b.minX, b.minZ, nx * CELL, nz * CELL) };
  }

  private snap = new THREE.Vector3();
  update(t: number, eye: THREE.Vector3): void {
    worldUniforms.uTime.value = t;
    this.sky.mesh.material.uniforms.time.value = t;
    this.sky.mesh.position.copy(eye);
    // Shadow window follows the player in whole texels, otherwise edges crawl
    const texel = (this.shadowSpan * 2) / this.sun.shadow.mapSize.x;
    const cam = this.sun.shadow.camera;
    this.snap.copy(eye).applyQuaternion(cam.quaternion.clone().invert());
    this.snap.x = Math.round(this.snap.x / texel) * texel;
    this.snap.y = Math.round(this.snap.y / texel) * texel;
    this.snap.applyQuaternion(cam.quaternion);
    this.sun.target.position.copy(this.snap);
    this.sun.position.copy(this.snap).addScaledVector(this.sunDir, 80);
    this.world.movers.forEach((m, i) => this.movers[i].position.set(m.x, m.y, m.z));
    const dt = Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    this.world.barricades.forEach((b, i) =>
      this.boards[i].forEach((p, k) => {
        const on = k < b.planks;
        if (on !== p.on) {
          p.on = p.o.visible = on;
          p.k = 0;
        }
        if (!on || p.k >= 1) return;
        // Flies in turning, and sits with a knock
        p.k = Math.min(1, p.k + dt * 4.5);
        const far = (1 - p.k) ** 2;
        const x = b.def.axis === 'x';
        p.o.position.set(p.home.x + (x ? 0 : far * 0.9), p.home.y + far * 0.7, p.home.z + (x ? far * 0.9 : 0));
        p.o.rotation.z = p.turn + far * 0.7 * (k % 2 ? 1 : -1);
      })
    );
    for (const g of this.world.gates) {
      const o = this.gates.get(g.def.id)!;
      if (g.open === o.open >= 1) continue;
      // Sinks into the ground instead of vanishing, but comes back at once
      o.open = g.open ? Math.min(1, o.open + dt * 1.3) : 0;
      o.o.visible = o.open < 1;
      o.o.position.y = g.def.y - (g.def.h + 0.05) * o.open * o.open;
    }
    this.pads.forEach((p, i) => {
      const k = (t * 0.9 + i * 0.3) % 1;
      p.scale.setScalar(0.5 + k);
      (p.material as THREE.MeshBasicMaterial).opacity = 1 - k;
    });
    if (this.fall) (this.fall.material as THREE.ShaderMaterial).uniforms.eye.value.copy(eye);
  }

  clear(): void {
    this.glow = null;
    const drop = [...this.group.children];
    for (const c of drop) {
      this.group.remove(c);
      c.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material as THREE.MeshBasicMaterial;
          if (m.userData.own) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
    }
    this.pieces = {};
    this.movers = [];
    this.gates.clear();
    this.boards = [];
    this.pads = [];
    this.lamps = [];
    this.power = [];
  }
}

function crateGeometry(): THREE.BufferGeometry {
  const parts: [number, number, number, number, number, number][] = [[0, 0, 0, 0.92, 0.92, 0.92]];
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      // Posts run through, the bars end at them: overlapping ends would flicker
      parts.push([a * 0.45, b * 0.45, 0, 0.1, 0.1, 0.8], [a * 0.45, 0, b * 0.45, 0.1, 1, 0.1], [0, a * 0.45, b * 0.45, 0.8, 0.1, 0.1]);
    }
  const ply = new THREE.Color(surfaceTint('wood')).toArray();
  const frame = new THREE.Color(0xf5f7f8).toArray();
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  parts.forEach(([x, y, z, w, h, d], k) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(...(k ? frame : ply));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export function drawPads(def: MapDefinition, s: GeoSink): void {
  for (const p of def.jumpPads) {
    s.geo({ c: 0xf5f7f8, r: 0.5 }, new THREE.CylinderGeometry(p.radius, p.radius * 1.1, 0.16, 40), p.x, p.y + 0.08, p.z);
    s.geo(FLARE, new THREE.TorusGeometry(p.radius * 0.94, 0.06, 8, 40), p.x, p.y + 0.17, p.z, { rx: Math.PI / 2 });
    const yaw = Math.hypot(p.boostX, p.boostZ) > 0.1 ? Math.atan2(-p.boostZ, p.boostX) : 0;
    for (const k of [-1, 1]) {
      const g = chevron(p.radius * 0.8)
        .translate(k * p.radius * 0.28, 0, 0)
        .rotateX(-Math.PI / 2);
      s.geo(FLARE, g, p.x, p.y + 0.17, p.z, { ry: yaw, shadow: false });
    }
  }
}

/** A door that costs something: price on both sides, bands of the map in between. */
export function drawGate(b: GeoSink, d: GateDef, accent: number): void {
  const wide = d.w > d.d;
  // Leaves a hair of air to the walls beside it
  const W = (wide ? d.w : d.d) - 0.016;
  const D = (wide ? d.d : d.w) + 0.02;
  const mark: Fill = { c: accent, r: 0.5, night: 0.55 };
  const dark: Fill = { c: 0x232c36, r: 0.5 };
  b.at(0, 0, 0, wide ? 0 : Math.PI / 2, () => {
    b.box('arch_white', 0, d.h / 2, 0, W - 0.06, d.h - 0.06, D - 0.04, { bevel: 0.03 });
    for (const x of [-1, 1]) b.box(dark, x * (W / 2 - 0.08), d.h / 2, 0, 0.16, d.h, D + 0.02, { bevel: 0.02 });
    b.box(dark, 0, d.h - 0.09, 0, W, 0.18, D + 0.02, { bevel: 0.02 });
    b.box(dark, 0, 0.09, 0, W, 0.18, D + 0.02, { bevel: 0.02 });
    const mid = Math.min(d.h * 0.52, 1.55);
    const plate = Math.min(W * 0.5, 2.1);
    for (const s of [-1, 1])
      b.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
        // Arrows from both sides towards the price
        const n = Math.floor((W / 2 - plate / 2 - 0.35) / 0.42);
        for (let i = 0; i < n; i++)
          for (const x of [-1, 1]) {
            const g = chevron(0.62).rotateZ(x > 0 ? Math.PI : 0);
            b.geo(mark, g, x * (plate / 2 + 0.3 + i * 0.42), mid, D / 2 + 0.004);
          }
        b.box(dark, 0, mid, D / 2 + 0.005, plate, 0.78, 0.03, { bevel: 0.01 });
        b.box({ c: accent, glow: 0.9 }, 0, mid - 0.36, D / 2 + 0.024, plate, 0.04, 0.012);
        b.text({
          x: 0,
          y: mid + 0.02,
          z: D / 2 + 0.03,
          yaw: 0,
          text: String(d.cost),
          w: plate * 0.86,
          h: 0.56,
          color: '#ffffff',
          lit: true,
        });
      });
  });
}
/** What the boards are nailed to. Stays when they are gone, so the way in can be found again. */
export function drawPosts(b: GeoSink, w: number): void {
  for (const x of [-1, 1]) {
    b.box({ c: 0x232c36, r: 0.5 }, x * (w / 2 + 0.04), 0.66, 0, 0.12, 1.32, 0.16, { bevel: 0.015 });
    b.box({ c: 0xffc21a, r: 0.5, glow: 0.25, night: 0.9 }, x * (w / 2 + 0.04), 1.34, 0, 0.12, 0.05, 0.16);
  }
}
export function drawPlank(b: GeoSink, w: number, i: number): void {
  b.box('wood', 0, 0, i % 2 ? 0.03 : -0.03, w + 0.2 - (i % 3) * 0.05, 0.19, 0.05, { bevel: 0.012 });
  for (const x of [-1, 1])
    for (const y of [-0.045, 0.045]) b.box({ c: 0x39434c, r: 0.35, m: 0.8 }, x * (w / 2 + 0.03), y, 0, 0.03, 0.03, 0.12);
}

export function drawMover(b: GeoSink, d: MoverDef, accent: number): void {
  const DARK: Fill = { c: 0x2c3239, r: 0.5, m: 0.5 };
  const WHITE: Fill = { c: 0xe9ebea, r: 0.35, m: 0.1 };
  const GLASS: Fill = { c: 0x16222c, r: 0.06, m: 0.5 };
  const LIT: Fill = { c: 0xffe9c0, glow: 0.7, night: 2 };
  if (d.kind === 'train') {
    const z = d.d > d.w;
    const L = z ? d.d : d.w;
    const W = z ? d.w : d.d;
    b.at(0, 0, 0, z ? 0 : Math.PI / 2, () => {
      b.box(WHITE, 0, d.h / 2 + 0.2, 0, W, d.h - 0.5, L, { bevel: 0.18 });
      b.box(DARK, 0, 0.24, 0, W - 0.3, 0.48, L - 0.6);
      const n = Math.round(L / 3);
      for (const s of [-1, 1]) {
        b.box({ c: accent, r: 0.5, night: 0.2 }, (s * W) / 2, 0.86, 0, 0.03, 0.5, L - 0.5);
        for (let i = 0; i < n; i++)
          b.box(i % 3 === 1 ? DARK : LIT, (s * W) / 2, d.h * 0.62, -L / 2 + ((i + 0.5) * L) / n, 0.04, d.h * 0.32, (L / n) * 0.74);
      }
      for (const s of [-1, 1]) {
        b.box(GLASS, 0, d.h * 0.62, (s * L) / 2, W * 0.78, d.h * 0.36, 0.04);
        for (const x of [-1, 1]) b.box({ c: 0xffffff, glow: 4 }, x * W * 0.34, 0.92, (s * L) / 2 + s * 0.01, 0.3, 0.14, 0.04);
      }
    });
  } else if (d.kind === 'gondola') {
    b.box('steel', 0, d.h - 0.08, 0, d.w, 0.16, d.d, { bevel: 0.03 });
    b.box(FLARE, 0, d.h - 0.35, 0, d.w - 0.3, 0.3, d.d - 0.3, { bevel: 0.05 });
    for (const x of [-1, 1]) {
      b.box(DARK, x * (d.w / 2 - 0.08), d.h + 1.2, 0, 0.1, 2.4, 0.1);
      for (const y of [0.55, 1.05]) b.box(DARK, 0, d.h + y, x * (d.d / 2 - 0.06), d.w, 0.05, 0.05);
    }
    b.box(DARK, 0, d.h + 2.4, 0, d.w, 0.14, 0.24);
    b.box(DARK, 0, d.h + 3.2, 0, 0.12, 1.6, 0.12);
    b.geo(DARK, new THREE.CylinderGeometry(0.26, 0.26, 0.16, 16), 0, d.h + 4, 0, { rz: Math.PI / 2 });
  } else if (d.kind === 'load') {
    b.box('corrugated', 0, d.h / 2, 0, d.w - 0.1, d.h - 0.1, d.d - 0.1, { tint: 0xff4b1f });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        b.box(DARK, x * (d.w / 2 - 0.08), d.h / 2, z * (d.d / 2 - 0.08), 0.16, d.h, 0.16);
        b.box(DARK, (x * d.w) / 4, d.h + 1.1, (z * d.d) / 4, 0.04, 2.3, 0.04, { rx: z * 0.35, rz: x * -0.4 });
      }
    b.box(DARK, 0, d.h + 7, 0, 0.08, 10, 0.08);
  } else {
    b.box('steel', 0, d.h / 2, 0, d.w, d.h, d.d, { bevel: 0.03 });
    for (const x of [-1, 1]) b.box(FLARE, x * (d.w / 2 - 0.05), d.h + 0.01, 0, 0.1, 0.03, d.d - 0.1);
  }
}
/** One loose part as a group of its own. */
function build(draw: (b: Baker) => void): THREE.Group {
  const g = new THREE.Group();
  const b = new Baker();
  draw(b);
  b.flush(g, false, cardMaterial);
  return g;
}

function lampSpots(def: MapDefinition): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const p of def.props ?? []) {
    if (p.kind === 'street_lamp') out.push([p.x + Math.sin(p.yaw) * 2.4, 7.2, p.z + Math.cos(p.yaw) * 2.4, 34]);
    if (p.kind === 'floodlight_tower') out.push([p.x + Math.sin(p.yaw) * 4, 7, p.z + Math.cos(p.yaw) * 4, 34]);
    if (p.kind === 'light_strip') out.push([p.x, p.y - 0.8, p.z, 17]);
    if (p.kind === 'chandelier') out.push([p.x, p.y - p.drop - 0.5, p.z, 34]);
    if (p.kind === 'lantern' && p.post) out.push([p.x, p.y + p.post + 0.9, p.z, 34]);
  }
  // Three are plenty: every light costs time in every pixel
  const n = Math.min(3, out.length);
  return Array.from({ length: n }, (_, i) => out[Math.floor(((i + 0.5) * out.length) / n)]);
}
