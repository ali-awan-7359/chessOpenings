import { describe, expect, it } from 'vitest'
import { play, newGame, readPgn } from './game'
import { BOTS, habitMove, remark } from './bots'
import { evalText, review, winChance, type Eval } from './review'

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

describe('bots', () => {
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
