import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { destsOf, expand, lineAt, numbered, START, type Side } from '../lib/book'
import { readPgn, replay } from '../lib/game'
import { Engine } from '../lib/engine'
import { analyseGame, evalText, isError, judgeTry, KINDS, winChance, type Kind, type Review } from '../lib/review'
import { combine, estimate, GIVE } from '../lib/rating'
import { botRating, history, rememberReview, resultOf, type Past } from '../lib/history'
import { link, navigate } from '../lib/route'
import { sound } from '../lib/sound'
import { Board, type Arrow } from '../components/Board'
import { Icon } from '../components/Icon'
import { Focus, Go, Mark, Strip, type Tool } from '../components/Focus'
import { ExportPgn } from '../components/ExportPgn'
import { download, known, toPgn } from '../lib/pgn'
import { ScoreSheet } from '../components/ScoreSheet'
import { Meter } from '../components/bits'

export function ReviewPage({ query }: { query: URLSearchParams }) {
  const m = query.get('m')
  const moves = useMemo(() => { const list = (m ?? '').split(' ').filter(Boolean); return list.length && list.length <= 600 && replay(list) ? expand(list).map((s) => s.san) : null }, [m])
  if (!moves) return <Landing broken={!!m} />
  const me = query.get('me')
  const rating = (k: string) => { const n = Number(query.get(k)); return n >= 100 && n <= 3500 ? n : undefined }
  return <Game moves={moves} white={rating('wr')} black={rating('br')} me={me === 'white' || me === 'black' ? me : undefined} names={{ white: query.get('w')?.slice(0, 30) || 'White', black: query.get('b')?.slice(0, 30) || 'Black' }} />
}

