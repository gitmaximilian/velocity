import type { DataConnection, Peer } from 'peerjs';
import { Mqtt } from './Mqtt';
import type { Msg } from './protocol';

export type LinkKind = 'local' | 'direct' | 'relay';
/** Sends messages in a star: guests talk to the host, the host to everyone. */
export interface Transport {
  readonly id: string;
  send(to: string | null, m: Msg, reliable: boolean): void;
  onMessage: (from: string, m: Msg) => void;
  onStatus?: (kind: LinkKind | null) => void;
  linkOf(id: string): LinkKind | null;
  close(): void;
}

interface Envelope {
  f: string;
  /** Receiver, empty for all. */
  t: string;
  n: number;
  m: Msg;
}
/** Milliseconds between two attempts to reach the host directly. */
const REDIAL = 8000;
/** Number and largest message of the lane for positions. */
const LANE = 77;
const LANE_MAX = 16_000;
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(): string {
  const r = crypto.getRandomValues(new Uint8Array(8));
  return [...r].map((v) => CHARS[v & 31]).join('');
}
export const cleanCode = (s: string): string =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** The code never leaves the browser. Meeting place and key are derived from it. */
async function derive(code: string): Promise<{ topic: string; key: CryptoKey }> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits', 'deriveKey']);
  const p = (salt: string) => ({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 120_000 });
  const topic = hex(await crypto.subtle.deriveBits(p('velocity-room-v2'), base, 128));
  const key = await crypto.subtle.deriveKey(p('velocity-key-v2'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  return { topic, key };
}

/** Same computer, direct connection, or encrypted relay: whichever works, best one first. */
export class WebTransport implements Transport {
  public onMessage: (from: string, m: Msg) => void = () => {};
  public onStatus?: (kind: LinkKind | null) => void;
  private bc: BroadcastChannel | null = null;
  private peer: Peer | null = null;
  private conns = new Map<string, DataConnection>();
  /** Second lane of a direct connection, for positions. */
  private lanes = new WeakMap<DataConnection, RTCDataChannel>();
  private mqtt: Mqtt | null = null;
  private key: CryptoKey | null = null;
  private links = new Map<string, LinkKind>();
  private seen = new Map<string, Set<number>>();
  private seq = Math.floor(Math.random() * 1e6) * 1000;
  private closed = false;

  constructor(
    public readonly id: string,
    private code: string,
    private host: boolean
  ) {
    void this.start();
  }
  private async start(): Promise<void> {
    if (!globalThis.crypto?.subtle) {
      this.local(this.code);
      return;
    }
    const { topic, key } = await derive(this.code);
    if (this.closed) return;
    this.key = key;
    this.local(topic);
    this.mqtt = new Mqtt(
      `velocity/2/${topic}`,
      (d) => void this.decrypt(d),
      (up) => up && this.onStatus?.('relay')
    );
    await this.direct(topic);
  }
  private local(topic: string): void {
    if (typeof BroadcastChannel === 'undefined') return;
    this.bc = new BroadcastChannel(`velocity-${topic}`);
    this.bc.onmessage = (e) => this.take(e.data as Envelope, 'local');
    this.onStatus?.('local');
  }
  private async direct(topic: string): Promise<void> {
    try {
      const { Peer } = await import('peerjs');
      if (this.closed) return;
      const hostId = `velo2-${topic}`;
      const peer = this.host ? new Peer(hostId) : new Peer();
      this.peer = peer;
      const wire = (c: DataConnection) => {
        const got = (d: unknown) => {
          const e = d as Envelope;
          if (e && typeof e.f === 'string') this.conns.set(e.f, c);
          this.take(e, 'direct');
        };
        c.on('data', got);
        c.on('open', () => this.lane(c, got));
        c.on('close', () => {
          for (const [k, v] of this.conns)
            if (v === c) {
              this.conns.delete(k);
              if (this.links.get(k) === 'direct') this.links.set(k, 'relay');
            }
        });
      };
      // The host may not be there yet, and a line can break. The relay is slow, so it is worth trying again
      let dialling = false;
      // Both sides use a line only after something came over it. If the relay was first, somebody has to begin
      const hello = (c: DataConnection) => this.push(c, { f: this.id, t: '', n: ++this.seq, m: { t: 'ping', at: NaN } }, true);
      const dial = () => {
        if (this.closed || peer.destroyed) return;
        window.setTimeout(dial, REDIAL);
        const up = [...this.conns.values()].find((c) => c.open);
        if (up) return hello(up);
        if (peer.disconnected) return;
        const c = peer.connect(hostId, { reliable: true, serialization: 'json' });
        if (!c) return;
        c.on('open', () => {
          this.conns.set('*', c);
          this.onStatus?.('direct');
          hello(c);
        });
        wire(c);
        window.setTimeout(() => !c.open && c.close(), REDIAL - 500);
      };
      peer.on('connection', wire);
      peer.on('open', () => {
        if (this.host || dialling) return;
        dialling = true;
        dial();
      });
      peer.on('error', () => {});
      peer.on(
        'disconnected',
        () => !this.closed && !peer.destroyed && window.setTimeout(() => !this.closed && !peer.destroyed && peer.reconnect(), 2000)
      );
    } catch {
      // The relay still works without a direct connection
    }
  }

  send(to: string | null, m: Msg, reliable: boolean): void {
    const e: Envelope = { f: this.id, t: to ?? '', n: ++this.seq, m };
    if (to) {
      this.post(e, this.links.get(to) ?? null, to, reliable);
      return;
    }
    const kinds = new Set(this.links.values());
    if (!kinds.size) return this.post(e, null, '', reliable);
    if (kinds.has('local')) this.bc?.postMessage(e);
    if (kinds.has('direct')) for (const c of new Set(this.conns.values())) this.push(c, e, reliable);
    if (kinds.has('relay') || [...this.links].some(([k, v]) => v === 'direct' && !(this.conns.get(k) ?? this.conns.get('*'))?.open))
      void this.encrypt(e);
  }
  private post(e: Envelope, kind: LinkKind | null, to: string, reliable: boolean): void {
    if (kind === 'local') return void this.bc?.postMessage(e);
    const c = this.conns.get(to) ?? this.conns.get('*');
    if (kind === 'direct') {
      if (c?.open) return this.push(c, e, reliable);
      // The line died without saying so
      this.links.set(to, 'relay');
      kind = 'relay';
    }
    if (kind === 'relay') return void this.encrypt(e);
    // Unknown receiver: try every way, doubles are dropped on arrival
    this.bc?.postMessage(e);
    for (const x of new Set(this.conns.values())) this.push(x, e, true);
    void this.encrypt(e);
  }
  /** On the reliable lane one lost packet holds up everything behind it. Positions are better lost than late. */
  private lane(c: DataConnection, got: (d: unknown) => void): void {
    try {
      // Both ends open it with the same number, so nothing has to be agreed on
      const l = c.peerConnection.createDataChannel('fast', { negotiated: true, id: LANE, ordered: false, maxRetransmits: 0 });
      l.onmessage = (e) => {
        try {
          got(JSON.parse(String(e.data)));
        } catch {
          // Tampered with
        }
      };
      this.lanes.set(c, l);
    } catch {
      // Everything goes over the reliable lane then
    }
  }
  private push(c: DataConnection, e: Envelope, reliable: boolean): void {
    const l = reliable ? undefined : this.lanes.get(c);
    if (l?.readyState === 'open') {
      if (l.bufferedAmount > 30_000) return;
      const text = JSON.stringify(e);
      if (text.length < LANE_MAX) return l.send(text);
    }
    // Old positions are worthless: skip them while the line is full
    if (!reliable && (c.dataChannel?.bufferedAmount ?? 0) > 30_000) return;
    if (c.open) void c.send(e);
  }
  private async encrypt(e: Envelope): Promise<void> {
    if (!this.key || !this.mqtt?.ready) return;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const d = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, new TextEncoder().encode(JSON.stringify(e)));
    const out = new Uint8Array(12 + d.byteLength);
    out.set(iv);
    out.set(new Uint8Array(d), 12);
    this.mqtt.send(out);
  }
  private async decrypt(d: Uint8Array<ArrayBuffer>): Promise<void> {
    if (!this.key || d.length < 29 || d.length > 200_000) return;
    try {
      const p = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, this.key, d.slice(12));
      this.take(JSON.parse(new TextDecoder().decode(p)) as Envelope, 'relay');
    } catch {
      // Not ours or tampered with
    }
  }
  private take(e: Envelope, kind: LinkKind): void {
    if (!e || typeof e.f !== 'string' || typeof e.n !== 'number' || !e.m || e.f === this.id || (e.t && e.t !== this.id)) return;
    const rank: Record<LinkKind, number> = { local: 2, direct: 1, relay: 0 };
    const now = this.links.get(e.f);
    if (
      now === undefined ||
      rank[kind] > rank[now] ||
      (now === 'direct' && kind === 'relay' && !(this.conns.get(e.f) ?? this.conns.get('*'))?.open)
    )
      this.links.set(e.f, kind);
    let s = this.seen.get(e.f);
    if (!s) this.seen.set(e.f, (s = new Set()));
    if (s.has(e.n)) return;
    s.add(e.n);
    if (s.size > 600) this.seen.set(e.f, new Set([...s].slice(-300)));
    this.onMessage(e.f, e.m);
  }
  linkOf(id: string): LinkKind | null {
    return this.links.get(id) ?? null;
  }
  close(): void {
    this.closed = true;
    this.bc?.close();
    this.mqtt?.close();
    this.peer?.destroy();
  }
}

