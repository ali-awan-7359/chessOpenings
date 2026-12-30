import { fromLichess } from './rating'
import { Chess } from 'chess.js'
import { allLines, familyBySlug, lineAt, type Side } from './book'

export interface Outcome { winner?: Side; reason: string }
/** Time left in ms. `at` is when the player to move started thinking; without it the clock is paused. */
export interface Clock { white: number; black: number; inc: number; at?: number }
export interface Game { moves: string[]; /** Opening moves already on the board at the start. */ start: number; clock?: Clock; outcome?: Outcome }

export const other = (s: Side): Side => (s === 'white' ? 'black' : 'white')
export const turnOf = (g: Pick<Game, 'moves'>): Side => (g.moves.length % 2 ? 'black' : 'white')

export const CLOCKS: [string, string, number, number][] = [['none', 'No clock', 0, 0], ['3+2', '3 + 2', 3, 2], ['5+0', '5 min', 5, 0], ['10+0', '10 min', 10, 0], ['15+10', '15 + 10', 15, 10]]

export function newGame(opening = '', clock = 'none'): Game {
  const moves = familyBySlug.get(opening)?.root.moves ?? []
  const c = CLOCKS.find(([k]) => k === clock)
  return { moves: [...moves], start: moves.length, ...(c && c[2] ? { clock: { white: c[2] * 60_000, black: c[2] * 60_000, inc: c[3] * 1000 } } : {}) }
}

export function replay(moves: string[]): Chess | null {
  const chess = new Chess()
  try { for (const m of moves) chess.move(m) } catch { return null }
  return chess
}

export function outcomeOf(moves: string[]): Outcome | undefined {
  const c = replay(moves)
  if (!c?.isGameOver()) return undefined
  if (c.isCheckmate()) return { winner: c.turn() === 'w' ? 'black' : 'white', reason: 'checkmate' }
  if (c.isStalemate()) return { reason: 'stalemate' }
  if (c.isInsufficientMaterial()) return { reason: 'not enough pieces to win' }
  if (c.isThreefoldRepetition()) return { reason: 'threefold repetition' }
  return { reason: 'fifty moves without progress' }
}

export function timeLeft(g: Game, side: Side, now: number): number {
  const c = g.clock
  if (!c) return Infinity
  return c[side] - (c.at !== undefined && !g.outcome && turnOf(g) === side ? Math.max(0, now - c.at) : 0)
}
export function pause(g: Game, now: number): Game {
  if (!g.clock || g.clock.at === undefined) return g
  const side = turnOf(g)
  return { ...g, clock: { ...g.clock, [side]: timeLeft(g, side, now), at: undefined } }
}
export const resume = (g: Game, now: number): Game => (g.clock && g.clock.at === undefined && !g.outcome ? { ...g, clock: { ...g.clock, at: now } } : g)

/** Play a move. Returns null if it is illegal or the game is over. `left` is the mover's own reading of their clock. */
export function play(g: Game, san: string, now: number, left?: number): Game | null {
  if (g.outcome) return null
  const chess = replay(g.moves)
  if (!chess) return null
  let move
  try { move = chess.move(san) } catch { return null }
  const side = turnOf(g)
  const moves = [...g.moves, move.san]
  const clock = g.clock && { ...g.clock, [side]: left ?? timeLeft(g, side, now) + g.clock.inc, at: g.clock.at === undefined ? undefined : now }
  return { ...g, moves, clock, outcome: outcomeOf(moves) }
}

export const end = (g: Game, outcome: Outcome, now: number): Game => (g.outcome ? g : { ...pause(g, now), outcome })

/** Running out of time loses, unless the other side has only a king. */
export function flag(g: Game, side: Side, now: number): Game {
  const board = replay(g.moves)!.fen().split(' ')[0]
  const rivals = board.replace(/[^a-z]/gi, '').split('').filter((p) => (p === p.toLowerCase()) === (side === 'white'))
  return end(g, rivals.length > 1 ? { winner: other(side), reason: 'time' } : { reason: 'time ran out, but a lone king cannot win' }, now)
}