export function GameList({ games }: { games: Past[] }) {
  return (
    <ul className="games">{games.map((g) => {
      const result = !g.outcome.winner ? 'Draw' : g.me === 'both' ? `${g.outcome.winner === 'white' ? 'White' : 'Black'} won` : g.outcome.winner === g.me ? 'Won' : 'Lost'
      const acc = g.me !== 'both' && g.accuracy?.[g.me]
      const moves = g.moves.split(' ')
      return <li key={g.id}><a href={link.review(moves, { me: g.me === 'both' ? undefined : g.me, white: g.white, black: g.black })}>
        <b className={result === 'Won' ? 'good' : result === 'Lost' ? 'bad' : ''}>{result}</b>
        <span>{g.me === 'both' ? 'Same device' : `against ${g.me === 'white' ? g.black : g.white}`}<small>{Math.ceil(moves.length / 2)} moves · {new Date(g.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</small></span>
        <em>{acc ? `${acc.toFixed(1)}%` : 'Review'}</em></a>
        <ExportPgn className="save" label="Export PGN" game={() => ({ ...g, moves })}><Icon name="save" /></ExportPgn></li>
    })}</ul>
  )
}

const RECENT = 30
const saveAll = (games: Past[]) => download('chess-games.pgn', games.map((g) => toPgn({ ...g, moves: g.moves.split(' ') })).join('\n'))

function Landing({ broken }: { broken: boolean }) {
  const [pgn, setPgn] = useState('')
  const [error, setError] = useState(broken ? 'That review link is incomplete. Paste the game here instead.' : '')
  const [games] = useState(history)
  const [all, setAll] = useState(false)
  // Your level now, not years ago.
  const rated = games.slice(0, RECENT).filter((g) => g.played)
  const level = rated.length > 1 ? combine(rated.map((g) => g.played!), rated.flatMap((g) => resultOf(g) ?? [])) : null
  const go = () => {
    const g = readPgn(pgn)
    if (g) navigate(link.review(g.moves, { white: g.white, black: g.black, ratings: g.ratings }))
    else setError('Could not read that game. Copy the whole PGN, starting from move one.')
  }
  return (
    <div className="setup-form">
      <h1>Game review</h1>
      <p className="lede">See every blunder, missed chance and best move, with an accuracy score for both sides. Stockfish runs in your browser, so it is free and unlimited.</p>
      <form className="paste" onSubmit={(e) => { e.preventDefault(); go() }}>
        <label htmlFor="pgn">Paste a game</label>
        <textarea id="pgn" rows={6} value={pgn} onChange={(e) => { setPgn(e.target.value); setError('') }} placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5" />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary big" disabled={!pgn.trim()}>Review this game</button>
      </form>
      <p className="meta">On chess.com, open a finished game, choose Share, then PGN. On Lichess, open the analysis board and copy the PGN at the bottom.</p>
      {level && <div className="strip level"><div><b>{level.rating}</b><span>your level over {rated.length} reviewed games</span></div><p>Most likely between {level.low} and {level.high}, on chess.com’s rapid scale. The more games you review, the closer it gets.</p></div>}
      {games.length > 0 && <section><div className="head"><h2>Games you played here</h2><button className="btn" onClick={() => saveAll(games)}><Icon name="save" />{games.length === 1 ? 'Download PGN' : `Download all ${games.length} as PGN`}</button></div>
        <GameList games={all ? games : games.slice(0, RECENT)} />{!all && games.length > RECENT && <button className="btn" onClick={() => setAll(true)}>Show all {games.length}</button>}</section>}
    </div>
  )
}

/** Winning chances through the game. White's share fills from the bottom. */
function Graph({ r, ply, onPick }: { r: Review; ply: number; onPick: (n: number) => void }) {
  const [hover, setHover] = useState<number>()
  const n = r.evals.length - 1
  const x = (i: number) => (n ? (100 * i) / n : 0)
  const y = (i: number) => 100 - winChance(r.evals[i].cp)
  const points = r.evals.map((_, i) => `${x(i)},${y(i)}`)
  const at = (e: React.PointerEvent) => { const b = e.currentTarget.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * n) }
  const shown = hover ?? ply
  return (
    <figure className="graph">
      <div role="slider" tabIndex={0} aria-label="Winning chances by move" aria-valuemin={0} aria-valuemax={n} aria-valuenow={ply} aria-valuetext={`${ply ? numbered([...Array(ply - 1).fill(''), r.moves[ply - 1].san], ply - 1) : 'Start'}, ${evalText(r.evals[ply].cp)}`}
        onPointerMove={(e) => { const i = at(e); setHover(i); if (e.buttons) onPick(i) }} onPointerLeave={() => setHover(undefined)} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onPick(at(e)) }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points={`0,100 ${points.join(' ')} 100,100`} fill="var(--white)" />
          <line x1="0" x2="100" y1="50" y2="50" stroke="#8a937f" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          <line x1={x(shown)} x2={x(shown)} y1="0" y2="100" stroke="var(--flag)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        {r.moves.map((m, i) => (isError(m.kind) || m.kind === 'brilliant' || m.kind === 'great') && <i key={i} className="spot" style={{ left: `${x(i + 1)}%`, top: `${Math.max(6, Math.min(94, y(i + 1)))}%`, background: KINDS[m.kind].color }} />)}
      </div>
      <figcaption>{shown ? `${numbered([...Array(shown - 1).fill(''), r.moves[shown - 1].san], shown - 1)}: ` : 'Start: '}<b>{evalText(r.evals[shown].cp)}</b><span>Light area: White’s winning chances</span></figcaption>
    </figure>
  )
}

