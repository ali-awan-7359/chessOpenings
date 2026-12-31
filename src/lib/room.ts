import type { DataConnection, Peer as PeerType } from 'peerjs'
import { parseMsg, type Msg } from './netgame'
import { BROKERS, Relay, secret, type Wire } from './relay'

export type Status = 'opening' | 'waiting' | 'connected' | 'lost' | 'full' | 'unsupported'
const PREFIX = 'chessopens-'
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** 10 characters from a 31-letter alphabet: not guessable, still short enough to read out. */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => ALPHABET[n % ALPHABET.length]).join('')
// PeerJS's own relay servers are gone, so ask only for each side's address here; relay.ts covers the rest.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] }
/** How long a direct link gets before the encrypted relay is tried as well. */
const HEAD_START = 4000

/**
 * A link between two browsers. The PeerJS service introduces them for a direct one; if their networks do not allow
 * that, an encrypted relay takes over. Whichever opens first is used.
 * The host owns the room; the first guest to say hello keeps the seat, even across reloads.
 */
export class Room {
  private peer?: PeerType
  /** The link in use. */
  private conn?: Wire
  /** Guest side: a direct link still being tried, and the relay ones. */
  private trying?: DataConnection
  private knocks: Wire[] = []
  private relays: Relay[] = []
  private relayReady = false
  private timers: ReturnType<typeof setTimeout>[] = []
  private beat?: ReturnType<typeof setInterval>
  private heard = 0
  private met = false
  private closed = false

  constructor(private opts: {
    code: string; host: boolean; me: string
    seat: { get: () => string | null; set: (id: string) => void }
    onStatus: (s: Status) => void; onMessage: (m: Msg) => void; onOpen: () => void
  }) {
    const direct = typeof RTCPeerConnection !== 'undefined', relay = typeof WebSocket !== 'undefined' && !!globalThis.crypto?.subtle
    if (!direct && !relay) { opts.onStatus('unsupported'); return }
    this.beat = setInterval(() => this.check(), 3000)
    document.addEventListener('visibilitychange', this.wake)
    opts.onStatus('opening')
    if (direct) void this.start()
    if (relay) void this.startRelays(direct ? HEAD_START : 0)
  }

  private wake = () => {
    if (document.visibilityState !== 'visible') return
    if (this.peer?.disconnected && !this.peer.destroyed) this.peer.reconnect()
    for (const r of this.relays) r.check()
  }
  private later(fn: () => void, ms = 2500) { this.timers.push(setTimeout(() => { if (!this.closed) fn() }, ms)) }
  /** News from one way of linking up does not matter while another one is working. */
  private tell(s: Status) { if (!this.closed && !this.conn?.open) this.opts.onStatus(s) }

  private async start() {
    const { host, code } = this.opts
    if (!this.met && !this.relayReady) this.tell('opening')
    let Peer
    try { ({ Peer } = await import('peerjs')) } catch { this.later(() => void this.start()); return }
    if (this.closed) return
    const peer = host ? new Peer(PREFIX + code, { config: ICE }) : new Peer({ config: ICE })
    this.peer = peer
    let retrying = false
    const restart = () => {
      if (retrying || this.closed) return
      retrying = true
      if (this.met) this.tell('lost')
      this.trying = undefined
      peer.destroy()
      this.later(() => void this.start(), this.conn?.open ? 10_000 : 2500)
    }
    peer.on('open', () => { if (host) this.tell(this.met ? 'lost' : 'waiting'); else this.dial() })
    peer.on('connection', (c) => { if (host) this.greet(c); else c.close() })
    // The service link can drop without hurting a game in progress.
    peer.on('disconnected', () => this.later(() => { if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect() }, 1000))
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { this.tell(this.met ? 'lost' : 'waiting'); this.later(() => this.dial()); return }
      if (!this.conn?.open || !('peerConnection' in this.conn)) restart()
    })
  }

  private async startRelays(wait: number) {
    const { host, code } = this.opts
    let s
    try { s = await secret(code) } catch { return }
    const open = () => {
      if (this.closed) return
      this.relays = BROKERS.map((url) => new Relay(url, s, host, () => { this.relayReady = true; this.tell(this.met ? 'lost' : 'waiting') }, (w) => this.greet(w)))
      if (!host) this.seek()
    }
    // The host listens from the start; the guest only turns to the relay when a direct link is slow to open.
    if (host || !wait) open()
    else this.later(open, wait)
  }

  private dial() {
    if (this.closed || !this.peer || this.peer.destroyed || this.conn?.open || this.trying?.open) return
    const c = this.peer.connect(PREFIX + this.opts.code, { reliable: true })
    if (!c) return
    this.trying?.close()
    this.trying = c
    c.on('open', () => { if (this.trying === c) this.trying = undefined; this.join(c) })
    this.later(() => { if (this.trying === c && !c.open) { c.close(); this.dial() } }, 12_000)
  }

  private seek() {
    if (this.closed || this.conn?.open || this.knocks.length) return
    this.knocks = this.relays.map((r) => { const w = r.dial(); w.on('open', () => this.join(w)); return w })
  }

  /** Guest side: the first link to open is the one that says hello. */
  private join(c: Wire) {
    if (this.closed || this.conn?.open) { c.close(); return }
    this.conn = c
    const spare = this.knocks.filter((w) => w !== c)
    this.knocks = []
    for (const w of spare) w.close()
    if (this.trying && this.trying !== c) { this.trying.close(); this.trying = undefined }
    c.send({ t: 'hello', id: this.opts.me })
    this.adopt(c)
  }

  /** Host side: seat the first guest, turn others away. */
  private greet(c: Wire) {
    c.on('data', (raw) => {
      if (this.conn === c) return
      const m = parseMsg(raw)
      if (m?.t !== 'hello') return
      const seat = this.opts.seat.get()
      if (seat && seat !== m.id) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return }
      this.opts.seat.set(m.id)
      const old = this.conn
      this.conn = c
      old?.close()
      this.adopt(c)
    })
  }

  private adopt(c: Wire) {
    this.heard = Date.now()
    this.met = true
    c.on('data', (raw) => {
      if (this.conn !== c) return
      this.heard = Date.now()
      const m = parseMsg(raw)
      if (!m || m.t === 'ping' || m.t === 'hello') return
      if (m.t === 'full') { this.opts.onStatus('full'); this.close(); return }
      this.opts.onMessage(m)
    })
    c.on('close', () => this.drop(c))
    c.on('error', () => this.drop(c))
    this.opts.onStatus('connected')
    this.opts.onOpen()
  }

  private drop(c: Wire) {
    if (this.conn !== c || this.closed) return
    this.conn = undefined
    this.opts.onStatus('lost')
    if (!this.opts.host) { this.later(() => this.dial(), 1000); this.later(() => this.seek(), 2000) }
  }

  private check() {
    const c = this.conn
    if (!c?.open) return
    if (Date.now() - this.heard > 12_000) { c.close(); this.drop(c) } else c.send({ t: 'ping' })
  }

  /** PeerJS delivers a missing value as null, which the other side would refuse, so leave those out. */
  send(m: Msg) { if (this.conn?.open) this.conn.send(JSON.parse(JSON.stringify(m))) }

  close() {
    this.closed = true
    clearInterval(this.beat)
    this.timers.forEach(clearTimeout)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.wake)
    this.relays.forEach((r) => r.close())
    this.peer?.destroy()
  }
}
