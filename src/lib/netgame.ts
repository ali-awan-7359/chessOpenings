import type { Side } from './book'
import { end, flag, newGame, other, parseGame, pause, play, type Game } from './game'

/** The game both players share. The host plays `hostSide`; sides swap each round. */
export interface Shared { round: number; hostSide: Side; opening: string; clock: string; game: Game }
export type Msg =
  | { t: 'hello'; id: string } | { t: 'full' } | { t: 'ping' }
  | { t: 'sync'; shared: Shared }
  | { t: 'move'; round: number; n: number; san: string; left?: number }
  | { t: 'chat'; id: number; text: string }
  | { t: 'resign' | 'flag'; round: number }
  | { t: 'draw' | 'rematch'; round: number; a: 'offer' | 'accept' | 'decline' }

/** One chat message. Ids only ever grow, so one that is sent again after a lost connection is shown once. */
export interface ChatLine { id: number; mine: boolean; text: string }
export const CHAT_MAX = 300
const KEEP = 200
/** Plain text on one line: no control or direction-changing characters. */
export const cleanChat = (text: string) => text.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim().slice(0, CHAT_MAX)
export function addChat(lines: ChatLine[], text: string, mine: boolean, id?: number): ChatLine[] {
  const last = lines.findLast((l) => l.mine === mine)?.id ?? 0
  const clean = cleanChat(text)
  if (!clean || (id !== undefined && id <= last)) return lines
  return [...lines, { id: id ?? Math.max(last + 1, Date.now()), mine, text: clean }].slice(-KEEP)
}

export const sideOf = (s: Shared, host: boolean): Side => (host ? s.hostSide : other(s.hostSide))
export const nextRound = (s: Shared): Shared => ({ ...s, round: s.round + 1, hostSide: other(s.hostSide), game: newGame(s.opening, s.clock) })

function parseShared(v: unknown): Shared | null {
  const s = v as Shared
  if (!s || typeof s !== 'object' || !Number.isInteger(s.round) || (s.hostSide !== 'white' && s.hostSide !== 'black')) return null
  const game = parseGame(s.game)
  return game && typeof s.opening === 'string' && typeof s.clock === 'string' ? { round: s.round, hostSide: s.hostSide, opening: s.opening, clock: s.clock, game } : null
}
/** Everything from the other browser is checked here before use. */
export function parseMsg(v: unknown): Msg | null {
  const m = v as Record<string, unknown>
  if (!m || typeof m !== 'object') return null
  const round = Number.isInteger(m.round)
  switch (m.t) {
    case 'hello': return typeof m.id === 'string' && m.id.length < 80 ? { t: 'hello', id: m.id } : null
    case 'full': case 'ping': return { t: m.t }
    case 'sync': { const shared = parseShared(m.shared); return shared && { t: 'sync', shared } }
    case 'move': return round && Number.isInteger(m.n) && typeof m.san === 'string' && m.san.length < 10 && (m.left === undefined || Number.isFinite(m.left)) ? (m as unknown as Msg) : null
    case 'chat': return Number.isSafeInteger(m.id) && typeof m.text === 'string' && m.text.length <= CHAT_MAX && cleanChat(m.text) ? { t: 'chat', id: m.id as number, text: m.text } : null
    case 'resign': case 'flag': return round ? { t: m.t, round: m.round as number } : null
    case 'draw': case 'rematch': return round && ['offer', 'accept', 'decline'].includes(m.a as string) ? { t: m.t, round: m.round as number, a: m.a as 'offer' } : null
  }
  return null
}

/** After a reconnect, keep whichever copy is further along. */
export function merge(mine: Shared | undefined, theirs: Shared, now: number): Shared {
  if (!mine || theirs.round > mine.round) return { ...theirs, game: pause(theirs.game, now) }
  if (theirs.round < mine.round) return mine
  const a = mine.game, b = theirs.game
  const extendsMine = b.moves.length > a.moves.length && a.moves.every((m, i) => b.moves[i] === m)
  const settles = b.moves.length === a.moves.length && !!b.outcome && !a.outcome && a.moves.every((m, i) => b.moves[i] === m)
  return extendsMine || settles ? { ...mine, game: b } : mine
}

/** Apply a message from the player on `their` side. Anything stale, out of turn or illegal changes nothing. */
export function receive(s: Shared, m: Msg, their: Side, now: number): Shared {
  if (!('round' in m) || m.round !== s.round) return s
  if (m.t === 'move') {
    if (m.n !== s.game.moves.length || (m.n % 2 ? 'black' : 'white') !== their) return s
    // Never let a message add more time than the increment allows.
    const cap = s.game.clock ? s.game.clock[their] + s.game.clock.inc : undefined
    const game = play(s.game, m.san, now, cap !== undefined && m.left !== undefined ? Math.max(0, Math.min(cap, m.left)) : undefined)
    return game ? { ...s, game } : s
  }
  if (m.t === 'resign') return { ...s, game: end(s.game, { winner: other(their), reason: 'resignation' }, now) }
  if (m.t === 'flag') return { ...s, game: flag(s.game, their, now) }
  return s
}
