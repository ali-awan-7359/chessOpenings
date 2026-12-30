import type { DataConnection, Peer as PeerType } from 'peerjs'
import { parseMsg, type Msg } from './netgame'

export type Status = 'opening' | 'waiting' | 'connected' | 'lost' | 'full' | 'unsupported'
const PREFIX = 'chessopens-'
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
/** 10 characters from a 31-letter alphabet: not guessable, still short enough to read out. */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => ALPHABET[n % ALPHABET.length]).join('')

/**
 * A direct link between two browsers. The PeerJS service only introduces them (or relays, if a direct link fails).
 * The host owns the room; the first guest to say hello keeps the seat, even across reloads.
 */
export class Room {
  private peer?: PeerType
  private conn?: DataConnection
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
    if (typeof RTCPeerConnection === 'undefined') { opts.onStatus('unsupported'); return }
    this.beat = setInterval(() => this.check(), 3000)
    document.addEventListener('visibilitychange', this.wake)
    void this.start()
  }

  private wake = () => { if (document.visibilityState === 'visible' && this.peer?.disconnected && !this.peer.destroyed) this.peer.reconnect() }
  private later(fn: () => void, ms = 2500) { this.timers.push(setTimeout(() => { if (!this.closed) fn() }, ms)) }

  private async start() {
    const { host, code, onStatus } = this.opts
    if (!this.met) onStatus('opening')
    let Peer
    try { ({ Peer } = await import('peerjs')) } catch { this.later(() => void this.start()); return }
    if (this.closed) return
    const peer = host ? new Peer(PREFIX + code) : new Peer()
    this.peer = peer
    let retrying = false
    const restart = () => { if (retrying || this.closed) return; retrying = true; if (this.met) onStatus('lost'); peer.destroy(); this.conn = undefined; this.later(() => void this.start()) }
    peer.on('open', () => { if (host) { if (!this.conn) onStatus(this.met ? 'lost' : 'waiting') } else this.dial() })
    peer.on('connection', (c) => { if (host) this.greet(c); else c.close() })
    // The service link can drop without hurting a game in progress.
    peer.on('disconnected', () => this.later(() => { if (this.peer === peer && !peer.destroyed && peer.disconnected) peer.reconnect() }, 1000))
    peer.on('error', (e) => {
      if (e.type === 'peer-unavailable') { onStatus(this.met ? 'lost' : 'waiting'); this.later(() => this.dial()); return }
      if (!this.conn?.open) restart()
    })
  }

  private dial() {
    if (this.closed || !this.peer || this.peer.destroyed || this.conn?.open) return
    const c = this.peer.connect(PREFIX + this.opts.code, { reliable: true })
    if (!c) return
    this.conn?.close()
    this.conn = c
    c.on('open', () => { c.send({ t: 'hello', id: this.opts.me }); this.adopt(c) })
    this.later(() => { if (this.conn === c && !c.open) { c.close(); this.dial() } }, 12_000)
  }

  /** Host side: seat the first guest, turn others away. */
  private greet(c: DataConnection) {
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

  private adopt(c: DataConnection) {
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

  private drop(c: DataConnection) {
    if (this.conn !== c || this.closed) return
    this.conn = undefined
    this.opts.onStatus('lost')
    if (!this.opts.host) this.later(() => this.dial(), 1000)
  }

  private check() {
    const c = this.conn
    if (!c?.open) return
    if (Date.now() - this.heard > 12_000) { c.close(); this.drop(c) } else c.send({ t: 'ping' })
  }

  send(m: Msg) { if (this.conn?.open) this.conn.send(m) }

  close() {
    this.closed = true
    clearInterval(this.beat)
    this.timers.forEach(clearTimeout)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.wake)
    this.peer?.destroy()
  }
}
