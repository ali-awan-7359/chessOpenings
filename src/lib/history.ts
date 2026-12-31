import type { Side } from './book'
import { replay, type Outcome } from './game'
import { BOTS } from './bots'
import type { Result } from './rating'

export interface Past { id: string; moves: string; me: Side | 'both'; white: string; black: string; outcome: Outcome; date: number; accuracy?: Record<Side, number | null>; /** Estimated from the moves, for the player's own side. */ played?: number; /** The bot's rating. */ rating?: number }
const KEY = 'openings-history', MAX = 1000

export function history(): Past[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((g) => g && typeof g.moves === 'string' && typeof g.id === 'string' && g.outcome && Number.isFinite(g.date) && typeof g.white === 'string' && typeof g.black === 'string') : []
  } catch { return [] }
}
const write = (list: Past[]) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))) } catch { /* storage is off */ } }
/** A game that is already here stays as it is, with its date and what a review found. */
export function remember(g: Past) {
  const list = history()
  if (list.some((x) => x.id === g.id && x.moves === g.moves)) return
  if (g.moves && replay(g.moves.split(' '))) write([g, ...list.filter((x) => x.id !== g.id)])
}
/** Keep what a review found, next to the game it was about. */
export function rememberReview(moves: string, accuracy: Past['accuracy'], elo: Record<Side, number | undefined>) {
  const l = history()
  if (l.some((g) => g.moves === moves)) write(l.map((g) => (g.moves === moves ? { ...g, accuracy, played: g.me === 'both' ? undefined : elo[g.me] } : g)))
}
/** The bot's rating. Older games only kept its name, and Stockfish's strength varies. */
export const botRating = (g: Past) => g.rating ?? (g.me === 'both' ? undefined : BOTS.find((b) => b.id !== 'full' && b.name === (g.me === 'white' ? g.black : g.white))?.rating)
/** How a game against a bot went, as evidence of the player's level. */
export function resultOf(g: Past): Result | undefined {
  const rating = botRating(g)
  return rating === undefined || g.me === 'both' ? undefined : { rating, score: !g.outcome.winner ? 0.5 : g.outcome.winner === g.me ? 1 : 0 }
}
