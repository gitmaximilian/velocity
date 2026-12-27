import type {
  Difficulty,
  GameMode,
  MapId,
  MatchSummaryData,
  MpSubMode,
  WeaponId,
} from '../core/EventBus';
import type { PersonalRecords, UserSettings, WeaponLoadouts } from '../core/Storage';
import { MAP_DEFS, MAP_ORDER } from '../maps';
import type { LobbyConfig } from '../net/NetProtocol';
import { NetworkManager } from '../net/NetworkManager';
import { Gunsmith } from '../weapons/Gunsmith';
import { WEAPON_DEFS, WEAPON_ORDER } from '../weapons/WeaponDefs';
import { GunsmithUI } from './GunsmithUI';
import { LobbyUI } from './LobbyUI';

export type MenuTab = 'play' | 'tutorial' | 'gunsmith' | 'lobby';

export interface MenuCallbacks {
  onStartMatch: (cfg: LobbyConfig, primaryWeapon: WeaponId) => void;
  onStartTutorial: (startStep: number) => void;
  onMapPreviewChanged: (mapId: MapId, isZombies: boolean) => void;
  onSettingsChanged: (settings: UserSettings) => void;
  onLoadoutsChanged: (weaponId: WeaponId, loadouts: WeaponLoadouts) => void;
  onResumeMatch: () => void;
  onQuitToMenu: () => void;
  onQuickWeaponPick: (weaponId: WeaponId) => void;
}

export class MenuUI {
  public root: HTMLDivElement;
  public activeTab: MenuTab = 'play';
  public draftConfig: LobbyConfig = {
    mapId: 'shoot_house',
    mode: 'tactical_mp',
    mpSubMode: 'ffa',
    difficulty: 'mercenary',
    botCount: 5,
  };
  public primaryWeapon: WeaponId = 'm4a1';

  private settings: UserSettings;
  private loadouts: WeaponLoadouts;
  private records: PersonalRecords;
  private callbacks: MenuCallbacks;

  private contentEl: HTMLDivElement;
  private gunsmithUI: GunsmithUI;
  private lobbyUI: LobbyUI;
  private modalHost: HTMLDivElement;

