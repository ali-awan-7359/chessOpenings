import { Chess } from 'chess.js'
import type { Side } from './book'

export interface Level { elo?: number; time?: number; depth?: number; nodes?: number; lines?: number; loose?: number }
export type Habit = 'random' | 'greedy' | 'pawns' | 'queen' | 'copy'
export interface Bot {
  id: string; name: string; group: 'Just for fun' | 'Learning' | 'Serious'
  piece: 'p' | 'n' | 'b' | 'r' | 'q' | 'k'; color: string
  about: string
  level: Level
  /** How often a habit decides the move instead of the engine. */
  habit?: { kind: Habit; often: number }
  /** How many half-moves of theory it knows. */
  book: number
  favourite?: Partial<Record<Side, string>>
  say: { start: string; take: string; lost: string; check: string; win: string; lose: string }
}
const FULL: Level = { time: 1000 }
export const BEST = FULL

export const BOTS: Bot[] = [
  { id: 'pip', name: 'Pip', group: 'Just for fun', piece: 'p', color: '#f2b84b', about: 'Learned the rules this morning. Moves whatever is nearest.', level: { depth: 1, lines: 10, loose: 900 }, habit: { kind: 'random', often: 0.85 }, book: 0,
    say: { start: 'Hi! Which one is the horse?', take: 'Oh! Was that yours?', lost: 'I wasn’t using that one anyway.', check: 'Did I do something?', win: 'I won? Are you sure?', lose: 'That was fun! Again?' } },
  { id: 'dot', name: 'Dot', group: 'Just for fun', piece: 'p', color: '#e78fb3', about: 'Loves pawns. Pushes them all, and forgets the rest.', level: { depth: 2, lines: 8, loose: 400 }, habit: { kind: 'pawns', often: 0.7 }, book: 0,
    say: { start: 'Pawns first. Always pawns.', take: 'Well done, little one.', lost: 'Not my pawn!', check: 'The pawns made me do it.', win: 'Told you. Pawns.', lose: 'My pawns fought bravely.' } },
  { id: 'bruno', name: 'Bruno', group: 'Just for fun', piece: 'r', color: '#e0784f', about: 'Takes anything he can reach. Never asks why it was free.', level: { depth: 2, lines: 8, loose: 350 }, habit: { kind: 'greedy', often: 0.8 }, book: 0,
    say: { start: 'I’m hungry.', take: 'Mine!', lost: 'Hey, I was eating that.', check: 'Out of my way!', win: 'Delicious.', lose: 'I’m full now anyway.' } },
  { id: 'echo', name: 'Echo', group: 'Just for fun', piece: 'n', color: '#8fc7d9', about: 'Copies your moves when it can. Set a trap for that.', level: { depth: 2, lines: 6, loose: 180 }, habit: { kind: 'copy', often: 0.7 }, book: 0,
    say: { start: 'Good luck. Good luck.', take: 'You would have done the same.', lost: 'I’ll remember that one.', check: 'Check. Your turn to say it.', win: 'I learned it all from you.', lose: 'Can I copy that?' } },
  { id: 'queenie', name: 'Queenie', group: 'Just for fun', piece: 'q', color: '#c59be8', about: 'Her queen is out by move two and never goes home.', level: { depth: 3, lines: 6, loose: 130 }, habit: { kind: 'queen', often: 0.25 }, book: 0,
    say: { start: 'Make way for the queen.', take: 'She does as she pleases.', lost: 'How rude.', check: 'Bow, please.', win: 'Naturally.', lose: 'Fine. She was tired.' } },
  { id: 'beginner', name: 'Benji', group: 'Learning', piece: 'p', color: '#9ccf7c', about: 'Knows the basics and still leaves pieces hanging.', level: { depth: 3, lines: 6, loose: 150 }, habit: { kind: 'random', often: 0.05 }, book: 4,
    say: { start: 'I’ve been practising!', take: 'Got one!', lost: 'I didn’t see that.', check: 'Check! I think.', win: 'Yes! Wait until I tell my mum.', lose: 'Good game. What should I have done?' } },
  { id: 'rosa', name: 'Rosa', group: 'Learning', piece: 'n', color: '#ef6f6c', about: 'Gives up pawns for an attack. Every game is a gambit.', level: { depth: 4, lines: 6, loose: 125 }, book: 10, favourite: { white: 'kings-gambit', black: 'latvian-gambit' },
    say: { start: 'Material is overrated.', take: 'Now it gets interesting.', lost: 'Keep it. I have tempo.', check: 'Run!', win: 'Worth every pawn.', lose: 'But wasn’t it beautiful?' } },
  { id: 'casual', name: 'Otis', group: 'Learning', piece: 'b', color: '#d9a066', about: 'Plays sensible moves over coffee, with the odd slip.', level: { depth: 4, lines: 6, loose: 90 }, book: 8,
    say: { start: 'No rush. Coffee’s hot.', take: 'I’ll take that, thanks.', lost: 'Fair enough.', check: 'Careful now.', win: 'Nice game. Same time tomorrow?', lose: 'You’ve got better.' } },
  { id: 'club', name: 'Ingrid', group: 'Serious', piece: 'r', color: '#7fa8d6', about: 'A steady club player. Set to about 1900.', level: { elo: 1900, time: 300 }, book: 10,
    say: { start: 'Touch move. Just kidding.', take: 'A fair trade.', lost: 'Noted.', check: 'Check.', win: 'Good game. Let’s look at move twelve.', lose: 'Well played.' } },
  { id: 'strong', name: 'Viktor', group: 'Serious', piece: 'b', color: '#6fae9b', about: 'Punishes loose moves. Set to about 2200.', level: { elo: 2200, time: 500 }, book: 14,
    say: { start: 'Begin.', take: 'As expected.', lost: 'Interesting.', check: 'Check.', win: 'You resisted longer than most.', lose: 'I must study this.' } },
  { id: 'expert', name: 'Selene', group: 'Serious', piece: 'q', color: '#a9b4c9', about: 'Quiet, patient, very hard to beat. Set to about 2600.', level: { elo: 2600, time: 700 }, book: 16,
    say: { start: 'I already see the endgame.', take: 'Inevitable.', lost: 'A small price.', check: 'Check.', win: 'It was decided ten moves ago.', lose: 'Remarkable.' } },
  { id: 'full', name: 'Stockfish', group: 'Serious', piece: 'k', color: '#f1e9cf', about: 'The engine with no limits. Bring a friend.', level: FULL, book: 16,
    say: { start: 'Ready.', take: 'Captured.', lost: 'Calculated.', check: 'Check.', win: 'Game over.', lose: 'Please report this bug.' } },
]
export const botById = new Map(BOTS.map((b) => [b.id, b]))

