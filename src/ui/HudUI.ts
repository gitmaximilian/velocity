import type { GameMode, KillEventData, PlayerStance } from '../core/EventBus';
import type { TutorialHudInfo } from '../tutorial/TutorialDirector';
import type { ComputedWeaponStats } from '../weapons/Gunsmith';
import type { PlayerPerks } from '../zombies/ZombiesDirector';
import { MinimapUI } from './MinimapUI';

export interface HudUpdateState {
  mode: GameMode;
  hp: number;
  maxHp: number;
  isDowned: boolean;
  evadeReadyRatio: number;
  uavActive: boolean;
  specialistActive: boolean;
  perks: PlayerPerks;
  weaponStats: ComputedWeaponStats;
  ammoInMag: number;
  reserveAmmo: number;
  infiniteReserve: boolean;
  papTier: number;
  isReloading: boolean;
  reloadProgress: number;
  adsAlpha: number;
  sniperScopeActive: boolean;
  speedKmh: number;
  bhopChain: number;
  stance: PlayerStance;
  topLeftLabel: string;
  topLeftValue: string;
  topMidLabel: string;
  topMidValue: string;
  topRightLabel: string;
  topRightValue: string;
  promptText: string | null;
  promptAffordable: boolean;
  powerUpBanner: string | null;
  tutorialInfo?: TutorialHudInfo | null;
}

export class HudUI {
  public root: HTMLDivElement;
  public minimap: MinimapUI;

  private topLeftVal: HTMLElement;
  private topLeftLbl: HTMLElement;
  private topMidVal: HTMLElement;
  private topMidLbl: HTMLElement;
  private topRightVal: HTMLElement;
  private topRightLbl: HTMLElement;

  private hpValEl: HTMLElement;
  private hpFillEl: HTMLElement;
  private leftBadgesEl: HTMLElement;
  private evadeTextEl: HTMLElement;

  private weaponNameEl: HTMLElement;
  private weaponTagsEl: HTMLElement;
  private ammoEl: HTMLElement;
  private reloadHintEl: HTMLElement;

  private crosshairEl: HTMLElement;
  private hitmarkerEl: HTMLElement;
  private speedPillEl: HTMLElement;
  private promptEl: HTMLElement;
  private powerupEl: HTMLElement;
  private tutorialCardEl: HTMLElement;
  private scopeOverlayEl: HTMLElement;
  private damageVignetteEl: HTMLElement;
  private speedLinesEl: HTMLElement;
  private killfeedEl: HTMLElement;
  private pointsPopupEl: HTMLElement;

