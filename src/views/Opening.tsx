import { useEffect, useMemo, useState } from 'react'
import { expand, familyBySlug, GAMES, groupName, knownFor, numbered, slugify, START, trainable, variationBySlug, variationName, type DeepLine, type Line, type Side } from '../lib/book'
import { guides } from '../lib/guides'
import { summary } from '../lib/head'
import { cardKey, dueLabel, isDue, useStore } from '../lib/store'
import { OPENINGS } from '../lib/puzzle'
import { link } from '../lib/route'
import { sound } from '../lib/sound'
import { Board, MiniBoard } from '../components/Board'
import { Steps } from '../components/Icon'
import { ScoreSheet } from '../components/ScoreSheet'
import { Pips, SideToggle } from '../components/bits'

/** How often strong players reach this position. */
function share(games: number) {
  const part = (100 * games) / GAMES
  return part >= 1 ? `in ${Math.round(part)}% of strong tournament games` : part >= 0.1 ? `in ${part.toFixed(1)}% of strong tournament games` : 'rare in strong tournaments'
}

/** Progress on a line, once there is some. */
const Level = ({ box }: { box?: number }) => (box === undefined ? null : <Pips box={box} />)

export function Opening({ path }: { path: string }) {
  const [slug, sub] = path.split('/')
  const v = sub ? variationBySlug.get(path) : undefined
  const f = sub && !v ? undefined : familyBySlug.get(slug)
  const root = v?.root ?? f?.root
  const s = useStore()
  const [now] = useState(Date.now)
  const [side, setSide] = useState<Side>(f?.side ?? 'white')
  const [picked, setPicked] = useState<Line | undefined>(root)
  const [ply, setPly] = useState(root?.moves.length ?? 0)
  const [q, setQ] = useState('')
  const [auto, setAuto] = useState(false)
  const lines = useMemo(() => (f ? trainable(v?.lines ?? f.lines, side) : []), [f, v, side])
  /** Only what is new: the moves after the opening's own, or how the main line goes on. */
  const moves = (l: Line) => { const base = l.id.startsWith(root!.id + ' ') ? root!.moves.length : 0; return l === root ? `${numbered(l.full.slice(0, l.moves.length + 6), l.moves.length)} …` : numbered(l.moves, base) }
  const known = useMemo(() => (f ? knownFor(f, v) : []), [f, v])
  const steps = useMemo(() => expand(picked?.full ?? []), [picked])
  const last = steps.length
  const step = (n: number) => { setAuto(false); setPly(Math.max(0, Math.min(last, n))) }
  useEffect(() => {
    if (!auto) return
    if (ply >= last) { setAuto(false); return }
    const t = setTimeout(() => { sound.move(steps[ply].san); setPly(ply + 1) }, 850)
    return () => clearTimeout(t)
  }, [auto, ply, last, steps])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target instanceof HTMLInputElement)) return
      const to = { ArrowLeft: ply - 1, ArrowRight: ply + 1 }[e.key]
      if (to !== undefined) { e.preventDefault(); step(to) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const groups = useMemo(() => {
    const m = new Map<string, Line[]>()
    for (const l of lines) {
      if (q && !`${l.name} ${l.eco} ${l.id}`.toLowerCase().includes(q.toLowerCase())) continue
      const g = groupName(l)
      m.get(g)?.push(l) ?? m.set(g, [l])
    }
    return [...m]
  }, [lines, q])
  if (!f || !picked) return <p className="empty">That opening is not in the book. <a href="/">Back to all openings</a></p>

  const pick = (l: Line) => { setAuto(false); setPicked(l); setPly(l.moves.length)
    // In one column the board is above the list, so bring it back into view.
    const stage = document.querySelector('.stage')
    if (stage && stage.getBoundingClientRect().top < -60) stage.scrollIntoView({ behavior: 'smooth' }) }
  const learned = lines.filter((l) => s.cards[cardKey(l.id, side)]).length
  const due = lines.filter((l) => isDue(s.cards[cardKey(l.id, side)], now)).length
  const guide = v ? undefined : guides[f.name]
  const at = steps[ply - 1]

  return (
    <div className="split opening">
      <header className="intro">
        <nav className="crumbs" aria-label="Breadcrumb"><a href="/">Chess openings</a>{v && <> / <a href={link.opening(f.slug)}>{f.name}</a></>}</nav>
        <h1>{v ? `${f.name}: ${v.name}` : f.name}</h1>
        <p className="meta">{numbered(root!.moves)} · {share(root!.games)}</p>
      </header>
      <div className="stage">
        <Board fen={at?.fen ?? START} side={side} last={at} check={at?.check} />
        <Steps canBack={ply > 0} canForward={ply < steps.length} onFirst={() => step(0)} onBack={() => step(ply - 1)} onForward={() => step(ply + 1)}
          auto={auto} onAuto={() => { if (!auto && ply >= steps.length) setPly(0); setAuto(!auto) }} />
        {'note' in picked && <p className="note">{(picked as DeepLine).note}</p>}
        <ScoreSheet title={picked.name} moves={picked.full} ply={ply} onPick={step} />
        <div className="row even"><a className="btn" href={link.train('l:' + picked.id, side)}>Practise this line</a><a className="btn" href={link.explore(picked.full.slice(0, ply), side)}>Explore from here</a></div>
      </div>
      <div className="side">
        {guide ? <div className="guide"><p className="lede">{guide.idea}</p><dl><dt><i className="dot white" />White</dt><dd>{guide.white}</dd><dt><i className="dot black" />Black</dt><dd>{guide.black}</dd></dl></div> : <p>{summary(f, v)}</p>}
        <div className="row start">
          <SideToggle side={side} onChange={setSide} />
          <a className="btn primary" href={link.train('f:' + (v?.slug ?? f.slug), side)}>{learned ? 'Continue practice' : 'Start practice'}</a>
          <a className="btn" href={link.play(f.slug, side)}>Play it</a>
          {OPENINGS.has(f.slug) && <a className="btn" href={link.solve({ opening: f.slug })}>Puzzles</a>}
        </div>
        <section className="known">
          <h2>{known.some((k) => k.note) ? 'Famous lines' : known.length > 1 ? 'Main lines' : 'Main line'}</h2>
          {known.map(({ line, label, note }) => (
            <button key={line.id} className="line" aria-pressed={picked.id === line.id} onClick={() => pick(line)}>
              <span className="thumb"><MiniBoard fen={line.epd} side={side} /></span>
              <span className="what"><b>{label}</b><span className="moves">{note?.replace(/…(?=\w)/g, '…\u2060') ?? moves(line)}</span></span>
              <Level box={s.cards[cardKey(line.id, side)]?.box} />
            </button>
          ))}
        </section>
        {!v && f.deep.length > 0 && (
          <section className="deep">
            <div className="head"><h2>Explained lines and traps</h2><a href={link.train('d:' + f.slug)}>Practise these</a></div>
            <div className="chips">{f.deep.map((d) => (
              <button key={d.id} className="chip" aria-pressed={picked.id === d.id} onClick={() => pick(d)}>
                {d.trap && <em>Trap</em>}{d.name.slice(f.name.length + 2).replace(/ trap$/, d.trap ? '' : '$&')}<Level box={s.cards[cardKey(d.id, d.trap ?? side)]?.box} />
              </button>
            ))}</div>
          </section>
        )}
        {lines.length > known.length && <details className="every">
          <summary>All {lines.length} lines{learned ? ` · ${learned} learned` : ''}{due ? ` · ${due} due` : ''}</summary>
          {lines.length > 8 && <input id="lineq" type="search" aria-label="Filter lines" placeholder="Filter lines" value={q} onChange={(e) => setQ(e.target.value)} />}
          {!groups.length && <p className="empty">No lines match that filter.</p>}
          <div className="lines">
            {groups.map(([name, ls]) => (
              <section key={name}>
                <h3>{!v && variationBySlug.has(`${f.slug}/${slugify(name)}`) ? <a href={link.opening(`${f.slug}/${slugify(name)}`)}>{name}</a> : name}</h3>
                {ls.map((l) => {
                  const c = s.cards[cardKey(l.id, side)]
                  const rest = variationName(l).slice(name.length).replace(/^,\s*/, '')
                  const base = l.id.startsWith(f.root.id + ' ') ? f.root.moves.length : 0
                  return (
                    <button key={l.id} className="line" aria-pressed={picked.id === l.id} onClick={() => pick(l)}>
                      <span>{rest && <b>{rest}</b>}<span className="moves">{numbered(l.moves, base)}</span></span>
                      {c && <span className="when"><Pips box={c.box} />{dueLabel(c.due, now)}</span>}
                    </button>
                  )
                })}
              </section>
            ))}
          </div>
        </details>}
      </div>
    </div>
  )
}
