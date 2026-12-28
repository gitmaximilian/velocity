import { clamp } from '../core/Rng';
import type { Vec3 } from '../core/types';
import type { Bank } from './Bank';

export type Bus = 'sfx' | 'music' | 'ui' | 'ambience';
export interface Volumes {
  master: number;
  sfx: number;
  music: number;
  ui: number;
  ambience: number;
}

/** Who may push whom aside. Own sounds have voices of their own and never compete with these. */
export const PRIO = { detail: 0, far: 1, shot: 2, event: 3, step: 4, vital: 5 } as const;

export interface Cue {
  gain: number;
  /** Place in the world; without one the sound sits in the head. */
  at?: Vec3 | null;
  pool?: 'world' | 'self' | 'ui' | 'air';
  rate?: number;
  /** Part that goes into the room. */
  wet?: number;
  /** Metres up to which it keeps its full level. */
  ref?: number;
  /** Metres after which it is not played at all. */
  reach?: number;
  /** Metres over which the air takes the highs. */
  air?: number;
  /** Share of itself, 0 to 1, that a wall in between does not take away. */
  through?: number;
  prio?: number;
  delay?: number;
  /** Sound needs its time to get here. */
  travels?: boolean;
  /** Goes round for this many seconds. */
  hold?: number;
}

/** A reused gain, filter and send. Only the source and the panner are new for each sound. */
export interface Strip {
  gain: GainNode;
  air: BiquadFilterNode;
  wet: GainNode;
  pan: PannerNode | null;
  src: AudioBufferSourceNode | null;
  start: number;
  end: number;
  prio: number;
}
interface Pool {
  /** Voices at once. A few strips more exist, so a pushed out sound can fade while the new one starts. */
  limit: number;
  strips: Strip[];
  out: AudioNode;
}
const SPARE = 5;
const LIMITS = { world: 24, self: 14, ui: 8, air: 3 };
/** Voices with the fine head model before the simple one takes over. */
const FINE = 12;
const SOUND_SPEED = 343;
/** Seconds of muffled hearing after the strongest flash. */
const DEAF = 4.5;

export class Mixer {
  readonly bus = {} as Record<Bus, GainNode>;
  readonly ear: Vec3 = [0, 0, 0];
  /** 0 clear .. 1 behind walls */
  occlusion: (x: number, y: number, z: number) => number = () => 0;
  /** Sounds of others; gives way for a moment when we shoot. */
  readonly field: GainNode;
  private pools = {} as Record<keyof typeof LIMITS, Pool>;
  private master: GainNode;
  private mono: GainNode;
  /** Music and ambience, below everything that matters. */
  private bed: GainNode;
  private dull: BiquadFilterNode;
  private room: ConvolverNode;
  private roomGain: GainNode;
  private ring: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private deafUntil = 0;
  private face = [NaN, NaN];

