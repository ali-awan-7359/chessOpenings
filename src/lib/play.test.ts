import { describe, expect, it } from 'vitest'
import { bookReport, flag, material, newGame, outcomeOf, parseGame, pause, play, resume, takeBack, timeLeft, turnOf, type Game } from './game'
import { bookReply, choose, parseInfo } from './engine'
import { addChat, merge, nextRound, parseMsg, receive, type Shared } from './netgame'
import { expand } from './book'

const run = (g: Game, ...sans: string[]) => sans.reduce((x, s) => play(x, s, 0)!, g)

describe('games', () => {
  it('starts from an opening and rejects illegal moves', () => {
    const g = newGame('ruy-lopez')
    expect(g.moves.join(' ')).toBe('e4 e5 Nf3 Nc6 Bb5')
    expect(turnOf(g)).toBe('black')
    expect(play(g, 'Ke4', 0)).toBeNull()
  })
  it('knows how games end', () => {
    expect(outcomeOf(['f3', 'e5', 'g4', 'Qh4#'])).toEqual({ winner: 'black', reason: 'checkmate' })
    expect(run(newGame(), 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8').outcome?.reason).toBe('threefold repetition')
    expect(play(run(newGame(), 'f3', 'e5', 'g4', 'Qh4#'), 'a3', 0)).toBeNull()
  })
  it('runs, pauses and adds increments to the clock', () => {
    let g = resume(newGame('', '3+2'), 1000)
    expect(timeLeft(g, 'white', 6000)).toBe(175_000)
    expect(timeLeft(g, 'black', 6000)).toBe(180_000)
    g = play(g, 'e4', 6000)!
    expect(timeLeft(g, 'white', 9000)).toBe(177_000)
    g = pause(g, 7000)
    expect(timeLeft(g, 'black', 99_000)).toBe(179_000)
    expect(flag(g, 'black', 0).outcome).toEqual({ winner: 'white', reason: 'time' })
  })
  it('takes back to my own move but never past the opening', () => {
    const g = run(newGame('ruy-lopez'), 'a6', 'Ba4', 'Nf6')
    expect(takeBack(g, 'white', 0).moves.at(-1)).toBe('a6')
    expect(takeBack(g, 'black', 0).moves.at(-1)).toBe('Ba4')
    expect(takeBack(newGame('ruy-lopez'), 'black', 0).moves).toHaveLength(5)
    expect(takeBack(run(newGame('ruy-lopez'), 'a6'), 'white', 0).moves).toHaveLength(6)
  })
  it('counts material', () => {
    const fen = expand(['e4', 'd5', 'exd5'])[2].fen
    expect(material(fen, 'white')).toEqual({ taken: ['p'], lead: 1 })
    expect(material(fen, 'black')).toEqual({ taken: [], lead: -1 })
  })
  it('reports where a game left the book', () => {
    const r = bookReport(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'h5', 'a3'])
    expect(r).toMatchObject({ known: 5, name: 'Ruy Lopez' })
    expect(r.options).toContain('a6')
    expect(bookReport([]).known).toBe(0)
  })
  it('refuses broken saved games', () => {
    expect(parseGame({ moves: ['e4', 'e4'], start: 0 })).toBeNull()
    expect(parseGame({ moves: ['e4'], start: 5 })).toBeNull()
    expect(parseGame(null)).toBeNull()
    expect(parseGame(newGame('ruy-lopez', '5+0'))).toEqual({ ...newGame('ruy-lopez', '5+0'), clock: { white: 300_000, black: 300_000, inc: 0, at: undefined } })
  })
})

describe('bot', () => {
  it('reads engine output', () => {
    expect(parseInfo('info depth 3 seldepth 4 multipv 2 score cp -31 nodes 99 nps 1 time 1 pv d2d4 d7d5')).toEqual({ rank: 2, cp: -31, uci: 'd2d4' })
    expect(parseInfo('info depth 3 multipv 1 score mate 2 nodes 9 pv h5f7')!.cp).toBe(99_998)
    expect(parseInfo('info depth 3 multipv 1 score mate -1 nodes 9 pv h5f7')!.cp).toBe(-99_999)
    expect(parseInfo('info string hello')).toBeNull()
  })
  it('prefers better moves', () => {
    const list = [{ uci: 'a', cp: 50 }, { uci: 'b', cp: -600 }]
    expect(choose(list, 70, () => 0.5).uci).toBe('a')
    expect(choose(list, 70, () => 0.99999999).uci).toBe('b')
  })
  it('stays in the chosen opening', () => {
    for (let i = 0; i < 30; i++) expect(play(newGame('ruy-lopez'), bookReply(newGame('ruy-lopez').moves, 'ruy-lopez')!, 0)).not.toBeNull()
    expect(bookReply(['a4', 'a5', 'Ra3'], '')).toBeUndefined()
  })
})

describe('online games', () => {
  const shared = (): Shared => ({ round: 1, hostSide: 'white', opening: '', clock: '3+2', game: resume(newGame('', '3+2'), 0) })
  it('accepts a legal move in turn, once', () => {
    const m = parseMsg({ t: 'move', round: 1, n: 0, san: 'e4', left: 170_000 })!
    const s = receive(shared(), m, 'white', 10)
    expect(s.game.moves).toEqual(['e4'])
    expect(s.game.clock!.white).toBe(170_000)
    expect(receive(s, m, 'white', 20)).toBe(s)
  })
  it('ignores moves that are illegal, out of turn or from another round, and caps the clock', () => {
    const s = shared()
    expect(receive(s, { t: 'move', round: 1, n: 0, san: 'e5' }, 'white', 0)).toBe(s)
    expect(receive(s, { t: 'move', round: 1, n: 0, san: 'e4' }, 'black', 0)).toBe(s)
    expect(receive(s, { t: 'move', round: 2, n: 0, san: 'e4' }, 'white', 0)).toBe(s)
    expect(receive(s, { t: 'move', round: 1, n: 0, san: 'e4', left: 9e9 }, 'white', 0).game.clock!.white).toBe(182_000)
    expect(parseMsg({ t: 'sync', shared: { round: 1, hostSide: 'red', game: {} } })).toBeNull()
    expect(parseMsg('hi')).toBeNull()
  })
  it('catches up after a reconnect without rewinding', () => {
    const a = shared()
    const b = { ...a, game: play(a.game, 'e4', 5)! }
    expect(merge(a, b, 9).game.moves).toEqual(['e4'])
    expect(merge(b, a, 9)).toBe(b)
    expect(merge(undefined, b, 9).game.moves).toEqual(['e4'])
    expect(merge(b, nextRound(b), 9)).toMatchObject({ round: 2, hostSide: 'black' })
  })
  it('shows a chat message once, as plain text', () => {
    expect(parseMsg({ t: 'chat', id: 5, text: 'hi' })).toEqual({ t: 'chat', id: 5, text: 'hi' })
    for (const bad of [{ t: 'chat', id: 5, text: ' ' }, { t: 'chat', id: 5, text: 'x'.repeat(301) }, { t: 'chat', id: 'a', text: 'hi' }, { t: 'chat', id: 5, text: {} }]) expect(parseMsg(bad)).toBeNull()
    const one = addChat([], 'a\n\u202eb', false, 5)
    expect(one).toEqual([{ id: 5, mine: false, text: 'a b' }])
    expect(addChat(one, 'again', false, 5)).toBe(one)
    const two = addChat(addChat(one, 'x', true), 'y', true)
    expect(two[2].id).toBeGreaterThan(two[1].id)
  })
  it('ends on resignation', () => expect(receive(shared(), { t: 'resign', round: 1 }, 'black', 0).game.outcome).toEqual({ winner: 'white', reason: 'resignation' }))
})
