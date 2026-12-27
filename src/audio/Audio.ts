import { clamp } from '../core/Rng';
import type { StreakId, Surface, Vec3, WeaponId } from '../core/types';
import type { MapDefinition } from '../maps/MapTypes';
import { WEAPON_DEFS, type WeaponClass } from '../weapons/WeaponDefs';
import { Music } from './Music';

export type Bus = 'sfx' | 'music' | 'ui' | 'ambience';
/** Sounds that get a caption when subtitles are on. */
export type CaptionKey = 'steps' | 'shots' | 'boom' | 'glass' | 'train' | 'zombie' | 'boss' | 'reload' | 'planks';
export interface Volumes {
  master: number;
  sfx: number;
  music: number;
  ui: number;
  ambience: number;
}

interface Gun {
  body: number;
  low: number;
  decay: number;
  tail: number;
  gain: number;
  crack: number;
}
const GUNS: Record<WeaponClass, Gun> = {
  ar: { body: 1500, low: 120, decay: 0.09, tail: 0.5, gain: 0.8, crack: 0.8 },
  smg: { body: 2100, low: 165, decay: 0.06, tail: 0.3, gain: 0.62, crack: 0.6 },
  shotgun: { body: 850, low: 78, decay: 0.17, tail: 0.8, gain: 1.1, crack: 0.7 },
  dmr: { body: 1250, low: 95, decay: 0.12, tail: 0.85, gain: 1, crack: 1.1 },
  sniper: { body: 900, low: 62, decay: 0.2, tail: 1.5, gain: 1.25, crack: 1.4 },
  lmg: { body: 1150, low: 100, decay: 0.11, tail: 0.55, gain: 0.92, crack: 0.8 },
  pistol: { body: 1900, low: 175, decay: 0.065, tail: 0.32, gain: 0.66, crack: 0.8 },
};
const STEP: Record<Surface, [freq: number, q: number, gain: number, click: number]> = {
  concrete: [420, 0.9, 0.5, 0.35],
  metal: [1150, 5, 0.55, 0.9],
  wood: [260, 2.2, 0.7, 0.3],
  glass: [2600, 4, 0.3, 0.8],
  grass: [900, 0.5, 0.32, 0],
  tile: [700, 1.4, 0.45, 0.75],
  snow: [1500, 0.6, 0.45, 0],
  flesh: [300, 1, 0.3, 0],
};

/** Every sound is made on the spot from noise and oscillators, so there is nothing to download. */
export class Audio {
  public ctx: AudioContext | null = null;
  public music: Music | null = null;
  public onCaption?: (key: CaptionKey, at: Vec3 | null) => void;
  /** 0 clear .. 1 behind walls */
  public occlusion: (x: number, y: number, z: number) => number = () => 0;
  private bus = {} as Record<Bus, GainNode>;
  private master!: GainNode;
  private monoNode!: GainNode;
  private room!: ConvolverNode;
  private roomGain!: GainNode;
  private noise!: AudioBuffer;
  private ear: Vec3 = [0, 0, 0];
  private vol: Volumes = { master: 0.7, sfx: 1, music: 0.55, ui: 0.8, ambience: 0.7 };
  private mono = false;
  private voices = 0;
  private wind: { g: GainNode; f: BiquadFilterNode } | null = null;
  private slideLoop: GainNode | null = null;
  private amb: { stop: () => void } | null = null;
  private lastHeart = 0;
  private captionT = new Map<CaptionKey, number>();

