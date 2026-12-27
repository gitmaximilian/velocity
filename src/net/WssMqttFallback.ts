// Self-contained pure-browser MQTT 3.1.1 over WebSockets client (zero Node polyfills).
// Provides automatic Port 443/8084 WSS fallback when strict 5G/CGNAT routers block direct WebRTC P2P.

const BROKER_URLS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function encodeVarLength(len: number): number[] {
  const out: number[] = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    out.push(digit);
  } while (x > 0);
  return out;
}

function buildConnectPacket(clientId: string): Uint8Array {
  const proto = encodeUtf8('MQTT');
  const cid = encodeUtf8(clientId);
  const varHeader = [
    0x00,
    proto.length,
    ...proto,
    0x04, // MQTT 3.1.1
    0x02, // Clean Session
    0x00,
    0x3c, // KeepAlive 60s
  ];
  const payload = [(cid.length >> 8) & 0xff, cid.length & 0xff, ...cid];
  const rem = encodeVarLength(varHeader.length + payload.length);
  return new Uint8Array([0x10, ...rem, ...varHeader, ...payload]);
}

function buildSubscribePacket(packetId: number, topic: string): Uint8Array {
  const t = encodeUtf8(topic);
  const body = [
    (packetId >> 8) & 0xff,
    packetId & 0xff,
    (t.length >> 8) & 0xff,
    t.length & 0xff,
    ...t,
    0x00, // QoS 0
  ];
  const rem = encodeVarLength(body.length);
  return new Uint8Array([0x82, ...rem, ...body]);
}

function buildPublishPacket(topic: string, data: string): Uint8Array {
  const t = encodeUtf8(topic);
  const p = encodeUtf8(data);
  const body = [(t.length >> 8) & 0xff, t.length & 0xff, ...t, ...p];
  const rem = encodeVarLength(body.length);
  return new Uint8Array([0x30, ...rem, ...body]);
}

export class WssMqttFallback {
  private ws: WebSocket | null = null;
  private topic = '';
  private pingInterval: number | null = null;
  private connected = false;
  private decoder = new TextDecoder();
  private onMessage: (raw: string) => void;
  private onStatus: (connected: boolean) => void;

  constructor(onMessage: (raw: string) => void, onStatus: (connected: boolean) => void) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  connect(roomCode: string, clientId: string, brokerIdx = 0): void {
    this.disconnect();
    this.topic = `modern-velocity/v1/${roomCode}`;
    const url = BROKER_URLS[brokerIdx % BROKER_URLS.length];

    try {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        ws.send(buildConnectPacket(`mv_${clientId.slice(0, 14)}`));
      };

      ws.onmessage = (evt) => {
        if (!(evt.data instanceof ArrayBuffer)) return;
        this.parseIncoming(new Uint8Array(evt.data));
      };

      ws.onerror = () => {
        if (!this.connected && brokerIdx + 1 < BROKER_URLS.length) {
          this.connect(roomCode, clientId, brokerIdx + 1);
        }
      };

      ws.onclose = () => {
        this.connected = false;
        this.onStatus(false);
        if (this.pingInterval !== null) {
          window.clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
      };
    } catch {
      this.onStatus(false);
    }
  }

  publish(jsonPayload: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.connected) return;
    this.ws.send(buildPublishPacket(this.topic, jsonPayload));
  }

  disconnect(): void {
    if (this.pingInterval !== null) {
      window.clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore
      }
      this.ws = null;
    }
    this.connected = false;
  }

  private parseIncoming(buf: Uint8Array): void {
    let offset = 0;
    while (offset < buf.length) {
      const header = buf[offset++];
      const pktType = header >> 4;
      let mult = 1;
      let remLen = 0;
      let byte = 0;
      do {
        if (offset >= buf.length) return;
        byte = buf[offset++];
        remLen += (byte & 0x7f) * mult;
        mult *= 128;
      } while ((byte & 0x80) !== 0);

      const end = offset + remLen;
      if (end > buf.length) return;

      if (pktType === 2) {
        // CONNACK -> subscribe to room topic
        this.connected = true;
        this.onStatus(true);
        this.ws?.send(buildSubscribePacket(1, this.topic));
        this.pingInterval = window.setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(new Uint8Array([0xc0, 0x00])); // PINGREQ
          }
        }, 25000);
      } else if (pktType === 3) {
        // PUBLISH
        const topicLen = (buf[offset] << 8) | buf[offset + 1];
        const qos = (header >> 1) & 0x03;
        const payloadStart = offset + 2 + topicLen + (qos > 0 ? 2 : 0);
        if (payloadStart <= end) {
          const text = this.decoder.decode(buf.subarray(payloadStart, end));
          this.onMessage(text);
        }
      }

      offset = end;
    }
  }
}
