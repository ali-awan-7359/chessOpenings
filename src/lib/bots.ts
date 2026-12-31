import { Chess } from 'chess.js'
import type { Side } from './book'
import type { Face } from '../components/Avatar'

export interface Level { elo?: number; time?: number; depth?: number; nodes?: number; lines?: number; loose?: number; /** Go on from the last search instead of starting clean. */ keep?: boolean }
export type Habit = 'random' | 'greedy' | 'pawns' | 'queen' | 'copy'
export const GROUPS = ['Beginner', 'Intermediate', 'Advanced', 'Master'] as const
export interface Bot {
  id: string; name: string; group: (typeof GROUPS)[number]
  /** About how strong it plays, on chess.com's rapid scale. */
  rating: number
  face: Face | 'fish'
  about: string
  /** Bots with a habit get a stronger engine, to make up for what the habit costs. */
  level: Level
  /** How often a habit decides the move instead of the engine. */
  habit?: { kind: Habit; often: number }
  /** How many half-moves of opening theory it knows. */
  book: number
  favourite?: Partial<Record<Side, string>>
  say: Say
}
interface Say { start: string; take: string; lost: string; check: string; win: string; lose: string }
export const BEST: Level = { time: 1000 }
export const TOP = 3200, LOW = 200

const bot = (id: string, name: string, rating: number, about: string, face: Face | 'fish', book: number, say: string[], more: Partial<Pick<Bot, 'habit' | 'favourite' | 'level'>> = {}): Bot => ({
  id, name, rating, about, face, book, group: rating < 800 ? 'Beginner' : rating < 1400 ? 'Intermediate' : rating < 2000 ? 'Advanced' : 'Master', level: levelFor(rating),
  say: { start: say[0], take: say[1], lost: say[2], check: say[3], win: say[4], lose: say[5] }, ...more,
})
/**
 * Engine settings for a rating, measured by letting the settings play each other and rating their moves like a player's.
 * Weak levels look only a move or so ahead and pick loosely among several moves. Stockfish's own strength setting
 * covers the middle; its numbers are not chess.com's, so they are translated here.
 */
export function levelFor(rating: number): Level {
  const at = (...points: [number, number][]) => {
    const i = Math.max(1, Math.min(points.length - 1, points.findIndex(([r]) => r >= rating) >>> 0)), [r0, v0] = points[i - 1], [r1, v1] = points[i]
    return Math.round(v0 + ((rating - r0) * (v1 - v0)) / (r1 - r0))
  }
  if (rating <= 600) return { depth: 1, lines: 12, loose: at([260, 200], [450, 120], [735, 60]) }
  if (rating <= 850) return { depth: 2, lines: 10, loose: at([540, 140], [785, 80], [900, 60]) }
  if (rating <= 1200) return { depth: 3, lines: 8, loose: at([915, 90], [1175, 60]) }
  if (rating <= 1500) return { depth: 4, lines: 6, loose: at([1145, 110], [1340, 80], [1500, 60]) }
  if (rating <= 1750) return { depth: 5, lines: 5, loose: at([1600, 60], [1740, 35]) }
  if (rating < 2550) return { elo: Math.min(3190, at([1690, 2300], [1950, 2650], [2250, 2900], [2520, 3150])), time: 200 }
  return { depth: rating < 2700 ? 8 : rating < 2900 ? 10 : 13 }
}
const LIGHT = '#f3c9a5', FAIR = '#f7d7bd', TAN = '#d9a074', BROWN = '#a86b42', DARK = '#7a4a2d'

