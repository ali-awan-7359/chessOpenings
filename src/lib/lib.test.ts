import { describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { allLines, bookMoves, destsOf, expand, families, familyBySlug, judge, knownFor, variationBySlug, lineAt, numbered, popular, searchFamilies, START, trainable, userMoves } from './book'
import { empty, INTERVALS, parseState, review, streak, dayKey, cardKey } from './store'
import { buildSession } from './session'

const NOW = new Date(2026, 5, 10, 15).getTime()
const DAY = 86_400_000

describe('book', () => {
  it('keeps every line in exactly one family, with unique slugs', () => {
    expect(families.reduce((n, f) => n + f.lines.length, 0)).toBe(allLines.length)
    expect(familyBySlug.size).toBe(families.length)
    expect(new Set(allLines.map((l) => l.id)).size).toBe(allLines.length)
  })
  it('has a book family for every guide', () => expect(popular.every(Boolean)).toBe(true))
  it('gives every family something to train', () => {
    for (const f of families) {
      const lines = trainable(f.lines, f.side)
      expect(lines.length, f.name).toBeGreaterThan(0)
      for (const l of lines) expect(userMoves(l.moves.length, f.side)).toBeGreaterThan(0)
    }
  })
  it('carries every line on far enough to practise, with legal moves', () => {
    for (const l of allLines) {
      expect(l.full.slice(0, l.moves.length), l.name).toEqual(l.moves)
      const end = expand(l.full).at(-1)!
      if (l.full.length < 20) expect(new Chess(end.fen).isGameOver(), `${l.name}: ${l.id}`).toBe(true)
    }
  }, 60_000)
  it('knows the main lines of every opening', () => {
    for (const f of families) expect(knownFor(f).length, f.name).toBeGreaterThan(0)
    for (const v of variationBySlug.values()) { const ids = knownFor(v.family, v).map((k) => k.line.id); expect(new Set(ids).size, v.slug).toBe(ids.length) }
    for (const f of families) { const runs = knownFor(f).map((k) => k.line.full.join(' ')); expect(new Set(runs).size, f.name).toBe(runs.length) }
    expect(knownFor(familyBySlug.get('sicilian-defense')!)[0].label).toBe('Najdorf Variation')
  })
  it('expands to the stored position', () => {
    for (const l of allLines.filter((_, i) => i % 40 === 0)) expect(lineAt(expand(l.moves).at(-1)!.fen)?.epd).toBe(l.epd)
  })
  it('judges right, wrong and wrong-but-book moves', () => {
    const [first] = expand(['e4'])
    expect(judge(START, 'e2', 'e4', first)).toEqual({ ok: true })
    expect(judge(START, 'd2', 'd4', first)).toMatchObject({ ok: false, san: 'd4', book: expect.stringContaining('Queen') })
    expect(judge(first.fen, 'h7', 'h6', expand(['e4', 'e5'])[1])).toMatchObject({ ok: false, san: 'h6' })
  })
  it('lists book moves', () => {
    expect(bookMoves([], START)[0].san).toBe('e4')
    expect(bookMoves(['e4'], expand(['e4'])[0].fen).map((m) => m.san)).toContain('c5')
    expect(destsOf(START).size).toBe(10)
  })
  it('numbers moves', () => {
    expect(numbered(['e4', 'e5', 'Nf3'])).toBe('1. e4 e5 2. Nf3')
    expect(numbered(['e4', 'e5', 'Nf3'], 1)).toBe('1… e5 2. Nf3')
  })
  it('searches by name, accent-free name, code and moves', () => {
    const names = (q: string) => searchFamilies(q, '', '').map((f) => f.name)
    expect(names('najdorf')).toEqual(['Sicilian Defense'])
    expect(names('grunfeld')).toContain('Grünfeld Defense')
    expect(names('B90')).toContain('Sicilian Defense')
    expect(names('1. e4 c6')).toContain('Caro-Kann Defense')
    expect(names('zzzz')).toEqual([])
  })
})

describe('review schedule', () => {
  it('climbs on clean due runs and ignores early repeats', () => {
    const a = review(undefined, 0, NOW)
    expect(a.box).toBe(1)
    expect(review(a, 0, NOW).box).toBe(1)
    const b = review(a, 0, NOW + DAY)
    expect(b.box).toBe(2)
    expect(dayKey(b.due)).toBe(dayKey(NOW + 4 * DAY))
  })
  it('drops on slips and stays in range', () => {
    expect(review({ box: 5, due: 0, reps: 5, slips: 0, last: 0 }, 2, NOW)).toMatchObject({ box: 3, slips: 2 })
    expect(review({ box: 6, due: 0, reps: 5, slips: 0, last: 0 }, 0, NOW).box).toBe(INTERVALS.length - 1)
  })
  it('counts streaks through yesterday', () => {
    const d = (n: number) => dayKey(NOW - n * DAY)
    expect(streak({ [d(1)]: 1, [d(2)]: 3 }, NOW)).toBe(2)
    expect(streak({ [d(0)]: 1, [d(2)]: 3 }, NOW)).toBe(1)
    expect(streak({}, NOW)).toBe(0)
  })
  it('rejects bad backups and drops bad cards', () => {
    expect(parseState('nope')).toBeNull()
    expect(parseState('{}')).toBeNull()
    expect(parseState('{"cards":{"white:e4":{"box":"x"}}}')!.cards).toEqual({})
    expect(parseState(JSON.stringify(empty()))).toEqual(empty())
  })
})

describe('sessions', () => {
  it('puts due lines first and leaves moves to play after a skip', () => {
    const f = familyBySlug.get('ruy-lopez')!
    const lines = trainable(f.lines, 'white')
    const s = empty()
    s.cards[cardKey(lines.at(-1)!.id, 'white')] = { box: 1, due: NOW - 1, reps: 1, slips: 0, last: 0 }
    const tasks = buildSession('f:ruy-lopez', undefined, s, NOW)
    expect(tasks[0].line.id).toBe(lines.at(-1)!.id)
    for (const fam of families) for (const side of ['white', 'black'] as const)
      for (const t of buildSession('f:' + fam.slug, side, s, NOW))
        expect(userMoves(t.line.full.length, side) - userMoves(t.skipTo, side), fam.name).toBeGreaterThan(0)
  })
  it('builds due, mixed and custom sessions', () => {
    const s = empty()
    s.custom = [{ name: 'Mine', moves: 'e4 e5 Nf3', side: 'black' }]
    s.cards['black:e4 e5 Nf3'] = { box: 1, due: 0, reps: 1, slips: 0, last: 0 }
    expect(buildSession('due', undefined, s, NOW)).toMatchObject([{ side: 'black', line: { name: 'Mine' } }])
    expect(buildSession('mix', undefined, s, NOW)).toHaveLength(10)
    expect(buildSession('mine', undefined, s, NOW)).toHaveLength(1)
    expect(buildSession('f:nope', undefined, s, NOW)).toEqual([])
  })
})

describe('quiz', () => {
  it('always offers four different names including the answer', async () => {
    const { ask } = await import('./quiz')
    for (const level of ['openings', 'variations'] as const) for (let i = 0; i < 300; i++) {
      const q = ask(level)
      expect(new Set(q.options).size).toBe(4)
      expect(q.options).toContain(q.answer)
    }
  })
})
