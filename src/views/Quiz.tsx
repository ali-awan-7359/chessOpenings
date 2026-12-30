import { useLayoutEffect, useMemo, useState } from 'react'
import { ask, type Level } from '../lib/quiz'
import { expand, numbered } from '../lib/book'
import { update, useStore } from '../lib/store'
import { link } from '../lib/route'
import { sound } from '../lib/sound'
import { Board } from '../components/Board'

const LIVES = 3
/** Questions are random, so the pre-built page only introduces the quiz; otherwise one question would flash and be swapped. */
export function Quiz() {
  return typeof window === 'undefined'
    ? <div className="notice"><h1>Name this opening</h1><p>A chess openings quiz. Look at the board and pick the right name from four. You have three lives.</p></div>
    : <Game />
}

function Game() {
  const { best } = useStore()
  const [level, setLevel] = useState<Level>('openings')
  const [q, setQ] = useState(() => ask('openings'))
  const [score, setScore] = useState(0)
  const [lives, setLives] = useState(LIVES)
  const [chosen, setChosen] = useState<string>()
  const last = useMemo(() => expand(q.line.moves).at(-1)!, [q])
  const over = lives === 0

  // On a phone the answer buttons sit below the board, so bring the new position into view.
  const start = (l: Level) => { window.scrollTo(0, 0); setLevel(l); setQ(ask(l, q.line.epd)); setScore(0); setLives(LIVES); setChosen(undefined) }
  const next = () => { window.scrollTo(0, 0); setQ(ask(level, q.line.epd)); setChosen(undefined) }
  const choose = (name: string) => {
    if (chosen || over) return
    setChosen(name)
    if (name !== q.answer) { sound.wrong(); setLives(lives - 1); return }
    sound.move()
    setScore(score + 1)
    if (score + 1 > best[level]) update((s) => ({ ...s, best: { ...s.best, [level]: score + 1 } }))
  }
  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const n = Number(e.key)
      if (!chosen && n >= 1 && n <= 4) choose(q.options[n - 1])
      else if (chosen && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) over ? start(level) : next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="split">
      <div className="stage"><Board fen={last.fen} side={q.side} last={last} check={last.check} /></div>
      <div className="side">
        <h1>{over ? `Final score ${score}` : 'Name this opening'}</h1>
        <div className="seg" role="group" aria-label="Difficulty">
          <button aria-pressed={level === 'openings'} onClick={() => start('openings')}>Openings</button>
          <button aria-pressed={level === 'variations'} onClick={() => start('variations')}>Variations (hard)</button>
        </div>
        <div className="strip small"><div><b>{score}</b><span>score</span></div><div><b>{best[level]}</b><span>best</span></div><div><b>{lives}</b><span>{lives === 1 ? 'life' : 'lives'} left</span></div></div>
        <div className="options">
          {q.options.map((o, i) => (
            <button key={o} disabled={!!chosen} className={chosen ? (o === q.answer ? 'good' : o === chosen ? 'bad' : '') : ''} onClick={() => choose(o)}><kbd>{i + 1}</kbd>{o}</button>
          ))}
        </div>
        {chosen && <>
          <div className={`coach ${chosen === q.answer ? 'good' : 'bad'}`} role="status"><strong>{chosen === q.answer ? 'Right' : `It is the ${q.answer}`}</strong><span>{numbered(q.line.moves)}</span></div>
          <div className="row"><button className="btn primary" autoFocus onClick={over ? () => start(level) : next}>{over ? 'Play again' : 'Next position'}</button><a className="btn" href={link.train('l:' + q.line.id, q.side)}>Practise this line</a></div>
        </>}
      </div>
    </div>
  )
}
