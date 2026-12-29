import { MAGNIFIED } from './AttachmentDefs';
import { clamp, lerp } from '../core/Rng';
import type { Action } from '../core/InputManager';
import type { Stance, WeaponAttachments, WeaponId } from '../core/types';
import { DRAW, FIRST_BOW, isBow, NOCK, RUN, SNAP, type Bow } from './BowDefs';
import { BURST_PAUSE, computeStats, magOf, tierMult, type WeaponStats } from './Gunsmith';
import { defaultAttachments, WEAPON_DEFS } from './WeaponDefs';

export type AttachmentBook = Partial<Record<WeaponId, WeaponAttachments>>;

export interface WeaponSlot {
  id: WeaponId;
  stats: WeaponStats;
  mag: number;
  reserve: number;
  /** How often it was overclocked. Only the night shift does that. */
  tier: number;
  /** Paint that came with the gun, out of the weapon box. Without it the player's own choice counts. */
  skin?: number;
  /** The three parts of a bow. */
  bow?: Bow;
}

export interface Shot {
  weaponId: WeaponId;
  stats: WeaponStats;
  tier: number;
  pellets: number;
  spreadRad: number;
  damageMult: number;
  penetration: number;
  recoilV: number;
  recoilH: number;
  shotIndex: number;
  /** How far a bow was drawn, 0..1. */
  draw?: number;
}

export interface WeaponContext {
  stance: Stance;
  grounded: boolean;
  speed: number;
  fastHands: boolean;
  /** The night shift sells quick hands and a quick trigger in levels: factors that take the place of the two switches. */
  hands?: number;
  rate?: number;
  rapidFire: boolean;
  overdrive: boolean;
  infiniteReserve: boolean;
  canFire: boolean;
}

export interface WeaponInput {
  isDown(a: Action): boolean;
  framePressed(a: Action): boolean;
}

/** The parts of a reload. The view model plays exactly these steps, and a reload can be cancelled before `seat`. */
export type ReloadStage = 'out' | 'in' | 'seat' | 'bolt';
const RELOAD_STAGES: Record<ReloadStage, number> = { out: 0.22, in: 0.55, seat: 0.72, bolt: 0.88 };

/** Seconds until the knife is up, and what is left of the time a gun takes when it comes back from it. */
const KNIFE_UP = 0.1;
const BACK = 0.55;

export class WeaponSystem {
  public slots: WeaponSlot[] = [];
  public active = 0;
  /** The knife is out instead of the gun in the active slot. */
  public knife = false;
  /** Slot used before this one, 2 is the knife. */
  private last = 1;
  public ads = 0;
  public reloading = false;
  public reloadT = 0;
  public reloadEmpty = false;
  public raise = 1;
  /** The gun comes back from the knife: it was never far away. */
  private back = false;
  /** Bloom in degrees from sustained fire. */
  public bloom = 0;
  /** How far the string of a bow is drawn. */
  public draw = 0;
  /** Seconds since the last shot. */
  public sinceShot = 9;

  private reloadDur = 2;
  private reloadLoaded = false;
  private cooldown = 0;
  private burstLeft = 0;
  private sprayIndex = 0;
  private pendingSemi = 0;
  /** Somebody wants an arrow to go. */
  private wish = false;
  /** The arrow was put back, the trigger has to come up first. */
  private eased = false;

  public onChange?: (slot: WeaponSlot) => void;
  public onReloadStage?: (stage: ReloadStage | 'start' | 'cancel', empty: boolean) => void;
  public onDry?: () => void;

  get slot(): WeaponSlot {
    return this.slots[this.active];
  }
  get stats(): WeaponStats {
    return this.slot.stats;
  }
  get reloadProgress(): number {
    return this.reloading ? clamp(this.reloadT / this.reloadDur, 0, 1) : 0;
  }
  get magnified(): boolean {
    return MAGNIFIED.has(this.stats.attachments.optic);
  }
  get scoped(): boolean {
    return this.magnified && this.ads > 0.88;
  }

