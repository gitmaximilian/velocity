import * as THREE from 'three';
import type { Actor } from '../sim/Actor';
import type { Fighter } from './Fighter';

export const PULSE = { range: 40, time: 4.5, cooldown: 14, speed: 60 };

const BODY = {
  vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
vN = transformedNormal; vV = -mvPosition.xyz; }`,
  fragmentShader: `uniform float k; varying vec3 vN; varying vec3 vV;
void main(){
  float f = clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.);
  vec3 c = mix(vec3(.85,.015,.03), vec3(1.,.05,.02), smoothstep(.1,.6,f));
  c = mix(c, vec3(1.,.34,.08), smoothstep(.7,1.,f));
  gl_FragColor = vec4(c * 1.15, k * .92); }`,
};

/** A short look through walls: a ring runs outwards, every enemy it passes glows like on a thermal camera. */
export class Pulse {
  private t = -1;
  private at = new THREE.Vector3();
  private body = new THREE.ShaderMaterial({
    ...BODY,
    uniforms: { k: { value: 0 } },
    // Stays in the opaque pass: after the world, before the gun in the hands
    blending: THREE.CustomBlending,
  });
  private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private lit = new Map<string, { f: Fighter; mesh: THREE.SkinnedMesh }>();

  constructor(scene: THREE.Scene) {
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.965, 1, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3a1c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.ring.visible = false;
    this.ring.frustumCulled = false;
    this.ring.renderOrder = 4;
    scene.add(this.ring);
  }
  start(x: number, y: number, z: number): void {
    this.t = 0;
    this.at.set(x, y, z);
  }
  /** `foes` are the living enemies, `get` finds the body that belongs to one. */
  update(dt: number, foes: Actor[], get: (id: string) => Fighter | undefined): void {
    if (this.t < 0) return;
    this.t += dt;
    const r = this.t * PULSE.speed;
    this.ring.visible = r < PULSE.range;
    this.ring.position.set(this.at.x, this.at.y + 0.15, this.at.z);
    this.ring.scale.setScalar(Math.max(0.01, r));
    this.ring.material.opacity = 0.8 * (1 - r / PULSE.range);
    this.body.uniforms.k.value = Math.min(1, (PULSE.time - this.t) / 0.7);
    const now = new Set<string>();
    if (this.t < PULSE.time)
      for (const a of foes) {
        const d = Math.hypot(a.x - this.at.x, a.y - this.at.y, a.z - this.at.z);
        const f = get(a.id);
        if (!f || d > PULSE.range || d > r) continue;
        now.add(a.id);
        if (this.lit.get(a.id)?.f === f) continue;
        this.off(a.id);
        const mesh = this.wrap(f);
        this.lit.set(a.id, { f, mesh });
      }
    for (const id of [...this.lit.keys()]) if (!now.has(id)) this.off(id);
    if (this.t >= PULSE.time) this.t = -1;
  }
  wrap(f: Fighter): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(f.mesh.geometry, this.body);
    mesh.bind(f.mesh.skeleton, f.mesh.bindMatrix);
    mesh.boundingSphere = f.mesh.boundingSphere;
    mesh.frustumCulled = false;
    mesh.renderOrder = 8;
    // In front of the world, behind the gun
    mesh.onBeforeRender = (q) => q.getContext().depthRange(0.06, 0.1);
    mesh.onAfterRender = (q) => q.getContext().depthRange(0, 1);
    f.mesh.add(mesh);
    return mesh;
  }
  private off(id: string): void {
    this.lit.get(id)?.mesh.removeFromParent();
    this.lit.delete(id);
  }
  clear(): void {
    for (const id of [...this.lit.keys()]) this.off(id);
    this.ring.visible = false;
    this.t = -1;
  }
}
