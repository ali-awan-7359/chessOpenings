import { useEffect } from 'react'
import { link, useRoute } from './lib/route'
import { useStore } from './lib/store'
import { ThemeButton, ThemePanel } from './components/Themes'
import { themeById } from './lib/themes'
import { AUTHOR, headFor } from './lib/head'
import type { Side } from './lib/book'
import { ReviewPage } from './views/Review'
import { Play } from './views/Play'
import { Icon, type IconName } from './components/Icon'
import { Library } from './views/Library'
import { Opening } from './views/Opening'
import { Train } from './views/Train'
import { Explore } from './views/Explore'
import { Quiz } from './views/Quiz'
import { Puzzles } from './views/Puzzles'
import { Progress } from './views/Progress'

const NAV: [string, string, string, IconName][] = [
  ['play', link.play(), 'Play', 'pawn'], ['', link.home, 'Openings', 'book'], ['practice', link.train('mix'), 'Practice', 'target'], ['puzzles', link.puzzles, 'Puzzles', 'puzzle'],
  ['explorer', link.explore(), 'Explorer', 'compass'], ['name-the-opening', link.quiz, 'Quiz', 'quiz'], ['progress', link.progress, 'Progress', 'bars'],
]

/** In the side bar on wide screens, at the foot of the page on smaller ones. */
const Credit = () => <>Made by <a href={AUTHOR.url} rel="author">{AUTHOR.name}</a></>

export function App() {
  const r = useRoute()
  const { settings } = useStore()
  useEffect(() => { window.scrollTo(0, 0); document.title = headFor(r.key).title }, [r.key])
  const theme = themeById(settings.theme)
  useEffect(() => {
    document.documentElement.dataset.theme = theme.id
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.bar)
  }, [theme])
  // Lets the browser tests tell the running app from the pre-built page.
  useEffect(() => { document.documentElement.dataset.ready = '' }, [])
  const q = r.query.get('side')
  const side: Side | undefined = q === 'white' || q === 'black' ? q : undefined
  const page = r.page === 'openings' ? '' : r.page === 'review' ? 'play' : r.page
  return (
    <div className="app" data-board={settings.board}>
      <nav aria-label="Main">
        <a className="logo" href="/" aria-label="Chess Openings Trainer home"><i /></a>
        {NAV.map(([p, href, name, icon]) => <a key={p} className={p === 'name-the-opening' ? 'extra' : undefined} href={href} aria-current={page === p ? 'page' : undefined}><Icon name={icon} /><span>{name}</span></a>)}
        <ThemeButton className="theme-btn" />
        <p className="by"><Credit /></p>
      </nav>
      <main key={r.key}>
        {r.page === '' ? <Library />
          : r.page === 'openings' ? <Opening path={r.arg} />
          : r.page === 'practice' ? <Train scope={r.query.get('set') ?? 'mix'} side={side} />
          : r.page === 'play' ? <Play code={/^[a-z0-9]{10}$/.test(r.query.get('game') ?? '') ? r.query.get('game')! : undefined} computer={r.query.has('vs')} opening={r.query.get('opening') ?? undefined} side={side} />
          : r.page === 'puzzles' ? <Puzzles path={r.arg} query={r.query} />
          : r.page === 'review' ? <ReviewPage query={r.query} />
          : r.page === 'explorer' ? <Explore initial={r.query.get('m') ?? ''} initialSide={side ?? 'white'} />
          : r.page === 'name-the-opening' ? <Quiz />
          : r.page === 'progress' ? <Progress />
          : <div className="notice"><h1>Page not found</h1><p>That address does not lead anywhere.</p><div className="row"><a className="btn primary" href="/">All openings</a></div></div>}
        <footer className="by"><Credit /></footer>
        {r.page === '' && <ThemeButton className="theme-top" />}
      </main>
      <ThemePanel />
    </div>
  )
}
