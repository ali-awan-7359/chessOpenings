import { allLines, families, familyBySlug, numbered, variationBySlug, type Family, type Variation } from './book'
import { guides } from './guides'
import { parseRoute } from './route'
import { COUNT, themeBySlug, THEMES } from './puzzle'

export const SITE = 'https://chessopens.vercel.app'
export const NAME = 'Chess Openings Trainer'
export const AUTHOR = { name: 'Muhammad Ali Awan', url: 'https://ali-awan.vercel.app' }
const author = { '@type': 'Person', ...AUTHOR, sameAs: ['https://github.com/ali-awan-7359'] }
export interface Head { title: string; description: string; path: string; index: boolean; ld: object[] }

const count = allLines.length.toLocaleString('en-GB')
const lines = (n: number) => `${n} named ${n === 1 ? 'line' : 'lines'}`

/** A factual opening sentence, built from the book. */
export function summary(f: Family, v?: Variation): string {
  const root = v?.root ?? f.root
  const n = v?.lines.length ?? f.lines.length
  const what = v ? `The ${v.name} is a branch of the ${f.name}` : `The ${f.name} is a chess opening`
  return `${what} that ${v ? 'arises after' : 'starts'} ${numbered(root.moves)}. The book has ${lines(n)} in it (ECO ${v?.ecos ?? f.ecos}).`
}

const crumbs = (items: [string, string][]) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })),
})
/** Search results cut long descriptions, so end on a whole word. */
const clip = (s: string, n = 158) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[\s.,;:]+$/, '') + '…')

export function headFor(url: string): Head {
  const r = parseRoute(url)
  if (r.page === '' ) return {
    title: `${NAME}: learn and practise every opening free`, path: '/', index: true,
    description: `Learn and practise chess openings free. ${count} named lines, from the Sicilian and Ruy Lopez to rare gambits, with spaced repetition. No sign-up.`,
    ld: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: NAME, url: SITE + '/', author },
      { '@context': 'https://schema.org', '@type': 'WebApplication', name: NAME, url: SITE + '/', author, applicationCategory: 'GameApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', description: 'Learn, drill and explore chess openings with spaced repetition.', offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' } },
    ],
  }
  if (r.page === 'openings') {
    const [slug, sub] = r.arg.split('/')
    const f = familyBySlug.get(slug)
    const v = sub ? variationBySlug.get(r.arg) : undefined
    if (f && (!sub || v)) {
      const start = numbered((v?.root ?? f.root).moves)
      const path = `/openings/${r.arg}`
      const full = v ? `${f.name}: ${v.name}` : f.name
      return {
        title: [`${full} (${start.length < 26 ? start : v?.ecos ?? f.ecos}): moves and practice`, `${full}: moves and practice`, `${full}: moves`].find((t) => t.length <= 65) ?? full, path, index: true,
        description: clip(`${full}: ${start}. ${!v && guides[f.name] ? guides[f.name].idea + ' ' : ''}See ${lines(v?.lines.length ?? f.lines.length)} on the board and practise them free.`),
        ld: [crumbs([['Chess openings', '/'], [f.name, `/openings/${f.slug}`], ...(v ? [[v.name, path] as [string, string]] : [])])],
      }
    }
  }
  if (r.page === 'explorer') return {
    title: 'Chess opening explorer: find an opening by its moves', path: '/explorer', index: true,
    description: `Play moves on the board or paste a PGN to see which chess opening it is, plus every book reply. ${count} named lines, free.`,
    ld: [crumbs([['Chess openings', '/'], ['Opening explorer', '/explorer']])],
  }
  if (r.page === 'name-the-opening') return {
    title: 'Chess openings quiz: can you name the opening?', path: '/name-the-opening', index: true,
    description: 'A free chess openings quiz. Look at the board, pick the right name from four, and see how far three lives take you. Openings and harder variations.',
    ld: [crumbs([['Chess openings', '/'], ['Name the opening', '/name-the-opening']])],
  }
  if (r.page === 'play') return {
    title: 'Play chess free: against Stockfish or a friend', path: '/play', index: true,
    description: 'Play chess in your browser, free. 24 bots from hopeless to Stockfish, or send a friend a link. Start from any opening. No sign-up and no app.',
    ld: [crumbs([['Chess openings', '/'], ['Play chess', '/play']])],
  }
  if (r.page === 'review') return {
    title: 'Free chess game review with Stockfish', path: '/review', index: true,
    description: 'Paste a PGN from chess.com or Lichess and get a free game review: accuracy, blunders, best moves and an evaluation graph. No limit, no sign-up.',
    ld: [crumbs([['Chess openings', '/'], ['Game review', '/review']])],
  }
  if (r.page === 'puzzles') {
    const t = themeBySlug.get(r.arg)
    const to = (name: string, path: string) => [crumbs([['Chess openings', '/'], ['Chess puzzles', '/puzzles'], [name, path]])]
    if (t) return {
      title: `${t.name}: free chess puzzles to practise`, path: `/puzzles/${t.slug}`, index: true,
      description: clip(`${t.name} puzzles, free. ${t.about} Picked to match your level.`), ld: to(t.name, `/puzzles/${t.slug}`),
    }
    if (r.arg === 'daily') return { title: 'Chess puzzle of the day', path: '/puzzles/daily', index: true, description: 'One new chess puzzle every day, free. Solve it first try to keep your streak going. No sign-up.', ld: to('Puzzle of the day', '/puzzles/daily') }
    if (r.arg === 'rush') return { title: 'Puzzle Rush: solve chess puzzles against the clock', path: '/puzzles/rush', index: true, description: 'How many chess puzzles can you solve in 3 or 5 minutes? They start easy and get harder. Three mistakes and it is over. Free and unlimited.', ld: to('Puzzle Rush', '/puzzles/rush') }
    if (r.arg === 'solve') return { title: `Solve puzzles · ${NAME}`, path: '/puzzles/solve', index: false, description: 'Chess puzzles at your level.', ld: [] }
    if (!r.arg) return {
      title: 'Free chess puzzles: climb from pawn to king', path: '/puzzles', index: true,
      description: `More than ${COUNT} free chess puzzles that match your level. Earn a rating, climb a 3D path from pawn to king, and practise forks, pins and mates.`,
      ld: [crumbs([['Chess openings', '/'], ['Chess puzzles', '/puzzles']])],
    }
  }
  // Personal pages: useful to people, nothing for a search engine.
  if (r.page === 'practice') return { title: `Practice · ${NAME}`, path: '/practice', index: false, description: 'Practise chess openings from memory.', ld: [] }
  if (r.page === 'progress') return { title: `Progress · ${NAME}`, path: '/progress', index: false, description: 'Your chess opening progress.', ld: [] }
  return { title: `Page not found · ${NAME}`, path: '/404', index: false, description: 'This page does not exist.', ld: [] }
}

export const pages: string[] = [
  '/', '/play', '/review', '/explorer', '/name-the-opening', '/practice', '/progress',
  '/puzzles', '/puzzles/daily', '/puzzles/rush', '/puzzles/solve', ...THEMES.map((t) => `/puzzles/${t.slug}`),
  ...families.map((f) => `/openings/${f.slug}`),
  ...[...variationBySlug.keys()].map((k) => `/openings/${k}`),
]
