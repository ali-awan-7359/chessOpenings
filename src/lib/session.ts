import { allLines, deepById, expand, familyBySlug, variationBySlug, popular, shuffle, trainable, toEpd, START, type Line, type Side } from './book'
import { cardKey, isDue, type CustomLine, type State } from './store'

export interface Task { line: Line; side: Side; skipTo: number }
export const SESSION = 10

export function customToLine(c: CustomLine): Line {
  const moves = c.moves.split(' ')
  return { id: c.moves, eco: '', name: c.name, moves, epd: toEpd(expand(moves).at(-1)?.fen ?? START) }
}

/** Due lines first, then new ones (short to long), then the weakest known ones. */
export function order(lines: Line[], side: Side, s: State, now: number): Line[] {
  const card = (l: Line) => s.cards[cardKey(l.id, side)]
  const due = lines.filter((l) => isDue(card(l), now)).sort((a, b) => card(a).due - card(b).due)
  const fresh = lines.filter((l) => !card(l)).sort((a, b) => a.moves.length - b.moves.length)
  const rest = lines.filter((l) => card(l) && !isDue(card(l), now)).sort((a, b) => card(a).box - card(b).box || card(a).last - card(b).last)
  return [...due, ...fresh, ...rest]
}

const lineById = new Map(allLines.map((l) => [l.id, l]))
export function findLine(id: string, s: State): Line | undefined {
  const custom = s.custom.find((c) => c.moves === id)
  return custom ? customToLine(custom) : deepById.get(id) ?? lineById.get(id)
}

export function dueTasks(s: State, now: number): Task[] {
  return Object.entries(s.cards)
    .filter(([, c]) => isDue(c, now))
    .sort((a, b) => a[1].due - b[1].due)
    .flatMap(([key]) => {
      const side = key.slice(0, 5) as Side
      const line = findLine(key.slice(6), s)
      return line ? [{ line, side, skipTo: 0 }] : []
    })
}

/** scope: "due", "mix", "mine", "d:<slug>" (deep lines), "f:<slug>", "f:<slug>/<variation>" or "l:<moves>" */
export function buildSession(scope: string, side: Side | undefined, s: State, now = Date.now()): Task[] {
  if (scope === 'due') return dueTasks(s, now).slice(0, SESSION * 2)
  if (scope === 'mix')
    return shuffle(popular).slice(0, SESSION).flatMap((f) => {
      const lines = trainable(f.lines, f.side).filter((l) => l.moves.length <= 16)
      return lines.length ? [{ line: shuffle(lines)[0], side: f.side, skipTo: 0 }] : []
    })
  if (scope === 'mine') return s.custom.map((c) => ({ line: customToLine(c), side: c.side, skipTo: 0 }))
  if (scope.startsWith('d:')) {
    const f = familyBySlug.get(scope.slice(2))
    return f ? f.deep.map((line) => ({ line, side: side ?? line.trap ?? f.side, skipTo: 0 })) : []
  }
  if (scope.startsWith('l:')) {
    const line = findLine(scope.slice(2), s)
    const own = s.custom.find((c) => c.moves === scope.slice(2))?.side
    return line ? [{ line, side: side ?? own ?? 'white', skipTo: 0 }] : []
  }
  const variation = variationBySlug.get(scope.slice(2))
  const family = variation ?? familyBySlug.get(scope.slice(2))
  if (!family) return []
  const as = side ?? (variation?.family ?? familyBySlug.get(scope.slice(2)))!.side
  return order(trainable(family.lines, as), as, s, now).slice(0, SESSION).map((line) => {
    const root = family.root
    const shared = line.id.startsWith(root.id + ' ') ? root.moves.length : 0
    // Always leave the player something to do after the skip.
    const left = line.moves.slice(shared).filter((_, i) => (shared + i) % 2 === (as === 'white' ? 0 : 1)).length
    return { line, side: as, skipTo: left ? shared : 0 }
  })
}
