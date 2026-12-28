import * as THREE from 'three';
import { clamp } from '../core/Rng';
import { buildArm, buildForearm, dress, WRIST } from './Arms';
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
const lerp = THREE.MathUtils.lerp;

interface Pose {
  at: THREE.Vector3;
  turn: THREE.Quaternion;
}
/** How a knife lies in the fist, and how the fist is held. */
interface Hold {
  /** At rest: back of the hand up, thumb to the left. */
  idle: Pose;
  /** Turned over to look at the knife. */
  look: Pose;
  at: THREE.Vector3;
  lie: THREE.Quaternion;
  size: number;
}
const pose = (at: [number, number, number], turn: [number, number, number]): Pose => ({
  at: new THREE.Vector3(...at),
  turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, 'YXZ')),
});
const lie = (x: number, roll = 0) =>
  new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(1, 0, 0), x)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
const HOLDS: Hold[] = [
  // Ring on the index finger, the claw comes out on the right below the little finger and bends up
  {
    idle: pose([0.02, 0.02, -0.07], [0.75, 0.2, 1.72]),
    look: pose([0, 0.145, -0.05], [0.1, 0.8, -0.6]),
    at: new THREE.Vector3(0.004, -0.0135, -0.027),
    lie: lie(-1.95, Math.PI),
    size: 1.12,
  },
  {
    idle: pose([0.07, 0.015, -0.07], [0.8, -0.15, 1.32]),
    look: pose([0, 0.06, -0.05], [-0.1, 1, -0.2]),
    at: new THREE.Vector3(0.004, -0.046, -0.004),
    lie: lie(1.2),
    size: 1.08,
  },
  {
    idle: pose([0.07, 0.015, -0.07], [0.8, -0.15, 1.32]),
    look: pose([0, 0.08, -0.06], [-0.5, 0.7, -0.3]),
    at: new THREE.Vector3(0.004, -0.046, -0.004),
    lie: lie(1.2),
    size: 1.2,
  },
];
/** The free hand, seen from its back as well. It is a mirrored right hand. */
const FREE = pose([-0.18, 0.005, -0.07], [0.32, -0.38, -1.72]);
/** Seconds it takes to draw, and to look at. */
const DRAW = [1, 0.85, 1.25];
const LOOK = [4.6, 4.4, 5];
/** Elbows, far enough behind the player that the sleeve never ends in the picture. */
const ELBOW = new THREE.Vector3(0.26, -0.42, 0.55);
const ELBOW_FREE = new THREE.Vector3(-0.46, -0.42, 0.45);

/** Both hands with the knife: drawing, looking at it, cutting and stabbing. */
export class KnifeHand {
  public readonly root = new THREE.Group();
  /** Right hand with the knife, and its forearm. */
  private palm = new THREE.Group();
  private arm = new THREE.Group();
  /** The left hand, it throws and holds the injector. */
  readonly free = new THREE.Group();
  private freeArm = new THREE.Group();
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
  private m = new THREE.Matrix4();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(private ready: (o: THREE.Object3D) => void) {
    this.root.add(this.palm, this.arm, this.free, this.freeArm);
  }

