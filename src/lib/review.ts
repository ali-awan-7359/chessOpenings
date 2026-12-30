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
const moveAccuracy = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))
export const mateIn = (cp: number) => (Math.abs(cp) > 90_000 ? 100_000 - Math.abs(cp) : undefined)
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
/** Does this move offer a piece the other side can win by force of capture? */
function isSacrifice(before: string, san: string): boolean {
  const chess = new Chess(before)
  const m = chess.move(san)
  const got = m.captured ? VALUE[m.captured] : 0
  return chess.moves({ verbose: true }).some((r) => r.captured && r.captured !== 'p' && gain(chess, r) - got >= 2)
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
    let kind: Kind
    if (s.san.endsWith('#')) kind = 'best'
    else if (i < known && loss < 10) kind = 'book'
    else if (loss >= 10 && i > 0 && out[i - 1].loss >= 10 && after >= 40) kind = 'miss'
    else if (loss >= 20) kind = 'blunder'
    else if (loss >= 10) kind = 'mistake'
    else if (loss >= 5) kind = 'inaccuracy'
    else if (loss < 2 && after >= 50 && a.second !== undefined && winChance(a.second * own) < 95 && isSacrifice(fen, s.san)) kind = 'brilliant'
    else if (isBest && gap >= 12 && !(i && moves[i].includes('x') && steps[i - 1].to === s.to)) kind = 'great'
    else kind = isBest ? 'best' : loss < 2 ? 'excellent' : 'good'
    const best = !isBest && a.best ? sanOf(fen, a.best) : undefined
    out.push({ san: s.san, kind, loss, bestSan: best?.san, bestStep: best && { from: best.from, to: best.to }, text: explain(kind, side, fen, s, a, b, best?.san) })
  })
  const accuracy = (odd: number) => {
    const list = out.filter((_, i) => i % 2 === odd).map((m) => moveAccuracy(m.loss))
    if (!list.length) return null
    const mean = list.reduce((x, y) => x + y, 0) / list.length
    const harmonic = list.length / list.reduce((x, y) => x + 1 / Math.max(1, y), 0)
    return Math.round(((mean + harmonic) / 2) * 10) / 10
  }
  const counts = (odd: number) => { const c: Partial<Record<Kind, number>> = {}; out.forEach((m, i) => { if (i % 2 === odd) c[m.kind] = (c[m.kind] ?? 0) + 1 }); return c }
  return { evals, moves: out, accuracy: { white: accuracy(0), black: accuracy(1) }, counts: { white: counts(0), black: counts(1) } }
}

const toEval = (lines: Line[], ply: number): Eval => {
  const own = ply % 2 ? -1 : 1
  return { cp: (lines[0]?.cp ?? 0) * own, best: lines[0]?.uci, pv: lines[0]?.pv ?? [], second: lines[1] && lines[1].cp * own }
}
const NODES = 180_000
const cache = new Map<string, Review>()

/** Judge every position with a few engines side by side. */
export async function analyseGame(moves: string[], onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<Review> {
  const key = moves.join(' ')
  const hit = cache.get(key)
  if (hit) return hit
  const total = moves.length + 1
  const evals: Eval[] = Array(total)
  let next = 0, done = 0
  const over = outcomeOf(moves)
  // Leave room for the page itself; phones get two engines at most.
  const cores = navigator.hardwareConcurrency || 2
  const size = Math.min(matchMedia('(pointer: coarse)').matches ? 2 : 4, Math.max(1, cores - 1), total)
  const engines = Array.from({ length: size }, () => new Engine())
  const stop = () => engines.forEach((e) => e.close())
  signal.addEventListener('abort', stop)
  try {
    await Promise.all(engines.map(async (engine) => {
      while (next < total && !signal.aborted) {
        const i = next++
        if (i === moves.length && over) evals[i] = { cp: over.winner ? (over.winner === 'white' ? 100_000 : -100_000) : 0, pv: [] }
        else evals[i] = toEval(await engine.analyse(moves.slice(0, i), NODES), i)
        onProgress(++done, total)
      }
    }))
  } finally { stop(); signal.removeEventListener('abort', stop) }
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
  const r = review(moves, evals)
  cache.set(key, r)
  return r
}
/** How much a different move from this position gives away, in winning chances. */
export async function judgeTry(engine: Engine, moves: string[], before: Eval): Promise<number> {
  const own = moves.length % 2 ? 1 : -1
  const over = outcomeOf(moves)
  const cp = over ? (over.winner ? own * 100_000 : 0) : toEval(await engine.analyse(moves, NODES, 1), moves.length).cp
  return winChance(before.cp * own) - winChance(cp * own)
}
