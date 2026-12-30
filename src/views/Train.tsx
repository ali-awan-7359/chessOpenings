import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { destsOf, expand, judge, START, type DeepLine, type Side } from '../lib/book'
import { buildSession, type Task } from '../lib/session'
import { cardKey, dueLabel, getState, isDue, recordRun, setSetting, useStore, type Card } from '../lib/store'
import { link } from '../lib/route'
import { sound } from '../lib/sound'
import { Board, type Arrow } from '../components/Board'
import { Steps } from '../components/Icon'
import { ScoreSheet } from '../components/ScoreSheet'
import { Meter } from '../components/bits'

/** Buttons and links already act on Enter and Space. */
const onControl = (e: KeyboardEvent) => e.target instanceof HTMLElement && /^(INPUT|BUTTON|A)$/.test(e.target.tagName)

export function Train({ scope, side }: { scope: string; side?: Side }) {
  const [round, setRound] = useState(0)
  // The queue is fixed when a session starts; finishing a line must not reshuffle it.
  const [tasks, setTasks] = useState(() => buildSession(scope, side, getState()))
  const [i, setI] = useState(0)
  const [slips, setSlips] = useState<(number | null)[]>([])

  const again = () => { setTasks(buildSession(scope, side, getState())); setI(0); setSlips([]); setRound(round + 1) }
  if (!tasks.length)
    return <div className="notice"><h1>{scope === 'due' ? 'Nothing is due' : 'No lines here'}</h1><p>{scope === 'due' ? 'You are up to date. Learn something new, or come back tomorrow.' : 'This link does not match any line in the book.'}</p><div className="row"><a className="btn primary" href={link.train('mix')}>Mix of 10 lines</a><a className="btn" href="/">All openings</a></div></div>
  if (i >= tasks.length) {
    const clean = slips.filter((n) => n === 0).length
    const played = slips.filter((n) => n !== null).length
    return (
      <div className="notice">
        <h1>{played ? `${clean} of ${played} clean` : 'All skipped'}</h1>
        <p>{!played ? 'Nothing was saved for skipped lines.' : clean === played ? 'No slips at all. These lines come back later, at longer gaps.' : 'Lines with slips come back tomorrow.'}</p>
        <ul className="recap">{tasks.map((t, n) => <li key={n}><span>{t.line.name}</span><b className={slips[n] === null ? '' : slips[n] ? 'bad' : 'good'}>{slips[n] === null ? 'skipped' : slips[n] ? `${slips[n]} ${slips[n] === 1 ? 'slip' : 'slips'}` : 'clean'}</b></li>)}</ul>
        <div className="row"><button className="btn primary" onClick={again}>Practise more</button><a className="btn" href="/">All openings</a></div>
      </div>
    )
  }
  return <Drill key={`${round}-${i}`} task={tasks[i]} index={i} total={tasks.length}
    onNext={(n) => { setSlips([...slips, n]); setI(i + 1) }} />
}

type Msg = { tone: 'good' | 'bad' | ''; text: string }

