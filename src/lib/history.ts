import type { Side } from './book'
import { replay, type Outcome } from './game'

export interface Past { id: string; moves: string; me: Side | 'both'; white: string; black: string; outcome: Outcome; date: number; accuracy?: Record<Side, number | null>; /** Estimated from the moves, for the player's own side. */ level?: number }
const KEY = 'openings-history', MAX = 30

export function history(): Past[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((g) => g && typeof g.moves === 'string' && typeof g.id === 'string' && g.outcome && Number.isFinite(g.date) && typeof g.white === 'string' && typeof g.black === 'string') : []
  } catch { return [] }
}
const write = (list: Past[]) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))) } catch { /* storage is off */ } }
export function remember(g: Past) { if (g.moves && replay(g.moves.split(' '))) write([g, ...history().filter((x) => x.id !== g.id)]) }
/** Keep what a review found, next to the game it was about. */
export function rememberReview(moves: string, accuracy: Past['accuracy'], elo: Record<Side, number | undefined>) {
  const l = history()
  if (l.some((g) => g.moves === moves)) write(l.map((g) => (g.moves === moves ? { ...g, accuracy, level: g.me === 'both' ? undefined : elo[g.me] } : g)))
}
