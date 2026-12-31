/**
 * The way round when two networks refuse a direct link (common on mobile data): messages go through a public
 * MQTT broker over a secure WebSocket. The broker only ever sees encrypted bytes. The key and the channel name both
 * come from the game code, which only the two players have.
 */
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt']

/** The part of a PeerJS connection that a room uses, so either kind will do. */
export interface Wire {
  readonly open: boolean
  send(data: unknown): unknown
  close(): void
  on(event: 'open' | 'close', fn: () => void): unknown
  on(event: 'data', fn: (data: unknown) => void): unknown
  on(event: 'error', fn: () => void): unknown
}

type Bytes = Uint8Array<ArrayBuffer>
const utf8 = new TextEncoder(), text = new TextDecoder()
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const token = () => hex(crypto.getRandomValues(new Uint8Array(8)))
const join = (...parts: ArrayLike<number>[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const p of parts) { out.set(p, at); at += p.length }
  return out
}

export interface Secret { topic: string; key: CryptoKey }
export async function secret(code: string): Promise<Secret> {
  const base = await crypto.subtle.importKey('raw', utf8.encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf8.encode('chessopens relay 1'), iterations: 200_000 }, base, 384))
  return { topic: 'chessopens/' + hex(bits.slice(32)), key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']) }
}
/** `to` is signed along with the message, so one sent to the host cannot be bounced back to the guest. */
export async function seal(s: Secret, to: string, data: unknown): Promise<Bytes> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(to) }, s.key, utf8.encode(JSON.stringify(data)))))
}
export async function unseal(s: Secret, to: string, box: Bytes): Promise<unknown> {
  try { return JSON.parse(text.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12), additionalData: utf8.encode(to) }, s.key, box.slice(12)))) } catch { return null }
}

/** One MQTT 3.1.1 packet: a type byte, a length in base 128, then the body. */
export function packet(type: number, ...body: ArrayLike<number>[]): Bytes {
  const b = join(...body), len: number[] = []
  let n = b.length
  do { const d = n % 128; n = Math.floor(n / 128); len.push(n ? d | 128 : d) } while (n)
  return join([type], len, b)
}
const str = (s: string) => { const b = utf8.encode(s); return join([b.length >> 8, b.length & 255], b) }
/** Takes whole packets off the front of what has arrived so far; `rest` waits for more. */
export function unpack(buf: Bytes): { packets: { type: number; body: Bytes }[]; rest: Bytes } {
  const packets = []
  for (;;) {
    let len = 0, i = 1, more = true
    for (; more && i <= 4 && i < buf.length; i++) { len += (buf[i] & 127) * 128 ** (i - 1); more = buf[i] > 127 }
    if (more || buf.length < i + len) return { packets, rest: buf }
    packets.push({ type: buf[0], body: buf.slice(i, i + len) })
    buf = buf.slice(i + len)
  }
}

type Frame = { c: string; n: number; k: 'knock' | 'ok' | 'data' | 'bye'; m?: unknown }
/** One conversation over the broker. Frames are numbered; if one goes missing the wire closes, and the room links up again and compares games. */
class RelayWire implements Wire {
  open = false
  private dead = false
  private sent = 0
  private got = 0
  private fns: Record<string, ((d: never) => void)[]> = {}
  constructor(readonly id: string, private out: (f: Frame) => void, private gone: () => void) {}
  on(event: string, fn: (d: never) => void) { (this.fns[event] ??= []).push(fn) }
  private emit(event: string, data?: unknown) { for (const fn of this.fns[event] ?? []) fn(data as never) }
  opened() { if (this.open || this.dead) return; this.open = true; this.emit('open') }
  send(m: unknown) { if (this.open) this.out({ c: this.id, n: ++this.sent, k: 'data', m }) }
  take(f: Frame) {
    if (f.k === 'bye') this.end()
    else if (f.k === 'data' && this.open && f.n > this.got) { if (f.n !== this.got + 1) { this.close(); return } this.got = f.n; this.emit('data', f.m) }
  }
  close() { if (this.dead) return; this.out({ c: this.id, n: 0, k: 'bye' }); this.end() }
  end() { if (this.dead) return; const was = this.open; this.dead = true; this.open = false; this.gone(); if (was) this.emit('close') }
}

/** A standing link to one broker. The host answers whoever knocks; the guest knocks until the host answers. */
export class Relay {
  private ws?: WebSocket
  private ready = false
  private closed = false
  private wires = new Map<string, RelayWire>()
  private knocking = new Set<string>()
  private timer: ReturnType<typeof setInterval>
  private retry?: ReturnType<typeof setTimeout>
  private heard = 0
  private asked = 0
  private queue: Promise<unknown> = Promise.resolve()

