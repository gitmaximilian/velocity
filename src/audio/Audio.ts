import { clamp } from '../core/Rng';
import type { StreakId, Surface, Vec3, WeaponId } from '../core/types';
import type { MapDefinition } from '../maps/MapTypes';
import type { Sign } from '../sim/events';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';
import { Bank } from './Bank';
import { chainRate, Once } from '../core/Feel';
import { slideHz } from './effects';
import { allRecipes } from './recipes';
import { actionOf, CYCLE, makerOf, type ReloadStage, tailLevel, tailSize, type UnitKind } from './guns';
import { Machines, type Unit } from './Machines';
import { type Bus, type Cue, Mixer, PRIO, type Strip, type Volumes } from './Mixer';
import { Music } from './Music';
import { RATE } from './Sketch';

export type { Bus, Volumes };
/** Sounds that get a caption when subtitles are on. */
/** Whose feet: your own, somebody on your side, an opponent, or one of the horde. */
export type Feet = 'own' | 'ally' | 'foe' | 'horde';
/** Opponents are heard early and from far away, your own side stays in the background. */
export const FEET: Record<Feet, { gain: number; ref: number; reach: number; through: number }> = {
  own: { gain: 0.3, ref: 3.6, reach: 45, through: 0 },
  ally: { gain: 0.45, ref: 3.6, reach: 22, through: 0 },
  foe: { gain: 1.25, ref: 6, reach: 38, through: 0.35 },
  horde: { gain: 0.8, ref: 4.2, reach: 28, through: 0.1 },
};
export type CaptionKey = 'steps' | 'shots' | 'boom' | 'glass' | 'train' | 'zombie' | 'boss' | 'reload' | 'planks';

/** Voices of the horde that carry. */
const LOUDEST: ReadonlySet<string> = new Set(['roar', 'warn', 'breath', 'heave', 'snort', 'charge', 'call', 'grasp']);
/** Level of our own gun. Others fire at the same level and lose it with distance. */
const GUN = 0.92;
type Held = { strip: Strip; src: AudioBufferSourceNode | null } | null;

