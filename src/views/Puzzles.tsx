import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { familyBySlug, popular } from '../lib/book'
import { bandOf, climb, COUNT, daily, LANDS, near, ofOpening, OPENINGS, pick, RUSH, rushTarget, settle, themeBySlug, THEMES, type Climb, type Kind, type Outcome, type PuzzleState, type Row, type RushMode, type Theme } from '../lib/puzzle'
import { addDays, dayKey, getState, update, useStore } from '../lib/store'
import { link, navigate } from '../lib/route'
import { sound } from '../lib/sound'
import { Go } from '../components/Focus'
import { Icon } from '../components/Icon'
import { Level, Path } from '../components/Path'
import { Solver } from '../components/Solver'

/** Puzzles are chosen in the browser, so pre-built pages only introduce them. */
export function Puzzles({ path, query }: { path: string; query: URLSearchParams }) {
  const theme = themeBySlug.get(path)
  const built = typeof window === 'undefined'
  if (!path) return <Hub />
  if (path === 'rush') return <Rush />
  if (path === 'daily') return built ? <Intro title="Chess puzzle of the day" text="One new puzzle every day. Solve it on the first try to keep your streak going." /> : <Solve key="daily" kind="daily" title="Puzzle of the day" />
  if (theme) return built ? <Intro title={`${theme.name} puzzles`} text={theme.about} /> : <Solve key={path} kind="practice" theme={theme} title={theme.name} />
  if (path === 'solve') {
    const o = familyBySlug.get(query.get('opening') ?? '')
    if (o && OPENINGS.has(o.slug)) return <Solve key={o.slug} kind="practice" opening={o.slug} title={o.name} />
    if (query.get('set') === 'missed') return <Solve key="missed" kind="retry" title="Try again" />
    return <Solve key="rated" kind="rated" title="Puzzles" />
  }
  return <div className="notice"><h1>No puzzles here</h1><p>That theme does not exist.</p><div className="row"><a className="btn primary" href={link.puzzles}>All puzzles</a></div></div>
}
const ThemeLinks = () => <div className="tiles">{THEMES.map((t) => <a key={t.slug} href={link.puzzleTheme(t.slug)}>{t.name}</a>)}</div>
const Intro = ({ title, text }: { title: string; text: string }) => <div className="notice"><h1>{title}</h1><p>{text}</p><p><a href={link.puzzles}>All chess puzzles</a></p><ThemeLinks /></div>

const save = (row: Row, o: Outcome, ms: number, kind: Kind) => {
  const now = Date.now()
  update((s) => ({ ...s, puzzles: settle(s.puzzles, row, o, ms, kind, dayKey(now), dayKey(addDays(now, -1))) }))
}

function Hub() {
  const { puzzles: p } = useStore()
  const c = climb(p.points)
  const today = dayKey(Date.now())
  const next = LANDS[c.land + 1]
  const setRating = (rating: number) => update((s) => ({ ...s, puzzles: { ...s.puzzles, rating } }))
  return (
    <>
      <h1>Puzzles</h1>
      <p className="lede hub-lede">Every puzzle you solve moves your piece along the path. {next ? `Reach level ${(c.land + 1) * 10 + 1} to become a ${next.piece}.` : 'You are a king now. The summit is all that is left.'}</p>
      <section className="climb" aria-label="Your path">
        <Path climb={c} big />
        <div className="climb-card">
          <Level climb={c} />
          <a className="btn primary" href={link.solve()}>{p.tried ? 'Keep climbing' : 'Start climbing'}</a>
        </div>
      </section>
      {p.tried === 0
        ? <section className="setup-level"><h2>Where should we start?</h2>
          <div className="seg fill" role="group" aria-label="Starting level">{([[600, 'New to chess'], [1000, 'I play a bit'], [1500, 'Club player'], [2000, 'Strong']] as const).map(([r, n]) => <button key={r} aria-pressed={p.rating === r} onClick={() => setRating(r)}>{n}</button>)}</div>
          <p className="meta">Puzzles adjust to you after the first few.</p></section>
        : <div className="strip"><div><b>{p.rating}</b><span>puzzle rating</span></div><div><b>{p.solved}</b><span>solved</span></div><div><b>{p.streak}</b><span>in a row</span></div><div><b>{p.best}</b><span>best streak</span></div></div>}
      <section className="play-band" aria-label="More puzzles">
        <a href={link.daily}><Icon name="sun" /><span><b>Puzzle of the day</b><small>{p.daily.last === today ? `Done for today${p.daily.streak ? `. ${p.daily.streak} in a row` : ''}` : 'A new one every day, for extra points'}</small></span></a>
        <a href={link.rush}><Icon name="bolt" /><span><b>Puzzle Rush</b><small>{Math.max(...Object.values(p.rush)) ? `Best: ${p.rush.three} in 3 min, ${p.rush.five} in 5 min` : 'Beat the clock. Three strikes and out'}</small></span></a>
        {p.missed.length > 0 && <a href={link.solve({ missed: true })}><Icon name="retry" /><span><b>Try again</b><small>{p.missed.length} {p.missed.length === 1 ? 'puzzle' : 'puzzles'} you missed</small></span></a>}
        <a href={link.quiz}><Icon name="quiz" /><span><b>Name the opening</b><small>A quiz with three lives</small></span></a>
      </section>
      <section><h2>Practise one idea</h2><ThemeLinks /></section>
      <section><h2>Puzzles from your openings</h2>
        <div className="tiles">{popular.filter((f) => OPENINGS.has(f.slug)).map((f) => <a key={f.slug} href={link.solve({ opening: f.slug })}>{f.name}</a>)}</div></section>
      <footer>More than {COUNT} puzzles from real games, from the <a href="https://database.lichess.org/#puzzles">Lichess puzzle database</a>.</footer>
    </>
  )
}