function Drill({ task, index, total, onNext }: { task: Task; index: number; total: number; onNext: (slips: number | null) => void }) {
  const { line, side } = task
  const { settings } = useStore()
  const steps = useMemo(() => expand(line.moves), [line])
  const first = settings.skip ? task.skipTo : 0
  const [known] = useState(() => getState().cards[cardKey(line.id, side)])
  const [phase, setPhase] = useState<'learn' | 'recall'>(known ? 'recall' : 'learn')
  const [ply, setPly] = useState(first)
  const [slips, setSlips] = useState(0)
  const [tries, setTries] = useState(0)
  const [hint, setHint] = useState(0)
  const [rev, setRev] = useState(0)
  const [msg, setMsg] = useState<Msg>({ tone: '', text: '' })
  const [result, setResult] = useState<Card>()
  const [auto, setAuto] = useState(false)

  const fen = ply ? steps[ply - 1].fen : START
  const next = steps[ply]
  const mine = !!next && (ply % 2 === 0) === (side === 'white')
  const dests = useMemo(() => (mine ? destsOf(fen) : undefined), [mine, fen])
  const show = mine && (phase === 'learn' || hint >= 2 || tries >= 2)

  const arrows = useMemo<Arrow[]>(() => {
    if (!mine) return []
    if (show) return [{ from: next.from, to: next.to }]
    return hint === 1 ? [{ from: next.from }] : []
  }, [mine, show, hint, next])

  const advance = useCallback((to: number) => { setPly(to); setTries(0); setHint(0) }, [])
  const restart = useCallback((p: 'learn' | 'recall') => { setPhase(p); advance(first); setSlips(0); setAuto(false); setMsg({ tone: '', text: '' }); setResult(undefined) }, [advance, first])

  // The opponent answers from the line.
  useEffect(() => {
    if (!next || mine) return
    const t = setTimeout(() => { sound.move(next.san); advance(ply + 1) }, ply === 0 ? 600 : 420)
    return () => clearTimeout(t)
  }, [next, mine, ply, advance])

  // End of the line: go from learning to recall, or save the run.
  useEffect(() => {
    if (next || result) return
    const t = setTimeout(() => {
      if (phase === 'learn') { restart('recall'); setMsg({ tone: 'good', text: 'Now play it from memory.' }); return }
      setResult(recordRun(line.id, side, slips))
      sound.done()
    }, phase === 'learn' ? 900 : 150)
    return () => clearTimeout(t)
  }, [next, result, phase, restart, line.id, side, slips])

  const onMove = (from: string, to: string) => {
    if (!mine) return
    const v = judge(fen, from, to, next)
    if (v.ok) {
      sound.move(next.san)
      setMsg({ tone: 'good', text: phase === 'learn' ? `${next.san}.` : `${next.san} is right.` })
      advance(ply + 1)
      return
    }
    setAuto(false)
    sound.wrong()
    setRev((r) => r + 1)
    setTries((n) => n + 1)
    if (phase === 'recall' && tries === 0 && hint === 0) setSlips((n) => n + 1)
    setMsg({ tone: 'bad', text: v.book ? `${v.san} is a real move here (${v.book}), but not this line.` : `${v.san} is not in this line. Try again.` })
  }
  /** Play my move for me. While learning it is free; from memory it counts as a slip. */
  const forward = useCallback(() => {
    if (!mine) return
    if (phase === 'recall' && tries === 0 && hint === 0) setSlips((n) => n + 1)
    sound.move(next.san)
    setMsg({ tone: '', text: phase === 'recall' ? `${next.san} was the move. Counted as a slip.` : `${next.san}.` })
    advance(ply + 1)
  }, [mine, phase, tries, hint, next, ply, advance])
  /** Back to my previous turn; the opponent's reply is undone with it. */
  const lastTurn = (() => { let n = ply - 1; while (n >= first && (n % 2 === 0) !== (side === 'white')) n--; return n })()
  const back = useCallback(() => { if (lastTurn < first || result) return; setAuto(false); setMsg({ tone: '', text: '' }); advance(lastTurn) }, [lastTurn, first, result, advance])
  useEffect(() => {
    if (!auto || !mine) return
    const t = setTimeout(forward, 800)
    return () => clearTimeout(t)
  }, [auto, mine, forward])
  const askHint = useCallback(() => {
    if (!mine || phase === 'learn') return
    if (hint === 0 && tries === 0) setSlips((n) => n + 1)
    setHint((h) => Math.min(2, h + 1))
  }, [mine, phase, hint, tries])

  useLayoutEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'h') askHint()
      else if (e.key === 'ArrowRight') { e.preventDefault(); setAuto(false); forward() }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back() }
      else if (result && !onControl(e) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onNext(slips) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [askHint, forward, back, result, slips, onNext])

  const status = result ? '' : !next ? '' : mine ? (show ? `Play ${next.san}` : 'Your move') : 'Opponent is moving'
  return (
    <div className="split train">
      <div className={`stage ${msg.tone === 'bad' && tries ? (rev % 2 ? 'shake' : 'shake again') : ''}`}>
        <Board fen={fen} side={side} last={steps[ply - 1]} check={steps[ply - 1]?.check} dests={dests} arrows={arrows} rev={rev} onMove={onMove} />
      </div>
      <div className="side">
        <div className="progress"><span>Line {index + 1} of {total}</span><Meter value={index + (result ? 1 : 0)} total={total} /></div>
        <h1>{line.name}</h1>
        <p className="meta"><i className={`dot ${side}`} />You play {side}{line.eco && ` · ${line.eco}`} · {phase === 'learn' ? 'learning, follow the arrows' : 'from memory'}</p>
        <div className={`coach ${result ? (slips ? 'bad' : 'good') : msg.tone}`} role="status">
          {result
            ? <><strong>{slips ? `Finished with ${slips} ${slips === 1 ? 'slip' : 'slips'}` : 'Clean run'}</strong><span>{known && !isDue(known, Date.now()) && !slips ? 'Extra practice. ' : ''}Next review {dueLabel(result.due, Date.now())}.</span></>
            : <><strong>{status || 'Line complete'}</strong><span>{msg.text}</span></>}
        </div>
        <div className="row">
          {result
            ? <><button className="btn primary" onClick={() => onNext(slips)} autoFocus>{index + 1 < total ? 'Next line' : 'Finish'}</button>
              <button className="btn" onClick={() => restart('recall')}>Repeat</button>
              <a className="btn" href={link.explore(line.moves, side)}>Explore from here</a></>
            : phase === 'learn'
              ? <button className="btn" onClick={() => restart('recall')}>I know this, test me</button>
              : <><button className="btn" onClick={askHint} disabled={!mine || show}>{hint ? 'Show move' : 'Hint'}</button><button className="btn" onClick={() => restart('learn')}>Teach me again</button></>}
        </div>
        {!result && <div className="row controls">
          <Steps canBack={lastTurn >= first} canForward={mine} onFirst={() => { setAuto(false); advance(first) }} onBack={back} onForward={() => { setAuto(false); forward() }}
            auto={auto} onAuto={phase === 'learn' ? () => setAuto(!auto) : undefined} />
          <button className="btn" onClick={() => onNext(null)}>Skip line</button>
        </div>}
        {'note' in line && <p className="note">{(line as DeepLine).note}</p>}
        <ScoreSheet title="Score sheet" moves={line.moves} ply={ply} hideAfter={phase === 'recall' && !result ? ply : undefined} />
        <label className="check"><input id="skip" type="checkbox" checked={settings.skip} onChange={(e) => setSetting({ skip: e.target.checked })} />Skip the shared first moves of an opening, from the next line on</label>
      </div>
    </div>
  )
}
