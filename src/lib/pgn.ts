import { expand, lineAt, type Side } from './book'
import { outcomeOf, type Outcome } from './game'
import { SITE } from './head'
import { history } from './history'

export interface Score { moves: string[]; white: string; black: string; outcome?: Outcome; date?: number }

/** Escaped quotes are allowed, but some readers trip over them. */
const quote = (s: string) => s.replace(/[\r\n\\]+/g, ' ').replace(/"/g, "'")
const pad = (n: number) => String(n).padStart(2, '0')
const day = (t: number, by: string) => { const d = new Date(t); return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join(by) }

/** One game as PGN, the format chess.com, Lichess and every chess program can read. */
export function toPgn({ moves, white, black, outcome = outcomeOf(moves), date }: Score): string {
  const result = !outcome ? '*' : !outcome.winner ? '1/2-1/2' : outcome.winner === 'white' ? '1-0' : '0-1'
  const steps = expand(moves)
  let named
  for (let i = Math.min(steps.length, 40); i > 0 && !named; i--) named = lineAt(steps[i - 1].fen)
  const tags: [string, string][] = [
    ['Event', 'Casual game'], ['Site', SITE], ['Date', date ? day(date, '.') : '????.??.??'], ['Round', '-'], ['White', white], ['Black', black], ['Result', result],
    ...(named ? [['ECO', named.eco], ['Opening', named.name]] as [string, string][] : []),
    ...(outcome ? [['Termination', outcome.reason.startsWith('time') ? 'time forfeit' : 'normal']] as [string, string][] : []),
  ]
  // The standard asks for lines under 80 characters.
  const lines = ['']
  for (const t of [...steps.flatMap((s, i) => (i % 2 ? [s.san] : [`${i / 2 + 1}.`, s.san])), result]) {
    const now = lines[lines.length - 1]
    if (now.length + t.length + 1 > 79) lines.push(t); else lines[lines.length - 1] = now ? `${now} ${t}` : t
  }
  return `${tags.map(([k, v]) => `[${k} "${quote(v)}"]`).join('\n')}\n\n${lines.join('\n')}\n`
}

/** Fill in how and when a game ended, if it was played here. */
export function known(moves: string[], names: Record<Side, string>, outcome?: Outcome): Score {
  const line = moves.join(' '), past = history().find((g) => g.moves === line)
  return { moves, ...names, outcome: outcome ?? past?.outcome, date: past?.date ?? (outcome ? Date.now() : undefined) }
}

export const fileName = (g: Score) => `${['chess', g.date && day(g.date, '-'), `${g.white} vs ${g.black}`].filter(Boolean).join(' ').normalize('NFD').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase()}.pgn`

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
