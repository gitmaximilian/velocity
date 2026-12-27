import type { WeaponId } from '../core/EventBus';
import { MAP_DEFS, MAP_ORDER } from '../maps';
import type { LobbyConfig } from '../net/NetProtocol';
import { NetworkManager } from '../net/NetworkManager';
import { WEAPON_DEFS } from '../weapons/WeaponDefs';

export class LobbyUI {
  public root: HTMLDivElement;
  private net: NetworkManager;
  private getPlayerName: () => string;
  private getPrimaryWeapon: () => WeaponId;
  private getDraftConfig: () => LobbyConfig;
  private onConfigChanged: (cfg: LobbyConfig) => void;
  private copiedFeedback = false;

  constructor(
    net: NetworkManager,
    getPlayerName: () => string,
    getPrimaryWeapon: () => WeaponId,
    getDraftConfig: () => LobbyConfig,
    onConfigChanged: (cfg: LobbyConfig) => void
  ) {
    this.net = net;
    this.getPlayerName = getPlayerName;
    this.getPrimaryWeapon = getPrimaryWeapon;
    this.getDraftConfig = getDraftConfig;
    this.onConfigChanged = onConfigChanged;
    this.root = document.createElement('div');
    this.root.style.display = 'flex';
    this.root.style.flexDirection = 'column';
    this.root.style.gap = '16px';
    this.render();
  }

  render(): void {
    const inLobby = this.net.inLobby;
    const cfg = inLobby ? this.net.config : this.getDraftConfig();

    const transportBadge =
      this.net.transport === 'webrtc'
        ? 'WebRTC Direkt (UDP)'
        : this.net.transport === 'wss_relay'
          ? 'WSS-Relay (NAT-Fallback)'
          : this.net.transport === 'local'
            ? 'Lokal + WebRTC'
            : 'Offline';

    this.root.innerHTML = `
      <div class="lobby-bar">
        <div class="bento-card" style="display:flex;flex-direction:column;gap:12px">
          <div class="card-label">
            <span>4ER-ONLINE-LOBBY (ZERO-BACKEND · 0 €)</span>
            <span class="mono" style="color:var(--accent)">${transportBadge}</span>
          </div>
          ${
            !inLobby
              ? `
            <div style="display:flex;gap:10px;align-items:center">
              <button class="cta-primary" style="height:42px;font-size:13px" id="btn-create-lobby">LOBBY ERSTELLEN</button>
              <input class="text-input" id="input-room-code" maxlength="6" placeholder="CODE (z.B. ALPN42)" style="width:170px;text-transform:uppercase" />
              <button class="cta-secondary" style="width:120px;height:42px" id="btn-join-lobby">BEITRETEN</button>
            </div>
            <div style="font-size:12px;color:var(--muted)">Direktes WebRTC P2P + automatischer WSS-Fallback bei strengem 5G/Router-NAT. Funktioniert lokal & auf GitHub Pages.</div>
          `
              : `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
              <div>
                <div style="font-size:11px;color:var(--muted);letter-spacing:0.08em">RAUM-CODE</div>
                <div class="mono" style="font-size:26px;font-weight:700;letter-spacing:0.12em" id="lobby-room-code">${this.net.roomCode}</div>
              </div>
              <div style="display:flex;gap:8px">
                <button class="cta-secondary" style="width:auto;padding:0 14px" id="btn-copy-link">${this.copiedFeedback ? 'LINK KOPIERT ✓' : 'EINLADUNGSLINK KOPIEREN'}</button>
                <button class="cta-secondary" style="width:auto;padding:0 14px;color:var(--accent)" id="btn-leave-lobby">VERLASSEN</button>
              </div>
            </div>
            <div style="font-size:12px;color:var(--muted)">${this.net.statusText}</div>
          `
          }
        </div>

        <div class="bento-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:12px">
          <div class="card-label">
            <span>LOBBY-MATCH-EINSTELLUNGEN</span>
            <span class="mono">${MAP_DEFS[cfg.mapId].name}</span>
          </div>
          <div class="pill-row">
            ${MAP_ORDER.map(
              (m) =>
                `<button class="pill-btn ${cfg.mapId === m ? 'active' : ''}" data-lmap="${m}" ${inLobby && !this.net.isHost ? 'disabled' : ''}>${MAP_DEFS[m].name}</button>`
            ).join('')}
          </div>
          <div class="pill-row">
            <button class="pill-btn accent-active ${cfg.mode === 'tactical_mp' ? 'active' : ''}" data-lmode="tactical_mp" ${inLobby && !this.net.isHost ? 'disabled' : ''}>Taktik-Gefecht</button>
            <button class="pill-btn accent-active ${cfg.mode === 'zombies' ? 'active' : ''}" data-lmode="zombies" ${inLobby && !this.net.isHost ? 'disabled' : ''}>4er-Co-op Zombies</button>
            <button class="pill-btn accent-active ${cfg.mode === 'parcours' ? 'active' : ''}" data-lmode="parcours" ${inLobby && !this.net.isHost ? 'disabled' : ''}>Parcours-Duell</button>
          </div>
        </div>
      </div>

      <div class="lobby-grid" id="lobby-operator-slots">
        ${[0, 1, 2, 3].map((idx) => this.renderOperatorCard(idx)).join('')}
      </div>

      ${
        inLobby
          ? `
        <div style="display:flex;gap:14px">
          <button class="cta-secondary" style="height:50px" id="btn-toggle-ready">BEREIT-STATUS WECHSELN</button>
          ${
            this.net.isHost
              ? `<button class="cta-primary" style="height:50px" id="btn-start-lobby">LOBBY-MATCH FÜR ALLE STARTEN</button>`
              : `<button class="cta-secondary" style="height:50px" disabled>WARTE AUF HOST-START...</button>`
          }
        </div>
      `
          : ''
      }
    `;

    this.bindEvents(cfg);
  }