/** Every sound is computed on this device, so there is nothing to download. Made once, then only played. */
export class Audio {
  public ctx: AudioContext | null = null;
  public music: Music | null = null;
  public onCaption?: (key: CaptionKey, at: Vec3 | null) => void;
  /** 0 clear .. 1 behind walls */
  public occlusion: (x: number, y: number, z: number) => number = () => 0;
  private pellets = new Once(28);
  private brass = new Once(95);
  private bank = new Bank(allRecipes());
  private mix: Mixer | null = null;
  private machines: Machines | null = null;
  private vol: Volumes = { master: 0.7, sfx: 1, music: 0.55, ui: 0.8, ambience: 0.7 };
  private mono = false;
  private indoor = false;
  private wind: { g: GainNode; f: BiquadFilterNode } | null = null;
  private windK = 0;
  private slide: { g: GainNode; s: AudioBufferSourceNode } | null = null;
  private tail: Held = null;
  private cycle: Held = null;
  private effort = 0;
  private breathAt = 0;
  private breathIn = false;
  private lastMotion = 0;
  private lastImpact = 0;
  private impacts = 0;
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
      c = new AudioContext({ latencyHint: 'interactive', sampleRate: RATE });
    } catch {
      return;
    }
    this.ctx = c;
    const mix = new Mixer(c, this.bank);
    mix.occlusion = (x, y, z) => this.occlusion(x, y, z);
    this.mix = mix;
    this.machines = new Machines(mix, this.bank);
    this.setRoom(this.indoor);
    this.setVolumes(this.vol, this.mono);
    this.wind = mix.loop('loop.wind', mix.bus.ambience, 'lowpass', 500, 0.6);
    this.music = new Music(c, mix.bus.music, this.bank.get('noise'));
    this.bank.ahead();
  }
  /** Can be called as soon as the page is up: painting needs no click. */
  prepare(): void {
    this.bank.ahead();
  }
  setVolumes(v: Volumes, mono: boolean): void {
    this.vol = v;
    this.mono = mono;
    this.mix?.volumes(v, mono);
  }
  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }
  /** Outside: late slaps from walls far away. Inside: dense and close. */
  setRoom(indoor: boolean): void {
    this.indoor = indoor;
    this.mix?.place(indoor);
  }
  listener(x: number, y: number, z: number, yaw: number, pitch: number): void {
    this.mix?.listener(x, y, z, yaw, pitch);
  }
  /** Voices sounding right now, for measurements. */
  get voices(): number {
    return this.mix?.active ?? 0;
  }

  private play(key: string, cue: Cue): Strip | null {
    return this.mix?.play(key, cue) ?? null;
  }
  private say(k: CaptionKey, at: Vec3 | null): void {
    const now = performance.now();
    if (now - (this.captionT.get(k) ?? 0) < 1400) return;
    this.captionT.set(k, now);
    this.onCaption?.(k, at);
  }

  // ---- weapons -------------------------------------------------------------

  shot(id: WeaponId, quiet: boolean, tier: number, at: Vec3 | null): void {
    if (!this.mix) return;
    const key = quiet ? `quiet.${id}` : `shot.${id}`;
    const gain = quiet ? 0.42 : GUN;
    const rate = 0.975 + Math.random() * 0.05;
    if (at) {
      const cue: Cue = {
        at,
        gain,
        rate,
        wet: quiet ? 0.12 : 0.5 * tailLevel(id),
        ref: quiet ? 3 : 7,
        reach: quiet ? 45 : 130,
        air: 38,
        travels: true,
        prio: this.mix.distance(at) < 25 ? PRIO.shot : PRIO.far,
      };
      const s = this.play(key, cue);
      if (s && tier > 0) this.play('shot.tier', { ...cue, gain: 0.3, rate: 0.9 + tier * 0.15, prio: PRIO.detail });
      if (s && !quiet) this.say('shots', at);
      return;
    }
    this.play(key, { gain, rate, wet: quiet ? 0.03 : 0.1, prio: PRIO.vital });
    if (!quiet) {
      this.mix.duck('field', 0.62, 0.05);
      this.mix.duck('bed', 0.6, 0.12);
      // Each shot cuts the tail of the one before, so a burst stays clear and only its last shot rings out
      this.drop(this.tail, 0.05);
      const tail = `tail.${tailSize(id)}.${this.indoor ? 'in' : 'out'}`;
      this.tail = this.hold(this.play(tail, { gain: 0.75 * tailLevel(id), rate: 0.94 + Math.random() * 0.12, prio: PRIO.shot }));
    }
    if (tier > 0) this.play('shot.tier', { gain: 0.3, rate: 0.9 + tier * 0.15, prio: PRIO.detail });
    const next = CYCLE[id];
    if (next) this.cycle = this.hold(this.play(next.key, { gain: 0.6, delay: next.at, wet: 0.04 }));
  }
  private hold(strip: Strip | null): Held {
    return strip && { strip, src: strip.src };
  }
  private drop(h: Held, sec: number): void {
    if (h) this.mix?.release(h.strip, h.src, sec);
  }
  /** Throwables: pin and throw by hand, the rest where it lands. Fire and smoke last for `sec`. */
  throwable(kind: 'pin' | 'throw' | 'stick' | 'flash' | 'smoke' | 'fire', at: Vec3 | null = null, sec = 6): void {
    const flash = kind === 'flash';
    this.play(`throw.${kind}`, { at, gain: flash ? 1 : 0.65, wet: flash ? 0.6 : 0.2, ref: flash ? 9 : 4 });
    if (kind !== 'smoke' && kind !== 'fire') return;
    this.play(`loop.${kind}`, { at, gain: kind === 'fire' ? 0.8 : 0.5, wet: 0.15, ref: 4, delay: 0.1, hold: sec });
    if (kind === 'fire') this.say('glass', at);
  }
  stim(): void {
    this.play('stim', { gain: 0.65, wet: 0.03 });
  }
  knife(): void {
    this.play('knife.draw', { gain: 0.6, wet: 0.05 });
  }
  melee(hit: boolean, at: Vec3 | null = null): void {
    this.play(hit ? 'melee.hit' : 'melee.swing', { at, gain: 0.75, wet: 0.08, ref: 3 });
  }
  /** Ears ring after a flash, 0..1. Wears off by itself, so one call per flash is enough. 0 clears it at once. */
  deafen(k: number): void {
    this.mix?.deafen(k);
  }
  /** A scorestreak was called in, by us or by the other side. */
  streak(kind: StreakId, ours: boolean): void {
    this.play(`streak.${kind}.${ours ? 'ours' : 'theirs'}`, { pool: 'ui', gain: 0.8, prio: PRIO.vital });
    this.mix?.duck('bed', 0.5, 0.9);
  }
  /** Flies over this place. The middle of the pass comes about two seconds after the call. */
  jet(at: Vec3): void {
    this.machines?.jet(at);
    this.mix?.duck('bed', 0.5, 2.5);
  }
  unitShot(kind: UnitKind, at: Vec3): void {
    const big = kind === 'gunship';
    this.play(`shot.${kind}`, {
      at,
      gain: big ? 1.1 : GUN,
      rate: 0.97 + Math.random() * 0.06,
      wet: 0.5 * tailLevel(kind),
      ref: big ? 22 : 6,
      reach: big ? 260 : 110,
      air: big ? 90 : 38,
      prio: PRIO.shot,
      travels: true,
    });
  }
  /** Running machines, called every frame with everything that hums. */
  units(list: Unit[]): void {
    this.machines?.update(list);
  }
  reload(stage: ReloadStage, at: Vec3 | null = null, id?: WeaponId, soft = 1): void {
    // Light guns click higher than heavy ones
    const rate = id ? 1.14 - WEAPON_DEFS[id].inertia * 0.24 : 1;
    if (stage === 'start') this.drop(this.cycle, 0.03);
    this.play(stage === 'start' ? 'reload.start' : `reload.${actionOf(id)}.${makerOf(id)}.${stage}`, {
      at,
      gain: (at ? 0.5 : 0.6) * soft,
      rate: rate * (0.98 + Math.random() * 0.04),
      wet: 0.06,
      ref: 2.5,
      reach: 25,
    });
  }
  dry(): void {
    this.play('dry', { gain: 0.6 });
  }
  aim(on: boolean): void {
    this.play(on ? 'aim.on' : 'aim.off', { gain: 0.55, prio: PRIO.detail });
  }
  swap(): void {
    this.drop(this.cycle, 0.03);
    this.play('swap', { gain: 0.6, wet: 0.03 });
  }
  impact(s: Surface, at: Vec3): void {
    if (!this.mix) return;
    // A load of shot lands in one frame. Three of its hits are as many as anyone can tell apart
    const now = this.mix.c.currentTime;
    if (now - this.lastImpact > 0.03) {
      this.lastImpact = now;
      this.impacts = 0;
    }
    if (this.impacts++ >= 3) return;
    this.play(`impact.${s}`, { at, gain: 0.42, rate: 0.92 + Math.random() * 0.16, wet: 0.2, ref: 2.2, reach: 28, prio: PRIO.detail });
  }
  /** Bullet passing close by. */
  whizz(at: Vec3): void {
    this.play('whizz', { at, gain: 0.6, rate: 0.9 + Math.random() * 0.2, wet: 0, ref: 1.5, prio: PRIO.shot });
  }
  boom(kind: 'grenade' | 'bomber' | 'spit' | 'nuke' | 'slam', at: Vec3): void {
    const spit = kind === 'spit';
    this.play(`boom.${kind}`, {
      at,
      gain: spit ? 0.7 : 1.15,
      wet: 0.7,
      ref: spit ? 4 : 13,
      reach: spit ? 60 : 300,
      air: 70,
      travels: true,
    });
    if (spit) return;
    this.mix?.duck('bed', 0.4, 0.5);
    this.say('boom', at);
  }
  breakSound(kind: 'glass' | 'panel' | 'crate', at: Vec3): void {
    this.play(kind === 'glass' ? 'break.glass' : 'break.wood', { at, gain: 0.8, rate: kind === 'crate' ? 0.86 : 1, wet: 0.3 });
    if (kind === 'glass') this.say('glass', at);
  }

  // ---- movement ------------------------------------------------------------

  step(s: Surface, at: Vec3 | null, k = 1, feet: Feet = 'own'): void {
    const f = FEET[feet];
    this.play(`step.${s}`, {
      at,
      gain: k * f.gain,
      rate: 0.93 + Math.random() * 0.14,
      wet: at ? 0.12 : 0.05,
      ref: f.ref,
      reach: f.reach,
      through: f.through,
      air: 60,
      prio: feet === 'foe' ? PRIO.step : at ? PRIO.event : PRIO.detail,
    });
    if (at && feet !== 'ally') this.say('steps', at);
  }
  move(kind: 'jump' | 'land' | 'dive' | 'evade' | 'pulse' | 'vault' | 'pad' | 'wall', k = 1, at: Vec3 | null = null): void {
    this.play(`move.${kind}`, { at, gain: 0.55 * k, rate: 0.95 + Math.random() * 0.1, wet: 0.08, ref: 4 });
  }
  /** Call every frame: wind grows with speed, sliding scrapes, running takes breath. */
  motion(kmh: number, sliding: boolean, s: Surface): void {
    const mix = this.mix;
    if (!mix || !this.wind) return;
    const now = mix.c.currentTime;
    const k = clamp((kmh - 24) / 40, 0, 1);
    // Only when it changed enough to hear, so standing still costs nothing
    if (Math.abs(k - this.windK) > 0.015 || (k === 0 && this.windK > 0)) {
      this.windK = k;
      this.wind.g.gain.setTargetAtTime(k * Math.sqrt(k) * 0.5, now, 0.08);
      this.wind.f.frequency.setTargetAtTime(500 + k * 3200, now, 0.08);
    }
    this.breathe(kmh, now);
    if (sliding && !this.slide) {
      this.slide = mix.loop('loop.slide', mix.bus.sfx, 'bandpass', slideHz(s) * 0.9, 0.5);
      this.slide.g.gain.setTargetAtTime(0.42, now, 0.03);
    } else if (!sliding && this.slide) {
      this.slide.g.gain.setTargetAtTime(0, now, 0.05);
      this.slide.s.stop(now + 0.4);
      this.slide = null;
    }
  }
  /** Seconds of running add up; the breath gets faster and louder with them. */
  private breathe(kmh: number, now: number): void {
    const dt = clamp(now - this.lastMotion, 0, 0.1);
    this.lastMotion = now;
    this.effort = clamp(this.effort + (kmh > 27 ? dt / 7 : -dt / 5), 0, 1);
    if (this.effort < 0.3 || now < this.breathAt) return;
    this.breathIn = !this.breathIn;
    this.breathAt = now + (this.breathIn ? 0.46 : 0.62) * (1.25 - this.effort * 0.35);
    this.play(this.breathIn ? 'breath.in' : 'breath.out', {
      gain: 0.45 * this.effort,
      rate: 0.95 + Math.random() * 0.1,
      prio: PRIO.detail,
    });
  }

  // ---- feedback ------------------------------------------------------------

  /** `n` counts the kills in a row, each one plays a higher note. */
  hit(kind: 'body' | 'head' | 'kill' | 'crown' | 'armor', n = 1): void {
    const dead = kind === 'kill' || kind === 'crown';
    if (!dead) {
      if (this.pellets.ok(kind, performance.now()))
        this.play(`hit.${kind}`, { pool: 'ui', gain: 0.8, rate: 0.96 + Math.random() * 0.08, prio: PRIO.step });
      return;
    }
    // Several at once are one punch, but every one of them has its note
    if (this.pellets.ok('kill', performance.now())) {
      this.play(`hit.${kind}`, { pool: 'ui', gain: 0.85, rate: 0.97 + Math.random() * 0.06, prio: PRIO.vital });
      this.mix?.duck('bed', 0.7, 0.1);
    }
    const rate = chainRate(n);
    this.play('hit.note', { pool: 'ui', gain: 0.62, rate, delay: 0.03, prio: PRIO.step });
    this.play('hit.note', { pool: 'ui', gain: 0.55, rate: rate * 1.5, delay: 0.085, prio: PRIO.step });
    if (kind === 'crown') this.play('hit.note', { pool: 'ui', gain: 0.45, rate: rate * 2, delay: 0.14, prio: PRIO.step });
  }
  /** A boss falls. The whole place holds its breath for it. */
  giant(): void {
    this.play('hit.giant', { pool: 'ui', gain: 1, prio: PRIO.vital });
    this.mix?.duck('bed', 0.25, 1.4);
  }
  /** The n-th jump in a row that kept its speed. */
  hop(n: number): void {
    if (n > 0) this.play('move.hop', { gain: 0.4, rate: chainRate(n), prio: PRIO.step });
  }
  /** `n` counts what was bought in one go. */
  bought(n: number): void {
    this.play('ui.buy', { pool: 'ui', gain: 0.8, rate: chainRate(n), prio: PRIO.event });
  }
  /** `k` rises to 1 with the last round of the magazine. */
  lastRounds(k: number): void {
    if (k > 0) this.play('mag.low', { gain: 0.3 + k * 0.4, rate: 0.9 + k * 0.35, prio: PRIO.shot });
  }
  /** The empty case of the last shot reaches the floor. */
  casing(on: Surface, big: boolean): void {
    if (!this.brass.ok('', performance.now())) return;
    const soft = on === 'grass' || on === 'snow' || on === 'flesh';
    this.play(`move.case.${soft ? 'soft' : 'hard'}`, {
      gain: 0.4 + Math.random() * 0.2,
      rate: (big ? 0.6 : 0.94) + Math.random() * 0.12,
      delay: 0.42 + Math.random() * 0.12,
      wet: 0.12,
      prio: PRIO.detail,
    });
  }
  hurt(k: number): void {
    this.play('hurt', { gain: 0.45 + k * 0.45 });
  }
  heart(hp: number): void {
    const now = performance.now();
    if (hp > 35 || now - this.lastHeart < 620 + hp * 9) return;
    this.lastHeart = now;
    this.play('heart', { gain: 0.7 });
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
    this.play(`ui.${kind}`, { pool: 'ui', gain: 0.8 });
  }

  // ---- night shift and world -------------------------------------------------

  /** Moments of the night shift that belong to everybody. */
  night(kind: 'start' | 'end' | 'boss' | 'job'): void {
    this.play(`night.${kind}`, { pool: 'ui', gain: 0.9, prio: PRIO.vital });
    this.mix?.duck('bed', 0.45, 1.6);
  }
  /** Machines, the weapon box and drops, heard where they stand. */
  station(
    kind: 'overclock' | 'perk' | 'ammo' | 'open' | 'ready' | 'close' | 'wonder' | 'wonderready' | 'drop' | 'extract',
    at: Vec3
  ): void {
    const key =
      kind === 'open' || kind === 'ready' || kind === 'close' || kind.startsWith('wonder')
        ? `box.${kind}`
        : kind === 'drop'
          ? 'power.drop'
          : kind;
    this.play(key === 'extract' || key.includes('.') ? key : `station.${key}`, { at, gain: 0.95, wet: 0.3, ref: 6, prio: PRIO.event });
  }
  /** Everything the guns of the box leave behind. Without a place it belongs to the own hands. */
  wonder(
    kind: 'whirl' | 'deny' | 'post' | 'wire' | 'hum' | 'arc' | 'freeze' | 'shatter' | 'hop' | 'lies' | 'catch' | 'echo' | 'ride' | 'throw',
    at: Vec3 | null,
    rate = 1
  ): void {
    if (!this.mix) return;
    // Arcs, splinters and hops come in crowds
    const now = this.mix.c.currentTime;
    const gap = kind === 'arc' ? 0.09 : kind === 'shatter' || kind === 'freeze' ? 0.05 : kind === 'hop' ? 0.03 : 0;
    if (gap && now - (this.wonders.get(kind) ?? -1) < gap) return;
    this.wonders.set(kind, now);
    this.play(`wonder.${kind}`, {
      at,
      gain: at ? 0.95 : 0.6,
      rate: rate * (0.97 + Math.random() * 0.06),
      wet: 0.25,
      ref: kind === 'whirl' ? 10 : 6,
      reach: kind === 'hum' ? 30 : 90,
      prio: gap || kind === 'hum' ? PRIO.shot : PRIO.event,
    });
  }
  private wonders = new Map<string, number>();
  /** Everything the bow does. Without a place it belongs to the own hands. */
  bow(
    kind: 'draw' | 'turn' | 'split' | 'stop' | 'catch' | 'gust' | 'toll' | 'ring' | 'briar' | 'share',
    at: Vec3 | null,
    rate = 1,
    gain = 1
  ): void {
    if (!this.mix) return;
    // Three arrows land as one, and what eight share is one sound
    const now = this.mix.c.currentTime;
    const gap = kind === 'draw' || kind === 'catch' ? 0 : kind === 'share' ? 0.09 : 0.045;
    if (gap && now - (this.wonders.get(kind) ?? -1) < gap) return;
    this.wonders.set(kind, now);
    this.play(`bow.${kind}`, {
      at,
      gain: (at ? 0.95 : 0.55) * gain,
      rate: rate * (kind === 'ring' ? 1 : 0.97 + Math.random() * 0.06),
      wet: kind === 'ring' ? 0.4 : 0.22,
      ref: kind === 'gust' || kind === 'ring' ? 9 : 6,
      reach: 90,
      prio: gap ? PRIO.shot : PRIO.event,
    });
  }
  /** Stone owls, the stand of the bow and the big bell, which is heard everywhere. */
  owl(kind: 'eat' | 'full' | 'take' | 'string' | 'bell' | 'chime' | 'feather' | 'thirteen', at: Vec3 | null, rate = 1): void {
    const all = kind === 'bell' || kind === 'thirteen';
    const far = all || kind === 'full' || kind === 'chime';
    this.play(`owl.${kind}`, { at, gain: 0.95, wet: far ? 0.45 : 0.25, ref: all ? 60 : far ? 18 : 7, rate, prio: PRIO.event });
  }
  zombie(
    kind:
      | 'groan'
      | 'attack'
      | 'die'
      | 'roar'
      | 'spit'
      | 'warn'
      | 'swell'
      | 'rise'
      | 'breath'
      | 'coil'
      | 'heave'
      | 'snort'
      | 'charge'
      | 'call'
      | 'grasp',
    at: Vec3,
    size = 1
  ): void {
    // Heard from far away: there has to be time to look for it
    const roar = LOUDEST.has(kind);
    const rate = clamp((0.92 + Math.random() * 0.16) / Math.sqrt(size), 0.5, 1.6);
    const s = this.play(`zombie.${kind}`, { at, gain: roar ? 1.1 : 0.7, rate, ref: roar ? 14 : 4, prio: roar ? PRIO.event : PRIO.shot });
    if (s) this.say(roar ? 'boss' : 'zombie', at);
  }
  /** What elites and bosses do to others. `on` is false when a shield or a plate gives way for good. */
  sign(what: Sign, at: Vec3, on: boolean, boss: boolean): void {
    if (what === 'mark') return;
    const hit = what === 'guard' || what === 'plate' || what === 'ward';
    const key = what === 'guard' && boss ? 'ward.end' : hit && what !== 'ward' && !on ? `${what}.break` : what;
    const far = what === 'scream' || what === 'crash' || what === 'lob' || what === 'call';
    const s = this.play(`sign.${key}`, {
      at,
      gain: hit ? 0.7 : 0.95,
      ref: far ? 13 : 6,
      wet: far ? 0.35 : 0.15,
      prio: hit && on ? PRIO.shot : PRIO.event,
    });
    if (s && far) this.say(boss ? 'boss' : 'zombie', at);
  }
  planks(at: Vec3, fix: boolean): void {
    this.play(fix ? 'planks.fix' : 'planks.hit', { at, gain: 0.75, wet: 0.25, ref: 4 });
    if (!fix) this.say('planks', at);
  }
  gate(at: Vec3): void {
    this.play('gate', { at, gain: 0.85, wet: 0.5, ref: 7 });
  }
  train(at: Vec3): void {
    this.play('train', { at, gain: 1, wet: 0.6, ref: 18, reach: 200 });
    this.say('train', at);
  }

  /** Bed of a place. Starts quietly and replaces the one before. */
  ambience(def: MapDefinition | null, weather: 'rain' | 'snow' | null, night: boolean): void {
    const mix = this.mix;
    if (!mix) return;
    const c = mix.c;
    this.amb?.stop();
    this.amb = null;
    if (!def) return;
    const gains: GainNode[] = [];
    const sources: AudioScheduledSourceNode[] = [];
    const add = (type: BiquadFilterType, f: number, q: number, gain: number, sway = 0) => {
      const l = mix.loop('noise', mix.bus.ambience, type, f, q);
      l.g.gain.setTargetAtTime(gain, c.currentTime, 0.8);
      gains.push(l.g);
      sources.push(l.s);
      if (!sway) return;
      const o = c.createOscillator();
      o.frequency.value = 0.07 + Math.random() * 0.07;
      const k = c.createGain();
      k.gain.value = sway;
      o.connect(k).connect(l.g.gain);
      o.start();
      gains.push(k);
      sources.push(o);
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
    const far = def.indoor ? 'drip' : b === 'harbour' ? 'gull' : night ? 'cricket' : 'bird';
    const id = window.setInterval(() => {
      if (Math.random() < 0.5) return;
      const a = Math.random() * Math.PI * 2;
      const { ear } = mix;
      const at: Vec3 = [ear[0] + Math.cos(a) * 12, ear[1] + 5, ear[2] + Math.sin(a) * 12];
      this.play(`far.${far}`, { pool: 'air', at, gain: 0.05, ref: 12, wet: 0.3, prio: PRIO.detail });
    }, 4200);
    this.amb = {
      stop: () => {
        clearInterval(id);
        for (const g of gains) {
          g.gain.cancelScheduledValues(c.currentTime);
          g.gain.setTargetAtTime(0, c.currentTime, 0.3);
        }
        for (const s of sources) s.stop(c.currentTime + 1.5);
      },
    };
  }
}