export const BOTS: Bot[] = [
  bot('pip', 'Pip', 200, 'Learned the rules this morning. Moves whatever is nearest.', { skin: FAIR, hair: '#c9722f', style: 'spiky', top: '#3f8f6b', bg: '#f2b84b', mouth: 'open', brow: 'up', extras: ['freckles'] }, 0,
    ['Hi! Which one is the horse?', 'Oh! Was that yours?', 'I wasn’t using that one anyway.', 'Did I do something?', 'I won? Are you sure?', 'That was fun! Again?'], { habit: { kind: 'random', often: 0.45 }, level: levelFor(300) }),
  bot('dot', 'Dot', 300, 'Loves pawns. Pushes them all, and forgets the rest.', { skin: BROWN, hair: '#2b1a14', style: 'braids', top: '#f5e4a8', bg: '#e78fb3', mouth: 'grin', extras: ['bow'], tint: '#f7c948' }, 0,
    ['Pawns first. Always pawns.', 'Well done, little one.', 'Not my pawn!', 'The pawns made me do it.', 'Told you. Pawns.', 'My pawns fought bravely.'], { habit: { kind: 'pawns', often: 0.4 }, level: levelFor(500) }),
  bot('bruno', 'Bruno', 400, 'Takes anything he can reach. Never asks why it was free.', { skin: LIGHT, hair: '#4b2e1e', style: 'short', top: '#5b3a29', bg: '#e0784f', mouth: 'grin', brow: 'stern', extras: ['beard'] }, 0,
    ['I’m hungry.', 'Mine!', 'Hey, I was eating that.', 'Out of my way!', 'Delicious.', 'I’m full now anyway.'], { habit: { kind: 'greedy', often: 0.7 } }),
  bot('echo', 'Echo', 500, 'Copies your moves when it can. Set a trap for that.', { skin: TAN, hair: '#2a5f74', style: 'bob', top: '#20414f', bg: '#8fc7d9', mouth: 'flat', extras: ['headphones'], tint: '#f0f4f6' }, 0,
    ['Good luck. Good luck.', 'You would have done the same.', 'I’ll remember that one.', 'Check. Your turn to say it.', 'I learned it all from you.', 'Can I copy that?'], { habit: { kind: 'copy', often: 0.5 }, level: levelFor(750) }),
  bot('mabel', 'Mabel', 600, 'Plays between rows of knitting. Drops a stitch now and then.', { skin: FAIR, hair: '#e4e2e0', style: 'bun', top: '#8d5a86', bg: '#cdb4db', extras: ['round', 'wrinkles', 'earrings'], tint: '#7a5a8a' }, 2,
    ['Sit down, dear. Tea?', 'I’ll tidy that away.', 'Oh, bother.', 'Mind your king, dear.', 'Beginner’s luck, at my age.', 'Lovely game. One more row, then.']),
  bot('beginner', 'Benji', 700, 'Knows the basics and still leaves pieces hanging.', { skin: BROWN, hair: '#1f1512', style: 'afro', top: '#e8553f', bg: '#9ccf7c', mouth: 'grin', extras: ['hoodie'] }, 4,
    ['I’ve been practising!', 'Got one!', 'I didn’t see that.', 'Check! I think.', 'Yes! Wait until I tell my mum.', 'Good game. What should I have done?'], { favourite: { white: 'italian-game' } }),
  bot('queenie', 'Queenie', 800, 'Her queen is out by move two and never goes home.', { skin: LIGHT, hair: '#d9a441', style: 'long', top: '#6d3fa0', bg: '#c59be8', mouth: 'smirk', brow: 'up', extras: ['crown', 'earrings'] }, 0,
    ['Make way for the queen.', 'She does as she pleases.', 'How rude.', 'Bow, please.', 'Naturally.', 'Fine. She was tired.'], { habit: { kind: 'queen', often: 0.2 }, level: levelFor(950) }),
  bot('tariq', 'Tariq', 900, 'Plays on the bus. Quick moves, one eye on his stop.', { skin: TAN, hair: '#1d1a1c', style: 'cap', top: '#2f6fb0', bg: '#ffd37a', extras: ['stubble', 'headphones'], tint: '#d8402f' }, 6,
    ['Six stops. Let’s go.', 'Next stop, yours.', 'Bumpy road.', 'Doors closing!', 'And that’s my stop.', 'I was distracted by a pigeon.'], { favourite: { white: 'scotch-game', black: 'scandinavian-defense' } }),
  bot('rosa', 'Rosa', 1000, 'Gives up pawns for an attack. Every game is a gambit.', { skin: TAN, hair: '#7c2230', style: 'curly', top: '#1f1d2b', bg: '#ef6f6c', mouth: 'smirk', brow: 'up', extras: ['earrings'] }, 10,
    ['Material is overrated.', 'Now it gets interesting.', 'Keep it. I have tempo.', 'Run!', 'Worth every pawn.', 'But wasn’t it beautiful?'], { favourite: { white: 'kings-gambit', black: 'latvian-gambit' } }),
  bot('nilo', 'Nilo', 1100, 'Builds the London every single game. Every single one.', { skin: LIGHT, hair: '#6b4a2f', style: 'side', top: '#39506b', bg: '#a7c4e0', extras: ['glasses', 'collar'] }, 10,
    ['Bishop to f4. You’ll see.', 'As planned.', 'That was not in the plan.', 'The system works.', 'Same again tomorrow?', 'I’ll check my notes.'], { favourite: { white: 'london-system', black: 'caro-kann-defense' } }),
  bot('casual', 'Otis', 1200, 'Plays sensible moves over coffee, with the odd slip.', { skin: DARK, hair: '#8a8580', style: 'short', top: '#7a5230', bg: '#d9a066', extras: ['moustache', 'scarf'], tint: '#3d6b5c' }, 8,
    ['No rush. Coffee’s hot.', 'I’ll take that, thanks.', 'Fair enough.', 'Careful now.', 'Nice game. Same time tomorrow?', 'You’ve got better.']),
  bot('freya', 'Freya', 1300, 'Quiet for ten moves, then throws everything at your king.', { skin: FAIR, hair: '#e8c477', style: 'braids', top: '#3b5566', bg: '#84b6a3', brow: 'stern', mouth: 'flat' }, 10,
    ['The sea is calm today.', 'A small raid.', 'We have more ships.', 'Shields up!', 'Songs will be sung of this.', 'You fought well.'], { favourite: { white: 'vienna-game', black: 'sicilian-defense' } }),
  bot('kenji', 'Kenji', 1400, 'Swaps pieces early and trusts his endgames.', { skin: LIGHT, hair: '#17171c', style: 'side', top: '#26313f', bg: '#e9e2d0', mouth: 'flat', extras: ['collar', 'tie'], tint: '#31708f' }, 10,
    ['Shall we simplify?', 'One less thing to think about.', 'Still a good ending.', 'A small question for your king.', 'Endgames are honest.', 'I should have kept the rooks.'], { favourite: { white: 'four-knights-game', black: 'petrovs-defense' } }),
  bot('amara', 'Amara', 1500, 'Solid as a wall with the French. Then the wall moves.', { skin: DARK, hair: '#c2632f', style: 'hijab', top: '#5a2f45', bg: '#f0b98d' }, 12,
    ['I like a closed door.', 'Through the gap.', 'The wall holds.', 'Knock, knock.', 'Patience wins.', 'You found the crack.'], { favourite: { white: 'catalan-opening', black: 'french-defense' } }),
  bot('luca', 'Luca', 1600, 'Knows his Sicilian and will tell you all about it.', { skin: TAN, hair: '#33211a', style: 'curly', top: '#f3f0e8', bg: '#5fa7a0', mouth: 'grin', brow: 'up', extras: ['stubble'] }, 14,
    ['You play e4? Bellissimo.', 'Theory, my friend.', 'Also theory. I think.', 'Mamma mia, your king!', 'You must study the Najdorf.', 'That was not in my book!'], { favourite: { white: 'ruy-lopez', black: 'sicilian-defense' } }),
  bot('club', 'Ingrid', 1700, 'A steady club player. Never in a hurry, rarely wrong.', { skin: FAIR, hair: '#b9b3ab', style: 'bob', top: '#2e4a7d', bg: '#7fa8d6', extras: ['glasses', 'wrinkles'] }, 10,
    ['Touch move. Just kidding.', 'A fair trade.', 'Noted.', 'Check.', 'Good game. Let’s look at move twelve.', 'Well played.'], { favourite: { white: 'english-opening' } }),
  bot('priya', 'Priya', 1800, 'Calculates everything twice, and enjoys it.', { skin: BROWN, hair: '#1c1416', style: 'pony', top: '#c43d63', bg: '#f4c6cf', mouth: 'smirk', extras: ['round', 'earrings'], tint: '#2b2b33' }, 14,
    ['I’ve already checked three lines.', 'That one was line two.', 'Line four. Hm.', 'Forced, I believe.', 'It added up.', 'I dropped a minus sign.'], { favourite: { white: 'queens-gambit-declined', black: 'semi-slav-defense' } }),
  bot('hugo', 'Hugo', 1900, 'Retired teacher. Marks your moves out of ten.', { skin: LIGHT, hair: '#d8d4cd', style: 'silver', top: '#5f4b32', bg: '#b9c08a', extras: ['moustache', 'glasses', 'collar', 'tie', 'wrinkles'], tint: '#7b2d26' }, 14,
    ['Pencils ready.', 'See me after class.', 'Seven out of ten.', 'Pay attention at the back.', 'Homework: rook endings.', 'Top marks.'], { favourite: { white: 'queens-gambit-accepted', black: 'nimzo-indian-defense' } }),
  bot('strong', 'Viktor', 2050, 'Punishes loose moves. Smiles at none of them.', { skin: FAIR, hair: '#3a3a42', style: 'bald', top: '#23272f', bg: '#6fae9b', mouth: 'flat', brow: 'stern', extras: ['beard'] }, 14,
    ['Begin.', 'As expected.', 'Interesting.', 'Check.', 'You resisted longer than most.', 'I must study this.'], { favourite: { black: 'kings-indian-defense' } }),
  bot('zofia', 'Zofia', 2200, 'Attacks with every piece at once. Sleeps very little.', { skin: LIGHT, hair: '#6a4fd0', style: 'mohawk', top: '#17161c', bg: '#f38b58', mouth: 'smirk', brow: 'stern', extras: ['earrings', 'freckles'], tint: '#cfd4dc' }, 16,
    ['Hope you’ve had coffee.', 'More!', 'I have others.', 'Wake up, king.', 'I could do this all night.', 'Finally, a real one.'], { favourite: { white: 'scotch-game', black: 'grunfeld-defense' } }),
  bot('expert', 'Selene', 2400, 'Quiet, patient, very hard to beat.', { skin: FAIR, hair: '#e9eaf2', style: 'long', top: '#2c2f52', bg: '#4b4f85', mouth: 'flat', extras: ['earrings'], tint: '#bcd2f2' }, 16,
    ['I already see the endgame.', 'Inevitable.', 'A small price.', 'Check.', 'It was decided ten moves ago.', 'Remarkable.'], { favourite: { white: 'catalan-opening', black: 'queens-indian-defense' } }),
  bot('idris', 'Idris', 2600, 'Plays blindfold for fun. You will not notice.', { skin: DARK, hair: '#17110f', style: 'short', top: '#efe6d2', bg: '#c8963e', mouth: 'smirk', extras: ['shades', 'collar', 'stubble'] }, 16,
    ['Describe the board to me.', 'I heard that one fall.', 'A sound choice.', 'Your king is on the wrong square.', 'I never looked.', 'I should have opened my eyes.'], { favourite: { white: 'reti-opening', black: 'slav-defense' } }),
  bot('orla', 'Orla', 2800, 'World-class, and very polite about it.', { skin: FAIR, hair: '#b5431f', style: 'side', top: '#143d33', bg: '#1f6a57', extras: ['monocle', 'freckles', 'collar'] }, 16,
    ['A pleasure. Truly.', 'If I may.', 'Oh, well done.', 'Forgive me. Check.', 'You made me think. Thank you.', 'Extraordinary. Do teach me.']),
  bot('full', 'Stockfish', TOP, 'The engine with no limits. Bring a friend.', 'fish', 16,
    ['Ready.', 'Captured.', 'Calculated.', 'Check.', 'Game over.', 'Please report this bug.'], { level: BEST }),
]
const byId = new Map(BOTS.map((b) => [b.id, b]))
/** The bot with this id. Stockfish at a chosen strength is written e1500. */
export function botOf(id: string): Bot | undefined {
  const rating = Number(/^e(\d{3,4})$/.exec(id)?.[1])
  if (!rating) return byId.get(id)
  if (rating < LOW || rating >= TOP) return undefined
  return { ...byId.get('full')!, id, rating, about: 'The engine, held back to the strength you choose.', level: levelFor(rating), book: rating < 800 ? 2 : rating < 1600 ? 8 : 14 }
}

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
