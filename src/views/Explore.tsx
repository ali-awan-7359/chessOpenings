import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { allLines, bookMoves, destsOf, expand, lineAt, numbered, START, type Side } from '../lib/book'
import { cardKey, update, useStore } from '../lib/store'
import { link } from '../lib/route'
import { sound } from '../lib/sound'
import { Board, type Arrow } from '../components/Board'
import { ScoreSheet } from '../components/ScoreSheet'
import { Icon, Steps } from '../components/Icon'
import { Engine, LEVELS } from '../lib/engine'

const legal = (text: string): string[] => { try { return expand(text.split(' ').filter(Boolean)).map((m) => m.san) } catch { return [] } }
const known = new Set(allLines.map((l) => l.id))

/** Stockfish's view of the position: who is better, and the line it expects. Off until asked, as it downloads the engine. */
function Check({ moves, fen }: { moves: string[]; fen: string }) {
  const [on, setOn] = useState(false)
  const [view, setView] = useState<{ fen: string; cp: number; line: string }>()
  const [failed, setFailed] = useState(false)
  const engine = useRef<Engine>(null)
  useEffect(() => () => engine.current?.close(), [])
  useEffect(() => {
    if (!on) return
    let live = true
    const t = setTimeout(() => {
      (engine.current ??= new Engine()).search(moves, { ...LEVELS[5], time: 1500 }, ({ cp }, pv) => {
        if (!live) return
        const c = new Chess(fen)
        const sans: string[] = []
        try { for (const u of pv.slice(0, 8)) sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san) } catch { return }
        setView({ fen, cp: moves.length % 2 ? -cp : cp, line: numbered([...moves, ...sans], moves.length) })
      }).catch(() => { if (live) { setFailed(true); setOn(false) } })
    }, 200)
    return () => { live = false; clearTimeout(t) }
  }, [on, fen, moves])
  if (!on) return <button className="btn check-on" onClick={() => { setFailed(false); setOn(true) }}>{failed ? 'Engine did not load. Try again' : 'Ask Stockfish about this position'}</button>
  const v = view?.fen === fen ? view : undefined
  const over = new Chess(fen).isGameOver()
  const score = !v ? '…' : Math.abs(v.cp) > 90_000 ? `Mate in ${Math.ceil((100_000 - Math.abs(v.cp)))}` : `${v.cp > 0 ? '+' : v.cp < 0 ? '−' : ''}${(Math.abs(v.cp) / 100).toFixed(1)}`
  const words = !v ? 'Thinking' : Math.abs(v.cp) < 40 ? 'About equal' : `${v.cp > 0 ? 'White' : 'Black'} is ${Math.abs(v.cp) < 100 ? 'slightly better' : Math.abs(v.cp) < 250 ? 'clearly better' : 'winning'}`
  return (
    <div className="eval" role="status">
      <span className="eval-bar"><i style={{ width: `${v ? 100 / (1 + Math.exp(-v.cp / 250)) : 50}%` }} /></span>
      <p>{over ? <b>The game is over</b> : <><b>{score}</b> {words}</>}<button onClick={() => setOn(false)}>Turn off</button></p>
      {v && !over && <p className="moves">{v.line}</p>}
    </div>
  )
}

