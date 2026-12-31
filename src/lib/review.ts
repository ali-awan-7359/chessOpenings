import { Chess } from 'chess.js'
import { expand, START, type Side, type Step } from './book'
import { bookReport, outcomeOf } from './game'
import { Engine, type Line } from './engine'

export type Kind = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
export const KINDS: Record<Kind, { label: string; mark: string; color: string }> = {
  brilliant: { label: 'Brilliant', mark: '!!', color: '#35d6a4' },
  great: { label: 'Great', mark: '!', color: '#5b8df0' },
  best: { label: 'Best', mark: '★', color: '#8fce6b' },
  excellent: { label: 'Excellent', mark: '✓', color: '#8fce6b' },
  good: { label: 'Good', mark: '•', color: '#a9c79a' },
  book: { label: 'Book', mark: '≡', color: '#d0a57a' },
  inaccuracy: { label: 'Inaccuracy', mark: '?!', color: '#f5cf4a' },
  mistake: { label: 'Mistake', mark: '?', color: '#f39a4a' },
  miss: { label: 'Missed chance', mark: '✕', color: '#ee7fae' },
  blunder: { label: 'Blunder', mark: '??', color: '#f0503c' },
}
export const isError = (k: Kind) => k === 'mistake' || k === 'miss' || k === 'blunder'

/** A judged position. `cp` is from White's side; mates are close to 100,000. */
export interface Eval { cp: number; best?: string; pv: string[]; second?: number }
export interface Reviewed { san: string; kind: Kind; loss: number; bestSan?: string; bestStep?: { from: string; to: string }; text: string }
export interface Review { evals: Eval[]; moves: Reviewed[]; accuracy: Record<Side, number | null>; counts: Record<Side, Partial<Record<Kind, number>>> }

/** Chance to win, 0 to 100, from centipawns. Lichess publishes this curve. */
export const winChance = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1)
const moveAccuracy = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 2.1669))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
/**
 * Accuracy for one side, put together the way Lichess does it: moves count for more where the winning chances were swinging,
 * and that average meets the harmonic mean, which bad moves pull down. `wins` are winning chances before each move and at the end.
 */
export function accuracyOf(losses: number[], wins: number[], side: Side): number | null {
  const size = Math.max(2, Math.min(8, Math.floor(losses.length / 10)))
  let sum = 0, weights = 0, inverse = 0, n = 0
  for (let i = side === 'white' ? 0 : 1; i < losses.length; i += 2) {
    const from = Math.max(0, i - size + 2), near = wins.slice(from, from + size), mid = mean(near)
    const weight = Math.max(0.5, Math.min(12, Math.sqrt(mean(near.map((w) => (w - mid) ** 2)))))
    const a = moveAccuracy(losses[i])
    sum += a * weight; weights += weight; inverse += 1 / Math.max(1, a); n++
  }
  return n ? Math.round(((sum / weights + n / inverse) / 2) * 10) / 10 : null
}
export const mateIn = (cp: number) => (Math.abs(cp) > 90_000 ? 100_000 - Math.abs(cp) : undefined)
/** A forced mate that `own` has (or faces, with -1), if it is short enough to be sure of. */
const mateFor = (cp: number, own: number) => (cp * own > 90_000 && mateIn(cp)! <= 8 ? mateIn(cp) : undefined)
/** What a move did about mate: let it go, put off a short one, or walk into one. */
function mateSlip(a: number, b: number, own: number): 'missed' | 'late' | 'allowed' | undefined {
  const had = mateFor(a, own), left = mateFor(b, own)
  if (had && b * own <= 90_000) return 'missed'
  if (had && had <= 2 && left !== undefined && left >= had) return had === 1 ? 'missed' : 'late'
  if (a * own >= -90_000 && mateFor(b, -own) !== undefined) return 'allowed'
}
const SLOPE = 0.0008
/** Like winning chances, but it still moves when one side is far ahead, and mate is worth 25 pawns. */
const lead = (cp: number) => { const c = Math.abs(cp) > 90_000 ? Math.sign(cp) * 2500 : Math.max(-2000, Math.min(2000, cp)); return 100 / (1 + Math.exp(-SLOPE * c)) }
/**
 * What a move cost, for the accuracy score. Winning chances alone stop counting once a game is decided, so a missed mate
 * in one would score 100%. This adds a slower curve and a price for mates. On 18,000 performances in rated games it made
 * accuracy follow the players' ratings better, most of all in one-sided games.
 */
