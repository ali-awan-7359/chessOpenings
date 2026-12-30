import model from '../data/rating.json'
import type { Side } from './book'

/**
 * Estimated rating: the level a game was played at, on chess.com's rapid scale.
 *
 * Four measures of move quality make one score, and better moves can only raise it. The score is then lined up with
 * real ratings: a game better than 90% of games gets a rating higher than 90% of players. Fitted to about 27,000 rated
 * rapid and classical games from the Lichess database (August 2026), put on chess.com's scale with the July 2026 table
 * from chessgoals.com. One game is a rough guide: two players in three were within 525 points of their real rating.
 */
export interface Elo { rating: number; low: number; high: number; /** Starts from the rating in the PGN. */ known?: boolean }
export const GIVE = 525

const win = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

/** What the model looks at. `cps` are evaluations from White's side: the start, then after every move. */
export function features(cps: number[], side: Side): number[] | null {
  const own = side === 'white' ? 1 : -1
  const at: number[] = []
  for (let i = side === 'white' ? 0 : 1; i < cps.length - 1; i += 2) at.push(i)
  if (at.length < 8) return null
  const w = cps.map((c) => win(c * own))
  const loss = at.map((i) => Math.max(0, w[i] - w[i + 1]))
  // Moves in a game that is already decided say little, so only blunders count there.
  const live = loss.filter((_, k) => w[at[k]] > 10 && w[at[k]] < 90)
  const some = Math.max(1, live.length)
  return [Math.log1p(live.length ? mean(live) : 0), live.filter((l) => l < 1).length / some, live.filter((l) => l < 2).length / some, loss.filter((l) => l >= 20).length / at.length]
}
export const predict = (f: number[]) => line(f.reduce((a, v, i) => a + v * model.w[i], 0), model.score, model.rating)
const neat = (r: number) => Math.round(Math.max(100, Math.min(3000, r)) / 50) * 50
const make = (r: number, give: number, known?: boolean): Elo => ({ rating: neat(r), low: neat(r - give), high: neat(r + give), ...(known && { known }) })

/** The level one game was played at. `rating` is the player's real one, if the PGN had it. */
export function estimate(cps: number[], side: Side, rating?: number): Elo | null {
  const f = features(cps, side)
  if (!f) return null
  const played = predict(f)
  // With a known rating, start there and move by how this game compares with what such a player usually shows.
  return rating ? make(rating + 0.6 * (played - (model.slope * rating + model.icept)), GIVE, true) : make(played, GIVE)
}

/** One level from several games. The ranges held for two players in three, on players with that many games. */
export const combine = (ratings: number[]): Elo => {
  const n = ratings.length
  return make(mean(ratings), n < 2 ? GIVE : n < 3 ? 450 : n < 5 ? 430 : n < 8 ? 415 : 390)
}

const line = (x: number, a: number[], b: number[]) => {
  let i = a.findIndex((v) => v >= x)
  i = i < 1 ? (i === 0 ? 1 : a.length - 1) : i
  return b[i - 1] + ((x - a[i - 1]) * (b[i] - b[i - 1])) / (a[i] - a[i - 1])
}
// chessgoals.com, July 2026: the same players on each scale.
const LICHESS_BLITZ = [1090, 1225, 1360, 1490, 1620, 1755, 1885, 2015, 2145, 2275, 2340]
const LICHESS_RAPID = [1290, 1425, 1555, 1680, 1795, 1905, 2015, 2115, 2215, 2310, 2355]
const COM_RAPID = [815, 995, 1170, 1340, 1500, 1655, 1800, 1935, 2055, 2165, 2215]
/** A Lichess rating on chess.com's rapid scale. */
export const fromLichess = (rating: number, blitz: boolean) => Math.round(line(rating, blitz ? LICHESS_BLITZ : LICHESS_RAPID, COM_RAPID))
