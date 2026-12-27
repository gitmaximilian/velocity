/** Small MQTT 3.1.1 client over WebSocket (QoS 0), used as a relay when browsers cannot reach each other. */
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const enc = new TextEncoder();

function varLen(n: number): number[] {
  const out: number[] = [];
  do {
    const d = n % 128;
    n = Math.floor(n / 128);
    out.push(n > 0 ? d | 0x80 : d);
  } while (n > 0);
  return out;
}
const str = (s: string): number[] => {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
};
function packet(type: number, head: number[], body: Uint8Array = new Uint8Array()): Uint8Array<ArrayBuffer> {
  const len = varLen(head.length + body.length);
  const p = new Uint8Array(1 + len.length + head.length + body.length);
  p[0] = type;
  p.set(len, 1);
  p.set(head, 1 + len.length);
  p.set(body, 1 + len.length + head.length);
  return p;
}

export class Mqtt {
  private ws: WebSocket | null = null;
  private ping = 0;
  private closed = false;
  private buf = new Uint8Array(0);
  public ready = false;

  constructor(
    private topic: string,
    private onData: (d: Uint8Array<ArrayBuffer>) => void,
    private onReady: (up: boolean) => void
  ) {
    this.open(0);
  }
  private open(i: number): void {
    if (this.closed) return;
    const ws = new WebSocket(BROKERS[i % BROKERS.length], 'mqtt');
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    const limit = window.setTimeout(() => !this.ready && ws.close(), 5000);
    ws.onopen = () => ws.send(packet(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str(`v${crypto.randomUUID().slice(0, 18)}`)]));
    ws.onmessage = (e) => e.data instanceof ArrayBuffer && this.read(new Uint8Array(e.data));
    ws.onclose = () => {
      clearTimeout(limit);
      clearInterval(this.ping);
      if (this.ready) this.onReady(false);
      this.ready = false;
      // Same order on every machine, so both sides meet on the first one that works
      if (!this.closed) window.setTimeout(() => this.open(i + 1), 600 + (i % 3) * 700);
    };
  }
  send(d: Uint8Array): void {
    if (this.ready && this.ws?.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 200_000)
      this.ws.send(packet(0x30, str(this.topic), d));
  }
  close(): void {
    this.closed = true;
    clearInterval(this.ping);
    this.ws?.close();
  }

  private read(chunk: Uint8Array): void {
    // Packets may arrive in pieces
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf);
    b.set(chunk, this.buf.length);
    let o = 0;
    while (o < b.length) {
      let p = o + 1;
      let len = 0;
      let mul = 1;
      let more = true;
      while (more && p < b.length) {
        len += (b[p] & 127) * mul;
        mul *= 128;
        more = (b[p++] & 128) !== 0;
      }
      if (more || p + len > b.length) break;
      const type = b[o] >> 4;
      if (type === 2 && b[p + 1] === 0) {
        this.ws!.send(packet(0x82, [0, 1, ...str(this.topic), 0]));
        this.ping = window.setInterval(() => this.ws?.readyState === WebSocket.OPEN && this.ws.send(new Uint8Array([0xc0, 0])), 25000);
      } else if (type === 9) {
        this.ready = true;
        this.onReady(true);
      } else if (type === 3) {
        const t = (b[p] << 8) | b[p + 1];
        const qos = (b[o] >> 1) & 3;
        this.onData(b.slice(p + 2 + t + (qos ? 2 : 0), p + len));
      }
      o = p + len;
    }
    this.buf = b.slice(o);
  }
}