  private hitmarkerTimer = 0;
  private damageFlash = 0;
  private pointsPopupTimer = 0;
  private killfeedItems: { el: HTMLElement; ttl: number }[] = [];

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hud-root hidden';
    this.root.innerHTML = `
      <div class="damage-vignette"></div>
      <div class="speed-lines-overlay"></div>
      <div class="sniper-scope-overlay hidden"></div>

      <div class="hud-minimap hud-glass">
        <canvas id="minimap-canvas"></canvas>
      </div>

      <div class="hud-top-center hud-glass">
        <div class="hud-top-stat"><span class="hud-top-val" data-k="tl-v">0</span><span class="hud-top-lbl" data-k="tl-l">KILLS</span></div>
        <div class="hud-top-stat"><span class="hud-top-val" data-k="tm-v">03:00</span><span class="hud-top-lbl" data-k="tm-l">ZEIT</span></div>
        <div class="hud-top-stat"><span class="hud-top-val" data-k="tr-v">0</span><span class="hud-top-lbl" data-k="tr-l">SERIE</span></div>
      </div>

      <div class="hud-killfeed"></div>
      <div class="points-popup hidden"></div>
      <div class="powerup-banner hidden"></div>
      <div class="tutorial-hud-card hud-glass hidden" id="hud-tutorial-card"></div>

      <div class="crosshair-wrap">
        <div class="ch-tick ch-top"></div>
        <div class="ch-tick ch-bottom"></div>
        <div class="ch-tick ch-left"></div>
        <div class="ch-tick ch-right"></div>
      </div>

      <div class="hitmarker"><span></span><span></span><span></span><span></span></div>

      <div class="speed-pill hud-glass">
        <span data-k="speed">0 km/h</span>
        <span style="opacity:0.45">·</span>
        <span data-k="stance" style="color:var(--accent)">BEREIT</span>
      </div>

      <div class="interact-prompt hud-glass hidden"></div>

      <div class="hud-dock-left hud-glass" id="hud-dock-left">
        <div class="dock-row">
          <span class="mono" style="font-size:24px;font-weight:700;line-height:1" data-k="hp">100</span>
          <span class="mono hud-muted" style="font-size:11px" data-k="evade">EVADE BEREIT</span>
        </div>
        <div class="hp-bar-track"><div class="hp-bar-fill" style="width:100%"></div></div>
        <div class="perk-row" data-k="badges"></div>
      </div>

      <div class="hud-dock-right hud-glass" id="hud-dock-right">
        <div class="dock-row">
          <span style="font-size:13px;font-weight:700;letter-spacing:0.03em" data-k="wname">M4A1 Tactical</span>
          <span class="mono hud-muted" style="font-size:10px" data-k="reload">[1-6 · R]</span>
        </div>
        <div class="dock-row" style="align-items:center">
          <div class="perk-row" style="overflow:hidden;white-space:nowrap;min-width:0" data-k="wtags"></div>
          <span class="mono" style="font-size:21px;font-weight:700;line-height:1;white-space:nowrap;flex-shrink:0" data-k="ammo">30 | ∞</span>
        </div>
      </div>
    `;
    container.appendChild(this.root);

    this.minimap = new MinimapUI(this.root.querySelector('#minimap-canvas') as HTMLCanvasElement);
    this.topLeftVal = this.root.querySelector('[data-k="tl-v"]')!;
    this.topLeftLbl = this.root.querySelector('[data-k="tl-l"]')!;
    this.topMidVal = this.root.querySelector('[data-k="tm-v"]')!;
    this.topMidLbl = this.root.querySelector('[data-k="tm-l"]')!;
    this.topRightVal = this.root.querySelector('[data-k="tr-v"]')!;
    this.topRightLbl = this.root.querySelector('[data-k="tr-l"]')!;

    this.hpValEl = this.root.querySelector('[data-k="hp"]')!;
    this.hpFillEl = this.root.querySelector('.hp-bar-fill')!;
    this.leftBadgesEl = this.root.querySelector('[data-k="badges"]')!;
    this.evadeTextEl = this.root.querySelector('[data-k="evade"]')!;

    this.weaponNameEl = this.root.querySelector('[data-k="wname"]')!;
    this.weaponTagsEl = this.root.querySelector('[data-k="wtags"]')!;
    this.ammoEl = this.root.querySelector('[data-k="ammo"]')!;
    this.reloadHintEl = this.root.querySelector('[data-k="reload"]')!;

