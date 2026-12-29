import type { WeaponClass } from '../weapons/WeaponDefs';
import { clamp } from '../core/Rng';
import { h, toggle, Var } from './dom';

/** What the own hands and feet are doing. Everything the crosshair shows follows from it. */
export interface AimFrame {
  on: boolean;
  style: 'dynamic' | 'static' | 'dot';
  /** Knife and bow have a shape of their own. */
  shape: WeaponClass | 'knife' | 'bow';
  /** Half the opening in pixels: where shots from the hip really go. */
  spread: number;
  /** Metres per second. */
  speed: number;
  sprint: 0 | 1 | 2;
  air: boolean;
  slide: boolean;
  crouch: boolean;
  /** 0 from the hip, 1 looking through the sight. */
  ads: number;
  /** Way through the reload in 0..1, null while the gun is ready. */
  reload: number | null;
  sinceShot: number;
  /** Share of the magazine that is left. */
  mag: number;
  foe: boolean;
}
export interface AimLook {
  gap: number;
  len: number;
  /** Opacity of the upright and of the level lines, and of the point. */
  up: number;
  side: number;
  dot: number;
  /** Degrees the whole thing leans. */
  tilt: number;
}
/** Length of the lines. The shapes themselves are in the style sheet. */
const LEN: Record<AimFrame['shape'], number> = {
  ar: 8,
  smg: 6,
  lmg: 12,
  shotgun: 2,
  dmr: 7,
  sniper: 10,
  pistol: 6,
  wonder: 8,
  knife: 4,
  bow: 9,
};
/** A gun held low in a sprint cannot fire yet, so its crosshair is not all there either. */
const LOW = [1, 0.5, 0.28] as const;

/** Where everything wants to be. Pure, so the rules can be tested; the movement in between is up to `Crosshair`. */
export function aimLook(f: AimFrame): AimLook {
  const still = f.style !== 'dynamic';
  // The sight takes over: the lines run together and are gone just before it is up
  const open = f.shape === 'bow' ? 1 : clamp(1 - f.ads / 0.45, 0, 1);
  const show = f.reload !== null ? 0 : open;
  const low = LOW[f.sprint];
  const kick = still ? 0 : 7 * Math.exp(-Math.max(0, f.sinceShot) * 16);
  const move = still ? 0 : Math.min(8, f.speed * 0.45) + (f.air ? 8 : 0) + f.sprint * 5 - (f.crouch && !f.air ? 2 : 0);
  const gap = still ? 7 : 4 + (f.spread + move + kick) * (f.foe ? 0.85 : 1);
  return {
    gap: clamp(gap, 3, 90) * (0.35 + 0.65 * open),
    len: LEN[f.shape] * (still ? 1 : f.air ? 0.7 : f.sprint ? 0.8 : 1),
    up: show * (f.sprint && !still ? 0 : 1),
    side: show * low,
    dot: f.reload !== null ? 0.45 : open * (f.sprint === 2 ? 0.6 : 1),
    tilt: !still && f.slide ? 16 : 0,
  };
}

/** The four lines, the point and the ring of the reload. */
export function crossParts(): HTMLElement {
  const box = h('div', { class: 'cross', 'aria-hidden': 'true' });
  for (let i = 0; i < 5; i++) box.append(h('i', null));
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '-16 -16 32 32');
  ring.innerHTML = '<circle class="rim" r="13"/><circle r="13" pathLength="1"/>';
  box.append(ring);
  return box;
}

export class Crosshair {
  public readonly el = crossParts();
  private now: AimLook = { gap: 20, len: 8, up: 0, side: 0, dot: 0, tilt: 0 };
  private vars = {
    gap: new Var(this.el, '--gap', 'px', 0.25),
    len: new Var(this.el, '--len', 'px', 0.1),
    up: new Var(this.el, '--up', '', 0.02),
    side: new Var(this.el, '--side', '', 0.02),
    dot: new Var(this.el, '--dot', '', 0.02),
    tilt: new Var(this.el, '--tilt', 'deg', 0.3),
  };
  private ring = new Var(this.el, '--ring', '', 0.01);
  private cls = '';

  frame(f: AimFrame, color: string, dt: number): void {
    if (this.el.hidden === f.on) this.el.hidden = !f.on;
    if (!f.on) return;
    const cls = `cross ${f.style} c-${color} s-${f.shape}`;
    if (cls !== this.cls) this.el.className = this.cls = cls;
    const to = aimLook(f);
    // Opens at once, closes softly: a shot has to be felt, calm comes back by itself
    for (const k of Object.keys(to) as (keyof AimLook)[]) {
      const quick = k === 'gap' && to.gap > this.now.gap ? 45 : 18;
      this.now[k] += (to[k] - this.now[k]) * (1 - Math.exp(-dt * quick));
      this.vars[k].set(this.now[k]);
    }
    toggle(this.el, 'refill', f.reload !== null);
    if (f.reload !== null) this.ring.set(f.reload);
    toggle(this.el, 'foe', f.foe);
    toggle(this.el, 'low', f.mag <= 0.25 && f.shape !== 'knife' && f.shape !== 'bow');
  }
}