  equip(ids: WeaponId[], book: AttachmentBook): void {
    this.slots = ids.map((id) => makeSlot(id, book[id]));
    this.active = 0;
    this.knife = false;
    this.last = ids.length > 1 ? 1 : 2;
    this.interrupt();
    this.raise = 0;
    this.onChange?.(this.slot);
  }
  /** Night shift: a new gun goes to the empty second slot. With two of them it replaces the one in the hands. */
  take(id: WeaponId, skin?: number): void {
    if (this.slots.length !== 1) return this.replaceActive(id, {}, skin);
    this.slots.push({ ...makeSlot(id), skin });
    this.select(1);
    this.last = 0;
  }
  /** Swaps the weapon in the active slot and keeps the other one. */
  replaceActive(id: WeaponId, book: AttachmentBook, skin?: number): void {
    this.slots[this.active] = { ...makeSlot(id, book[id]), skin };
    this.interrupt();
    this.raise = 0;
    this.onChange?.(this.slot);
  }
  select(i: number): void {
    if ((i === this.active && !this.knife) || !this.slots[i]) return;
    this.last = this.knife ? 2 : this.active;
    this.back = this.knife;
    this.knife = false;
    this.active = i;
    this.interrupt();
    this.raise = 0;
    this.ads = 0;
    this.onChange?.(this.slot);
  }
  drawKnife(): void {
    if (this.knife || !this.slots.length) return;
    this.last = this.active;
    this.knife = true;
    this.interrupt();
    this.raise = 0;
    this.ads = 0;
  }
  /** Back to whatever was in the hands before. */
  swapLast(): void {
    if (this.last === 2) this.drawKnife();
    else this.select(this.last);
  }
  /** New parts for the bow, wherever it is carried. */
  string(bow: Bow | null): void {
    for (const s of this.slots) if (isBow(s.id)) s.bow = bow ? { ...bow } : FIRST_BOW;
    if (this.slots.length && isBow(this.slot.id) && !this.knife) this.onChange?.(this.slot);
  }
  magCap(s: WeaponSlot): number {
    return magOf(s.stats, s.tier);
  }
  refill(): void {
    for (const s of this.slots) {
      s.mag = this.magCap(s);
      s.reserve = this.magCap(s) * s.stats.base.reserveMags;
    }
    this.interrupt();
  }
  /** Ammunition from a fallen opponent, `share` of a magazine. */
  scavenge(share = 1): void {
    const s = this.slot;
    const cap = this.magCap(s);
    s.reserve = Math.min(cap * s.stats.base.reserveMags, s.reserve + Math.max(1, Math.round(cap * share)));
  }
  /** One shot was for free: it goes back into the magazine, or to the spare ones when that is full. */
  giveBack(id: WeaponId): void {
    const s = this.slots.find((x) => x.id === id);
    if (!s) return;
    const cap = this.magCap(s);
    if (s.mag < cap) s.mag++;
    else s.reserve = Math.min(cap * s.stats.base.reserveMags, s.reserve + 1);
  }
  /** Puts the gun in the hands on a tier, by default the next one, and fills it. */
  overclock(tier = this.slot.tier + 1): number {
    const s = this.slot;
    s.tier = tier;
    s.mag = this.magCap(s);
    s.reserve = this.magCap(s) * s.stats.base.reserveMags;
    this.interrupt();
    this.onChange?.(s);
    return s.tier;
  }