export function costOf(a: number, b: number, own: number): number {
  const slip = mateSlip(a, b, own)
  return Math.max(0, winChance(a * own) - winChance(b * own), 1.5 * (lead(a * own) - lead(b * own)), slip === 'late' ? 9 : slip ? 15 : 0)
}
export function evalText(cp: number): string {
  const m = mateIn(cp)
  return m !== undefined ? (m === 0 ? 'Mate' : `Mate in ${m}`) : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${(Math.abs(cp) / 100).toFixed(1)}`
}

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }
/** Material a capture wins after the best single recapture. */
function gain(chess: Chess, m: { from: string; to: string; san: string; piece: string; captured?: string }): number {
  if (!m.captured) return 0
  chess.move(m.san)
  const back = chess.moves({ verbose: true }).some((r) => r.to === m.to && r.captured)
  chess.undo()
  return VALUE[m.captured] - (back ? VALUE[m.piece] : 0)
}
/** Material the side to move wins on a square when both sides keep capturing there with their cheapest piece, and may stop. */
function exchange(chess: Chess, sq: string): number {
  const takes = chess.moves({ verbose: true }).filter((m) => m.to === sq && m.captured && (!m.promotion || m.promotion === 'q'))
  if (!takes.length) return 0
  const m = takes.reduce((a, b) => (VALUE[b.piece] < VALUE[a.piece] ? b : a))
  chess.move(m.san)
  const net = VALUE[m.captured!] - exchange(chess, sq)
  chess.undo()
  return Math.max(0, net)
}
/** The most the side to move can win by taking a piece, after what follows on that square. Pawns don't count: a knight for two is still a sacrifice. */
const bestWin = (chess: Chess) => Math.max(0, ...[...new Set(chess.moves({ verbose: true }).filter((r) => r.captured && r.captured !== 'p').map((r) => r.to))].map((sq) => exchange(chess, sq)))
/** Does this move give up a piece, or the exchange, for real? It must be free to take, and not won straight back. */
export function isSacrifice(before: string, san: string): boolean {
  const chess = new Chess(before)
  const checked = chess.inCheck()
  if (chess.moves().length < 2) return false
  const m = chess.move(san)
  // Running from a check while something else hangs is bad luck, not a sacrifice.
  if (m.promotion || (checked && m.piece === 'k')) return false
  const got = m.captured ? VALUE[m.captured] : 0
  return chess.moves({ verbose: true }).filter((r) => r.captured && r.captured !== 'p').some((r) => {
    const lost = VALUE[r.captured!] - got
    if (lost < 2) return false
    chess.move(r.san)
    const net = lost - bestWin(chess)
    chess.undo()
    return net >= 2
  })
}

function sanOf(fen: string, uci: string) {
  try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }) } catch { return undefined }
}

function explain(kind: Kind, side: Side, fen: string, after: Step, a: Eval, b: Eval, bestSan?: string): string {
  const own = side === 'white' ? 1 : -1
  const had = a.cp * own > 90_000 ? mateIn(a.cp) : undefined
  const faces = b.cp * own < -90_000 ? mateIn(b.cp) : undefined
  const instead = bestSan ? ` ${bestSan} was better.` : ''
  switch (kind) {
    case 'book': return 'A known opening move.'
    case 'brilliant': return 'A sacrifice that works. Hard to find.'
    case 'great': return `The only move that keeps ${side === 'white' ? 'White' : 'Black'}’s position together.`
    case 'best': return after.san.endsWith('#') ? 'Checkmate.' : 'The strongest move here.'
    case 'excellent': return 'Almost as strong as the best move.'
    case 'good': return `A sound move.${bestSan ? ` ${bestSan} was a little stronger.` : ''}`
    default: {
      if (had) return `There was a forced mate in ${had}.${bestSan ? ` It starts with ${bestSan}.` : ''}`
      if (faces) return `This allows a forced mate in ${faces}.${instead}`
      const reply = b.best ? sanOf(after.fen, b.best) : undefined
      if (reply?.captured && reply.captured !== 'p' && gain(new Chess(after.fen), reply) >= 2) return `This loses material: ${reply.san} wins the ${NAME[reply.captured]}.${instead}`
      const best = bestSan && sanOf(fen, a.best!)
      if (best && best.captured && best.captured !== 'p') return `${bestSan} would have won the ${NAME[best.captured]}.`
      return kind === 'miss' ? `The other side had just slipped.${bestSan ? ` ${bestSan} would have punished it.` : ''}` : `This gives away ${kind === 'inaccuracy' ? 'some' : 'a lot'} of the advantage.${instead}`
    }
  }
}

export function review(moves: string[], evals: Eval[]): Review {
  const steps = expand(moves)
  const { known } = bookReport(moves)
  const out: Reviewed[] = []
  const w = (i: number, own: number) => winChance(evals[i].cp * own)
  steps.forEach((s, i) => {
    const side: Side = i % 2 ? 'black' : 'white'
    const own = i % 2 ? -1 : 1
    const a = evals[i], b = evals[i + 1]
    const fen = i ? steps[i - 1].fen : START
    const isBest = a.best === s.from + s.to + (s.promotion ?? '') || s.san.endsWith('#')
    const loss = isBest ? 0 : Math.max(0, w(i, own) - w(i + 1, own))
    const before = w(i, own), after = w(i + 1, own)
    const gap = a.second === undefined ? 0 : before - winChance(a.second * own)
    const slip = isBest ? undefined : mateSlip(a.cp, b.cp, own)
    let kind: Kind
    if (s.san.endsWith('#')) kind = 'best'
    else if (i < known && loss < 10) kind = 'book'
    else if (slip === 'missed' && loss < 20) kind = 'miss'
    else if (loss >= 10 && i > 0 && out[i - 1].loss >= 10 && after >= 40) kind = 'miss'
    else if (loss >= 20) kind = 'blunder'
    else if (loss >= 10) kind = 'mistake'
    else if (loss >= 5 || slip) kind = 'inaccuracy'
    // Sound, not needed to win anyway, and not a way of losing more slowly.
    else if ((isBest || loss < 1) && after >= 45 && a.second !== undefined && (isBest ? winChance(a.second * own) : before) < 85 && isSacrifice(fen, s.san)) kind = 'brilliant'
    else if (isBest && gap >= 12 && !(i && moves[i].includes('x') && steps[i - 1].to === s.to)) kind = 'great'
    else kind = isBest ? 'best' : loss < 2 ? 'excellent' : 'good'
    const best = !isBest && a.best ? sanOf(fen, a.best) : undefined
    out.push({ san: s.san, kind, loss, bestSan: best?.san, bestStep: best && { from: best.from, to: best.to }, text: explain(kind, side, fen, s, a, b, best?.san) })
  })
  const costs = out.map((m, i) => (m.loss || m.bestSan ? costOf(evals[i].cp, evals[i + 1].cp, i % 2 ? -1 : 1) : 0)), wins = evals.map((e) => winChance(e.cp))
  const counts = (odd: number) => { const c: Partial<Record<Kind, number>> = {}; out.forEach((m, i) => { if (i % 2 === odd) c[m.kind] = (c[m.kind] ?? 0) + 1 }); return c }
  return { evals, moves: out, accuracy: { white: accuracyOf(costs, wins, 'white'), black: accuracyOf(costs, wins, 'black') }, counts: { white: counts(0), black: counts(1) } }
}

const toEval = (lines: Line[], ply: number): Eval => {
  const own = ply % 2 ? -1 : 1
  return { cp: (lines[0]?.cp ?? 0) * own, best: lines[0]?.uci, pv: lines[0]?.pv ?? [], second: lines[1] && lines[1].cp * own }
}
const NODES = 180_000
/** The second look, at moves close to the line between two grades. Phones look less deeply, to save time and battery. */
const DEEP = 500_000, DEEP_PHONE = 260_000
/** How many positions one engine takes at a time. Fixed, so that a game gets the same review on every computer. */
const RUN = 12
/** Positions around moves whose grade could tip either way. */
export function borderline(moves: string[], evals: Eval[]): number[] {
  const again = new Set<number>()
  expand(moves).forEach((s, i) => {
    const own = i % 2 ? -1 : 1
    const loss = evals[i].best === s.from + s.to + (s.promotion ?? '') ? 0 : winChance(evals[i].cp * own) - winChance(evals[i + 1].cp * own)
    if ([5, 10, 20].some((t) => Math.abs(loss - t) <= (loss < 10 ? 2 : 3.5))) again.add(i).add(i + 1)
  })
  return [...again]
}
/** Neighbouring positions together, last one first. */
export function runsOf(list: number[]): number[][] {
  const runs: number[][] = []
  for (const i of [...list].sort((a, b) => b - a)) {
    const r = runs[runs.length - 1]
    if (r && r.length < RUN && r[r.length - 1] === i + 1) r.push(i); else runs.push([i])
  }
  return runs
}
/** The second look follows one line only. The runner-up comes from the first look: if the best move changed, it is the old best. */
const refine = (old: Eval | undefined, now: Eval): Eval => (old && now.second === undefined ? { ...now, second: old.best === now.best ? old.second : old.cp } : now)
const cache = new Map<string, Review>()

/** Judge every position with a few engines side by side. */
export async function analyseGame(moves: string[], onProgress: (share: number) => void, signal: AbortSignal): Promise<Review> {
  const key = moves.join(' ')
  const hit = cache.get(key)
  if (hit) return hit
  const total = moves.length + 1
  const evals: Eval[] = Array(total)
  const over = outcomeOf(moves)
  // Leave room for the page itself; phones get two engines at most.
  const cores = navigator.hardwareConcurrency || 2
  const phone = matchMedia('(pointer: coarse)').matches
  const size = Math.min(phone ? 2 : 4, Math.max(1, cores - 1), total)
  const engines = Array.from({ length: size }, () => new Engine())
  const stop = () => engines.forEach((e) => e.close())
  signal.addEventListener('abort', stop)
  try {
    // Each engine walks a run of positions backwards and keeps what it learned, so it judges a move knowing what came of it.
    const judge = async (runs: number[][], nodes: number, lines: number, from: number, to: number) => {
      const all = runs.reduce((n, r) => n + r.length, 0)
      let next = 0, done = 0
      await Promise.all(engines.map(async (engine) => {
        while (next < runs.length) {
          let keep = false
          for (const i of runs[next++]) {
            if (signal.aborted) return
            if (i === moves.length && over) evals[i] = { cp: over.winner ? (over.winner === 'white' ? 100_000 : -100_000) : 0, pv: [] }
            else { evals[i] = refine(evals[i], toEval(await engine.analyse(moves.slice(0, i), nodes, lines, keep), i)); keep = true }
            onProgress(from + ((to - from) * ++done) / all)
          }
        }
      }))
    }
    await judge(runsOf(Array.from(evals.keys())), NODES, 2, 0, 0.6)
    // Worth having, but the first look stands on its own if a slow device runs out of time.
    if (!signal.aborted) await judge(runsOf(borderline(moves, evals)), phone ? DEEP_PHONE : DEEP, 1, 0.6, 1).catch(() => {})
  } finally { stop(); signal.removeEventListener('abort', stop) }
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
  const r = review(moves, evals)
  cache.set(key, r)
  return r
}
/** How much a different move from this position gives away, on the same scale as `costOf`. */
export async function judgeTry(engine: Engine, moves: string[], before: Eval): Promise<number> {
  const own = moves.length % 2 ? 1 : -1
  const over = outcomeOf(moves)
  const cp = over ? (over.winner ? own * 100_000 : 0) : toEval(await engine.analyse(moves, NODES, 1), moves.length).cp
  return costOf(before.cp, cp, own)
}