/** In-memory network with delay and loss for tests. */
export class LoopHub {
  /** Seconds a packet may take longer than the quickest one. */
  public jitter = 0;
  private ends = new Map<string, LoopTransport>();
  private off = new Set<string>();
  private queue: { at: number; to: string; from: string; m: string }[] = [];
  private now = 0;
  constructor(
    public delay = 0,
    public loss = 0,
    private rnd: () => number = Math.random
  ) {}
  join(id: string): LoopTransport {
    const t = new LoopTransport(id, this);
    this.ends.set(id, t);
    return t;
  }
  leave(id: string): void {
    this.ends.delete(id);
  }
  /** Takes somebody off the line, as if the network had gone, or puts them back. */
  cut(id: string, off: boolean): void {
    if (off) this.off.add(id);
    else this.off.delete(id);
  }
  post(from: string, to: string | null, m: Msg, reliable: boolean): void {
    for (const id of to ? [to] : this.ends.keys()) {
      if (id === from || this.off.has(id) || this.off.has(from)) continue;
      const lost = this.rnd() < this.loss;
      if (lost && !reliable) continue;
      // Reliable data comes late instead of never
      const late = this.jitter ? this.rnd() ** 2 * this.jitter : 0;
      this.queue.push({ at: this.now + this.delay * (lost ? 3 : 1) + late, to: id, from, m: JSON.stringify(m) });
    }
  }
  advance(dt: number): void {
    this.now += dt;
    const due = this.queue.filter((q) => q.at <= this.now);
    this.queue = this.queue.filter((q) => q.at > this.now);
    for (const q of due) this.ends.get(q.to)?.onMessage(q.from, JSON.parse(q.m) as Msg);
  }
}
export class LoopTransport implements Transport {
  public onMessage: (from: string, m: Msg) => void = () => {};
  constructor(
    public readonly id: string,
    private hub: LoopHub
  ) {}
  send(to: string | null, m: Msg, reliable: boolean): void {
    this.hub.post(this.id, to, m, reliable);
  }
  linkOf(): LinkKind {
    return 'local';
  }
  close(): void {
    this.hub.leave(this.id);
  }
}
