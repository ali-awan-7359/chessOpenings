import { useEffect } from 'react'
import { link, useRoute } from './lib/route'
import { useStore } from './lib/store'
import { headFor } from './lib/head'
import type { Side } from './lib/book'
import { Library } from './views/Library'
import { Opening } from './views/Opening'
import { Train } from './views/Train'
import { Explore } from './views/Explore'
import { Quiz } from './views/Quiz'
import { Progress } from './views/Progress'

const NAV = [['', link.home, 'Openings'], ['practice', link.train('mix'), 'Practice'], ['explorer', link.explore(), 'Explorer'], ['name-the-opening', link.quiz, 'Name it'], ['progress', link.progress, 'Progress']]

export function App() {
  const r = useRoute()
  const { settings } = useStore()
  useEffect(() => { window.scrollTo(0, 0); document.title = headFor(r.key).title }, [r.key])
  // Lets the browser tests tell the running app from the pre-built page.
  useEffect(() => { document.documentElement.dataset.ready = '' }, [])
  const q = r.query.get('side')
  const side: Side | undefined = q === 'white' || q === 'black' ? q : undefined
  const page = r.page === 'openings' ? '' : r.page
  return (
    <div className="app" data-board={settings.board}>
      <nav aria-label="Main">
        <a className="logo" href="/" aria-label="Chess Openings Trainer home"><i /></a>
        {NAV.map(([p, href, name]) => <a key={p} href={href} aria-current={page === p ? 'page' : undefined}>{name}</a>)}
      </nav>
      <main key={r.key}>
        {r.page === '' ? <Library />
          : r.page === 'openings' ? <Opening path={r.arg} />
          : r.page === 'practice' ? <Train scope={r.query.get('set') ?? 'mix'} side={side} />
          : r.page === 'explorer' ? <Explore initial={r.query.get('m') ?? ''} initialSide={side ?? 'white'} />
          : r.page === 'name-the-opening' ? <Quiz />
          : r.page === 'progress' ? <Progress />
          : <div className="notice"><h1>Page not found</h1><p>That address does not lead anywhere.</p><div className="row"><a className="btn primary" href="/">All openings</a></div></div>}
      </main>
    </div>
  )
}
