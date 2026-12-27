import type { WeaponId } from '../core/EventBus';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private volume = 0.65;

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);

      const length = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playGunshot(weaponId: WeaponId, suppressed: boolean, papTier = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const isHeavy = weaponId === 'ax50' || weaponId === 'm870' || weaponId === 'ak105';
    const isSmg = weaponId === 'mp5';

    // Noise transient (crack / suppressed thump)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = suppressed ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(
      suppressed ? (isHeavy ? 950 : 1250) : isSmg ? 3400 : isHeavy ? 2100 : 2800,
      now
    );
    filter.Q.value = suppressed ? 1.8 : 0.7;

    const gain = ctx.createGain();
    const peak = suppressed ? 0.24 : isHeavy ? 0.52 : 0.36;
    const dur = suppressed ? 0.085 : weaponId === 'ax50' ? 0.28 : isHeavy ? 0.18 : 0.12;
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + dur + 0.02);

    // Punchy low-end body oscillator
    const osc = ctx.createOscillator();
    osc.type = suppressed ? 'sine' : 'triangle';
    const startFreq = weaponId === 'ax50' ? 145 : isSmg ? 240 : 185;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (suppressed ? 0.07 : 0.13));

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(suppressed ? 0.22 : 0.38, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + (suppressed ? 0.075 : 0.14));

    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    // Pack-a-Punch upgraded harmonic laser/punch overlay
    if (papTier > 0) {
      const papOsc = ctx.createOscillator();
      papOsc.type = 'sawtooth';
      papOsc.frequency.setValueAtTime(680 + papTier * 140, now);
      papOsc.frequency.exponentialRampToValueAtTime(190, now + 0.14);
      const papGain = ctx.createGain();
      papGain.gain.setValueAtTime(0.11, now);
      papGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      papOsc.connect(papGain);
      papGain.connect(this.masterGain);
      papOsc.start(now);
      papOsc.stop(now + 0.16);
    }
  }

  playHitmarker(isHeadshot: boolean, isKill: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isHeadshot ? 1950 : 1220, now);
    osc.frequency.exponentialRampToValueAtTime(isHeadshot ? 980 : 620, now + 0.048);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(isHeadshot ? 0.3 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);

    if (isKill) {
      const chime = ctx.createOscillator();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(isHeadshot ? 1320 : 880, now + 0.025);
      chime.frequency.exponentialRampToValueAtTime(isHeadshot ? 1760 : 1180, now + 0.11);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.18, now + 0.025);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      chime.connect(cg);
      cg.connect(this.masterGain);
      chime.start(now + 0.025);
      chime.stop(now + 0.14);
    }
  }

  playArmorBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  playReloadClick(end = false): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(end ? 640 : 420, now);
    osc.frequency.exponentialRampToValueAtTime(end ? 980 : 210, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playMovementCue(kind: 'slide' | 'dive' | 'evade' | 'jump'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    if (kind === 'slide' || kind === 'evade') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(kind === 'evade' ? 1400 : 720, now);
      bp.frequency.exponentialRampToValueAtTime(280, now + (kind === 'evade' ? 0.14 : 0.32));
      const g = ctx.createGain();
      g.gain.setValueAtTime(kind === 'evade' ? 0.22 : 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'evade' ? 0.15 : 0.34));
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.36);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'dive' ? 140 : 190, now);
      osc.frequency.exponentialRampToValueAtTime(60, now + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  playStinger(kind: 'uav' | 'round' | 'powerup' | 'buy'): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes =
      kind === 'round'
        ? [220, 261.6, 329.6]
        : kind === 'powerup'
          ? [523.25, 659.25, 783.99, 1046.5]
          : kind === 'uav'
            ? [880, 1174.6]
            : [440, 660];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = kind === 'round' ? 'sawtooth' : 'sine';
      const t = now + idx * (kind === 'round' ? 0.14 : 0.065);
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(kind === 'round' ? 0.11 : 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'round' ? 0.42 : 0.18));
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }
}
