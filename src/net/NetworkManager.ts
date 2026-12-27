import Peer, { type DataConnection } from 'peerjs';
import type { WeaponId } from '../core/EventBus';
import { EventBus } from '../core/EventBus';
import {
  generateRoomCode,
  type LobbyConfig,
  type LobbyMember,
  type NetMessage,
  type RemotePlayerState,
  type TransportKind,
} from './NetProtocol';
import { SnapshotBuffer } from './SnapshotBuffer';
import { WssMqttFallback } from './WssMqttFallback';

const MAX_PLAYERS = 4;
const PEER_PREFIX = 'mv-alpine-v1-';

export class NetworkManager {
  public localId: string;
  public localName = 'ALPINE-01';
  public localWeaponId: WeaponId = 'm4a1';
  public roomCode = '';
  public isHost = false;
  public inLobby = false;
  public transport: TransportKind = 'offline';
  public statusText = 'Bereit für 4er-Lobby';

  public members: LobbyMember[] = [];
  public config: LobbyConfig = {
    mapId: 'shoot_house',
    mode: 'tactical_mp',
    mpSubMode: 'ffa',
    difficulty: 'mercenary',
    botCount: 4,
  };

  public remoteBuffers = new Map<string, SnapshotBuffer>();

  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private broadcastChannel: BroadcastChannel | null = null;
  private wssFallback: WssMqttFallback;
  private fallbackTimer: number | null = null;
  private pingTimer: number | null = null;
  private events: EventBus;

  public onMatchStart?: (config: LobbyConfig) => void;
  public onRemoteShot?: (msg: Extract<NetMessage, { t: 'shot' }>) => void;
  public onRemoteHitLocal?: (msg: Extract<NetMessage, { t: 'hit_player' }>) => void;
  public onRemoteRevive?: (msg: Extract<NetMessage, { t: 'revive' }>) => void;

  constructor(events: EventBus) {
    this.events = events;
    this.localId = `op_${Math.random().toString(36).slice(2, 9)}`;
    this.wssFallback = new WssMqttFallback(
      (raw) => {
        try {
          const parsed = JSON.parse(raw) as { from: string; msg: NetMessage };
          if (parsed.from === this.localId) return;
          this.handleMessage(parsed.msg, parsed.from);
        } catch {
          // Ignore malformed payloads
        }
      },
      (connected) => {
        if (connected && this.transport !== 'webrtc') {
          this.transport = 'wss_relay';
          this.statusText = 'WSS-Relay aktiv (Firewall-sicher)';
          if (!this.isHost) {
            this.sendMessage({
              t: 'hello',
              id: this.localId,
              name: this.localName,
              weaponId: this.localWeaponId,
            });
          } else {
            this.broadcastRoster();
          }
          this.events.emit('lobbyUpdated', undefined);
        }
      }
    );
  }