  pick(kind: number, skin: number, outfit = 0): void {
    const key = `${kind}.${skin}.${outfit}`;
    if (key === this.key) return;
    dress(outfit);
    this.key = key;
    this.kind = kind in HOLDS ? kind : 0;
    for (const g of [this.palm, this.arm, this.free, this.freeArm]) {
      disposeModel(g);
      g.clear();
    }
    this.hub.clear();
    const h = HOLDS[this.kind];
    this.arm.add(buildForearm(0.8));
    this.freeArm.add(buildForearm(0.8));
    this.free.add(buildArm(1, null, undefined, undefined, 'rest'));
    const shut = buildArm(1, null, undefined, undefined, 'fist');
    const open = buildArm(1, null, undefined, undefined, 'open');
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
    this.palm.add(shut, this.hub);
    this.ready(this.root);
  }
  /** In the middle of a cut: the hand comes up from the sprint. */
  get busy(): boolean {
    return this.cutT < 0.42;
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

  /** `throwing` and `stim` run from 0 to 1, or are null. */
  update(dt: number, shown: boolean, throwing: number | null = null, stim: number | null = null): void {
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
    if (throwing !== null || stim !== null) this.lookT = 99;
    const h = HOLDS[this.kind];
    const r = this.palm.position;
    /** Turn of the hand on top of its pose, as the player sees it. */
    const e = this.e.set(0, 0, 0);
    r.set(0, 0, 0);
    /** 0 at rest, 1 turned over. */
    let over = 0;
    /** How far the free hand is out of the picture. */
    let away = 0;
    const { blade, bite } = this.knife;
    /** Turn around the finger, angle of blade and second handle, spread fingers. */
    let spin = 0;
    let fold = 0;
    let bend = 0;
    let open = 0;

    const d = seg(this.drawT, 0, DRAW[this.kind]);
    if (d < 1) {
      away = 1 - ease(seg(d, 0.25, 0.8));
      if (this.kind === 0) {
        // Comes up spinning, then turns over into the grip
        over = 1 - ease(seg(d, 0.45, 0.95));
        spin = (1 - out(seg(d, 0, 0.74))) * TURN * 2;
        open = 1 - ease(seg(d, 0.56, 0.78));
        r.y -= (1 - ease(seg(d, 0, 0.25))) * 0.1;
      } else if (this.kind === 1) {
        over = 1 - ease(seg(d, 0.5, 1));
        fold = (1 - snap(seg(d, 0.18, 0.56))) * Math.PI;
        open = hump(d, 0.05, 0.16, 0.36, 0.56) * 0.55;
        e.z -= hump(d, 0.1, 0.26, 0.32, 0.65) * 0.4;
        r.y -= (1 - ease(seg(d, 0, 0.25))) * 0.1;
      } else {
        over = 1 - ease(seg(d, 0.66, 1));
        const a = out(seg(d, 0.02, 0.66));
        const b = out(seg(d, 0.12, 0.78));
        fold = (1 - a) * Math.PI * 3;
        bend = -(1 - b) * Math.PI * 3;
        open = 1 - ease(seg(d, 0.56, 0.78));
        e.z += Math.sin(d * Math.PI * 3) * 0.3 * (1 - d);
        r.y -= (1 - ease(seg(d, 0, 0.2))) * 0.1;
      }
    }

    const l = this.lookT / LOOK[this.kind];
    if (l < 1) {
      // Turns over in front of the eyes, tilts in the light, and goes back
      over = hump(l, 0, 0.12, 0.88, 1);
      away = hump(l, 0, 0.14, 0.84, 1);
      const far = hump(l, 0.54, 0.66, 0.82, 0.92);
      e.y += far * 0.5 * Math.sin(seg(l, 0.54, 0.92) * Math.PI * 2);
      e.x += Math.sin(l * 17) * 0.05 * over;
      e.z += Math.sin(l * 11 + 1) * 0.06 * over + far * 0.15;
      r.z += far * 0.05;
      if (this.kind === 0) {
        spin = ease(seg(l, 0.09, 0.36)) * TURN * 4 + ease(seg(l, 0.84, 0.97)) * TURN;
        open = Math.max(hump(l, 0.06, 0.11, 0.32, 0.37), hump(l, 0.82, 0.86, 0.94, 0.98));
      } else if (this.kind === 1) {
        fold = (ease(seg(l, 0.3, 0.37)) - snap(seg(l, 0.41, 0.52))) * Math.PI;
        open = hump(l, 0.27, 0.31, 0.44, 0.5) * 0.55;
        e.z -= hump(l, 0.38, 0.42, 0.44, 0.52) * 0.45;
      } else {
        // Out, around and back twice, the second handle follows
        const go = (a: number) => ease(seg(l, a, a + 0.13)) - ease(seg(l, a + 0.15, a + 0.28));
        fold = go(0.08) * Math.PI * 1.02 + ease(seg(l, 0.36, 0.52)) * TURN + ease(seg(l, 0.82, 0.94)) * TURN;
        bend = -(go(0.11) * Math.PI + ease(seg(l, 0.39, 0.56)) * TURN + ease(seg(l, 0.84, 0.96)) * TURN);
        open = Math.max(hump(l, 0.06, 0.1, 0.5, 0.57), hump(l, 0.8, 0.84, 0.94, 0.98));
        e.z += Math.sin(seg(l, 0.07, 0.56) * Math.PI * 4) * 0.28;
      }
    }

    const c = this.cutT / (this.heavy ? 0.72 : 0.46);
    if (c < 1) {
      if (this.heavy) {
        const back = hump(c, 0, 0.24, 0.24, 0.36);
        const stab = hump(c, 0.24, 0.36, 0.5, 1);
        r.x += back * 0.04 - stab * 0.1;
        r.y += back * 0.06 + stab * 0.03;
        r.z += back * 0.08 - stab * 0.2;
        if (this.kind === 0) {
          // The claw strikes down from above and hooks in
          e.x += back * 0.5 - stab * 0.15;
          e.y += stab * 1.15 - back * 0.2;
          e.z += back * 0.25 + stab * 0.35;
          r.x += stab * 0.03;
        } else {
          // A straight blade turns its tip forwards
          e.y += back * -0.35 - stab * 1.05;
          e.x += back * 0.25;
          e.z += stab * -0.2;
        }
      } else {
        // Reach out to one side and pull through to the other
        const s = this.way;
        const wind = hump(c, 0, 0.16, 0.16, 0.34);
        const cut = hump(c, 0.14, 0.4, 0.5, 1);
        const arc = Math.sin(seg(c, 0.12, 0.6) * Math.PI);
        r.x += s > 0 ? wind * 0.05 - cut * 0.2 : -wind * 0.18 + cut * 0.04;
        r.y += arc * 0.06 - cut * 0.02 * s;
        r.z -= arc * 0.12;
        e.y += (cut * 0.75 - wind * 0.45) * s - (this.kind ? arc * 0.35 : 0);
        e.z += (cut * 0.4 - wind * 0.3) * s;
        e.x -= arc * 0.2;
      }
      away += hump(c, 0, 0.3, 0.55, 1) * 0.35;
    }

    this.palm.quaternion.slerpQuaternions(h.idle.turn, h.look.turn, over).premultiply(this.q.setFromEuler(e));
    r.x += lerp(h.idle.at.x, h.look.at.x, over);
    r.y += lerp(h.idle.at.y, h.look.at.y, over);
    r.z += lerp(h.idle.at.z, h.look.at.z, over);
    this.q.setFromAxisAngle(X, spin);
    this.hub.quaternion.copy(this.q).multiply(h.lie);
    if (blade) {
      blade.rotation.x = fold;
      // Folded, the point would stick out behind the handle of the flip knife
      if (this.kind === 1) blade.scale.setScalar(1 - 0.12 * Math.sin(Math.min(Math.PI, Math.abs(fold)) / 2));
    }
    if (bite) bite.rotation.x = bend;
    this.hand(open);
    this.follow(this.arm, this.palm, 1, ELBOW);

    this.free.position.copy(FREE.at);
    this.free.position.y -= away * 0.24;
    this.free.position.z += away * 0.06;
    this.free.quaternion.copy(FREE.turn);
    if (throwing !== null) {
      // Back over the shoulder, then forward
      const low = ease(seg(throwing, 0, 0.25)) * (1 - ease(seg(throwing, 0.72, 1)));
      const go = ease(seg(throwing, 0.32, 0.56));
      this.free.position.x += low * (0.02 + go * 0.08);
      this.free.position.y += low * (0.05 + Math.sin(go * Math.PI) * 0.06);
      this.free.position.z += low * (0.08 - go * 0.28);
      this.free.quaternion.premultiply(this.q.setFromAxisAngle(X, low * (0.7 - go * 1.3)));
    } else if (stim !== null) {
      // Over to the other forearm
      const low = ease(seg(stim, 0, 0.25)) * (1 - ease(seg(stim, 0.78, 1)));
      const stab = ease(seg(stim, 0.3, 0.42)) * (1 - ease(seg(stim, 0.66, 0.78)));
      this.free.position.x += low * (0.07 + stab * 0.06);
      this.free.position.y += low * (0.01 - stab * 0.045);
      this.free.position.z += low * 0.07;
    }
    this.free.scale.x = -1;
    this.follow(this.freeArm, this.free, -1, ELBOW_FREE);
  }

  /** Lays the forearm from the wrist to the elbow. */
  private follow(arm: THREE.Object3D, hand: THREE.Object3D, side: number, elbow: THREE.Vector3): void {
    arm.position
      .set(WRIST[0] * side, WRIST[1], WRIST[2])
      .applyQuaternion(hand.quaternion)
      .add(hand.position);
    this.m.lookAt(elbow, arm.position, UP);
    arm.quaternion.setFromRotationMatrix(this.m);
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
const UP = new THREE.Vector3(0, 1, 0);