  update(dt: number, input: WeaponInput, ctx: WeaponContext): Shot | null {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.sinceShot += dt;
    this.pendingSemi = Math.max(0, this.pendingSemi - dt);
    this.bloom = Math.max(0, this.bloom - dt * (this.sinceShot > 0.12 ? 9 : 2.5));
    if (this.sinceShot > 0.28) this.sprayIndex = Math.max(0, this.sprayIndex - dt * 26);

    if (input.framePressed('slot1')) this.select(0);
    if (input.framePressed('slot2')) this.select(1);
    if (input.framePressed('slot3')) this.drawKnife();
    if (input.framePressed('swap')) this.swapLast();

    const s = this.slot;
    const st = s.stats;
    const handling = (ctx.hands ?? (ctx.fastHands ? 1.35 : 1)) * (ctx.overdrive ? 1.2 : 1);
    const up = this.knife ? KNIFE_UP : (0.2 + st.base.inertia * 0.28) * (this.back ? BACK : 1);
    this.raise = Math.min(1, this.raise + (dt * handling) / up);
    if (this.raise >= 1) this.back = false;

    if (this.knife) {
      this.pendingSemi = 0;
      return null;
    }
    if (isBow(s.id)) return this.bend(dt, dt * handling, s, input, ctx);
    if (input.framePressed('reload')) this.startReload(ctx);
    if (this.reloading) this.tickReload(dt * handling, ctx);

    const wantsAds = input.isDown('ads') && this.raise > 0.3 && !(this.reloading && !this.reloadLoaded);
    this.ads = clamp(this.ads + ((wantsAds ? 1 : -1.25) * dt * 1000 * handling) / st.adsMs, 0, 1);

    const mode = st.base.fireMode;
    // A click just before the weapon is ready still counts
    if (input.framePressed('fire')) this.pendingSemi = 0.09;
    const trigger = this.burstLeft > 0 || (mode === 'auto' ? input.isDown('fire') : this.pendingSemi > 0);
    if (!trigger || !ctx.canFire || this.cooldown > 0 || this.raise < 1) return null;
    if (s.mag <= 0) {
      if (this.pendingSemi > 0 || input.framePressed('fire')) this.onDry?.();
      this.pendingSemi = 0;
      this.burstLeft = 0;
      this.startReload(ctx);
      return null;
    }
    if (this.reloading) {
      if (!this.reloadLoaded) {
        this.reloading = false;
        this.onReloadStage?.('cancel', false);
      } else return null;
    }
    this.pendingSemi = 0;
    return this.fire(s, ctx);
  }

  /** A bow: hold to draw, let go to shoot. A Runner draws by itself on the move and goes off as soon as it is ready. */
  private bend(dt: number, quick: number, s: WeaponSlot, input: WeaponInput, ctx: WeaponContext): Shot | null {
    this.ads = clamp(this.ads + ((input.isDown('ads') && this.raise > 0.3 ? 1 : -1.25) * quick * 1000) / s.stats.adsMs, 0, 1);
    const held = input.isDown('fire');
    if (input.framePressed('fire')) {
      this.wish = true;
      this.eased = false;
      if (s.mag <= 0) this.onDry?.();
    }
    if (input.framePressed('reload')) {
      this.eased = true;
      this.wish = false;
    }
    if (held && !this.eased) this.wish = true;
    if (s.mag <= 0 || this.eased) this.wish = false;
    const { grip } = s.bow ?? FIRST_BOW;
    const rate = ctx.rate ?? (ctx.rapidFire ? 1.25 : 1);
    const runner = grip === 'runner';
    const legs = runner && s.mag > 0 ? clamp((ctx.speed - RUN.least) / (RUN.full - RUN.least), 0, 1) : 0;
    if (this.cooldown > 0 || this.raise < 1) this.draw = Math.max(0, this.draw - dt * 6);
    else if (this.wish && ctx.canFire) this.draw = Math.min(1, this.draw + (dt * rate) / (legs > 0.5 ? RUN.time : DRAW[grip]));
    else if (legs > this.draw) this.draw = Math.min(legs, this.draw + (dt * rate) / RUN.time);
    else this.draw = Math.max(legs, this.draw - dt * 4);
    if (!this.wish || !ctx.canFire || this.cooldown > 0 || this.raise < 1) return null;
    if (runner ? this.draw < 0.98 && (held || this.draw < SNAP) : held || this.draw < SNAP) return null;
    const { draw } = this;
    const shot = this.fire(s, ctx);
    // A bow is steady on the move, but only a full draw is exact
    const loose = s.stats.hipDeg * (1 + 2.5 * (1 - draw)) * (1 - this.ads) + s.stats.adsDeg;
    this.draw = 0;
    this.wish = held && runner;
    this.cooldown = NOCK / rate;
    return { ...shot, spreadRad: (loose * Math.PI) / 180, draw };
  }

