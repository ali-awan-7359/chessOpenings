import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { destsOf, type Step } from '../lib/book'
import { attempt, solver, steps, THEMES, type Outcome, type Row } from '../lib/puzzle'
import { link } from '../lib/route'
import { sound } from '../lib/sound'
import { Board, type Arrow } from './Board'
import { Focus, Go, type Tool } from './Focus'
import { Promo, promotes } from './Piece'

export interface SolverProps {
  row: Row
  title: ReactNode
  sub?: ReactNode
  exit: string
  /** Called once, as soon as the puzzle is won or lost. */
  onResult: (o: Outcome, ms: number) => void
  /** Move on. In a rush the puzzle also ends at the first wrong move. */
  onNext: () => void
  next?: string
  rush?: boolean
  /** Shown under the message when the puzzle is over. */
  after?: ReactNode
  children?: ReactNode
}

/** One puzzle: the opponent plays, then you find the moves. */
export function Solver({ row, title, sub, exit, onResult, onNext, next = 'Next puzzle', rush, after, children }: SolverProps) {
  const line = useMemo(() => steps(row), [row])
  const side = solver(row)
  /** How many moves are on the board. */
  const [ply, setPly] = useState(0)
  const [ending, setEnding] = useState<Step>()
  const [look, setLook] = useState<number>()
  const [hint, setHint] = useState(0)
  const [told, setTold] = useState<Outcome>()
  const [showing, setShowing] = useState(false)
  const [wrong, setWrong] = useState('')
  const [rev, setRev] = useState(0)
  const [promo, setPromo] = useState<{ from: string; to: string }>()
  const began = useRef(0)
  const done = ply >= line.length
  const over = done && told !== undefined
  const at = look ?? ply
  const shown = at === line.length && ending ? ending : line[at - 1]
  const fen = shown?.fen ?? row[1]
  const mine = !done && ply % 2 === 1 && !showing && look === undefined && !(rush && told)
  const want = line[ply]
  const dests = useMemo(() => (mine && !promo ? destsOf(fen) : undefined), [mine, promo, fen])
  const arrows = useMemo<Arrow[]>(() => (!mine || !hint ? [] : hint === 1 ? [{ from: want.from }] : [{ from: want.from, to: want.to }]), [mine, hint, want])

  const tell = (o: Outcome) => { if (told) return; setTold(o); onResult(o, began.current ? performance.now() - began.current : 0) }

  // The opponent's moves, and mine too while the solution is playing.
  useEffect(() => {
    if (done || (ply % 2 === 1 && !showing) || (rush && told === 'missed')) return
    const t = setTimeout(() => {
      sound.move(want.san, ply % 2 === 0)
      setPly(ply + 1)
      if (ply === 0) began.current = performance.now()
    }, ply === 0 ? (rush ? 250 : 650) : showing ? 700 : rush ? 180 : 380)
    return () => clearTimeout(t)
  }, [ply, done, showing, want, rush, told])
  useEffect(() => {
    if (!rush || !told) return
    const t = setTimeout(onNext, told === 'missed' ? 650 : 220)
    return () => clearTimeout(t)
  }, [rush, told, onNext])

  const play = (from: string, to: string, promotion?: string) => {
    const r = attempt(fen, { from, to, promotion }, want)
    if (!r.ok) {
      sound.wrong()
      setWrong(r.step.san); setRev(rev + 1)
      tell('missed')
      return
    }
    sound.move(r.step.san)
    setWrong(''); setHint(0)
    if (r.mate && r.step.fen !== want.fen) { setEnding(r.step); setPly(line.length) } else setPly(ply + 1)
    if (r.mate || ply + 1 >= line.length) { if (!told) tell(hint || helped.current ? 'helped' : 'solved') }
  }
  const helped = useRef(false)
  const onMove = (from: string, to: string) => { if (!mine) return; if (promotes(fen, from, to)) setPromo({ from, to }); else play(from, to) }
  const askHint = () => { if (!mine) return; helped.current = true; setHint(Math.min(2, hint + 1)) }
  const solution = () => { if (!told) { helped.current = true; tell('missed') } setHint(0); setWrong(''); setShowing(true) }
  const go = (n: number) => { const p = Math.max(0, Math.min(ply, n)); setLook(p === ply ? undefined : p) }

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'h' && !rush) askHint()
      else if (e.key === 'ArrowLeft' && !rush) { e.preventDefault(); go(at - 1) }
      else if (e.key === 'ArrowRight' && !rush) { e.preventDefault(); go(at + 1) }
      else if (e.key === 'Escape' && promo) { setPromo(undefined); setRev(rev + 1) }
      else if (over && !rush && e.key === 'Enter' && !(e.target instanceof HTMLElement && /^(BUTTON|A|INPUT)$/.test(e.target.tagName))) onNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const who = side === 'white' ? 'White' : 'Black'
  const good = told === 'solved'
  const [head, text] = over
    ? [good ? 'Solved' : told === 'helped' ? 'Solved with a hint' : 'Missed', good ? 'First try.' : told === 'helped' ? 'Hints leave your rating alone.' : 'It goes on your list to try again.']
    : showing ? ['The solution', 'Watch the moves.']
    : wrong ? [`${wrong} is not it`, rush ? '' : 'Keep looking, or see the solution.']
    : ply === 0 ? ['Watch this move', `Then you play ${who}.`]
    : hint === 2 ? [`Play ${want.san}`, ''] : hint === 1 ? ['Move this piece', 'Ask again to see where.']
    : ply > 1 && ply % 2 === 1 ? ['Good move. Keep going', `Find the next move for ${who}.`]
    : ply % 2 === 0 ? ['Good move', ''] : ['Your turn', `Find the best move for ${who}.`]
  const tools: Tool[] = rush ? [] : [
    { icon: 'bulb', label: hint === 1 ? 'Show move' : 'Hint', onClick: askHint, off: !mine || hint === 2 },
    { icon: 'review', label: 'Solution', onClick: solution, off: done || showing || ply === 0 },
    { icon: 'back', label: 'Back', onClick: () => go(at - 1), off: at === 0 },
    { icon: 'forward', label: 'Forward', onClick: () => go(at + 1), off: at === ply },
  ]
  return (
    <Focus className={`puzzle${rush ? ' rush' : ''}`} exit={exit} title={title} sub={sub} tools={tools}
      stage={<div className={`board-wrap${wrong ? (rev % 2 ? ' shake' : ' shake again') : ''}`}>
        <Board fen={fen} side={side} last={shown} check={shown?.check} dests={dests} arrows={arrows} rev={rev} onMove={onMove} />
        {promo && <Promo side={side} onPick={(p) => { setPromo(undefined); play(promo.from, promo.to, p) }} onCancel={() => { setPromo(undefined); setRev(rev + 1) }} />}
      </div>}>
      <div className={`coach ${over || wrong ? (good && !wrong ? 'good' : 'bad') : ''}`} role="status">
        <i className={`dot big ${side}`} aria-hidden="true" /><div><strong>{head}</strong><span>{text}</span></div></div>
      {over && !rush && <>
        <div className="row even"><Go onClick={onNext}>{next}</Go></div>
        {after}
        <p className="meta tags">{row[4].map((t) => <a key={t} href={link.puzzleTheme(THEMES[t].slug)}>{THEMES[t].name}</a>)}<span>Puzzle rating {row[3]}</span><a href={`https://lichess.org/training/${row[0]}`} target="_blank" rel="noopener">See it on Lichess</a></p>
      </>}
      {children}
    </Focus>
  )
}