    this.crosshairEl = this.root.querySelector('.crosshair-wrap')!;
    this.hitmarkerEl = this.root.querySelector('.hitmarker')!;
    this.speedPillEl = this.root.querySelector('.speed-pill')!;
    this.promptEl = this.root.querySelector('.interact-prompt')!;
    this.powerupEl = this.root.querySelector('.powerup-banner')!;
    this.tutorialCardEl = this.root.querySelector('#hud-tutorial-card')!;
    this.scopeOverlayEl = this.root.querySelector('.sniper-scope-overlay')!;
    this.damageVignetteEl = this.root.querySelector('.damage-vignette')!;
    this.speedLinesEl = this.root.querySelector('.speed-lines-overlay')!;
    this.killfeedEl = this.root.querySelector('.hud-killfeed')!;
    this.pointsPopupEl = this.root.querySelector('.points-popup')!;
  }

  setVisible(visible: boolean, nightTheme = false): void {
    this.root.classList.toggle('hidden', !visible);
    this.root.classList.toggle('night-theme', nightTheme);
  }

  triggerHitmarker(isHeadshot: boolean): void {
    this.hitmarkerEl.classList.toggle('head', isHeadshot);
    this.hitmarkerEl.classList.add('show');
    this.hitmarkerTimer = 0.14;
  }

  triggerDamageFlash(): void {
    this.damageFlash = 1.0;
  }

  showPointsDelta(delta: number, reason: string): void {
    if (delta === 0) return;
    const sign = delta > 0 ? '+' : '';
    this.pointsPopupEl.textContent = `${sign}${delta} ${reason}`.trim();
    this.pointsPopupEl.classList.remove('hidden');
    this.pointsPopupTimer = 1.1;
  }

  pushKillfeed(ev: KillEventData): void {
    const item = document.createElement('div');
    item.className = 'killfeed-item hud-glass';
    const hs = ev.isHeadshot ? ' · <span style="color:var(--accent)">HEAD</span>' : '';
    item.innerHTML = `<span>${ev.killerName}</span> <span class="hud-muted">[${ev.weaponName}]</span> <span>${ev.victimName}</span>${hs}`;
    this.killfeedEl.prepend(item);
    this.killfeedItems.unshift({ el: item, ttl: 4.0 });
    while (this.killfeedItems.length > 3) {
      const removed = this.killfeedItems.pop();
      removed?.el.remove();
    }
  }

  update(dt: number, s: HudUpdateState): void {
    if (this.hitmarkerTimer > 0) {
      this.hitmarkerTimer -= dt;
      if (this.hitmarkerTimer <= 0) this.hitmarkerEl.classList.remove('show');
    }

    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
      this.damageVignetteEl.style.boxShadow = `inset 0 0 95px rgba(255, 45, 25, ${(this.damageFlash * 0.55).toFixed(2)})`;
    }

    if (this.pointsPopupTimer > 0) {
      this.pointsPopupTimer -= dt;
      if (this.pointsPopupTimer <= 0) this.pointsPopupEl.classList.add('hidden');
    }

    for (let i = this.killfeedItems.length - 1; i >= 0; i--) {
      this.killfeedItems[i].ttl -= dt;
      if (this.killfeedItems[i].ttl <= 0) {
        this.killfeedItems[i].el.remove();
        this.killfeedItems.splice(i, 1);
      }
    }

    // Top bar
    this.topLeftVal.textContent = s.topLeftValue;
    this.topLeftLbl.textContent = s.topLeftLabel;
    this.topMidVal.textContent = s.topMidValue;
    this.topMidLbl.textContent = s.topMidLabel;
    this.topRightVal.textContent = s.topRightValue;
    this.topRightLbl.textContent = s.topRightLabel;

    // Bottom-Left Dock
    this.hpValEl.textContent = s.isDowned ? 'DOWNED' : `${Math.ceil(s.hp)}`;
    this.hpFillEl.style.width = `${Math.max(0, Math.min(100, (s.hp / s.maxHp) * 100))}%`;
    this.evadeTextEl.textContent =
      s.evadeReadyRatio >= 0.99 ? 'EVADE [E]' : `EVADE ${Math.round(s.evadeReadyRatio * 100)}%`;

    const badges: string[] = [];
    if (s.uavActive) badges.push('<span class="badge-chip cyan">UAV</span>');
    if (s.specialistActive) badges.push('<span class="badge-chip">OVERDRIVE</span>');
    if (s.perks.jugger) badges.push('<span class="badge-chip">JUG</span>');
    if (s.perks.speed) badges.push('<span class="badge-chip">SPD</span>');
    if (s.perks.doubleTap) badges.push('<span class="badge-chip">2X</span>');
    if (s.perks.staminUp) badges.push('<span class="badge-chip cyan">STM</span>');
    this.leftBadgesEl.innerHTML = badges.join('') || '<span class="hud-muted" style="font-size:10px">QUICK-FIX AKTIV</span>';

    // Bottom-Right Dock
    const papStr = s.papTier > 0 ? ` · PaP ${'I'.repeat(s.papTier)}` : '';
    this.weaponNameEl.textContent = `${s.weaponStats.base.name}${papStr}`;
    this.reloadHintEl.textContent = s.isReloading
      ? `NACHLADEN ${Math.round(s.reloadProgress * 100)}%`
      : '[1-6 · R]';
    this.ammoEl.textContent = s.infiniteReserve
      ? `${s.ammoInMag} | ∞`
      : `${s.ammoInMag} | ${s.reserveAmmo}`;
    this.weaponTagsEl.innerHTML = s.weaponStats.shortTags
      .slice(0, 2)
      .map((t) => `<span class="badge-chip">${t}</span>`)
      .join('');

    // Crosshair hides cleanly during 3D ADS so player looks purely through the 3D optic!
    this.crosshairEl.style.opacity = `${Math.max(0, 1 - s.adsAlpha * 1.4).toFixed(2)}`;
    const spreadPx = Math.min(26, 5 + s.weaponStats.hipSpreadDeg * 2.5 + (s.speedKmh > 30 ? 5 : 0));
    (this.crosshairEl.children[0] as HTMLElement).style.top = `${-spreadPx - 9}px`;
    (this.crosshairEl.children[1] as HTMLElement).style.top = `${spreadPx}px`;
    (this.crosshairEl.children[2] as HTMLElement).style.left = `${-spreadPx - 9}px`;
    (this.crosshairEl.children[3] as HTMLElement).style.left = `${spreadPx}px`;

    // Sniper 5.5x Scope Overlay (only when ADS zoom is enabled; otherwise look purely through the 3D scope lens!)
    this.scopeOverlayEl.classList.toggle('hidden', !s.sniperScopeActive);

    // THE FINALS / Mirror's Edge peripheral speed-lines during high-speed bhop / slide / dive
    const speedRatio = Math.max(0, Math.min(1, (s.speedKmh - 38) / 36));
    this.speedLinesEl.style.opacity = `${(speedRatio * 0.65).toFixed(2)}`;

    // Speed & Omnimovement Stance Pill
    const stanceLabels: Record<PlayerStance, string> = {
      stand: 'BEREIT',
      sprint: '360° SPRINT',
      tac_sprint: 'TAC-SPRINT',
      slide: 'OMNI-SLIDE',
      dive: 'COMBAT DIVE',
      downed: 'LAST STAND',
    };
    this.speedPillEl.querySelector('[data-k="speed"]')!.textContent = `${Math.round(s.speedKmh)} km/h`;
    this.speedPillEl.querySelector('[data-k="stance"]')!.textContent =
      s.bhopChain >= 2 ? `CS-BHOP ×${s.bhopChain}` : stanceLabels[s.stance];

    // Tutorial Objective Coach Card
    if (s.tutorialInfo) {
      const ti = s.tutorialInfo;
      this.tutorialCardEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;font-weight:700">
          <span class="mono" style="color:var(--accent)">TUTORIAL · SCHRITT ${ti.stepIndex} / ${ti.totalSteps}</span>
          <span class="mono hud-muted">[N] Überspringen · ${ti.progressText}</span>
        </div>
        <div style="font-size:15px;font-weight:700">${ti.title}</div>
        <div style="font-size:12px;line-height:1.4;opacity:0.9">${ti.instructionHtml}</div>
        <div class="hp-bar-track" style="height:5px"><div class="hp-bar-fill" style="width:${Math.round(ti.progressRatio * 100)}%"></div></div>
      `;
      this.tutorialCardEl.classList.remove('hidden');
    } else {
      this.tutorialCardEl.classList.add('hidden');
    }

    // Interactive Prompt ([F] Buy / Revive)
    if (s.promptText) {
      this.promptEl.textContent = s.promptText;
      this.promptEl.style.opacity = s.promptAffordable ? '1' : '0.68';
      this.promptEl.classList.remove('hidden');
    } else {
      this.promptEl.classList.add('hidden');
    }

    // Power-Up Banner (shift down slightly if tutorial card is active)
    if (s.powerUpBanner && !s.tutorialInfo) {
      this.powerupEl.textContent = s.powerUpBanner;
      this.powerupEl.classList.remove('hidden');
    } else {
      this.powerupEl.classList.add('hidden');
    }
  }
}
