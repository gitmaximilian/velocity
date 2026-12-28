import * as THREE from 'three';
import { heat } from '../maps/Materials';
import type { Actor } from '../sim/Actor';

const MAX = 24;
const STAY = 2.2;

/** Thin health bars over zombies. One shows up when its zombie is hit and fades again soon after. */
export class Bars {
  private mesh: THREE.InstancedMesh;
  private info: THREE.InstancedBufferAttribute;
  private seen = new Map<string, { hp: number; shown: number; t: number }>();
  private m = new THREE.Matrix4();

  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    g.setAttribute('info', this.info);
    this.mesh = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uHeat: heat.uHeat },
        // Always faces the camera and keeps a readable size
        vertexShader: `attribute vec3 info; varying vec2 q; varying vec3 vInfo; varying float px;
void main(){
  q = uv; vInfo = info;
  vec4 p = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
  // Between a few pixels and a finger's width on the screen, however close the zombie stands
  float h = min(max(.035, -p.z * .0042), -p.z * .011);
  float w = min(info.z * max(1., h / .06), -p.z * .15);
  p.xy += position.xy * vec2(w, h);
  px = w / h;
  gl_Position = projectionMatrix * p;
}`,
        fragmentShader: `uniform float uHeat; varying vec2 q; varying vec3 vInfo; varying float px;
void main(){
  // Rounded ends
  vec2 c = vec2((q.x - .5) * px, q.y - .5);
  float d = length(vec2(max(abs(c.x) - px * .5 + .5, 0.), c.y)) - .5;
  float a = 1. - smoothstep(-fwidth(d), 0., d);
  float full = 1. - smoothstep(-fwidth(q.x), fwidth(q.x), q.x - vInfo.x);
  gl_FragColor = vec4(mix(vec3(.02, .03, .04), vec3(.93, .95, .96), full), a * vInfo.y * mix(.38, .78, full));
  if (uHeat > .5) gl_FragColor = vec4(mix(vec3(0.), vec3(2., 5., 5.), full), a * vInfo.y);
}`,
      }),
      MAX
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  update(dt: number, actors: Map<string, Actor>, cam: THREE.Camera): void {
    let n = 0;
    for (const a of actors.values()) {
      // The boss has a bar of its own on the screen
      if (!a.zombie || a.zombie === 'boss') continue;
      const k = Math.max(0, a.hp / a.maxHp);
      let s = this.seen.get(a.id);
      if (!s) this.seen.set(a.id, (s = { hp: k, shown: k, t: 0 }));
      if (k < s.hp - 0.001) s.t = STAY;
      s.hp = k;
      s.shown += (k - s.shown) * Math.min(1, dt * 14);
      if (s.t <= 0) continue;
      s.t -= dt;
      if (!a.alive || n >= MAX) continue;
      const far = Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
      if (far > 45) continue;
      // Out of the way when it stands nose to nose
      this.info.setXYZ(n, s.shown, Math.min(1, s.t / 0.5) * Math.min(1, Math.max(0, far - 0.7) / 0.8), 0.5 * a.size);
      this.mesh.setMatrixAt(n++, this.m.makeTranslation(a.x, a.y + (a.crawl ? 0.75 : 1.95 * a.size), a.z));
    }
    for (const id of this.seen.keys()) if (!actors.has(id)) this.seen.delete(id);
    this.mesh.count = n;
    if (!n) return;
    this.info.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear(): void {
    this.seen.clear();
    this.mesh.count = 0;
  }
}
