import { useSyncExternalStore } from 'react'

export interface Route { page: string; arg: string; query: URLSearchParams; key: string }
export function parseRoute(url: string): Route {
  const [path, search = ''] = url.split('?')
  const [page = '', ...rest] = path.replace(/^\/+|\/+$/g, '').split('/')
  return { page, arg: rest.join('/'), query: new URLSearchParams(search), key: url }
}

/** The page being built, when rendering to HTML at build time. */
let buildUrl = '/'
export const setBuildUrl = (url: string) => { buildUrl = url }

const EVENT = 'app:navigate'
const subscribe = (l: () => void) => {
  window.addEventListener('popstate', l)
  window.addEventListener(EVENT, l)
  return () => { window.removeEventListener('popstate', l); window.removeEventListener(EVENT, l) }
}
export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, () => location.pathname + location.search, () => buildUrl))

/** Plain links stay plain <a href>, so crawlers and new tabs work. This keeps ordinary clicks in the app. */
export function interceptLinks() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element).closest?.('a')
    if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return
    e.preventDefault()
    if (a.href !== location.href) history.pushState(null, '', a.href)
    window.dispatchEvent(new Event(EVENT))
  })
}

/** Go to a page from code. */
export function navigate(url: string) {
  history.pushState(null, '', url)
  window.dispatchEvent(new Event(EVENT))
}

export const link = {
  home: '/',
  opening: (slug: string) => `/openings/${slug}`,
  train: (scope: string, side?: string) => `/practice?${new URLSearchParams(side ? { set: scope, side } : { set: scope })}`,
  explore: (moves: string[] = [], side = 'white') => (moves.length ? `/explorer?${new URLSearchParams({ m: moves.join(' '), side })}` : '/explorer'),
  quiz: '/name-the-opening',
  progress: '/progress',
  puzzles: '/puzzles',
  solve: (q: { opening?: string; missed?: boolean } = {}) => (q.opening ? `/puzzles/solve?opening=${q.opening}` : q.missed ? '/puzzles/solve?set=missed' : '/puzzles/solve'),
  puzzleTheme: (slug: string) => `/puzzles/${slug}`,
  daily: '/puzzles/daily',
  rush: '/puzzles/rush',
  play: (opening?: string, side?: string) => (opening ? `/play?${new URLSearchParams(side ? { opening, side } : { opening })}` : '/play'),
  table: '/play?vs=computer',
  review: (moves: string[] = [], who: { me?: string; white?: string; black?: string; ratings?: { white?: number; black?: number } } = {}) => {
    if (!moves.length) return '/review'
    const q = new URLSearchParams({ m: moves.join(' ') })
    if (who.me) q.set('me', who.me)
    if (who.white) q.set('w', who.white)
    if (who.black) q.set('b', who.black)
    if (who.ratings?.white) q.set('wr', String(who.ratings.white))
    if (who.ratings?.black) q.set('br', String(who.ratings.black))
    return `/review?${q}`
  },
  room: (code: string) => `/play?game=${code}`,
}