export function Explore({ initial, initialSide }: { initial: string; initialSide: Side }) {
  const s = useStore()
  const [moves, setMoves] = useState(() => legal(initial))
  const [ply, setPly] = useState(moves.length)
  const [side, setSide] = useState<Side>(initialSide)
  const [hover, setHover] = useState<Arrow>()
  const [pgn, setPgn] = useState('')
  const [error, setError] = useState('')
  const [name, setName] = useState('')

  const steps = useMemo(() => expand(moves), [moves])
  const at = steps[ply - 1]
  const fen = at?.fen ?? START
  const dests = useMemo(() => destsOf(fen), [fen])
  const played = useMemo(() => moves.slice(0, ply), [moves, ply])
  const replies = useMemo(() => bookMoves(played, fen), [played, fen])
  const named = useMemo(() => {
    for (let i = ply; i > 0; i--) { const l = lineAt(steps[i - 1].fen); if (l) return { line: l, exact: i === ply } }
  }, [steps, ply])
  const arrows = useMemo(() => (hover ? [hover] : []), [hover])

  const play = (from: string, to: string) => {
    const m = new Chess(fen).move({ from, to, promotion: 'q' })
    sound.move(m.san)
    if (moves[ply] !== m.san) setMoves([...played, m.san])
    setPly(ply + 1)
    setHover(undefined)
  }
  const go = useCallback((n: number) => { setPly(Math.max(0, Math.min(steps.length, n))); setHover(undefined) }, [steps.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) return
      const to = { ArrowLeft: ply - 1, ArrowRight: ply + 1, ArrowUp: 0, ArrowDown: steps.length }[e.key]
      if (to !== undefined) { e.preventDefault(); go(to) }
      else if (e.key === 'f') setSide((v) => (v === 'white' ? 'black' : 'white'))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ply, steps.length, go])

  const load = () => {
    const chess = new Chess()
    try {
      chess.loadPgn(pgn)
      if (chess.getHeaders().FEN) throw new Error()
      const h = chess.history()
      if (!h.length) throw new Error()
      setMoves(h); setPly(h.length); setPgn(''); setError('')
    } catch { setError('Could not read those moves. Paste moves from the start of a game, like 1. e4 e5 2. Nf3.') }
  }
  const id = played.join(' ')
  const saved = s.custom.find((c) => c.moves === id)
  const save = () => {
    update((st) => ({ ...st, custom: [...st.custom.filter((c) => c.moves !== id), { name: name.trim() || named?.line.name || 'My line', moves: id, side }] }))
    setName('')
  }
  const remove = () => update((st) => {
    const cards = { ...st.cards }
    // A saved line can also be a book line; keep that progress.
    if (!known.has(id)) for (const c of ['white', 'black'] as const) delete cards[cardKey(id, c)]
    return { ...st, cards, custom: st.custom.filter((c) => c.moves !== id) }
  })

  return (
    <div className="split">
      <div className="stage">
        <Board fen={fen} side={side} last={at} check={at?.check} dests={dests} arrows={arrows} onMove={play} />
        <div className="row controls">
          <Steps canBack={ply > 0} canForward={ply < steps.length} onFirst={() => go(0)} onBack={() => go(ply - 1)} onForward={() => go(ply + 1)} />
          <button className="btn icon-btn" onClick={() => setSide(side === 'white' ? 'black' : 'white')} aria-label="Flip the board" title="Flip the board (F)"><Icon name="flip" /></button>
          <button className="btn" onClick={() => { setMoves([]); go(0) }} disabled={!moves.length}>Clear</button>
        </div>
      </div>
      <div className="side">
        <h1>{named ? named.line.name : ply ? 'Not a named opening' : 'Chess opening explorer'}</h1>
        <p className="meta">{named ? `${named.line.eco}${named.exact ? '' : ' · past the last named position'}` : 'Move the pieces, pick a book move or paste a PGN to find out which opening it is.'}</p>
        <Check moves={played} fen={fen} />
        <div className="replies">
          <h2>Book moves</h2>
          <div>{!replies.length && <p className="empty">The book ends here. You can keep playing and save the line.</p>}
          {replies.map((r) => (
            <button key={r.san} className="reply" onClick={() => play(r.from, r.to)}
              onMouseEnter={() => setHover({ from: r.from, to: r.to })} onMouseLeave={() => setHover(undefined)}
              onFocus={() => setHover({ from: r.from, to: r.to })} onBlur={() => setHover(undefined)}>
              <b>{r.san}</b><span>{r.name ?? ''}</span><small>{r.lines ? `${r.lines} ${r.lines === 1 ? 'line' : 'lines'}` : 'transposes'}</small>
            </button>
          ))}</div>
        </div>
        <ScoreSheet title="Score sheet" moves={moves} ply={ply} onPick={go} />
        {ply > 1 && (saved
          ? <div className="row"><a className="btn primary" href={link.train('l:' + id, saved.side)}>Practise this line</a><button className="btn" onClick={remove}>Remove from your lines</button></div>
          : <form className="row" onSubmit={(e) => { e.preventDefault(); save() }}>
            <input id="linename" aria-label="Line name" placeholder={named?.line.name ?? 'Name this line'} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn primary">Save to your lines</button></form>)}
        <details><summary>Paste moves or a PGN</summary>
          <textarea id="pgn" rows={4} aria-label="PGN" value={pgn} onChange={(e) => setPgn(e.target.value)} placeholder="1. e4 e5 2. Nf3 Nc6" />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn" onClick={load} disabled={!pgn.trim()}>Load moves</button>
        </details>
      </div>
    </div>
  )
}
