import { families, popular, shuffle, type Family, type Line, type Side } from './book'

export type Level = 'openings' | 'variations'
export interface Question { line: Line; side: Side; options: string[]; answer: string }

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
/** How many first moves two openings share: closer openings make better wrong answers. */
const shared = (a: Line, b: Line) => { let n = 0; while (a.moves[n] && a.moves[n] === b.moves[n]) n++; return n }

function three(target: Family | Line, pool: (Family | Line)[], root: (x: Family | Line) => Line) {
  const near = shuffle(pool).sort((a, b) => shared(root(b), root(target)) - shared(root(a), root(target)))
  const names = [...new Set(near.map((x) => x.name))].filter((n) => n !== target.name)
  return shuffle(names.slice(0, 6)).slice(0, 3)
}

export function ask(level: Level, avoid?: string): Question {
  for (;;) {
    const f = pick(popular)
    if (level === 'openings') {
      const line = pick(f.lines.filter((l) => l.moves.length <= f.root.moves.length + 4))
      if (line.epd === avoid) continue
      const wrong = three(f, families.filter((o) => o.lines.length >= 15), (x) => (x as Family).root)
      return { line, side: f.side, answer: f.name, options: shuffle([f.name, ...wrong]) }
    }
    const pool = f.lines.filter((l) => l.name !== f.name)
    if (new Set(pool.map((l) => l.name)).size < 4) continue
    const line = pick(pool)
    if (line.epd === avoid) continue
    return { line, side: f.side, answer: line.name, options: shuffle([line.name, ...three(line, pool, (x) => x as Line)]) }
  }
}
