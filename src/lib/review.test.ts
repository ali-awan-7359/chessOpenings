import { describe, expect, it } from 'vitest'
import { play, newGame, readPgn } from './game'
import { fileName, toPgn } from './pgn'
import { BOTS, botOf, GROUPS, habitMove, remark } from './bots'
import { Chess } from 'chess.js'
import { accuracyOf, borderline, costOf, evalText, isSacrifice, review, runsOf, winChance, type Eval } from './review'
import { combine, estimate, fromLichess, predict } from './rating'
import { soundOf } from './sound'

const ev = (cp: number, best?: string, second?: number): Eval => ({ cp, best, pv: best ? [best] : [], second })

describe('review', () => {
  it('grades book moves, a blunder, a missed chance and mate', () => {
    // 1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7#
    const r = review(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(20, 'g8f6'), ev(20, 'g1f3'), ev(0, 'g7g6', 30), ev(99_999, 'h5f7', 100), ev(100_000)])
    expect(r.moves[0].kind).toBe('book')
    expect(r.moves[5]).toMatchObject({ kind: 'blunder', bestSan: 'g6' })
    expect(r.moves[5].text).toContain('mate in 1')
    expect(r.moves[6].loss).toBe(0)
    expect(r.accuracy.white!).toBeGreaterThan(r.accuracy.black!)
    const miss = review(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qe2'], [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(20, 'g8f6'), ev(20, 'g1f3'), ev(0, 'g7g6'), ev(99_999, 'h5f7'), ev(0, 'f8c5')])
    expect(miss.moves[6]).toMatchObject({ kind: 'miss', bestSan: 'Qxf7#' })
  })
  it('says what a blunder hangs', () => {
    const r = review(['e4', 'e5', 'Qg4', 'Nf6', 'Qf5', 'd6', 'Qxf6'], [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(-60, 'g8f6'), ev(-60, 'g4e2'), ev(-80, 'd7d6'), ev(-90, 'f5f3'), ev(-800, 'd8f6')])
    expect(r.moves[6].text).toContain('Qxf6 wins the queen')
  })
  it('tells a real sacrifice from a trade', () => {
    const last = (line: string) => { const c = new Chess(), l = line.split(' '), m = l.pop()!; l.forEach((x) => c.move(x)); return isSacrifice(c.fen(), m) }
    const opera = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5'
    for (const line of [opera, opera + ' cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+', 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5', 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 Nf3 Bb4 Bd3 O-O Bxh7+']) expect(last(line), line).toBe(true)
    for (const line of ['e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', 'e4 e5 Nf3 d6 d4 Nc6 dxe5 dxe5 Qxd8+', 'e4 e5 Nf3', 'e4 e5 f4']) expect(last(line), line).toBe(false)
  })
  it('takes a second look only at close calls', () => {
    expect(borderline(['e4', 'e5'], [ev(30, 'd2d4'), ev(-25, 'c7c5'), ev(-25)])).toEqual([0, 1])
    expect(borderline(['e4', 'e5'], [ev(30, 'e2e4'), ev(30, 'c7c5'), ev(35)])).toEqual([])
  })
  it('weighs accuracy like Lichess', () => {
    expect(accuracyOf([0, 0, 0, 0], [50, 50, 50, 50, 50], 'white')).toBe(100)
    // The same loss hurts more where the game was swinging than in a quiet stretch.
    const quiet = [52, 52, 52, 52, 52, 52, 52, 52, 52]
    expect(accuracyOf([0, 0, 0, 0, 20, 0, 0, 0], [52, 52, 52, 52, 52, 32, 32, 32, 32], 'white')!).toBeLessThan(accuracyOf([20, 0, 0, 0, 0, 0, 0, 0], quiet, 'white')!)
  })
  it('counts missed mates in a game that is already won', () => {
    expect(costOf(99_999, 2600, 1)).toBe(15)
    expect(costOf(99_999, 99_999, 1)).toBe(15)
    expect(costOf(99_998, 99_999, 1)).toBe(0)
    expect(costOf(99_998, 99_998, 1)).toBe(9)
    expect(costOf(-2000, -99_997, 1)).toBe(15)
    expect(costOf(99_996, 99_997, -1)).toBe(0)
    expect(costOf(2000, 1200, 1)).toBeGreaterThan(5)
    expect(costOf(20, -80, 1)).toBeCloseTo(winChance(20) - winChance(-80))
    // 3... Nf6 allows mate in one, and White takes a pawn instead.
    const r = review(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxe5+'], [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(20, 'g8f6'), ev(20, 'g1f3'), ev(0, 'g7g6'), ev(99_999, 'h5f7'), ev(1500, 'c6e5')])
    expect(r.moves[6]).toMatchObject({ kind: 'miss', bestSan: 'Qxf7#' })
    expect(r.moves[6].text).toContain('forced mate in 1')
  })
  it('walks a game backwards in short runs', () => {
    expect(runsOf([0, 1, 5, 6, 7])).toEqual([[7, 6, 5], [1, 0]])
    expect(runsOf(Array.from({ length: 30 }, (_, i) => i)).map((r) => r.length)).toEqual([12, 12, 6])
  })
  it('keeps numbers sane', () => {
    expect(winChance(0)).toBe(50)
    expect(winChance(100_000)).toBeLessThanOrEqual(100)
    expect(evalText(-150)).toBe('−1.5')
    expect(evalText(99_997)).toBe('Mate in 3')
    expect(review([], [ev(0)]).accuracy.white).toBeNull()
  })
  it('reads PGN with clocks and names', () => {
    expect(readPgn('[White "Ann"]\n[Black "?"]\n\n1. e4 {[%clk 0:09:58]} 1... e5 {[%clk 0:09:55]} 2. Nf3 *')).toEqual({ moves: ['e4', 'e5', 'Nf3'], white: 'Ann', black: undefined })
    expect(readPgn('nonsense')).toBeNull()
  })
})

describe('estimated Elo', () => {
  it('matches the model it was fitted with', () => {
    // log moves 3.434, log pawn loss 3.279, log chance loss 1.177, half the moves within 1%, five in six within 2%.
    expect(Math.abs(predict([-3.278969, 0.5, 0.833333, 0, 0.5 * (31 / 30), 0.833333 * (31 / 30), -0.177211 * (31 / 30), 0, 3.433987]) - 1521.3)).toBeLessThan(1)
  })
  const game = (drop: number) => Array.from({ length: 61 }, (_, i) => (i % 4 === 1 ? -drop : 20))
  it('rates cleaner play higher, and says nothing about very short games', () => {
    expect(estimate(game(10), 'white')!.rating).toBeGreaterThan(estimate(game(250), 'white')!.rating)
    expect(estimate(game(10).slice(0, 12), 'white')).toBeNull()
    const known = estimate(game(10), 'white', 1500)!
    expect(known.known).toBe(true)
    expect(Math.abs(known.rating - 1500)).toBeLessThan(500)
  })
  it('never rates cleaner play lower', () => {
    const at = [400, 250, 150, 80, 40, 10, 0].map((d) => estimate(game(d), 'black')!.rating + estimate(game(d), 'white')!.rating)
    expect(at).toEqual([...at].sort((a, b) => a - b))
  })
  it('learns from a result only what it can say', () => {
    const base = estimate(game(100), 'white')!.rating, after = (rating: number, score: number) => estimate(game(100), 'white', undefined, { rating, score })!.rating
    expect(Math.abs(after(base - 1000, 1) - base)).toBeLessThanOrEqual(50)
    expect(after(base + 600, 1)).toBeGreaterThan(base + 100)
    expect(after(base - 600, 0)).toBeLessThan(base - 100)
  })
  it('gets surer with more games', () => {
    const few = combine([1400, 1400]), many = combine(Array(12).fill(1400))
    expect(many.high - many.low).toBeLessThan(few.high - few.low)
    expect(many.rating).toBeGreaterThan(few.rating)
    expect(combine(Array(12).fill(800)).rating).toBeLessThan(800)
    expect(fromLichess(1905, false)).toBe(1655)
  })
})

it('gives each kind of move its sound', () => {
  expect(['e4', 'exd5', 'O-O', 'e8=Q', 'Qxf7#'].map((m) => soundOf(m))).toEqual(['move', 'capture', 'castle', 'promote', 'check'])
  expect(soundOf('e4', true)).toBe('reply')
})

describe('bots', () => {
  it('are sorted by strength, each in the right group', () => {
    expect(BOTS.map((b) => b.rating)).toEqual(BOTS.map((b) => b.rating).sort((a, b) => a - b))
    expect(new Set(BOTS.map((b) => b.id)).size).toBe(BOTS.length)
    for (const g of GROUPS) expect(BOTS.filter((b) => b.group === g).length).toBeGreaterThan(3)
    expect(botOf('e1500')).toMatchObject({ name: 'Stockfish', rating: 1500 })
    expect(botOf('e9999')).toBeUndefined()
    expect(botOf('nobody')).toBeUndefined()
  })
  it('only ever play legal moves', () => {
    for (const bot of BOTS.filter((b) => b.habit)) for (let n = 0; n < 2; n++) {
      let g = newGame()
      for (let i = 0; i < 16 && !g.outcome; i++) {
        const san = habitMove(bot, g.moves, () => Math.random() * 0.05) ?? habitMove(BOTS[0], g.moves, () => 0)!
        const next = play(g, san, 0)
        expect(next, `${bot.name} ${san}`).not.toBeNull()
        g = next!
      }
    }
  })
  it('follow their habits', () => {
    const by = (id: string) => BOTS.find((b) => b.id === id)!
    expect(habitMove(by('echo'), ['e4'], () => 0)).toBe('e5')
    expect(habitMove(by('bruno'), ['e4', 'd5', 'a3'], () => 0)).toBe('dxe4')
    expect(habitMove(by('dot'), ['e4'], () => 0)).toMatch(/^[a-h]/)
    expect(habitMove(by('full'), ['e4'], () => 0)).toBeUndefined()
  })
  it('greet once, then comment', () => {
    const pip = BOTS[0]
    expect(remark(pip, [], 0, 'black')).toBe(pip.say.start)
    expect(remark(pip, ['e4', 'e5'], 0, 'black')).toBeUndefined()
    expect(remark(pip, ['e4', 'd5', 'Nf3', 'dxe4'], 0, 'black')).toBe(pip.say.take)
  })
})

describe('PGN export', () => {
  const mate = ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#']
  it('writes a game that reads back the same', () => {
    const game = { moves: mate, white: 'You', black: 'Ann "The \\ Rook"', date: new Date(2026, 11, 5, 23).getTime() }
    const text = toPgn(game)
    expect(text).toContain('[Date "2026.12.05"]')
    expect(text).toContain('[Result "1-0"]')
    expect(text).toContain('[Opening "')
    expect(text.trim().endsWith('Qxf7# 1-0')).toBe(true)
    expect(readPgn(text)).toMatchObject({ moves: mate, white: 'You' })
    expect(fileName(game)).toBe('chess-2026-12-05-you-vs-ann-the-rook.pgn')
  })
  it('knows draws, time and unfinished games, and keeps lines short', () => {
    expect(toPgn({ moves: ['e4'], white: 'a', black: 'b' })).toContain('1. e4 *')
    expect(toPgn({ moves: ['e4'], white: 'a', black: 'b', outcome: { reason: 'agreement' } })).toContain('1. e4 1/2-1/2')
    expect(toPgn({ moves: ['e4'], white: 'a', black: 'b', outcome: { winner: 'black', reason: 'time' } })).toMatch(/Termination "time forfeit"[^]*1\. e4 0-1/)
    const long = Array.from({ length: 60 }, (_, i) => ['Nf3', 'Nf6', 'Ng1', 'Ng8'][i % 4])
    expect(Math.max(...toPgn({ moves: long, white: 'a', black: 'b' }).split('\n').map((l) => l.length))).toBeLessThan(80)
  })
})
