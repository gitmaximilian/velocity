import * as THREE from 'three';
import { clamp } from '../core/Rng';
import { buildArm } from './Arms';
import { buildKnife, type Knife } from './Knife';
import { disposeModel } from './WeaponModel';

const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const ease = (t: number) => t * t * (3 - 2 * t);
/** Quick start, long way out. */
const out = (t: number) => 1 - Math.pow(1 - t, 2.1);
/** Up at a, down again at b. */
const hump = (t: number, a: number, a1: number, b: number, b1: number) => ease(seg(t, a, a1)) * (1 - ease(seg(t, b, b1)));
/** Snaps into place and swings a little past it. */
const snap = (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(t * 11) * (1 - t));
const TURN = Math.PI * 2;

/** How a knife lies in the fist, and how the fist is held. */
interface Hold {
  hand: THREE.Vector3;
  turn: THREE.Euler;
  at: THREE.Vector3;
  lie: THREE.Quaternion;
  size: number;
}
const lie = (x: number, roll = 0) =>
  new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(1, 0, 0), x)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
export const HOLDS: Hold[] = [
  // Ring on the index finger, the claw comes out below the little finger
  {
    hand: new THREE.Vector3(0.085, 0.05, -0.045),
    turn: new THREE.Euler(0.95, 0.4, -1.7, 'YXZ'),
    at: new THREE.Vector3(0.004, -0.0135, -0.027),
    lie: lie(-2.12, Math.PI),
    size: 1.05,
  },
  {
    hand: new THREE.Vector3(0.035, 0.045, -0.03),
    turn: new THREE.Euler(-0.66, 0.94, 0.16, 'YXZ'),
    at: new THREE.Vector3(0.004, -0.046, -0.004),
    lie: lie(1.2),
    size: 1.08,
  },
  {
    hand: new THREE.Vector3(0.035, 0.045, -0.03),
    turn: new THREE.Euler(-0.66, 0.94, 0.16, 'YXZ'),
    at: new THREE.Vector3(0.004, -0.046, -0.004),
    lie: lie(1.2),
    size: 1.16,
  },
];
/** Seconds it takes to draw, and to look at. */
const DRAW = [1, 0.85, 1.25];
const LOOK = [4.6, 4.4, 5];
/** Far enough behind the player that the sleeve never ends in the picture. */
const ARM = new THREE.Vector3(0.2, -0.46, 0.6);

/** The right hand with the knife: drawing, looking at it, cutting and stabbing. */
export class KnifeHand {
  public readonly root = new THREE.Group();
  private key = '';
  private kind = 0;
  private knife: Knife | null = null;
  /** Turns the knife around the finger. */
  private hub = new THREE.Group();
  private fingers: { mesh: THREE.BufferAttribute; shut: Float32Array; open: Float32Array }[] = [];
  private spread = -1;
  private drawT = 9;
  private lookT = 99;
  private cutT = 9;
  private heavy = false;
  /** Cuts go left and right in turn. */
  private way = 1;
  private was = false;
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(private ready: (o: THREE.Object3D) => void) {}