  private fire(s: WeaponSlot, ctx: WeaponContext): Shot {
    const st = s.stats;
    const mode = st.base.fireMode;
    s.mag--;
    const gap = 60 / (st.rpm * (ctx.rate ?? (ctx.rapidFire ? 1.25 : 1)));
    this.cooldown = gap;
    if (mode === 'burst') {
      this.burstLeft = this.burstLeft > 0 ? this.burstLeft - 1 : 2;
      if (s.mag === 0) this.burstLeft = 0;
      if (this.burstLeft === 0) this.cooldown = gap + BURST_PAUSE;
    }
    const i = Math.floor(this.sprayIndex);
    const p = st.base.pattern;
    const half = p.length >> 1;
    const side = i < p.length ? p[i] : p[half + ((i - p.length) % (p.length - half))];
    // Strong first kick, then a steadier climb: the start of a spray is what players learn to pull down
    const climb = i === 0 ? 1.25 : i < 6 ? 1.05 : 0.72;
    this.sprayIndex += 1;
    this.sinceShot = 0;

    const moving =
      ctx.stance === 'tac_sprint'
        ? 1.3
        : ctx.stance === 'dive'
          ? 0.6
          : ctx.stance === 'slide' || ctx.stance === 'wallrun'
            ? 0.4
            : ctx.stance === 'crouch'
              ? 0.1
              : Math.min(0.6, ctx.speed * 0.07);
    const hip = st.hipDeg + moving + this.bloom + (ctx.grounded ? 0 : 0.5);
    const aimed = st.adsDeg + this.bloom * 0.05 + (ctx.grounded ? 0 : 0.35);
    const spread = lerp(hip, aimed, this.ads);
    this.bloom = Math.min(st.hipDeg * 0.9, this.bloom + st.hipDeg * 0.14);
    const steady = (1 - this.ads * 0.18) * (ctx.stance === 'crouch' ? 0.85 : 1);
    const shot: Shot = {
      weaponId: s.id,
      stats: st,
      tier: s.tier,
      pellets: st.base.pellets,
      spreadRad: (spread * Math.PI) / 180,
      damageMult: tierMult(s.tier),
      penetration: st.base.penetration + (s.tier > 0 ? 1 : 0),
      recoilV: st.recoilV * climb * steady,
      recoilH: st.recoilH * side * steady,
      shotIndex: i,
    };
    if (s.mag === 0) this.startReload(ctx);
    return shot;
  }

  private startReload(ctx: WeaponContext): void {
    const s = this.slot;
    if (this.reloading || this.raise < 1 || isBow(s.id)) return;
    if (!ctx.infiniteReserve && s.reserve <= 0) return;
    const cap = this.magCap(s);
    if (s.mag >= cap + (s.mag > 0 ? 1 : 0)) return;
    this.reloadEmpty = s.mag === 0;
    this.reloadDur = s.stats.reloadSec * (this.reloadEmpty ? 1 : 0.78);
    this.reloadT = 0;
    this.reloadLoaded = false;
    this.reloading = true;
    this.onReloadStage?.('start', this.reloadEmpty);
  }

  private tickReload(dt: number, ctx: WeaponContext): void {
    const before = this.reloadT / this.reloadDur;
    this.reloadT += dt;
    const now = this.reloadT / this.reloadDur;
    for (const k of Object.keys(RELOAD_STAGES) as ReloadStage[]) {
      const at = RELOAD_STAGES[k];
      if (before < at && now >= at) {
        if (k === 'bolt' && !this.reloadEmpty) continue;
        if (k === 'seat') this.load(ctx);
        this.onReloadStage?.(k, this.reloadEmpty);
      }
    }
    if (now >= 1) this.reloading = false;
  }

  private load(ctx: WeaponContext): void {
    const s = this.slot;
    const target = this.magCap(s) + (this.reloadEmpty ? 0 : 1);
    const need = target - s.mag;
    if (ctx.infiniteReserve) s.mag = target;
    else {
      const take = Math.min(need, s.reserve);
      s.mag += take;
      s.reserve -= take;
    }
    this.reloadLoaded = true;
  }

  private interrupt(): void {
    this.reloading = false;
    this.reloadLoaded = false;
    this.reloadT = 0;
    this.burstLeft = 0;
    this.sprayIndex = 0;
    this.pendingSemi = 0;
    this.bloom = 0;
    this.draw = 0;
    this.wish = false;
  }
}

export function makeSlot(id: WeaponId, att?: WeaponAttachments): WeaponSlot {
  const stats = computeStats(id, att ?? defaultAttachments(id));
  return { id, stats, mag: stats.magSize, reserve: stats.magSize * WEAPON_DEFS[id].reserveMags, tier: 0 };
}
