import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { destsOf, expand, START, type Side } from '../lib/book'
import { material, other, timeLeft, turnOf, type Game } from '../lib/game'
import { Board, type Arrow } from './Board'
import { Icon } from './Icon'
import { Focus, Strip, type Tool } from './Focus'
import { ScoreSheet } from './ScoreSheet'

const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }
const Piece = ({ p, side }: { p: string; side: Side }) => <span className="cg-wrap pc" aria-hidden="true" dangerouslySetInnerHTML={{ __html: `<piece class="${side} ${ROLE[p]}"></piece>` }} />

const clockText = (ms: number) => {
  const s = Math.max(0, ms) / 1000
  return s < 20 ? s.toFixed(1) : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

interface Props {
  game: Game
  /** The side on this device, or "both" for two people sharing it. */
  me: Side | 'both'
  names: Record<Side, string>
  locked?: boolean
  arrows?: Arrow[]
  onMove: (san: string) => void
  /** Called when the clock of the side to move runs out. */
  onFlag: (side: Side) => void
  title: string
  exit: string
  tools: Tool[]
  faces?: Partial<Record<Side, ReactNode>>
  /** Small print after a name, such as a rating. */
  notes?: Partial<Record<Side, string>>
  children: ReactNode
}

/** A live game: both players' bars, the board, promotion, clocks and looking back through the moves. */
export function Table({ game, me, names, locked, arrows, onMove, onFlag, title, exit, tools, faces, notes, children }: Props) {
  const [flipped, setFlipped] = useState(false)
  const [viewed, setViewed] = useState<number>()
  const [promo, setPromo] = useState<{ from: string; to: string }>()
  const [rev, setRev] = useState(0)
  const [now, setNow] = useState(Date.now)
  const total = game.moves.length
  const ply = viewed ?? total
  const live = ply === total
  const steps = useMemo(() => expand(game.moves), [game.moves])
  const at = steps[ply - 1]
  const fen = at?.fen ?? START
  const turn = turnOf(game)
  const bottom = flipped ? (me === 'black' ? 'white' : 'black') : me === 'both' ? 'white' : me
  const mine = !game.outcome && !locked && live && (me === 'both' || me === turn)
  const dests = useMemo(() => (mine ? destsOf(fen) : undefined), [mine, fen])

  // A new move always brings you back to the current position.
  useEffect(() => { setViewed(undefined); setPromo(undefined) }, [total])

  const running = game.clock?.at !== undefined && !game.outcome
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [running, total])
  const expired = running && timeLeft(game, turn, now) <= 0
  useEffect(() => { if (expired) onFlag(turn) }, [expired, turn])

  const send = (from: string, to: string, promotion?: string) => {
    const m = new Chess(fen).move({ from, to, promotion })
    onMove(m.san)
  }
  const tryMove = (from: string, to: string) => {
    if (new Chess(fen).moves({ verbose: true }).some((m) => m.from === from && m.to === to && m.promotion)) setPromo({ from, to })
    else send(from, to)
  }
  const go = (n: number) => { const p = Math.max(0, Math.min(total, n)); setViewed(p === total ? undefined : p) }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(ply - 1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(ply + 1) }
      else if (e.key === 'f') setFlipped((v) => !v)
      else if (e.key === 'Escape' && promo) { setPromo(undefined); setRev((r) => r + 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const bar = (side: Side) => {
    const { taken, lead } = material(fen, side)
    const left = timeLeft(game, side, now)
    return (
      <div className={`player${!game.outcome && turn === side ? ' active' : ''}`}>
        {faces?.[side] ?? <i className={`dot ${side}`} />}<b>{names[side]}</b>{notes?.[side] && <small className="note-by">{notes[side]}</small>}
        <span className="taken">{taken.map((p, i) => <Piece key={i} p={p} side={other(side)} />)}{lead > 0 && <small>+{lead}</small>}</span>
        {game.clock && <time className={left < 20_000 && !game.outcome ? 'low' : ''}>{clockText(left)}</time>}
      </div>
    )
  }
  return (
    <Focus className="table" exit={exit} title={title}
      right={<button className="exit" onClick={() => setFlipped(!flipped)} aria-label="Flip the board" title="Flip the board (F)"><Icon name="flip" /></button>}
      tools={[...tools, { icon: 'back', label: 'Back', onClick: () => go(ply - 1), off: !ply }, { icon: 'forward', label: 'Forward', onClick: () => go(ply + 1), off: live }]}
      stage={<>
        {bar(other(bottom))}
        <div className="board-wrap">
          <Board fen={fen} side={bottom} last={at} check={at?.check} dests={promo ? undefined : dests} arrows={live ? arrows : undefined} rev={rev} onMove={tryMove}
            premove={me !== 'both' && !game.outcome && !locked && live && me !== turn ? me : undefined} />
          {promo && (
            <div className="promo" role="dialog" aria-label="Choose a piece">
              {['q', 'r', 'b', 'n'].map((p) => <button key={p} autoFocus={p === 'q'} aria-label={ROLE[p]} onClick={() => { setPromo(undefined); send(promo.from, promo.to, p) }}><Piece p={p} side={turn} /></button>)}
              <button className="cancel" onClick={() => { setPromo(undefined); setRev(rev + 1) }}>Cancel</button>
            </div>
          )}
        </div>
        {bar(bottom)}
      </>}>
      {children}
      <Strip moves={game.moves} ply={ply} onPick={go} />
      <ScoreSheet title={live ? 'Score sheet' : 'Looking back'} moves={game.moves} ply={ply} onPick={go} />
    </Focus>
  )
}
