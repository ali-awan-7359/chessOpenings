import { useMemo, useState } from 'react'
import { allLines, expand, families, numbered, popular, searchFamilies, START, trainable, type Family, type Side } from '../lib/book'
import { guides } from '../lib/guides'
import { cardKey, dayKey, isDue, streak, useStore, type State } from '../lib/store'
import { link } from '../lib/route'
import { MiniBoard } from '../components/Board'
import { Icon } from '../components/Icon'
import { Meter } from '../components/bits'

export function familyProgress(f: Family, s: State) {
  const lines = trainable(f.lines, f.side)
  return { total: lines.length, learned: lines.filter((l) => s.cards[cardKey(l.id, f.side)]).length }
}

function Card({ f, s }: { f: Family; s: State }) {
  const p = familyProgress(f, s)
  return (
    <a className="card" href={link.opening(f.slug)}>
      <MiniBoard fen={f.root.epd} side={f.side} />
      <div>
        <h3>{f.name}</h3>
        <p className="moves">{numbered(f.root.moves)}</p>
        <p className="meta"><i className={`dot ${f.side}`} />{p.learned ? `${p.learned} of ${p.total} lines learned` : `${p.total} ${p.total === 1 ? 'line' : 'lines'}`}</p>
        {p.learned > 0 && <Meter value={p.learned} total={p.total} />}
      </div>
    </a>
  )
}

export function Library() {
  const s = useStore()
  const [now] = useState(Date.now)
  const [q, setQ] = useState('')
  const [first, setFirst] = useState('')
  const [side, setSide] = useState<Side | ''>('')
  const filtering = !!(q.trim() || first || side)
  const found = useMemo(() => (filtering ? searchFamilies(q, first, side) : families.filter((f) => !guides[f.name])), [q, first, side, filtering])
  const today = popular[Math.floor(new Date(now).setHours(12) / 86_400_000) % popular.length]
  const due = Object.values(s.cards).filter((c) => isDue(c, now)).length
  const learned = Object.keys(s.cards).length
  const days = streak(s.days, now)

  return (
    <>
      <header className="welcome">
        <h1>Play chess and master your openings</h1>
        <p className="lede">Beat 24 bots, challenge a friend, solve puzzles and learn every opening. Free, no sign-up.</p>
      </header>
      <section className="play-band" aria-label="Play">
        <a href={link.play()}><Icon name="bot" /><span><b>Play the computer</b><small>24 bots, from hopeless to Stockfish</small></span></a>
        <a href={link.play()}><Icon name="friend" /><span><b>Play a friend</b><small>Send a link and start from any opening</small></span></a>
        <a href={link.review()}><Icon name="review" /><span><b>Review a game</b><small>Find your mistakes, free and unlimited</small></span></a>
        <a href={link.puzzles}><Icon name="puzzle" /><span><b>Solve puzzles</b><small>Climb a 3D path from pawn to king</small></span></a>
      </section>

      <section className="hero">
        <div className="hero-copy">
          <h2>Practise chess openings</h2>
          <p className="lede">Learn a line once, then play it from memory. {allLines.length.toLocaleString('en-GB')} named lines.</p>
          <p className="today"><b>Today: {today.name}</b> <span className="moves">{numbered(today.root.moves)}</span><br />{guides[today.name].idea}</p>
          <div className="row">
            <a className="btn primary" href={link.train('f:' + today.slug)}>Practise today’s opening</a>
            <a className="btn" href={link.opening(today.slug)}>See its lines</a>
          </div>
        </div>
        <a className="hero-board" href={link.opening(today.slug)} aria-label={`Open ${today.name}`}><MiniBoard fen={today.root.epd} side={today.side} /></a>
      </section>

      <section className="strip" aria-label="Today">
        <div><b>{due}</b><span>{due === 1 ? 'line' : 'lines'} due for review</span></div>
        <div><b>{learned}</b><span>{learned === 1 ? 'line' : 'lines'} learned</span></div>
        <div><b>{days}</b><span>day streak{days && !s.days[dayKey(now)] ? ', practise today to keep it' : ''}</span></div>
        {due > 0
          ? <a className="btn primary" href={link.train('due')}>Review {due} due</a>
          : <a className="btn" href={link.train('mix')}>Mix of 10 lines</a>}
      </section>

      <section className="finder">
        <label className="search">
          <span className="sr">Search openings</span>
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Najdorf, B90 or 1. e4 c5" autoComplete="off" />
        </label>
        <div className="seg" role="group" aria-label="First move">
          {[['', 'All'], ['e4', '1. e4'], ['d4', '1. d4'], ['c4', '1. c4'], ['Nf3', '1. Nf3'], ['other', 'Other']].map(([v, t]) => (
            <button key={v} aria-pressed={first === v} onClick={() => setFirst(v)}>{t}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="Side">
          {([['', 'Either side'], ['white', 'White'], ['black', 'Black']] as const).map(([v, t]) => (
            <button key={v} aria-pressed={side === v} onClick={() => setSide(v)}>{v && <i className={`dot ${v}`} />}{t}</button>
          ))}
        </div>
      </section>

      {!filtering && s.custom.length > 0 && (
        <section>
          <div className="head"><h2>Your lines</h2><a href={link.train('mine')}>Practise all</a></div>
          <div className="cards">
            {s.custom.map((c) => (
              <a className="card" key={c.moves} href={link.explore(c.moves.split(' '), c.side)}>
                <MiniBoard fen={expand(c.moves.split(' ')).at(-1)?.fen ?? START} side={c.side} />
                <div><h3>{c.name}</h3><p className="moves">{numbered(c.moves.split(' '))}</p></div>
              </a>
            ))}
          </div>
        </section>
      )}
      {!filtering && (
        <section>
          <div className="head"><h2>Popular openings</h2></div>
          <div className="cards">{popular.map((f) => <Card key={f.slug} f={f} s={s} />)}</div>
        </section>
      )}
      <section>
        <div className="head"><h2>{filtering ? `${found.length} ${found.length === 1 ? 'opening' : 'openings'}` : 'Everything else in the book'}</h2></div>
        {found.length === 0 && <p className="empty">Nothing matches. Try a shorter name, or clear the filters above.</p>}
        <div className="cards">{found.map((f) => <Card key={f.slug} f={f} s={s} />)}</div>
      </section>
      <footer>{allLines.length.toLocaleString('en-GB')} named lines from the <a href="https://github.com/lichess-org/chess-openings">Lichess opening book</a>, carried on with moves from <a href="https://database.lichess.org/#broadcasts">Lichess tournament broadcasts</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>).</footer>
    </>
  )
}
