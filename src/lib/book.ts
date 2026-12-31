import { Chess } from 'chess.js'
import raw from '../data/openings.json?raw'
import rawMore from '../data/lines.json?raw'
import { famous } from './famous'
import { guides } from './guides'
import { deep } from './deep'

export type Side = 'white' | 'black'
export interface Line {
  id: string; eco: string; name: string
  /** Up to the position that has the name. */
  moves: string[]
  epd: string
  /** The same line carried on to about ten full moves. This is what gets practised. */
  full: string[]
  /** How many games between strong players reached the named position. */
  games: number
}
export interface Family {
  slug: string
  name: string
  side: Side
  /** Shortest line: the position the opening is known by. */
  root: Line
  lines: Line[]
  /** Longer main lines and traps, with a note on each. */
  deep: DeepLine[]
  ecos: string
}
export interface DeepLine extends Line { note: string; trap?: Side }
export interface Step { san: string; from: string; to: string; promotion?: string; fen: string; check: boolean }

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const toEpd = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
export const slugify = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** What comes after each line, and how often it is played, from scripts/build-lines.mjs. */
const played = JSON.parse(rawMore) as { games: number; lines: [more: string, games: number][] }
export const GAMES = played.games
export const allLines: Line[] = (JSON.parse(raw) as [string, string, string, string][]).map(([eco, name, id, epd], i) => {
  const moves = id.split(' '), [more, games] = played.lines[i]
  return { id, eco, name, moves, epd, full: more ? [...moves, ...more.split(' ')] : moves, games }
})

/** "King's Gambit Accepted: Bishop's Gambit" belongs with "King's Gambit". QGA and QGD stay apart. */
export function familyName(name: string): string {
  const base = name.split(':')[0].split(',')[0].trim()
  if (base === 'Vienna Gambit') return 'Vienna Game'
  if (base.startsWith("Queen's Gambit")) return base
  return base.replace(/ (Accepted|Declined)$/, '')
}

/** The part of a name after the family, e.g. "Najdorf Variation, English Attack". */
export function variationName(line: Line): string {
  const i = line.name.indexOf(':')
  if (i >= 0) return line.name.slice(i + 1).trim()
  const rest = line.name.slice(familyName(line.name).length).replace(/^,?\s*/, '')
  return rest ? rest[0].toUpperCase() + rest.slice(1) : 'Main position'
}

export const isPrefix = (a: string, b: string) => b.length > a.length && b.startsWith(a + ' ')

export const families: Family[] = (() => {
  const groups = new Map<string, Line[]>()
  for (const line of allLines) {
    const key = familyName(line.name)
    groups.get(key)?.push(line) ?? groups.set(key, [line])
  }
  return [...groups].map(([name, lines]) => {
    lines.sort((a, b) => a.moves.length - b.moves.length || a.name.localeCompare(b.name))
    // Prefer the shortest line that carries the bare family name.
    const root = lines.find((l) => l.name === name) ?? lines[0]
    const ecos = [...new Set(lines.map((l) => l.eco))].sort()
    return {
      slug: slugify(name), name, root, lines,
      deep: (deep[name] ?? []).map((d) => { const moves = d.moves.split(' '); return { id: d.moves, eco: '', name: `${name}: ${d.name}`, moves, full: moves, games: 0, epd: toEpd(expand(moves).at(-1)!.fen), note: d.note, trap: d.trap } }),
      side: guides[name]?.side ?? (root.moves.length % 2 ? 'white' : 'black'),
      ecos: ecos.length > 1 ? `${ecos[0]}–${ecos[ecos.length - 1]}` : ecos[0],
    }
  }).sort((a, b) => b.lines.length - a.lines.length || a.name.localeCompare(b.name))
})()

export const familyBySlug = new Map(families.map((f) => [f.slug, f]))
export const popular = Object.keys(guides).map((n) => familyBySlug.get(slugify(n))!)

export interface Variation { slug: string; name: string; family: Family; root: Line; lines: Line[]; ecos: string }
export const groupName = (l: Line) => variationName(l).split(',')[0]
/** Variations big enough for a page of their own, keyed "sicilian-defense/najdorf-variation". */
export const variationBySlug = new Map<string, Variation>()
for (const family of families) {
  const groups = new Map<string, Line[]>()
  for (const l of family.lines) groups.get(groupName(l))?.push(l) ?? groups.set(groupName(l), [l])
  for (const [name, lines] of groups) {
    if (lines.length < 4 || name === 'Main position') continue
    const ecos = [...new Set(lines.map((l) => l.eco))].sort()
    const slug = `${family.slug}/${slugify(name)}`
    variationBySlug.set(slug, {
      slug, name, family, lines, root: lines.find((l) => variationName(l) === name) ?? lines[0],
      ecos: ecos.length > 1 ? `${ecos[0]}–${ecos[ecos.length - 1]}` : ecos[0],
    })
  }
}