  pick(kind: number, skin: number): void {
    const key = `${kind}.${skin}`;
    if (key === this.key) return;
    this.key = key;
    this.kind = kind in HOLDS ? kind : 0;
    disposeModel(this.root);
    this.root.clear();
    this.hub.clear();
    const h = HOLDS[this.kind];
    // The elbow stays where it is, however the fist is turned
    const reach = ARM.clone().sub(h.hand).applyQuaternion(this.q.setFromEuler(h.turn).invert());
    const shut = buildArm(1, reach, undefined, undefined, 'fist');
    const open = buildArm(1, reach, undefined, undefined, 'open');
    this.fingers = [];
    shut.children.forEach((c, i) => {
      const a = (c as THREE.Mesh).geometry.attributes;
      const b = (open.children[i] as THREE.Mesh).geometry.attributes;
      for (const k of ['position', 'normal'] as const)
        this.fingers.push({
          mesh: a[k] as THREE.BufferAttribute,
          shut: a[k].array.slice() as Float32Array,
          open: b[k].array.slice() as Float32Array,
        });
    });
    disposeModel(open);
    this.spread = -1;
    const k = (this.knife = buildKnife(this.kind, skin));
    k.group.position.copy(k.hub).negate();
    this.hub.position.copy(h.at);
    this.hub.scale.setScalar(h.size);
    this.hub.add(k.group);
    this.root.add(shut, this.hub);
    this.ready(this.root);
  }
  look(): void {
    if (this.lookT >= LOOK[this.kind] && this.drawT > DRAW[this.kind] * 0.8) this.lookT = 0;
  }
  cut(heavy: boolean): void {
    this.heavy = heavy;
    this.cutT = 0;
    this.lookT = 99;
    this.drawT = 9;
    this.way = heavy ? 1 : -this.way;
  }