/** Undo back to the last position where `side` was to move. */
export function takeBack(g: Game, side: Side, now: number): Game {
  let n = g.moves.length - 1
  while (n > g.start && (n % 2 ? 'black' : 'white') !== side) n--
  if (n < g.start || (n % 2 ? 'black' : 'white') !== side) return g
  return { ...g, moves: g.moves.slice(0, n), outcome: undefined, clock: g.clock && { ...g.clock, at: now } }
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const FULL: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }
/** What `side` has captured, and its material lead. */
export function material(fen: string, side: Side): { taken: string[]; lead: number } {
  const board = fen.split(' ')[0]
  const count = (p: string, s: Side) => board.split(s === 'white' ? p.toUpperCase() : p).length - 1
  const foe = other(side)
  let lead = 0
  const taken: string[] = []
  for (const p of ['q', 'r', 'b', 'n', 'p']) {
    lead += VALUE[p] * (count(p, side) - count(p, foe))
    for (let i = count(p, foe); i < FULL[p]; i++) taken.push(p)
  }
  return { taken, lead }
}

/** Where a game left the book: how many moves were known, the last name reached, and what the book had instead. */
export function bookReport(moves: string[]): { known: number; name?: string; options: string[] } {
  let known = 0
  let name: string | undefined
  const chess = new Chess()
  for (let i = 0; i < moves.length; i++) {
    const prefix = moves.slice(0, i + 1).join(' ')
    chess.move(moves[i])
    const named = lineAt(chess.fen())
    if (!named && !allLines.some((l) => l.id === prefix || l.id.startsWith(prefix + ' '))) break
    known = i + 1
    if (named) name = named.name
  }
  const base = moves.slice(0, known)
  const prefix = base.length ? base.join(' ') + ' ' : ''
  const counts = new Map<string, number>()
  for (const l of allLines) if (l.id.startsWith(prefix) && l.moves[known]) counts.set(l.moves[known], (counts.get(l.moves[known]) ?? 0) + 1)
  return { known, name, options: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => m) }
}

/** Shape check for games read from storage or received from another player. */
export function parseGame(v: unknown): Game | null {
  const g = v as Game
  if (!g || typeof g !== 'object' || !Array.isArray(g.moves) || g.moves.length > 1000 || !g.moves.every((m) => typeof m === 'string' && m.length < 10)) return null
  if (!Number.isInteger(g.start) || g.start < 0 || g.start > g.moves.length || !replay(g.moves)) return null
  const out: Game = { moves: [...g.moves], start: g.start }
  if (g.clock) {
    const { white, black, inc, at } = g.clock
    if (![white, black, inc].every(Number.isFinite)) return null
    out.clock = { white, black, inc, at: Number.isFinite(at) ? at : undefined }
  }
  if (g.outcome) {
    const { winner, reason } = g.outcome
    if (typeof reason !== 'string' || (winner !== undefined && winner !== 'white' && winner !== 'black')) return null
    out.outcome = { winner, reason: reason.slice(0, 60) }
  }
  return out
}

/** Read a PGN or a plain list of moves. Games that start from a set-up position are not supported. */
export function readPgn(text: string): { moves: string[]; white?: string; black?: string; ratings?: Partial<Record<Side, number>> } | null {
  const chess = new Chess()
  try {
    chess.loadPgn(text)
    const h = chess.getHeaders()
    const moves = chess.history()
    const name = (n?: string) => (n && n !== '?' ? n.slice(0, 30) : undefined)
    // Lichess numbers run higher than chess.com's, so they are put on the same scale.
    const lichess = /lichess/i.test(`${h.Site} ${h.Event}`), blitz = /blitz|bullet/i.test(h.Event ?? '')
    const rated = (v?: string) => { const n = Number(v); return n >= 100 && n <= 3500 ? (lichess ? fromLichess(n, blitz) : n) : undefined }
    const white = rated(h.WhiteElo), black = rated(h.BlackElo)
    return h.FEN || !moves.length ? null : { moves, white: name(h.White), black: name(h.Black), ...((white || black) && { ratings: { white, black } }) }
  } catch { return null }
}