export interface Known { line: Line; label: string; note?: string }
/** The lines an opening is known for: chosen by hand for the popular ones, otherwise the ones strong players reach most. */
export function knownFor(f: Family, v?: Variation, most = 6): Known[] {
  const picks = v ? undefined : famous[f.name]
  if (picks) return picks.map(([name, note]) => {
    const line = f.lines.find((l) => l.name === (name ? (name.startsWith(f.name) ? name : `${f.name}: ${name}`) : f.name))
    if (!line) throw new Error(`${f.name} has no line called ${name}`)
    return { line, label: name ? variationName(line) : 'Main line', note }
  })
  const root = v?.root ?? f.root, best = new Map<string, Line>()
  for (const l of v?.lines ?? f.lines) {
    if (l.name === root.name || /\bMain Line$/.test(l.name)) continue
    const key = v ? l.name : groupName(l), had = best.get(key)
    if (!had || l.games > had.games) best.set(key, l)
  }
  // Some names run on into the same moves. Once is enough.
  const runs = new Set([root.full.join(' ')]), rest: Line[] = []
  for (const l of [...best.values()].sort((a, b) => b.games - a.games || a.moves.length - b.moves.length)) {
    const run = l.full.join(' ')
    if (rest.length < most - 1 && !runs.has(run)) { runs.add(run); rest.push(l) }
  }
  const label = (l: Line) => (v && variationName(l).slice(v.name.length).replace(/^,\s*/, '')) || variationName(l)
  // The main line may have a name of its own further on, like the English Attack in the Najdorf.
  const twin = [...best.values()].filter((l) => l.full.join(' ') === root.full.join(' ')).sort((a, b) => b.games - a.games)[0]
  return [{ line: root, label: twin ? `Main line: ${label(twin)}` : 'Main line' }, ...rest.map((line) => ({ line, label: label(line) }))]
}

export const deepById = new Map(families.flatMap((f) => f.deep.map((d) => [d.id, d] as const)))

const byEpd = new Map<string, Line>()
for (const l of allLines) if (!byEpd.has(l.epd)) byEpd.set(l.epd, l)
export const lineAt = (fen: string) => byEpd.get(toEpd(fen))

export const userMoves = (plies: number, side: Side) => (side === 'white' ? Math.ceil(plies / 2) : Math.floor(plies / 2))

/** Lines worth drilling: drops stubs that a longer line of the same name already covers. */
export function trainable(lines: Line[], side: Side): Line[] {
  const byName = new Map<string, Line[]>()
  for (const l of lines) byName.get(l.name)?.push(l) ?? byName.set(l.name, [l])
  const kept = lines.filter((l) => !byName.get(l.name)!.some((o) => isPrefix(l.id, o.id)))
  const full = kept.filter((l) => userMoves(l.full.length, side) >= 2)
  return full.length ? full : kept.filter((l) => userMoves(l.full.length, side) >= 1)
}

export function expand(moves: string[]): Step[] {
  const chess = new Chess()
  return moves.map((san) => {
    const m = chess.move(san)
    return { san: m.san, from: m.from, to: m.to, promotion: m.promotion, fen: chess.fen(), check: chess.isCheck() }
  })
}

export function destsOf(fen: string): Map<string, string[]> {
  const dests = new Map<string, string[]>()
  for (const m of new Chess(fen).moves({ verbose: true })) {
    const list = dests.get(m.from)
    if (!list) dests.set(m.from, [m.to])
    else if (!list.includes(m.to)) list.push(m.to)
  }
  return dests
}

export interface BookMove { san: string; from: string; to: string; name?: string; lines: number }
/** Known replies from a position: moves in this order, plus transpositions into named positions. */
export function bookMoves(moves: string[], fen: string): BookMove[] {
  const prefix = moves.length ? moves.join(' ') + ' ' : ''
  const counts = new Map<string, number>()
  for (const l of allLines) {
    if (!l.id.startsWith(prefix)) continue
    const next = l.moves[moves.length]
    if (next) counts.set(next, (counts.get(next) ?? 0) + 1)
  }
  const chess = new Chess(fen)
  const out: BookMove[] = []
  for (const m of chess.moves({ verbose: true })) {
    const named = byEpd.get(toEpd(m.after))
    const n = counts.get(m.san) ?? 0
    if (n || named) out.push({ san: m.san, from: m.from, to: m.to, name: named?.name, lines: n })
  }
  return out.sort((a, b) => b.lines - a.lines || a.san.localeCompare(b.san))
}

export type Verdict = { ok: true } | { ok: false; san: string; book?: string }
/** Judge a board move against the expected step. Promotion follows the line, otherwise a queen. */
export function judge(fen: string, from: string, to: string, expected: Step): Verdict {
  if (from === expected.from && to === expected.to) return { ok: true }
  const m = new Chess(fen).move({ from, to, promotion: 'q' })
  return { ok: false, san: m.san, book: byEpd.get(toEpd(m.after))?.name }
}

/** "e4 e5 Nf3" -> "1. e4 e5 2. Nf3" */
export function numbered(moves: string[], from = 0): string {
  return moves.slice(from).map((san, i) => {
    const ply = from + i
    if (ply % 2 === 0) return `${ply / 2 + 1}. ${san}`
    return i === 0 ? `${(ply + 1) / 2}… ${san}` : san
  }).join(' ')
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function searchFamilies(query: string, first: string, side: string): Family[] {
  const q = query.trim().toLowerCase()
  const plain = slugify(q)
  const moves = q.replace(/\d+\.+\s*/g, '').replace(/\s+/g, ' ').trim()
  return families.filter((f) => {
    if (side && f.side !== side) return false
    if (first === 'other' ? ['e4', 'd4', 'c4', 'Nf3'].includes(f.root.moves[0]) : first && f.root.moves[0] !== first) return false
    if (!q) return true
    return f.lines.some((l) => (plain && slugify(l.name).includes(plain)) || l.eco.toLowerCase() === q ||
      l.id.toLowerCase() === moves || l.id.toLowerCase().startsWith(moves + ' '))
  })
}