  constructor(
    container: HTMLElement,
    net: NetworkManager,
    settings: UserSettings,
    loadouts: WeaponLoadouts,
    records: PersonalRecords,
    callbacks: MenuCallbacks
  ) {
    this.settings = settings;
    this.loadouts = loadouts;
    this.records = records;
    this.callbacks = callbacks;

    this.root = document.createElement('div');
    this.root.className = 'menu-shell';
    this.root.innerHTML = `
      <header class="menu-topbar">
        <div class="brand">
          <span class="brand-dot"></span>
          <span>VELOCITY</span>
          <span class="brand-sub">ALPINE TACTICAL</span>
        </div>
        <nav class="nav-tabs" role="tablist">
          <button class="nav-tab active" data-tab="play">SPIELEN</button>
          <button class="nav-tab" data-tab="tutorial">TUTORIAL</button>
          <button class="nav-tab" data-tab="gunsmith">WAFFENSCHMIED</button>
          <button class="nav-tab" data-tab="lobby">4ER-LOBBY</button>
        </nav>
        <div class="topbar-right">
          <button class="icon-btn" id="btn-open-settings">EINSTELLUNGEN</button>
        </div>
      </header>
      <main class="menu-content"></main>
    `;
    container.appendChild(this.root);

    this.contentEl = this.root.querySelector('.menu-content') as HTMLDivElement;
    this.modalHost = document.createElement('div');
    container.appendChild(this.modalHost);

    this.gunsmithUI = new GunsmithUI(loadouts, (wid, updated) => {
      this.primaryWeapon = wid;
      this.loadouts = updated;
      this.callbacks.onLoadoutsChanged(wid, updated);
    });

    this.lobbyUI = new LobbyUI(
      net,
      () => this.settings.playerName,
      () => this.primaryWeapon,
      () => this.draftConfig,
      (cfg) => {
        this.draftConfig = cfg;
        this.callbacks.onMapPreviewChanged(cfg.mapId, cfg.mode === 'zombies');
      }
    );

    this.root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setTab((btn as HTMLElement).dataset.tab as MenuTab);
      });
    });

    this.root.querySelector('#btn-open-settings')?.addEventListener('click', () => {
      this.showSettingsModal();
    });

    this.renderCurrentTab();
  }

  setRecords(records: PersonalRecords): void {
    this.records = records;
    if (this.activeTab === 'play') this.renderPlayTab();
  }

  refreshLobby(): void {
    this.lobbyUI.render();
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    this.gunsmithUI.setActive(visible && this.activeTab === 'gunsmith');
    if (visible && this.activeTab === 'play') {
      this.renderPlayTab();
    }
  }

  setTab(tab: MenuTab): void {
    this.activeTab = tab;
    this.root.querySelectorAll('[data-tab]').forEach((b) => {
      b.classList.toggle('active', (b as HTMLElement).dataset.tab === tab);
    });
    this.renderCurrentTab();
  }

  closeModals(): void {
    this.modalHost.innerHTML = '';
  }

  showPauseModal(): void {
    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-label" style="margin:0"><span>PAUSE</span><span class="mono">${MAP_DEFS[this.draftConfig.mapId].name}</span></div>
          <div style="font-size:22px;font-weight:700">Einsatz pausiert</div>
          <div class="controls-strip">
            <span><span class="kbd">WASD</span>360° Bewegen</span>
            <span><span class="kbd">SHIFT</span>Tac-Sprint</span>
            <span><span class="kbd">C</span>Omni-Slide</span>
            <span><span class="kbd">ALT / V</span>Combat Dive</span>
            <span><span class="kbd">E</span>Evade</span>
            <span><span class="kbd">RMB</span>3D-ADS</span>
            <span><span class="kbd">F</span>Kaufen / Revive</span>
          </div>
          <button class="cta-primary" id="btn-resume">WEITERSPIELEN</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <button class="cta-secondary" id="btn-pause-settings">Einstellungen</button>
            <button class="cta-secondary" id="btn-quit-menu" style="color:var(--accent)">Hauptmenü</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('#btn-resume')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onResumeMatch();
    });
    this.modalHost.querySelector('#btn-pause-settings')?.addEventListener('click', () => {
      this.showSettingsModal(true);
    });
    this.modalHost.querySelector('#btn-quit-menu')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onQuitToMenu();
    });
  }

  showQuickWeaponPicker(activeId: WeaponId): void {
    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-label" style="margin:0"><span>SCHNELL-LOADOUT</span><span class="mono">[B / ESC]</span></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            ${WEAPON_ORDER.map((id) => {
              const s = Gunsmith.computeStats(id, this.loadouts[id]);
              return `
                <button class="att-option ${id === activeId ? 'active' : ''}" data-qweapon="${id}" style="padding:12px">
                  <div class="att-opt-name">${WEAPON_DEFS[id].name}</div>
                  <div class="att-opt-desc mono">${s.adsTimeMs} ms ADS · ${s.magSize} Schuss</div>
                </button>`;
            }).join('')}
          </div>
          <button class="cta-secondary" id="btn-close-qpick">Zurück ins Gefecht</button>
        </div>
      </div>
    `;
    this.modalHost.querySelectorAll('[data-qweapon]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wid = (btn as HTMLElement).dataset.qweapon as WeaponId;
        this.closeModals();
        this.callbacks.onQuickWeaponPick(wid);
      });
    });
    this.modalHost.querySelector('#btn-close-qpick')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onResumeMatch();
    });
  }

  showMatchSummary(data: MatchSummaryData): void {
    const acc = data.shotsFired > 0 ? Math.round((data.shotsHit / data.shotsFired) * 100) : 0;
    const hsPct = data.kills > 0 ? Math.round((data.headshots / data.kills) * 100) : 0;
    const extraLbl =
      data.mode === 'zombies'
        ? 'RUNDE'
        : data.mode === 'parcours'
          ? 'MEDAILLE'
          : 'K/D';
    const extraVal =
      data.mode === 'zombies'
        ? `${data.roundReached ?? 1}`
        : data.mode === 'parcours'
          ? data.parcoursMedal ?? 'BRONZE'
          : `${data.kills}/${data.deaths}`;

    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-label" style="margin:0">
            <span>${MAP_DEFS[data.mapId].name}</span>
            <span class="mono" style="color:var(--accent)">${data.isNewRecord ? 'NEUER REKORD ★' : 'ABSCHLUSS'}</span>
          </div>
          <div style="font-size:24px;font-weight:700">${data.headline}</div>
          <div class="summary-metrics">
            <div class="metric-box"><div class="metric-val">${extraVal}</div><div class="metric-lbl">${extraLbl}</div></div>
            <div class="metric-box"><div class="metric-val">${acc}%</div><div class="metric-lbl">TREFFERQUOTE</div></div>
            <div class="metric-box"><div class="metric-val">${hsPct}%</div><div class="metric-lbl">KOPFTREFFER</div></div>
            <div class="metric-box"><div class="metric-val">${Math.round(data.topSpeedKmh)}</div><div class="metric-lbl">TOP KM/H</div></div>
            <div class="metric-box"><div class="metric-val">${data.kills}</div><div class="metric-lbl">ELIMINIERUNGEN</div></div>
            <div class="metric-box"><div class="metric-val">${data.parcoursTimeSec ? `${data.parcoursTimeSec.toFixed(1)}s` : `${data.deaths}`}</div><div class="metric-lbl">${data.parcoursTimeSec ? 'ZEIT' : 'TODE'}</div></div>
          </div>
          <button class="cta-primary" id="btn-rematch">NOCHMAL SPIELEN</button>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <button class="cta-secondary" id="btn-sum-gunsmith">Waffenschmied</button>
            <button class="cta-secondary" id="btn-sum-menu">Hauptmenü</button>
          </div>
        </div>
      </div>
    `;

    this.modalHost.querySelector('#btn-rematch')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onStartMatch(this.draftConfig, this.primaryWeapon);
    });
    this.modalHost.querySelector('#btn-sum-gunsmith')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onQuitToMenu();
      this.setTab('gunsmith');
    });
    this.modalHost.querySelector('#btn-sum-menu')?.addEventListener('click', () => {
      this.closeModals();
      this.callbacks.onQuitToMenu();
    });
  }

  private showSettingsModal(returnToPause = false): void {
    this.modalHost.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="card-label" style="margin:0"><span>EINSTELLUNGEN</span><span class="mono">LOKAL GESPEICHERT</span></div>
          <div class="setting-row">
            <span>Operator-Name</span>
            <input class="text-input" id="set-name" value="${this.settings.playerName}" maxlength="14" style="width:170px" />
          </div>
          <div class="setting-row">
            <span>Maus-Empfindlichkeit (<span class="mono" id="val-sens">${this.settings.sensitivity.toFixed(2)}</span>)</span>
            <input type="range" id="set-sens" min="0.25" max="2.5" step="0.05" value="${this.settings.sensitivity}" />
          </div>
          <div class="setting-row">
            <span>ADS-Empfindlichkeit (<span class="mono" id="val-ads-sens">${this.settings.adsSensitivity.toFixed(2)}</span>)</span>
            <input type="range" id="set-ads-sens" min="0.25" max="1.5" step="0.05" value="${this.settings.adsSensitivity}" />
          </div>
          <div class="setting-row">
            <span>Sichtfeld / FOV (<span class="mono" id="val-fov">${this.settings.fov}°</span>)</span>
            <input type="range" id="set-fov" min="75" max="120" step="1" value="${this.settings.fov}" />
          </div>
          <div class="setting-row">
            <span>ADS-Kamera-Zoom (beim Zielen reinzoomen)</span>
            <input type="checkbox" id="set-ads-zoom" ${this.settings.adsZoomEnabled ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
          </div>
          <div class="setting-row">
            <span>Lautstärke (<span class="mono" id="val-vol">${Math.round(this.settings.volume * 100)}%</span>)</span>
            <input type="range" id="set-vol" min="0" max="1" step="0.05" value="${this.settings.volume}" />
          </div>
          <div class="setting-row">
            <span>Kamera-Neigung (<span class="mono" id="val-tilt">${Math.round(this.settings.cameraTilt * 100)}%</span>)</span>
            <input type="range" id="set-tilt" min="0" max="1.4" step="0.1" value="${this.settings.cameraTilt}" />
          </div>
          <div class="setting-row">
            <span>Auto-Tactical-Sprint (360°)</span>
            <input type="checkbox" id="set-autosprint" ${this.settings.autoTacSprint ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent)" />
          </div>
          <button class="cta-primary" id="btn-save-settings" style="height:44px">SPEICHERN</button>
        </div>
      </div>
    `;

    const sens = this.modalHost.querySelector('#set-sens') as HTMLInputElement;
    const adsSens = this.modalHost.querySelector('#set-ads-sens') as HTMLInputElement;
    const fov = this.modalHost.querySelector('#set-fov') as HTMLInputElement;
    const vol = this.modalHost.querySelector('#set-vol') as HTMLInputElement;
    const tilt = this.modalHost.querySelector('#set-tilt') as HTMLInputElement;

    sens.oninput = () => (this.modalHost.querySelector('#val-sens')!.textContent = Number(sens.value).toFixed(2));
    adsSens.oninput = () => (this.modalHost.querySelector('#val-ads-sens')!.textContent = Number(adsSens.value).toFixed(2));
    fov.oninput = () => {
      this.modalHost.querySelector('#val-fov')!.textContent = `${fov.value}°`;
      this.settings.fov = Number(fov.value);
      this.callbacks.onSettingsChanged(this.settings);
    };
    vol.oninput = () => (this.modalHost.querySelector('#val-vol')!.textContent = `${Math.round(Number(vol.value) * 100)}%`);
    tilt.oninput = () => (this.modalHost.querySelector('#val-tilt')!.textContent = `${Math.round(Number(tilt.value) * 100)}%`);

    this.modalHost.querySelector('#btn-save-settings')?.addEventListener('click', () => {
      const nameInput = this.modalHost.querySelector('#set-name') as HTMLInputElement;
      this.settings = {
        ...this.settings,
        playerName: nameInput.value.trim().toUpperCase() || 'ALPINE-01',
        sensitivity: Number(sens.value),
        adsSensitivity: Number(adsSens.value),
        fov: Number(fov.value),
        adsZoomEnabled: (this.modalHost.querySelector('#set-ads-zoom') as HTMLInputElement).checked,
        volume: Number(vol.value),
        cameraTilt: Number(tilt.value),
        autoTacSprint: (this.modalHost.querySelector('#set-autosprint') as HTMLInputElement).checked,
      };
      this.callbacks.onSettingsChanged(this.settings);
      this.closeModals();
      if (returnToPause) this.showPauseModal();
    });
  }

  private renderCurrentTab(): void {
    this.contentEl.innerHTML = '';
    if (this.activeTab === 'play') {
      this.gunsmithUI.setActive(false);
      this.renderPlayTab();
    } else if (this.activeTab === 'tutorial') {
      this.gunsmithUI.setActive(false);
      this.renderTutorialTab();
    } else if (this.activeTab === 'gunsmith') {
      this.contentEl.appendChild(this.gunsmithUI.root);
      this.gunsmithUI.setActive(true);
    } else {
      this.gunsmithUI.setActive(false);
      this.lobbyUI.render();
      this.contentEl.appendChild(this.lobbyUI.root);
    }
  }

  private renderTutorialTab(): void {
    const doneBadge = this.settings.tutorialCompleted
      ? '<span class="badge-chip" style="background:rgba(22,163,74,0.16);color:var(--good)">ABGESCHLOSSEN ✓</span>'
      : '<span class="badge-chip">10 INTERAKTIVE SCHRITTE</span>';

    this.contentEl.innerHTML = `
      <div class="bento-card" style="display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap">
        <div style="display:flex;flex-direction:column;gap:6px;max-width:680px">
          <div class="card-label" style="margin:0;gap:10px;justify-content:flex-start">
            <span>VELOCITY ACADEMY · LIVE-TRAINING</span>
            ${doneBadge}
          </div>
          <div style="font-size:22px;font-weight:700">Interaktives 3D-Tutorial für alle Systeme</div>
          <div style="font-size:13px;color:var(--muted)">Trainiere 360°-Omnimovement, Counter-Strike-Bunnyhop, 3D-ADS, Quickscoping, Killstreaks sowie Zombies-Perks & Pack-a-Punch Schritt für Schritt in der Academy.</div>
          <div class="pill-row" style="margin-top:6px">
            <button class="pill-btn" data-tut-step="1">Kapitel 1: Movement & CS-Bhop</button>
            <button class="pill-btn" data-tut-step="6">Kapitel 2: Waffen, 3D-ADS & Sniper</button>
            <button class="pill-btn" data-tut-step="8">Kapitel 3: Bots, Zombies & Pack-a-Punch</button>
          </div>
        </div>
        <div style="min-width:260px">
          <button class="cta-primary" id="btn-start-full-tutorial">TUTORIAL STARTEN</button>
        </div>
      </div>

      <div class="tutorial-grid">
        <div class="bento-card" style="display:flex;flex-direction:column;gap:8px">
          <div class="card-label" style="margin:0"><span>1 · 360°-OMNIMOVEMENT & CS-BUNNYHOP</span><span class="mono">120 HZ</span></div>
          <div style="font-size:13px;line-height:1.55">
            <div><span class="kbd">SHIFT</span> + <span class="kbd">WASD</span> <b>360°-Sprint & Tac-Sprint</b> in alle Richtungen – auch rückwärts bei vollem Tempo.</div>
            <div><span class="kbd">SPACE halten</span> <b>Counter-Strike-Bunnyhop:</b> Gedrückt halten springt ohne Reibungsverlust sofort ab; <span class="kbd">A</span>/<span class="kbd">D</span> + sanfte Mauskurve baut Luft-Tempo auf.</div>
            <div><span class="kbd">C</span> → <span class="kbd">SPACE</span> <b>360°-Omni-Slide & Slide-Cancel</b> unter Slide-Toren hindurch.</div>
            <div><span class="kbd">ALT / V</span> <b>360°-Combat-Dive</b> mit freiem Zielen im Flug · <span class="kbd">E</span> <b>Quick-Evade</b> · <span class="kbd">SPACE</span> an Wand für <b>Wall-Kick</b>.</div>
          </div>
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;gap:8px">
          <div class="card-label" style="margin:0"><span>2 · WAFFENSCHMIED, 3D-ADS & FOV</span><span class="mono">6 WAFFEN</span></div>
          <div style="font-size:13px;line-height:1.55">
            <div><span class="kbd">RECHTSKLICK</span> <b>Echtes 3D-ADS:</b> Du blickst direkt durch dein montiertes 3D-Visier – standardmäßig <b>ohne erzwungenen Kamera-Zoom</b> (in <i>Einstellungen</i> samt FOV 75°–120° frei wählbar).</div>
            <div><span class="kbd">1–6</span> oder <span class="kbd">B</span> wechselt jederzeit zwischen M4A1, MP5, AK-105, M870, MK14 EBR und AX-50.</div>
            <div><span class="kbd">R</span> vor leerem Magazin startet den 25% schnelleren <b>Tactical Reload (+1 Patrone im Lauf)</b>.</div>
            <div>Im Tab <b>WAFFENSCHMIED</b> sind alle 5 Aufsatz-Slots & 3 Schnell-Presets sofort frei.</div>
          </div>
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;gap:8px">
          <div class="card-label" style="margin:0"><span>3 · TAKTIK-GEFECHT & KILLSTREAKS</span><span class="mono">MP / BOTS</span></div>
          <div style="font-size:13px;line-height:1.55">
            <div><b>Quick-Fix & Scavenger:</b> Jeder Kill startet sofort die HP-Heilung und füllt Munition nach.</div>
            <div><b>Movement = Schutz:</b> Hohes Tempo, Slides, Bhops und Dives senken die Trefferquote der Bots aktiv.</div>
            <div><b>Sniper Scope-Glint:</b> Scharfschützen-Bots blitzen 0,65 s vor dem Schuss weiß auf – Zeit für Evade oder Slide!</div>
            <div><b>3er-Serie UAV:</b> Zeigt alle Gegner 25 s live auf der Minimap · <b>5er-Serie Overdrive:</b> Schnellere Handhabung & Tempo.</div>
          </div>
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;gap:8px">
          <div class="card-label" style="margin:0"><span>4 · ZOMBIES & 4ER-ONLINE-LOBBY</span><span class="mono">CO-OP / 0 €</span></div>
          <div style="font-size:13px;line-height:1.55">
            <div><b>Punkte:</b> +10 Treffer · +90 Kill · +115 Kopftreffer. Kaufe per <span class="kbd">F</span> an Automaten <b>Jugger-Vest (200 HP)</b>, <b>Speed-Reload</b>, <b>Double-Tap</b>, <b>Stamin-Up</b>, Munition & Arsenal.</div>
            <div><b>Pack-a-Punch (Stufe I–III):</b> +80% Schaden je Stufe, doppeltes Magazin & Leucht-Inlays.</div>
            <div><b>4er-Online-Lobby:</b> Raum erstellen → 6-stelligen Code oder Link teilen (WebRTC P2P + automatischer WSS-Fallback, kein Server nötig). Im Co-op belebst du gefallene Freunde per <span class="kbd">F</span> wieder.</div>
          </div>
        </div>
      </div>
    `;

    this.contentEl.querySelector('#btn-start-full-tutorial')?.addEventListener('click', () => {
      this.callbacks.onStartTutorial(1);
    });
    this.contentEl.querySelectorAll('[data-tut-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = Number((btn as HTMLElement).dataset.tutStep || '1');
        this.callbacks.onStartTutorial(step);
      });
    });
  }

  private renderPlayTab(): void {
    const cfg = this.draftConfig;
    const activeStats = Gunsmith.computeStats(this.primaryWeapon, this.loadouts[this.primaryWeapon]);

    this.contentEl.innerHTML = `
      <div class="play-maps-grid">
        ${MAP_ORDER.map((id) => {
          const m = MAP_DEFS[id];
          const rec = this.records[id];
          const recText =
            cfg.mode === 'zombies'
              ? `Rekord: Runde ${rec.zombiesBestRound || '–'}`
              : cfg.mode === 'parcours'
                ? `Bestzeit: ${rec.parcoursBestSec ? `${rec.parcoursBestSec.toFixed(1)} s` : '–'}`
                : `Bestwert: ${rec.mpBestKills} Kills`;
          return `
            <button class="map-card ${cfg.mapId === id ? 'selected' : ''}" data-map="${id}">
              <div class="map-swatch ${id}"><span class="map-tag">${m.accentTag}</span></div>
              <div>
                <div class="map-title">${m.name}</div>
                <div class="map-sub">${m.subtitle}</div>
                ${m.credit ? `<div class="map-sub" style="font-size:10px;opacity:0.7">${m.credit}</div>` : ''}
              </div>
              <span class="map-record">${recText}</span>
            </button>
          `;
        }).join('')}
      </div>

      <div class="play-bottom-grid">
        <div class="bento-card" style="display:flex;flex-direction:column;gap:12px">
          <div class="card-label" style="margin:0"><span>SPIELMODUS</span><span class="mono">SOLO / CO-OP</span></div>
          <div class="pill-row">
            <button class="pill-btn accent-active ${cfg.mode === 'tactical_mp' ? 'active' : ''}" data-mode="tactical_mp">Taktik-Gefecht</button>
            <button class="pill-btn accent-active ${cfg.mode === 'zombies' ? 'active' : ''}" data-mode="zombies">Zombies</button>
            <button class="pill-btn accent-active ${cfg.mode === 'parcours' ? 'active' : ''}" data-mode="parcours">Taktik-Parcours</button>
          </div>
          ${
            cfg.mode === 'tactical_mp'
              ? `
            <div class="pill-row">
              <button class="pill-btn ${cfg.mpSubMode === 'ffa' ? 'active' : ''}" data-sub="ffa">Frei für alle</button>
              <button class="pill-btn ${cfg.mpSubMode === 'team' ? 'active' : ''}" data-sub="team">Team vs. Bots</button>
            </div>
            <div class="pill-row">
              ${(['recruit', 'mercenary', 'veteran'] as Difficulty[])
                .map(
                  (d) =>
                    `<button class="pill-btn ${cfg.difficulty === d ? 'active' : ''}" data-diff="${d}">${d === 'recruit' ? 'Rekrut' : d === 'mercenary' ? 'Söldner' : 'Veteran'}</button>`
                )
                .join('')}
              <button class="pill-btn" id="btn-bot-count">Bots: ${cfg.botCount}</button>
            </div>
          `
              : cfg.mode === 'zombies'
                ? `<div style="font-size:12px;color:var(--muted)">Flutlicht-Nachtmodus · Pack-a-Punch I–III · 4 Perks · Power-Ups · 4er-Co-op-Revive</div>`
                : `<div style="font-size:12px;color:var(--muted)">60 s Speedrun · 12 Parkour-Ringe · 10 Ziele (-0,5 s je Kopftreffer)</div>`
          }
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
          <div class="card-label" style="margin:0"><span>AKTIVES LOADOUT</span><span class="mono">${activeStats.adsTimeMs} ms ADS</span></div>
          <div>
            <div style="font-size:18px;font-weight:700">${activeStats.base.name}</div>
            <div class="perk-row" style="margin-top:6px;flex-wrap:wrap">
              ${activeStats.shortTags.map((t) => `<span class="badge-chip">${t}</span>`).join('') || '<span class="badge-chip">STANDARD</span>'}
            </div>
          </div>
          <button class="cta-secondary" id="btn-goto-gunsmith">Im Waffenschmied anpassen</button>
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div class="card-label" style="margin:0"><span>360°-OMNIMOVEMENT</span><span class="mono">120 HZ</span></div>
          <div class="controls-strip">
            <span><span class="kbd">SHIFT</span>360° Sprint</span>
            <span><span class="kbd">SPACE (halten)</span>CS-Bhop</span>
            <span><span class="kbd">C</span>Omni-Slide</span>
            <span><span class="kbd">ALT</span>Dive</span>
            <span><span class="kbd">E</span>Evade</span>
            <span><span class="kbd">RMB</span>3D-ADS</span>
          </div>
          <button class="cta-primary" id="btn-start-match">MATCH STARTEN</button>
        </div>
      </div>
    `;

    this.contentEl.querySelectorAll('[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftConfig.mapId = (btn as HTMLElement).dataset.map as MapId;
        this.callbacks.onMapPreviewChanged(this.draftConfig.mapId, this.draftConfig.mode === 'zombies');
        this.renderPlayTab();
      });
    });

    this.contentEl.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftConfig.mode = (btn as HTMLElement).dataset.mode as GameMode;
        this.callbacks.onMapPreviewChanged(this.draftConfig.mapId, this.draftConfig.mode === 'zombies');
        this.renderPlayTab();
      });
    });

    this.contentEl.querySelectorAll('[data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftConfig.mpSubMode = (btn as HTMLElement).dataset.sub as MpSubMode;
        this.renderPlayTab();
      });
    });

    this.contentEl.querySelectorAll('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.draftConfig.difficulty = (btn as HTMLElement).dataset.diff as Difficulty;
        this.renderPlayTab();
      });
    });

    this.contentEl.querySelector('#btn-bot-count')?.addEventListener('click', () => {
      this.draftConfig.botCount = (this.draftConfig.botCount + 1) % 7;
      this.renderPlayTab();
    });

    this.contentEl.querySelector('#btn-goto-gunsmith')?.addEventListener('click', () => {
      this.setTab('gunsmith');
    });

    this.contentEl.querySelector('#btn-start-match')?.addEventListener('click', () => {
      this.callbacks.onStartMatch(this.draftConfig, this.primaryWeapon);
    });
  }
}