const Trouble = ({ again }: { again: () => void }) => <div className="notice"><h1>The puzzles did not load</h1><p>Check your connection, then try again.</p><div className="row"><button className="btn primary" onClick={again}>Try again</button><a className="btn" href={link.puzzles}>All puzzles</a></div></div>

/** A run of puzzles with no end. */
function Solve({ kind, theme, opening, title }: { kind: Kind; theme?: Theme; opening?: string; title: string }) {
  const { puzzles: p } = useStore()
  const [row, setRow] = useState<Row | null>()
  const [n, setN] = useState(0)
  const [failed, setFailed] = useState(false)
  const [gain, setGain] = useState<{ before: PuzzleState; o: Outcome }>()
  const c = climb(p.points)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const s = getState().puzzles, seen = new Set(s.seen)
      let found: Row | undefined
      if (kind === 'daily') found = await daily(dayKey(Date.now()))
      else if (kind === 'retry') found = s.missed[0]
      else if (opening) found = pick(await ofOpening(opening), s.rating - 40, seen)
      else {
        const mid = Math.max(450, Math.min(2650, s.rating - 40))
        // Some themes are rare, so look further out until there is something new.
        for (const wide of theme ? [2, 5] : [1]) {
          const pool = (await near(mid, wide)).filter((r) => !theme || r[4].includes(theme.n))
          found = pick(pool, mid, seen)
          if (found && !seen.has(found[0])) break
        }
      }
      setRow(found ?? null); setN((x) => x + 1); setGain(undefined)
    } catch { setFailed(true) }
  }, [kind, theme, opening])
  useEffect(() => { void load() }, [load])

  if (failed) return <Trouble again={load} />
  if (row === null) return <div className="notice"><h1>Nothing left to try again</h1><p>Puzzles you miss are kept here until you solve them.</p><div className="row"><a className="btn primary" href={link.solve()}>Solve puzzles</a></div></div>
  if (!row) return <div className="notice" role="status"><h1>{title}</h1><p>Finding a puzzle<i className="dots" /></p></div>

  const onResult = (o: Outcome, ms: number) => {
    const before = getState().puzzles
    // The daily puzzle can be replayed, but it only counts once.
    save(row, o, ms, kind === 'daily' && before.daily.last === dayKey(Date.now()) ? 'retry' : kind)
    setGain({ before, o })
    const was = climb(before.points), is = climb(getState().puzzles.points)
    if (o === 'solved' && is.at > was.at && Math.floor(is.at) > Math.floor(was.at)) sound.done()
  }
  const onNext = kind === 'daily' ? () => navigate(link.solve()) : () => void load()
  return (
    <Solver key={n} row={row} title={title} exit={link.puzzles} onResult={onResult} onNext={onNext} next={kind === 'daily' ? 'More puzzles' : undefined}
      sub={kind === 'rated' ? `Rating ${p.rating}${p.streak > 1 ? ` · ${p.streak} in a row` : ''}` : kind === 'retry' ? `${p.missed.length} to go` : kind === 'daily' ? new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : `Practice${p.streak > 1 ? ` · ${p.streak} in a row` : ''}`}
      after={gain && <Gain {...gain} now={p} climb={c} rated={kind === 'rated'} />}>
      <Level climb={c} />
      <Path climb={c} />
      {theme && !gain && <p className="note">{theme.about}</p>}
    </Solver>
  )
}

function Gain({ before, now, climb: c, rated, o }: { before: PuzzleState; now: PuzzleState; climb: Climb; rated: boolean; o: Outcome }): ReactNode {
  const was = climb(before.points), points = now.points - before.points, change = now.rating - before.rating
  const up = Math.floor(c.at) > Math.floor(was.at)
  return (
    <div className="gain">
      {up && <strong>{c.top ? 'You reached the summit!' : c.land > was.land ? `Promoted! You are a ${LANDS[c.land].piece} now` : `Level ${c.level}!`}</strong>}
      {points > 0 && <span>+{points} points</span>}
      {rated && o !== 'helped' && <span className={change > 0 ? 'good' : 'bad'}>{change > 0 ? '+' : '−'}{Math.abs(change)} rating</span>}
      {o === 'solved' && now.streak > 1 && <span>{now.streak} in a row</span>}
    </div>
  )
}