const ORDER: Kind[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

function Game({ moves, me, names, white, black }: { moves: string[]; me?: Side; white?: number; black?: number; names: Record<Side, string> }) {
  const steps = useMemo(() => expand(moves), [moves])
  const [r, setR] = useState<Review>()
  const [done, setDone] = useState(0)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [ply, setPly] = useState(0)
  const [side, setSide] = useState<Side>(me ?? 'white')
  const [best, setBest] = useState(false)
  // Trying a mistake again: which move, and how the last try went.
  const [retry, setRetry] = useState<{ i: number; rev: number; state: 'ask' | 'checking' | 'wrong' | 'right' | 'shown'; san?: string; fen?: string; last?: { from: string; to: string } }>()
  const engine = useRef<Engine>(null)

  useEffect(() => {
    const stop = new AbortController()
    setFailed(false); setDone(0)
    analyseGame(moves, (share) => { if (!stop.signal.aborted) setDone(share) }, stop.signal)
      .then((x) => { if (!stop.signal.aborted) { setR(x); const cps = x.evals.map((e) => e.cp); rememberReview(moves.join(' '), x.accuracy, { white: estimate(cps, 'white')?.rating, black: estimate(cps, 'black')?.rating }) } })
      .catch(() => { if (!stop.signal.aborted) setFailed(true) })
    return () => stop.abort()
  }, [moves, attempt])
  useEffect(() => () => { engine.current?.close(); engine.current = null }, [])

  const go = useCallback((n: number) => {
    const to = Math.max(0, Math.min(moves.length, n))
    if (to === ply + 1) sound.move(moves[ply])
    setPly(to); setRetry(undefined); setBest(false)
  }, [moves, ply])
  // The moves worth stopping at: your own errors, or everyone's if we do not know who you are.
  const key = useMemo(() => {
    const pick = (test: (k: Kind) => boolean) => (r ? r.moves.flatMap((m, i) => (test(m.kind) && (!me || (i % 2 === 0) === (me === 'white')) ? [i + 1] : [])) : [])
    const errors = pick(isError)
    return errors.length ? errors : pick((k) => k === 'inaccuracy')
  }, [r, me])
  const elo = useMemo(() => {
    if (!r) return undefined
    const cps = r.evals.map((e) => e.cp), past = history().find((g) => g.moves === moves.join(' '))
    const of = (s: Side) => { const own = past && past.me !== 'both'; return estimate(cps, s, own ? (past.me === s ? undefined : botRating(past)) : s === 'white' ? white : black, own && past.me === s ? resultOf(past) : undefined) }
    return { white: of('white'), black: of('black') }
  }, [r, moves, white, black])
  const kinds = useMemo(() => r?.moves.map((m) => m.kind), [r])
  const nextKey = key.find((k) => k > ply)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return
      const to = { ArrowLeft: ply - 1, ArrowRight: ply + 1, ArrowUp: 0, ArrowDown: moves.length }[e.key]
      if (to !== undefined) { e.preventDefault(); go(to) }
      else if (e.key === 'f') setSide((s) => (s === 'white' ? 'black' : 'white'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ply, go, moves.length])

  const now = r && ply ? r.moves[ply - 1] : undefined
  const at = steps[ply - 1]
  const before = ply > 1 ? steps[ply - 2].fen : START
  const trying = retry && retry.state !== 'right' && retry.state !== 'shown'
  const showing = best && now?.bestStep
  const base = retry || showing ? before : at?.fen ?? START
  const fen = retry?.fen ?? base
  const last = retry ? retry.last ?? (ply > 1 ? steps[ply - 2] : undefined) : showing ? (ply > 1 ? steps[ply - 2] : undefined) : at
  const dests = useMemo(() => (trying && retry.state !== 'checking' ? destsOf(base) : undefined), [trying, retry?.state, base])
  const arrows = useMemo<Arrow[]>(() => ((showing || retry?.state === 'shown') && now?.bestStep ? [now.bestStep] : []), [showing, retry?.state, now])
  const cp = r?.evals[retry || showing ? ply - 1 : ply]?.cp
  const share = cp === undefined ? 50 : winChance(cp)

  const attemptMove = async (from: string, to: string) => {
    if (!r || !retry || !now) return
    const m = new Chess(base).move({ from, to, promotion: 'q' })
    const good = () => { sound.done(); setRetry({ i: ply, rev: retry.rev, state: 'right', san: m.san, fen: m.after, last: { from, to } }) }
    const bad = () => { sound.wrong(); setRetry({ i: ply, rev: retry.rev + 1, state: 'wrong', san: m.san }) }
    if (m.san === now.bestSan) return good()
    if (m.san === now.san) return bad()
    setRetry({ ...retry, state: 'checking', san: m.san, fen: m.after, last: { from, to } })
    try {
      const loss = await judgeTry((engine.current ??= new Engine()), [...moves.slice(0, ply - 1), m.san], r.evals[ply - 1])
      if (loss < 5) good(); else bad()
    } catch { setRetry({ i: ply, rev: retry.rev + 1, state: 'ask' }) }
  }

  const name = useMemo(() => { for (let i = Math.min(steps.length, 40); i > 0; i--) { const l = lineAt(steps[i - 1].fen); if (l) return l.name } }, [steps])
  const tools: Tool[] = [
    { icon: 'first', label: 'Start', onClick: () => go(0), off: !ply },
    { icon: 'back', label: 'Back', onClick: () => go(ply - 1), off: !ply },
    { icon: 'bulb', label: best ? 'Hide best' : 'Best move', short: best ? 'Hide' : 'Best', onClick: () => setBest(!best), off: !now?.bestStep || !!retry, on: best },
    { icon: 'forward', label: 'Forward', onClick: () => go(ply + 1), off: ply >= moves.length },
    { icon: 'next', label: 'Next mistake', short: 'Mistake', onClick: () => nextKey && go(nextKey), off: !nextKey, strong: !!nextKey },
  ]
  const sq = !retry && !showing && now && at ? at.to : undefined
  const badge = sq && { x: side === 'white' ? sq.charCodeAt(0) - 97 : 104 - sq.charCodeAt(0), y: side === 'white' ? 8 - Number(sq[1]) : Number(sq[1]) - 1 }

  return (
    <Focus className="review" exit="/review" title={`${names.white} – ${names.black}`} sub={name ?? 'Game review'} tools={tools}
      right={<><ExportPgn className="exit" label="Export PGN" game={() => known(moves, names)}><Icon name="save" /></ExportPgn><button className="exit" onClick={() => setSide(side === 'white' ? 'black' : 'white')} aria-label="Flip the board" title="Flip the board (F)"><Icon name="flip" /></button></>}
      stage={
        <div className="with-bar">
          <div className={`bar ${side}`} role="img" aria-label={cp === undefined ? 'Not judged yet' : `Evaluation ${evalText(cp)}`}><i style={{ '--share': `${share}%` } as React.CSSProperties} /><b>{cp === undefined ? '' : evalText(cp).replace('Mate in ', 'M')}</b></div>
          <div className="board-wrap">
            <Board fen={fen} side={side} last={last} check={!retry && !showing ? at?.check : undefined} dests={dests} arrows={arrows} rev={retry?.rev} onMove={attemptMove} />
            {badge && now && <span className="badge" style={{ left: `${(badge.x + 1) * 12.5}%`, top: `${badge.y * 12.5}%` }}><Mark kind={now.kind} big /></span>}
          </div>
        </div>
      }>
      {failed ? <div className="coach bad" role="status"><div><strong>The review stopped</strong><span>Stockfish did not load. Check your connection.</span></div><button className="btn" onClick={() => setAttempt(attempt + 1)}>Try again</button></div>
        : !r ? <div className="coach" role="status"><div><strong>Reviewing the game</strong><span>{done < 0.5 ? 'Judging every move.' : 'Taking a longer look at the close calls.'} You can step through the moves meanwhile.</span><Meter value={Math.round(done * 100)} total={100} /></div></div>
        : retry ? <div className={`coach ${retry.state === 'right' ? 'good' : retry.state === 'wrong' ? 'bad' : ''}`} role="status"><div>
            <strong>{{ ask: 'Find a better move', checking: `Checking ${retry.san}`, wrong: `${retry.san} is not it. Try again`, right: `${retry.san} works`, shown: `${now?.bestSan} was the move` }[retry.state]}</strong>
            <span>{retry.state === 'right' ? (retry.san === now?.bestSan ? 'That is Stockfish’s choice.' : `Good enough. Stockfish likes ${now?.bestSan}.`) : retry.state === 'shown' ? '' : `Instead of ${now?.san}. ${ply % 2 ? 'White' : 'Black'} to play.`}</span></div>
          {trying ? <button className="btn" onClick={() => setRetry({ ...retry, state: 'shown', fen: undefined, last: undefined })}>Show me</button>
            : <Go onClick={() => (nextKey ? go(nextKey) : setRetry(undefined))}>{nextKey ? 'Next mistake' : 'Done'}</Go>}</div>
        : now ? <div className="coach verdict" role="status"><Mark kind={now.kind} big /><div><strong>{now.san}: {KINDS[now.kind].label.toLowerCase()}</strong><span>{now.text}</span></div>
          {(isError(now.kind) || now.kind === 'inaccuracy') && now.bestStep && <button className="btn" onClick={() => { setBest(false); setRetry({ i: ply, rev: 0, state: 'ask' }) }}>Try again</button>}</div>
        : <div className="coach" role="status"><div><strong>{key.length ? `${key.length} ${key.length === 1 ? 'moment' : 'moments'} to look at` : 'No big mistakes'}</strong><span>{key.length ? 'Jump to each one with “Next mistake”, then try to find something better.' : 'Step through the moves to see how it went.'}</span></div></div>}
      <Strip moves={moves} ply={ply} onPick={go} kinds={kinds} />
      {r && <>
        <Graph r={r} ply={ply} onPick={go} />
        <table className="tally">
          <thead><tr><th scope="col"><span className="sr">Rating</span></th>{(['white', 'black'] as const).map((s) => <th key={s} scope="col"><i className={`dot ${s}`} />{names[s]}</th>)}</tr></thead>
          <tbody>
            <tr className="acc"><th scope="row">Accuracy</th>{(['white', 'black'] as const).map((s) => <td key={s}>{r.accuracy[s] === null ? '–' : `${r.accuracy[s].toFixed(1)}%`}</td>)}</tr>
            <tr className="acc elo"><th scope="row">Estimated Elo</th>{(['white', 'black'] as const).map((s) => { const e = elo?.[s]; return <td key={s}>{e?.rating ?? '–'}</td> })}</tr>
            {ORDER.filter((k) => r.counts.white[k] || r.counts.black[k]).map((k) => <tr key={k}><th scope="row"><Mark kind={k} />{KINDS[k].label}</th><td>{r.counts.white[k] ?? 0}</td><td>{r.counts.black[k] ?? 0}</td></tr>)}
          </tbody>
        </table>
        <p className="meta">{elo?.white || elo?.black
          ? (elo.white?.known && elo.black?.known ? 'Estimated Elo starts from the ratings in the PGN and moves up or down with how well this game was played. ' : elo.white?.known || elo.black?.known ? `The ${elo.white?.known ? 'White' : 'Black'} estimate starts from a known rating. The other comes from the moves and the result, and one game is a rough guide: about two in three are within ${GIVE} points. ` : `Estimated Elo is how strong this one game looked, on chess.com’s rapid scale. One game is a rough guide: about two players in three are within ${GIVE} points of it. `)
          : 'This game is too short to estimate an Elo. It needs eight moves from a player. '}Accuracy builds on the formula Lichess publishes, and also counts missed mates and slips in games that are already decided. Every site has its own formula, so scores differ a little.</p>
      </>}
      <ScoreSheet title="Score sheet" moves={moves} ply={ply} onPick={go} kinds={kinds} />
    </Focus>
  )
}