  /** Browsers only start sound after a click or key. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    let c: AudioContext;
    try {
      c = new AudioContext({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    this.ctx = c;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.attack.value = 0.002;
    comp.release.value = 0.16;
    this.monoNode = c.createGain();
    this.master.connect(comp).connect(this.monoNode).connect(c.destination);
    for (const b of ['sfx', 'music', 'ui', 'ambience'] as const) {
      this.bus[b] = c.createGain();
      this.bus[b].connect(this.master);
    }
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.room = c.createConvolver();
    this.roomGain = c.createGain();
    this.room.connect(this.roomGain).connect(this.bus.sfx);
    this.setRoom(false);
    this.setVolumes(this.vol, this.mono);
    this.wind = this.loop('ambience', 'bandpass', 500, 0.6);
    this.music = new Music(c, this.bus.music, this.noise);
  }
  setVolumes(v: Volumes, mono: boolean): void {
    this.vol = v;
    this.mono = mono;
    const c = this.ctx;
    if (!c) return;
    this.master.gain.setTargetAtTime(v.master, c.currentTime, 0.03);
    this.bus.sfx.gain.setTargetAtTime(v.sfx, c.currentTime, 0.03);
    this.bus.music.gain.setTargetAtTime(v.music * 0.55, c.currentTime, 0.03);
    this.bus.ui.gain.setTargetAtTime(v.ui, c.currentTime, 0.03);
    this.bus.ambience.gain.setTargetAtTime(v.ambience, c.currentTime, 0.03);
    this.monoNode.channelCount = mono ? 1 : 2;
    this.monoNode.channelCountMode = 'explicit';
  }
  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  /** Outside: two late slaps from walls far away. Inside: dense and close. */
  setRoom(indoor: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const len = indoor ? 1.5 : 1.9;
    const ir = c.createBuffer(2, c.sampleRate * len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++) {
        const t = i / c.sampleRate;
        let e = indoor ? Math.exp(-t * 4.2) * 0.75 : Math.exp(-t * 3.4) * 0.16;
        if (!indoor)
          for (const [at, g] of [
            [0.11 + ch * 0.02, 0.8],
            [0.27 - ch * 0.03, 0.5],
            [0.52 + ch * 0.05, 0.28],
          ])
            e += g * Math.exp(-Math.pow((t - at) * 60, 2));
        d[i] = (Math.random() * 2 - 1) * e;
      }
    }
    this.room.buffer = ir;
    this.roomGain.gain.value = indoor ? 0.42 : 0.3;
  }
  listener(x: number, y: number, z: number, yaw: number, pitch: number): void {
    const c = this.ctx;
    if (!c) return;
    this.ear = [x, y, z];
    const l = c.listener;
    const f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const u = [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)];
    if (l.positionX) {
      const t = c.currentTime;
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(f[0], t);
      l.forwardY.setValueAtTime(f[1], t);
      l.forwardZ.setValueAtTime(f[2], t);
      l.upX.setValueAtTime(u[0], t);
      l.upY.setValueAtTime(u[1], t);
      l.upZ.setValueAtTime(u[2], t);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(f[0], f[1], f[2], u[0], u[1], u[2]);
    }
  }

  // ---- building blocks -----------------------------------------------------

  /** Where a sound goes: straight to the ears, or into the room at a place. */
  private out(at: Vec3 | null, gain: number, reverb = 0.5, ref = 5): { node: AudioNode; t: number; dist: number } | null {
    const c = this.ctx;
    if (!c || c.state !== 'running') return null;
    const g = c.createGain();
    g.gain.value = gain;
    if (!at) {
      g.connect(this.bus.sfx);
      if (reverb > 0) this.send(g, reverb * 0.5);
      return { node: g, t: c.currentTime, dist: 0 };
    }
    const dist = Math.hypot(at[0] - this.ear[0], at[1] - this.ear[1], at[2] - this.ear[2]);
    if (dist > 120 || (this.voices > 30 && dist > 15)) return null;
    this.voices++;
    window.setTimeout(() => this.voices--, 700);
    const p = c.createPanner();
    p.panningModel = this.voices < 14 ? 'HRTF' : 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.15;
    p.positionX.value = at[0];
    p.positionY.value = at[1];
    p.positionZ.value = at[2];
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    const occ = this.occlusion(at[0], at[1], at[2]);
    f.frequency.value = clamp(19000 * Math.exp(-dist / 55) * (1 - occ * 0.93), 260, 19000);
    g.gain.value = gain * (1 - occ * 0.35);
    g.connect(f).connect(p).connect(this.bus.sfx);
    if (reverb > 0) this.send(f, (reverb * 5) / (5 + dist * 0.4));
    return { node: g, t: c.currentTime, dist };
  }
  private send(n: AudioNode, k: number): void {
    const g = this.ctx!.createGain();
    g.gain.value = k;
    n.connect(g).connect(this.room);
  }
  private hiss(
    o: AudioNode,
    t: number,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    q: number,
    peak: number,
    dur: number,
    attack = 0.001
  ): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    s.connect(f).connect(g).connect(o);
    s.start(t, Math.random() * 1.5, dur + attack + 0.05);
  }
  private tone(o: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, peak: number, dur: number, attack = 0.002): void {
    const c = this.ctx!;
    const s = c.createOscillator();
    s.type = type;
    s.frequency.setValueAtTime(f0, t);
    s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + dur);
    s.connect(g).connect(o);
    s.start(t);
    s.stop(t + attack + dur + 0.03);
  }
  private loop(bus: Bus, type: BiquadFilterType, freq: number, q: number): { g: GainNode; f: BiquadFilterNode; s: AudioBufferSourceNode } {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    s.connect(f).connect(g).connect(this.bus[bus]);
    s.start();
    return { g, f, s };
  }
  private say(k: CaptionKey, at: Vec3 | null): void {
    const now = performance.now();
    if (now - (this.captionT.get(k) ?? 0) < 1400) return;
    this.captionT.set(k, now);
    this.onCaption?.(k, at);
  }

  // ---- weapons -------------------------------------------------------------

  shot(id: WeaponId, quiet: boolean, tier: number, at: Vec3 | null): void {
    const g = GUNS[WEAPON_DEFS[id].weaponClass];
    const o = this.out(at, quiet ? g.gain * 0.36 : g.gain, quiet ? 0.12 : 0.85, quiet ? 3 : 9);
    if (!o) return;
    const { node: n, t, dist } = o;
    const j = 0.94 + Math.random() * 0.12;
    if (quiet) {
      this.hiss(n, t, 'bandpass', 1300 * j, 480, 0.8, 0.9, 0.08);
      this.tone(n, t, 'sine', 190 * j, 70, 0.5, 0.06);
    } else {
      // Click, body, punch and tail. Far away only the lower layers arrive
      if (dist < 45) this.hiss(n, t, 'highpass', 5200, 3200, 0.7, g.crack * 0.7, 0.018);
      this.hiss(n, t, 'bandpass', g.body * j * 1.6, g.body * 0.32, 0.65, 1.25, g.decay);
      this.tone(n, t, 'triangle', g.low * 3.1 * j, g.low * 0.55, 1.1, g.decay * 1.25);
      this.tone(n, t, 'sine', g.low * j, g.low * 0.42, 0.85, g.decay * 2);
      this.hiss(n, t + 0.02, 'lowpass', g.body * 0.8, 130, 0.4, 0.24 + dist * 0.003, g.tail);
      if (at) this.say('shots', at);
    }
    if (tier > 0) this.tone(n, t, 'sawtooth', 1700 + tier * 260, 210, 0.16, 0.16);
    if (!at) this.hiss(n, t + 0.03, 'bandpass', 3400 * j, 2600, 6, 0.24, 0.025);
  }
  /** Throwables: pin and throw by hand, the rest where it lands. */
  throwable(kind: 'pin' | 'throw' | 'stick' | 'flash' | 'smoke' | 'fire', at: Vec3 | null = null): void {
    void at;
    if (kind === 'throw') this.move('evade', 0.6);
  }
  stim(): void {}
  melee(hit: boolean, at: Vec3 | null = null): void {
    this.move('evade', hit ? 1 : 0.6, at);
  }
  /** Ears ring after a flash, 0..1. */
  deafen(_k: number): void {}
  /** A scorestreak was called in, by us or by the other side. */
  streak(_kind: StreakId, _ours: boolean): void {
    this.ui('streak');
  }
  jet(_at: Vec3): void {}
  unitShot(_kind: 'sentry' | 'wingman' | 'gunship', _at: Vec3): void {}
  /** Running machines, called every frame with everything that hums. */
  units(_list: { id: number; kind: 'sentry' | 'wingman' | 'gunship'; p: Vec3 }[]): void {}
  reload(stage: 'start' | 'out' | 'in' | 'seat' | 'bolt', at: Vec3 | null = null): void {
    const o = this.out(at, 0.5, 0.15, 2.5);
    if (!o) return;
    const { node: n, t } = o;
    if (stage === 'start') this.hiss(n, t, 'bandpass', 900, 600, 1, 0.16, 0.09, 0.02);
    if (stage === 'out') {
      this.hiss(n, t, 'bandpass', 2100, 1300, 5, 0.6, 0.04);
      this.hiss(n, t + 0.03, 'bandpass', 700, 420, 2, 0.35, 0.09);
    }
    if (stage === 'in') this.hiss(n, t, 'bandpass', 1100, 1700, 3, 0.4, 0.07, 0.01);
    if (stage === 'seat') {
      this.hiss(n, t, 'bandpass', 1500, 900, 3, 1, 0.045);
      this.tone(n, t, 'triangle', 210, 90, 0.6, 0.05);
    }
    if (stage === 'bolt') {
      this.hiss(n, t, 'bandpass', 2600, 1500, 4, 0.6, 0.04);
      this.hiss(n, t + 0.09, 'bandpass', 1900, 1000, 3, 1, 0.05);
      this.tone(n, t + 0.09, 'triangle', 320, 130, 0.35, 0.04);
    }
  }
  dry(): void {
    const o = this.out(null, 0.4, 0);
    if (o) this.hiss(o.node, o.t, 'bandpass', 3000, 2200, 8, 0.7, 0.025);
  }
  aim(on: boolean): void {
    const o = this.out(null, 0.1, 0);
    if (o) this.hiss(o.node, o.t, 'bandpass', on ? 900 : 700, on ? 1500 : 450, 1.2, 0.5, 0.07, 0.015);
  }
  swap(): void {
    const o = this.out(null, 0.3, 0.05);
    if (!o) return;
    this.hiss(o.node, o.t, 'bandpass', 700, 1300, 1, 0.5, 0.11, 0.03);
    this.hiss(o.node, o.t + 0.13, 'bandpass', 2300, 1500, 5, 0.5, 0.03);
  }
  impact(s: Surface, at: Vec3): void {
    const o = this.out(at, 0.32, 0.2, 2.2);
    if (!o || o.dist > 28) return;
    const [f, q] = STEP[s];
    this.hiss(o.node, o.t, 'bandpass', f * 2.6, f, q, 1, s === 'metal' ? 0.16 : 0.06);
    if (s === 'metal') this.tone(o.node, o.t, 'sine', 1900 + Math.random() * 900, 1500, 0.25, 0.14);
    if (s === 'glass') this.tone(o.node, o.t, 'sine', 4200, 3600, 0.2, 0.12);
  }
  /** Bullet passing close by. */
  whizz(at: Vec3): void {
    const o = this.out(at, 0.5, 0, 1.5);
    if (o) this.hiss(o.node, o.t, 'bandpass', 4600, 1200, 5, 0.7, 0.11, 0.012);
  }
  boom(kind: 'grenade' | 'bomber' | 'spit' | 'nuke', at: Vec3): void {
    const o = this.out(at, kind === 'spit' ? 0.7 : 1.5, 0.9, kind === 'spit' ? 4 : 14);
    if (!o) return;
    const { node: n, t } = o;
    if (kind === 'spit') {
      this.hiss(n, t, 'bandpass', 1500, 300, 1.4, 1, 0.22);
      return;
    }
    this.hiss(n, t, 'lowpass', 5200, 120, 0.5, 1.5, 0.85);
    this.tone(n, t, 'sine', 125, 26, 1.6, 0.85);
    this.hiss(n, t + 0.05, 'bandpass', 2600, 700, 0.6, 0.5, 0.4);
    this.hiss(n, t + 0.25, 'lowpass', 700, 70, 0.4, 0.35, 1.7);
    this.say('boom', at);
  }
  breakSound(kind: 'glass' | 'panel' | 'crate', at: Vec3): void {
    const o = this.out(at, 0.75, 0.4, 5);
    if (!o) return;
    const { node: n, t } = o;
    if (kind === 'glass') {
      this.hiss(n, t, 'highpass', 3800, 5600, 0.8, 0.9, 0.28);
      for (let i = 0; i < 6; i++) this.tone(n, t + 0.03 + Math.random() * 0.32, 'sine', 3000 + Math.random() * 4200, 2700, 0.15, 0.09);
      this.say('glass', at);
    } else {
      this.hiss(n, t, 'bandpass', 900, 260, 1.4, 1.2, 0.17);
      for (let i = 0; i < 4; i++) this.hiss(n, t + 0.05 + Math.random() * 0.2, 'bandpass', 500 + Math.random() * 1300, 300, 4, 0.55, 0.05);
    }
  }

  // ---- movement ------------------------------------------------------------

  step(s: Surface, at: Vec3 | null, k = 1): void {
    const [f, q, gain, click] = STEP[s];
    const o = this.out(at, gain * (at ? 0.85 : 0.26) * k, 0.1, 3.4);
    if (!o) return;
    const j = 0.85 + Math.random() * 0.3;
    this.hiss(
      o.node,
      o.t,
      'bandpass',
      f * 1.7 * j,
      f * 0.7,
      q,
      1,
      s === 'snow' || s === 'grass' ? 0.13 : 0.065,
      s === 'snow' ? 0.03 : 0.002
    );
    this.tone(o.node, o.t, 'sine', 105 * j, 46, 0.55, 0.06);
    if (click) this.hiss(o.node, o.t + 0.012, 'bandpass', f * 4.5 * j, f * 3, 5, click * 0.32, 0.025);
    if (at) this.say('steps', at);
  }
  move(kind: 'jump' | 'land' | 'dive' | 'evade' | 'vault' | 'pad' | 'wall', k = 1, at: Vec3 | null = null): void {
    const o = this.out(at, 0.5 * k, 0.15, 4);
    if (!o) return;
    const { node: n, t } = o;
    if (kind === 'jump') this.hiss(n, t, 'bandpass', 480, 900, 1, 0.4, 0.09, 0.012);
    if (kind === 'land') {
      this.tone(n, t, 'sine', 120, 40, 1.1, 0.13);
      this.hiss(n, t, 'lowpass', 900, 200, 0.7, 0.8, 0.1);
    }
    if (kind === 'dive' || kind === 'evade') this.hiss(n, t, 'bandpass', 600, kind === 'evade' ? 2600 : 1300, 0.9, 0.95, 0.2, 0.03);
    if (kind === 'vault' || kind === 'wall') this.hiss(n, t, 'bandpass', 700, 400, 1.6, 0.8, 0.1);
    if (kind === 'pad') {
      this.tone(n, t, 'sawtooth', 130, 720, 0.45, 0.3);
      this.hiss(n, t, 'bandpass', 500, 3400, 0.8, 0.9, 0.35);
    }
  }
  /** Call every frame: wind grows with speed, sliding scrapes. */
  motion(kmh: number, sliding: boolean, s: Surface): void {
    const c = this.ctx;
    if (!c || !this.wind) return;
    const k = clamp((kmh - 24) / 40, 0, 1);
    this.wind.g.gain.setTargetAtTime(k * k * 0.34, c.currentTime, 0.08);
    this.wind.f.frequency.setTargetAtTime(380 + k * 1100, c.currentTime, 0.08);
    if (sliding && !this.slideLoop) {
      const l = this.loop('sfx', 'bandpass', STEP[s][0] * 2.2, 0.7);
      l.g.gain.setTargetAtTime(0.2, c.currentTime, 0.03);
      this.slideLoop = l.g;
    } else if (!sliding && this.slideLoop) {
      const g = this.slideLoop;
      g.gain.setTargetAtTime(0, c.currentTime, 0.05);
      window.setTimeout(() => g.disconnect(), 400);
      this.slideLoop = null;
    }
  }

  // ---- feedback ------------------------------------------------------------

  hit(kind: 'body' | 'head' | 'kill' | 'armor'): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const n = this.bus.ui;
    if (kind === 'body' || kind === 'armor') this.hiss(n, t, 'bandpass', 2900, 2300, 7, 0.75, 0.032);
    if (kind === 'head') {
      this.tone(n, t, 'sine', 1950, 1750, 0.24, 0.09);
      this.hiss(n, t, 'bandpass', 4100, 3300, 5, 0.6, 0.04);
    }
    if (kind === 'kill') {
      this.tone(n, t, 'triangle', 190, 70, 0.6, 0.13);
      this.tone(n, t + 0.045, 'sine', 880, 870, 0.2, 0.12);
      this.tone(n, t + 0.1, 'sine', 1320, 1310, 0.2, 0.2);
    }
  }
  hurt(k: number): void {
    const o = this.out(null, 0.35 + k * 0.5, 0);
    if (!o) return;
    this.hiss(o.node, o.t, 'lowpass', 950, 200, 0.8, 1, 0.12);
    this.tone(o.node, o.t, 'sine', 140, 55, 0.9, 0.13);
  }
  heart(hp: number): void {
    const now = performance.now();
    if (hp > 35 || now - this.lastHeart < 620 + hp * 9) return;
    this.lastHeart = now;
    const o = this.out(null, 0.5, 0);
    if (!o) return;
    this.tone(o.node, o.t, 'sine', 66, 42, 1, 0.1);
    this.tone(o.node, o.t + 0.17, 'sine', 56, 38, 0.8, 0.12);
  }
  ui(
    kind:
      | 'hover'
      | 'click'
      | 'back'
      | 'start'
      | 'deny'
      | 'buy'
      | 'tick'
      | 'go'
      | 'win'
      | 'lose'
      | 'level'
      | 'zone'
      | 'zoneLost'
      | 'streak'
      | 'power'
      | 'ring'
      | 'target'
      | 'round'
      | 'chat'
  ): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    const n = this.bus.ui;
    const chord = (f: number[], gap: number, dur: number, type: OscillatorType = 'triangle', g = 0.2) =>
      f.forEach((x, i) => this.tone(n, t + i * gap, type, x, x * 0.995, g, dur, 0.006));
    switch (kind) {
      case 'hover':
        return this.hiss(n, t, 'bandpass', 3300, 2900, 9, 0.1, 0.02);
      case 'click':
        this.hiss(n, t, 'bandpass', 1900, 1300, 4, 0.4, 0.03);
        return this.tone(n, t, 'triangle', 330, 240, 0.18, 0.05);
      case 'back':
        return this.tone(n, t, 'triangle', 270, 150, 0.2, 0.08);
      case 'start':
        this.hiss(n, t, 'bandpass', 300, 4200, 0.8, 0.5, 0.5, 0.2);
        return chord([174.6, 261.6, 349.2, 523.3], 0.05, 0.5, 'sawtooth', 0.09);
      case 'deny':
        return chord([150, 130], 0.08, 0.1, 'square', 0.1);
      case 'buy':
        return chord([523, 784, 1046], 0.05, 0.16);
      case 'tick':
        return this.tone(n, t, 'triangle', 660, 640, 0.3, 0.08);
      case 'go':
        return chord([660, 990, 1320], 0, 0.45, 'sawtooth', 0.1);
      case 'win':
        return chord([349, 440, 523, 698, 880], 0.09, 0.7, 'sawtooth', 0.09);
      case 'lose':
        return chord([349, 311, 262, 208], 0.14, 0.6, 'triangle', 0.18);
      case 'level':
        return chord([523, 659, 784, 1046], 0.06, 0.5);
      case 'zone':
        return chord([392, 587], 0.07, 0.3, 'sawtooth', 0.1);
      case 'zoneLost':
        return chord([392, 294], 0.09, 0.3, 'sawtooth', 0.1);
      case 'streak':
        return chord([262, 392, 523, 784], 0.04, 0.4, 'sawtooth', 0.08);
      case 'power':
        return chord([440, 660, 880, 1320], 0.05, 0.35);
      case 'ring':
        return chord([784, 1174], 0.04, 0.22);
      case 'target':
        return this.tone(n, t, 'triangle', 1050, 1040, 0.22, 0.12);
      case 'round':
        this.tone(n, t, 'sawtooth', 73, 71, 0.3, 1.5, 0.1);
        this.tone(n, t, 'sawtooth', 110, 107, 0.2, 1.5, 0.15);
        return this.tone(n, t + 0.5, 'sine', 1174, 1170, 0.09, 1.2);
      case 'chat':
        return this.tone(n, t, 'sine', 740, 880, 0.16, 0.09);
    }
  }

  // ---- night shift and world -------------------------------------------------

  zombie(kind: 'groan' | 'attack' | 'die' | 'roar' | 'spit', at: Vec3, size = 1): void {
    const o = this.out(at, kind === 'roar' ? 1.4 : 0.55, 0.5, kind === 'roar' ? 14 : 4);
    if (!o) return;
    const c = this.ctx!;
    const { node: n, t } = o;
    const dur = kind === 'roar' ? 1.7 : kind === 'groan' ? 0.7 + Math.random() * 0.5 : 0.34;
    const base = ((kind === 'attack' ? 150 : 92) * (0.85 + Math.random() * 0.4)) / size;
    // Two vowels gliding into each other make the throat
    const s = c.createOscillator();
    s.type = 'sawtooth';
    s.frequency.setValueAtTime(base, t);
    s.frequency.linearRampToValueAtTime(base * (kind === 'die' ? 0.45 : 1.25), t + dur * 0.5);
    s.frequency.linearRampToValueAtTime(base * 0.7, t + dur);
    const lfo = c.createOscillator();
    lfo.frequency.value = 23 + Math.random() * 12;
    const lg = c.createGain();
    lg.gain.value = base * 0.22;
    lfo.connect(lg).connect(s.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(1, t + dur * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    for (const [a, b] of [
      [620, 360],
      [1150, 820],
    ]) {
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 5;
      f.frequency.setValueAtTime(a, t);
      f.frequency.linearRampToValueAtTime(b, t + dur);
      s.connect(f).connect(g);
    }
    g.connect(n);
    s.start(t);
    lfo.start(t);
    s.stop(t + dur);
    lfo.stop(t + dur);
    this.hiss(n, t, 'bandpass', 900, 500, 1, 0.16, dur, dur * 0.2);
    this.say(kind === 'roar' ? 'boss' : 'zombie', at);
  }
  planks(at: Vec3, fix: boolean): void {
    const o = this.out(at, 0.7, 0.3, 4);
    if (!o) return;
    for (let i = 0; i < (fix ? 2 : 1); i++) {
      this.hiss(o.node, o.t + i * 0.13, 'bandpass', 1500, 600, 2, 1, 0.06);
      this.tone(o.node, o.t + i * 0.13, 'triangle', 240, 110, 0.7, 0.06);
    }
    if (!fix) this.say('planks', at);
  }
  gate(at: Vec3): void {
    const o = this.out(at, 0.9, 0.6, 7);
    if (!o) return;
    this.hiss(o.node, o.t, 'bandpass', 380, 900, 1.6, 1, 0.8, 0.1);
    this.tone(o.node, o.t + 0.75, 'triangle', 120, 40, 1.2, 0.3);
  }
  train(at: Vec3): void {
    const o = this.out(at, 1.1, 0.8, 18);
    if (!o) return;
    this.tone(o.node, o.t, 'sawtooth', 311, 309, 0.22, 0.7, 0.04);
    this.tone(o.node, o.t, 'sawtooth', 370, 368, 0.22, 0.7, 0.04);
    this.hiss(o.node, o.t, 'lowpass', 260, 420, 0.7, 1.2, 2.4, 0.7);
    this.say('train', at);
  }

  /** Bed of a place. Starts quietly and replaces the one before. */
  ambience(def: MapDefinition | null, weather: 'rain' | 'snow' | null, night: boolean): void {
    const c = this.ctx;
    if (!c) return;
    this.amb?.stop();
    this.amb = null;
    if (!def) return;
    const loops: { g: GainNode; s: AudioBufferSourceNode }[] = [];
    const add = (type: BiquadFilterType, f: number, q: number, gain: number, sway = 0) => {
      const l = this.loop('ambience', type, f, q);
      l.g.gain.setTargetAtTime(gain, c.currentTime, 0.8);
      if (sway) {
        const o = c.createOscillator();
        o.frequency.value = 0.07 + Math.random() * 0.07;
        const k = c.createGain();
        k.gain.value = sway;
        o.connect(k).connect(l.g.gain);
        o.start();
      }
      loops.push(l);
    };
    const b = def.backdrop;
    if (def.indoor) {
      add('lowpass', 130, 1.2, 0.22);
      add('bandpass', 420, 5, 0.05);
    } else {
      add('lowpass', b === 'alps' ? 420 : 210, 0.6, b === 'alps' ? 0.13 : 0.12, 0.05);
      if (b === 'harbour') add('bandpass', 620, 0.5, 0.09, 0.07);
      if (b === 'alps') add('bandpass', 760, 2.5, 0.05, 0.04);
    }
    if (weather === 'rain') {
      add('highpass', 2600, 0.4, 0.07);
      add('bandpass', 900, 0.5, 0.05);
    }
    // Single far-off sounds keep a place alive
    const once = () => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const g = c.createGain();
      g.gain.value = 0.1;
      const p = c.createStereoPanner();
      p.pan.value = Math.random() * 1.6 - 0.8;
      g.connect(p).connect(this.bus.ambience);
      const t = c.currentTime;
      if (def.indoor) this.tone(g, t, 'sine', 900 + Math.random() * 700, 400, 0.25, 0.7, 0.02);
      else if (b === 'harbour') for (let i = 0; i < 3; i++) this.tone(g, t + i * 0.32, 'sawtooth', 1050 - i * 60, 700, 0.18, 0.24, 0.04);
      else if (night) this.tone(g, t, 'sine', 3900, 3850, 0.05, 0.6, 0.1);
      else
        for (let i = 0; i < 4; i++)
          this.tone(
            g,
            t + i * 0.13 + Math.random() * 0.04,
            'sine',
            2600 + Math.random() * 1500,
            2500 + Math.random() * 900,
            0.18,
            0.08,
            0.01
          );
    };
    const id = window.setInterval(() => Math.random() < 0.5 && once(), 4200);
    this.amb = {
      stop: () => {
        clearInterval(id);
        for (const l of loops) {
          l.g.gain.cancelScheduledValues(c.currentTime);
          l.g.gain.setTargetAtTime(0, c.currentTime, 0.3);
          l.s.stop(c.currentTime + 1.5);
        }
      },
    };
  }
}