const LIVES = 3
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
function Rush() {
  const { puzzles: p } = useStore()
  const [mode, setMode] = useState<RushMode>()
  const [run, setRun] = useState(0)
  if (mode) return <Run key={run} mode={mode} onAgain={() => setRun(run + 1)} onLeave={() => setMode(undefined)} />
  return (
    <div className="notice">
      <h1>Puzzle Rush</h1>
      <p>Solve as many as you can. They start easy and get harder. Three mistakes and it is over.</p>
      <div className="modes">{(Object.keys(RUSH) as RushMode[]).map((m) => <button key={m} onClick={() => setMode(m)}><Icon name={m === 'survival' ? 'target' : 'bolt'} /><b>{RUSH[m].name}</b><small>{RUSH[m].about}</small><small>Best {p.rush[m]}</small></button>)}</div>
      <p><a href={link.puzzles}>All puzzles</a></p>
    </div>
  )
}

function Run({ mode, onAgain, onLeave }: { mode: RushMode; onAgain: () => void; onLeave: () => void }) {
  const [best] = useState(() => getState().puzzles.rush[mode])
  const [turn, setTurn] = useState<{ row: Row; n: number }>()
  const [log, setLog] = useState<{ row: Row; ok: boolean }[]>([])
  const [failed, setFailed] = useState(false)
  const [end, setEnd] = useState<number>()
  const [now, setNow] = useState(Date.now)
  const [view, setView] = useState<Row>()
  const used = useRef(new Set<string>())
  const score = log.filter((l) => l.ok).length, strikes = log.length - score
  const limit = RUSH[mode].ms
  const out = !!limit && end !== undefined && now >= end
  const over = strikes >= LIVES || out

  const load = useCallback(async (n: number) => {
    setFailed(false)
    try {
      const target = rushTarget(n), pool = await near(target, 0)
      const next = pick(pool, target, used.current)!
      used.current.add(next[0])
      setTurn({ row: next, n })
      if (n === 0) setEnd(Date.now() + limit)
      // Have the next hundred ready before it is needed.
      if (bandOf(rushTarget(n + 2)) !== bandOf(target)) near(rushTarget(n + 2), 0).catch(() => {})
    } catch { setFailed(true) }
  }, [limit])
  useEffect(() => { void load(0) }, [load])
  useEffect(() => {
    if (over || !limit) return
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [over, limit])
  useEffect(() => {
    if (!over) return
    sound.done()
    update((s) => ({ ...s, puzzles: { ...s.puzzles, rush: { ...s.puzzles.rush, [mode]: Math.max(s.puzzles.rush[mode], score) } } }))
  }, [over, mode, score])
  const count = log.length
  const onNext = useCallback(() => { if (!over) void load(count) }, [over, load, count])
  const marks = useMemo(() => <ol className="marks" aria-label="Results so far">{log.map((l, i) => <li key={i} className={l.ok ? 'good' : 'bad'}>{over ? <button onClick={() => setView(l.row)} aria-label={`Puzzle ${i + 1}, ${l.ok ? 'solved' : 'missed'}, rating ${l.row[3]}. Look at it again`}>{l.ok ? '✓' : '✗'}<small>{l.row[3]}</small></button> : <span>{l.ok ? '✓' : '✗'}</span>}</li>)}</ol>, [log, over])

  if (failed && !over) return <Trouble again={() => void load(count)} />
  if (view) return <Solver key={view[0]} row={view} title="Look again" exit={link.rush} onResult={(o, ms) => save(view, o, ms, 'retry')} onNext={() => setView(undefined)} next="Back to the results" />
  if (over) return (
    <div className="notice">
      <h1>{score} solved</h1>
      <p>{score > best ? `A new best for ${RUSH[mode].name.toLowerCase()}!` : `Your best is ${best}.`} {out ? 'Time ran out.' : 'That was the third mistake.'} {log.length > 0 && 'Pick one to look at it again.'}</p>
      {marks}
      <div className="row"><Go onClick={onAgain}>Play again</Go><button className="btn" onClick={onLeave}>Change mode</button><a className="btn" href={link.puzzles}>All puzzles</a></div>
    </div>
  )
  if (!turn) return <div className="notice" role="status"><h1>Puzzle Rush</h1><p>Getting ready<i className="dots" /></p></div>
  const { row } = turn
  const left = end === undefined ? limit : end - now
  return (
    <Solver key={turn.n} row={row} rush title={`${score} solved`} sub={`${RUSH[mode].name} · best ${best}`} exit={link.puzzles} onNext={onNext}
      onResult={(o, ms) => { setLog([...log, { row, ok: o === 'solved' }]); save(row, o, ms, 'rush') }}>
      <div className="rush-bar">{limit > 0 && <time className={left < 20_000 ? 'low' : ''}>{clock(left)}</time>}
        <span className="lives" role="img" aria-label={`${LIVES - strikes} of ${LIVES} lives left`}>{Array.from({ length: LIVES }, (_, i) => <i key={i} className={i < strikes ? 'lost' : ''}>✗</i>)}</span></div>
      {marks}
    </Solver>
  )
}
