import { Chess } from 'chess.js'
import data from '../data/puzzles.json'
import openings from '../data/puzzle-openings.json'
import type { Side, Step } from './book'

/** One puzzle as stored: id, position before the opponent's move, moves (from-to), rating, themes by number. */
export type Row = [string, string, string, number, number[]]

export interface Theme { n: number; slug: string; name: string; about: string }
export const THEMES: Theme[] = Object.values(data.themes).map(([slug, name, about], n) => ({ n, slug, name, about }))
export const themeBySlug = new Map(THEMES.map((t) => [t.slug, t]))
export const OPENINGS = new Set<string>(openings)
export const COUNT = '16,000'

const BANDS = { low: data.low, high: data.high - 100 }
export const bandOf = (rating: number) => Math.max(BANDS.low, Math.min(BANDS.high, Math.floor(rating / 100) * 100))
const files = new Map<string, Promise<Row[]>>()
function file(name: string): Promise<Row[]> {
  let p = files.get(name)
  if (!p) {
    p = fetch(`/puzzles/${name}.json`).then((r) => { if (!r.ok) throw new Error(`Puzzles: ${r.status}`); return r.json() as Promise<Row[]> })
    p.catch(() => files.delete(name))
    files.set(name, p)
  }
  return p
}
/** Puzzles from the hundred this rating is in, and `wide` hundreds either side. */
export async function near(rating: number, wide = 1): Promise<Row[]> {
  const mid = bandOf(rating), names: number[] = []
  for (let b = mid - wide * 100; b <= mid + wide * 100; b += 100) if (b >= BANDS.low && b <= BANDS.high) names.push(b)
  return (await Promise.all(names.map((b) => file(String(b))))).flat()
}
export const ofOpening = (slug: string) => file('openings/' + slug)
export const daily = async (day: string) => { const all = await file('daily'); return all[Math.round(Date.parse(day) / 86_400_000) % all.length] }

/** A puzzle close to `target`, not one seen before unless everything has been. */
export function pick(pool: Row[], target: number, seen: ReadonlySet<string>, random = Math.random): Row | undefined {
  const fresh = pool.filter((r) => !seen.has(r[0]))
  const near = (fresh.length ? fresh : pool).toSorted((a, b) => Math.abs(a[3] - target) - Math.abs(b[3] - target))
  return near[Math.floor(random() * Math.min(near.length, 25))]
}

/** Every position of the solution. Step 0 is the opponent's move that sets the puzzle up. */
export function steps(row: Row): Step[] {
  const c = new Chess(row[1])
  return row[2].split(' ').map((m) => {
    const r = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    return { san: r.san, from: r.from, to: r.to, promotion: r.promotion, fen: c.fen(), check: c.isCheck() }
  })
}
export const solver = (row: Row): Side => (row[1].split(' ')[1] === 'w' ? 'black' : 'white')
/** The played move, and whether it solves this step. Any checkmate does, even one the solution does not mention. */
export function attempt(fen: string, move: { from: string; to: string; promotion?: string }, want: Step): { ok: boolean; step: Step; mate: boolean } {
  const c = new Chess(fen)
  const r = c.move(move)
  const mate = c.isCheckmate()
  return { mate, ok: mate || (r.from === want.from && r.to === want.to && r.promotion === want.promotion), step: { san: r.san, from: r.from, to: r.to, promotion: r.promotion, fen: c.fen(), check: c.isCheck() } }
}

/* The path: six halls of ten levels. Your piece is promoted on entering each one. */
export const LANDS = [
  { piece: 'pawn', name: 'Pawn’s Steps' }, { piece: 'knight', name: 'Knight’s Passage' }, { piece: 'bishop', name: 'Bishop’s Court' },
  { piece: 'rook', name: 'Rook’s Keep' }, { piece: 'queen', name: 'Queen’s Gallery' }, { piece: 'king', name: 'King’s Throne' },
] as const
export type PieceName = (typeof LANDS)[number]['piece']
export const TOP = LANDS.length * 10
/** Points to climb from one level to the next. Early levels take a handful of puzzles, late ones a few dozen. */
export const need = (level: number) => 50 + 5 * level
export interface Climb { level: number; into: number; need: number; land: number; /** Place on the path, 0 to 60, with a fraction for the way to the next level. */ at: number; top: boolean }
export function climb(points: number): Climb {
  let level = 0, into = points
  while (level < TOP && into >= need(level)) into -= need(level++)
  const top = level >= TOP
  return { level: level + (top ? 0 : 1), into: top ? need(TOP) : into, need: need(level), land: Math.min(LANDS.length - 1, Math.floor(level / 10)), at: top ? TOP : level + into / need(level), top }
}

