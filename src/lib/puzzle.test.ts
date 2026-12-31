import { expect, test } from 'vitest'
import { attempt, climb, emptyPuzzles, LANDS, need, parsePuzzles, pick, pointsFor, rate, rushTarget, settle, solver, steps, TOP, type Row } from './puzzle'
import { empty, parseState } from './store'

const back: Row = ['x1', '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 1', 'a2a7 b1b8', 900, [0]]

test('the opponent moves first, then you solve', () => {
  expect(solver(back)).toBe('white')
  const s = steps(back)
  expect(s.map((x) => x.san)).toEqual(['Ra7', 'Rb8#'])
  expect(attempt(s[0].fen, { from: 'b1', to: 'b8' }, s[1]).ok).toBe(true)
  expect(attempt(s[0].fen, { from: 'b1', to: 'b7' }, s[1]).ok).toBe(false)
})
test('any checkmate solves it, and the right piece is needed to promote', () => {
  const two = steps(['x', '6k1/5ppp/8/8/8/8/5PPP/1R1R2K1 b - - 0 1', 'h7h6 b1b8', 1, []])
  const other = new Array(two[0]).map((s) => s.fen)[0].replace('5pp1/7p', '5ppp/8')
  expect(attempt(other, { from: 'd1', to: 'd8' }, two[1])).toMatchObject({ ok: true, mate: true })
  const p = steps(['x', '8/P6k/8/8/8/8/8/K7 b - - 0 1', 'h7h6 a7a8q', 1, []])
  expect(attempt(p[0].fen, { from: 'a7', to: 'a8', promotion: 'n' }, p[1]).ok).toBe(false)
})
test('rating moves the right way, quickly at first', () => {
  expect(rate(1000, 0, 1000, true)).toBe(1060)
  expect(rate(1000, 100, 1000, false)).toBe(992)
  expect(rate(3000, 100, 400, true)).toBe(3001)
  expect(rate(100, 0, 2000, false)).toBe(100)
})
test('levels: each takes a little longer, ten to a land, and the path has an end', () => {
  expect(climb(0)).toMatchObject({ level: 1, land: 0, at: 0, top: false })
  expect(climb(need(0) - 1).level).toBe(1)
  expect(climb(need(0))).toMatchObject({ level: 2, into: 0, at: 1 })
  let sum = 0
  for (let i = 0; i < TOP; i++) { expect(climb(sum).land).toBe(Math.floor(i / 10)); sum += need(i) }
  expect(climb(sum - 1).top).toBe(false)
  expect(climb(sum)).toMatchObject({ level: TOP, land: LANDS.length - 1, at: TOP, top: true })
  expect(climb(1e9).at).toBe(TOP)
})
test('settling: rating, streak, missed list, daily and rush', () => {
  const go = (p = emptyPuzzles(), o: 'solved' | 'helped' | 'missed' = 'solved', kind: Parameters<typeof settle>[4] = 'rated') => settle(p, back, o, 5000, kind, '2027-01-02', '2027-01-01')
  const won = go()
  expect(won).toMatchObject({ tried: 1, solved: 1, streak: 1, best: 1, points: 15, seen: ['x1'], missed: [] })
  expect(won.rating).toBeGreaterThan(1000)
  const lost = go(won, 'missed')
  expect(lost).toMatchObject({ streak: 0, best: 1, points: 15, missed: [back] })
  expect(lost.rating).toBeLessThan(won.rating)
  expect(go(lost, 'solved', 'retry')).toMatchObject({ missed: [], rating: lost.rating, points: 18, streak: 0 })
  expect(go(emptyPuzzles(), 'helped')).toMatchObject({ rating: 1000, points: 2, streak: 0, missed: [back] })
  expect(go(emptyPuzzles(), 'solved', 'practice').rating).toBe(1000)
  const d = go({ ...emptyPuzzles(), daily: { last: '2027-01-01', streak: 4 } }, 'solved', 'daily')
  expect(d.daily).toEqual({ last: '2027-01-02', streak: 5 })
  expect(go(d, 'solved', 'daily').daily.streak).toBe(5)
  expect(go({ ...emptyPuzzles(), daily: { last: '2026-12-30', streak: 4 } }, 'solved', 'daily').daily.streak).toBe(1)
  expect(pointsFor('solved', 90_000, 99)).toBe(15)
})
test('picks near the target and avoids repeats while it can', () => {
  const pool = Array.from({ length: 100 }, (_, i): Row => [`p${i}`, '', '', 1000 + i * 10, []])
  for (let i = 0; i < 50; i++) expect(Math.abs(pick(pool, 1500, new Set())![3] - 1500)).toBeLessThanOrEqual(130)
  expect(pick(pool, 1500, new Set(pool.slice(1).map((r) => r[0])))![0]).toBe('p0')
  expect(pick(pool, 1500, new Set(pool.map((r) => r[0])))).toBeDefined()
  expect(pick([], 1500, new Set())).toBeUndefined()
  expect(rushTarget(0)).toBeLessThan(rushTarget(10))
})
test('saved puzzle progress survives a round trip, and bad data does not', () => {
  const s = { ...empty(), puzzles: settle(emptyPuzzles(), back, 'missed', 1, 'rated', 'a', 'b') }
  expect(parseState(JSON.stringify(s))).toEqual(s)
  expect(parseState('{"cards":{}}')!.puzzles).toEqual(emptyPuzzles())
  expect(parsePuzzles({ rating: 'x', seen: [1, 'a'], missed: [['a', 'bad fen', 'e2e4', 1, []]], points: -5 })).toEqual({ ...emptyPuzzles(), seen: ['a'] })
})
