import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@lichess-org/chessground/assets/chessground.base.css'
import '@lichess-org/chessground/assets/chessground.cburnett.css'
import './style.css'
import { link, useRoute } from './lib/route'
import { useStore } from './lib/store'
import type { Side } from './lib/book'
import { Library } from './views/Library'
import { Opening } from './views/Opening'
import { Train } from './views/Train'
import { Explore } from './views/Explore'
import { Quiz } from './views/Quiz'
import { Progress } from './views/Progress'

const NAV = [['', '#/', 'Openings'], ['train', link.train('mix'), 'Practice'], ['explore', '#/explore', 'Explorer'], ['quiz', '#/quiz', 'Name it'], ['progress', '#/progress', 'Progress']]

function App() {
  const r = useRoute()
  const { settings } = useStore()
  useEffect(() => { window.scrollTo(0, 0) }, [r.key])
  const q = r.query.get('side')
  const side: Side | undefined = q === 'white' || q === 'black' ? q : undefined
  const page = r.page === 'o' ? '' : r.page
  return (
    <div className="app" data-board={settings.board}>
      <nav aria-label="Main">
        <a className="logo" href="#/" aria-label="Openings trainer home"><i /></a>
        {NAV.map(([p, href, name]) => <a key={p} href={href} aria-current={page === p ? 'page' : undefined}>{name}</a>)}
      </nav>
      <main key={r.key}>
        {r.page === 'o' ? <Opening slug={r.arg} />
          : r.page === 'train' ? <Train scope={r.arg || 'mix'} side={side} />
          : r.page === 'explore' ? <Explore initial={r.query.get('m') ?? ''} initialSide={side ?? 'white'} />
          : r.page === 'quiz' ? <Quiz />
          : r.page === 'progress' ? <Progress />
          : <Library />}
      </main>
    </div>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