export type Outcome = 'solved' | 'helped' | 'missed'
export interface PuzzleState {
  rating: number; tried: number; solved: number; points: number; streak: number; best: number
  seen: string[]
  /** Kept whole, so they can be tried again without a search. */
  missed: Row[]
  rush: { three: number; five: number; survival: number }
  daily: { last: string; streak: number }
}
export type RushMode = keyof PuzzleState['rush']
export const START_RATING = 1000
export const emptyPuzzles = (): PuzzleState => ({ rating: START_RATING, tried: 0, solved: 0, points: 0, streak: 0, best: 0, seen: [], missed: [], rush: { three: 0, five: 0, survival: 0 }, daily: { last: '', streak: 0 } })

/** Elo, with big steps for the first puzzles so that the rating finds its place quickly. */
export function rate(rating: number, tried: number, puzzle: number, won: boolean): number {
  const k = Math.max(16, 120 / (1 + tried / 5))
  const change = k * ((won ? 1 : 0) - 1 / (1 + 10 ** ((puzzle - rating) / 400)))
  return Math.max(100, Math.min(3200, Math.round(rating + (won ? Math.max(1, change) : Math.min(-1, change)))))
}
/** 10 for solving it, up to 5 for speed, up to 5 for a streak. A little for finishing with help. */
export const pointsFor = (o: Outcome, ms: number, streak: number) =>
  o === 'missed' ? 0 : o === 'helped' ? 2 : 10 + (ms < 10_000 ? 5 : ms < 30_000 ? 3 : ms < 60_000 ? 1 : 0) + Math.min(5, streak)

const SEEN = 3000, MISSED = 60
export type Kind = 'rated' | 'practice' | 'retry' | 'daily' | 'rush'
/** The state after one puzzle. Only `rated` moves the rating; everything but a retry moves you along the path. */
export function settle(p: PuzzleState, row: Row, o: Outcome, ms: number, kind: Kind, today: string, yesterday: string): PuzzleState {
  const won = o === 'solved'
  const streak = kind === 'retry' || o === 'helped' ? p.streak : won ? p.streak + 1 : 0
  const missed = p.missed.filter((r) => r[0] !== row[0])
  const next = { ...p, solved: p.solved + (won ? 1 : 0), streak, best: Math.max(p.best, streak),
    seen: [...p.seen.filter((id) => id !== row[0]), row[0]].slice(-SEEN),
    missed: won && kind !== 'rush' ? missed : o === 'solved' ? p.missed : [...missed, row].slice(-MISSED),
    points: p.points + (kind === 'retry' ? (won ? 3 : 0) : kind === 'rush' ? (won ? 3 : 0) : pointsFor(o, ms, p.streak)) }
  if (kind === 'rated') { next.tried++; if (o !== 'helped') next.rating = rate(p.rating, p.tried, row[3], won) }
  if (kind === 'daily' && p.daily.last !== today) {
    next.daily = { last: today, streak: won ? (p.daily.last === yesterday ? p.daily.streak : 0) + 1 : 0 }
    if (won) next.points += 15
  }
  return next
}
/** Puzzle Rush starts very easy and climbs with every puzzle. */
export const rushTarget = (n: number) => Math.min(2700, 550 + n * 45)
export const RUSH: Record<RushMode, { name: string; about: string; ms: number }> = {
  three: { name: '3 minutes', about: 'Fast and frantic', ms: 180_000 }, five: { name: '5 minutes', about: 'Room to think', ms: 300_000 }, survival: { name: 'Survival', about: 'No clock, three strikes', ms: 0 },
}

const isRow = (r: unknown): r is Row => Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'string' && Number.isFinite(r[3]) && Array.isArray(r[4])
const playable = (r: unknown): r is Row => { try { return isRow(r) && steps(r).length > 1 } catch { return false } }
export function parsePuzzles(v: unknown): PuzzleState {
  const out = emptyPuzzles(), s = v as PuzzleState
  if (!s || typeof s !== 'object') return out
  const count = (n: unknown, or = 0) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : or)
  for (const k of ['tried', 'solved', 'points', 'streak', 'best'] as const) out[k] = count(s[k])
  out.rating = Math.max(100, Math.min(3200, count(s.rating, START_RATING)))
  if (Array.isArray(s.seen)) out.seen = s.seen.filter((x) => typeof x === 'string').slice(-SEEN)
  if (Array.isArray(s.missed)) out.missed = s.missed.filter(playable).slice(-MISSED)
  for (const k of ['three', 'five', 'survival'] as const) out.rush[k] = count(s.rush?.[k])
  if (typeof s.daily?.last === 'string') out.daily = { last: s.daily.last, streak: count(s.daily.streak) }
  return out
}