  getInviteUrl(): string {
    if (!this.roomCode) return window.location.href;
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.roomCode);
    return url.toString();
  }

  createLobby(name: string, weaponId: WeaponId, config: LobbyConfig): string {
    this.leaveLobby();
    this.localName = name;
    this.localWeaponId = weaponId;
    this.config = { ...config };
    this.roomCode = generateRoomCode();
    this.isHost = true;
    this.inLobby = true;
    this.transport = 'local';
    this.statusText = 'Lobby aktiv (Lokal + WebRTC)';

    this.members = [
      {
        id: this.localId,
        name: this.localName,
        isHost: true,
        ready: true,
        pingMs: 0,
        weaponId: this.localWeaponId,
        kills: 0,
      },
    ];

    this.setupLocalChannel(this.roomCode);
    this.setupHostPeer(this.roomCode);
    // Also attach zero-backend WSS fallback silently so strict NAT clients can reach the host
    this.wssFallback.connect(this.roomCode, this.localId);
    this.startPingLoop();
    this.events.emit('lobbyUpdated', undefined);
    return this.roomCode;
  }

  joinLobby(code: string, name: string, weaponId: WeaponId): void {
    const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (clean.length < 4) return;

    this.leaveLobby();
    this.localName = name;
    this.localWeaponId = weaponId;
    this.roomCode = clean;
    this.isHost = false;
    this.inLobby = true;
    this.transport = 'local';
    this.statusText = `Verbinde mit ${clean}...`;

    this.members = [
      {
        id: this.localId,
        name: this.localName,
        isHost: false,
        ready: false,
        pingMs: 0,
        weaponId: this.localWeaponId,
        kills: 0,
      },
    ];

    this.setupLocalChannel(clean);
    this.setupClientPeer(clean);

    // Send instant local BroadcastChannel hello for same-Mac multi-tab testing
    this.sendLocal({
      t: 'hello',
      id: this.localId,
      name: this.localName,
      weaponId: this.localWeaponId,
    });

    // Automatic WSS MQTT Fallback after 3.5 s if WebRTC P2P hasn't connected
    this.fallbackTimer = window.setTimeout(() => {
      if (this.inLobby && this.transport !== 'webrtc' && this.members.length <= 1) {
        this.statusText = 'Wechsle auf WSS-Relay (NAT-Fallback)...';
        this.wssFallback.connect(clean, this.localId);
        this.events.emit('lobbyUpdated', undefined);
      }
    }, 3500);

    this.startPingLoop();
    this.events.emit('lobbyUpdated', undefined);
  }

  leaveLobby(): void {
    if (this.fallbackTimer !== null) {
      window.clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    for (const c of this.connections.values()) {
      try {
        c.close();
      } catch {
        // Ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    if (this.broadcastChannel) {
      this.broadcastChannel.close();
      this.broadcastChannel = null;
    }
    this.wssFallback.disconnect();
    this.remoteBuffers.clear();
    this.members = [];
    this.roomCode = '';
    this.isHost = false;
    this.inLobby = false;
    this.transport = 'offline';
    this.statusText = 'Bereit für 4er-Lobby';
    this.events.emit('lobbyUpdated', undefined);
  }

  setHostConfig(config: LobbyConfig): void {
    this.config = { ...config };
    if (this.isHost && this.inLobby) {
      this.broadcastRoster();
      this.events.emit('lobbyUpdated', undefined);
    }
  }

  toggleReady(weaponId: WeaponId, name: string): void {
    this.localWeaponId = weaponId;
    this.localName = name;
    const me = this.members.find((m) => m.id === this.localId);
    if (me) {
      me.ready = !me.ready;
      me.weaponId = weaponId;
      me.name = name;
    }
    this.sendMessage({
      t: 'ready',
      id: this.localId,
      ready: me?.ready ?? true,
      weaponId,
      name,
    });
    if (this.isHost) this.broadcastRoster();
    this.events.emit('lobbyUpdated', undefined);
  }

  startLobbyMatch(): void {
    if (!this.isHost || !this.inLobby) return;
    this.sendMessage({ t: 'start', config: this.config });
    this.onMatchStart?.(this.config);
  }

  sendPlayerState(state: RemotePlayerState): void {
    if (!this.inLobby) return;
    this.sendMessage({ t: 'state', s: state });
  }

  sendShot(
    ox: number,
    oy: number,
    oz: number,
    ex: number,
    ey: number,
    ez: number,
    suppressed: boolean
  ): void {
    if (!this.inLobby) return;
    this.sendMessage({ t: 'shot', id: this.localId, ox, oy, oz, ex, ey, ez, suppressed });
  }

  sendPlayerHit(targetId: string, damage: number, isHeadshot: boolean, weaponName: string): void {
    if (!this.inLobby) return;
    this.sendMessage({
      t: 'hit_player',
      shooterId: this.localId,
      targetId,
      damage,
      isHeadshot,
      weaponName,
    });
  }

  sendRevive(targetId: string): void {
    if (!this.inLobby) return;
    this.sendMessage({ t: 'revive', reviverId: this.localId, targetId });
  }

  sendParcoursFinish(timeSec: number): void {
    if (!this.inLobby) return;
    const me = this.members.find((m) => m.id === this.localId);
    if (me) me.parcoursSec = timeSec;
    this.sendMessage({ t: 'parcours_finish', id: this.localId, name: this.localName, timeSec });
    this.events.emit('lobbyUpdated', undefined);
  }

  getPlayerCount(): number {
    return this.inLobby ? Math.max(1, this.members.length) : 1;
  }

  private setupLocalChannel(code: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    this.broadcastChannel = new BroadcastChannel(`mv-local-${code}`);
    this.broadcastChannel.onmessage = (evt) => {
      const data = evt.data as { from: string; msg: NetMessage } | undefined;
      if (!data || data.from === this.localId) return;
      this.handleMessage(data.msg, data.from);
    };
  }

  private setupHostPeer(code: string): void {
    try {
      const peer = new Peer(`${PEER_PREFIX}${code}`, {
        config: {
          iceServers: [
            { urls: 'stun:stun.cloudflare.com:3478' },
            { urls: 'stun:stun.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', () => {
        this.transport = 'webrtc';
        this.statusText = 'WebRTC P2P bereit (Direkt + WSS-Fallback)';
        this.events.emit('lobbyUpdated', undefined);
      });

      peer.on('connection', (conn) => {
        if (this.members.length >= MAX_PLAYERS) {
          conn.close();
          return;
        }
        conn.on('open', () => {
          this.connections.set(conn.peer, conn);
          this.transport = 'webrtc';
          this.statusText = 'WebRTC Direkt verbunden';
          this.events.emit('lobbyUpdated', undefined);
        });
        conn.on('data', (raw) => {
          if (typeof raw === 'string') {
            try {
              const parsed = JSON.parse(raw) as NetMessage;
              this.handleMessage(parsed, conn.peer);
            } catch {
              // Ignore
            }
          }
        });
        conn.on('close', () => {
          this.connections.delete(conn.peer);
        });
      });

      peer.on('error', () => {
        // Keep local BroadcastChannel + WSS fallback alive gracefully
      });
    } catch {
      // Offline environment fallback
    }
  }

  private setupClientPeer(code: string): void {
    try {
      const peer = new Peer({
        config: {
          iceServers: [
            { urls: 'stun:stun.cloudflare.com:3478' },
            { urls: 'stun:stun.l.google.com:19302' },
          ],
        },
      });
      this.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
        conn.on('open', () => {
          this.connections.set(conn.peer, conn);
          this.transport = 'webrtc';
          this.statusText = 'WebRTC Direkt verbunden';
          this.sendMessage({
            t: 'hello',
            id: this.localId,
            name: this.localName,
            weaponId: this.localWeaponId,
          });
          this.events.emit('lobbyUpdated', undefined);
        });
        conn.on('data', (raw) => {
          if (typeof raw === 'string') {
            try {
              this.handleMessage(JSON.parse(raw) as NetMessage, conn.peer);
            } catch {
              // Ignore
            }
          }
        });
      });

      peer.on('error', () => {
        // Fallback timer will promote WSS relay
      });
    } catch {
      // Offline fallback
    }
  }

  private startPingLoop(): void {
    this.pingTimer = window.setInterval(() => {
      if (!this.inLobby) return;
      this.sendMessage({ t: 'ping', id: this.localId, sentAt: performance.now() });
    }, 2500);
  }

  private sendLocal(msg: NetMessage): void {
    this.broadcastChannel?.postMessage({ from: this.localId, msg });
  }

  private sendMessage(msg: NetMessage): void {
    const json = JSON.stringify(msg);
    this.sendLocal(msg);
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(json);
    }
    this.wssFallback.publish(JSON.stringify({ from: this.localId, msg }));
  }

  private broadcastRoster(): void {
    if (!this.isHost) return;
    this.sendMessage({
      t: 'roster',
      hostId: this.localId,
      members: this.members,
      config: this.config,
      inMatch: false,
    });
  }

  private handleMessage(msg: NetMessage, _sender: string): void {
    switch (msg.t) {
      case 'hello': {
        if (!this.isHost) return;
        if (this.members.length >= MAX_PLAYERS && !this.members.some((m) => m.id === msg.id)) return;
        const existing = this.members.find((m) => m.id === msg.id);
        if (existing) {
          existing.name = msg.name;
          existing.weaponId = msg.weaponId;
        } else {
          this.members.push({
            id: msg.id,
            name: msg.name,
            isHost: false,
            ready: false,
            pingMs: 18,
            weaponId: msg.weaponId,
            kills: 0,
          });
        }
        this.broadcastRoster();
        this.events.emit('lobbyUpdated', undefined);
        break;
      }
      case 'roster': {
        if (this.isHost) return;
        this.members = msg.members;
        this.config = msg.config;
        if (this.transport === 'local') {
          this.statusText = 'Lokal / Verbunden';
        }
        this.events.emit('lobbyUpdated', undefined);
        break;
      }
      case 'ready': {
        const m = this.members.find((item) => item.id === msg.id);
        if (m) {
          m.ready = msg.ready;
          m.weaponId = msg.weaponId;
          m.name = msg.name;
        }
        if (this.isHost) this.broadcastRoster();
        this.events.emit('lobbyUpdated', undefined);
        break;
      }
      case 'ping': {
        if (msg.id !== this.localId) {
          this.sendMessage({ t: 'pong', id: msg.id, sentAt: msg.sentAt });
        }
        break;
      }
      case 'pong': {
        if (msg.id === this.localId) {
          const rtt = Math.max(1, Math.round(performance.now() - msg.sentAt));
          const me = this.members.find((m) => m.id === this.localId);
          if (me) me.pingMs = rtt;
          this.events.emit('lobbyUpdated', undefined);
        }
        break;
      }
      case 'start': {
        this.config = msg.config;
        this.onMatchStart?.(msg.config);
        break;
      }
      case 'state': {
        if (msg.s.id === this.localId) return;
        let buf = this.remoteBuffers.get(msg.s.id);
        if (!buf) {
          buf = new SnapshotBuffer();
          this.remoteBuffers.set(msg.s.id, buf);
        }
        buf.push(msg.s);
        // Relay to other peers when acting as host star
        if (this.isHost && this.connections.size > 1) {
          const raw = JSON.stringify(msg);
          for (const [pid, conn] of this.connections) {
            if (pid !== _sender && conn.open) conn.send(raw);
          }
        }
        break;
      }
      case 'shot': {
        if (msg.id !== this.localId) this.onRemoteShot?.(msg);
        break;
      }
      case 'hit_player': {
        if (msg.targetId === this.localId) {
          this.onRemoteHitLocal?.(msg);
        }
        break;
      }
      case 'revive': {
        if (msg.targetId === this.localId) {
          this.onRemoteRevive?.(msg);
        }
        break;
      }
      case 'parcours_finish': {
        const m = this.members.find((item) => item.id === msg.id);
        if (m) m.parcoursSec = msg.timeSec;
        this.events.emit('toast', {
          text: `${msg.name} hat Parcours in ${msg.timeSec.toFixed(2)} s beendet`,
          tone: 'accent',
        });
        this.events.emit('lobbyUpdated', undefined);
        break;
      }
    }
  }
}
