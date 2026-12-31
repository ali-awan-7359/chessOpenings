import model from '../data/rating.json'
import type { Side } from './book'

/**
 * Estimated rating: the level a game was played at, on chess.com's rapid scale.
 *
 * Nine measures of move quality, each of which can only raise the rating when the play gets cleaner. Fitted to 85,000
 * performances in rated rapid and classical games from the Lichess database (August 2026), put on chess.com's scale with
 * the July 2026 table from chessgoals.com. On 21,000 it had not seen it was 367 points off on average, and within 475 for
 * two players in three. How lopsided the game was would bring that to 338, but it says more about the opponent: against a
 * bot it would punish a quick win. Ratings and results say much more than the moves, so they are used where we have them.
 */
export interface Elo { rating: number; low: number; high: number; /** Starts from a rating we know. */ known?: boolean }
export const GIVE = 475
/** A result against someone whose rating we know. `score` is 1 for a win, 0.5 for a draw, 0 for a loss. */
export interface Result { rating: number; score: number }

const win = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

/** What the model looks at. `cps` are evaluations from White's side: the start, then after every move. */
export function features(cps: number[], side: Side): number[] | null {
  const own = side === 'white' ? 1 : -1
  const at: number[] = []
  for (let i = side === 'white' ? 0 : 1; i < cps.length - 1; i += 2) at.push(i)
  const n = at.length
  if (n < 8) return null
  const w = cps.map((c) => win(c * own)), clip = (x: number) => Math.max(-1000, Math.min(1000, x * own))
  // Moves in a game that is already decided say little.
  const live = at.filter((i) => w[i] > 10 && w[i] < 90).map((i) => Math.max(0, w[i] - w[i + 1]))
  const share = (most: number) => live.filter((l) => l < most).length / Math.max(1, live.length)
  const pawns = Math.log1p(mean(at.map((i) => Math.max(0, clip(cps[i]) - clip(cps[i + 1])))))
  const loss = Math.log1p(live.length ? mean(live) : 0), over = (k: number) => -Math.max(0, loss - k)
  // Clean play over a long game proves more than over a short one.
  const long = Math.min(n, 60) / 30
  return [-pawns, share(1), share(2), over(1.7), share(1) * long, share(2) * long, over(1) * long, over(1.7) * long, Math.log(n)]
}
export function predict(f: number[]): number {
  const z = f.map((v, i) => Math.max(-4, Math.min(4, (v - model.mean[i]) / model.sd[i])))
  const sum = z.reduce((t, v, i) => t + v * model.w[i + 1], model.w[0])
  return Math.max(100, Math.min(3000, sum))
}
const neat = (r: number) => Math.round(Math.max(100, Math.min(3000, r)) / 50) * 50
const make = (r: number, give: number, known?: boolean): Elo => ({ rating: neat(r), low: neat(r - give), high: neat(r + give), ...(known && { known }) })

/** Weigh a guess against results. Beating a much weaker player says next to nothing; losing to one says a lot. */
function weigh(guess: number, give: number, results: Result[]): number {
  let sum = 0, all = 0
  for (let r = 100; r <= 3000; r += 25) {
    let p = Math.exp(-(((r - guess) / give) ** 2) / 2)
    for (const g of results) { const e = 1 / (1 + 10 ** ((g.rating - r) / 400)); p *= e ** g.score * (1 - e) ** (1 - g.score) }
    sum += r * p; all += p
  }
  return all ? sum / all : guess
}

/** The level one game was played at. `rating` is the player's real one, if the PGN had it; `result` helps when it did not. */
export function estimate(cps: number[], side: Side, rating?: number, result?: Result): Elo | null {
  const f = features(cps, side)
  if (!f) return null
  const played = predict(f)
  // With a known rating, start there and move by how this game compares with what such a player usually shows.
  if (rating) return make(rating + 0.5 * (played - (model.slope * rating + model.icept)), GIVE, true)
  return make(result ? weigh(played, GIVE, [result]) : played, GIVE)
}

/**
 * One level from several games. One game's estimate stays near the middle, because it could be luck. The same reading
 * game after game is not, so the more games, the further out the level may go. Measured on 21,000 players with
 * two to forty games; the ranges held for two in three.
 */
export function combine(ratings: number[], results: Result[] = []): Elo {
  const n = ratings.length
  const at = (v: number[]) => line(Math.min(9.3, n), [1, 2, 3.3, 5.6, 9.3], v)
  const give = at(GIVES), guess = at([1, 1.17, 1.47, 1.91, 2.14]) * mean(ratings) + at([0, -258, -596, -1112, -1386])
  return make(results.length ? weigh(guess, give, results) : guess, give)
}
const GIVES = [GIVE, 430, 415, 380, 300]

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