  constructor(
    readonly c: AudioContext,
    private bank: Bank
  ) {
    const gain = (to: AudioNode, v = 1) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    // Safety at the very end: a limiter that rests in normal play, then a soft ceiling below full scale
    this.mono = gain(c.destination);
    const ceiling = c.createWaveShaper();
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / 2048 - 1) * 2;
      const a = Math.abs(x);
      curve[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.17 * Math.tanh((a - 0.8) / 0.17));
    }
    ceiling.curve = curve;
    ceiling.connect(this.mono);
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -4;
    limit.knee.value = 0;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.09;
    // The node lifts everything by 60 % of what it would take from a full signal, which is undone here.
    // Half the level, because the curve of the ceiling spans twice the full scale
    limit.connect(gain(ceiling, 0.5 * Math.pow(10, (-0.6 * 4 * (1 - 1 / 20)) / 20)));
    this.master = gain(limit);
    this.dull = c.createBiquadFilter();
    this.dull.type = 'lowpass';
    this.dull.frequency.value = 20000;
    this.dull.connect(this.master);
    this.bed = gain(this.dull, 2);
    this.bus.sfx = gain(this.dull);
    this.bus.music = gain(this.bed);
    this.bus.ambience = gain(this.bed);
    this.bus.ui = gain(this.master);
    this.field = gain(this.bus.sfx);
    this.room = c.createConvolver();
    this.roomGain = gain(this.bus.sfx);
    this.room.connect(this.roomGain);
    const pool = (out: AudioNode, limit: number): Pool => ({
      limit,
      out,
      strips: Array.from({ length: limit + SPARE }, () => {
        const g = c.createGain();
        const air = c.createBiquadFilter();
        air.type = 'lowpass';
        const wet = gain(this.room, 0);
        g.connect(air).connect(wet);
        return { gain: g, air, wet, pan: null, src: null, start: 0, end: 0, prio: 0 };
      }),
    });
    this.pools = {
      world: pool(this.field, LIMITS.world),
      self: pool(this.bus.sfx, LIMITS.self),
      ui: pool(this.bus.ui, LIMITS.ui),
      air: pool(this.bus.ambience, LIMITS.air),
    };
    for (const k of ['self', 'ui'] as const) for (const s of this.pools[k].strips) s.air.connect(this.pools[k].out);
  }

  volumes(v: Volumes, mono: boolean): void {
    const t = this.c.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.03);
    this.bus.sfx.gain.setTargetAtTime(v.sfx, t, 0.03);
    this.bus.music.gain.setTargetAtTime(v.music * 0.55, t, 0.03);
    this.bus.ui.gain.setTargetAtTime(v.ui, t, 0.03);
    this.bus.ambience.gain.setTargetAtTime(v.ambience, t, 0.03);
    this.mono.channelCount = mono ? 1 : 2;
    this.mono.channelCountMode = 'explicit';
  }
  place(indoor: boolean): void {
    this.room.buffer = this.bank.get(indoor ? 'room.in' : 'room.out');
    this.roomGain.gain.value = indoor ? 0.42 : 0.3;
  }
  listener(x: number, y: number, z: number, yaw: number, pitch: number): void {
    const l = this.c.listener;
    const { ear, face } = this;
    const moved = x !== ear[0] || y !== ear[1] || z !== ear[2];
    const turned = yaw !== face[0] || pitch !== face[1];
    if (!moved && !turned) return;
    ear[0] = x;
    ear[1] = y;
    ear[2] = z;
    face[0] = yaw;
    face[1] = pitch;
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);
    if (!l.positionX) {
      l.setPosition(x, y, z);
      l.setOrientation(-sy * cp, sp, -cy * cp, sy * sp, cp, cy * sp);
      return;
    }
    if (moved) {
      l.positionX.value = x;
      l.positionY.value = y;
      l.positionZ.value = z;
    }
    if (turned) {
      l.forwardX.value = -sy * cp;
      l.forwardY.value = sp;
      l.forwardZ.value = -cy * cp;
      l.upX.value = sy * sp;
      l.upY.value = cp;
      l.upZ.value = cy * sp;
    }
  }
  distance(at: Vec3): number {
    return Math.hypot(at[0] - this.ear[0], at[1] - this.ear[1], at[2] - this.ear[2]);
  }
  /** Voices sounding right now. */
  get active(): number {
    const now = this.c.currentTime;
    let n = 0;
    for (const k in this.pools) for (const s of this.pools[k as keyof typeof LIMITS].strips) if (s.end > now) n++;
    return n;
  }

  /** Returns null when the sound is too far away or everything playing matters more. */
  play(key: string, cue: Cue): Strip | null {
    const { c } = this;
    if (c.state !== 'running') return null;
    const at = cue.at ?? null;
    const dist = at ? this.distance(at) : 0;
    if (dist > (cue.reach ?? 70)) return null;
    const pool = this.pools[cue.pool ?? (at ? 'world' : 'self')];
    const prio = cue.prio ?? PRIO.event;
    const now = c.currentTime;
    const s = this.claim(pool, prio, now);
    if (!s) return null;

    const rate = cue.rate ?? 1;
    const src = c.createBufferSource();
    src.buffer = this.bank.get(key);
    src.playbackRate.value = rate;
    const start = now + (cue.delay ?? 0) + (cue.travels ? dist / SOUND_SPEED : 0);
    s.src = src;
    s.start = start;
    s.prio = prio;
    s.end = start + (cue.hold ?? src.buffer.duration / rate);

    const occ = at ? this.occlusion(at[0], at[1], at[2]) * (1 - (cue.through ?? 0)) : 0;
    const g = cue.gain * (1 - occ * 0.35);
    s.gain.gain.cancelScheduledValues(0);
    s.gain.gain.setValueAtTime(g, now);
    s.air.frequency.value = clamp(20000 * Math.exp(-dist / (cue.air ?? 55)) * (1 - occ * 0.93), 260, 20000);
    // The room carries further than the direct way
    s.wet.gain.value = at ? ((cue.wet ?? 0.4) * 5) / (5 + dist * 0.4) : (cue.wet ?? 0);
    if (s.pan) s.pan.disconnect();
    s.pan = null;
    if (at) {
      const p = c.createPanner();
      p.panningModel = this.count(pool, now) <= FINE ? 'HRTF' : 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = cue.ref ?? 5;
      p.rolloffFactor = 1.15;
      p.positionX.value = at[0];
      p.positionY.value = at[1];
      p.positionZ.value = at[2];
      s.air.connect(p).connect(pool.out);
      s.pan = p;
    }
    src.connect(s.gain);
    if (cue.hold) {
      src.loop = true;
      s.gain.gain.setValueAtTime(g, s.end - cue.hold * 0.4);
      s.gain.gain.linearRampToValueAtTime(0, s.end);
    }
    // A source has to be started before its end can be set
    src.start(start);
    if (cue.hold) src.stop(s.end);
    return s;
  }
  /** Fades out what `s` plays, unless it has moved on to another sound. */
  release(s: Strip, src: AudioBufferSourceNode | null, sec: number): void {
    const now = this.c.currentTime;
    if (!src || s.src !== src || s.end <= now + sec) return;
    s.gain.gain.cancelScheduledValues(now);
    s.gain.gain.setTargetAtTime(0, now, sec / 5);
    src.stop(now + sec);
    s.end = now + sec;
  }
  private count(p: Pool, now: number): number {
    let n = 0;
    for (const s of p.strips) if (s.end > now) n++;
    return n;
  }
  /** A free strip, if need be by pushing out the least important sound, the oldest first. */
  private claim(p: Pool, prio: number, now: number): Strip | null {
    let free: Strip | null = null;
    let weak: Strip | null = null;
    let n = 0;
    for (const s of p.strips) {
      if (s.end <= now) free ??= s;
      else {
        n++;
        if (s.end > now + 0.01 && (!weak || s.prio < weak.prio || (s.prio === weak.prio && s.start < weak.start))) weak = s;
      }
    }
    if (n < p.limit) return free;
    if (!free || !weak || weak.prio > prio) return null;
    this.release(weak, weak.src, 0.008);
    return free;
  }

  /** Lets others step back for a moment. */
  duck(g: 'field' | 'bed', to: number, hold: number): void {
    const t = this.c.currentTime;
    const p = this[g].gain;
    const full = g === 'bed' ? 2 : 1;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(full * to, t, 0.006);
    p.setTargetAtTime(full, t + hold, 0.12);
  }

  /** Strength of a flash, 0..1. It wears off by itself; lower values than what is left change nothing, 0 clears it. */
  deafen(k: number): void {
    const t = this.c.currentTime;
    const left = this.deafUntil - t;
    if (k <= 0 ? left <= 0 : k * DEAF <= left + 0.1) return;
    const amount = clamp(k, 0, 1);
    this.deafUntil = t + amount * DEAF;
    const f = this.dull.frequency;
    f.cancelScheduledValues(t);
    if (!amount) {
      f.setTargetAtTime(20000, t, 0.08);
      this.ring?.gain.gain.cancelScheduledValues(t);
      this.ring?.gain.gain.setTargetAtTime(0, t, 0.05);
      this.ring?.src.stop(t + 0.4);
      this.ring = null;
      return;
    }
    const low = 20000 * Math.pow(0.016, Math.min(1, amount * 1.4));
    f.setTargetAtTime(low, t, 0.012);
    f.setValueAtTime(low, t + 0.08);
    f.exponentialRampToValueAtTime(20000, this.deafUntil);
    if (!this.ring) {
      const src = this.c.createBufferSource();
      src.buffer = this.bank.get('loop.ears');
      src.loop = true;
      const gain = this.c.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(this.master);
      src.start();
      const ring = { src, gain };
      src.onended = () => {
        gain.disconnect();
        if (this.ring === ring) this.ring = null;
      };
      this.ring = ring;
    }
    const g = this.ring.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(amount * 0.11 * this.bus.sfx.gain.value, t, 0.03);
    g.setTargetAtTime(0, t + 0.15, (amount * DEAF) / 3.5);
    this.ring.src.stop(this.deafUntil + 0.6);
  }

  /** An endless sound with a filter, silent until its gain is raised. */
  loop(key: string, to: AudioNode, type: BiquadFilterType, hz: number, q: number) {
    const s = this.c.createBufferSource();
    s.buffer = this.bank.get(key);
    s.loop = true;
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    const g = this.c.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(to);
    s.start(0, Math.random() * s.buffer.duration);
    return { g, f, s };
  }
}
