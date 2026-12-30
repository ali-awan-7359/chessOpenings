import model from '../data/rating.json'
import type { Side } from './book'

/**
 * Estimated rating from the quality of a player's moves, on chess.com's rapid scale.
 *
 * Fitted to about 27,000 rated rapid and classical games from the Lichess database (August 2026), whose ratings were
 * put on chess.com's scale with the July 2026 comparison table from chessgoals.com. On games it had not seen, one
 * game's estimate is off by about 335 points on average, so it always comes with a range.
 */
export interface Elo { rating: number; low: number; high: number; /** From the rating in the PGN, moved by how well this game went. */ known?: boolean }

const win = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

/** What the model looks at. `cps` are evaluations from White's side: the start, then after every move. */
export function features(cps: number[], side: Side): number[] | null {
  const own = side === 'white' ? 1 : -1
  const at: number[] = []
  for (let i = side === 'white' ? 0 : 1; i < cps.length - 1; i += 2) at.push(i)
  if (at.length < 8) return null
  const w = cps.map((c) => win(c * own)), clip = cps.map((c) => Math.max(-1000, Math.min(1000, c * own)))
  const loss = at.map((i) => Math.max(0, w[i] - w[i + 1])), pawns = at.map((i) => Math.max(0, clip[i] - clip[i + 1]))
  // Moves in a game that is already decided say little, so some measures skip them.
  const live = loss.filter((_, k) => w[at[k]] > 10 && w[at[k]] < 90)
  const n = at.length, some = Math.max(1, live.length)
  return [
    Math.log(n), mean(loss.map((l) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * l) - 3.1669)))),
    Math.log1p(mean(pawns)), Math.log1p(live.length ? mean(live) : 0),
    live.filter((l) => l < 1).length / some, live.filter((l) => l < 2).length / some,
    loss.filter((l) => l >= 10).length / n, loss.filter((l) => l >= 20).length / n,
    Math.sqrt(mean(loss.map((l) => Math.min(40, l) ** 2))), some / n, Math.log1p(median(pawns)),
  ]
}
export function predict(f: number[]): number {
  const z = f.map((v, i) => Math.max(-4, Math.min(4, (v - model.mean[i]) / model.sd[i])))
  let y = model.base, k = 0
  for (const v of z) y += v * model.w[k++]
  for (let i = 0; i < z.length; i++) for (let j = i; j < z.length; j++) y += z[i] * z[j] * model.w[k++]
  return y
}
const neat = (r: number) => Math.round(Math.max(100, Math.min(2900, r)) / 50) * 50
const make = (r: number, give: number, known?: boolean): Elo => ({ rating: neat(r), low: neat(r - give), high: neat(r + give), ...(known && { known }) })

/** How strong a player looked in one game. `rating` is their real one, if the PGN had it. */
export function estimate(cps: number[], side: Side, rating?: number): Elo | null {
  const f = features(cps, side)
  if (!f) return null
  const raw = predict(f)
  // With a known rating the question is only whether this game was better or worse than usual for them.
  if (rating) return make(rating + raw - (model.slope * rating + model.icept), 150, true)
  return make(raw, 450)
}

/**
 * One level from several games. A few games are pulled towards the average player, less so the more there are.
 * The ranges held for two players in three, checked on 4,600 people with three or more games each.
 */
export function combine(ratings: number[]): Elo {
  const n = ratings.length, b = model.slope
  const seen = (mean(ratings) - model.icept) / b
  const trust = (b * model.popSd) ** 2 / ((b * model.popSd) ** 2 + model.noise ** 2 / n)
  return make(model.popMean + trust * (seen - model.popMean), n < 2 ? 450 : n < 3 ? 400 : n < 5 ? 350 : n < 8 ? 300 : 275)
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