  private renderOperatorCard(slotIdx: number): string {
    const member = this.net.members[slotIdx];
    if (!member) {
      return `
        <div class="operator-card">
          <div class="card-label" style="margin:0"><span>SLOT 0${slotIdx + 1}</span><span>FREI</span></div>
          <div style="font-size:13px;color:var(--muted)">Einladungslink teilen oder mit Bots auffüllen</div>
          <div class="mono" style="font-size:11px;color:var(--muted)">OFFEN</div>
        </div>
      `;
    }

    const wName = WEAPON_DEFS[member.weaponId]?.shortName ?? 'M4A1';
    const ping = member.isHost ? 'HOST' : `${member.pingMs} ms`;
    return `
      <div class="operator-card occupied">
        <div class="card-label" style="margin:0">
          <span>SLOT 0${slotIdx + 1}</span>
          <span class="mono" style="color:var(--accent)">${ping}</span>
        </div>
        <div>
          <div style="font-size:17px;font-weight:700">${member.name}</div>
          <div class="mono" style="font-size:12px;color:var(--muted);margin-top:3px">Loadout: ${wName}</div>
          ${member.parcoursSec ? `<div class="mono" style="font-size:11px;color:var(--accent)">Parcours: ${member.parcoursSec.toFixed(2)} s</div>` : ''}
        </div>
        <div class="mono" style="font-size:11px;font-weight:700;color:${member.ready ? 'var(--good)' : 'var(--warn)'}">
          ${member.ready ? '● BEREIT' : '○ WARTET'}
        </div>
      </div>
    `;
  }

  private bindEvents(cfg: LobbyConfig): void {
    this.root.querySelector('#btn-create-lobby')?.addEventListener('click', () => {
      this.net.createLobby(this.getPlayerName(), this.getPrimaryWeapon(), this.getDraftConfig());
    });

    this.root.querySelector('#btn-join-lobby')?.addEventListener('click', () => {
      const input = this.root.querySelector('#input-room-code') as HTMLInputElement | null;
      if (input && input.value.trim().length >= 4) {
        this.net.joinLobby(input.value, this.getPlayerName(), this.getPrimaryWeapon());
      }
    });

    this.root.querySelector('#btn-copy-link')?.addEventListener('click', () => {
      const url = this.net.getInviteUrl();
      navigator.clipboard?.writeText(url).catch(() => {});
      this.copiedFeedback = true;
      this.render();
      window.setTimeout(() => {
        this.copiedFeedback = false;
        this.render();
      }, 1800);
    });

    this.root.querySelector('#btn-leave-lobby')?.addEventListener('click', () => {
      this.net.leaveLobby();
    });

    this.root.querySelector('#btn-toggle-ready')?.addEventListener('click', () => {
      this.net.toggleReady(this.getPrimaryWeapon(), this.getPlayerName());
    });

    this.root.querySelector('#btn-start-lobby')?.addEventListener('click', () => {
      this.net.startLobbyMatch();
    });

    this.root.querySelectorAll('[data-lmap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next: LobbyConfig = { ...cfg, mapId: (btn as HTMLElement).dataset.lmap as LobbyConfig['mapId'] };
        this.onConfigChanged(next);
        this.net.setHostConfig(next);
        this.render();
      });
    });

    this.root.querySelectorAll('[data-lmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next: LobbyConfig = { ...cfg, mode: (btn as HTMLElement).dataset.lmode as LobbyConfig['mode'] };
        this.onConfigChanged(next);
        this.net.setHostConfig(next);
        this.render();
      });
    });
  }
}
