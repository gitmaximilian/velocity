import { clamp } from '../core/Rng';
import type { Vec3 } from '../core/types';
import type { Bank } from './Bank';
import type { UnitKind } from './guns';
import type { Mixer } from './Mixer';

export interface Unit {
  id: number;
  kind: UnitKind;
  p: Vec3;
}
interface Running {
  id: number;
  src: AudioBufferSourceNode;
  gain: GainNode;
  pan: PannerNode;
  dist: number;
  rate: number;
  seen: number;
}
const LEVEL: Record<UnitKind, [gain: number, ref: number]> = { sentry: [0.5, 3], wingman: [0.5, 5], gunship: [0.8, 28] };
const SOUND_SPEED = 343;
/** Seconds after which a machine nobody mentions is gone, even if nobody says so. */
const LOST = 0.4;

/** Sounds that stay on and move: scorestreak machines, and the jets of an airstrike. */
export class Machines {
  private on: Running[] = [];
  private last = 0;
  private watch = 0;
  constructor(
    private mix: Mixer,
    private bank: Bank
  ) {}

  update(list: readonly Unit[]): void {
    if ((!list.length && !this.on.length) || this.mix.c.state !== 'running') return;
    const now = this.mix.c.currentTime;
    const dt = now - this.last;
    this.last = now;
    for (let i = 0; i < list.length; i++) {
      const u = list[i];
      let m: Running | undefined;
      for (let j = 0; j < this.on.length; j++) if (this.on[j].id === u.id) m = this.on[j];
      const dist = this.mix.distance(u.p);
      if (!m) this.on.push((m = this.start(u, dist)));
      m.seen = now;
      m.pan.positionX.value = u.p[0];
      m.pan.positionY.value = u.p[1];
      m.pan.positionZ.value = u.p[2];
      // Doppler, eased because positions from the network arrive in steps
      if (dt > 0.001) {
        const speed = clamp((dist - m.dist) / dt, -90, 90);
        m.rate += (SOUND_SPEED / (SOUND_SPEED + speed) - m.rate) * Math.min(1, dt * 4);
        m.src.playbackRate.value = m.rate;
        m.dist = dist;
      }
    }
    for (let j = this.on.length - 1; j >= 0; j--) if (this.on[j].seen !== now) this.stop(j);
  }

  /** One jet low over a place, there and gone in about four seconds. */
  jet(at: Vec3): void {
    const { c, ear } = this.mix;
    if (c.state !== 'running') return;
    const SEC = 4.2;
    const SPEED = 165;
    const n = 64;
    const a = Math.random() * Math.PI * 2;
    const t0 = c.currentTime;
    const { src, gain, pan } = this.voice('loop.jet', 34);
    const along = (i: number) => ((i / (n - 1)) * SEC - SEC * 0.45) * SPEED;
    const x = (i: number) => at[0] + Math.cos(a) * along(i);
    const z = (i: number) => at[2] + Math.sin(a) * along(i);
    const y = at[1] + 48;
    const far = (i: number) => Math.hypot(x(i) - ear[0], y - ear[1], z(i) - ear[2]);
    const step = SEC / (n - 1);
    const rates = Float32Array.from({ length: n }, (_, i) => SOUND_SPEED / (SOUND_SPEED + (far(i + 0.5) - far(i - 0.5)) / step));
    src.playbackRate.setValueCurveAtTime(rates, t0, SEC);
    pan.positionX.setValueAtTime(x(0), t0);
    pan.positionY.setValueAtTime(y, t0);
    pan.positionZ.setValueAtTime(z(0), t0);
    pan.positionX.linearRampToValueAtTime(x(n - 1), t0 + SEC);
    pan.positionZ.linearRampToValueAtTime(z(n - 1), t0 + SEC);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(1.1, t0 + SEC * 0.35);
    gain.gain.setValueAtTime(1.1, t0 + SEC * 0.6);
    gain.gain.linearRampToValueAtTime(0, t0 + SEC);
    src.stop(t0 + SEC + 0.05);
  }

  private start(u: Unit, dist: number): Running {
    const now = this.mix.c.currentTime;
    const [level, ref] = LEVEL[u.kind];
    const v = this.voice(`loop.${u.kind}`, ref);
    v.gain.gain.setTargetAtTime(level, now, 0.15);
    this.watch ||= window.setInterval(() => this.check(), 500);
    return { id: u.id, ...v, dist, rate: 1, seen: now };
  }
  private voice(key: string, ref: number) {
    const { c, field } = this.mix;
    const src = c.createBufferSource();
    src.buffer = this.bank.get(key);
    src.loop = true;
    const gain = c.createGain();
    gain.gain.value = 0;
    const pan = c.createPanner();
    pan.panningModel = 'HRTF';
    pan.distanceModel = 'inverse';
    pan.refDistance = ref;
    pan.rolloffFactor = 1.15;
    src.connect(gain).connect(pan).connect(field);
    src.onended = () => pan.disconnect();
    src.start(0, Math.random() * src.buffer.duration);
    return { src, gain, pan };
  }
  private stop(j: number): void {
    const [m] = this.on.splice(j, 1);
    const now = this.mix.c.currentTime;
    m.gain.gain.cancelScheduledValues(now);
    m.gain.gain.setTargetAtTime(0, now, 0.12);
    m.src.stop(now + 0.8);
  }
  /** The match may end between two frames, then nobody calls `update` any more. */
  private check(): void {
    const now = this.mix.c.currentTime;
    for (let j = this.on.length - 1; j >= 0; j--) if (now - this.on[j].seen > LOST) this.stop(j);
    if (this.on.length) return;
    clearInterval(this.watch);
    this.watch = 0;
  }
}