const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
/** The move a bot's habit picks, or undefined to leave it to the engine. */
export function habitMove(bot: Bot, moves: string[], random = Math.random): string | undefined {
  if (!bot.habit || random() >= bot.habit.often) return undefined
  const chess = new Chess()
  let last
  for (const m of moves) last = chess.move(m)
  const legal = chess.moves({ verbose: true })
  const any = <T,>(list: T[]) => list[Math.floor(random() * list.length)]
  const kind = bot.habit.kind
  if (kind === 'random') return any(legal)?.san
  if (kind === 'greedy') {
    const top = Math.max(0, ...legal.map((m) => (m.captured ? VALUE[m.captured] : 0)))
    return top ? any(legal.filter((m) => m.captured && VALUE[m.captured] === top)).san : undefined
  }
  if (kind === 'pawns') return any(legal.filter((m) => m.piece === 'p'))?.san
  if (kind === 'copy') {
    const flip = (sq: string) => sq[0] + (9 - Number(sq[1]))
    return last && legal.find((m) => m.piece === last.piece && m.from === flip(last.from) && m.to === flip(last.to))?.san
  }
  const foe = chess.turn() === 'w' ? 'b' : 'w'
  return any(legal.filter((m) => m.piece === 'q' && !chess.isAttacked(m.to, foe)))?.san
}

/** What a bot says about the latest moves, if anything. */
export function remark(bot: Bot, moves: string[], start: number, side: Side): string | undefined {
  if (moves.length <= start + 1 && !(moves.length > start && (moves.length % 2 === 1) !== (side === 'white'))) return bot.say.start
  const its = (moves.length % 2 === 1) === (side === 'white')
  const last = moves[moves.length - 1]
  if (!its) return last.includes('x') && moves.length % 3 !== 0 ? bot.say.lost : undefined
  if (last.endsWith('+')) return bot.say.check
  return last.includes('x') && moves.length % 3 !== 0 ? bot.say.take : undefined
}