  update(dt: number, shown: boolean): void {
    if (shown && !this.was) {
      this.drawT = 0;
      this.way = -1;
    }
    this.was = shown;
    this.root.visible = shown;
    if (!shown || !this.knife) {
      this.lookT = 99;
      this.cutT = 9;
      return;
    }
    this.drawT += dt;
    this.lookT += dt;
    this.cutT += dt;
    const h = HOLDS[this.kind];
    const r = this.root.position.copy(h.hand);
    const e = this.e.copy(h.turn);
    const { blade, bite } = this.knife;
    /** Turn around the finger, angle of blade and second handle, spread fingers. */
    let spin = 0;
    let fold = 0;
    let bend = 0;
    let open = 0;

    const d = seg(this.drawT, 0, DRAW[this.kind]);
    if (d < 1) {
      if (this.kind === 0) {
        spin = (1 - out(seg(d, 0, 0.78))) * TURN * 2;
        open = 1 - ease(seg(d, 0.58, 0.8));
        e.x += hump(d, 0, 0.2, 0.55, 1) * 0.35;
        r.y += hump(d, 0, 0.25, 0.5, 1) * 0.03;
      } else if (this.kind === 1) {
        fold = (1 - snap(seg(d, 0.2, 0.62))) * Math.PI;
        open = hump(d, 0.05, 0.18, 0.4, 0.62) * 0.55;
        e.z -= hump(d, 0.12, 0.28, 0.34, 0.75) * 0.5;
        e.x += hump(d, 0.1, 0.28, 0.4, 0.9) * 0.25;
      } else {
        const a = out(seg(d, 0.04, 0.72));
        const b = out(seg(d, 0.16, 0.86));
        fold = (1 - a) * Math.PI * 3;
        bend = -(1 - b) * Math.PI * 3;
        open = 1 - ease(seg(d, 0.6, 0.84));
        e.z += Math.sin(d * Math.PI * 3) * 0.4 * (1 - d);
        e.x += Math.sin(d * Math.PI * 2) * 0.3 * (1 - d);
      }
    }

    const l = this.lookT / LOOK[this.kind];
    if (l < 1) {
      // Up to the eyes, one side, then the other one
      const up = hump(l, 0, 0.1, 0.88, 1);
      const far = hump(l, 0.54, 0.66, 0.84, 0.95);
      r.x -= up * 0.055;
      r.y += up * 0.045;
      r.z -= up * 0.02;
      // The claw shows its other side, the straight blades catch the light close to the eyes
      const claw = this.kind === 0;
      e.y += up * 0.25 - far * (claw ? 1.35 : 0.5);
      e.x += up * 0.1 + Math.sin(l * 17) * 0.05 * up;
      e.z += far * (claw ? 0.5 : 0.3 + Math.sin(seg(l, 0.6, 0.86) * Math.PI * 2) * 0.35) + Math.sin(l * 11 + 1) * 0.06 * up;
      r.x += far * (claw ? 0.06 : -0.01);
      r.z += far * (claw ? 0 : 0.07);
      if (this.kind === 0) {
        spin = ease(seg(l, 0.07, 0.34)) * TURN * 4 + ease(seg(l, 0.84, 0.97)) * TURN;
        open = Math.max(hump(l, 0.05, 0.09, 0.3, 0.35), hump(l, 0.82, 0.86, 0.94, 0.98));
      } else if (this.kind === 1) {
        fold = (ease(seg(l, 0.3, 0.37)) - snap(seg(l, 0.41, 0.52))) * Math.PI;
        open = hump(l, 0.27, 0.31, 0.44, 0.5) * 0.55;
        e.z -= hump(l, 0.38, 0.42, 0.44, 0.52) * 0.45;
      } else {
        // Out, around and back twice, the second handle follows
        const go = (a: number) => ease(seg(l, a, a + 0.13)) - ease(seg(l, a + 0.15, a + 0.28));
        fold = (go(0.06) + go(0.8) * 0) * Math.PI * 1.02 + ease(seg(l, 0.34, 0.5)) * TURN + ease(seg(l, 0.84, 0.96)) * TURN;
        bend = -(go(0.09) * Math.PI + ease(seg(l, 0.37, 0.54)) * TURN + ease(seg(l, 0.86, 0.98)) * TURN);
        open = Math.max(hump(l, 0.04, 0.08, 0.48, 0.55), hump(l, 0.82, 0.86, 0.95, 0.99));
        e.z += Math.sin(seg(l, 0.05, 0.54) * Math.PI * 4) * 0.28;
      }
    }

    const c = this.cutT / (this.heavy ? 0.72 : 0.46);
    if (c < 1) {
      if (this.heavy) {
        const back = hump(c, 0, 0.24, 0.24, 0.36);
        const stab = hump(c, 0.24, 0.36, 0.5, 1);
        r.x += back * 0.03 - stab * 0.085;
        r.y += back * 0.035 + stab * 0.045;
        r.z += back * 0.09 - stab * 0.24;
        e.x += back * 0.45 - stab * 0.35;
        // The claw hooks inwards, a straight blade goes tip first
        e.y += back * -0.25 + stab * (this.kind ? -0.14 : 0.35);
        e.z += stab * (this.kind ? -0.1 : 0.3);
      } else {
        // Reach out to one side and pull through to the other
        const s = this.way;
        const wind = hump(c, 0, 0.16, 0.16, 0.34);
        const cut = hump(c, 0.14, 0.4, 0.5, 1);
        const arc = Math.sin(seg(c, 0.12, 0.6) * Math.PI);
        r.x += s > 0 ? wind * 0.06 - cut * 0.21 : -wind * 0.17 - cut * -0.05;
        r.y += arc * 0.045 - cut * 0.02 * s;
        r.z -= arc * 0.13;
        e.y += (cut * 0.7 - wind * 0.5) * s;
        e.z += (cut * 0.7 - wind * 0.35) * s;
        e.x -= arc * 0.35;
      }
    }

    this.root.quaternion.setFromEuler(e);
    this.q.setFromAxisAngle(X, spin);
    this.hub.quaternion.copy(this.q).multiply(h.lie);
    if (blade) blade.rotation.x = fold;
    if (bite) bite.rotation.x = bend;
    this.hand(open);
  }

  /** Opens the three lower fingers, 0 is a fist. */
  private hand(k: number): void {
    if (Math.abs(k - this.spread) < 0.004) return;
    this.spread = k;
    for (const { mesh, shut, open } of this.fingers) {
      const to = mesh.array;
      for (let i = 0; i < to.length; i++) to[i] = shut[i] + (open[i] - shut[i]) * k;
      mesh.needsUpdate = true;
    }
  }
}
const X = new THREE.Vector3(1, 0, 0);
