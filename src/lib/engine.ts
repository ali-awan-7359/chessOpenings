import { allLines, expand, familyBySlug } from './book'
import type { Level } from './bots'

export interface Candidate { uci: string; cp: number }
export interface Line extends Candidate { pv: string[] }
/** Read one "info" line. Mate scores become very large centipawn values. */
export function parseInfo(line: string): (Candidate & { rank: number }) | null {
  const m = /^info .*?\bmultipv (\d+) .*?\bscore (cp|mate) (-?\d+).*? pv (\S+)/.exec(line)
  if (!m) return null
  const n = Number(m[3])
  return { rank: Number(m[1]), cp: m[2] === 'cp' ? n : Math.sign(n || -1) * (100_000 - Math.abs(n)), uci: m[4] }
}
/** The whole suggested line from an info message, as from-to moves. */
export const parsePv = (line: string) => / pv (.+)$/.exec(line)?.[1].split(' ') ?? []
/** Pick a move at random, favouring better ones. `loose` is the drop in centipawns that makes a move about a third as likely. */
export function choose(list: Candidate[], loose: number, random = Math.random): Candidate {
  const best = Math.max(...list.map((c) => c.cp))
  const weights = list.map((c) => Math.exp((c.cp - best) / loose))
  let r = random() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < list.length; i++) if ((r -= weights[i]) <= 0) return list[i]
  return list[0]
}

/** A book reply for the bot: from the chosen opening if there is one, else any well-known line. */
export function bookReply(moves: string[], opening: string, random = Math.random, depth = 16): string | undefined {
  if (moves.length >= depth) return undefined
  const prefix = moves.length ? moves.join(' ') + ' ' : ''
  const family = familyBySlug.get(opening)
  for (const [pool, min] of [[family?.lines ?? [], 1], [allLines, 3]] as const) {
    const counts = new Map<string, number>()
    for (const l of pool) if (l.id.startsWith(prefix) && l.moves[moves.length]) counts.set(l.moves[moves.length], (counts.get(l.moves[moves.length]) ?? 0) + 1)
    const list = [...counts].filter(([, n]) => n >= min)
    let r = random() * list.reduce((a, [, n]) => a + n, 0)
    for (const [san, n] of list) if ((r -= n) <= 0) return san
  }
  return undefined
}

const FILE = '/engine/stockfish-19-lite-single.js'
/** One Stockfish worker. Searches run one at a time; a new one stops the one before. */
export class Engine {
  private worker?: Worker
  private ready?: Promise<void>
  private listener?: (line: string) => void
  private queue: Promise<unknown> = Promise.resolve()

  private boot() {
    return (this.ready ??= new Promise<void>((resolve, reject) => {
      const w = new Worker(FILE)
      this.worker = w
      const timer = setTimeout(() => reject(new Error('Engine took too long to load')), 45_000)
      w.onerror = () => { clearTimeout(timer); reject(new Error('Engine failed to load')) }
      w.onmessage = (e) => {
        const line = String(e.data)
        if (line === 'uciok') w.postMessage('isready')
        else if (line === 'readyok') { clearTimeout(timer); resolve() }
        else this.listener?.(line)
      }
      w.postMessage('uci')
    }).catch((e) => { this.close(); throw e }))
  }

  /** Run one search and return its candidate lines, best first. */
  private go(moves: string[], level: Level, onInfo?: (c: Line) => void): Promise<{ best: string | null; lines: Line[] }> {
    const run = this.queue.then(async () => {
      await this.boot()
      const uci = expand(moves).map((s) => s.from + s.to + (s.promotion ?? ''))
      return new Promise<{ best: string | null; lines: Line[] }>((resolve, reject) => {
        const found = new Map<number, Line>()
        const timer = setTimeout(() => { this.close(); reject(new Error('Engine stopped answering')) }, 20_000)
        this.listener = (line) => {
          const info = parseInfo(line)
          if (info) { const c = { uci: info.uci, cp: info.cp, pv: parsePv(line) }; found.set(info.rank, c); if (info.rank === 1) onInfo?.(c) }
          if (!line.startsWith('bestmove')) return
          clearTimeout(timer)
          this.listener = undefined
          const best = line.split(' ')[1]
          resolve({ best: best && best !== '(none)' ? best : null, lines: [...found].sort((a, b) => a[0] - b[0]).map(([, c]) => c) })
        }
        const send = (s: string) => this.worker?.postMessage(s)
        send(`setoption name MultiPV value ${level.lines ?? 1}`)
        send(`setoption name UCI_LimitStrength value ${!!level.elo}`)
        if (level.elo) send(`setoption name UCI_Elo value ${level.elo}`)
        // Forget earlier positions, so the same game always gets the same review.
        if (level.nodes && !level.keep) send('ucinewgame')
        send(`position startpos${uci.length ? ' moves ' + uci.join(' ') : ''}`)
        send(level.nodes ? `go nodes ${level.nodes}` : level.depth ? `go depth ${level.depth}` : `go movetime ${level.time}`)
      })
    })
    this.queue = run.catch(() => {})
    return run
  }

  /** Pick a move. A new search stops the one before. */
  async search(moves: string[], level: Level, onInfo?: (c: Line) => void): Promise<string | null> {
    this.worker?.postMessage('stop')
    const { best, lines } = await this.go(moves, level, onInfo)
    return level.loose && lines.length ? choose(lines, level.loose).uci : best
  }

  /** Judge a position without interrupting other work. */
  async analyse(moves: string[], nodes: number, lines = 2, keep = false): Promise<Line[]> {
    return (await this.go(moves, { nodes, lines, keep })).lines
  }

  close() { this.worker?.terminate(); this.worker = undefined; this.ready = undefined; this.listener = undefined }
}