  constructor(private url: string, private s: Secret, private host: boolean, private onReady: () => void, private onWire: (w: Wire) => void) {
    this.timer = setInterval(() => this.tick(), 2000)
    this.connect()
  }

  private connect() {
    this.ready = false
    let ws: WebSocket
    try { ws = new WebSocket(this.url, 'mqtt') } catch { return }
    this.ws = ws
    this.heard = Date.now()
    this.asked = 0
    ws.binaryType = 'arraybuffer'
    let buf: Bytes = new Uint8Array(0)
    ws.onopen = () => ws.send(packet(0x10, str('MQTT'), [4, 2, 0, 60], str('co-' + token())))
    ws.onmessage = (e) => {
      if (this.ws !== ws || !(e.data instanceof ArrayBuffer)) return
      this.heard = Date.now()
      this.asked = 0
      const r = unpack(join(buf, new Uint8Array(e.data)))
      buf = r.rest
      if (buf.length > 200_000) { ws.close(); return }
      for (const { type, body } of r.packets) {
        if (type >> 4 === 2) { if (body[1] === 0) ws.send(packet(0x82, [0, 1], str(this.inbox), [0])); else ws.close() }
        else if (type >> 4 === 9) { if (body[2] === 0x80) { ws.close(); return } this.ready = true; this.onReady(); this.knock() }
        else if (type >> 4 === 3) { const at = 2 + body[0] * 256 + body[1] + (type & 6 ? 2 : 0); this.inOrder(async () => this.take(await unseal(this.s, this.inbox, body.slice(at)) as Frame)) }
      }
    }
    ws.onclose = () => this.lost(ws)
  }
  private get inbox() { return `${this.s.topic}/${this.host ? 'host' : 'guest'}` }
  private get outbox() { return `${this.s.topic}/${this.host ? 'guest' : 'host'}` }
  private inOrder(fn: () => Promise<unknown>) { this.queue = this.queue.then(fn).catch(() => {}) }

  private lost(ws: WebSocket) {
    if (this.ws !== ws) return
    this.ws = undefined
    this.ready = false
    ws.onclose = null
    ws.close()
    for (const w of [...this.wires.values()]) if (w.open) w.end()
    if (!this.closed) this.retry = setTimeout(() => this.connect(), 2000)
  }

  private publish = (f: Frame) => this.inOrder(async () => {
    const ws = this.ws, box = await seal(this.s, this.outbox, f)
    if (ws && ws === this.ws && this.ready && ws.readyState === 1) ws.send(packet(0x30, str(this.outbox), box))
  })

  private take(f: Frame | null) {
    if (this.closed || !f || typeof f !== 'object' || typeof f.c !== 'string' || f.c.length > 40 || !Number.isInteger(f.n)) return
    let w = this.wires.get(f.c)
    if (f.k === 'knock' && this.host) {
      if (!w) {
        if (this.wires.size >= 20) this.wires.values().next().value!.close()
        w = this.wire(f.c)
        w.opened()
        this.onWire(w)
      }
      this.publish({ c: f.c, n: 0, k: 'ok' })
    } else if (f.k === 'ok' && !this.host) { if (this.knocking.delete(f.c)) w?.opened() }
    else w?.take(f)
  }
  private wire(id: string) {
    const w = new RelayWire(id, this.publish, () => { this.wires.delete(id); this.knocking.delete(id) })
    this.wires.set(id, w)
    return w
  }
  private knock() { if (this.ready) for (const c of this.knocking) this.publish({ c, n: 0, k: 'knock' }) }

  /** Guest side: a wire that opens once the host answers. */
  dial(): Wire { const w = this.wire(token()); this.knocking.add(w.id); this.knock(); return w }

  /** A phone that was in another app can come back to a dead socket that still looks open: ask, and expect an answer. */
  check() {
    const ws = this.ws
    if (this.ready && ws?.readyState === 1 && !this.asked) { this.asked = Date.now(); ws.send(packet(0xc0)) }
  }
  private tick() {
    const ws = this.ws, now = Date.now()
    if (!ws) return
    if (this.asked ? now - this.asked > 5000 : !this.ready && now - this.heard > 12_000) { this.lost(ws); return }
    if (now - this.heard > 25_000) this.check()
    this.knock()
  }

  close() {
    this.closed = true
    clearInterval(this.timer)
    clearTimeout(this.retry)
    for (const w of [...this.wires.values()]) w.close()
    // Let the goodbyes out first.
    this.inOrder(async () => { const ws = this.ws; this.ws = undefined; ws?.close() })
  }
}
